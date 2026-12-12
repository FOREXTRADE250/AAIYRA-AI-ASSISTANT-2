import "dotenv/config";
import express from "express";
import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { Modality, type LiveServerMessage } from "@google/genai";
import { WebSocketServer, type WebSocket } from "ws";
import {
  analyzeVisionFrame,
  continueChatAfterTools,
  fetchLocationInsights,
  fetchProductPriceIntelligence,
  fetchWebSearch,
  generateChatTurn,
  listAvailableVoices,
  liveAi,
  synthesizeSpeech,
} from "./server/geminiService.ts";
import {
  AAIYRA_FUNCTION_DECLARATIONS,
  buildAaiyraSystemInstruction,
  type SystemPromptOptions,
} from "./server/toolsSchema.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === "production";

function formatGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes("API_KEY_INVALID") || msg.includes("PERMISSION_DENIED") || msg.includes("403")) {
    return {
      status: 403,
      message:
        "Gemini API authentication failed. Please verify your GEMINI_API_KEY in Settings > Secrets.",
    };
  }
  if (msg.includes("RESOURCE_EXHAUSTED") || msg.includes("429")) {
    return {
      status: 429,
      message:
        "Gemini API rate limit or quota reached. Please retry shortly or check your API tier in Settings > Secrets.",
    };
  }
  if (msg.includes("NOT_FOUND") || msg.includes("404")) {
    return {
      status: 404,
      message: "Requested Gemini model or endpoint was not found.",
    };
  }
  return { status: 500, message: msg || "Unexpected server error." };
}

