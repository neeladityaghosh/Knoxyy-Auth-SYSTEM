"""
Knoxyy Gaming Suite - Hardened Licensing & Cloud Control Server
Security features (pure Python stdlib, zero external dependencies):
- RSA-2048 PKCS#1 v1.5 SHA-256 signed responses for /api/v1/activate & /api/v1/heartbeat
- Client nonce + timestamp freshness check (anti-replay)
- Session-bound masked AES-256 payload key delivery (only after valid activation)
- Admin endpoints locked behind constant-time X-Admin-Token / Bearer auth
- Per-IP sliding-window rate limiting + Content-Length cap
- Strict CORS allowlist, security headers, path traversal guard, fail-closed expiry checks
- Multi-threaded HTTP server (ThreadingHTTPServer)
"""

from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import string
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import defaultdict, deque
from datetime import datetime, timezone, timedelta

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_FILE = os.environ.get("KNOXYY_DB_FILE") or os.path.join(BASE_DIR, "licenses.db")
DIST_DIR = os.path.join(BASE_DIR, "dist")
TEMPLATES_DIR = os.path.join(BASE_DIR, "templates")
SECRETS_FILE = os.path.join(BASE_DIR, "secrets", "auth_secrets.json")
PORT = int(os.environ.get("PORT", 8080))
MAX_BODY_BYTES = 65536
NONCE_RE = re.compile(r"^[A-Za-z0-9_-]{16,128}$")
MAX_CLOCK_SKEW_SEC = 300
SHA256_HEX_RE = re.compile(r"^[0-9a-f]{64}$")
VER_RE = re.compile(r"^[0-9]{1,4}(\.[0-9]{1,4}){1,3}$")
ALLOW_LEGACY = os.environ.get("KNOXYY_ALLOW_LEGACY", "0") == "1"

# SHA-256 DigestInfo DER prefix (RFC 8017 Section 9.2)
_SHA256_DER_PREFIX = bytes.fromhex("3031300d060960864801650304020105000420")

DEFAULT_ALLOWED_ORIGINS = {
    "https://knoxyy-auth-system.onrender.com",
    "https://knoxyystore.netlify.app",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:8080",
    "http://localhost:8080",
}
_extra_origins = {
    o.strip().rstrip("/")
    for o in os.environ.get("KNOXYY_ALLOWED_ORIGINS", "").split(",")
    if o.strip()
}
ALLOWED_ORIGINS = DEFAULT_ALLOWED_ORIGINS | _extra_origins

SERVER_START_TIME = datetime.now(timezone.utc)
REQUEST_COUNTER = 0
_COUNTER_LOCK = threading.Lock()


def _load_secrets():
    local = {}
    if os.path.isfile(SECRETS_FILE):
        try:
            with open(SECRETS_FILE, "r", encoding="utf-8-sig") as f:
                local = json.load(f)
        except Exception:
            local = {}

    rsa_n = os.environ.get("KNOXYY_RSA_N_B64", "").strip()
    rsa_e = os.environ.get("KNOXYY_RSA_E_B64", "").strip()
    rsa_d = os.environ.get("KNOXYY_RSA_D_B64", "").strip()

    priv_b64 = os.environ.get("KNOXYY_RSA_PRIV_B64", "").strip()
    if priv_b64 and not (rsa_n and rsa_d):
        try:
            obj = json.loads(base64.b64decode(priv_b64).decode("utf-8"))
            rsa_n = obj.get("n") or obj.get("rsa_n_b64", "")
            rsa_e = obj.get("e") or obj.get("rsa_e_b64", "")
            rsa_d = obj.get("d") or obj.get("rsa_d_b64", "")
        except Exception:
            pass

    if not (rsa_n and rsa_d):
        rsa_n = local.get("rsa_n_b64", "")
        rsa_e = local.get("rsa_e_b64", "")
        rsa_d = local.get("rsa_d_b64", "")

    payload_key_b64 = (
        os.environ.get("KNOXYY_PAYLOAD_KEY_B64", "").strip()
        or local.get("payload_key_b64", "")
    )
    admin_token = (
        os.environ.get("KNOXYY_ADMIN_TOKEN", "").strip()
        or local.get("admin_token", "")
    )

    n_bytes = base64.b64decode(rsa_n) if rsa_n else b""
    d_bytes = base64.b64decode(rsa_d) if rsa_d else b""
    e_bytes = base64.b64decode(rsa_e) if rsa_e else b""
    payload_key = base64.b64decode(payload_key_b64) if payload_key_b64 else b""

    return {
        "n_bytes": n_bytes,
        "e_bytes": e_bytes,
        "d_bytes": d_bytes,
        "n_int": int.from_bytes(n_bytes, "big") if n_bytes else 0,
        "d_int": int.from_bytes(d_bytes, "big") if d_bytes else 0,
        "k": len(n_bytes),
        "rsa_ready": bool(n_bytes and d_bytes and len(n_bytes) >= 256),
        "payload_key": payload_key,
        "admin_token": admin_token,
    }


SECRETS = _load_secrets()


def _resolve_turso_config():
    raw_url = os.environ.get("TURSO_DATABASE_URL", "").strip()
    token = os.environ.get("TURSO_AUTH_TOKEN", "").strip()
    if bool(raw_url) != bool(token):
        raise RuntimeError("Both TURSO_DATABASE_URL and TURSO_AUTH_TOKEN must be set together.")
    if not raw_url:
        return None
    if raw_url.startswith("libsql://"):
        raw_url = "https://" + raw_url[len("libsql://"):]
    if any(ch.isspace() or ord(ch) < 32 for ch in raw_url):
        raise RuntimeError("Invalid TURSO_DATABASE_URL format.")
    parsed = urllib.parse.urlparse(raw_url)
    if parsed.scheme.lower() != "https" or not parsed.netloc:
        raise RuntimeError("TURSO_DATABASE_URL must use libsql:// or https://.")
    base_path = parsed.path.rstrip("/")
    if base_path.endswith("/v2/pipeline"):
        base_path = base_path[:-len("/v2/pipeline")]
    pipeline_url = urllib.parse.urlunparse(("https", parsed.netloc, base_path + "/v2/pipeline", "", "", ""))
    return {"pipeline_url": pipeline_url, "token": token}


