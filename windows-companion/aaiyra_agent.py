"""
Aaiyra AI — Local Windows Companion Service
Owner: Prince | Developer Credit: Made by Sudhanshu

Runs strictly on http://127.0.0.1:8765 with X-Aaiyra-Token authentication,
strict application allowlists, and zero arbitrary shell/CMD/PowerShell execution.
"""

from __future__ import annotations

import asyncio
import base64
import io
import os
import platform
import subprocess
import time
import webbrowser
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

import psutil
from fastapi import FastAPI, Header, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

try:
    import mss
    from PIL import Image
except ImportError:
    mss = None
    Image = None

try:
    import pygetwindow as gw
except ImportError:
    gw = None

try:
    import pyautogui
    pyautogui.FAILSAFE = True
except ImportError:
    pyautogui = None


HOST = "127.0.0.1"
PORT = 8765
AGENT_TOKEN = os.environ.get("AAIYRA_AGENT_TOKEN", "aaiyra-prince-local-token")

# Strict allowlist — no arbitrary shell commands or unapproved binaries
APPROVED_APPS: Dict[str, Dict[str, Any]] = {
    "notepad": {"type": "exe", "cmd": ["notepad.exe"], "proc": ["notepad.exe"]},
    "calculator": {"type": "exe", "cmd": ["calc.exe"], "proc": ["CalculatorApp.exe", "calc.exe"]},
    "paint": {"type": "exe", "cmd": ["mspaint.exe"], "proc": ["mspaint.exe"]},
    "explorer": {"type": "exe", "cmd": ["explorer.exe"], "proc": ["explorer.exe"]},
    "chrome": {
        "type": "paths",
        "paths": [
            r"C:\Program Files\Google\Chrome\Application\chrome.exe",
            r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
            os.path.expandvars(r"%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"),
        ],
        "proc": ["chrome.exe"],
    },
    "edge": {
        "type": "paths",
        "paths": [
            r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
            r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        ],
        "proc": ["msedge.exe"],
    },
    "firefox": {
        "type": "paths",
        "paths": [
            r"C:\Program Files\Mozilla Firefox\firefox.exe",
            r"C:\Program Files (x86)\Mozilla Firefox\firefox.exe",
        ],
        "proc": ["firefox.exe"],
    },
    "youtube": {"type": "url", "url": "https://www.youtube.com"},
    "instagram": {"type": "url", "url": "https://www.instagram.com"},
    "whatsapp": {"type": "uri_or_url", "uri": "whatsapp:", "url": "https://web.whatsapp.com"},
    "telegram": {
        "type": "paths",
        "paths": [
            os.path.expandvars(r"%APPDATA%\Telegram Desktop\Telegram.exe"),
            os.path.expandvars(r"%LOCALAPPDATA%\Telegram Desktop\Telegram.exe"),
        ],
        "fallback_url": "https://web.telegram.org",
        "proc": ["Telegram.exe"],
    },
    "settings": {"type": "uri_or_url", "uri": "ms-settings:", "url": None},
    "trading": {"type": "url", "url": "https://www.tradingview.com"},
    "vscode": {
        "type": "paths",
        "paths": [
            os.path.expandvars(r"%LOCALAPPDATA%\Programs\Microsoft VS Code\Code.exe"),
            r"C:\Program Files\Microsoft VS Code\Code.exe",
        ],
        "proc": ["Code.exe"],
    },
    "spotify": {
        "type": "paths",
        "paths": [
            os.path.expandvars(r"%APPDATA%\Spotify\Spotify.exe"),
        ],
        "fallback_url": "https://open.spotify.com",
        "proc": ["Spotify.exe"],
    },
}

SAFE_HOTKEYS = {
    "ctrl", "alt", "shift", "win", "enter", "tab", "esc", "escape",
    "space", "backspace", "up", "down", "left", "right",
    "c", "v", "x", "z", "a", "s", "f", "w", "t",
}


class AgentState:
    paused: bool = False
    allow_screen_capture: bool = True
    allow_input_control: bool = True
    last_command: str = "Agent initialized"
    last_command_at: str = datetime.now().isoformat()


state = AgentState()

