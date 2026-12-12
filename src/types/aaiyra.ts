export type OrbState =
  | "idle"
  | "listening"
  | "thinking"
  | "speaking"
  | "executing"
  | "connected"
  | "error";

export type AssistantMode =
  | "friendly"
  | "professional"
  | "funny"
  | "focus"
  | "support"
  | "smart";

export type PreferredLanguage = "auto" | "en" | "hi" | "hinglish";

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface PriceIntelligenceData {
  productName: string;
  brand?: string;
  currency: string;
  verified: boolean;
  currentPrice: string;
  originalPrice?: string;
  discountPercent?: string;
  availability?: string;
  summary: string;
  variants?: Array<{ name: string; price: string }>;
  sellers?: Array<{ seller: string; price: string; note?: string }>;
  keySpecs?: string[];
  checkedAt: string;
  sources?: GroundingSource[];
}

export interface LocationSnapshot {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  address?: string;
  city?: string;
  country?: string;
  googleMapsUrl: string;
  nearbySummary?: string;
  mapLinks?: GroundingSource[];
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "model" | "system";
  text: string;
  timestamp: string;
  sources?: GroundingSource[];
  priceCard?: PriceIntelligenceData;
  locationCard?: LocationSnapshot;
  attachmentPreview?: string;
}

export interface WindowsAgentConfig {
  baseUrl: string;
  token: string;
  pcControlEnabled: boolean;
  confirmBeforeOpenApp: boolean;
}

export interface WindowsAgentHealth {
  connected: boolean;
  paused: boolean;
  hostname?: string;
  os?: string;
  approvedApps: string[];
  lastCommand?: string;
  lastCommandAt?: string;
  error?: string;
}

export interface ContactEntry {
  id: string;
  name: string;
  phone: string;
  email?: string;
}

export interface ReminderItem {
  id: string;
  title: string;
  triggerAt: string;
  triggered: boolean;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  tool: string;
  detail: string;
  status: "success" | "denied" | "error";
}

export interface PendingConfirmation {
  id: string;
  toolName: string;
  title: string;
  description: string;
  details?: string;
  onApprove: () => Promise<void> | void;
  onDeny: () => Promise<void> | void;
}

export interface ProactiveSettings {
  proactiveMode: boolean;
  quietHoursEnabled: boolean;
  quietStart: string; // "22:00"
  quietEnd: string;   // "07:00"
  voiceAnnouncements: boolean;
  wakeWordEnabled: boolean;
  scheduledGreetingEnabled: boolean;
}

export interface SyncStatePayload {
  liveConnected: boolean;
  orbState: OrbState;
  isMuted: boolean;
  pcConnected: boolean;
  mode: AssistantMode;
  use12HourClock: boolean;
  lastTranscript: string;
  activeHostId?: string;
  updatedAt?: string;
}

export interface AaiyraDesktopBridge {
  openDashboard: () => void;
  closeFloating: () => void;
  minimizeFloating?: () => void;
  isElectron?: boolean;
}

declare global {
  interface Window {
    aaiyraDesktop?: AaiyraDesktopBridge;
  }
}

