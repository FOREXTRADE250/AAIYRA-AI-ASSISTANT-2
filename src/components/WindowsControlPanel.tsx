import React, { useState } from "react";
import {
  Activity,
  AppWindow,
  BatteryCharging,
  Cpu,
  Eye,
  EyeOff,
  FolderSearch,
  HardDrive,
  Keyboard,
  Maximize2,
  Minimize2,
  MousePointerClick,
  OctagonAlert,
  Play,
  Power,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  CORE_APPROVED_APPS,
  EXTENDED_APPROVED_APPS,
  type WindowsAgentClient,
} from "../services/windowsAgentClient";
import type {
  ActivityLogEntry,
  WindowsAgentConfig,
  WindowsAgentHealth,
} from "../types/aaiyra";

interface WindowsControlPanelProps {
  agentClient: WindowsAgentClient;
  config: WindowsAgentConfig;
  health: WindowsAgentHealth;
  logs: ActivityLogEntry[];
  onUpdateConfig: (next: WindowsAgentConfig) => void;
  onRefreshHealth: () => Promise<WindowsAgentHealth>;
  onEmergencyStop: () => Promise<void>;
  onLogAction: (tool: string, detail: string, status: "success" | "denied" | "error") => void;
  onSwitchToCompanions: () => void;
}

