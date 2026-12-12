import React, { useEffect, useState } from "react";
import {
  Camera,
  CameraOff,
  Clock,
  ExternalLink,
  IndianRupee,
  MapPin,
  Monitor,
  MonitorOff,
  ScanEye,
  Search,
  Sparkles,
} from "lucide-react";
import type { LocationSnapshot, PriceIntelligenceData } from "../types/aaiyra";

interface VisionSensorsPanelProps {
  screenActive: boolean;
  cameraActive: boolean;
  cameraDevices: MediaDeviceInfo[];
  selectedCameraId: string;
  screenVideoRef: React.RefObject<HTMLVideoElement | null>;
  cameraVideoRef: React.RefObject<HTMLVideoElement | null>;
  pcConnected: boolean;
  location: LocationSnapshot | null;
  locationLoading: boolean;
  locationError: string | null;
  onStartScreenShare: () => Promise<void>;
  onStopScreenShare: () => void;
  onAnalyzeScreen: (question: string) => Promise<string>;
  onCapturePcScreen: (question: string) => Promise<string>;
  onStartCamera: (deviceId?: string) => Promise<void>;
  onStopCamera: () => void;
  onSelectCamera: (deviceId: string) => void;
  onAnalyzeCamera: (question: string) => Promise<string>;
  onRefreshLocation: (nearbyQuery?: string) => Promise<LocationSnapshot | null>;
  onSearchPrice: (query: string) => Promise<PriceIntelligenceData>;
}