TURSO_CONFIG = _resolve_turso_config()
DB_BACKEND = "turso" if TURSO_CONFIG else "sqlite"


def _hrana_encode(val):
    if val is None:
        return {"type": "null"}
    if isinstance(val, bool):
        return {"type": "integer", "value": "1" if val else "0"}
    if isinstance(val, int):
        return {"type": "integer", "value": str(val)}
    if isinstance(val, float):
        return {"type": "float", "value": val}
    if isinstance(val, (bytes, bytearray)):
        return {"type": "blob", "base64": base64.b64encode(bytes(val)).decode("ascii")}
    return {"type": "text", "value": str(val)}


def _hrana_decode(cell):
    ctype = cell.get("type")
    if ctype == "null":
        return None
    if ctype == "integer":
        return int(cell["value"])
    if ctype == "float":
        return float(cell["value"])
    if ctype == "blob":
        return base64.b64decode(cell.get("base64", ""))
    return cell.get("value")


class _TursoRow(dict):
    def __init__(self, cols, values):
        super().__init__(zip(cols, values))
        self._values = tuple(values)

    def __getitem__(self, key):
        if isinstance(key, int):
            return self._values[key]
        return super().__getitem__(key)


class _TursoCursor:
    def __init__(self, config):
        self._config = config
        self._rows = []
        self._idx = 0
        self.rowcount = -1

    def execute(self, sql: str, params=()):
        stmt = {"sql": sql}
        if params:
            stmt["args"] = [_hrana_encode(v) for v in params]
        payload = json.dumps({
            "requests": [
                {"type": "execute", "stmt": stmt},
                {"type": "close"},
            ]
        }, separators=(",", ":")).encode("utf-8")
        req = urllib.request.Request(
            self._config["pipeline_url"],
            data=payload,
            headers={
                "Authorization": f"Bearer {self._config['token']}",
                "Content-Type": "application/json",
                "User-Agent": "KnoxyyAuth/2.0",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=12) as resp:
                if not resp.geturl().lower().startswith("https://"):
                    raise RuntimeError("Turso endpoint redirected to non-HTTPS URL")
                data = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            raise RuntimeError(f"Turso HTTP {e.code}") from None
        except urllib.error.URLError as e:
            raise RuntimeError(f"Turso connection failed: {e.reason}") from None

        results = data.get("results") or []
        if not results:
            raise RuntimeError("Turso returned empty pipeline results")
        first = results[0]
        if first.get("type") != "ok":
            err_msg = (first.get("error") or {}).get("message") or "Unknown SQL error"
            raise RuntimeError(f"Turso SQL error: {err_msg}")
        res = (first.get("response") or {}).get("result") or {}
        cols = [c.get("name", f"col{i}") for i, c in enumerate(res.get("cols") or [])]
        self._rows = [
            _TursoRow(cols, [_hrana_decode(cell) for cell in row])
            for row in (res.get("rows") or [])
        ]
        self._idx = 0
        self.rowcount = int(res.get("affected_row_count") or 0)
        return self

    def fetchone(self):
        if self._idx >= len(self._rows):
            return None
        row = self._rows[self._idx]
        self._idx += 1
        return row

    def fetchall(self):
        rows = self._rows[self._idx:]
        self._idx = len(self._rows)
        return rows


class _TursoConnection:
    def __init__(self, config):
        self._config = config

    def cursor(self):
        return _TursoCursor(self._config)

    def commit(self):
        pass

    def close(self):
        pass


def rsa_sign_sha256(message: str) -> str:
    if not SECRETS["rsa_ready"]:
        raise RuntimeError("RSA signing key not configured")
    k = SECRETS["k"]
    digest = hashlib.sha256(message.encode("utf-8")).digest()
    t = _SHA256_DER_PREFIX + digest
    ps_len = k - len(t) - 3
    if ps_len < 8:
        raise RuntimeError("RSA modulus too short")
    em = b"\x00\x01" + (b"\xff" * ps_len) + b"\x00" + t
    m = int.from_bytes(em, "big")
    s = pow(m, SECRETS["d_int"], SECRETS["n_int"])
    return base64.b64encode(s.to_bytes(k, "big")).decode("ascii")


def b64u_text(s: str) -> str:
    return base64.b64encode((s or "").encode("utf-8")).decode("ascii")


def mask_payload_key(nonce: str, hwid: str, session_token: str) -> str:
    raw = SECRETS["payload_key"]
    if not raw or len(raw) != 32:
        return ""
    pad = hashlib.sha256(f"KXM|{nonce}|{hwid}|{session_token}".encode("utf-8")).digest()
    return base64.b64encode(bytes(a ^ b for a, b in zip(raw, pad))).decode("ascii")


def sha256_hex(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def is_expired(expires_at: str) -> bool:
    if not expires_at:
        return True
    if expires_at.strip().upper() == "LIFETIME":
        return False
    try:
        exp = datetime.fromisoformat(expires_at.strip())
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        return datetime.now(timezone.utc) > exp
    except Exception:
        # Fail closed on malformed expiry
        return True


class RateLimiter:
    def __init__(self):
        self._lock = threading.Lock()
        self._hits = defaultdict(deque)

    def allow(self, bucket: str, ip: str, limit: int, window_sec: float = 60.0) -> bool:
        now = time.monotonic()
        key = (bucket, ip)
        with self._lock:
            q = self._hits[key]
            cutoff = now - window_sec
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= limit:
                return False
            q.append(now)
            return True


RATE_LIMITER = RateLimiter()


def _validate_ota_url(url: str) -> bool:
    if not url:
        return True
    if any(ch.isspace() or ord(ch) < 32 for ch in url) or len(url) > 512:
        return False
    try:
        parsed = urllib.parse.urlparse(url)
        return parsed.scheme.lower() == "https" and bool(parsed.netloc) and "." in parsed.netloc
    except Exception:
        return False


def _validate_sha256_hex(val: str) -> bool:
    if not val:
        return True
    return bool(SHA256_HEX_RE.match(val.strip().lower()))


def init_db():
    if DB_BACKEND == "sqlite":
        db_dir = os.path.dirname(os.path.abspath(DB_FILE))
        if db_dir:
            os.makedirs(db_dir, exist_ok=True)
    attempts = 3 if DB_BACKEND == "turso" else 1
    last_err = None
    for attempt in range(attempts):
        try:
            conn = get_db()
            cursor = conn.cursor()
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS licenses (
                    key TEXT PRIMARY KEY,
                    username TEXT,
                    hwid TEXT,
                    created_at TEXT,
                    expires_at TEXT,
                    is_active INTEGER DEFAULT 1,
                    last_seen TEXT,
                    ip_address TEXT,
                    force_logout INTEGER DEFAULT 0,
                    product TEXT DEFAULT 'emulator'
                )
            """)
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS ota_manifest (
                    id INTEGER PRIMARY KEY CHECK (id = 1),
                    launcher_ver TEXT DEFAULT '7.2.0',
                    launcher_url TEXT DEFAULT '',
                    launcher_sha256 TEXT DEFAULT '',
                    apk_ver TEXT DEFAULT '69.67.1',
                    apk_url TEXT DEFAULT '',
                    apk_sha256 TEXT DEFAULT '',
                    mandatory INTEGER DEFAULT 0,
                    notes TEXT DEFAULT '',
                    updated_at TEXT
                )
            """)
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS sensi_manifest (
                    id INTEGER PRIMARY KEY CHECK (id = 1),
                    version TEXT DEFAULT '2.1.0',
                    url TEXT DEFAULT '',
                    sha256 TEXT DEFAULT '',
                    mandatory INTEGER DEFAULT 0,
                    notes TEXT DEFAULT '',
                    updated_at TEXT
                )
            """)
            conn.commit()
            cursor.execute("PRAGMA table_info(licenses)")
            cols = [c[1] for c in cursor.fetchall()]
            if "product" not in cols:
                cursor.execute("ALTER TABLE licenses ADD COLUMN product TEXT DEFAULT 'emulator'")
                conn.commit()
            conn.close()
            return
        except Exception as e:
            last_err = e
            if attempt + 1 < attempts:
                time.sleep(1.0)
    raise last_err


def get_ota_manifest() -> dict:
    default = {
        "launcher_ver": "7.2.0",
        "launcher_url": "",
        "launcher_sha256": "",
        "apk_ver": "69.67.1",
        "apk_url": "",
        "apk_sha256": "",
        "mandatory": False,
        "notes": "",
        "updated_at": "",
    }
    env_raw = os.environ.get("KNOXYY_UPDATE_MANIFEST_JSON", "").strip()
    if env_raw:
        try:
            env_obj = json.loads(env_raw)
            if isinstance(env_obj, dict):
                for k in ("launcher_ver", "launcher_url", "launcher_sha256", "apk_ver", "apk_url", "apk_sha256", "notes", "updated_at"):
                    if k in env_obj and env_obj[k] is not None:
                        default[k] = str(env_obj[k]).strip()
                if "mandatory" in env_obj:
                    default["mandatory"] = bool(env_obj["mandatory"])
        except Exception:
            pass
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM ota_manifest WHERE id = 1")
        row = cursor.fetchone()
        conn.close()
        if row:
            return {
                "launcher_ver": row["launcher_ver"] or default["launcher_ver"],
                "launcher_url": row["launcher_url"] or "",
                "launcher_sha256": (row["launcher_sha256"] or "").lower(),
                "apk_ver": row["apk_ver"] or default["apk_ver"],
                "apk_url": row["apk_url"] or "",
                "apk_sha256": (row["apk_sha256"] or "").lower(),
                "mandatory": bool(row["mandatory"]),
                "notes": row["notes"] or "",
                "updated_at": row["updated_at"] or "",
            }
    except Exception:
        pass
    return default


def get_sensi_manifest() -> dict:
    default = {
        "version": "2.1.0",
        "url": "",
        "sha256": "",
        "mandatory": False,
        "notes": "",
        "updated_at": "",
    }
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM sensi_manifest WHERE id = 1")
        row = cursor.fetchone()
        conn.close()
        if row:
            return {
                "version": row["version"] or default["version"],
                "url": row["url"] or "",
                "sha256": (row["sha256"] or "").lower(),
                "mandatory": bool(row["mandatory"]),
                "notes": row["notes"] or "",
                "updated_at": row["updated_at"] or "",
            }
    except Exception:
        pass
    return default


def get_db():
    if DB_BACKEND == "turso":
        return _TursoConnection(TURSO_CONFIG)
    conn = sqlite3.connect(DB_FILE, timeout=10.0)
    conn.row_factory = sqlite3.Row
    return conn


def generate_key_str(prefix="KNOXYY"):
    parts = [prefix]
    alphabet = string.ascii_uppercase + string.digits
    for _ in range(3):
        parts.append("".join(secrets.choice(alphabet) for _ in range(4)))
    return "-".join(parts)


class AuthHandler(BaseHTTPRequestHandler):
    server_version = "KnoxyyAuth/2.0"
    sys_version = ""

    def log_message(self, format, *args):
        pass

    def _client_ip(self) -> str:
        xff = self.headers.get("X-Forwarded-For", "").strip()
        if xff:
            return xff.split(",")[0].strip()[:64]
        return self.client_address[0]

    def _apply_security_headers(self, is_api: bool = False):
        origin = self.headers.get("Origin", "").strip().rstrip("/")
        if origin and origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS, HEAD")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Admin-Token, Authorization")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        if is_api:
            self.send_header("Cache-Control", "no-store")

    def _send_response(self, status_code: int, data: dict):
        payload = json.dumps(data, separators=(",", ":")).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self._apply_security_headers(is_api=True)
        self.end_headers()
        self.wfile.write(payload)

    def _check_admin_auth(self) -> bool:
        ip = self._client_ip()
        if not RATE_LIMITER.allow("admin", ip, 120, 60.0):
            self._send_response(429, {"success": False, "error": "Too many requests."})
            return False

        expected = SECRETS["admin_token"]
        if not expected:
            self._send_response(503, {"success": False, "error": "Admin auth not configured."})
            return False

        token = self.headers.get("X-Admin-Token", "").strip()
        if not token:
            auth_hdr = self.headers.get("Authorization", "").strip()
            if auth_hdr.lower().startswith("bearer "):
                token = auth_hdr[7:].strip()

        if not token or not hmac.compare_digest(token.encode("utf-8"), expected.encode("utf-8")):
            if not RATE_LIMITER.allow("admin_fail", ip, 10, 60.0):
                self._send_response(429, {"success": False, "error": "Too many failed admin attempts."})
            else:
                self._send_response(401, {"success": False, "error": "Unauthorized. Valid Admin Token required."})
            return False
        return True

    def do_OPTIONS(self):
        self.send_response(204)
        self._apply_security_headers(is_api=True)
        self.end_headers()

    def do_HEAD(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self._apply_security_headers(is_api=False)
        self.end_headers()

    def do_GET(self):
        global REQUEST_COUNTER
        with _COUNTER_LOCK:
            REQUEST_COUNTER += 1
        clean_path = self.path.split("?")[0].rstrip("/")

        dist_index = os.path.join(DIST_DIR, "index.html")
        template_index = os.path.join(TEMPLATES_DIR, "index.html")
        template_dashboard = os.path.join(TEMPLATES_DIR, "dashboard.html")

        if clean_path in ("", "/", "/dashboard", "/portal", "/pricing", "/emulator", "/optimizer", "/injector", "/settings"):
            target = dist_index if os.path.exists(dist_index) else (
                template_index if os.path.exists(template_index) else (
                    template_dashboard if os.path.exists(template_dashboard) else None
                )
            )
            if target:
                with open(target, "rb") as f:
                    raw = f.read()
            else:
                raw = b"<h1>Knoxyy Central Portal</h1><p>Frontend loading...</p>"
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self._apply_security_headers(is_api=False)
            self.end_headers()
            self.wfile.write(raw)

        elif clean_path in ("/glass-bg.jpg", "/wallpaper.jpg", "/wallpaper.png"):
            fname = os.path.basename(clean_path)
            fpath = os.path.realpath(os.path.join(DIST_DIR, fname))
            dist_root = os.path.realpath(DIST_DIR)
            if fpath.startswith(dist_root + os.sep) and os.path.isfile(fpath):
                mime = "image/png" if fname.endswith(".png") else "image/jpeg"
                with open(fpath, "rb") as f:
                    raw = f.read()
                self.send_response(200)
                self.send_header("Content-Type", mime)
                self.send_header("Content-Length", str(len(raw)))
                self.send_header("Cache-Control", "public, max-age=86400")
                self._apply_security_headers(is_api=False)
                self.end_headers()
                self.wfile.write(raw)
            else:
                self._send_response(404, {"error": "Image not found"})

        elif clean_path.startswith("/sounds/"):
            snd_root = os.path.realpath(os.path.join(DIST_DIR, "sounds"))
            snd_name = os.path.basename(clean_path)
            snd_file = os.path.realpath(os.path.join(snd_root, snd_name))
            if snd_file.startswith(snd_root + os.sep) and snd_file.endswith(".wav") and os.path.isfile(snd_file):
                with open(snd_file, "rb") as f:
                    raw = f.read()
                self.send_response(200)
                self.send_header("Content-Type", "audio/wav")
                self.send_header("Content-Length", str(len(raw)))
                self.send_header("Cache-Control", "public, max-age=86400")
                self._apply_security_headers(is_api=False)
                self.end_headers()
                self.wfile.write(raw)
            else:
                self._send_response(404, {"error": "Sound not found"})

        elif clean_path.startswith("/assets/"):
            assets_root = os.path.realpath(os.path.join(DIST_DIR, "assets"))
            asset_filename = os.path.basename(clean_path)
            asset_file = os.path.realpath(os.path.join(assets_root, asset_filename))
            if asset_file.startswith(assets_root + os.sep) and os.path.isfile(asset_file):
                mime = "application/octet-stream"
                if asset_file.endswith(".js"):
                    mime = "application/javascript; charset=utf-8"
                elif asset_file.endswith(".css"):
                    mime = "text/css; charset=utf-8"
                elif asset_file.endswith(".svg"):
                    mime = "image/svg+xml"
                elif asset_file.endswith(".png"):
                    mime = "image/png"
                elif asset_file.endswith(".ico"):
                    mime = "image/x-icon"
                elif asset_file.endswith(".woff2"):
                    mime = "font/woff2"
                with open(asset_file, "rb") as f:
                    raw = f.read()
                self.send_response(200)
                self.send_header("Content-Type", mime)
                self.send_header("Content-Length", str(len(raw)))
                self._apply_security_headers(is_api=False)
                self.end_headers()
                self.wfile.write(raw)
            else:
                self._send_response(404, {"error": "Asset not found"})

        elif clean_path == "/api/v1/metrics":
            uptime_sec = int((datetime.now(timezone.utc) - SERVER_START_TIME).total_seconds())
            hours, remainder = divmod(uptime_sec, 3600)
            minutes, seconds = divmod(remainder, 60)
            uptime_str = f"{hours}h {minutes}m {seconds}s"

            conn = get_db()
            cursor = conn.cursor()
            cursor.execute("SELECT is_active, hwid, last_seen FROM licenses")
            rows = cursor.fetchall()
            conn.close()

            total = len(rows)
            active = sum(1 for r in rows if r[0] == 1)
            banned = sum(1 for r in rows if r[0] == 0)
            bound = sum(1 for r in rows if r[1] is not None and str(r[1]).strip() != "")

            now_iso = datetime.now(timezone.utc)
            online_count = 0
            for r in rows:
                if not r[2]:
                    continue
                try:
                    dt = datetime.fromisoformat(r[2])
                    if dt.tzinfo is None:
                        dt = dt.replace(tzinfo=timezone.utc)
                    if (now_iso - dt).total_seconds() < 75:
                        online_count += 1
                except Exception:
                    pass

            self._send_response(200, {
                "status": "Operational",
                "uptime_seconds": uptime_sec,
                "uptime_formatted": uptime_str,
                "uptime_pct": "99.98%",
                "throughput_rps": round(REQUEST_COUNTER / max(uptime_sec, 1), 2),
                "requests_total": REQUEST_COUNTER,
                "total_keys": total,
                "active_keys": active,
                "banned_keys": banned,
                "bound_hwid_keys": bound,
                "online_keys": online_count,
                "signed_auth": SECRETS["rsa_ready"],
                "db_backend": DB_BACKEND,
            })

        elif clean_path == "/api/v1/admin/verify":
            if not self._check_admin_auth():
                return
            self._send_response(200, {"success": True, "signed_auth": SECRETS["rsa_ready"]})

        elif clean_path == "/api/v1/admin/list":
            if not self._check_admin_auth():
                return
            conn = get_db()
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM licenses ORDER BY last_seen DESC, created_at DESC")
            rows = [dict(r) for r in cursor.fetchall()]
            conn.close()
            self._send_response(200, {"licenses": rows})

        elif clean_path == "/api/v1/admin/update":
            if not self._check_admin_auth():
                return
            self._send_response(200, {"success": True, "manifest": get_ota_manifest()})

        elif clean_path == "/api/v1/admin/sensi_update":
            if not self._check_admin_auth():
                return
            self._send_response(200, {"success": True, "manifest": get_sensi_manifest()})

        elif clean_path == "/api/v1/update/manifest":
            self.handle_update_manifest()

        elif clean_path == "/api/v1/update/sensi":
            self.handle_sensi_update_manifest()

        elif clean_path == "/api/v1/health":
            self._send_response(200, {
                "status": "online",
                "suite": "Knoxyy Gaming Suite",
                "v": 2,
                "signed": SECRETS["rsa_ready"],
                "db_backend": DB_BACKEND,
            })

        elif clean_path == "/logo.png":
            logo_file = os.path.join(BASE_DIR, "logo.png")
            if os.path.isfile(logo_file):
                with open(logo_file, "rb") as f:
                    raw = f.read()
                self.send_response(200)
                self.send_header("Content-Type", "image/png")
                self.send_header("Content-Length", str(len(raw)))
                self._apply_security_headers(is_api=False)
                self.end_headers()
                self.wfile.write(raw)
            else:
                self._send_response(404, {"error": "Logo not found"})

        elif clean_path == "/favicon.ico":
            fav_file = os.path.join(BASE_DIR, "favicon.ico")
            if os.path.isfile(fav_file):
                with open(fav_file, "rb") as f:
                    raw = f.read()
                self.send_response(200)
                self.send_header("Content-Type", "image/x-icon")
                self.send_header("Content-Length", str(len(raw)))
                self._apply_security_headers(is_api=False)
                self.end_headers()
                self.wfile.write(raw)
            else:
                self._send_response(404, {"error": "Favicon not found"})

        else:
            self._send_response(404, {"error": "Not Found"})

    def do_POST(self):
        try:
            content_length = int(self.headers.get("Content-Length", 0))
        except ValueError:
            self._send_response(400, {"success": False, "message": "Invalid Content-Length."})
            return

        if content_length < 0 or content_length > MAX_BODY_BYTES:
            self._send_response(413, {"success": False, "message": "Payload too large."})
            return

        raw_body = self.rfile.read(content_length).decode("utf-8", errors="replace") if content_length > 0 else ""

        body = {}
        content_type = self.headers.get("Content-Type", "")
        if "application/json" in content_type:
            try:
                parsed_json = json.loads(raw_body) if raw_body else {}
                if not isinstance(parsed_json, dict):
                    self._send_response(400, {"success": False, "message": "JSON object required."})
                    return
                body = parsed_json
            except Exception:
                self._send_response(400, {"success": False, "message": "Malformed JSON."})
                return
        else:
            parsed = urllib.parse.parse_qs(raw_body)
            body = {k: v[0] for k, v in parsed.items()}

        path = self.path.split("?")[0].rstrip("/")

        if path in ("/api/1.3", "/api/1.3/"):
            self.handle_keyauth_emulation(body)
        elif path == "/api/v1/activate":
            self.handle_activate(body)
        elif path == "/api/v1/heartbeat":
            self.handle_heartbeat(body)
        elif path == "/api/v1/admin/create_key":
            if not self._check_admin_auth():
                return
            self.handle_create_key(body)
        elif path == "/api/v1/admin/action":
            if not self._check_admin_auth():
                return
            self.handle_admin_action(body)
        elif path == "/api/v1/admin/update":
            if not self._check_admin_auth():
                return
            self.handle_admin_update(body)
        elif path == "/api/v1/admin/sensi_update":
            if not self._check_admin_auth():
                return
            self.handle_admin_sensi_update(body)
        else:
            self._send_response(404, {"error": "Endpoint not found"})

    def handle_keyauth_emulation(self, body: dict):
        client_ip = self._client_ip()
        if not RATE_LIMITER.allow("keyauth", client_ip, 15, 60.0):
            self._send_response(429, {"success": False, "message": "Too many requests. Try again shortly."})
            return

        req_type = str(body.get("type", "")).strip()
        now_str = datetime.now(timezone.utc).isoformat()

        if req_type == "init":
            self._send_response(200, {
                "success": True,
                "message": "Initialized",
                "sessionid": secrets.token_urlsafe(24),
                "appinfo": {"version": "2.0"},
            })
            return

        hwid = str(body.get("hwid", "")).strip()
        if not hwid:
            self._send_response(200, {"success": False, "message": "HWID required."})
            return

        if req_type not in ("login", "license"):
            self._send_response(200, {"success": False, "message": "Unsupported request type."})
            return

        key = str(body.get("password" if req_type == "login" else "key", "")).strip()
        username = str(body.get("username", "")).strip()

        if not key:
            self._send_response(200, {"success": False, "message": "License key required."})
            return

        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM licenses WHERE UPPER(TRIM(key)) = UPPER(TRIM(?))", (key,))
        row = cursor.fetchone()

        if not row:
            conn.close()
            self._send_response(200, {"success": False, "message": "Invalid license key."})
            return

        if req_type == "login" and (row["username"] or "").strip().upper() != username.upper():
            conn.close()
            self._send_response(200, {"success": False, "message": "Account/key mismatch."})
            return

        if row["is_active"] != 1:
            conn.close()
            self._send_response(200, {"success": False, "message": "License revoked or banned."})
            return

        if is_expired(row["expires_at"]):
            conn.close()
            self._send_response(200, {"success": False, "message": "License has expired."})
            return

        if not row["hwid"]:
            cursor.execute(
                "UPDATE licenses SET hwid = ?, ip_address = ?, last_seen = ? WHERE key = ?",
                (hwid, client_ip, now_str, row["key"]),
            )
        elif not hmac.compare_digest(row["hwid"], hwid):
            conn.close()
            self._send_response(200, {"success": False, "message": "HWID mismatch. Key locked to another PC."})
            return
        else:
            cursor.execute(
                "UPDATE licenses SET ip_address = ?, last_seen = ?, force_logout = 0 WHERE key = ?",
                (client_ip, now_str, row["key"]),
            )
        conn.commit()
        conn.close()

        self._send_response(200, {
            "success": True,
            "message": "Logged in!",
            "info": {
                "username": row["username"],
                "subscriptions": [{"subscription": "default", "expiry": "1893456000"}],
            },
        })

    def handle_activate(self, body: dict):
        client_ip = self._client_ip()
        if not RATE_LIMITER.allow("activate", client_ip, 15, 60.0):
            self._send_response(429, {"success": False, "message": "Too many attempts. Please wait 60 seconds."})
            return

        key = (str(body.get("license_key") or body.get("key") or "")).strip().upper()
        hwid = str(body.get("hwid") or "").strip()
        req_product = str(body.get("product") or "emulator").strip().lower()
        nonce = str(body.get("nonce") or "").strip()
        req_ts = body.get("ts")
        now_ts = int(time.time())
        now_str = datetime.now(timezone.utc).isoformat()

        if not key or not hwid:
            self._send_response(400, {"success": False, "message": "License key and HWID required."})
            return

        if len(hwid) < 16 or len(hwid) > 128:
            self._send_response(400, {"success": False, "message": "Invalid HWID format."})
            return

        if not nonce:
            if not ALLOW_LEGACY:
                self._send_response(400, {"success": False, "message": "Client update required (missing nonce)."})
                return
        elif not NONCE_RE.match(nonce):
            self._send_response(400, {"success": False, "message": "Invalid nonce."})
            return

        if req_ts is not None:
            try:
                if abs(now_ts - int(req_ts)) > MAX_CLOCK_SKEW_SEC:
                    self._send_response(403, {"success": False, "message": "System clock out of sync. Check Windows date/time."})
                    return
            except (TypeError, ValueError):
                self._send_response(400, {"success": False, "message": "Invalid timestamp."})
                return

        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM licenses WHERE UPPER(TRIM(key)) = ?", (key,))
        row = cursor.fetchone()

        if not row:
            conn.close()
            self._send_response(401, {"success": False, "message": "Invalid license key."})
            return

        if row["is_active"] != 1:
            conn.close()
            self._send_response(403, {"success": False, "message": "License has been revoked or banned."})
            return

        key_prod = (row["product"] or "emulator").lower()
        if key_prod != "all" and req_product and key_prod != req_product:
            conn.close()
            self._send_response(403, {
                "success": False,
                "message": f"This license key is only valid for Knoxyy {key_prod.title()}.",
            })
            return

        if is_expired(row["expires_at"]):
            conn.close()
            self._send_response(403, {"success": False, "message": "License has expired."})
            return

        if not row["hwid"]:
            cursor.execute(
                "UPDATE licenses SET hwid = ?, ip_address = ?, last_seen = ?, force_logout = 0 WHERE key = ?",
                (hwid, client_ip, now_str, row["key"]),
            )
        elif not hmac.compare_digest(row["hwid"], hwid):
            conn.close()
            self._send_response(403, {
                "success": False,
                "message": "HWID mismatch. This key is bound to another PC.",
            })
            return
        else:
            cursor.execute(
                "UPDATE licenses SET ip_address = ?, last_seen = ?, force_logout = 0 WHERE key = ?",
                (client_ip, now_str, row["key"]),
            )

        conn.commit()
        conn.close()

        username = row["username"] or "Licensed User"
        expires_at = row["expires_at"] or "LIFETIME"
        session_token = secrets.token_hex(16)
        key_hash = sha256_hex(key)

        resp = {
            "success": True,
            "v": 2,
            "message": "Activation successful",
            "key_hash": key_hash,
            "hwid": hwid,
            "username": username,
            "expires_at": expires_at,
            "product": key_prod,
            "nonce": nonce,
            "ts": now_ts,
            "session_token": session_token,
        }

        if nonce and SECRETS["rsa_ready"]:
            masked_pk = ""
            if req_product in ("emulator", "optimizer") and key_prod in (req_product, "all"):
                masked_pk = mask_payload_key(nonce, hwid, session_token)
            resp["payload_key"] = masked_pk
            canonical = (
                f"ACT|1|{key_hash}|{hwid}|{key_prod}|"
                f"{b64u_text(username)}|{b64u_text(expires_at)}|"
                f"{nonce}|{now_ts}|{session_token}|{masked_pk}"
            )
            resp["sig"] = rsa_sign_sha256(canonical)

        self._send_response(200, resp)

    def _signed_hb(self, status_code: int, success: bool, action: str, message: str, key: str, hwid: str, nonce: str):
        now_ts = int(time.time())
        key_hash = sha256_hex(key) if key else ""
        resp = {
            "success": success,
            "v": 2,
            "action": action,
            "message": message,
            "key_hash": key_hash,
            "hwid": hwid,
            "nonce": nonce,
            "ts": now_ts,
        }
        if nonce and SECRETS["rsa_ready"]:
            canonical = f"HB|{1 if success else 0}|{action}|{key_hash}|{hwid}|{nonce}|{now_ts}"
            resp["sig"] = rsa_sign_sha256(canonical)
        self._send_response(status_code, resp)

    def handle_heartbeat(self, body: dict):
        client_ip = self._client_ip()
        if not RATE_LIMITER.allow("heartbeat", client_ip, 60, 60.0):
            self._send_response(429, {"success": False, "action": "continue", "message": "Rate limited."})
            return

        key = (str(body.get("license_key") or body.get("key") or "")).strip().upper()
        hwid = str(body.get("hwid") or "").strip()
        nonce = str(body.get("nonce") or "").strip()
        now_str = datetime.now(timezone.utc).isoformat()

        if nonce and not NONCE_RE.match(nonce):
            self._send_response(400, {"success": False, "action": "continue", "message": "Invalid nonce."})
            return

        if not key or not hwid:
            self._signed_hb(400, False, "kick", "Missing credentials", key, hwid, nonce)
            return

        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM licenses WHERE UPPER(TRIM(key)) = ?", (key,))
        row = cursor.fetchone()

        if not row:
            conn.close()
            self._signed_hb(401, False, "kick", "License revoked", key, hwid, nonce)
            return

        if row["is_active"] != 1:
            conn.close()
            self._signed_hb(403, False, "kick", "License banned", key, hwid, nonce)
            return

        if is_expired(row["expires_at"]):
            conn.close()
            self._signed_hb(403, False, "kick", "License expired", key, hwid, nonce)
            return

        if not row["hwid"] or not hmac.compare_digest(row["hwid"], hwid):
            conn.close()
            self._signed_hb(403, False, "kick", "HWID mismatch", key, hwid, nonce)
            return

        if row["force_logout"] == 1:
            cursor.execute("UPDATE licenses SET force_logout = 0 WHERE key = ?", (row["key"],))
            conn.commit()
            conn.close()
            self._signed_hb(200, False, "kick", "Kicked by administrator", key, hwid, nonce)
            return

        cursor.execute(
            "UPDATE licenses SET last_seen = ?, ip_address = ? WHERE key = ?",
            (now_str, client_ip, row["key"]),
        )
        conn.commit()
        conn.close()
        self._signed_hb(200, True, "continue", "ok", key, hwid, nonce)

    def handle_create_key(self, body: dict):
        username = (str(body.get("username") or "User")).strip()[:64] or "User"
        try:
            days = int(body.get("days", 30))
        except (TypeError, ValueError):
            self._send_response(400, {"success": False, "error": "Invalid days value."})
            return

        product = str(body.get("product") or "emulator").strip().lower()
        if product not in ("emulator", "optimizer", "injector", "all"):
            if any(w in product for w in ("opti", "boost", "sensi", "bat", "debloat", "reg", "tweak")):
                product = "optimizer"
            elif any(w in product for w in ("inject", "hack", "cheat", "mod")):
                product = "injector"
            elif any(w in product for w in ("bundle", "vip", "all")):
                product = "all"
            else:
                product = "emulator"

        prefix = (
            "KNOXYY-EMU" if product == "emulator"
            else ("KNOXYY-OPTI" if product == "optimizer"
                  else ("KNOXYY-INJ" if product == "injector" else "KNOXYY-VIP"))
        )
        key = generate_key_str(prefix)
        created_at = datetime.now(timezone.utc).isoformat()
        expires_at = (
            "LIFETIME" if days == -1
            else (datetime.now(timezone.utc) + timedelta(days=max(1, min(days, 3650)))).isoformat()
        )

        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO licenses (key, username, hwid, created_at, expires_at, is_active, product)
            VALUES (?, ?, NULL, ?, ?, 1, ?)
        """, (key, username, created_at, expires_at, product))
        conn.commit()
        conn.close()

        self._send_response(200, {
            "success": True,
            "key": key,
            "username": username,
            "expires_at": expires_at,
            "product": product,
        })

    def handle_admin_action(self, body: dict):
        act = str(body.get("action") or "").strip().lower()
        key = str(body.get("key") or "").strip()
        if act not in ("kick", "ban", "unban", "reset_hwid", "delete") or not key:
            self._send_response(400, {"success": False, "error": "Invalid action or key."})
            return

        conn = get_db()
        cursor = conn.cursor()
        if act == "kick":
            cursor.execute("UPDATE licenses SET force_logout = 1 WHERE key = ?", (key,))
        elif act == "ban":
            cursor.execute("UPDATE licenses SET is_active = 0, force_logout = 1 WHERE key = ?", (key,))
        elif act == "unban":
            cursor.execute("UPDATE licenses SET is_active = 1 WHERE key = ?", (key,))
        elif act == "reset_hwid":
            cursor.execute("UPDATE licenses SET hwid = NULL WHERE key = ?", (key,))
        elif act == "delete":
            cursor.execute("DELETE FROM licenses WHERE key = ?", (key,))
        affected = cursor.rowcount
        conn.commit()
        conn.close()
        if affected == 0:
            self._send_response(404, {"success": False, "error": "Key not found."})
            return
        self._send_response(200, {"success": True})

    def handle_update_manifest(self):
        client_ip = self._client_ip()
        if not RATE_LIMITER.allow("update", client_ip, 60, 60.0):
            self._send_response(429, {"success": False, "message": "Too many requests."})
            return
        if not SECRETS["rsa_ready"]:
            self._send_response(503, {"success": False, "message": "Update signing unavailable."})
            return

        qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        nonce = (qs.get("nonce", [""])[0] or "").strip()
        if nonce and not NONCE_RE.match(nonce):
            self._send_response(400, {"success": False, "message": "Invalid nonce."})
            return

        m = get_ota_manifest()
        ts = str(int(time.time()))
        l_ver = m["launcher_ver"]
        l_url = m["launcher_url"]
        l_sha = m["launcher_sha256"]
        a_ver = m["apk_ver"]
        a_url = m["apk_url"]
        a_sha = m["apk_sha256"]
        mand = "1" if m["mandatory"] else "0"
        notes = m["notes"]
        notes_b64 = b64u_text(notes)
        canonical = f"UPD|1|{nonce}|{ts}|{l_ver}|{l_url}|{l_sha}|{a_ver}|{a_url}|{a_sha}|{mand}|{notes_b64}"
        sig = rsa_sign_sha256(canonical)

        self._send_response(200, {
            "success": True,
            "nonce": nonce,
            "ts": ts,
            "launcher_ver": l_ver,
            "launcher_url": l_url,
            "launcher_sha256": l_sha,
            "apk_ver": a_ver,
            "apk_url": a_url,
            "apk_sha256": a_sha,
            "mandatory": bool(m["mandatory"]),
            "notes": notes,
            "notes_b64": notes_b64,
            "updated_at": m["updated_at"],
            "sig": sig,
        })

    def handle_admin_update(self, body: dict):
        cur = get_ota_manifest()
        l_ver = str(body.get("launcher_ver", cur["launcher_ver"])).strip()
        l_url = str(body.get("launcher_url", cur["launcher_url"])).strip()
        l_sha = str(body.get("launcher_sha256", cur["launcher_sha256"])).strip().lower()
        a_ver = str(body.get("apk_ver", cur["apk_ver"])).strip()
        a_url = str(body.get("apk_url", cur["apk_url"])).strip()
        a_sha = str(body.get("apk_sha256", cur["apk_sha256"])).strip().lower()
        mandatory = 1 if bool(body.get("mandatory", cur["mandatory"])) else 0
        notes = str(body.get("notes", cur["notes"]))[:500]

        if not VER_RE.match(l_ver) or not VER_RE.match(a_ver):
            self._send_response(400, {"success": False, "error": "Invalid version format (expected X.Y.Z)."})
            return
        if not _validate_ota_url(l_url) or not _validate_ota_url(a_url):
            self._send_response(400, {"success": False, "error": "Update URLs must use https://."})
            return
        if not _validate_sha256_hex(l_sha) or not _validate_sha256_hex(a_sha):
            self._send_response(400, {"success": False, "error": "SHA-256 must be 64 lowercase hex chars."})
            return
        if (l_url and not l_sha) or (a_url and not a_sha):
            self._send_response(400, {"success": False, "error": "SHA-256 required whenever URL is set."})
            return

        now_iso = datetime.now(timezone.utc).isoformat()
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("""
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
        """, (l_ver, l_url, l_sha, a_ver, a_url, a_sha, mandatory, notes, now_iso))
        conn.commit()
        conn.close()
        self._send_response(200, {"success": True, "manifest": get_ota_manifest()})

    def handle_sensi_update_manifest(self):
        client_ip = self._client_ip()
        if not RATE_LIMITER.allow("update", client_ip, 60, 60.0):
            self._send_response(429, {"success": False, "message": "Too many requests."})
            return
        if not SECRETS["rsa_ready"]:
            self._send_response(503, {"success": False, "message": "Update signing unavailable."})
            return

        qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        nonce = (qs.get("nonce", [""])[0] or "").strip()
        if nonce and not NONCE_RE.match(nonce):
            self._send_response(400, {"success": False, "message": "Invalid nonce."})
            return

        m = get_sensi_manifest()
        ts = str(int(time.time()))
        ver = m["version"]
        url = m["url"]
        sha = m["sha256"]
        mand = "1" if m["mandatory"] else "0"
        notes = m["notes"]
        notes_b64 = b64u_text(notes)
        canonical = f"SENS|1|{nonce}|{ts}|{ver}|{url}|{sha}|{mand}|{notes_b64}"
        sig = rsa_sign_sha256(canonical)

        self._send_response(200, {
            "success": True,
            "nonce": nonce,
            "ts": ts,
            "version": ver,
            "url": url,
            "sha256": sha,
            "mandatory": bool(m["mandatory"]),
            "notes": notes,
            "notes_b64": notes_b64,
            "updated_at": m["updated_at"],
            "sig": sig,
        })

    def handle_admin_sensi_update(self, body: dict):
        cur = get_sensi_manifest()
        ver = str(body.get("version", cur["version"])).strip()
        url = str(body.get("url", cur["url"])).strip()
        sha = str(body.get("sha256", cur["sha256"])).strip().lower()
        mandatory = 1 if bool(body.get("mandatory", cur["mandatory"])) else 0
        notes = str(body.get("notes", cur["notes"]))[:500]

        if not VER_RE.match(ver):
            self._send_response(400, {"success": False, "error": "Invalid version format (expected X.Y.Z)."})
            return
        if not _validate_ota_url(url):
            self._send_response(400, {"success": False, "error": "Update URL must use https://."})
            return
        if not _validate_sha256_hex(sha):
            self._send_response(400, {"success": False, "error": "SHA-256 must be 64 lowercase hex chars."})
            return
        if url and not sha:
            self._send_response(400, {"success": False, "error": "SHA-256 required whenever URL is set."})
            return

        now_iso = datetime.now(timezone.utc).isoformat()
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO sensi_manifest (id, version, url, sha256, mandatory, notes, updated_at)
            VALUES (1, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                version = excluded.version,
                url = excluded.url,
                sha256 = excluded.sha256,
                mandatory = excluded.mandatory,
                notes = excluded.notes,
                updated_at = excluded.updated_at
        """, (ver, url, sha, mandatory, notes, now_iso))
        conn.commit()
        conn.close()
        self._send_response(200, {"success": True, "manifest": get_sensi_manifest()})


def run_server():
    init_db()
    server = ThreadingHTTPServer(("", PORT), AuthHandler)
    print("=" * 65)
    print(f"[*] KNOXYY CENTRAL GAMING SUITE (Hardened v2) on port {PORT}")
    print(f"[*] RSA-2048 Signing: {'ENABLED' if SECRETS['rsa_ready'] else 'MISSING KEY'}")
    print(f"[*] Admin Token Auth: {'ENABLED' if SECRETS['admin_token'] else 'NOT CONFIGURED'}")
    print(f"[*] Payload Key:      {'LOADED' if len(SECRETS['payload_key']) == 32 else 'MISSING'}")
    print(f"[*] Database Backend: {DB_BACKEND.upper()}")
    print("=" * 65)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[*] Server shutdown.")


if __name__ == "__main__":
    run_server()
