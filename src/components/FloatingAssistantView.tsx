import React from "react";
import {
  ExternalLink,
  Mic,
  MicOff,
  Minus,
  Monitor,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { AssistantMode, OrbState } from "../types/aaiyra";
import { AaiyraOrb } from "./AaiyraOrb";
import { LiveClock } from "./LiveClock";

interface FloatingAssistantViewProps {
  orbState: OrbState;
  liveConnected: boolean;
  isMuted: boolean;
  pcConnected: boolean;
  mode: AssistantMode;
  use12HourClock: boolean;
  lastTranscript: string;
  syncConnected: boolean;
  minimized: boolean;
  getInputLevel: () => number;
  getOutputLevel: () => number;
  onToggleLiveOrMic: () => void;
  onToggleMute: () => void;
  onInterrupt: () => void;
  onToggleClockFormat: () => void;
  onChangeMode: (mode: AssistantMode) => void;
  onOpenDashboard: () => void;
  onMinimize: () => void;
  onRestore: () => void;
}

export const FloatingAssistantView: React.FC<FloatingAssistantViewProps> = ({
  orbState,
  liveConnected,
  isMuted,
  pcConnected,
  mode,
  use12HourClock,
  lastTranscript,
  syncConnected,
  minimized,
  getInputLevel,
  getOutputLevel,
  onToggleLiveOrMic,
  onToggleMute,
  onInterrupt,
  onToggleClockFormat,
  onChangeMode,
  onOpenDashboard,
  onMinimize,
  onRestore,
}) => {
  const isListening = orbState === "listening";
  const isSpeaking = orbState === "speaking";

  if (minimized) {
    return (
      <div className="min-h-screen flex items-end justify-end p-4 bg-transparent">
        <button
          type="button"
          onClick={onRestore}
          className="electron-no-drag flex items-center gap-3 rounded-2xl border border-violet-500/40 bg-[#0A0D18]/95 px-4 py-2.5 text-sm font-medium text-white shadow-2xl hover:border-sky-400/60 transition-colors"
        >
          <span className="font-display font-semibold tracking-tight">Aaiyra</span>
          <span className="text-xs text-sky-400">
            {isListening ? "Listening" : isSpeaking ? "Speaking" : liveConnected ? "Live" : "Idle"}
          </span>
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-2 bg-transparent">
      <div className="w-full max-w-[356px] rounded-2xl border border-violet-500/30 bg-[#0B0F1C]/95 shadow-2xl overflow-hidden flex flex-col">
        {/* Draggable Window Titlebar */}
        <div className="electron-drag flex items-center justify-between gap-3 border-b border-white/10 px-4 py-2.5 bg-[#080B14]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-display text-sm font-bold tracking-tight text-white">
              Aaiyra
            </span>
            <span className="text-[11px] text-slate-400 truncate">
              · {mode.charAt(0).toUpperCase() + mode.slice(1)}
            </span>
          </div>

          <div className="electron-no-drag flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenDashboard}
              title="Open Full Dashboard"
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-violet-600/30 hover:border-violet-400/50 transition-colors whitespace-nowrap shrink-0"
            >
              <ExternalLink className="h-3 w-3" />
              Dashboard
            </button>
            <button
              type="button"
              onClick={onMinimize}
              title="Minimize Floating Assistant"
              aria-label="Minimize Floating Assistant"
              className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Live Clock */}
        <div className="px-4 pt-3 pb-1 flex items-center justify-between gap-2">
          <div className="flex-1">
            <LiveClock use12Hour={use12HourClock} variant="floating" />
          </div>
          <button
            type="button"
            onClick={onToggleClockFormat}
            className="rounded-md border border-white/10 bg-[#06080E] px-2 py-1 text-[10px] font-mono text-slate-400 hover:text-white shrink-0"
          >
            {use12HourClock ? "12H" : "24H"}
          </button>
        </div>

        {/* Central Animated Orb */}
        <div className="flex flex-col items-center justify-center py-2 px-4">
          <AaiyraOrb
            state={orbState}
            size="compact"
            getInputLevel={getInputLevel}
            getOutputLevel={getOutputLevel}
            onClick={onToggleLiveOrMic}
          />
        </div>

        {/* Live Status Indicators (Listening, Speaking, PC Connection) */}
        <div className="mx-4 rounded-xl border border-white/10 bg-[#06080E] px-3.5 py-2.5 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {isListening && (
                <span className="h-2 w-2 rounded-full bg-sky-400" aria-hidden="true" />
              )}
              <span className={isListening ? "text-sky-300 font-medium" : "text-slate-500"}>
                {isListening ? "Listening" : "Mic Standby"}
              </span>
            </div>

            <span className="text-slate-700" aria-hidden="true">|</span>

            <div className="flex items-center gap-1.5">
              {isSpeaking && (
                <span className="h-2 w-2 rounded-full bg-violet-400" aria-hidden="true" />
              )}
              <span className={isSpeaking ? "text-violet-300 font-medium" : "text-slate-500"}>
                {isSpeaking ? "Speaking" : "Voice Idle"}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-white/5 pt-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5">
              <Monitor className="h-3 w-3 text-slate-400" />
              <span className={pcConnected ? "text-emerald-400 font-medium" : "text-slate-400"}>
                {pcConnected ? "PC Connected" : "PC Disconnected"}
              </span>
            </span>
            <span className="text-slate-500">
              {syncConnected ? "Synced" : "Local"}
            </span>
          </div>
        </div>

        {/* Latest Transcript Snippet */}
        {lastTranscript && (
          <div className="mx-4 mt-2.5 rounded-lg border border-white/5 bg-[#06080E]/80 px-3 py-2 text-xs text-slate-300 line-clamp-2">
            {lastTranscript}
          </div>
        )}

        {/* Controls Footer */}
        <div className="p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleLiveOrMic}
              className={`flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                liveConnected
                  ? "bg-rose-600 text-white hover:bg-rose-500"
                  : "bg-violet-600 text-white hover:bg-violet-500"
              }`}
            >
              <Mic className="h-4 w-4" />
              {liveConnected ? "Stop Mic" : "Start Mic"}
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              disabled={!liveConnected}
              title={isMuted ? "Unmute" : "Mute"}
              className="rounded-xl border border-white/15 bg-[#06080E] p-2.5 text-slate-200 hover:bg-white/10 disabled:opacity-40"
            >
              {isMuted ? (
                <MicOff className="h-4 w-4 text-rose-400" />
              ) : (
                <Volume2 className="h-4 w-4 text-sky-400" />
              )}
            </button>

            <button
              type="button"
              onClick={onInterrupt}
              disabled={!liveConnected}
              title="Interrupt Speech"
              className="rounded-xl border border-white/15 bg-[#06080E] p-2.5 text-slate-200 hover:bg-white/10 disabled:opacity-40"
            >
              <VolumeX className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
            <select
              value={mode}
              onChange={(e) => onChangeMode(e.target.value as AssistantMode)}
              aria-label="Assistant mode"
              className="rounded-lg border border-white/10 bg-[#06080E] px-2.5 py-1 text-[11px] text-slate-200 focus:border-violet-500 focus:outline-none"
            >
              <option value="friendly">Friendly Mode</option>
              <option value="professional">Professional Mode</option>
              <option value="funny">Funny Mode</option>
              <option value="focus">Focus Mode</option>
              <option value="support">Support Mode</option>
              <option value="smart">Smart Mode</option>
            </select>
            <span className="text-slate-500">Made by Sudhanshu</span>
          </div>
        </div>
      </div>
    </div>
  );
};
