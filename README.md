![Knoxyy Control Portal](docs/knoxyy.svg)

# Knoxyy Auth System

Manage license keys, device bindings and client sessions from a single portal. The Python server serves the prebuilt React interface and stores license data in SQLite.

[Start the portal](#start-the-portal) · [Manage licenses](#manage-licenses) · [Frontend development](#frontend-development) · [Project files](#project-files)

## Start the portal

Run these commands from the repository root in PowerShell. The server uses the Python standard library. You only need Node.js to work on the frontend.

1. Configure `KNOXYY_ADMIN_TOKEN` in the server environment or use your existing private server configuration. Keep credentials out of Git.
2. Start the server with `python server.py`.
3. Open [the portal](http://127.0.0.1:8080/) and enter the configured admin token.

For a local design review with separate test data, use a new PowerShell session and these settings before starting the server.

```powershell
$env:KNOXYY_DB_FILE = Join-Path $env:TEMP ("knoxyy-preview-" + [guid]::NewGuid() + ".db")
$env:KNOXYY_ADMIN_TOKEN = Read-Host "Choose a temporary admin token"
python server.py
```

The default port is 8080. The server listens on all interfaces. Keep the test server on a trusted network, stop it with Ctrl+C and close the temporary shell when you finish. Client signing and payload delivery require their own server configuration.

## Manage licenses

| Workspace | What you can do |
| --- | --- |
| [Overview](http://127.0.0.1:8080/) | Check the last sync, search across products and review active, online or device-bound keys. |
| [Dashboards](http://127.0.0.1:8080/dashboard) | Open Emulator, Optimizer or Injector. Each view includes shared VIP keys, which appear once in Overview. |
| [Store](http://127.0.0.1:8080/pricing) | Review pack details and start a license with the appropriate product and duration. |
| [Settings](http://127.0.0.1:8080/settings) | Choose an accent, motion, density, sounds and default dashboard for this browser. |

Select **New license**, enter the username, check the product and duration, then generate the key. The portal displays it even if clipboard access is unavailable.

Use **Manage** on a license to review its hardware ID, kick a session, reset its device binding, ban or unban access, or delete the key. Each action asks for confirmation. Deletion is permanent.

The portal refreshes every five seconds. An active license appears online when the server has received a heartbeat within the last 75 seconds and no forced logout is pending.

## Frontend development

Keep the Python server running in one terminal. In a second terminal, run the following commands.

```powershell
cd frontend
npm ci
node --test tests/licenses.test.js
npm run dev
```

Open [the Vite development server](http://127.0.0.1:5173/). Run `npm run build` from `frontend/` to refresh the production files in `dist/`. Check the Python-served portal after rebuilding.

## Project files

| Path | Purpose |
| --- | --- |
| [server.py](server.py) | HTTP server, authentication, license actions and update endpoints |
| [frontend/src](frontend/src) | React views, license filters and shared styles |
| [dist](dist) | Browser assets served by Python |
| [client_auth.py](client_auth.py) | Client activation and heartbeat integration |
| [manage_licenses.py](manage_licenses.py) | Command-line license management |
| [automation_example.py](automation_example.py) | Example automation client for key creation |

[MIT license](LICENSE)
