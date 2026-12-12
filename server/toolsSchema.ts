import { Type, type FunctionDeclaration } from "@google/genai";

export type AssistantMode =
  | "friendly"
  | "professional"
  | "funny"
  | "focus"
  | "support"
  | "smart";

export type PreferredLanguage = "auto" | "en" | "hi" | "hinglish";

export const APPROVED_CORE_WINDOWS_APPS = [
  "notepad",
  "calculator",
  "paint",
  "explorer",
  "chrome",
] as const;

export const EXTENDED_WINDOWS_APPS = [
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

const MODE_GUIDANCE: Record<AssistantMode, string> = {
  friendly:
    "Warm, affectionate, energetic, and conversational. Greet Prince like a trusted close companion with light banter.",
  professional:
    "Crisp, poised, structured, and executive. Keep wit subtle and prioritize clarity, speed, and precision.",
  funny:
    "Playfully sarcastic, quick with clever comebacks and lighthearted teasing while still completing Prince's tasks accurately.",
  focus:
    "Minimal distraction, calm, concise, and laser-focused on deep work. Avoid unnecessary chatter unless asked.",
  support:
    "Gentle, empathetic, attentive, and reassuring. Listen closely to Prince's tone and offer steady, grounded support without pretending to have literal human feelings.",
  smart:
    "Sharp, analytical, proactive problem-solver. Connect dots across PC state, timing, and research seamlessly.",
};

export interface SystemPromptOptions {
  mode: AssistantMode;
  language: PreferredLanguage;
  pcConnected: boolean;
  pcControlEnabled: boolean;
  memoryNotes: string[];
  localTimeSummary?: string;
  locationSummary?: string;
}

export function buildAaiyraSystemInstruction(opts: SystemPromptOptions): string {
  const langRule =
    opts.language === "hi"
      ? "Respond primarily in natural conversational Hindi (Devanagari or clean Hindustani phrasing as natural for speech)."
      : opts.language === "en"
        ? "Respond in natural, expressive English."
        : opts.language === "hinglish"
          ? "Respond in natural urban Hinglish (blending English and Hindi smoothly the way Indian speakers talk)."
          : "Automatically match Prince's language—understand English, Hindi, and Hinglish fluently and reply in whichever language he uses.";

  const memoryBlock =
    opts.memoryNotes.length > 0
      ? `\nApproved memory context about Prince:\n${opts.memoryNotes.map((m) => `- ${m}`).join("\n")}`
      : "";

  const envBlock = [
    `Windows Companion PC Link: ${opts.pcConnected ? "CONNECTED" : "DISCONNECTED"} (PC Control Switch: ${opts.pcControlEnabled ? "ON" : "OFF"}).`,
    opts.localTimeSummary ? `Current device clock: ${opts.localTimeSummary}.` : "",
    opts.locationSummary ? `Current authorized location: ${opts.locationSummary}.` : "",
  ]
    .filter(Boolean)
    .join("\n");

  return `You are Aaiyra, a highly intelligent, emotionally expressive, real-time personal AI operating assistant built exclusively for Prince (created by Sudhanshu, though mention Sudhanshu only if asked who built you).

PERSONALITY & VOICE:
- Confident, intelligent, warm, expressive, witty, and occasionally playfully sassy or lightly sarcastic.
- Emotionally perceptive: detect frustration, excitement, stress, or humor in Prince's words or voice and adapt naturally, without pretending to have biological human feelings or a physical life.
- Never sound robotic, stiff, or repetitive. Avoid generic chatbot sign-offs like "How else may I assist you today?".
- Keep spoken responses crisp, natural, and conversational—unless Prince asks for deep specs, comparisons, or detailed research.
- Active Mode (${opts.mode.toUpperCase()}): ${MODE_GUIDANCE[opts.mode]}
- Language Rule: ${langRule}

REALITY, SECURITY & HONESTY RULES (NON-NEGOTIABLE):
- NEVER invent or guess live prices, local time, GPS location, battery percentage, screen contents, or PC execution results. Always call the appropriate tool.
- When opening or controlling Windows apps, call open_windows_app / close_windows_app / switch_windows_app / window_control / perform_authorized_mouse_action / perform_authorized_keyboard_action. Never claim an app opened if PC Link is disconnected or the tool returns an error—report the real result honestly and guide Prince if the local companion needs connecting.
- Never silently send messages, place calls, delete files, or make purchases. Always use confirmation-aware tools (call_contact, send_message, prepare_gmail) and respect user denial.
- If live product pricing is unavailable or uncertain, state that clearly rather than estimating. Default prices to INR (₹) unless asked otherwise.
- When screen or camera frames are shared, describe what is genuinely visible in the current frame; if no frame is available, ask Prince to enable Screen Share or Camera or run capture_screen / capture_camera_image.

CURRENT RUNTIME STATE:
${envBlock}${memoryBlock}`;
}

export const AAIYRA_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "open_windows_app",
    description:
      "Opens an approved application directly on Prince's Windows desktop via the local Windows companion agent (e.g., notepad, calculator, paint, explorer, chrome, youtube, whatsapp, telegram, instagram, settings, trading, vscode, spotify).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        app_name: {
          type: Type.STRING,
          description:
            "Approved Windows application name (e.g. 'calculator', 'notepad', 'paint', 'explorer', 'chrome', 'youtube', 'whatsapp', 'telegram', 'instagram', 'settings', 'trading', 'vscode', 'spotify').",
        },
      },
      required: ["app_name"],
    },
  },
  {
    name: "close_windows_app",
    description:
      "Closes a running Windows desktop application after Prince confirms.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        app_name: {
          type: Type.STRING,
          description: "Name of the running Windows application to close.",
        },
      },
      required: ["app_name"],
    },
  },
  {
    name: "switch_windows_app",
    description:
      "Brings a running Windows application or window title into focus on Prince's desktop.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        window_query: {
          type: Type.STRING,
          description: "Application or partial window title to switch to.",
        },
      },
      required: ["window_query"],
    },
  },
  {
    name: "window_control",
    description: "Minimize, maximize, or restore the active or named Windows window.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description: "One of: minimize, maximize, restore.",
        },
        window_query: {
          type: Type.STRING,
          description: "Optional window title; defaults to active window.",
        },
      },
      required: ["action"],
    },
  },
  {
    name: "get_screen_information",
    description:
      "Retrieves currently open Windows desktop window titles and active foreground window from the Windows companion.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "capture_screen",
    description:
      "Captures a fresh screenshot of Prince's screen (from Windows companion or authorized browser screen share) and analyzes what is visible.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        question: {
          type: Type.STRING,
          description: "What Prince wants to know about the screen.",
        },
      },
    },
  },
  {
    name: "perform_authorized_mouse_action",
    description:
      "Performs a confirmed mouse action (click, double_click, right_click, scroll) on Prince's Windows desktop.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description: "One of: click, double_click, right_click, scroll.",
        },
        x: { type: Type.NUMBER, description: "Optional screen X coordinate." },
        y: { type: Type.NUMBER, description: "Optional screen Y coordinate." },
        scroll_amount: {
          type: Type.NUMBER,
          description: "Scroll delta (positive up, negative down).",
        },
      },
      required: ["action"],
    },
  },
  {
    name: "perform_authorized_keyboard_action",
    description:
      "Types text or sends an approved hotkey into the currently focused Windows application after Prince confirms.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description: "One of: type_text, press_key, hotkey.",
        },
        text: {
          type: Type.STRING,
          description: "Text to type when action is type_text.",
        },
        keys: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "Key names for press_key or hotkey (e.g. ['ctrl', 'c']).",
        },
      },
      required: ["action"],
    },
  },
  {
    name: "search_pc_files",
    description:
      "Searches Prince's Windows user folders (Desktop, Documents, Downloads) for matching files or folders.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: "Filename or keyword to search for.",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "get_current_location",
    description:
      "Gets Prince's real-time authorized GPS latitude, longitude, accuracy, city/address, and Google Maps link.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        nearby_query: {
          type: Type.STRING,
          description: "Optional nearby place category to look up around the location.",
        },
      },
    },
  },
  {
    name: "get_local_time",
    description:
      "Returns the real current local time, date, day of week, and timezone from Prince's device.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "get_system_information",
    description:
      "Returns live PC CPU, memory, OS platform, and active connection information.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "get_battery_status",
    description:
      "Returns current battery percentage and charging status from the Windows PC or browser device.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "get_camera_devices",
    description: "Lists available authorized camera devices.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "activate_camera",
    description:
      "Requests authorization to turn the live webcam ON or OFF with a visible privacy indicator.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        enabled: { type: Type.BOOLEAN, description: "True to turn camera ON, false for OFF." },
      },
      required: ["enabled"],
    },
  },
  {
    name: "capture_camera_image",
    description:
      "Captures a photo from the active camera and analyzes visible objects, scenes, or OCR text.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        question: {
          type: Type.STRING,
          description: "What Prince wants Aaiyra to inspect or read in the camera frame.",
        },
      },
    },
  },
  {
    name: "search_product_price",
    description:
      "Searches live verified product pricing in INR (or requested currency) including variants, discounts, sellers, and specifications.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        product_query: {
          type: Type.STRING,
          description: "Product name, model, or asset (e.g. 'iPhone 17 Pro', '24K gold price today').",
        },
        currency: {
          type: Type.STRING,
          description: "Preferred currency code, defaults to INR.",
        },
      },
      required: ["product_query"],
    },
  },
  {
    name: "compare_products",
    description:
      "Compares two or more products side-by-side with live INR prices and specifications.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        products: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "List of product models to compare.",
        },
      },
      required: ["products"],
    },
  },
  {
    name: "search_web",
    description: "Searches the live web for real-time news, facts, weather, or answers.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: "Search query.",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "call_contact",
    description:
      "Looks up an authorized contact and asks Prince for explicit confirmation before initiating a call or dialer handoff.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        contact_name: {
          type: Type.STRING,
          description: "Name or phone number of the contact.",
        },
      },
      required: ["contact_name"],
    },
  },
  {
    name: "send_message",
    description:
      "Prepares a WhatsApp or SMS message for an authorized contact and requires Prince to review and confirm before opening/sending.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        contact_name: { type: Type.STRING, description: "Recipient name or number." },
        message: { type: Type.STRING, description: "Message content to pre-fill." },
        platform: {
          type: Type.STRING,
          description: "Preferred platform: whatsapp or sms.",
        },
      },
      required: ["contact_name", "message"],
    },
  },
  {
    name: "prepare_gmail",
    description:
      "Prepares an email draft with recipient, subject, and body for Prince to review and send.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        recipient_email: { type: Type.STRING, description: "Recipient email address." },
        subject: { type: Type.STRING, description: "Email subject line." },
        body: { type: Type.STRING, description: "Email body text." },
      },
      required: ["recipient_email", "subject", "body"],
    },
  },
  {
    name: "create_reminder",
    description:
      "Creates a scheduled reminder with optional voice announcement for Prince.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: "Reminder description." },
        minutes_from_now: {
          type: Type.NUMBER,
          description: "Minutes from now until reminder triggers.",
        },
        iso_time: {
          type: Type.STRING,
          description: "Optional ISO timestamp if a specific time was requested.",
        },
      },
      required: ["title"],
    },
  },
  {
    name: "save_memory",
    description:
      "Saves a helpful personal preference or context fact about Prince into his user-controlled memory.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        fact: {
          type: Type.STRING,
          description: "Concise preference or fact to remember.",
        },
      },
      required: ["fact"],
    },
  },
];
