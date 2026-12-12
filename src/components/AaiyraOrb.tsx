import React, { useEffect, useRef } from "react";
import type { OrbState } from "../types/aaiyra";

interface AaiyraOrbProps {
  state: OrbState;
  getInputLevel: () => number;
  getOutputLevel: () => number;
  onClick?: () => void;
  size?: "default" | "compact";
}

const STATE_META: Record<
  OrbState,
  { label: string; primary: string; secondary: string; glow: string }
> = {
  idle: {
    label: "Idle · Ready for Prince",
    primary: "#7C3AED",
    secondary: "#38BDF8",
    glow: "rgba(124, 58, 237, 0.28)",
  },
  connected: {
    label: "Connected · Standing By",
    primary: "#6366F1",
    secondary: "#38BDF8",
    glow: "rgba(56, 189, 248, 0.34)",
  },
  listening: {
    label: "Listening · Live Mic",
    primary: "#38BDF8",
    secondary: "#818CF8",
    glow: "rgba(56, 189, 248, 0.42)",
  },
  thinking: {
    label: "Thinking · Processing",
    primary: "#A855F7",
    secondary: "#6366F1",
    glow: "rgba(168, 85, 247, 0.4)",
  },
  speaking: {
    label: "Speaking · Aaiyra Live",
    primary: "#8B5CF6",
    secondary: "#38BDF8",
    glow: "rgba(139, 92, 246, 0.48)",
  },
  executing: {
    label: "Executing · Running Tool",
    primary: "#22D3EE",
    secondary: "#8B5CF6",
    glow: "rgba(34, 211, 238, 0.45)",
  },
  error: {
    label: "Attention · Action Needed",
    primary: "#F43F5E",
    secondary: "#FB923C",
    glow: "rgba(244, 63, 94, 0.36)",
  },
};

export const AaiyraOrb: React.FC<AaiyraOrbProps> = ({
  state,
  getInputLevel,
  getOutputLevel,
  onClick,
  size = "default",
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<OrbState>(state);
  const smoothedAmpRef = useRef(0);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let rafId = 0;
    let phase = 0;

    const render = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const size = 320;
      if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
        canvas.width = size * dpr;
        canvas.height = size * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      const currentState = stateRef.current;
      const palette = STATE_META[currentState];
      const cx = size / 2;
      const cy = size / 2;

      const rawAmp =
        currentState === "listening"
          ? getInputLevel()
          : currentState === "speaking"
            ? getOutputLevel()
            : currentState === "thinking" || currentState === "executing"
              ? 0.35
              : currentState === "connected"
                ? 0.16
                : 0.06;

      smoothedAmpRef.current += (rawAmp - smoothedAmpRef.current) * 0.22;
      const amp = smoothedAmpRef.current;

      if (!prefersReducedMotion) {
        phase +=
          currentState === "thinking" || currentState === "executing"
            ? 0.045
            : currentState === "speaking" || currentState === "listening"
              ? 0.035
              : 0.015;
      }

      const breathe = prefersReducedMotion ? 0 : Math.sin(phase) * 3.5;
      const baseRadius = 74 + breathe + amp * 16;

      // Ambient outer radial field
      const haloGrad = ctx.createRadialGradient(
        cx,
        cy,
        baseRadius * 0.4,
        cx,
        cy,
        baseRadius * 2.05
      );
      haloGrad.addColorStop(0, palette.glow);
      haloGrad.addColorStop(0.55, "rgba(17, 24, 39, 0.14)");
      haloGrad.addColorStop(1, "rgba(6, 8, 14, 0)");
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius * 2.05, 0, Math.PI * 2);
      ctx.fill();

      // Orbital ring for THINKING / EXECUTING / CONNECTED
      if (
        currentState === "thinking" ||
        currentState === "executing" ||
        currentState === "connected"
      ) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(phase * 1.4);
        ctx.strokeStyle = palette.secondary;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.arc(0, 0, baseRadius + 24, 0, Math.PI * 1.35);
        ctx.stroke();

        ctx.rotate(-phase * 2.6);
        ctx.strokeStyle = palette.primary;
        ctx.lineWidth = 1.5;
        ctx.globalAlpha = 0.52;
        ctx.beginPath();
        ctx.arc(0, 0, baseRadius + 34, Math.PI * 0.2, Math.PI * 1.15);
        ctx.stroke();
        ctx.restore();
      }

      // Audio-reactive waveform ring for LISTENING & SPEAKING
      if (currentState === "listening" || currentState === "speaking") {
        const bars = 48;
        ctx.save();
        for (let i = 0; i < bars; i++) {
          const angle = (i / bars) * Math.PI * 2 + phase * 0.5;
          const harmonic =
            0.45 +
            0.35 * Math.sin(angle * 4 + phase * 3) +
            0.2 * Math.cos(angle * 7 - phase * 2);
          const barHeight = 6 + amp * 36 * harmonic;
          const rStart = baseRadius + 10;
          const rEnd = rStart + barHeight;

          const x1 = cx + Math.cos(angle) * rStart;
          const y1 = cy + Math.sin(angle) * rStart;
          const x2 = cx + Math.cos(angle) * rEnd;
          const y2 = cy + Math.sin(angle) * rEnd;

          ctx.strokeStyle = i % 2 === 0 ? palette.secondary : palette.primary;
          ctx.globalAlpha = 0.45 + amp * 0.5;
          ctx.lineWidth = 2.2;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Core orb body with organic membrane wave
      ctx.save();
      ctx.beginPath();
      const steps = 64;
      for (let i = 0; i <= steps; i++) {
        const theta = (i / steps) * Math.PI * 2;
        const ripple =
          prefersReducedMotion
            ? 0
            : Math.sin(theta * 3 + phase * 2) * (1.6 + amp * 5.5) +
              Math.cos(theta * 5 - phase * 1.5) * (0.8 + amp * 2.8);
        const r = baseRadius + ripple;
        const x = cx + Math.cos(theta) * r;
        const y = cy + Math.sin(theta) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();

      const sphereGrad = ctx.createRadialGradient(
        cx - baseRadius * 0.32,
        cy - baseRadius * 0.32,
        baseRadius * 0.08,
        cx,
        cy,
        baseRadius * 1.15
      );
      sphereGrad.addColorStop(0, "#E0E7FF");
      sphereGrad.addColorStop(0.28, palette.secondary);
      sphereGrad.addColorStop(0.72, palette.primary);
      sphereGrad.addColorStop(1, "#0B1020");

      ctx.fillStyle = sphereGrad;
      ctx.fill();

      ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.restore();

      // Inner crisp core highlight
      ctx.save();
      ctx.globalAlpha = 0.38 + amp * 0.35;
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(cx - baseRadius * 0.24, cy - baseRadius * 0.24, baseRadius * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [getInputLevel, getOutputLevel]);

  const meta = STATE_META[state];

  return (
    <div className="flex flex-col items-center gap-3 select-none">
      <button
        type="button"
        onClick={onClick}
        aria-label={`Aaiyra Orb: ${meta.label}`}
        className="group relative flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 transition-transform duration-200 active:scale-[0.98]"
      >
        <canvas
          ref={canvasRef}
          className={
            size === "compact"
              ? "h-[168px] w-[168px]"
              : "h-[260px] w-[260px] sm:h-[300px] sm:w-[300px]"
          }
        />
      </button>
      <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
        {(state === "listening" || state === "speaking" || state === "executing") && (
          <span
            className="inline-block h-2 w-2 rounded-full bg-sky-400"
            aria-hidden="true"
          />
        )}
        <span>{meta.label}</span>
      </div>
    </div>
  );
};
