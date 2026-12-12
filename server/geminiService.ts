import { GoogleGenAI, ThinkingLevel, Type, type Content } from "@google/genai";
import {
  AAIYRA_FUNCTION_DECLARATIONS,
  buildAaiyraSystemInstruction,
  type SystemPromptOptions,
} from "./toolsSchema.ts";

const USER_AGENT_HEADER = { "User-Agent": "aistudio-build" };

export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: USER_AGENT_HEADER },
});

export const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: { headers: USER_AGENT_HEADER },
});

export const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: { headers: USER_AGENT_HEADER },
});

export interface GroundingSource {
  title: string;
  uri: string;
}

function extractGroundingSources(response: any): GroundingSource[] {
  const chunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  const out: GroundingSource[] = [];
  for (const chunk of chunks) {
    const web = chunk?.web;
    const maps = chunk?.maps;
    const uri = web?.uri || maps?.uri;
    const title = web?.title || maps?.title || uri;
    if (uri && !seen.has(uri)) {
      seen.add(uri);
      out.push({ title: String(title), uri: String(uri) });
    }
  }
  return out;
}

export interface ChatTurnInput {
  history: Array<{ role: "user" | "model"; text: string }>;
  userMessage: string;
  imageBase64?: string;
  imageMimeType?: string;
  promptOptions: SystemPromptOptions;
}

export async function generateChatTurn(input: ChatTurnInput) {
  const contents: Content[] = input.history.slice(-16).map((item) => ({
    role: item.role,
    parts: [{ text: item.text }],
  }));

  const userParts: any[] = [];
  if (input.imageBase64) {
    userParts.push({
      inlineData: {
        data: input.imageBase64,
        mimeType: input.imageMimeType || "image/jpeg",
      },
    });
  }
  userParts.push({ text: input.userMessage });
  contents.push({ role: "user", parts: userParts });

  const response = await ai.models.generateContent({
    model: "gemini-4-hydrogen",
    contents,
    config: {
      systemInstruction: buildAaiyraSystemInstruction(input.promptOptions),
      tools: [{ functionDeclarations: AAIYRA_FUNCTION_DECLARATIONS }],
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const modelContent = response.candidates?.[0]?.content;
  const functionCalls = response.functionCalls ?? [];
  const sources = extractGroundingSources(response);

  return {
    text: response.text ?? "",
    functionCalls,
    modelContent,
    sources,
  };
}

export async function continueChatAfterTools(input: {
  contents: Content[];
  promptOptions: SystemPromptOptions;
}) {
  const response = await ai.models.generateContent({
    model: "gemini-4-hydrogen",
    contents: input.contents,
    config: {
      systemInstruction: buildAaiyraSystemInstruction(input.promptOptions),
      tools: [{ functionDeclarations: AAIYRA_FUNCTION_DECLARATIONS }],
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  return {
    text: response.text ?? "",
    functionCalls: response.functionCalls ?? [],
    modelContent: response.candidates?.[0]?.content,
    sources: extractGroundingSources(response),
  };
}

export async function analyzeVisionFrame(params: {
  imageBase64: string;
  mimeType: string;
  question: string;
  source: "screen" | "camera";
  promptOptions: SystemPromptOptions;
}) {
  const promptPrefix =
    params.source === "screen"
      ? "Analyze this screenshot of Prince's screen. Identify active windows, visible UI elements, errors, or readable text (OCR), and answer accurately:"
      : "Analyze this live camera frame for Prince. Identify visible objects, scenes, and any readable text (OCR) accurately:";

  const response = await ai.models.generateContent({
    model: "gemini-4-hydrogen",
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: params.mimeType || "image/jpeg",
            data: params.imageBase64,
          },
        },
        { text: `${promptPrefix} ${params.question}` },
      ],
    },
    config: {
      systemInstruction: buildAaiyraSystemInstruction(params.promptOptions),
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  return {
    analysis: response.text ?? "I could not read details from that frame.",
  };
}

export async function fetchProductPriceIntelligence(params: {
  query: string;
  currency?: string;
}) {
  const currency = params.currency || "INR";
  const searchPrompt = `Find current verified real-time market pricing and details for: "${params.query}".
Target currency: ${currency} (default Indian Rupees INR ₹).
Include when verified from live search results:
- Exact brand and model
- Current price and original MRP / discount percentage if available
- Storage/trim variants
- Available sellers / platforms
- Key specifications
- Availability status and brief comparison/buying insight
NEVER fabricate or guess prices. If live pricing cannot be verified for a specific variant or unreleased item, state that transparently.`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: searchPrompt,
      config: {
        tools: [{ googleSearch: {} }],
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            productName: { type: Type.STRING },
            brand: { type: Type.STRING },
            currency: { type: Type.STRING },
            verified: { type: Type.BOOLEAN },
            currentPrice: { type: Type.STRING },
            originalPrice: { type: Type.STRING },
            discountPercent: { type: Type.STRING },
            availability: { type: Type.STRING },
            summary: { type: Type.STRING },
            variants: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  price: { type: Type.STRING },
                },
              },
            },
            sellers: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  seller: { type: Type.STRING },
                  price: { type: Type.STRING },
                  note: { type: Type.STRING },
                },
              },
            },
            keySpecs: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ["productName", "currency", "verified", "currentPrice", "summary"],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? "{}").trim());
    return {
      ...parsed,
      checkedAt: new Date().toISOString(),
      sources: extractGroundingSources(response),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) {
      throw new Error(
        "Live Google Search price grounding quota is currently exhausted on this API key. Check your billing-enabled key in Settings > Secrets—Aaiyra will not fabricate prices."
      );
    }
    throw err;
  }
}