app = FastAPI(title="Aaiyra Windows Companion", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


def verify_token(x_aaiyra_token: Optional[str]):
    if not x_aaiyra_token or x_aaiyra_token != AGENT_TOKEN:
        raise HTTPException(status_code=401, detail="Invalid or missing X-Aaiyra-Token.")
    if state.paused:
        raise HTTPException(
            status_code=423,
            detail="Windows Agent is paused via Emergency Stop. Resume locally or via /resume.",
        )


class OpenAppRequest(BaseModel):
    app_name: str


class CloseAppRequest(BaseModel):
    app_name: str


class SwitchAppRequest(BaseModel):
    window_query: str


class WindowControlRequest(BaseModel):
    action: str  # minimize | maximize | restore
    window_query: Optional[str] = None


class MouseActionRequest(BaseModel):
    action: str  # click | double_click | right_click | scroll
    x: Optional[int] = None
    y: Optional[int] = None
    scroll_amount: Optional[int] = 0


class KeyboardActionRequest(BaseModel):
    action: str  # type_text | press_key | hotkey
    text: Optional[str] = None
    keys: Optional[List[str]] = None


class FindFilesRequest(BaseModel):
    query: str


@app.get("/health")
def health():
    return {
        "status": "ok",
        "pc_connected": True,
        "paused": state.paused,
        "hostname": platform.node(),
        "os": f"{platform.system()} {platform.release()}",
        "approved_apps": list(APPROVED_APPS.keys()),
        "last_command": state.last_command,
        "last_command_at": state.last_command_at,
        "timestamp": datetime.now().isoformat(),
    }


@app.post("/emergency-stop")
def emergency_stop(x_aaiyra_token: Optional[str] = Header(default=None)):
    if not x_aaiyra_token or x_aaiyra_token != AGENT_TOKEN:
        raise HTTPException(status_code=401, detail="Invalid or missing X-Aaiyra-Token.")
    state.paused = True
    state.last_command = "Emergency Stop activated"
    state.last_command_at = datetime.now().isoformat()
    return {"ok": True, "paused": True, "message": "All PC control paused immediately."}


@app.post("/resume")
def resume(x_aaiyra_token: Optional[str] = Header(default=None)):
    if not x_aaiyra_token or x_aaiyra_token != AGENT_TOKEN:
        raise HTTPException(status_code=401, detail="Invalid or missing X-Aaiyra-Token.")
    state.paused = False
    state.last_command = "Agent resumed"
    state.last_command_at = datetime.now().isoformat()
    return {"ok": True, "paused": False, "message": "PC control resumed."}


@app.post("/open-app")
def open_app(req: OpenAppRequest, x_aaiyra_token: Optional[str] = Header(default=None)):
    verify_token(x_aaiyra_token)
    key = req.app_name.strip().lower()
    if key not in APPROVED_APPS:
        raise HTTPException(
            status_code=400,
            detail=f"Application '{req.app_name}' is not in the approved allowlist: {list(APPROVED_APPS.keys())}",
        )

    spec = APPROVED_APPS[key]
    try:
        if spec["type"] == "exe":
            subprocess.Popen(spec["cmd"], shell=False)
        elif spec["type"] == "paths":
            launched = False
            for candidate in spec["paths"]:
                if os.path.exists(candidate):
                    subprocess.Popen([candidate], shell=False)
                    launched = True
                    break
            if not launched:
                if "fallback_url" in spec:
                    webbrowser.open(spec["fallback_url"])
                else:
                    raise HTTPException(status_code=404, detail=f"{key} executable not found on this PC.")
        elif spec["type"] == "url":
            webbrowser.open(spec["url"])
        elif spec["type"] == "uri_or_url":
            try:
                if hasattr(os, "startfile"):
                    os.startfile(spec["uri"])  # type: ignore[attr-defined]
                else:
                    raise OSError("startfile unavailable")
            except OSError:
                if spec.get("url"):
                    webbrowser.open(spec["url"])
                else:
                    raise

        state.last_command = f"Opened {key}"
        state.last_command_at = datetime.now().isoformat()
        return {"ok": True, "app_name": key, "message": f"Successfully opened {key} on desktop."}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to launch {key}: {exc}") from exc


@app.post("/close-app")
def close_app(req: CloseAppRequest, x_aaiyra_token: Optional[str] = Header(default=None)):
    verify_token(x_aaiyra_token)
    key = req.app_name.strip().lower()
    if key not in APPROVED_APPS:
        raise HTTPException(status_code=400, detail=f"Closing '{req.app_name}' is not permitted.")
    if key == "explorer":
        raise HTTPException(status_code=403, detail="Closing Windows Explorer shell is blocked for safety.")

    proc_names = [p.lower() for p in APPROVED_APPS[key].get("proc", [])]
    if not proc_names:
        raise HTTPException(status_code=400, detail=f"No closable desktop process mapped for {key}.")

    closed_count = 0
    for proc in psutil.process_iter(["name"]):
        try:
            pname = (proc.info.get("name") or "").lower()
            if pname in proc_names:
                proc.terminate()
                closed_count += 1
        except (psutil.NoSuchProcess, psutil.AccessDenied):
            continue

    state.last_command = f"Closed {key} ({closed_count} processes)"
    state.last_command_at = datetime.now().isoformat()
    return {"ok": True, "app_name": key, "closed_processes": closed_count}


@app.get("/screen-info")
def screen_info(x_aaiyra_token: Optional[str] = Header(default=None)):
    verify_token(x_aaiyra_token)
    if gw is None:
        return {"ok": True, "active_window": None, "windows": [], "note": "pygetwindow unavailable"}
    active = gw.getActiveWindow()
    titles = [t for t in gw.getAllTitles() if t and t.strip()]
    return {
        "ok": True,
        "active_window": active.title if active else None,
        "windows": titles[:30],
    }


@app.post("/switch-app")
def switch_app(req: SwitchAppRequest, x_aaiyra_token: Optional[str] = Header(default=None)):
    verify_token(x_aaiyra_token)
    if gw is None:
        raise HTTPException(status_code=501, detail="pygetwindow is not installed.")
    q = req.window_query.strip().lower()
    matches = [w for w in gw.getAllWindows() if w.title and q in w.title.lower()]
    if not matches:
        raise HTTPException(status_code=404, detail=f"No open window matching '{req.window_query}'.")
    win = matches[0]
    try:
        if win.isMinimized:
            win.restore()
        win.activate()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Could not focus window: {exc}") from exc
    state.last_command = f"Switched to {win.title}"
    state.last_command_at = datetime.now().isoformat()
    return {"ok": True, "window_title": win.title}


@app.post("/window-control")
def window_control(req: WindowControlRequest, x_aaiyra_token: Optional[str] = Header(default=None)):
    verify_token(x_aaiyra_token)
    if gw is None:
        raise HTTPException(status_code=501, detail="pygetwindow is not installed.")
    win = None
    if req.window_query:
        q = req.window_query.strip().lower()
        matches = [w for w in gw.getAllWindows() if w.title and q in w.title.lower()]
        win = matches[0] if matches else None
    else:
        win = gw.getActiveWindow()
    if not win:
        raise HTTPException(status_code=404, detail="Target window not found.")

    action = req.action.strip().lower()
    if action == "minimize":
        win.minimize()
    elif action == "maximize":
        win.maximize()
    elif action == "restore":
        win.restore()
    else:
        raise HTTPException(status_code=400, detail="action must be minimize, maximize, or restore.")

    state.last_command = f"{action.title()} window: {win.title}"
    state.last_command_at = datetime.now().isoformat()
    return {"ok": True, "action": action, "window_title": win.title}


@app.post("/capture-screen")
def capture_screen(x_aaiyra_token: Optional[str] = Header(default=None)):
    verify_token(x_aaiyra_token)
    if not state.allow_screen_capture:
        raise HTTPException(status_code=403, detail="Screen capture is disabled in agent settings.")
    if mss is None or Image is None:
        raise HTTPException(status_code=501, detail="mss and Pillow are required for screen capture.")

    with mss.mss() as sct:
        monitor = sct.monitors[1]
        raw = sct.grab(monitor)
        img = Image.frombytes("RGB", raw.size, raw.bgra, "raw", "BGRX")
        img.thumbnail((1280, 720))
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=75)
        b64 = base64.b64encode(buf.getvalue()).decode("ascii")

    state.last_command = "Captured screen frame"
    state.last_command_at = datetime.now().isoformat()
    return {"ok": True, "mime_type": "image/jpeg", "image_base64": b64}