export const WindowsControlPanel: React.FC<WindowsControlPanelProps> = ({
  agentClient,
  config,
  health,
  logs,
  onUpdateConfig,
  onRefreshHealth,
  onEmergencyStop,
  onLogAction,
  onSwitchToCompanions,
}) => {
  const [showToken, setShowToken] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [lastCommandStatus, setLastCommandStatus] = useState<string>(
    health.lastCommand || "Ready for commands"
  );
  const [windowsList, setWindowsList] = useState<string[]>([]);
  const [activeWindow, setActiveWindow] = useState<string | null>(null);
  const [sysInfo, setSysInfo] = useState<{
    cpu_percent: number;
    ram_used_gb: number;
    ram_total_gb: number;
    ram_percent: number;
    disk_free_gb: number;
    uptime_minutes: number;
  } | null>(null);
  const [batteryInfo, setBatteryInfo] = useState<{
    available: boolean;
    percent?: number;
    power_plugged?: boolean;
    note?: string;
  } | null>(null);
  const [fileQuery, setFileQuery] = useState("");
  const [fileMatches, setFileMatches] = useState<Array<{ name: string; path: string; is_dir: boolean }>>([]);
  const [typeText, setTypeText] = useState("");

  const handleLaunchApp = async (appName: string) => {
    setBusyAction(`open:${appName}`);
    try {
      const res = await agentClient.openWindowsApp(appName);
      setLastCommandStatus(res.message);
      onLogAction("open_windows_app", res.message, "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to open app";
      setLastCommandStatus(msg);
      onLogAction("open_windows_app", msg, "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleCloseApp = async (appName: string) => {
    setBusyAction(`close:${appName}`);
    try {
      const res = await agentClient.closeWindowsApp(appName);
      const msg = `Closed ${res.app_name} (${res.closed_processes} processes)`;
      setLastCommandStatus(msg);
      onLogAction("close_windows_app", msg, "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to close app";
      setLastCommandStatus(msg);
      onLogAction("close_windows_app", msg, "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleInspectDesktop = async () => {
    setBusyAction("inspect");
    try {
      const [screen, sys, batt] = await Promise.all([
        agentClient.getScreenInformation(),
        agentClient.getSystemInfo(),
        agentClient.getBattery(),
      ]);
      setWindowsList(screen.windows || []);
      setActiveWindow(screen.active_window);
      setSysInfo(sys);
      setBatteryInfo(batt);
      setLastCommandStatus("Refreshed Windows desktop state");
      onLogAction("get_system_information", `Active window: ${screen.active_window || "None"}`, "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Desktop inspection failed";
      setLastCommandStatus(msg);
      onLogAction("get_system_information", msg, "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleSwitchWindow = async (title: string) => {
    try {
      const res = await agentClient.switchWindowsApp(title);
      setLastCommandStatus(`Switched focus to ${res.window_title}`);
      onLogAction("switch_windows_app", res.window_title, "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to switch window";
      setLastCommandStatus(msg);
    }
  };

  const handleWindowControl = async (action: "minimize" | "maximize" | "restore") => {
    try {
      const res = await agentClient.windowControl(action);
      setLastCommandStatus(`${res.action}d ${res.window_title}`);
      onLogAction("window_control", `${action}: ${res.window_title}`, "success");
    } catch (err) {
      setLastCommandStatus(err instanceof Error ? err.message : "Window control failed");
    }
  };

  const handleSearchFiles = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fileQuery.trim().length < 2) return;
    setBusyAction("files");
    try {
      const res = await agentClient.searchFiles(fileQuery.trim());
      setFileMatches(res.matches || []);
      setLastCommandStatus(`Found ${res.matches?.length || 0} file matches`);
      onLogAction("search_pc_files", `Query: ${fileQuery.trim()}`, "success");
    } catch (err) {
      setLastCommandStatus(err instanceof Error ? err.message : "File search failed");
    } finally {
      setBusyAction(null);
    }
  };

  const handleSendType = async () => {
    if (!typeText.trim()) return;
    try {
      await agentClient.performKeyboardAction({ action: "type_text", text: typeText });
      setLastCommandStatus(`Typed text into active Windows app`);
      onLogAction("perform_authorized_keyboard_action", `Typed ${typeText.length} chars`, "success");
      setTypeText("");
    } catch (err) {
      setLastCommandStatus(err instanceof Error ? err.message : "Keyboard action failed");
    }
  };

  return (
    <div className="space-y-6">
      {/* Connection & Safety Header */}
      <div className="rounded-xl border border-white/10 bg-[#0C101B] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-xl font-semibold text-white">Windows Companion Link</h2>
              <span
                className={`text-xs font-medium ${
                  health.connected ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {health.connected ? "PC Connected" : "PC Disconnected"}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-400">
              {health.connected
                ? `Connected to ${health.hostname || "Windows PC"} (${health.os || "Windows"}) · ${
                    health.paused ? "Paused by Emergency Stop" : "Active"
                  }`
                : health.error ||
                  "Start the local Windows companion script at http://127.0.0.1:8765 to open apps directly on your desktop."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={async () => {
                if (health.connected && config.pcControlEnabled) {
                  onUpdateConfig({ ...config, pcControlEnabled: false });
                  setLastCommandStatus("Disconnected PC Control locally");
                } else {
                  onUpdateConfig({ ...config, pcControlEnabled: true });
                  if (health.paused) {
                    await agentClient.resume().catch(() => {});
                  }
                  await onRefreshHealth();
                }
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-4 w-4" />
              {health.connected && config.pcControlEnabled ? "Disconnect" : "Connect"}
            </button>

            <button
              type="button"
              onClick={onEmergencyStop}
              className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-500 transition-colors whitespace-nowrap shrink-0"
            >
              <OctagonAlert className="h-4 w-4" />
              Emergency Stop
            </button>
          </div>
        </div>

        {/* Settings Row */}
        <div className="mt-6 grid grid-cols-1 gap-4 border-t border-white/10 pt-5 md:grid-cols-4">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Companion URL
            </label>
            <input
              type="url"
              value={config.baseUrl}
              onChange={(e) => onUpdateConfig({ ...config, baseUrl: e.target.value })}
              className="w-full rounded-lg border border-white/10 bg-[#06080E] px-3 py-2 text-sm font-mono text-slate-200 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              X-Aaiyra-Token
            </label>
            <div className="relative">
              <input
                type={showToken ? "text" : "password"}
                value={config.token}
                onChange={(e) => onUpdateConfig({ ...config, token: e.target.value })}
                className="w-full rounded-lg border border-white/10 bg-[#06080E] px-3 py-2 pr-9 text-sm font-mono text-slate-200 focus:border-violet-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowToken(!showToken)}
                aria-label="Toggle token visibility"
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white"
              >
                {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-white/10 bg-[#06080E] px-4 py-2.5">
            <div>
              <p className="text-sm font-medium text-white">PC Control</p>
              <p className="text-xs text-slate-400">Master desktop execution switch</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={config.pcControlEnabled}
              onClick={() =>
                onUpdateConfig({ ...config, pcControlEnabled: !config.pcControlEnabled })
              }
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                config.pcControlEnabled
                  ? "bg-violet-600 text-white"
                  : "bg-slate-800 text-slate-400"
              }`}
            >
              <Power className="h-3.5 w-3.5" />
              {config.pcControlEnabled ? "ON" : "OFF"}
            </button>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-white/10 bg-[#06080E] px-4 py-2.5">
            <div>
              <p className="text-sm font-medium text-white">Ask Before Open</p>
              <p className="text-xs text-slate-400">Confirm voice app launches</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={config.confirmBeforeOpenApp}
              onClick={() =>
                onUpdateConfig({ ...config, confirmBeforeOpenApp: !config.confirmBeforeOpenApp })
              }
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                config.confirmBeforeOpenApp
                  ? "bg-sky-600 text-white"
                  : "bg-slate-800 text-slate-400"
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {config.confirmBeforeOpenApp ? "Confirm" : "Auto"}
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 text-xs">
          <div className="text-slate-400">
            Last Command Status: <span className="font-mono text-slate-200">{lastCommandStatus}</span>
          </div>
          {!health.connected && (
            <button
              type="button"
              onClick={onSwitchToCompanions}
              className="text-sky-400 hover:text-sky-300 underline underline-offset-4 font-medium"
            >
              Get Windows Companion Installer &amp; Run Guide
            </button>
          )}
        </div>
      </div>

      {/* Approved Applications Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-white/10 bg-[#0C101B] p-6 lg:col-span-7">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-semibold text-white">Approved Windows Applications</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Core allowlist (notepad, calculator, paint, explorer, chrome) + desktop quick-launchers.
              </p>
            </div>
            <button
              type="button"
              onClick={handleInspectDesktop}
              disabled={!health.connected || !config.pcControlEnabled || busyAction === "inspect"}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/5 disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Activity className="h-3.5 w-3.5" />
              Sync Desktop
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {EXTENDED_APPROVED_APPS.map((app) => {
              const isCore = (CORE_APPROVED_APPS as readonly string[]).includes(app);
              return (
                <div
                  key={app}
                  className="flex items-center justify-between rounded-lg border border-white/10 bg-[#06080E] px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium capitalize text-white truncate">{app}</p>
                    <p className="text-[11px] text-slate-500">
                      {isCore ? "Core Verified" : "Desktop App"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleLaunchApp(app)}
                      disabled={!config.pcControlEnabled || busyAction === `open:${app}`}
                      title={`Open ${app}`}
                      className="rounded-md bg-violet-600/20 p-1.5 text-violet-300 hover:bg-violet-600 hover:text-white disabled:opacity-40 transition-colors"
                    >
                      <Play className="h-3.5 w-3.5" />
                    </button>
                    {app !== "explorer" && (
                      <button
                        type="button"
                        onClick={() => handleCloseApp(app)}
                        disabled={!config.pcControlEnabled || busyAction === `close:${app}`}
                        title={`Close ${app}`}
                        className="rounded-md bg-white/5 p-1.5 text-slate-400 hover:bg-rose-600/25 hover:text-rose-300 disabled:opacity-40 transition-colors"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Desktop Telemetry & Window Manager */}
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-xl border border-white/10 bg-[#0C101B] p-6">
            <h3 className="text-base font-semibold text-white mb-4">PC Hardware &amp; Windows</h3>
            {sysInfo ? (
              <div className="grid grid-cols-2 gap-3 mb-4">
                <div className="rounded-lg border border-white/10 bg-[#06080E] p-3">
                  <div className="flex items-center gap-1.5 text-xs text-slate-400">
                    <Cpu className="h-3.5 w-3.5" /> CPU Load
                  </div>
                  <p className="mt-1 text-lg font-mono font-semibold text-white">
                    {sysInfo.cpu_percent}%
                  </p>
                </div>
                <div className="rounded-lg border border-white/10 bg-[#06080E] p-3">
                  <div className="flex items-center gap-1.5 text-xs text-slate-400">
                    <HardDrive className="h-3.5 w-3.5" /> Memory
                  </div>
                  <p className="mt-1 text-lg font-mono font-semibold text-white">
                    {sysInfo.ram_used_gb}/{sysInfo.ram_total_gb} GB
                  </p>
                </div>
                <div className="rounded-lg border border-white/10 bg-[#06080E] p-3">
                  <div className="flex items-center gap-1.5 text-xs text-slate-400">
                    <BatteryCharging className="h-3.5 w-3.5" /> Battery
                  </div>
                  <p className="mt-1 text-lg font-mono font-semibold text-white">
                    {batteryInfo?.available
                      ? `${batteryInfo.percent}% ${batteryInfo.power_plugged ? "(AC)" : ""}`
                      : "AC Desktop"}
                  </p>
                </div>
                <div className="rounded-lg border border-white/10 bg-[#06080E] p-3">
                  <div className="flex items-center gap-1.5 text-xs text-slate-400">
                    <AppWindow className="h-3.5 w-3.5" /> Free Disk
                  </div>
                  <p className="mt-1 text-lg font-mono font-semibold text-white">
                    {sysInfo.disk_free_gb} GB
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-400 mb-4">
                Click &ldquo;Sync Desktop&rdquo; while connected to inspect live CPU, RAM, battery, and open windows.
              </p>
            )}

            <div className="flex items-center gap-2 mb-3">
              <button
                type="button"
                onClick={() => handleWindowControl("minimize")}
                disabled={!health.connected || !config.pcControlEnabled}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#06080E] px-3 py-1.5 text-xs text-slate-200 hover:bg-white/5 disabled:opacity-40"
              >
                <Minimize2 className="h-3.5 w-3.5" /> Minimize Active
              </button>
              <button
                type="button"
                onClick={() => handleWindowControl("maximize")}
                disabled={!health.connected || !config.pcControlEnabled}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#06080E] px-3 py-1.5 text-xs text-slate-200 hover:bg-white/5 disabled:opacity-40"
              >
                <Maximize2 className="h-3.5 w-3.5" /> Maximize Active
              </button>
            </div>

            {activeWindow && (
              <p className="text-xs text-slate-400 mb-2 truncate">
                Foreground: <span className="text-sky-400">{activeWindow}</span>
              </p>
            )}

            {windowsList.length > 0 && (
              <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                {windowsList.map((title, idx) => (
                  <button
                    key={`${title}-${idx}`}
                    type="button"
                    onClick={() => handleSwitchWindow(title)}
                    className="w-full text-left rounded-md border border-white/5 bg-[#06080E] px-2.5 py-1.5 text-xs text-slate-300 hover:border-violet-500/40 hover:text-white truncate"
                  >
                    {title}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Safe Input & File Search */}
          <div className="rounded-xl border border-white/10 bg-[#0C101B] p-6 space-y-4">
            <h3 className="text-base font-semibold text-white">Input &amp; File Search</h3>
            <form onSubmit={handleSearchFiles} className="flex gap-2">
              <input
                type="text"
                placeholder="Search Desktop / Documents / Downloads..."
                value={fileQuery}
                onChange={(e) => setFileQuery(e.target.value)}
                className="flex-1 rounded-lg border border-white/10 bg-[#06080E] px-3 py-2 text-xs text-slate-200 focus:border-violet-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!health.connected || !config.pcControlEnabled}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-xs font-medium text-white hover:bg-white/15 disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <FolderSearch className="h-3.5 w-3.5" /> Find
              </button>
            </form>

            {fileMatches.length > 0 && (
              <div className="max-h-28 overflow-y-auto space-y-1 text-xs">
                {fileMatches.map((m) => (
                  <div key={m.path} className="truncate font-mono text-slate-300">
                    {m.is_dir ? "[DIR]" : "[FILE]"} {m.path}
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-2 pt-2 border-t border-white/10">
              <input
                type="text"
                placeholder="Type text into active Windows app..."
                value={typeText}
                onChange={(e) => setTypeText(e.target.value)}
                className="flex-1 rounded-lg border border-white/10 bg-[#06080E] px-3 py-2 text-xs text-slate-200 focus:border-violet-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSendType}
                disabled={!health.connected || !config.pcControlEnabled || !typeText.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-xs font-medium text-white hover:bg-violet-500 disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Keyboard className="h-3.5 w-3.5" /> Type
              </button>
              <button
                type="button"
                onClick={() =>
                  agentClient
                    .performMouseAction({ action: "scroll", scroll_amount: -350 })
                    .then(() => setLastCommandStatus("Scrolled active window"))
                    .catch((e) => setLastCommandStatus(e.message))
                }
                disabled={!health.connected || !config.pcControlEnabled}
                title="Scroll down in active window"
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#06080E] px-2.5 py-2 text-xs text-slate-200 hover:bg-white/5 disabled:opacity-40"
              >
                <MousePointerClick className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Security Activity Log */}
      <div className="rounded-xl border border-white/10 bg-[#0C101B] p-6">
        <h3 className="text-base font-semibold text-white mb-3">Action &amp; Permission Audit Log</h3>
        {logs.length === 0 ? (
          <p className="text-xs text-slate-500">No desktop or device actions executed yet.</p>
        ) : (
          <div className="max-h-48 overflow-y-auto divide-y divide-white/5">
            {logs.slice(0, 20).map((entry) => (
              <div key={entry.id} className="flex items-center justify-between py-2 text-xs gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-slate-500 shrink-0">{entry.timestamp}</span>
                  <span className="font-mono text-sky-400 shrink-0">{entry.tool}</span>
                  <span className="text-slate-300 truncate">{entry.detail}</span>
                </div>
                <span
                  className={`shrink-0 font-medium ${
                    entry.status === "success"
                      ? "text-emerald-400"
                      : entry.status === "denied"
                        ? "text-amber-400"
                        : "text-rose-400"
                  }`}
                >
                  {entry.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
