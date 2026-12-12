const { contextBridge, ipcRenderer } = require("electron");

/**
 * Strictly scoped preload bridge for Aaiyra Dual Display.
 * Never exposes Node.js APIs, filesystem, child_process, or unrestricted IPC.
 */
contextBridge.exposeInMainWorld("aaiyraDesktop", Object.freeze({
  openDashboard: () => ipcRenderer.send("aaiyra:open-dashboard"),
  closeFloating: () => ipcRenderer.send("aaiyra:close-floating"),
  minimizeFloating: () => ipcRenderer.send("aaiyra:minimize-floating"),
  isElectron: true,
}));