@app.post("/mouse")
def mouse_action(req: MouseActionRequest, x_aaiyra_token: Optional[str] = Header(default=None)):
    verify_token(x_aaiyra_token)
    if not state.allow_input_control or pyautogui is None:
        raise HTTPException(status_code=403, detail="Authorized mouse control unavailable.")

    act = req.action.strip().lower()
    if act == "click":
        pyautogui.click(x=req.x, y=req.y)
    elif act == "double_click":
        pyautogui.doubleClick(x=req.x, y=req.y)
    elif act == "right_click":
        pyautogui.rightClick(x=req.x, y=req.y)
    elif act == "scroll":
        pyautogui.scroll(int(req.scroll_amount or -300))
    else:
        raise HTTPException(status_code=400, detail="Unsupported mouse action.")

    state.last_command = f"Mouse {act}"
    state.last_command_at = datetime.now().isoformat()
    return {"ok": True, "action": act}


@app.post("/keyboard")
def keyboard_action(req: KeyboardActionRequest, x_aaiyra_token: Optional[str] = Header(default=None)):
    verify_token(x_aaiyra_token)
    if not state.allow_input_control or pyautogui is None:
        raise HTTPException(status_code=403, detail="Authorized keyboard control unavailable.")

    act = req.action.strip().lower()
    if act == "type_text":
        text = req.text or ""
        if len(text) > 500:
            raise HTTPException(status_code=400, detail="Text length limited to 500 characters per call.")
        pyautogui.write(text, interval=0.02)
    elif act in ("press_key", "hotkey"):
        keys = [k.lower().strip() for k in (req.keys or [])]
        if not keys or any(k not in SAFE_HOTKEYS for k in keys):
            raise HTTPException(status_code=400, detail="One or more keys are not in the safe key allowlist.")
        if act == "press_key":
            pyautogui.press(keys[0])
        else:
            pyautogui.hotkey(*keys)
    else:
        raise HTTPException(status_code=400, detail="Unsupported keyboard action.")

    state.last_command = f"Keyboard {act}"
    state.last_command_at = datetime.now().isoformat()
    return {"ok": True, "action": act}


