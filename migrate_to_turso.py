"""
One-time safe migration helper: copy exported licenses and OTA manifest into Turso.
Reads TURSO_DATABASE_URL and TURSO_AUTH_TOKEN from the environment.
Never prints raw license keys or tokens.
"""

import argparse
import hashlib
import json
import sys

import server


def _key_tag(key: str) -> str:
    return hashlib.sha256(key.encode("utf-8")).hexdigest()[:8]


def _load_licenses(path: str) -> list:
    with open(path, "r", encoding="utf-8-sig") as f:
        data = json.load(f)
    rows = data.get("licenses", data) if isinstance(data, dict) else data
    if not isinstance(rows, list):
        raise SystemExit("ERROR: licenses JSON must be a list or an object with a 'licenses' list.")
    return rows


def _load_ota(path: str) -> dict:
    with open(path, "r", encoding="utf-8-sig") as f:
        data = json.load(f)
    manifest = data.get("manifest", data) if isinstance(data, dict) else None
    if not isinstance(manifest, dict):
        raise SystemExit("ERROR: OTA JSON must be an object or contain a 'manifest' object.")
    return manifest


def migrate(licenses_path: str = "", ota_path: str = "", overwrite: bool = False, dry_run: bool = False) -> dict:
    if server.DB_BACKEND != "turso":
        raise SystemExit("ERROR: Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN before running migration.")

    licenses = _load_licenses(licenses_path) if licenses_path else []
    ota = _load_ota(ota_path) if ota_path else None

    if dry_run:
        tags = sorted(_key_tag(str(r["key"])) for r in licenses if r.get("key"))
        summary = {"dry_run": True, "licenses": len(tags), "key_tags": tags, "ota": bool(ota)}
        if ota:
            summary["launcher_ver"] = ota.get("launcher_ver", "")
            summary["apk_ver"] = ota.get("apk_ver", "")
        return summary

    server.init_db()
    conn = server.get_db()
    cur = conn.cursor()

    if overwrite:
        lic_sql = """
            INSERT INTO licenses (key, username, hwid, created_at, expires_at, is_active, last_seen, ip_address, force_logout, product)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(key) DO UPDATE SET
                username = excluded.username,
                hwid = excluded.hwid,
                created_at = excluded.created_at,
                expires_at = excluded.expires_at,
                is_active = excluded.is_active,
                last_seen = excluded.last_seen,
                ip_address = excluded.ip_address,
                force_logout = excluded.force_logout,
                product = excluded.product
        """
    else:
        lic_sql = """
            INSERT INTO licenses (key, username, hwid, created_at, expires_at, is_active, last_seen, ip_address, force_logout, product)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(key) DO NOTHING
        """

    written = 0
    expected_tags = set()
    for row in licenses:
        key = str(row.get("key") or "").strip()
        if not key:
            continue
        expected_tags.add(_key_tag(key))
        cur.execute(
            lic_sql,
            (
                key,
                row.get("username"),
                row.get("hwid"),
                row.get("created_at"),
                row.get("expires_at"),
                int(row.get("is_active", 1)),
                row.get("last_seen"),
                row.get("ip_address"),
                int(row.get("force_logout", 0)),
                (row.get("product") or "emulator").lower(),
            ),
        )
        written += cur.rowcount

    if ota is not None:
        l_ver = str(ota.get("launcher_ver") or "7.2.0").strip()
        l_url = str(ota.get("launcher_url") or "").strip()
        l_sha = str(ota.get("launcher_sha256") or "").strip().lower()
        a_ver = str(ota.get("apk_ver") or "69.67.1").strip()
        a_url = str(ota.get("apk_url") or "").strip()
        a_sha = str(ota.get("apk_sha256") or "").strip().lower()
        if not server.VER_RE.match(l_ver) or not server.VER_RE.match(a_ver):
            raise SystemExit("ERROR: Invalid OTA version format.")
        if not server._validate_ota_url(l_url) or not server._validate_ota_url(a_url):
            raise SystemExit("ERROR: Invalid OTA URL (HTTPS required).")
        if not server._validate_sha256_hex(l_sha) or not server._validate_sha256_hex(a_sha):
            raise SystemExit("ERROR: Invalid OTA SHA-256 hash.")
        cur.execute(
            """
            INSERT INTO ota_manifest (id, launcher_ver, launcher_url, launcher_sha256, apk_ver, apk_url, apk_sha256, mandatory, notes, updated_at)
            VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                launcher_ver = excluded.launcher_ver,
                launcher_url = excluded.launcher_url,
                launcher_sha256 = excluded.launcher_sha256,
                apk_ver = excluded.apk_ver,
                apk_url = excluded.apk_url,
                apk_sha256 = excluded.apk_sha256,
                mandatory = excluded.mandatory,
                notes = excluded.notes,
                updated_at = excluded.updated_at
            """,
            (
                l_ver,
                l_url,
                l_sha,
                a_ver,
                a_url,
                a_sha,
                1 if bool(ota.get("mandatory", False)) else 0,
                str(ota.get("notes") or "")[:500],
                str(ota.get("updated_at") or ""),
            ),
        )

    conn.commit()
    cur.execute("SELECT key FROM licenses")
    actual_tags = {_key_tag(r[0]) for r in cur.fetchall() if r[0]}
    conn.close()

    missing = sorted(expected_tags - actual_tags)
    if missing:
        raise SystemExit(f"ERROR: Verification failed; missing key tags: {missing}")

    out = {
        "dry_run": False,
        "written_rows": written,
        "total_in_turso": len(actual_tags),
        "verified_tags": sorted(expected_tags),
    }
    if ota is not None:
        live_ota = server.get_ota_manifest()
        out["ota_launcher_ver"] = live_ota["launcher_ver"]
        out["ota_apk_ver"] = live_ota["apk_ver"]
        out["ota_mandatory"] = live_ota["mandatory"]
    return out


def main():
    ap = argparse.ArgumentParser(description="Migrate exported Knoxyy licenses and OTA manifest to Turso.")
    ap.add_argument("--licenses-json", default="")
    ap.add_argument("--ota-json", default="")
    ap.add_argument("--overwrite", action="store_true", help="Update existing license rows instead of skipping.")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    if not args.licenses_json and not args.ota_json:
        ap.error("Provide --licenses-json and/or --ota-json.")
    res = migrate(args.licenses_json, args.ota_json, overwrite=args.overwrite, dry_run=args.dry_run)
    print(json.dumps(res, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
