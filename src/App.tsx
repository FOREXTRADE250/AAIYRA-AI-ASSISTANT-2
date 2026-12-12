import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  Cpu,
  ExternalLink,
  Globe,
  Laptop,
  Mic,
  MicOff,
  Monitor,
  OctagonAlert,
  PhoneCall,
  Search,
  Send,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { AaiyraOrb } from "./components/AaiyraOrb";
import { CompanionsPanel } from "./components/CompanionsPanel";
import { FloatingAssistantView } from "./components/FloatingAssistantView";
import { LiveClock } from "./components/LiveClock";
import { MemoryCallsPanel } from "./components/MemoryCallsPanel";
import { VisionSensorsPanel } from "./components/VisionSensorsPanel";
import { WindowsControlPanel } from "./components/WindowsControlPanel";
import { LiveAudioManager, playWavBase64 } from "./services/liveAudioClient";
import { WindowsAgentClient } from "./services/windowsAgentClient";
import type {
  ActivityLogEntry,
  AssistantMode,
  ChatMessage,
  ContactEntry,
  LocationSnapshot,
  OrbState,
  PendingConfirmation,
  PreferredLanguage,
  PriceIntelligenceData,
  ProactiveSettings,
  ReminderItem,
  SyncStatePayload,
  WindowsAgentConfig,
  WindowsAgentHealth,
} from "./types/aaiyra";

type AppTab = "voice" | "windows" | "vision" | "memory" | "companions";

const MODE_LABELS: Array<{ id: AssistantMode; label: string }> = [
  { id: "friendly", label: "Friendly" },
  { id: "professional", label: "Professional" },
  { id: "funny", label: "Funny" },
  { id: "focus", label: "Focus" },
  { id: "support", label: "Support" },
  { id: "smart", label: "Smart" },
];

function usePersistentState<T>(key: string, initial: T): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : initial;
    } catch {
      return initial;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // ignore storage quota errors
    }
  }, [key, value]);

  return [value, setValue];
}

function captureVideoFrameBase64(video: HTMLVideoElement | null): string | null {
  if (!video || video.readyState < 2 || video.videoWidth === 0) return null;
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1024 / video.videoWidth);
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
  return dataUrl.split(",")[1] || null;
}

function isWithinQuietHours(settings: ProactiveSettings): boolean {
  if (!settings.quietHoursEnabled) return false;
  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const { quietStart, quietEnd } = settings;
  if (quietStart <= quietEnd) {
    return hhmm >= quietStart && hhmm <= quietEnd;
  }
  return hhmm >= quietStart || hhmm <= quietEnd;
}