export async function fetchWebSearch(query: string) {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: `Search the live web and provide a concise, accurate, verified answer for: ${query}`,
      config: {
        tools: [{ googleSearch: {} }],
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    return {
      answer: response.text ?? "",
      sources: extractGroundingSources(response),
      checkedAt: new Date().toISOString(),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) {
      throw new Error(
        "Live Google Search grounding quota is currently exhausted on this API key. Check Settings > Secrets."
      );
    }
    throw err;
  }
}

export async function fetchLocationInsights(params: {
  latitude: number;
  longitude: number;
  query?: string;
}) {
  let address = "";
  let city = "";
  let country = "";

  try {
    const geoRes = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        params.latitude
      )}&lon=${encodeURIComponent(params.longitude)}`,
      {
        headers: {
          "User-Agent": "AaiyraAI-Assistant/1.0",
          Accept: "application/json",
        },
      }
    );
    if (geoRes.ok) {
      const geoData: any = await geoRes.json();
      address = geoData.display_name || "";
      city =
        geoData.address?.city ||
        geoData.address?.town ||
        geoData.address?.village ||
        geoData.address?.state_district ||
        "";
      country = geoData.address?.country || "";
    }
  } catch {
    // Non-fatal if reverse geocode network fails
  }

  let nearbySummary = "";
  let mapLinks: GroundingSource[] = [];
  if (params.query) {
    try {
      const mapResponse = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: params.query,
        config: {
          tools: [{ googleMaps: {} }],
          toolConfig: {
            retrievalConfig: {
              latLng: {
                latitude: params.latitude,
                longitude: params.longitude,
              },
            },
          },
        },
      });
      nearbySummary = mapResponse.text ?? "";
      mapLinks = extractGroundingSources(mapResponse);
    } catch {
      // Maps grounding optional
    }
  }

  return {
    latitude: params.latitude,
    longitude: params.longitude,
    address,
    city,
    country,
    googleMapsUrl: `https://www.google.com/maps?q=${params.latitude},${params.longitude}`,
    nearbySummary,
    mapLinks,
  };
}

export async function synthesizeSpeech(params: {
  text: string;
  voiceName?: string;
  style?: string;
}) {
  const response = await ttsAi.models.generateContent({
    model: "gemini-3.8-flash-lite-tts",
    contents: [
      {
        role: "user",
        parts: [
          {
            text: params.text,
            speechMetadata: {
              style:
                params.style ||
                "Natural, warm, expressive, confident female personal AI voice",
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ["AUDIO"],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: params.voiceName || "Kore",
          },
        },
      },
    },
  });

  const base64Audio =
    response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

  if (!base64Audio) {
    throw new Error("TTS response did not include audio bytes.");
  }

  return {
    audioBase64: base64Audio,
    mimeType: "audio/wav",
  };
}

export async function listAvailableVoices() {
  const fallback = [
    { id: "Kore", display_name: "Kore", gender: "female", description: "Warm & articulate" },
    { id: "Aoede", display_name: "Aoede", gender: "female", description: "Expressive & bright" },
    { id: "Zephyr", display_name: "Zephyr", gender: "female", description: "Clear & energetic" },
    { id: "Leda", display_name: "Leda", gender: "female", description: "Calm & composed" },
    { id: "Puck", display_name: "Puck", gender: "male", description: "Upbeat conversational" },
    { id: "Charon", display_name: "Charon", gender: "male", description: "Deep & steady" },
  ];

  try {
    const { voices = [] } = await liveAi.voices.list({
      type: ["prebuilt"],
      page_size: 60,
    });
    if (voices.length === 0) return fallback;
    return voices.map((v: any) => ({
      id: v.id,
      display_name: v.display_name || v.id,
      gender: v.gender || "unknown",
      description: v.description || v.accent || "Preset voice",
      language_code: v.language_code,
    }));
  } catch {
    return fallback;
  }
}
