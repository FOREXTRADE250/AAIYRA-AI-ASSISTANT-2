# Aaiyra AI — Windows 11 Electron Dual-Display Wrapper

Owner: **Prince** | Developer Credit: **Made by Sudhanshu**

## Features
- Launches the compact, frameless, always-on-top **Floating Aaiyra Window** (`?view=floating`) anchored in the bottom-right corner of Windows 11.
- Opens the full **Aaiyra Dashboard** (`/`) via `window.aaiyraDesktop.openDashboard()` and minimizes/hides the floating window via `window.aaiyraDesktop.closeFloating()`.
- Enforces `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, and zero shell or unrestricted IPC access.

## Quick Start
1. Ensure the Aaiyra server is running (locally on `http://127.0.0.1:3000` or your deployed `AAIYRA_APP_URL`).
2. Inside `electron-app/`:
   ```powershell
   npm install
   $env:AAIYRA_APP_URL="http://127.0.0.1:3000"
   npm start
   ```
3. To build a Windows installer (`.exe`):
   ```powershell
   npm run build:win
   ```
