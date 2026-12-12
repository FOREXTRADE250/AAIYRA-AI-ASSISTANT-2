import type { WindowsAgentConfig, WindowsAgentHealth } from "../types/aaiyra";

export const CORE_APPROVED_APPS = [
  "notepad",
  "calculator",
  "paint",
  "explorer",
  "chrome",
] as const;

export const EXTENDED_APPROVED_APPS = [
  "notepad",
  "calculator",
  "paint",
  "explorer",
  "chrome",
  "edge",
  "firefox",
  "youtube",
  "instagram",
  "whatsapp",
  "telegram",
  "settings",
  "trading",
  "vscode",
  "spotify",
] as const;

export class WindowsAgentClient {
  private config: WindowsAgentConfig;

  constructor(config: WindowsAgentConfig) {
    this.config = config;
  }

  updateConfig(config: WindowsAgentConfig) {
    this.config = config;
  }

  private get baseUrl() {
    return this.config.baseUrl.replace(/\/+$/, "");
  }

  private headers(includeJson = false): HeadersInit {
    const h: Record<string, string> = {
      "X-Aaiyra-Token": this.config.token,
    };
    if (includeJson) {
      h["Content-Type"] = "application/json";
    }
    return h;
  }

  async checkHealth(): Promise<WindowsAgentHealth> {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(`${this.baseUrl}/health`, {
        method: "GET",
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!res.ok) {
        return {
          connected: false,
          paused: false,
          approvedApps: [...CORE_APPROVED_APPS],
          error: `Agent responded with HTTP ${res.status}`,
        };
      }

      const data = await res.json();
      return {
        connected: Boolean(data.pc_connected ?? data.status === "ok"),
        paused: Boolean(data.paused),
        hostname: data.hostname,
        os: data.os,
        approvedApps: Array.isArray(data.approved_apps)
          ? data.approved_apps
          : [...CORE_APPROVED_APPS],
        lastCommand: data.last_command,
        lastCommandAt: data.last_command_at,
      };
    } catch (err) {
      return {
        connected: false,
        paused: false,
        approvedApps: [...CORE_APPROVED_APPS],
        error:
          err instanceof Error && err.name === "AbortError"
            ? "Connection timed out (is aaiyra_agent.py running on port 8765?)"
            : "Local Windows companion unreachable at " + this.baseUrl,
      };
    }
  }

  private async postJson<T = any>(path: string, body: Record<string, unknown>): Promise<T> {
    if (!this.config.pcControlEnabled) {
      throw new Error("PC Control switch is currently OFF.");
    }
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: "POST",
      headers: this.headers(true),
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.detail || data.error || `Windows agent error (HTTP ${res.status})`);
    }
    return data as T;
  }

  private async getJson<T = any>(path: string): Promise<T> {
    if (!this.config.pcControlEnabled) {
      throw new Error("PC Control switch is currently OFF.");
    }
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: "GET",
      headers: this.headers(false),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.detail || data.error || `Windows agent error (HTTP ${res.status})`);
    }
    return data as T;
  }

  async openWindowsApp(appName: string) {
    const normalized = appName.trim().toLowerCase();
    if (!EXTENDED_APPROVED_APPS.includes(normalized as any)) {
      throw new Error(
        `'${appName}' is not an approved application. Approved apps: ${EXTENDED_APPROVED_APPS.join(", ")}`
      );
    }
    return this.postJson<{ ok: boolean; app_name: string; message: string }>("/open-app", {
      app_name: normalized,
    });
  }

  async closeWindowsApp(appName: string) {
    return this.postJson<{ ok: boolean; app_name: string; closed_processes: number }>("/close-app", {
      app_name: appName.trim().toLowerCase(),
    });
  }

  async switchWindowsApp(windowQuery: string) {
    return this.postJson<{ ok: boolean; window_title: string }>("/switch-app", {
      window_query: windowQuery,
    });
  }

  async windowControl(action: "minimize" | "maximize" | "restore", windowQuery?: string) {
    return this.postJson<{ ok: boolean; action: string; window_title: string }>(
      "/window-control",
      { action, window_query: windowQuery }
    );
  }

  async getScreenInformation() {
    return this.getJson<{ ok: boolean; active_window: string | null; windows: string[] }>(
      "/screen-info"
    );
  }

  async captureScreen() {
    return this.postJson<{ ok: boolean; mime_type: string; image_base64: string }>(
      "/capture-screen",
      {}
    );
  }

  async performMouseAction(params: {
    action: "click" | "double_click" | "right_click" | "scroll";
    x?: number;
    y?: number;
    scroll_amount?: number;
  }) {
    return this.postJson<{ ok: boolean; action: string }>("/mouse", params);
  }

  async performKeyboardAction(params: {
    action: "type_text" | "press_key" | "hotkey";
    text?: string;
    keys?: string[];
  }) {
    return this.postJson<{ ok: boolean; action: string }>("/keyboard", params);
  }

  async searchFiles(query: string) {
    return this.postJson<{
      ok: boolean;
      matches: Array<{ name: string; path: string; is_dir: boolean }>;
    }>("/find-files", { query });
  }

  async getSystemInfo() {
    return this.getJson<{
      ok: boolean;
      hostname: string;
      os: string;
      cpu_percent: number;
      ram_used_gb: number;
      ram_total_gb: number;
      ram_percent: number;
      disk_free_gb: number;
      uptime_minutes: number;
    }>("/system-info");
  }

  async getBattery() {
    return this.getJson<{
      ok: boolean;
      available: boolean;
      percent?: number;
      power_plugged?: boolean;
      note?: string;
    }>("/battery");
  }

  async emergencyStop() {
    const res = await fetch(`${this.baseUrl}/emergency-stop`, {
      method: "POST",
      headers: this.headers(false),
    });
    return res.json().catch(() => ({ ok: false }));
  }

  async resume() {
    const res = await fetch(`${this.baseUrl}/resume`, {
      method: "POST",
      headers: this.headers(false),
    });
    return res.json().catch(() => ({ ok: false }));
  }
}