export const VisionSensorsPanel: React.FC<VisionSensorsPanelProps> = ({
  screenActive,
  cameraActive,
  cameraDevices,
  selectedCameraId,
  screenVideoRef,
  cameraVideoRef,
  pcConnected,
  location,
  locationLoading,
  locationError,
  onStartScreenShare,
  onStopScreenShare,
  onAnalyzeScreen,
  onCapturePcScreen,
  onStartCamera,
  onStopCamera,
  onSelectCamera,
  onAnalyzeCamera,
  onRefreshLocation,
  onSearchPrice,
}) => {
  const [now, setNow] = useState(() => new Date());
  const [screenQuestion, setScreenQuestion] = useState("What is on my screen right now?");
  const [screenAnalysis, setScreenAnalysis] = useState("");
  const [screenBusy, setScreenBusy] = useState(false);

  const [cameraQuestion, setCameraQuestion] = useState(
    "Identify what is in front of the camera and read any visible text."
  );
  const [cameraAnalysis, setCameraAnalysis] = useState("");
  const [cameraBusy, setCameraBusy] = useState(false);

  const [nearbyQuery, setNearbyQuery] = useState("");
  const [priceQuery, setPriceQuery] = useState("");
  const [priceBusy, setPriceBusy] = useState(false);
  const [priceResult, setPriceResult] = useState<PriceIntelligenceData | null>(null);
  const [priceError, setPriceError] = useState<string | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const formattedTime = now.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const formattedDate = now.toLocaleDateString([], {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const handleRunScreenAnalysis = async (usePcAgent: boolean) => {
    setScreenBusy(true);
    try {
      const text = usePcAgent
        ? await onCapturePcScreen(screenQuestion)
        : await onAnalyzeScreen(screenQuestion);
      setScreenAnalysis(text);
    } catch (err) {
      setScreenAnalysis(err instanceof Error ? err.message : "Screen analysis failed");
    } finally {
      setScreenBusy(false);
    }
  };

  const handleRunCameraAnalysis = async () => {
    setCameraBusy(true);
    try {
      const text = await onAnalyzeCamera(cameraQuestion);
      setCameraAnalysis(text);
    } catch (err) {
      setCameraAnalysis(err instanceof Error ? err.message : "Camera analysis failed");
    } finally {
      setCameraBusy(false);
    }
  };

  const handlePriceSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!priceQuery.trim()) return;
    setPriceBusy(true);
    setPriceError(null);
    try {
      const data = await onSearchPrice(priceQuery.trim());
      setPriceResult(data);
    } catch (err) {
      setPriceError(err instanceof Error ? err.message : "Price search failed");
    } finally {
      setPriceBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Screen & Camera Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Live Screen Share */}
        <div className="rounded-xl border border-white/10 bg-[#0C101B] p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-white">Live Screen Understanding</h2>
              <p className="text-xs text-slate-400">
                Explicitly authorized screen capture for UI navigation, OCR, and error diagnosis.
              </p>
            </div>
            {screenActive ? (
              <button
                type="button"
                onClick={onStopScreenShare}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 whitespace-nowrap shrink-0"
              >
                <MonitorOff className="h-3.5 w-3.5" /> Stop Screen Share
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartScreenShare}
                className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 whitespace-nowrap shrink-0"
              >
                <Monitor className="h-3.5 w-3.5" /> Share Screen
              </button>
            )}
          </div>

          {screenActive && (
            <div className="flex items-center gap-2 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-300">
              <span className="h-2 w-2 rounded-full bg-sky-400" aria-hidden="true" />
              <span>Screen Sharing Active — Frames stream only while enabled</span>
            </div>
          )}

          <div className="relative aspect-video overflow-hidden rounded-lg border border-white/10 bg-[#06080E] flex items-center justify-center">
            <video
              ref={screenVideoRef}
              autoPlay
              playsInline
              muted
              className={`h-full w-full object-contain ${screenActive ? "block" : "hidden"}`}
            />
            {!screenActive && (
              <div className="text-center px-6">
                <Monitor className="mx-auto h-8 w-8 text-slate-600 mb-2" />
                <p className="text-xs text-slate-400">
                  Enable browser Screen Share or capture directly via your connected Windows Companion.
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={screenQuestion}
              onChange={(e) => setScreenQuestion(e.target.value)}
              className="flex-1 min-w-[180px] rounded-lg border border-white/10 bg-[#06080E] px-3 py-2 text-xs text-slate-200 focus:border-violet-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => handleRunScreenAnalysis(false)}
              disabled={!screenActive || screenBusy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-xs font-medium text-white hover:bg-white/15 disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <ScanEye className="h-3.5 w-3.5" /> Analyze Share
            </button>
            {pcConnected && (
              <button
                type="button"
                onClick={() => handleRunScreenAnalysis(true)}
                disabled={screenBusy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs font-medium text-sky-300 hover:bg-sky-500/20 disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                Capture PC Screen
              </button>
            )}
          </div>

          {screenAnalysis && (
            <div className="rounded-lg border border-white/10 bg-[#06080E] p-3 text-xs leading-relaxed text-slate-200 whitespace-pre-wrap">
              {screenAnalysis}
            </div>
          )}
        </div>

        {/* Live Camera Access */}
        <div className="rounded-xl border border-white/10 bg-[#0C101B] p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-white">Live Camera &amp; OCR</h2>
              <p className="text-xs text-slate-400">
                Inspect physical objects, documents, and scenes with visible camera indicator.
              </p>
            </div>
            {cameraActive ? (
              <button
                type="button"
                onClick={onStopCamera}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 whitespace-nowrap shrink-0"
              >
                <CameraOff className="h-3.5 w-3.5" /> Turn Camera OFF
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onStartCamera(selectedCameraId || undefined)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 whitespace-nowrap shrink-0"
              >
                <Camera className="h-3.5 w-3.5" /> Turn Camera ON
              </button>
            )}
          </div>

          {cameraActive && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
              <span>Camera Active — Live preview authorized by Prince</span>
            </div>
          )}

          {cameraDevices.length > 0 && (
            <select
              value={selectedCameraId}
              onChange={(e) => {
                onSelectCamera(e.target.value);
                if (cameraActive) {
                  void onStartCamera(e.target.value);
                }
              }}
              className="w-full rounded-lg border border-white/10 bg-[#06080E] px-3 py-2 text-xs text-slate-200 focus:border-violet-500 focus:outline-none"
            >
              {cameraDevices.map((d, i) => (
                <option key={d.deviceId || i} value={d.deviceId}>
                  {d.label || `Camera ${i + 1}`}
                </option>
              ))}
            </select>
          )}

          <div className="relative aspect-video overflow-hidden rounded-lg border border-white/10 bg-[#06080E] flex items-center justify-center">
            <video
              ref={cameraVideoRef}
              autoPlay
              playsInline
              muted
              className={`h-full w-full object-cover ${cameraActive ? "block" : "hidden"}`}
            />
            {!cameraActive && (
              <div className="text-center px-6">
                <Camera className="mx-auto h-8 w-8 text-slate-600 mb-2" />
                <p className="text-xs text-slate-400">
                  Camera is OFF. Aaiyra never activates your camera silently.
                </p>
              </div>
            )}
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={cameraQuestion}
              onChange={(e) => setCameraQuestion(e.target.value)}
              className="flex-1 rounded-lg border border-white/10 bg-[#06080E] px-3 py-2 text-xs text-slate-200 focus:border-violet-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleRunCameraAnalysis}
              disabled={!cameraActive || cameraBusy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-xs font-medium text-white hover:bg-white/15 disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5" /> Look &amp; Read
            </button>
          </div>

          {cameraAnalysis && (
            <div className="rounded-lg border border-white/10 bg-[#06080E] p-3 text-xs leading-relaxed text-slate-200 whitespace-pre-wrap">
              {cameraAnalysis}
            </div>
          )}
        </div>
      </div>

      {/* Real-Time Clock & Location */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-white/10 bg-[#0C101B] p-6 lg:col-span-5 space-y-3">
          <div className="flex items-center gap-2 text-slate-400 text-xs font-medium">
            <Clock className="h-4 w-4 text-sky-400" />
            <span>Real Local System Clock</span>
          </div>
          <p className="text-3xl font-mono font-semibold text-white tracking-tight">
            {formattedTime}
          </p>
          <p className="text-sm text-slate-300">{formattedDate}</p>
          <p className="text-xs font-mono text-slate-400">Timezone: {tz}</p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#0C101B] p-6 lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-violet-400" />
              <h3 className="text-base font-semibold text-white">Real-Time Location &amp; Nearby</h3>
            </div>
            <button
              type="button"
              onClick={() => onRefreshLocation(nearbyQuery || undefined)}
              disabled={locationLoading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              {locationLoading ? "Locating..." : "Update Location"}
            </button>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Optional nearby search (e.g. coffee shops, petrol pump, pharmacy)..."
              value={nearbyQuery}
              onChange={(e) => setNearbyQuery(e.target.value)}
              className="flex-1 rounded-lg border border-white/10 bg-[#06080E] px-3 py-2 text-xs text-slate-200 focus:border-violet-500 focus:outline-none"
            />
          </div>

          {locationError && <p className="text-xs text-rose-400">{locationError}</p>}

          {location ? (
            <div className="rounded-lg border border-white/10 bg-[#06080E] p-4 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-slate-200">
                  {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)} (±
                  {Math.round(location.accuracyMeters)}m)
                </span>
                <a
                  href={location.googleMapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 underline underline-offset-4"
                >
                  Open in Google Maps <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              {location.address && <p className="text-slate-300">{location.address}</p>}
              {location.nearbySummary && (
                <p className="text-slate-300 pt-2 border-t border-white/10 whitespace-pre-wrap">
                  {location.nearbySummary}
                </p>
              )}
              {location.mapLinks && location.mapLinks.length > 0 && (
                <div className="flex flex-wrap gap-3 pt-1">
                  {location.mapLinks.map((lnk) => (
                    <a
                      key={lnk.uri}
                      href={lnk.uri}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sky-400 hover:underline"
                    >
                      {lnk.title}
                    </a>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-400">
              Click &ldquo;Update Location&rdquo; to authorize GPS coordinates and reverse geocoding.
            </p>
          )}
        </div>
      </div>

      {/* Live Product Price Intelligence */}
      <div className="rounded-xl border border-white/10 bg-[#0C101B] p-6 space-y-4">
        <div>
          <h3 className="text-lg font-semibold text-white">
            Live Product &amp; Asset Price Intelligence (INR)
          </h3>
          <p className="text-xs text-slate-400">
            Powered by real-time web search grounding—smartphones, laptops, cars, watches, crypto, gold &amp; silver.
          </p>
        </div>

        <form onSubmit={handlePriceSearch} className="flex gap-2">
          <input
            type="text"
            placeholder="e.g. iPhone 17 Pro, MacBook Pro M4, Royal Enfield Classic 350, 24K Gold price today..."
            value={priceQuery}
            onChange={(e) => setPriceQuery(e.target.value)}
            className="flex-1 rounded-lg border border-white/10 bg-[#06080E] px-3.5 py-2.5 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={priceBusy || !priceQuery.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Search className="h-4 w-4" />
            {priceBusy ? "Searching..." : "Check Live Price"}
          </button>
        </form>

        {priceError && <p className="text-xs text-rose-400">{priceError}</p>}

        {priceResult && (
          <div className="rounded-xl border border-white/10 bg-[#06080E] p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs text-slate-400">
                  {priceResult.brand || "Product"} · {priceResult.availability || "Market Check"} ·
                  Updated {new Date(priceResult.checkedAt).toLocaleTimeString()}
                </p>
                <h4 className="text-lg font-semibold text-white mt-0.5">
                  {priceResult.productName}
                </h4>
              </div>
              <div className="text-right">
                <p className="inline-flex items-center gap-1 text-xl font-mono font-semibold text-emerald-400">
                  <IndianRupee className="h-4 w-4" />
                  {priceResult.currentPrice}
                </p>
                {(priceResult.originalPrice || priceResult.discountPercent) && (
                  <p className="text-xs font-mono text-slate-400">
                    {priceResult.originalPrice ? `MRP ${priceResult.originalPrice}` : ""}{" "}
                    {priceResult.discountPercent ? `(${priceResult.discountPercent} off)` : ""}
                  </p>
                )}
              </div>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed">{priceResult.summary}</p>

            {priceResult.variants && priceResult.variants.length > 0 && (
              <div>
                <p className="text-xs font-medium text-slate-400 mb-2">Variants</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {priceResult.variants.map((v, i) => (
                    <div
                      key={i}
                      className="rounded-lg border border-white/10 bg-[#0C101B] px-3 py-2 text-xs"
                    >
                      <p className="text-slate-300">{v.name}</p>
                      <p className="font-mono text-white font-medium mt-0.5">{v.price}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {priceResult.sellers && priceResult.sellers.length > 0 && (
              <div>
                <p className="text-xs font-medium text-slate-400 mb-2">Sellers</p>
                <div className="divide-y divide-white/10 rounded-lg border border-white/10">
                  {priceResult.sellers.map((s, i) => (
                    <div key={i} className="flex items-center justify-between px-3 py-2 text-xs">
                      <span className="text-slate-200">{s.seller}</span>
                      <span className="font-mono text-sky-300">{s.price}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {priceResult.keySpecs && priceResult.keySpecs.length > 0 && (
              <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 text-xs text-slate-300 list-disc pl-4">
                {priceResult.keySpecs.map((spec, i) => (
                  <li key={i}>{spec}</li>
                ))}
              </ul>
            )}

            {priceResult.sources && priceResult.sources.length > 0 && (
              <div className="flex flex-wrap gap-3 pt-2 border-t border-white/10 text-xs">
                <span className="text-slate-500">Sources:</span>
                {priceResult.sources.slice(0, 5).map((src) => (
                  <a
                    key={src.uri}
                    href={src.uri}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sky-400 hover:underline truncate max-w-[220px]"
                  >
                    {src.title}
                  </a>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