export default function App() {
  const isFloatingView = useMemo(
    () => new URLSearchParams(window.location.search).get("view") === "floating",
    []
  );

  useEffect(() => {
    if (isFloatingView && window.aaiyraDesktop?.isElectron) {
      document.documentElement.classList.add("floating-transparent");
      return () => {
        document.documentElement.classList.remove("floating-transparent");
      };
    }
  }, [isFloatingView]);
  const instanceIdRef = useRef<string>(
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );

  const [activeTab, setActiveTab] = useState<AppTab>("voice");
  const [orbState, setOrbState] = useState<OrbState>("idle");
  const [liveConnected, setLiveConnected] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [autoSpeakTextMode, setAutoSpeakTextMode] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [use12HourClock, setUse12HourClock] = usePersistentState<boolean>("aaiyra_clock_12h", true);
  const [minimizedFloating, setMinimizedFloating] = useState(false);
  const [syncConnected, setSyncConnected] = useState(false);
  const [remoteSyncState, setRemoteSyncState] = useState<SyncStatePayload | null>(null);

  const [mode, setMode] = usePersistentState<AssistantMode>("aaiyra_mode", "friendly");
  const [language, setLanguage] = usePersistentState<PreferredLanguage>("aaiyra_lang", "auto");
  const [voiceName, setVoiceName] = usePersistentState<string>("aaiyra_voice", "Kore");
  const [volume, setVolume] = usePersistentState<number>("aaiyra_volume", 0.9);
  const [memories, setMemories] = usePersistentState<string[]>("aaiyra_memories", [
    "Owner's name is Prince.",
    "Default product pricing currency is INR.",
  ]);
  const [contacts, setContacts] = usePersistentState<ContactEntry[]>("aaiyra_contacts", []);
  const [reminders, setReminders] = usePersistentState<ReminderItem[]>("aaiyra_reminders", []);
  const [messages, setMessages] = usePersistentState<ChatMessage[]>("aaiyra_history", [
    {
      id: "welcome-1",
      role: "model",
      text: "Hey Prince, I'm online and ready. Hit Start Live to talk hands-free, or drop a message anytime—Windows control, live screen check, INR prices, or just a quick chat.",
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    },
  ]);

  const [windowsConfig, setWindowsConfig] = usePersistentState<WindowsAgentConfig>(
    "aaiyra_windows_cfg",
    {
      baseUrl: "http://127.0.0.1:8765",
      token: "aaiyra-prince-local-token",
      pcControlEnabled: true,
      confirmBeforeOpenApp: true,
    }
  );
  const [proactive, setProactive] = usePersistentState<ProactiveSettings>("aaiyra_proactive", {
    proactiveMode: true,
    quietHoursEnabled: false,
    quietStart: "22:30",
    quietEnd: "07:00",
    voiceAnnouncements: true,
    wakeWordEnabled: false,
    scheduledGreetingEnabled: true,
  });

  const [pcHealth, setPcHealth] = useState<WindowsAgentHealth>({
    connected: false,
    paused: false,
    approvedApps: ["notepad", "calculator", "paint", "explorer", "chrome"],
  });
  const [logs, setLogs] = useState<ActivityLogEntry[]>([]);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmation | null>(null);
  const [textInput, setTextInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [pcSystemInfo, setPcSystemInfo] = useState<{
    cpu_percent?: number;
    ram_percent?: number;
    battery_percent?: number | null;
    battery_charging?: boolean | null;
    platform?: string;
    cores?: number;
  }>({
    platform: navigator.platform,
    cores: navigator.hardwareConcurrency,
  });
  const [quickSearchQuery, setQuickSearchQuery] = useState("");
  const [quickSearchBusy, setQuickSearchBusy] = useState(false);
  const [quickSearchResult, setQuickSearchResult] = useState<{
    answer: string;
    sources?: Array<{ title: string; uri: string }>;
    error?: string;
  } | null>(null);

  // Hardware & Sensors
  const [availableVoices, setAvailableVoices] = useState<
    Array<{ id: string; display_name: string; gender?: string; description?: string }>
  >([
    { id: "Kore", display_name: "Kore", gender: "female", description: "Warm & articulate" },
    { id: "Aoede", display_name: "Aoede", gender: "female", description: "Expressive & bright" },
    { id: "Zephyr", display_name: "Zephyr", gender: "female", description: "Clear & energetic" },
    { id: "Leda", display_name: "Leda", gender: "female", description: "Calm & composed" },
  ]);
  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([]);
  const [selectedMicId, setSelectedMicId] = useState("");
  const [cameraDevices, setCameraDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const [screenActive, setScreenActive] = useState(false);
  const [location, setLocation] = useState<LocationSnapshot | null>(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const bgScreenVideoRef = useRef<HTMLVideoElement | null>(null);
  const bgCameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const audioManagerRef = useRef<LiveAudioManager>(new LiveAudioManager());
  const wsRef = useRef<WebSocket | null>(null);
  const syncWsRef = useRef<WebSocket | null>(null);
  const broadcastChannelRef = useRef<BroadcastChannel | null>(null);
  const wasHostingLiveRef = useRef(false);
  const shouldStayConnectedRef = useRef(false);
  const reconnectAttemptsRef = useRef(0);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const liveTranscriptBufferRef = useRef<{ user: string; model: string }>({ user: "", model: "" });
  const lowBatteryAlertedRef = useRef(false);

  const agentClient = useMemo(() => new WindowsAgentClient(windowsConfig), [windowsConfig]);

  useEffect(() => {
    agentClient.updateConfig(windowsConfig);
  }, [agentClient, windowsConfig]);

  useEffect(() => {
    audioManagerRef.current.setVolume(volume);
  }, [volume]);

  const addLog = useCallback(
    (tool: string, detail: string, status: "success" | "denied" | "error") => {
      setLogs((prev) => [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: new Date().toLocaleTimeString(),
          tool,
          detail,
          status,
        },
        ...prev.slice(0, 49),
      ]);
    },
    []
  );

  const appendMessage = useCallback((msg: Omit<ChatMessage, "id" | "timestamp">) => {
    setMessages((prev) => [
      ...prev.slice(-60),
      {
        ...msg,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      },
    ]);
  }, [setMessages]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Initial Voices & Device Enumeration & Windows Health Check
  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setAudioInputs(devices.filter((d) => d.kind === "audioinput"));
      const cams = devices.filter((d) => d.kind === "videoinput");
      setCameraDevices(cams);
      if (!selectedCameraId && cams[0]?.deviceId) {
        setSelectedCameraId(cams[0].deviceId);
      }
    } catch {
      // ignore
    }
  }, [selectedCameraId]);

  const refreshPcHealth = useCallback(async () => {
    const res = await agentClient.checkHealth();
    setPcHealth(res);
    if (res.connected && windowsConfig.pcControlEnabled) {
      try {
        const sys = await agentClient.getSystemInfo();
        const batt = await agentClient.getBattery().catch(() => null);
        setPcSystemInfo({
          cpu_percent: sys.cpu_percent,
          ram_percent: sys.ram_percent,
          battery_percent: batt?.percent ?? null,
          battery_charging: batt?.power_plugged ?? null,
          platform: sys.os || navigator.platform,
          cores: navigator.hardwareConcurrency,
        });
      } catch {
        // ignore telemetry errors when agent is busy
      }
    } else {
      const navAny = navigator as any;
      if (typeof navAny.getBattery === "function") {
        try {
          const b = await navAny.getBattery();
          setPcSystemInfo({
            platform: navigator.platform,
            cores: navigator.hardwareConcurrency,
            battery_percent: Math.round(b.level * 100),
            battery_charging: Boolean(b.charging),
          });
        } catch {
          setPcSystemInfo({
            platform: navigator.platform,
            cores: navigator.hardwareConcurrency,
          });
        }
      }
    }
    return res;
  }, [agentClient, windowsConfig.pcControlEnabled]);

  useEffect(() => {
    void refreshDevices();
    void refreshPcHealth();
    fetch("/api/voices")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.voices) && d.voices.length > 0) {
          setAvailableVoices(d.voices);
        }
      })
      .catch(() => {});
  }, [refreshDevices, refreshPcHealth]);

  // Periodic Windows health poll every 12s
  useEffect(() => {
    const id = setInterval(() => {
      void refreshPcHealth();
    }, 12000);
    return () => clearInterval(id);
  }, [refreshPcHealth]);

  // Helper: speak text via Gemini 3.8 TTS when not in active Live stream
  const speakTextTts = useCallback(
    async (text: string) => {
      if (!text.trim() || liveConnected) return;
      try {
        setOrbState("speaking");
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: text.slice(0, 800), voiceName }),
        });
        if (!res.ok) {
          setOrbState("idle");
          return;
        }
        const data = await res.json();
        if (data.audioBase64) {
          const audio = await playWavBase64(data.audioBase64, volume);
          audio.onended = () => setOrbState("idle");
          audio.onerror = () => setOrbState("idle");
        } else {
          setOrbState("idle");
        }
      } catch {
        setOrbState("idle");
      }
    },
    [liveConnected, voiceName, volume]
  );

  // Keep visible & background video elements synced across tab switches
  useEffect(() => {
    if (screenVideoRef.current && screenStreamRef.current) {
      screenVideoRef.current.srcObject = screenStreamRef.current;
    }
    if (cameraVideoRef.current && cameraStreamRef.current) {
      cameraVideoRef.current.srcObject = cameraStreamRef.current;
    }
  }, [activeTab, screenActive, cameraActive]);

  // Camera & Screen Share controls
  const startScreenShare = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 5 },
        audio: false,
      });
      screenStreamRef.current = stream;
      if (bgScreenVideoRef.current) {
        bgScreenVideoRef.current.srcObject = stream;
      }
      if (screenVideoRef.current) {
        screenVideoRef.current.srcObject = stream;
      }
      setScreenActive(true);
      stream.getVideoTracks()[0].onended = () => {
        setScreenActive(false);
        screenStreamRef.current = null;
      };
      addLog("screen_share", "Screen sharing authorized by Prince", "success");
    } catch (err) {
      addLog(
        "screen_share",
        err instanceof Error ? err.message : "Screen share cancelled",
        "denied"
      );
    }
  }, [addLog]);

  const stopScreenShare = useCallback(() => {
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    if (bgScreenVideoRef.current) bgScreenVideoRef.current.srcObject = null;
    if (screenVideoRef.current) screenVideoRef.current.srcObject = null;
    setScreenActive(false);
  }, []);

  const startCamera = useCallback(
    async (deviceId?: string) => {
      try {
        cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
        const stream = await navigator.mediaDevices.getUserMedia({
          video: deviceId ? { deviceId: { exact: deviceId } } : true,
          audio: false,
        });
        cameraStreamRef.current = stream;
        if (bgCameraVideoRef.current) {
          bgCameraVideoRef.current.srcObject = stream;
        }
        if (cameraVideoRef.current) {
          cameraVideoRef.current.srcObject = stream;
        }
        setCameraActive(true);
        void refreshDevices();
        addLog("activate_camera", "Camera stream authorized ON", "success");
      } catch (err) {
        addLog(
          "activate_camera",
          err instanceof Error ? err.message : "Camera permission denied",
          "denied"
        );
      }
    },
    [addLog, refreshDevices]
  );

  const stopCamera = useCallback(() => {
    cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
    cameraStreamRef.current = null;
    if (bgCameraVideoRef.current) bgCameraVideoRef.current.srcObject = null;
    if (cameraVideoRef.current) cameraVideoRef.current.srcObject = null;
    setCameraActive(false);
    addLog("activate_camera", "Camera turned OFF", "success");
  }, [addLog]);

  const buildPromptOptions = useCallback(
    () => ({
      mode,
      language,
      pcConnected: pcHealth.connected,
      pcControlEnabled: windowsConfig.pcControlEnabled,
      memoryNotes: memories,
      localTimeSummary: `${new Date().toLocaleString()} (${
        Intl.DateTimeFormat().resolvedOptions().timeZone
      })`,
      locationSummary: location
        ? `${location.address || `${location.latitude}, ${location.longitude}`}`
        : undefined,
    }),
    [mode, language, pcHealth.connected, windowsConfig.pcControlEnabled, memories, location]
  );

  const analyzeScreenFrame = useCallback(
    async (question: string) => {
      const b64 = captureVideoFrameBase64(bgScreenVideoRef.current || screenVideoRef.current);
      if (!b64) {
        throw new Error("No active browser screen share frame available.");
      }
      const res = await fetch("/api/vision/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: b64,
          mimeType: "image/jpeg",
          question,
          source: "screen",
          promptOptions: buildPromptOptions(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Vision error");
      return String(data.analysis);
    },
    [buildPromptOptions]
  );

  const captureAndAnalyzePcScreen = useCallback(
    async (question: string) => {
      const shot = await agentClient.captureScreen();
      const res = await fetch("/api/vision/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: shot.image_base64,
          mimeType: shot.mime_type || "image/jpeg",
          question,
          source: "screen",
          promptOptions: buildPromptOptions(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "PC screen analysis failed");
      return String(data.analysis);
    },
    [agentClient, buildPromptOptions]
  );

  const analyzeCameraFrame = useCallback(
    async (question: string) => {
      const b64 = captureVideoFrameBase64(bgCameraVideoRef.current || cameraVideoRef.current);
      if (!b64) {
        throw new Error("Camera is OFF or frame not ready.");
      }
      const res = await fetch("/api/vision/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: b64,
          mimeType: "image/jpeg",
          question,
          source: "camera",
          promptOptions: buildPromptOptions(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Camera vision error");
      return String(data.analysis);
    },
    [buildPromptOptions]
  );

  // Location fetcher
  const refreshLocation = useCallback(
    async (nearbyQuery?: string): Promise<LocationSnapshot | null> => {
      if (!navigator.geolocation) {
        setLocationError("Geolocation API is not supported by this browser.");
        return null;
      }
      setLocationLoading(true);
      setLocationError(null);
      return new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            try {
              const res = await fetch("/api/location/insights", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  latitude: pos.coords.latitude,
                  longitude: pos.coords.longitude,
                  query: nearbyQuery,
                }),
              });
              const data = await res.json();
              const snap: LocationSnapshot = {
                latitude: pos.coords.latitude,
                longitude: pos.coords.longitude,
                accuracyMeters: pos.coords.accuracy,
                address: data.address,
                city: data.city,
                country: data.country,
                googleMapsUrl:
                  data.googleMapsUrl ||
                  `https://www.google.com/maps?q=${pos.coords.latitude},${pos.coords.longitude}`,
                nearbySummary: data.nearbySummary,
                mapLinks: data.mapLinks,
                updatedAt: new Date().toISOString(),
              };
              setLocation(snap);
              addLog("get_current_location", snap.city || `${snap.latitude.toFixed(3)}, ${snap.longitude.toFixed(3)}`, "success");
              resolve(snap);
            } catch (err) {
              setLocationError(err instanceof Error ? err.message : "Reverse geocode failed");
              resolve(null);
            } finally {
              setLocationLoading(false);
            }
          },
          (err) => {
            setLocationLoading(false);
            setLocationError(err.message || "Location permission denied.");
            addLog("get_current_location", err.message, "denied");
            resolve(null);
          },
          { enableHighAccuracy: true, timeout: 10000 }
        );
      });
    },
    [addLog]
  );

  const searchPriceIntelligence = useCallback(async (query: string): Promise<PriceIntelligenceData> => {
    const res = await fetch("/api/price-intelligence", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, currency: "INR" }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Price intelligence error");
    return data as PriceIntelligenceData;
  }, []);

  // Confirmation helper returning a Promise for any sensitive tool call
  const requestUserConfirmation = useCallback(
    (toolName: string, title: string, description: string, details?: string): Promise<boolean> => {
      return new Promise((resolve) => {
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        setPendingConfirm({
          id,
          toolName,
          title,
          description,
          details,
          onApprove: () => {
            setPendingConfirm(null);
            resolve(true);
          },
          onDeny: () => {
            setPendingConfirm(null);
            resolve(false);
          },
        });
      });
    },
    []
  );

  // Unified Client-Side & Windows PC Tool Executor
  const executeToolCall = useCallback(
    async (name: string, args: Record<string, any>): Promise<Record<string, any>> => {
      setOrbState("executing");
      try {
        switch (name) {
          case "open_windows_app": {
            const appName = String(args.app_name || "").trim().toLowerCase();
            if (!windowsConfig.pcControlEnabled) {
              return { ok: false, error: "PC Control switch is OFF. Prince must enable it first." };
            }
            if (windowsConfig.confirmBeforeOpenApp) {
              const approved = await requestUserConfirmation(
                name,
                `Open ${appName} on Windows?`,
                `Aaiyra wants to launch "${appName}" directly on your Windows desktop.`
              );
              if (!approved) {
                addLog(name, `Denied opening ${appName}`, "denied");
                return { ok: false, cancelled: true, message: "Prince declined opening the application." };
              }
            }
            const res = await agentClient.openWindowsApp(appName);
            addLog(name, res.message, "success");
            return res;
          }

          case "close_windows_app": {
            const appName = String(args.app_name || "").trim().toLowerCase();
            const approved = await requestUserConfirmation(
              name,
              `Close ${appName} on Windows?`,
              `Aaiyra wants to terminate "${appName}". Unsaved work could be lost.`
            );
            if (!approved) {
              addLog(name, `Denied closing ${appName}`, "denied");
              return { ok: false, cancelled: true, message: "Prince cancelled closing the app." };
            }
            const res = await agentClient.closeWindowsApp(appName);
            addLog(name, `Closed ${res.app_name}`, "success");
            return res;
          }

          case "switch_windows_app": {
            const q = String(args.window_query || "");
            const res = await agentClient.switchWindowsApp(q);
            addLog(name, `Focused ${res.window_title}`, "success");
            return res;
          }

          case "window_control": {
            const action = String(args.action || "maximize") as "minimize" | "maximize" | "restore";
            const res = await agentClient.windowControl(action, args.window_query);
            addLog(name, `${action} -> ${res.window_title}`, "success");
            return res;
          }

          case "get_screen_information": {
            const res = await agentClient.getScreenInformation();
            addLog(name, `Active: ${res.active_window || "None"}`, "success");
            return res;
          }

          case "capture_screen": {
            const q = String(args.question || "What is currently displayed on screen?");
            let analysis = "";
            if (screenActive) {
              analysis = await analyzeScreenFrame(q);
            } else if (pcHealth.connected && windowsConfig.pcControlEnabled) {
              analysis = await captureAndAnalyzePcScreen(q);
            } else {
              return {
                ok: false,
                error: "Neither browser Screen Share nor Windows Companion is active.",
              };
            }
            addLog(name, "Analyzed screen frame", "success");
            return { ok: true, analysis };
          }

          case "perform_authorized_mouse_action": {
            const approved = await requestUserConfirmation(
              name,
              `Authorize Mouse Action (${args.action})?`,
              `Aaiyra requests permission to run mouse "${args.action}" on your Windows PC.`
            );
            if (!approved) {
              addLog(name, `Denied mouse ${args.action}`, "denied");
              return { ok: false, cancelled: true };
            }
            const res = await agentClient.performMouseAction(args as any);
            addLog(name, `Mouse ${args.action}`, "success");
            return res;
          }

          case "perform_authorized_keyboard_action": {
            const approved = await requestUserConfirmation(
              name,
              `Authorize Keyboard Action?`,
              `Aaiyra wants to send keyboard input (${args.action}) to the active window.`,
              args.text ? `Text: "${args.text}"` : `Keys: ${(args.keys || []).join(" + ")}`
            );
            if (!approved) {
              addLog(name, `Denied keyboard ${args.action}`, "denied");
              return { ok: false, cancelled: true };
            }
            const res = await agentClient.performKeyboardAction(args as any);
            addLog(name, `Keyboard ${args.action}`, "success");
            return res;
          }

          case "search_pc_files": {
            const res = await agentClient.searchFiles(String(args.query || ""));
            addLog(name, `Found ${res.matches.length} files`, "success");
            return res;
          }

          case "get_current_location": {
            const snap = await refreshLocation(args.nearby_query);
            if (!snap) {
              return { ok: false, error: "Location access was denied or unavailable." };
            }
            appendMessage({
              role: "system",
              text: `Authorized Location: ${snap.address || `${snap.latitude}, ${snap.longitude}`}`,
              locationCard: snap,
            });
            return { ok: true, location: snap };
          }

          case "get_local_time": {
            const now = new Date();
            const info = {
              ok: true,
              localTime: now.toLocaleTimeString(),
              date: now.toLocaleDateString([], {
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric",
              }),
              timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
              iso: now.toISOString(),
            };
            addLog(name, info.localTime, "success");
            return info;
          }

          case "get_system_information": {
            if (pcHealth.connected && windowsConfig.pcControlEnabled) {
              const sys = await agentClient.getSystemInfo();
              addLog(name, `CPU ${sys.cpu_percent}% · RAM ${sys.ram_percent}%`, "success");
              return sys;
            }
            return {
              ok: true,
              platform: navigator.platform,
              cores: navigator.hardwareConcurrency,
              online: navigator.onLine,
              note: "Windows Companion disconnected; showing browser host metadata.",
            };
          }

          case "get_battery_status": {
            if (pcHealth.connected && windowsConfig.pcControlEnabled) {
              const batt = await agentClient.getBattery();
              return batt;
            }
            const navAny = navigator as any;
            if (typeof navAny.getBattery === "function") {
              const b = await navAny.getBattery();
              return {
                ok: true,
                percent: Math.round(b.level * 100),
                charging: b.charging,
              };
            }
            return { ok: false, error: "Battery sensor unavailable in this browser." };
          }

          case "get_camera_devices": {
            await refreshDevices();
            return {
              ok: true,
              devices: cameraDevices.map((d, i) => d.label || `Camera ${i + 1}`),
            };
          }

          case "activate_camera": {
            const enable = Boolean(args.enabled);
            if (enable) {
              const approved = await requestUserConfirmation(
                name,
                "Turn Camera ON?",
                "Aaiyra is asking for permission to activate your camera preview."
              );
              if (!approved) {
                addLog(name, "Denied camera activation", "denied");
                return { ok: false, cancelled: true };
              }
              await startCamera(selectedCameraId || undefined);
              return { ok: true, cameraActive: true };
            } else {
              stopCamera();
              return { ok: true, cameraActive: false };
            }
          }

          case "capture_camera_image": {
            if (!cameraActive) {
              return { ok: false, error: "Camera is currently OFF. Please turn Camera ON first." };
            }
            const analysis = await analyzeCameraFrame(
              String(args.question || "Describe what is visible and read any text.")
            );
            addLog(name, "Analyzed camera frame", "success");
            return { ok: true, analysis };
          }

          case "search_product_price": {
            const data = await searchPriceIntelligence(String(args.product_query || ""));
            appendMessage({
              role: "system",
              text: `Live price check for ${data.productName}`,
              priceCard: data,
              sources: data.sources,
            });
            addLog(name, `${data.productName}: ${data.currentPrice}`, "success");
            return { ok: true, pricing: data };
          }

          case "compare_products": {
            const list = Array.isArray(args.products) ? args.products.join(" vs ") : "";
            const data = await searchPriceIntelligence(`Compare ${list} price and specs in India`);
            appendMessage({
              role: "system",
              text: `Comparison: ${list}`,
              priceCard: data,
              sources: data.sources,
            });
            return { ok: true, comparison: data };
          }

          case "search_web": {
            const res = await fetch("/api/web-search", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ query: String(args.query || "") }),
            });
            const data = await res.json();
            return data;
          }

          case "call_contact": {
            const q = String(args.contact_name || "").trim();
            const match = contacts.find((c) =>
              c.name.toLowerCase().includes(q.toLowerCase())
            );
            const targetPhone = match ? match.phone : q;
            const label = match ? `${match.name} (${match.phone})` : q;

            if (!targetPhone || !/[0-9+]/.test(targetPhone)) {
              return {
                ok: false,
                error: `No phone number found for "${q}". Add the contact in Memory & Calls or provide a phone number.`,
              };
            }

            const approved = await requestUserConfirmation(
              name,
              "Confirm Phone Call",
              `Open your device dialer to call ${label}?`
            );
            if (!approved) {
              addLog(name, `Call to ${label} cancelled`, "denied");
              return { ok: false, cancelled: true };
            }
            window.location.href = `tel:${encodeURIComponent(targetPhone)}`;
            addLog(name, `Opened dialer for ${label}`, "success");
            return {
              ok: true,
              message: `Dialer handoff initiated for ${label}. Confirm on your phone/calling app to connect.`,
            };
          }

          case "send_message": {
            const q = String(args.contact_name || "").trim();
            const message = String(args.message || "");
            const match = contacts.find((c) =>
              c.name.toLowerCase().includes(q.toLowerCase())
            );
            const phone = (match?.phone || q).replace(/[^0-9+]/g, "");
            if (!phone) {
              return {
                ok: false,
                error: `Contact "${q}" has no phone number saved.`,
              };
            }
            const approved = await requestUserConfirmation(
              name,
              "Review WhatsApp Message",
              `Send to ${match?.name || phone}?`,
              `"${message}"`
            );
            if (!approved) {
              addLog(name, "Message draft cancelled", "denied");
              return { ok: false, cancelled: true };
            }
            const cleanNum = phone.replace(/^\+/, "");
            window.open(`https://wa.me/${cleanNum}?text=${encodeURIComponent(message)}`, "_blank", "noopener");
            addLog(name, `Prepared WhatsApp message to ${match?.name || phone}`, "success");
            return { ok: true, message: "Opened WhatsApp draft for Prince to review and press Send." };
          }

          case "prepare_gmail": {
            const email = String(args.recipient_email || "");
            const subject = String(args.subject || "");
            const body = String(args.body || "");
            const approved = await requestUserConfirmation(
              name,
              "Review Email Draft",
              `Open email draft to ${email}?`,
              `Subject: ${subject}\n${body}`
            );
            if (!approved) {
              addLog(name, "Email draft cancelled", "denied");
              return { ok: false, cancelled: true };
            }
            window.location.href = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(
              subject
            )}&body=${encodeURIComponent(body)}`;
            addLog(name, `Prepared email to ${email}`, "success");
            return { ok: true, message: `Opened email composer for ${email}.` };
          }

          case "create_reminder": {
            const title = String(args.title || "Reminder");
            const mins = Number(args.minutes_from_now || 5);
            const triggerAt = args.iso_time
              ? new Date(args.iso_time).toISOString()
              : new Date(Date.now() + Math.max(1, mins) * 60_000).toISOString();
            const item: ReminderItem = {
              id: `${Date.now()}`,
              title,
              triggerAt,
              triggered: false,
            };
            setReminders((prev) => [item, ...prev]);
            addLog(name, `Scheduled "${title}"`, "success");
            return { ok: true, reminder: item };
          }

          case "save_memory": {
            const fact = String(args.fact || "").trim();
            if (fact) {
              setMemories((prev) => (prev.includes(fact) ? prev : [...prev, fact]));
              addLog(name, fact, "success");
            }
            return { ok: true, saved: fact };
          }

          default:
            return { ok: false, error: `Unknown tool '${name}'` };
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : "Tool execution failed";
        addLog(name, message, "error");
        return { ok: false, error: message };
      } finally {
        setOrbState(liveConnected ? "listening" : "idle");
      }
    },
    [
      windowsConfig,
      requestUserConfirmation,
      addLog,
      agentClient,
      screenActive,
      pcHealth.connected,
      analyzeScreenFrame,
      captureAndAnalyzePcScreen,
      refreshLocation,
      appendMessage,
      refreshDevices,
      cameraDevices,
      startCamera,
      selectedCameraId,
      stopCamera,
      cameraActive,
      analyzeCameraFrame,
      searchPriceIntelligence,
      contacts,
      setReminders,
      setMemories,
      liveConnected,
    ]
  );

  // Stop Live Voice Session cleanly
  const stopLiveSession = useCallback(() => {
    shouldStayConnectedRef.current = false;
    reconnectAttemptsRef.current = 0;
    if (wsRef.current) {
      try {
        wsRef.current.send(JSON.stringify({ type: "stop" }));
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    audioManagerRef.current.stopMic();
    audioManagerRef.current.interruptOutput();
    setLiveConnected(false);
    setOrbState("idle");
  }, []);

  // Emergency Stop (halts PC control + live mic + camera + screen share)
  const handleEmergencyStop = useCallback(async () => {
    stopLiveSession();
    stopCamera();
    stopScreenShare();
    setPendingConfirm(null);
    setWindowsConfig((prev) => ({ ...prev, pcControlEnabled: false }));
    await agentClient.emergencyStop().catch(() => {});
    await refreshPcHealth();
    addLog("emergency_stop", "Emergency Stop engaged by Prince", "denied");
    setErrorBanner("Emergency Stop engaged: all voice streaming, sensors, and PC control paused.");
  }, [
    stopLiveSession,
    stopCamera,
    stopScreenShare,
    setWindowsConfig,
    agentClient,
    refreshPcHealth,
    addLog,
  ]);

  // Connect to Gemini Live WebSocket Bridge (/ws/live)
  const startLiveSession = useCallback(async () => {
    setErrorBanner(null);
    shouldStayConnectedRef.current = true;
    setOrbState("thinking");

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live`);
    wsRef.current = ws;

    ws.onopen = async () => {
      reconnectAttemptsRef.current = 0;
      ws.send(
        JSON.stringify({
          type: "start",
          voiceName,
          promptOptions: buildPromptOptions(),
        })
      );
      try {
        await audioManagerRef.current.startMic(selectedMicId || undefined, (b64) => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "audio", data: b64 }));
          }
        });
      } catch (err) {
        setErrorBanner(
          err instanceof Error
            ? `Microphone access failed: ${err.message}`
            : "Microphone permission required for Live voice."
        );
        setOrbState("error");
      }
    };

    ws.onmessage = async (event) => {
      const msg = JSON.parse(event.data);

      if (msg.type === "ready") {
        setLiveConnected(true);
        setOrbState("listening");
      } else if (msg.type === "audio" && msg.data) {
        setOrbState("speaking");
        audioManagerRef.current.enqueueOutputPcm24k(msg.data, () => {
          setOrbState((curr) => (curr === "speaking" ? "listening" : curr));
        });
      } else if (msg.type === "interrupted") {
        audioManagerRef.current.interruptOutput();
        setOrbState("listening");
      } else if (msg.type === "input_transcript" && msg.text) {
        liveTranscriptBufferRef.current.user += msg.text;
      } else if (msg.type === "output_transcript" && msg.text) {
        liveTranscriptBufferRef.current.model += msg.text;
      } else if (msg.type === "turn_complete") {
        const userTurn = liveTranscriptBufferRef.current.user.trim();
        const modelTurn = liveTranscriptBufferRef.current.model.trim();
        liveTranscriptBufferRef.current = { user: "", model: "" };
        if (userTurn) appendMessage({ role: "user", text: userTurn });
        if (modelTurn) appendMessage({ role: "model", text: modelTurn });
        if (!audioManagerRef.current.isPlaying()) {
          setOrbState("listening");
        }
      } else if (msg.type === "tool_card" && msg.cardType === "price") {
        appendMessage({
          role: "system",
          text: `Live price check for ${msg.payload.productName}`,
          priceCard: msg.payload,
          sources: msg.payload.sources,
        });
      } else if (msg.type === "tool_call" && Array.isArray(msg.calls)) {
        const responses = [];
        for (const call of msg.calls) {
          const result = await executeToolCall(call.name, call.args || {});
          responses.push({
            id: call.id,
            name: call.name,
            response: { result },
          });
        }
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "tool_response", responses }));
        }
      } else if (msg.type === "error") {
        setErrorBanner(msg.message || "Gemini Live encountered an error.");
        setOrbState("error");
      } else if (msg.type === "closed") {
        setLiveConnected(false);
        setOrbState("idle");
      }
    };

    ws.onclose = () => {
      setLiveConnected(false);
      audioManagerRef.current.stopMic();
      if (shouldStayConnectedRef.current && reconnectAttemptsRef.current < 3) {
        reconnectAttemptsRef.current += 1;
        setOrbState("thinking");
        setTimeout(() => {
          if (shouldStayConnectedRef.current) void startLiveSession();
        }, 1500 * reconnectAttemptsRef.current);
      } else {
        setOrbState("idle");
      }
    };
  }, [voiceName, buildPromptOptions, selectedMicId, appendMessage, executeToolCall]);

  // Mid-session Mode/Language updates when Live session is open
  useEffect(() => {
    if (liveConnected && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: "context_update",
          promptOptions: buildPromptOptions(),
        })
      );
    }
  }, [liveConnected, mode, language, buildPromptOptions]);

  // Stream Camera or Screen Share at <= 1 FPS during Live Session
  useEffect(() => {
    if (!liveConnected || (!cameraActive && !screenActive)) return;
    const id = setInterval(() => {
      if (wsRef.current?.readyState !== WebSocket.OPEN) return;
      const frame =
        (screenActive ? captureVideoFrameBase64(bgScreenVideoRef.current || screenVideoRef.current) : null) ||
        (cameraActive ? captureVideoFrameBase64(bgCameraVideoRef.current || cameraVideoRef.current) : null);
      if (frame) {
        wsRef.current.send(JSON.stringify({ type: "video", data: frame }));
      }
    }, 1000);
    return () => clearInterval(id);
  }, [liveConnected, cameraActive, screenActive]);

  // Proactive Reminders & Battery Watchdog
  useEffect(() => {
    const id = setInterval(async () => {
      if (!proactive.proactiveMode || isWithinQuietHours(proactive)) return;

      const nowMs = Date.now();
      let triggeredTitle: string | null = null;
      setReminders((prev) =>
        prev.map((r) => {
          if (!r.triggered && new Date(r.triggerAt).getTime() <= nowMs) {
            triggeredTitle = r.title;
            return { ...r, triggered: true };
          }
          return r;
        })
      );

      if (triggeredTitle) {
        const line = `Prince, your reminder is due: ${triggeredTitle}`;
        appendMessage({ role: "model", text: line });
        if (proactive.voiceAnnouncements) void speakTextTts(line);
      }

      const navAny = navigator as any;
      if (typeof navAny.getBattery === "function" && !lowBatteryAlertedRef.current) {
        try {
          const batt = await navAny.getBattery();
          if (!batt.charging && batt.level <= 0.2) {
            lowBatteryAlertedRef.current = true;
            const alertLine = `Prince, your battery is down to ${Math.round(
              batt.level * 100
            )}%. You may want to plug in your charger.`;
            appendMessage({ role: "model", text: alertLine });
            if (proactive.voiceAnnouncements) void speakTextTts(alertLine);
          }
        } catch {
          // ignore
        }
      }
    }, 15000);
    return () => clearInterval(id);
  }, [proactive, setReminders, appendMessage, speakTextTts]);

  // Optional Browser Wake Word ("Aaiyra")
  useEffect(() => {
    if (!proactive.wakeWordEnabled || liveConnected) return;
    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) return;

    let stopped = false;
    const rec = new SpeechRec();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "en-IN";

    rec.onresult = (e: any) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const transcript = String(e.results[i][0]?.transcript || "").toLowerCase();
        if (transcript.includes("aaiyra") || transcript.includes("aira")) {
          stopped = true;
          try {
            rec.stop();
          } catch {
            // ignore
          }
          void startLiveSession();
          break;
        }
      }
    };

    rec.onend = () => {
      if (!stopped && proactive.wakeWordEnabled && !liveConnected) {
        try {
          rec.start();
        } catch {
          // ignore
        }
      }
    };

    try {
      rec.start();
    } catch {
      // ignore if permission not granted yet
    }

    return () => {
      stopped = true;
      try {
        rec.stop();
      } catch {
        // ignore
      }
    };
  }, [proactive.wakeWordEnabled, liveConnected, startLiveSession]);

  // Text Chat / Hybrid Tool-Calling Handler
  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = textInput.trim();
    if (!trimmed || chatBusy) return;

    setTextInput("");
    setErrorBanner(null);

    // If Live session is already connected, inject text directly into Live session!
    if (liveConnected && wsRef.current?.readyState === WebSocket.OPEN) {
      appendMessage({ role: "user", text: trimmed });
      wsRef.current.send(JSON.stringify({ type: "text", text: trimmed }));
      return;
    }

    const activeFrame =
      (screenActive ? captureVideoFrameBase64(bgScreenVideoRef.current || screenVideoRef.current) : null) ||
      (cameraActive ? captureVideoFrameBase64(bgCameraVideoRef.current || cameraVideoRef.current) : null);

    appendMessage({ role: "user", text: trimmed });
    setChatBusy(true);
    setOrbState("thinking");

    try {
      const historyPayload = messages
        .filter((m) => m.role === "user" || m.role === "model")
        .slice(-14)
        .map((m) => ({ role: m.role as "user" | "model", text: m.text }));

      let turnRes = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          history: historyPayload,
          userMessage: trimmed,
          imageBase64: activeFrame || undefined,
          imageMimeType: activeFrame ? "image/jpeg" : undefined,
          promptOptions: buildPromptOptions(),
        }),
      });
      let data = await turnRes.json();
      if (!turnRes.ok) throw new Error(data.error || "Chat request failed");

      // Multi-turn tool resolution loop
      const conversationContents: any[] = [
        ...historyPayload.map((h) => ({ role: h.role, parts: [{ text: h.text }] })),
        { role: "user", parts: [{ text: trimmed }] },
      ];

      let safetyLoops = 0;
      while (Array.isArray(data.functionCalls) && data.functionCalls.length > 0 && safetyLoops < 4) {
        safetyLoops += 1;
        if (data.modelContent) {
          conversationContents.push(data.modelContent);
        }
        const toolParts = [];
        for (const call of data.functionCalls) {
          const result = await executeToolCall(call.name, call.args || {});
          toolParts.push({
            functionResponse: {
              id: call.id,
              name: call.name,
              response: { result },
            },
          });
        }
        conversationContents.push({ role: "user", parts: toolParts });

        turnRes = await fetch("/api/chat/tool-result", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: conversationContents,
            promptOptions: buildPromptOptions(),
          }),
        });
        data = await turnRes.json();
        if (!turnRes.ok) throw new Error(data.error || "Tool continuation failed");
      }

      const replyText = data.text || "Done, Prince.";
      appendMessage({
        role: "model",
        text: replyText,
        sources: data.sources,
      });

      if (autoSpeakTextMode) {
        await speakTextTts(replyText);
      } else {
        setOrbState("idle");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to reach Aaiyra";
      setErrorBanner(msg);
      setOrbState("error");
    } finally {
      setChatBusy(false);
    }
  };

  const handleQuickInternetSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickSearchQuery.trim();
    if (!q || quickSearchBusy) return;
    setQuickSearchBusy(true);
    setQuickSearchResult(null);
    try {
      const res = await fetch("/api/web-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q }),
      });
      const data = await res.json();
      if (!res.ok) {
        setQuickSearchResult({
          answer: "",
          error: data.error || "Web search request failed.",
        });
      } else {
        setQuickSearchResult({
          answer: data.answer || "No summary returned.",
          sources: data.sources || [],
        });
        addLog("search_web", q, "success");
      }
    } catch (err) {
      setQuickSearchResult({
        answer: "",
        error: err instanceof Error ? err.message : "Network error during search.",
      });
    } finally {
      setQuickSearchBusy(false);
    }
  };

  const isRemoteHostingLive = Boolean(
    !liveConnected &&
      remoteSyncState?.liveConnected &&
      remoteSyncState.activeHostId &&
      remoteSyncState.activeHostId !== instanceIdRef.current
  );

  const effectiveLiveConnected = liveConnected || isRemoteHostingLive;
  const effectiveOrbState: OrbState = liveConnected
    ? orbState
    : isRemoteHostingLive && remoteSyncState
      ? remoteSyncState.orbState
      : orbState;
  const effectiveIsMuted = liveConnected
    ? isMuted
    : isRemoteHostingLive && remoteSyncState
      ? remoteSyncState.isMuted
      : isMuted;
  const effectivePcConnected = pcHealth.connected || Boolean(remoteSyncState?.pcConnected);

  const latestLocalTranscript = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === "model" || messages[i].role === "user") {
        return messages[i].text;
      }
    }
    return "";
  }, [messages]);

  const effectiveLastTranscript = remoteSyncState?.lastTranscript || latestLocalTranscript;

  const toggleMuteLocal = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      audioManagerRef.current.setMuted(next);
      if (liveConnected) {
        setOrbState(next ? "connected" : "listening");
      }
      return next;
    });
  }, [liveConnected]);

  const interruptLocal = useCallback(() => {
    audioManagerRef.current.interruptOutput();
    if (liveConnected) {
      setOrbState("listening");
    }
  }, [liveConnected]);

  const syncHandlersRef = useRef({
    liveConnected,
    startLiveSession,
    stopLiveSession,
    toggleMuteLocal,
    interruptLocal,
    setMode,
    setUse12HourClock,
  });

  useEffect(() => {
    syncHandlersRef.current = {
      liveConnected,
      startLiveSession,
      stopLiveSession,
      toggleMuteLocal,
      interruptLocal,
      setMode,
      setUse12HourClock,
    };
  }, [
    liveConnected,
    startLiveSession,
    stopLiveSession,
    toggleMuteLocal,
    interruptLocal,
    setMode,
    setUse12HourClock,
  ]);

  const sendSyncCommand = useCallback((command: string, payload?: Record<string, unknown>) => {
    const packet = {
      type: "sync:command",
      command,
      payload: payload || {},
      senderId: instanceIdRef.current,
    };
    if (syncWsRef.current?.readyState === WebSocket.OPEN) {
      syncWsRef.current.send(JSON.stringify(packet));
    }
    try {
      broadcastChannelRef.current?.postMessage(packet);
    } catch {
      // ignore BroadcastChannel errors
    }
  }, []);

  // Dual-Display Real-Time Synchronization (/ws/sync + BroadcastChannel)
  useEffect(() => {
    let closed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const applyIncomingState = (state: SyncStatePayload, senderId?: string) => {
      if (!state || senderId === instanceIdRef.current) return;
      setRemoteSyncState(state);
      if (state.mode) {
        syncHandlersRef.current.setMode((curr) => (curr === state.mode ? curr : state.mode));
      }
      if (typeof state.use12HourClock === "boolean") {
        syncHandlersRef.current.setUse12HourClock((curr) =>
          curr === state.use12HourClock ? curr : state.use12HourClock
        );
      }
    };

    const applyIncomingCommand = (command: string, payload: Record<string, any>, senderId?: string) => {
      if (senderId === instanceIdRef.current) return;
      const h = syncHandlersRef.current;
      if (command === "stop_live" && h.liveConnected) {
        h.stopLiveSession();
      } else if (command === "start_live" && !h.liveConnected) {
        void h.startLiveSession();
      } else if (command === "toggle_mute" && h.liveConnected) {
        h.toggleMuteLocal();
      } else if (command === "interrupt" && h.liveConnected) {
        h.interruptLocal();
      } else if (command === "set_mode" && payload?.mode) {
        h.setMode(payload.mode as AssistantMode);
      } else if (command === "set_clock_format" && typeof payload?.use12HourClock === "boolean") {
        h.setUse12HourClock(payload.use12HourClock);
      }
    };

    if (typeof BroadcastChannel !== "undefined") {
      const bc = new BroadcastChannel("aaiyra_dual_sync");
      broadcastChannelRef.current = bc;
      bc.onmessage = (ev) => {
        const msg = ev.data;
        if (!msg) return;
        if (msg.type === "sync:state" && msg.state) {
          applyIncomingState(msg.state, msg.senderId);
        } else if (msg.type === "sync:command" && msg.command) {
          applyIncomingCommand(msg.command, msg.payload || {}, msg.senderId);
        }
      };
    }

    const connectSyncWs = () => {
      if (closed) return;
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/sync`);
      syncWsRef.current = ws;

      ws.onopen = () => {
        setSyncConnected(true);
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if ((msg.type === "sync:init" || msg.type === "sync:state") && msg.state) {
            applyIncomingState(msg.state, msg.senderId);
          } else if (msg.type === "sync:command" && msg.command) {
            applyIncomingCommand(msg.command, msg.payload || {}, msg.senderId);
          }
        } catch {
          // ignore malformed sync payload
        }
      };

      ws.onclose = () => {
        setSyncConnected(false);
        if (!closed) {
          reconnectTimer = setTimeout(connectSyncWs, 2500);
        }
      };
    };

    connectSyncWs();

    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      try {
        syncWsRef.current?.close();
      } catch {
        // ignore
      }
      syncWsRef.current = null;
      try {
        broadcastChannelRef.current?.close();
      } catch {
        // ignore
      }
      broadcastChannelRef.current = null;
    };
  }, []);

  // Broadcast authoritative state updates from whichever window owns the active session/controls
  useEffect(() => {
    const isHost = liveConnected;
    const justStoppedHosting = !liveConnected && wasHostingLiveRef.current;
    wasHostingLiveRef.current = liveConnected;

    const patch: Partial<SyncStatePayload> = {
      mode,
      use12HourClock,
      pcConnected: pcHealth.connected,
      lastTranscript: latestLocalTranscript,
    };

    if (isHost) {
      patch.liveConnected = true;
      patch.orbState = orbState;
      patch.isMuted = isMuted;
      patch.activeHostId = instanceIdRef.current;
    } else if (justStoppedHosting || !isRemoteHostingLive) {
      patch.liveConnected = false;
      patch.orbState = orbState;
      patch.isMuted = false;
      patch.activeHostId = "";
    }

    const packet = {
      type: "sync:update",
      senderId: instanceIdRef.current,
      patch,
    };

    if (syncWsRef.current?.readyState === WebSocket.OPEN) {
      syncWsRef.current.send(JSON.stringify(packet));
    }
    try {
      broadcastChannelRef.current?.postMessage({
        type: "sync:state",
        senderId: instanceIdRef.current,
        state: {
          liveConnected: Boolean(patch.liveConnected ?? remoteSyncState?.liveConnected),
          orbState: patch.orbState ?? remoteSyncState?.orbState ?? orbState,
          isMuted: Boolean(patch.isMuted ?? remoteSyncState?.isMuted),
          pcConnected: Boolean(patch.pcConnected),
          mode,
          use12HourClock,
          lastTranscript: latestLocalTranscript,
          activeHostId: patch.activeHostId ?? remoteSyncState?.activeHostId ?? "",
        },
      });
    } catch {
      // ignore
    }
  }, [
    liveConnected,
    orbState,
    isMuted,
    pcHealth.connected,
    mode,
    use12HourClock,
    latestLocalTranscript,
    isRemoteHostingLive,
    remoteSyncState?.liveConnected,
    remoteSyncState?.orbState,
    remoteSyncState?.isMuted,
    remoteSyncState?.activeHostId,
  ]);

  const handleDualToggleLiveOrMic = useCallback(() => {
    if (liveConnected) {
      stopLiveSession();
    } else if (isRemoteHostingLive) {
      sendSyncCommand("stop_live");
    } else {
      void startLiveSession();
    }
  }, [liveConnected, isRemoteHostingLive, sendSyncCommand, startLiveSession, stopLiveSession]);

  const handleDualToggleMute = useCallback(() => {
    if (liveConnected) {
      toggleMuteLocal();
    } else if (isRemoteHostingLive) {
      sendSyncCommand("toggle_mute");
    }
  }, [liveConnected, isRemoteHostingLive, sendSyncCommand, toggleMuteLocal]);

  const handleDualInterrupt = useCallback(() => {
    if (liveConnected) {
      interruptLocal();
    } else if (isRemoteHostingLive) {
      sendSyncCommand("interrupt");
    }
  }, [liveConnected, isRemoteHostingLive, interruptLocal, sendSyncCommand]);

  const handleOpenDashboard = useCallback(() => {
    if (window.aaiyraDesktop?.openDashboard) {
      window.aaiyraDesktop.openDashboard();
    } else {
      window.location.assign("/");
    }
  }, []);

  const handleCloseOrMinimizeFloating = useCallback(() => {
    if (window.aaiyraDesktop?.closeFloating) {
      window.aaiyraDesktop.closeFloating();
    } else {
      setMinimizedFloating(true);
    }
  }, []);

  if (isFloatingView) {
    return (
      <FloatingAssistantView
        orbState={effectiveOrbState}
        liveConnected={effectiveLiveConnected}
        isMuted={effectiveIsMuted}
        pcConnected={effectivePcConnected}
        mode={mode}
        use12HourClock={use12HourClock}
        lastTranscript={effectiveLastTranscript}
        syncConnected={syncConnected}
        minimized={minimizedFloating}
        getInputLevel={() => audioManagerRef.current.getInputLevel()}
        getOutputLevel={() => audioManagerRef.current.getOutputLevel()}
        onToggleLiveOrMic={handleDualToggleLiveOrMic}
        onToggleMute={handleDualToggleMute}
        onInterrupt={handleDualInterrupt}
        onToggleClockFormat={() => {
          const next = !use12HourClock;
          setUse12HourClock(next);
          sendSyncCommand("set_clock_format", { use12HourClock: next });
        }}
        onChangeMode={(nextMode) => {
          setMode(nextMode);
          sendSyncCommand("set_mode", { mode: nextMode });
        }}
        onOpenDashboard={handleOpenDashboard}
        onMinimize={handleCloseOrMinimizeFloating}
        onRestore={() => setMinimizedFloating(false)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#06080E] text-slate-100 flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#06080E]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-6 py-3.5">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab("voice")}
            className="font-display text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            Aaiyra
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {(
              [
                ["voice", "Voice Stage"],
                ["windows", "Windows PC"],
                ["vision", "Vision & Sensors"],
                ["memory", "Memory & Calls"],
                ["companions", "Companions"],
              ] as Array<[AppTab, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`whitespace-nowrap shrink-0 transition-colors pb-0.5 ${
                  activeTab === id
                    ? "text-white border-b-2 border-violet-500"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 primary CTA */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleDualToggleLiveOrMic}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                effectiveLiveConnected
                  ? "bg-rose-600 text-white hover:bg-rose-500"
                  : "bg-violet-600 text-white hover:bg-violet-500"
              }`}
            >
              {effectiveLiveConnected ? "End Live" : "Start Live"}
            </button>
          </div>
        </div>

        {/* Mobile Secondary Tab Bar */}
        <div className="flex md:hidden items-center gap-2 overflow-x-auto border-t border-white/5 px-4 py-2 text-xs">
          {(
            [
              ["voice", "Voice"],
              ["windows", "Windows PC"],
              ["vision", "Vision"],
              ["memory", "Memory"],
              ["companions", "Companions"],
            ] as Array<[AppTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`rounded-md px-3 py-1.5 font-medium whitespace-nowrap shrink-0 ${
                activeTab === id ? "bg-violet-600 text-white" : "text-slate-400 bg-white/5"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6">
        {errorBanner && (
          <div className="mb-5 flex items-center justify-between gap-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="h-4 w-4 text-rose-400 shrink-0" />
              <span>{errorBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="text-rose-300 hover:text-white shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Confirmation Modal / Banner for Sensitive Actions */}
        {pendingConfirm && (
          <div className="mb-5 rounded-xl border border-sky-500/40 bg-[#0D1426] p-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-white">{pendingConfirm.title}</p>
                <p className="text-xs text-slate-300 mt-0.5">{pendingConfirm.description}</p>
                {pendingConfirm.details && (
                  <p className="mt-1.5 rounded bg-[#06080E] px-2.5 py-1.5 text-xs font-mono text-sky-300 whitespace-pre-wrap">
                    {pendingConfirm.details}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void pendingConfirm.onDeny()}
                  className="rounded-lg border border-white/15 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-white/5 whitespace-nowrap shrink-0"
                >
                  Deny
                </button>
                <button
                  type="button"
                  onClick={() => void pendingConfirm.onApprove()}
                  className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 whitespace-nowrap shrink-0"
                >
                  Approve Action
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === "voice" && (
          <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Focal Stage: Live Clock + Orb + Live Controls */}
            <section className="rounded-xl border border-white/10 bg-[#0C101B] p-6 lg:col-span-5 flex flex-col justify-between gap-5">
              {/* Unboxed Status Metadata */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                <span>Owner: Prince</span>
                <span aria-hidden="true">·</span>
                <span className={effectivePcConnected ? "text-emerald-400" : "text-slate-400"}>
                  {effectivePcConnected ? "PC Connected" : "PC Disconnected"}
                </span>
                <span aria-hidden="true">·</span>
                <span>{cameraActive ? "Camera ON" : "Camera OFF"}</span>
                <span aria-hidden="true">·</span>
                <span>{screenActive ? "Screen ON" : "Screen OFF"}</span>
              </div>

              {/* Real-Time System Clock */}
              <LiveClock
                use12Hour={use12HourClock}
                onToggleFormat={() => setUse12HourClock((v) => !v)}
                variant="dashboard"
              />

              {/* Central Interactive Orb */}
              <div className="flex flex-col items-center justify-center py-1">
                <AaiyraOrb
                  state={effectiveOrbState}
                  getInputLevel={() => audioManagerRef.current.getInputLevel()}
                  getOutputLevel={() => audioManagerRef.current.getOutputLevel()}
                  onClick={handleDualToggleLiveOrMic}
                />
              </div>

              {/* Personality Mode Selector */}
              <div>
                <p className="text-xs font-medium text-slate-400 mb-2">Personality Mode</p>
                <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-[#06080E] p-1 border border-white/10">
                  {MODE_LABELS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMode(m.id)}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        mode === m.id
                          ? "bg-violet-600 text-white"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Primary Voice & Safety Action Controls */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <button
                  type="button"
                  onClick={handleDualToggleMute}
                  disabled={!effectiveLiveConnected}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-[#06080E] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/5 disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  {effectiveIsMuted ? <MicOff className="h-3.5 w-3.5 text-rose-400" /> : <Mic className="h-3.5 w-3.5 text-sky-400" />}
                  {effectiveIsMuted ? "Unmute" : "Mute Mic"}
                </button>

                <button
                  type="button"
                  onClick={handleDualInterrupt}
                  disabled={!effectiveLiveConnected}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-[#06080E] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/5 disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <VolumeX className="h-3.5 w-3.5" /> Interrupt
                </button>

                <button
                  type="button"
                  onClick={() => (cameraActive ? stopCamera() : void startCamera(selectedCameraId || undefined))}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    cameraActive
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                      : "border-white/10 bg-[#06080E] text-slate-200 hover:bg-white/5"
                  }`}
                >
                  <Camera className="h-3.5 w-3.5" /> {cameraActive ? "Cam ON" : "Camera"}
                </button>

                <button
                  type="button"
                  onClick={() => void handleEmergencyStop()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600/90 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-500 whitespace-nowrap shrink-0"
                >
                  <OctagonAlert className="h-3.5 w-3.5" /> Stop All
                </button>
              </div>
            </section>

            {/* Right Column: Conversation Feed & Quick Actions */}
            <section className="rounded-xl border border-white/10 bg-[#0C101B] p-6 lg:col-span-7 flex flex-col h-[640px]">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
                <div>
                  <h1 className="text-lg font-semibold text-white">Aaiyra Conversation Feed</h1>
                  <p className="text-xs text-slate-400">
                    Understands English, Hindi &amp; Hinglish · Auto-selects PC, Vision, Location &amp; INR Price tools
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAutoSpeakTextMode(!autoSpeakTextMode)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                      autoSpeakTextMode
                        ? "border-violet-500/40 bg-violet-500/15 text-violet-200"
                        : "border-white/10 bg-[#06080E] text-slate-400"
                    }`}
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    {autoSpeakTextMode ? "Voice Reply ON" : "Voice Reply OFF"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      screenActive ? stopScreenShare() : void startScreenShare()
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                      screenActive
                        ? "border-sky-500/40 bg-sky-500/15 text-sky-200"
                        : "border-white/10 bg-[#06080E] text-slate-300 hover:bg-white/5"
                    }`}
                  >
                    <Monitor className="h-3.5 w-3.5" />
                    {screenActive ? "Sharing Screen" : "Share Screen"}
                  </button>
                </div>
              </div>

              {/* Messages Stream */}
              <div className="flex-1 overflow-y-auto py-4 space-y-4 pr-1">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.role === "user" ? "items-end" : "items-start"
                    }`}
                  >
                    <div
                      className={`max-w-[88%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                        msg.role === "user"
                          ? "bg-violet-600/25 border border-violet-500/30 text-white"
                          : msg.role === "system"
                            ? "bg-[#06080E] border border-sky-500/30 text-slate-200 w-full"
                            : "bg-[#06080E] border border-white/10 text-slate-100"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-4 text-[11px] text-slate-400 mb-1">
                        <span>
                          {msg.role === "user" ? "Prince" : msg.role === "system" ? "Tool Output" : "Aaiyra"}
                        </span>
                        <span className="font-mono">{msg.timestamp}</span>
                      </div>
                      <p className="whitespace-pre-wrap">{msg.text}</p>

                      {msg.priceCard && (
                        <div className="mt-3 rounded-lg border border-white/10 bg-[#0C101B] p-3 text-xs space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-white">
                              {msg.priceCard.productName}
                            </span>
                            <span className="font-mono font-semibold text-emerald-400">
                              {msg.priceCard.currentPrice}
                            </span>
                          </div>
                          <p className="text-slate-300">{msg.priceCard.summary}</p>
                        </div>
                      )}

                      {msg.locationCard && (
                        <div className="mt-3 rounded-lg border border-white/10 bg-[#0C101B] p-3 text-xs space-y-1">
                          <p className="font-mono text-sky-300">
                            {msg.locationCard.latitude.toFixed(5)},{" "}
                            {msg.locationCard.longitude.toFixed(5)}
                          </p>
                          <a
                            href={msg.locationCard.googleMapsUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-sky-400 hover:underline inline-block"
                          >
                            Open in Google Maps
                          </a>
                        </div>
                      )}

                      {msg.sources && msg.sources.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-2.5 border-t border-white/10 pt-2 text-[11px]">
                          {msg.sources.slice(0, 4).map((s) => (
                            <a
                              key={s.uri}
                              href={s.uri}
                              target="_blank"
                              rel="noreferrer"
                              className="text-sky-400 hover:underline truncate max-w-[200px]"
                            >
                              {s.title}
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>

              {/* Quick Voice-Command Shortcuts & Input */}
              <div className="pt-3 border-t border-white/10 space-y-3">
                <div className="flex flex-wrap gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setTextInput("Aaiyra, open Calculator")}
                    className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#06080E] px-2.5 py-1 text-slate-300 hover:text-white"
                  >
                    <Laptop className="h-3 w-3 text-sky-400" /> Open Calculator
                  </button>
                  <button
                    type="button"
                    onClick={() => setTextInput("Aaiyra, what is the price of iPhone 17 Pro in India?")}
                    className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#06080E] px-2.5 py-1 text-slate-300 hover:text-white"
                  >
                    <Sparkles className="h-3 w-3 text-violet-400" /> iPhone 17 Pro Price
                  </button>
                  <button
                    type="button"
                    onClick={() => setTextInput("Aaiyra, where am I right now?")}
                    className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#06080E] px-2.5 py-1 text-slate-300 hover:text-white"
                  >
                    Where am I?
                  </button>
                  <button
                    type="button"
                    onClick={() => setTextInput("Aaiyra, what time is it right now?")}
                    className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#06080E] px-2.5 py-1 text-slate-300 hover:text-white"
                  >
                    Local Time
                  </button>
                  <button
                    type="button"
                    onClick={() => setTextInput("Aaiyra, what is on my screen right now?")}
                    className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#06080E] px-2.5 py-1 text-slate-300 hover:text-white"
                  >
                    <Monitor className="h-3 w-3 text-sky-400" /> Check Screen
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("memory")}
                    className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#06080E] px-2.5 py-1 text-slate-300 hover:text-white"
                  >
                    <PhoneCall className="h-3 w-3 text-emerald-400" /> Contacts &amp; Calls
                  </button>
                </div>

                <form onSubmit={handleSendText} className="flex gap-2">
                  <input
                    type="text"
                    placeholder={
                      liveConnected
                        ? "Live voice is active—speak or type a follow-up..."
                        : "Message Aaiyra in English, Hindi, or Hinglish..."
                    }
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                    className="flex-1 rounded-lg border border-white/10 bg-[#06080E] px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={chatBusy || !textInput.trim()}
                    className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    <Send className="h-4 w-4" />
                    {chatBusy ? "Thinking..." : "Send"}
                  </button>
                </form>
              </div>
            </section>
          </div>

          {/* Dashboard Lower Utility Row: System Information + Internet Search */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* System Information & Dual-Display Switcher */}
            <section className="rounded-xl border border-white/10 bg-[#0C101B] p-5 lg:col-span-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-sky-400" />
                  <h2 className="text-sm font-semibold text-white">System Information &amp; Sync</h2>
                </div>
                <span className="text-[11px] font-mono text-slate-400">
                  {syncConnected ? "Dual-Display Synced" : "Sync Reconnecting"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg border border-white/10 bg-[#06080E] p-3">
                  <p className="text-[11px] text-slate-400">Windows Companion</p>
                  <p className={`mt-1 font-medium ${effectivePcConnected ? "text-emerald-400" : "text-slate-200"}`}>
                    {effectivePcConnected
                      ? pcHealth.hostname || "Connected"
                      : "Standby (Local Browser)"}
                  </p>
                </div>

                <div className="rounded-lg border border-white/10 bg-[#06080E] p-3">
                  <p className="text-[11px] text-slate-400">Host Compute</p>
                  <p className="mt-1 font-mono text-slate-200">
                    {pcSystemInfo.cpu_percent !== undefined
                      ? `CPU ${pcSystemInfo.cpu_percent}% · RAM ${pcSystemInfo.ram_percent}%`
                      : `${pcSystemInfo.platform || "Desktop"} · ${pcSystemInfo.cores || "?"} cores`}
                  </p>
                </div>

                <div className="rounded-lg border border-white/10 bg-[#06080E] p-3">
                  <p className="text-[11px] text-slate-400">Battery &amp; Network</p>
                  <p className="mt-1 font-mono text-slate-200">
                    {pcSystemInfo.battery_percent !== null && pcSystemInfo.battery_percent !== undefined
                      ? `${pcSystemInfo.battery_percent}% ${pcSystemInfo.battery_charging ? "Charging" : "Battery"}`
                      : navigator.onLine
                        ? "Online · AC / Sensor N/A"
                        : "Offline"}
                  </p>
                </div>

                <div className="rounded-lg border border-white/10 bg-[#06080E] p-3">
                  <p className="text-[11px] text-slate-400">Active Voice Host</p>
                  <p className="mt-1 text-slate-200">
                    {liveConnected
                      ? "Dashboard Mic"
                      : isRemoteHostingLive
                        ? "Floating Window Mic"
                        : "Standby"}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <a
                  href="/?view=floating"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-600/20 px-3 py-1.5 text-xs font-medium text-violet-200 hover:bg-violet-600/30 transition-colors whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Open Floating Mode
                </a>
                <button
                  type="button"
                  onClick={() => setActiveTab("memory")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#06080E] px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white whitespace-nowrap shrink-0"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-sky-400" /> Assistant Settings
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("companions")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#06080E] px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white whitespace-nowrap shrink-0"
                >
                  <Laptop className="h-3.5 w-3.5 text-emerald-400" /> Electron &amp; Agents
                </button>
              </div>
            </section>

            {/* Quick Internet Search */}
            <section className="rounded-xl border border-white/10 bg-[#0C101B] p-5 lg:col-span-7 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Globe className="h-4 w-4 text-sky-400" />
                  <h2 className="text-sm font-semibold text-white">Internet Search</h2>
                </div>
                <span className="text-[11px] text-slate-400">
                  Real-time Google Search grounding via Gemini
                </span>
              </div>

              <form onSubmit={handleQuickInternetSearch} className="flex gap-2">
                <input
                  type="text"
                  value={quickSearchQuery}
                  onChange={(e) => setQuickSearchQuery(e.target.value)}
                  placeholder="Search live news, tech specs, weather, or Indian market updates..."
                  className="flex-1 rounded-lg border border-white/10 bg-[#06080E] px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={quickSearchBusy || !quickSearchQuery.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <Search className="h-3.5 w-3.5" />
                  {quickSearchBusy ? "Searching..." : "Search"}
                </button>
              </form>

              <div className="min-h-[84px] rounded-lg border border-white/10 bg-[#06080E] p-3.5 text-xs">
                {!quickSearchResult && !quickSearchBusy && (
                  <p className="text-slate-500">
                    Enter a query above to run a live grounded web search, or ask Aaiyra by voice.
                  </p>
                )}
                {quickSearchBusy && (
                  <p className="text-sky-400">Querying live web sources...</p>
                )}
                {quickSearchResult?.error && (
                  <p className="text-rose-300">{quickSearchResult.error}</p>
                )}
                {quickSearchResult?.answer && (
                  <div className="space-y-2">
                    <p className="text-slate-200 leading-relaxed whitespace-pre-wrap">
                      {quickSearchResult.answer}
                    </p>
                    {quickSearchResult.sources && quickSearchResult.sources.length > 0 && (
                      <div className="flex flex-wrap gap-3 border-t border-white/10 pt-2">
                        {quickSearchResult.sources.slice(0, 4).map((s) => (
                          <a
                            key={s.uri}
                            href={s.uri}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[11px] text-sky-400 hover:underline truncate max-w-[220px]"
                          >
                            {s.title}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>
          </div>
          </div>
        )}

        {activeTab === "windows" && (
          <WindowsControlPanel
            agentClient={agentClient}
            config={windowsConfig}
            health={pcHealth}
            logs={logs}
            onUpdateConfig={setWindowsConfig}
            onRefreshHealth={refreshPcHealth}
            onEmergencyStop={handleEmergencyStop}
            onLogAction={addLog}
            onSwitchToCompanions={() => setActiveTab("companions")}
          />
        )}

        {activeTab === "vision" && (
          <VisionSensorsPanel
            screenActive={screenActive}
            cameraActive={cameraActive}
            cameraDevices={cameraDevices}
            selectedCameraId={selectedCameraId}
            screenVideoRef={screenVideoRef}
            cameraVideoRef={cameraVideoRef}
            pcConnected={pcHealth.connected && windowsConfig.pcControlEnabled}
            location={location}
            locationLoading={locationLoading}
            locationError={locationError}
            onStartScreenShare={startScreenShare}
            onStopScreenShare={stopScreenShare}
            onAnalyzeScreen={analyzeScreenFrame}
            onCapturePcScreen={captureAndAnalyzePcScreen}
            onStartCamera={startCamera}
            onStopCamera={stopCamera}
            onSelectCamera={setSelectedCameraId}
            onAnalyzeCamera={analyzeCameraFrame}
            onRefreshLocation={refreshLocation}
            onSearchPrice={searchPriceIntelligence}
          />
        )}

        {activeTab === "memory" && (
          <MemoryCallsPanel
            memories={memories}
            language={language}
            contacts={contacts}
            reminders={reminders}
            proactive={proactive}
            voiceName={voiceName}
            availableVoices={availableVoices}
            audioInputDevices={audioInputs}
            selectedMicId={selectedMicId}
            volume={volume}
            onAddMemory={(fact) => setMemories((p) => (p.includes(fact) ? p : [...p, fact]))}
            onDeleteMemory={(idx) => setMemories((p) => p.filter((_, i) => i !== idx))}
            onClearHistory={() => setMessages([])}
            onChangeLanguage={setLanguage}
            onAddContact={(c) =>
              setContacts((p) => [...p, { ...c, id: `${Date.now()}-${Math.random()}` }])
            }
            onDeleteContact={(id) => setContacts((p) => p.filter((c) => c.id !== id))}
            onTriggerCall={(c) => void executeToolCall("call_contact", { contact_name: c.name })}
            onTriggerWhatsApp={(c, msg) =>
              void executeToolCall("send_message", { contact_name: c.name, message: msg })
            }
            onTriggerGmail={(email, subject, body) =>
              void executeToolCall("prepare_gmail", {
                recipient_email: email,
                subject,
                body,
              })
            }
            onAddReminder={(title, mins) =>
              void executeToolCall("create_reminder", { title, minutes_from_now: mins })
            }
            onDeleteReminder={(id) => setReminders((p) => p.filter((r) => r.id !== id))}
            onUpdateProactive={setProactive}
            onChangeVoice={setVoiceName}
            onSelectMic={setSelectedMicId}
            onChangeVolume={setVolume}
            onTestProactiveGreeting={() => {
              const greeting = `Hey Prince! Hope your day is going strong. Let me know if you want me to open your apps or check the market.`;
              appendMessage({ role: "model", text: greeting });
              void speakTextTts(greeting);
            }}
          />
        )}

        {activeTab === "companions" && <CompanionsPanel />}
      </main>

      {/* Persistent hidden stream anchors so Live vision works across all tabs */}
      <video ref={bgScreenVideoRef} autoPlay playsInline muted className="hidden" />
      <video ref={bgCameraVideoRef} autoPlay playsInline muted className="hidden" />

      {/* Quiet Footer */}
      <footer className="border-t border-white/10 bg-[#06080E] px-6 py-3">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>Aaiyra AI · Personal Voice Assistant for Prince</span>
          <span>Made by Sudhanshu</span>
        </div>
      </footer>
    </div>
  );
}