@app.post("/find-files")
def find_files(req: FindFilesRequest, x_aaiyra_token: Optional[str] = Header(default=None)):
    verify_token(x_aaiyra_token)
    q = req.query.strip().lower()
    if len(q) < 2:
        raise HTTPException(status_code=400, detail="Query must be at least 2 characters.")

    home = Path.home()
    search_roots = [home / "Desktop", home / "Documents", home / "Downloads"]
    matches: List[Dict[str, Any]] = []

    for root in search_roots:
        if not root.exists():
            continue
        for dirpath, dirnames, filenames in os.walk(root):
            # Skip hidden/system folders
            dirnames[:] = [d for d in dirnames if not d.startswith(".") and d != "node_modules"]
            for name in filenames + dirnames:
                if q in name.lower():
                    full = Path(dirpath) / name
                    matches.append({
                        "name": name,
                        "path": str(full),
                        "is_dir": full.is_dir(),
                    })
                    if len(matches) >= 25:
                        break
            if len(matches) >= 25:
                break
        if len(matches) >= 25:
            break

    state.last_command = f"Searched files for '{req.query}'"
    state.last_command_at = datetime.now().isoformat()
    return {"ok": True, "matches": matches}


@app.get("/system-info")
def system_info(x_aaiyra_token: Optional[str] = Header(default=None)):
    verify_token(x_aaiyra_token)
    mem = psutil.virtual_memory()
    disk = psutil.disk_usage(str(Path.home().anchor or "/"))
    return {
        "ok": True,
        "hostname": platform.node(),
        "os": f"{platform.system()} {platform.release()}",
        "cpu_percent": psutil.cpu_percent(interval=0.2),
        "ram_used_gb": round(mem.used / (1024 ** 3), 2),
        "ram_total_gb": round(mem.total / (1024 ** 3), 2),
        "ram_percent": mem.percent,
        "disk_free_gb": round(disk.free / (1024 ** 3), 2),
        "uptime_minutes": int((time.time() - psutil.boot_time()) / 60),
    }


@app.get("/battery")
def battery_status(x_aaiyra_token: Optional[str] = Header(default=None)):
    verify_token(x_aaiyra_token)
    batt = psutil.sensors_battery()
    if batt is None:
        return {"ok": True, "available": False, "note": "Desktop PC without battery sensor"}
    return {
        "ok": True,
        "available": True,
        "percent": round(batt.percent, 1),
        "power_plugged": bool(batt.power_plugged),
        "secsleft": batt.secsleft,
    }


@app.websocket("/ws")
async def live_telemetry_ws(ws: WebSocket, token: Optional[str] = None):
    if not token or token != AGENT_TOKEN:
        await ws.close(code=1008)
        return
    await ws.accept()

    async def telemetry_loop():
        while True:
            batt = psutil.sensors_battery()
            active_title = None
            if gw is not None:
                try:
                    w = gw.getActiveWindow()
                    active_title = w.title if w else None
                except Exception:
                    active_title = None
            await ws.send_json({
                "type": "telemetry",
                "paused": state.paused,
                "active_window": active_title,
                "cpu_percent": psutil.cpu_percent(interval=None),
                "battery_percent": round(batt.percent, 1) if batt else None,
                "power_plugged": bool(batt.power_plugged) if batt else None,
                "last_command": state.last_command,
                "timestamp": datetime.now().isoformat(),
            })
            await asyncio.sleep(3)

    sender_task = asyncio.create_task(telemetry_loop())
    try:
        while True:
            msg = await ws.receive_json()
            action = msg.get("action")
            if action == "ping":
                await ws.send_json({"type": "pong", "timestamp": datetime.now().isoformat()})
            elif action == "emergency_stop":
                state.paused = True
                state.last_command = "Emergency Stop via WebSocket"
                state.last_command_at = datetime.now().isoformat()
                await ws.send_json({"type": "ack", "paused": True})
    except WebSocketDisconnect:
        sender_task.cancel()
        return
    except Exception:
        sender_task.cancel()
        return


if __name__ == "__main__":
    import uvicorn

    print(f"Starting Aaiyra Windows Companion on http://{HOST}:{PORT}")
    print(f"Using X-Aaiyra-Token: {AGENT_TOKEN}")
    uvicorn.run(app, host=HOST, port=PORT, log_level="info")
