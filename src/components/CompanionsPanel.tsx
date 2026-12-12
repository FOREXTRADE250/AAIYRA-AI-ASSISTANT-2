import React, { useEffect, useState } from "react";
import { AppWindow, Check, Copy, Download, Laptop, Smartphone } from "lucide-react";

interface CompanionFile {
  path: string;
  content: string;
}

export const CompanionsPanel: React.FC = () => {
  const [platformTab, setPlatformTab] = useState<"windows" | "electron" | "android">("windows");
  const [windowsFiles, setWindowsFiles] = useState<CompanionFile[]>([]);
  const [electronFiles, setElectronFiles] = useState<CompanionFile[]>([]);
  const [androidFiles, setAndroidFiles] = useState<CompanionFile[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/companions/bundle")
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        const w = Array.isArray(data.windowsFiles) ? data.windowsFiles : [];
        const e = Array.isArray(data.electronFiles) ? data.electronFiles : [];
        const a = Array.isArray(data.androidFiles) ? data.androidFiles : [];
        setWindowsFiles(w);
        setElectronFiles(e);
        setAndroidFiles(a);
        if (w.length > 0) setSelectedPath(w[0].path);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const currentList =
    platformTab === "windows"
      ? windowsFiles
      : platformTab === "electron"
        ? electronFiles
        : androidFiles;
  const activeFile = currentList.find((f) => f.path === selectedPath) || currentList[0];

  const handleSwitchPlatform = (next: "windows" | "electron" | "android") => {
    setPlatformTab(next);
    const list =
      next === "windows" ? windowsFiles : next === "electron" ? electronFiles : androidFiles;
    setSelectedPath(list[0]?.path || "");
  };

  const handleCopy = async () => {
    if (!activeFile) return;
    await navigator.clipboard.writeText(activeFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadFile = () => {
    if (!activeFile) return;
    const blob = new Blob([activeFile.content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = activeFile.path.split("/").pop() || "file.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-white/10 bg-[#0C101B] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-white">
              Windows, Electron Desktop &amp; Android Companion Packages
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Run the local Windows agent at{" "}
              <span className="font-mono text-slate-200">http://127.0.0.1:8765</span> for live PC
              control, launch the Electron Dual-Display wrapper for Windows 11 floating mode, or build the Android APK.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#06080E] p-1 border border-white/10">
            <button
              type="button"
              onClick={() => handleSwitchPlatform("windows")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                platformTab === "windows"
                  ? "bg-violet-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Laptop className="h-3.5 w-3.5" /> Windows Agent ({windowsFiles.length})
            </button>
            <button
              type="button"
              onClick={() => handleSwitchPlatform("electron")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                platformTab === "electron"
                  ? "bg-violet-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <AppWindow className="h-3.5 w-3.5" /> Electron Desktop ({electronFiles.length})
            </button>
            <button
              type="button"
              onClick={() => handleSwitchPlatform("android")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                platformTab === "android"
                  ? "bg-violet-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" /> Android APK ({androidFiles.length})
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-white/10 bg-[#0C101B] p-8 text-center text-sm text-slate-400">
          Loading companion source files...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-white/10 bg-[#0C101B] p-4 lg:col-span-4">
            <p className="text-xs font-medium text-slate-400 mb-3 px-2">
              {platformTab === "windows"
                ? "windows-companion/"
                : platformTab === "electron"
                  ? "electron-app/"
                  : "android-app/"}
            </p>
            <div className="max-h-[520px] overflow-y-auto space-y-1">
              {currentList.map((file) => (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`w-full text-left rounded-lg px-3 py-2 text-xs font-mono transition-colors truncate ${
                    activeFile?.path === file.path
                      ? "bg-violet-600/20 text-violet-200 border border-violet-500/40"
                      : "text-slate-400 hover:bg-white/5 hover:text-slate-200"
                  }`}
                >
                  {file.path}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#0C101B] p-5 lg:col-span-8 flex flex-col">
            {activeFile ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-3 border-b border-white/10">
                  <span className="text-xs font-mono text-sky-400 truncate">
                    {activeFile.path}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/5 whitespace-nowrap shrink-0"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? "Copied" : "Copy"}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadFile}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-500 whitespace-nowrap shrink-0"
                    >
                      <Download className="h-3.5 w-3.5" /> Download File
                    </button>
                  </div>
                </div>
                <pre className="max-h-[480px] overflow-auto rounded-lg bg-[#06080E] p-4 text-xs leading-relaxed text-slate-300">
                  <code>{activeFile.content}</code>
                </pre>
              </>
            ) : (
              <p className="text-xs text-slate-500">Select a file to inspect.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
