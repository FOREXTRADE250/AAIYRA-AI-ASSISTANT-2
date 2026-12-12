const { app, BrowserWindow, ipcMain, session, screen } = require("electron");
const path = require("path");

const AAIYRA_BASE_URL = process.env.AAIYRA_APP_URL || "http://127.0.0.1:3000";

let dashboardWindow = null;
let floatingWindow = null;

function createWebPreferences() {
  return {
    preload: path.join(__dirname, "preload.js"),
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
    webSecurity: true,
  };
}

function createDashboardWindow() {
  if (dashboardWindow && !dashboardWindow.isDestroyed()) {
    if (dashboardWindow.isMinimized()) dashboardWindow.restore();
    dashboardWindow.focus();
    return dashboardWindow;
  }

  dashboardWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: "#06080E",
    title: "Aaiyra AI — Dashboard",
    webPreferences: createWebPreferences(),
  });

  dashboardWindow.loadURL(AAIYRA_BASE_URL);
  dashboardWindow.on("closed", () => {
    dashboardWindow = null;
  });
  return dashboardWindow;
}

function createFloatingWindow() {
  if (floatingWindow && !floatingWindow.isDestroyed()) {
    if (floatingWindow.isMinimized()) floatingWindow.restore();
    floatingWindow.show();
    floatingWindow.focus();
    return floatingWindow;
  }

  const primaryDisplay = screen.getPrimaryDisplay();
  const { width: workWidth, height: workHeight } = primaryDisplay.workAreaSize;
  const winWidth = 360;
  const winHeight = 520;

  floatingWindow = new BrowserWindow({
    width: winWidth,
    height: winHeight,
    x: Math.max(24, workWidth - winWidth - 28),
    y: Math.max(24, workHeight - winHeight - 28),
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    skipTaskbar: false,
    hasShadow: true,
    backgroundColor: "#00000000",
    title: "Aaiyra Floating Assistant",
    webPreferences: createWebPreferences(),
  });

  floatingWindow.setAlwaysOnTop(true, "floating");
  floatingWindow.loadURL(`${AAIYRA_BASE_URL}/?view=floating`);
  floatingWindow.on("closed", () => {
    floatingWindow = null;
  });
  return floatingWindow;
}

app.whenReady().then(() => {
  // Permit authorized media devices (microphone/camera/geolocation) from Aaiyra origin only
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    const url = webContents.getURL();
    const allowedOrigin = url.startsWith(AAIYRA_BASE_URL);
    const allowedPermissions = new Set(["media", "geolocation", "notifications"]);
    callback(allowedOrigin && allowedPermissions.has(permission));
  });

  createFloatingWindow();

  ipcMain.on("aaiyra:open-dashboard", () => {
    createDashboardWindow();
  });

  ipcMain.on("aaiyra:close-floating", () => {
    if (floatingWindow && !floatingWindow.isDestroyed()) {
      floatingWindow.minimize();
    }
  });

  ipcMain.on("aaiyra:minimize-floating", () => {
    if (floatingWindow && !floatingWindow.isDestroyed()) {
      floatingWindow.minimize();
    }
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createFloatingWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
