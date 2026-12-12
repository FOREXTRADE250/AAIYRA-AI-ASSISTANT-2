import React, { useEffect, useState } from "react";
import { Clock } from "lucide-react";

interface LiveClockProps {
  use12Hour: boolean;
  onToggleFormat?: () => void;
  variant?: "dashboard" | "floating";
}

export const LiveClock: React.FC<LiveClockProps> = ({
  use12Hour,
  onToggleFormat,
  variant = "dashboard",
}) => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const hoursRaw = now.getHours();
  const minutes = String(now.getMinutes()).padStart(2, "0");
  const seconds = String(now.getSeconds()).padStart(2, "0");
  const ampm = hoursRaw >= 12 ? "PM" : "AM";
  const hours12 = String(hoursRaw % 12 || 12).padStart(2, "0");
  const hours24 = String(hoursRaw).padStart(2, "0");

  const timeString = `${use12Hour ? hours12 : hours24}:${minutes}:${seconds}`;
  const dayString = now.toLocaleDateString([], { weekday: "long" });
  const dateString = now.toLocaleDateString([], {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  if (variant === "floating") {
    return (
      <div className="flex flex-col items-center text-center select-none">
        <div className="flex items-baseline gap-1.5">
          <span className="font-mono text-2xl font-semibold tracking-tight text-white tabular-nums">
            {timeString}
          </span>
          {use12Hour && (
            <span className="font-mono text-xs font-medium text-sky-400">{ampm}</span>
          )}
        </div>
        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-400">
          <span>{dayString}</span>
          <span aria-hidden="true">·</span>
          <span>{dateString}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-slate-500 truncate max-w-[110px]">{timezone}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#06080E] px-4 py-3">
      <div className="flex items-center gap-3">
        <Clock className="h-4 w-4 text-sky-400 shrink-0" />
        <div>
          <div className="flex items-baseline gap-1.5">
            <span className="font-mono text-xl font-semibold tracking-tight text-white tabular-nums">
              {timeString}
            </span>
            {use12Hour && (
              <span className="font-mono text-xs font-semibold text-sky-400">{ampm}</span>
            )}
          </div>
          <p className="text-xs text-slate-400">
            {dayString} · {dateString} · <span className="font-mono text-slate-300">{timezone}</span>
          </p>
        </div>
      </div>

      {onToggleFormat && (
        <button
          type="button"
          onClick={onToggleFormat}
          className="rounded-lg border border-white/10 bg-[#0C101B] px-2.5 py-1 text-[11px] font-mono font-medium text-slate-300 hover:text-white hover:border-violet-500/40 transition-colors whitespace-nowrap shrink-0"
        >
          {use12Hour ? "12H AM/PM" : "24H"}
        </button>
      )}
    </div>
  );
};