function collectFilesRecursive(
  baseDir: string,
  relPrefix = ""
): Array<{ path: string; content: string }> {
  if (!fs.existsSync(baseDir)) return [];
  const entries = fs.readdirSync(baseDir, { withFileTypes: true });
  const results: Array<{ path: string; content: string }> = [];
  for (const entry of entries) {
    const fullPath = path.join(baseDir, entry.name);
    const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursive(fullPath, relPath));
    } else if (entry.isFile()) {
      results.push({
        path: relPath,
        content: fs.readFileSync(fullPath, "utf-8"),
      });
    }
  }
  return results;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "20mb" }));

  // Health Check
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      service: "Aaiyra AI Server",
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      timestamp: new Date().toISOString(),
    });
  });

  // Preset Voices List
  app.get("/api/voices", async (_req, res) => {
    try {
      const voices = await listAvailableVoices();
      res.json({ voices });
    } catch (err) {
      const e = formatGeminiError(err);
      res.status(e.status).json({ error: e.message });
    }
  });

  // Conversational Chat + Hybrid Tools
  app.post("/api/chat", async (req, res) => {
    try {
      const { history = [], userMessage, imageBase64, imageMimeType, promptOptions } = req.body;
      if (!userMessage || typeof userMessage !== "string") {
        return res.status(400).json({ error: "userMessage is required." });
      }
      const result = await generateChatTurn({
        history,
        userMessage,
        imageBase64,
        imageMimeType,
        promptOptions: promptOptions as SystemPromptOptions,
      });
      res.json(result);
    } catch (err) {
      const e = formatGeminiError(err);
      res.status(e.status).json({ error: e.message });
    }
  });

  // Continue Chat After Tool Results
  app.post("/api/chat/tool-result", async (req, res) => {
    try {
      const { contents, promptOptions } = req.body;
      if (!Array.isArray(contents)) {
        return res.status(400).json({ error: "contents array is required." });
      }
      const result = await continueChatAfterTools({
        contents,
        promptOptions: promptOptions as SystemPromptOptions,
      });
      res.json(result);
    } catch (err) {
      const e = formatGeminiError(err);
      res.status(e.status).json({ error: e.message });
    }
  });

  // Live Screen or Camera Frame Analysis
  app.post("/api/vision/analyze", async (req, res) => {
    try {
      const { imageBase64, mimeType = "image/jpeg", question, source = "screen", promptOptions } =
        req.body;
      if (!imageBase64) {
        return res.status(400).json({ error: "imageBase64 is required." });
      }
      const result = await analyzeVisionFrame({
        imageBase64,
        mimeType,
        question: question || "Describe what you see and highlight any notable details or text.",
        source,
        promptOptions: promptOptions as SystemPromptOptions,
      });
      res.json(result);
    } catch (err) {
      const e = formatGeminiError(err);
      res.status(e.status).json({ error: e.message });
    }
  });

  // Live Product Price Intelligence
  app.post("/api/price-intelligence", async (req, res) => {
    try {
      const { query, currency = "INR" } = req.body;
      if (!query || typeof query !== "string") {
        return res.status(400).json({ error: "query is required." });
      }
      const result = await fetchProductPriceIntelligence({ query, currency });
      res.json(result);
    } catch (err) {
      const e = formatGeminiError(err);
      res.status(e.status).json({ error: e.message });
    }
  });

  // Web Search Grounding
  app.post("/api/web-search", async (req, res) => {
    try {
      const { query } = req.body;
      if (!query || typeof query !== "string") {
        return res.status(400).json({ error: "query is required." });
      }
      const result = await fetchWebSearch(query);
      res.json(result);
    } catch (err) {
      const e = formatGeminiError(err);
      res.status(e.status).json({ error: e.message });
    }
  });

  // Reverse Geocode + Google Maps Grounding
  app.post("/api/location/insights", async (req, res) => {
    try {
      const { latitude, longitude, query } = req.body;
      if (typeof latitude !== "number" || typeof longitude !== "number") {
        return res.status(400).json({ error: "Numeric latitude and longitude are required." });
      }
      const result = await fetchLocationInsights({ latitude, longitude, query });
      res.json(result);
    } catch (err) {
      const e = formatGeminiError(err);
      res.status(e.status).json({ error: e.message });
    }
  });

  // Natural Female TTS Synthesis
  app.post("/api/tts", async (req, res) => {
    try {
      const { text, voiceName = "Kore", style } = req.body;
      if (!text || typeof text !== "string") {
        return res.status(400).json({ error: "text is required." });
      }
      const result = await synthesizeSpeech({ text, voiceName, style });
      res.json(result);
    } catch (err) {
      const e = formatGeminiError(err);
      res.status(e.status).json({ error: e.message });
    }
  });

  // Companion Source Code Bundle (Windows Python Agent + Android Kotlin/Compose Project + Electron Wrapper)
  app.get("/api/companions/bundle", (_req, res) => {
    const windowsFiles = collectFilesRecursive(path.join(__dirname, "windows-companion"));
    const androidFiles = collectFilesRecursive(path.join(__dirname, "android-app"));
    const electronFiles = collectFilesRecursive(path.join(__dirname, "electron-app"));
    res.json({ windowsFiles, androidFiles, electronFiles });
  });

  // Authoritative Dual-Display Sync State (Dashboard <-> Floating Window)
  let sharedDisplayState = {
    liveConnected: false,
    orbState: "idle",
    isMuted: false,
    pcConnected: false,
    mode: "friendly",
    use12HourClock: true,
    lastTranscript: "",
    activeHostId: "",
    updatedAt: new Date().toISOString(),
  };

  app.get("/api/sync/state", (_req, res) => {
    res.json(sharedDisplayState);
  });

  const server = http.createServer(app);

  // Real-time Gemini Live WebSocket Bridge (/ws/live) & Dual-Display Sync (/ws/sync)
  const wss = new WebSocketServer({ noServer: true });
  const syncWss = new WebSocketServer({ noServer: true });

  syncWss.on("connection", (ws: WebSocket) => {
    ws.send(JSON.stringify({ type: "sync:init", state: sharedDisplayState }));

    ws.on("message", (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === "sync:update" && msg.patch && typeof msg.patch === "object") {
          sharedDisplayState = {
            ...sharedDisplayState,
            ...msg.patch,
            updatedAt: new Date().toISOString(),
          };
          const payload = JSON.stringify({
            type: "sync:state",
            state: sharedDisplayState,
            senderId: msg.senderId || "",
          });
          syncWss.clients.forEach((client) => {
            if (client.readyState === client.OPEN) {
              client.send(payload);
            }
          });
        } else if (msg.type === "sync:command" && typeof msg.command === "string") {
          const payload = JSON.stringify({
            type: "sync:command",
            command: msg.command,
            payload: msg.payload || {},
            senderId: msg.senderId || "",
          });
          syncWss.clients.forEach((client) => {
            if (client !== ws && client.readyState === client.OPEN) {
              client.send(payload);
            }
          });
        }
      } catch {
        // ignore malformed sync frames
      }
    });
  });

  server.on("upgrade", (req, socket, head) => {
    try {
      const reqUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
      if (reqUrl.pathname === "/ws/live") {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit("connection", ws, req);
        });
      } else if (reqUrl.pathname === "/ws/sync") {
        syncWss.handleUpgrade(req, socket, head, (ws) => {
          syncWss.emit("connection", ws, req);
        });
      } else {
        socket.destroy();
      }
    } catch {
      socket.destroy();
    }
  });

  wss.on("connection", (clientWs: WebSocket) => {
    let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let isClosing = false;

    const safeSend = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const closeSession = () => {
      isClosing = true;
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // ignore close errors
        }
        liveSession = null;
      }
    };

    clientWs.on("message", async (raw) => {
      try {
        const msg = JSON.parse(raw.toString());

        if (msg.type === "start") {
          if (!process.env.GEMINI_API_KEY) {
            safeSend({
              type: "error",
              message:
                "GEMINI_API_KEY is not configured. Open Settings > Secrets to attach your key.",
            });
            return;
          }

          if (liveSession) {
            try {
              liveSession.close();
            } catch {
              // ignore
            }
            liveSession = null;
          }

          const promptOptions: SystemPromptOptions = msg.promptOptions || {
            mode: "friendly",
            language: "auto",
            pcConnected: false,
            pcControlEnabled: false,
            memoryNotes: [],
          };
          const voiceName: string = msg.voiceName || "Kore";

          liveSession = await liveAi.live.connect({
            model: "gemini-4-live",
            config: {
              responseModalities: [Modality.AUDIO],
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
              tools: [{ functionDeclarations: AAIYRA_FUNCTION_DECLARATIONS }],
              systemInstruction: buildAaiyraSystemInstruction(promptOptions),
            },
            callbacks: {
              onopen: () => {
                safeSend({ type: "ready" });
              },
              onmessage: async (message: LiveServerMessage) => {
                const content = message.serverContent;

                if (content?.inputTranscription?.text) {
                  safeSend({
                    type: "input_transcript",
                    text: content.inputTranscription.text,
                  });
                }

                if (content?.outputTranscription?.text) {
                  safeSend({
                    type: "output_transcript",
                    text: content.outputTranscription.text,
                  });
                }

                for (const part of content?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    safeSend({
                      type: "audio",
                      data: part.inlineData.data,
                    });
                  }
                }

                if (content?.interrupted) {
                  safeSend({ type: "interrupted" });
                }

                if (content?.turnComplete) {
                  safeSend({ type: "turn_complete" });
                }

                // Handle Function Calling inside Live API
                const calls = message.toolCall?.functionCalls ?? [];
                if (calls.length > 0) {
                  const clientBoundCalls: typeof calls = [];

                  for (const call of calls) {
                    const name = call.name || "";
                    const args = (call.args || {}) as Record<string, any>;

                    // Execute server-grounded tools directly on the server
                    if (name === "search_product_price") {
                      safeSend({
                        type: "tool_activity",
                        name,
                        status: "running",
                        detail: `Checking live INR pricing for ${args.product_query || "product"}`,
                      });
                      try {
                        const priceResult = await fetchProductPriceIntelligence({
                          query: String(args.product_query || ""),
                          currency: String(args.currency || "INR"),
                        });
                        safeSend({
                          type: "tool_card",
                          cardType: "price",
                          payload: priceResult,
                        });
                        liveSession?.sendToolResponse({
                          functionResponses: [
                            {
                              id: call.id,
                              name,
                              response: { result: priceResult },
                            },
                          ],
                        });
                      } catch (err) {
                        liveSession?.sendToolResponse({
                          functionResponses: [
                            {
                              id: call.id,
                              name,
                              response: {
                                error: err instanceof Error ? err.message : "Price lookup failed",
                              },
                            },
                          ],
                        });
                      }
                    } else if (name === "compare_products") {
                      const products = Array.isArray(args.products) ? args.products : [];
                      safeSend({
                        type: "tool_activity",
                        name,
                        status: "running",
                        detail: `Comparing ${products.join(" vs ")}`,
                      });
                      try {
                        const compareResult = await fetchProductPriceIntelligence({
                          query: `Compare ${products.join(" vs ")} specifications and prices in India`,
                          currency: "INR",
                        });
                        safeSend({
                          type: "tool_card",
                          cardType: "price",
                          payload: compareResult,
                        });
                        liveSession?.sendToolResponse({
                          functionResponses: [
                            {
                              id: call.id,
                              name,
                              response: { result: compareResult },
                            },
                          ],
                        });
                      } catch (err) {
                        liveSession?.sendToolResponse({
                          functionResponses: [
                            {
                              id: call.id,
                              name,
                              response: {
                                error: err instanceof Error ? err.message : "Comparison failed",
                              },
                            },
                          ],
                        });
                      }
                    } else if (name === "search_web") {
                      safeSend({
                        type: "tool_activity",
                        name,
                        status: "running",
                        detail: `Searching web for ${args.query || ""}`,
                      });
                      try {
                        const searchResult = await fetchWebSearch(String(args.query || ""));
                        safeSend({
                          type: "tool_card",
                          cardType: "web",
                          payload: searchResult,
                        });
                        liveSession?.sendToolResponse({
                          functionResponses: [
                            {
                              id: call.id,
                              name,
                              response: { result: searchResult },
                            },
                          ],
                        });
                      } catch (err) {
                        liveSession?.sendToolResponse({
                          functionResponses: [
                            {
                              id: call.id,
                              name,
                              response: {
                                error: err instanceof Error ? err.message : "Web search failed",
                              },
                            },
                          ],
                        });
                      }
                    } else {
                      clientBoundCalls.push(call);
                    }
                  }

                  if (clientBoundCalls.length > 0) {
                    safeSend({
                      type: "tool_call",
                      calls: clientBoundCalls.map((c) => ({
                        id: c.id,
                        name: c.name,
                        args: c.args || {},
                      })),
                    });
                  }
                }
              },
              onerror: (err: any) => {
                safeSend({
                  type: "error",
                  message: err?.message || "Gemini Live stream encountered an error.",
                });
              },
              onclose: () => {
                if (!isClosing) {
                  safeSend({ type: "closed" });
                }
              },
            },
          });
          return;
        }

        if (!liveSession) return;

        if (msg.type === "audio" && typeof msg.data === "string") {
          liveSession.sendRealtimeInput({
            audio: { data: msg.data, mimeType: "audio/pcm;rate=16000" },
          });
        } else if (msg.type === "video" && typeof msg.data === "string") {
          liveSession.sendRealtimeInput({
            video: { data: msg.data, mimeType: "image/jpeg" },
          });
        } else if (msg.type === "text" && typeof msg.text === "string") {
          liveSession.sendRealtimeInput({
            text: msg.text,
          });
        } else if (msg.type === "context_update" && msg.promptOptions) {
          liveSession.sendContextUpdate({
            systemInstruction: buildAaiyraSystemInstruction(msg.promptOptions),
          });
        } else if (msg.type === "tool_response" && Array.isArray(msg.responses)) {
          liveSession.sendToolResponse({
            functionResponses: msg.responses,
          });
        } else if (msg.type === "stop") {
          closeSession();
        }
      } catch (err) {
        const formatted = formatGeminiError(err);
        safeSend({ type: "error", message: formatted.message });
      }
    });

    clientWs.on("close", () => {
      closeSession();
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Aaiyra AI Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
