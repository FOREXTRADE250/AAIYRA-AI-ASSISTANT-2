# Aaiyra AI — Windows Companion Service

Local desktop agent enabling Aaiyra to open approved Windows applications, manage windows, capture screenshots for live visual understanding, inspect battery/system stats, and perform confirmed keyboard/mouse actions directly on Prince's Windows PC.

> Made by Sudhanshu

## Quick Start (Windows 10 / 11)

1. Install Python 3.10+ from [python.org](https://www.python.org/downloads/).
2. Open PowerShell inside `windows-companion/`:
   ```powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   ```
3. (Optional) Set a custom token before starting:
   ```powershell
   $env:AAIYRA_AGENT_TOKEN="aaiyra-prince-local-token"
   ```
4. Start the companion agent:
   ```powershell
   python aaiyra_agent.py
   ```
5. Verify it is listening on `http://127.0.0.1:8765/health`.
6. In the Aaiyra web app, open **Windows PC**, ensure the token matches, and click **Connect**.

## Security Guarantees

- Binds strictly to `127.0.0.1:8765` (loopback only).
- Requires `X-Aaiyra-Token` on every control route.
- Uses an explicit application allowlist (`notepad`, `calculator`, `paint`, `explorer`, `chrome`, `youtube`, `instagram`, `whatsapp`, `telegram`, `settings`, `trading`, `vscode`, `spotify`) with `shell=False`.
- Never executes arbitrary PowerShell, CMD, or unrestricted filesystem deletes.
- Supports immediate **Emergency Stop** (`POST /emergency-stop`) from the web UI.
