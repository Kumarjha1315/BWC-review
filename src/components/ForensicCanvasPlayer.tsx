import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Contrast,
  Eye,
  Flag,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  ZoomIn,
} from 'lucide-react';
import {
  CaseDefinition,
  EvidenceMarker,
  MarkerType,
  RedactionBox,
  RedactionCategory,
} from '../types/bwc';
import { formatSeconds, renderBwcFrame } from '../engine/bwcRenderer';
import { audioEngine } from '../engine/audioEngine';

interface ForensicCanvasPlayerProps {
  caseDef: CaseDefinition;
  activeCameraId: string;
  onSelectCamera: (cameraId: string) => void;
  masterTime: number;
  isPlaying: boolean;
  playbackRate: 0.5 | 1 | 2;
  nightBoost: boolean;
  contrastBoost: boolean;
  zoom: boolean;
  focusLevel: number;
  driftAdjustments: Record<string, number>;
  onDriftChange: (cameraId: string, offsetSec: number) => void;
  markers: EvidenceMarker[];
  onDropMarker: (type: MarkerType) => void;
  redactions: RedactionBox[];
  onAddRedaction: (box: Omit<RedactionBox, 'id'>) => void;
  onDeleteRedaction: (id: string) => void;
  onSeek: (t: number, isAggressiveScrub?: boolean) => void;
  onTogglePlay: () => void;
  onSetRate: (rate: 0.5 | 1 | 2) => void;
  onToggleNight: () => void;
  onToggleContrast: () => void;
  onToggleZoom: () => void;
  onStepFrame: (deltaSec: number) => void;
  onTimeTick: (newMasterTime: number) => void;
  muted: boolean;
  onToggleMute: () => void;
  reducedMotion: boolean;
  onRestEyes: () => void;
}

const MARKER_META: Record<MarkerType, { label: string; short: string; color: string; key: string }> = {
  WEAPON_DRAWN: { label: 'Weapon Drawn', short: 'WPN', color: '#dc2626', key: '1' },
  AUDIO_GAP: { label: 'Audio Gap', short: 'AUD', color: '#d97706', key: '2' },
  CONTRADICTION: { label: 'Contradiction', short: 'CTR', color: '#e11d48', key: '3' },
  POLICY_VIOLATION: { label: 'Policy Violation', short: 'POL', color: '#f59e0b', key: '4' },
  REDACTION_NEEDED: { label: 'Redaction Needed', short: 'RED', color: '#3b82f6', key: '5' },
};

const REDACTION_CATEGORIES: { id: RedactionCategory; label: string }[] = [
  { id: 'FACE', label: 'Face' },
  { id: 'MINOR', label: 'Minor' },
  { id: 'BADGE', label: 'Badge' },
  { id: 'LICENSE_PLATE', label: 'Plate' },
];

export const ForensicCanvasPlayer: React.FC<ForensicCanvasPlayerProps> = ({
  caseDef,
  activeCameraId,
  onSelectCamera,
  masterTime,
  isPlaying,
  playbackRate,
  nightBoost,
  contrastBoost,
  zoom,
  focusLevel,
  driftAdjustments,
  onDriftChange,
  markers,
  onDropMarker,
  redactions,
  onAddRedaction,
  onDeleteRedaction,
  onSeek,
  onTogglePlay,
  onSetRate,
  onToggleNight,
  onToggleContrast,
  onToggleZoom,
  onStepFrame,
  onTimeTick,
  muted,
  onToggleMute,
  reducedMotion,
  onRestEyes,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const waveformCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const timeRef = useRef(masterTime);
  const playingRef = useRef(isPlaying);
  const rateRef = useRef(playbackRate);
  const panRef = useRef({ x: 0.5, y: 0.5 });
  const lastFrameRef = useRef<number | null>(null);
  const lastUiSyncRef = useRef<number>(0);
  const lastScrubRef = useRef<number>(0);
  const syncedChimedRef = useRef<Set<string>>(new Set());

  const [redactionMode, setRedactionMode] = useState(caseDef.mode === 'foia');
  const [selectedCategory, setSelectedCategory] = useState<RedactionCategory>('MINOR');
  const [dragBox, setDragBox] = useState<{
    startX: number;
    startY: number;
    currX: number;
    currY: number;
  } | null>(null);

  useEffect(() => {
    setRedactionMode(caseDef.mode === 'foia');
    syncedChimedRef.current.clear();
  }, [caseDef.id, caseDef.mode]);

  useEffect(() => {
    timeRef.current = masterTime;
  }, [masterTime]);

  useEffect(() => {
    playingRef.current = isPlaying;
    if (!isPlaying) {
      audioEngine.stopAmbient();
    }
  }, [isPlaying]);

  useEffect(() => {
    rateRef.current = playbackRate;
  }, [playbackRate]);

  const activeCamera = useMemo(
    () => caseDef.cameras.find((c) => c.id === activeCameraId) ?? caseDef.cameras[0],
    [caseDef.cameras, activeCameraId]
  );

  const currentDrift = driftAdjustments[activeCamera.id] ?? 0;

  // Compute deterministic waveform amplitude bars (180 buckets)
  const waveformBars = useMemo(() => {
    const count = 180;
    const bars: { amp: number; kind: 'normal' | 'mute' | 'cue' | 'static' }[] = [];
    for (let i = 0; i < count; i++) {
      const t = (i / count) * caseDef.durationSec;
      const noise = Math.abs(Math.sin(i * 1.7 + activeCamera.waveformSeed) * 0.6 + Math.cos(i * 3.1) * 0.4);
      let amp = 0.08 + noise * 0.07;
      let kind: 'normal' | 'mute' | 'cue' | 'static' = 'normal';
      for (const ev of activeCamera.audioEvents) {
        if (t >= ev.t && t <= ev.t + ev.duration) {
          if (ev.type === 'mute_gap') {
            amp = 0.02;
            kind = 'mute';
            break;
          } else if (ev.type === 'siren' || ev.type === 'door_slam' || ev.type === 'thud') {
            amp = Math.max(amp, 0.72 + noise * 0.28);
            kind = 'cue';
          } else if (ev.type === 'static') {
            amp = Math.max(amp, 0.45 + noise * 0.42);
            kind = 'static';
          } else {
            amp = Math.max(amp, 0.24 + ev.intensity * noise * 0.56);
          }
        }
      }
      bars.push({ amp: Math.min(1, amp), kind });
    }
    return bars;
  }, [activeCamera, caseDef.durationSec]);

  // Draw waveform canvas whenever camera, drift, playhead, or markers change
  useEffect(() => {
    const wc = waveformCanvasRef.current;
    if (!wc) return;
    const ctx = wc.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = wc.getBoundingClientRect();
    const w = Math.max(300, Math.floor(rect.width * dpr));
    const h = Math.max(54, Math.floor(rect.height * dpr));
    if (wc.width !== w || wc.height !== h) {
      wc.width = w;
      wc.height = h;
    }
    ctx.clearRect(0, 0, w, h);

    // Subtle center baseline
    ctx.fillStyle = '#070a0f';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#1e2736';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    // Shift waveform display by active camera drift offset so player visually aligns peaks!
    const totalShiftSec = activeCamera.trueDriftOffsetSec + currentDrift;
    const barW = w / waveformBars.length;
    for (let i = 0; i < waveformBars.length; i++) {
      const bar = waveformBars[i];
      const barTime = (i / waveformBars.length) * caseDef.durationSec - totalShiftSec;
      const x = (barTime / caseDef.durationSec) * w;
      if (x < -barW || x > w + barW) continue;
      const bh = Math.max(2, bar.amp * h * 0.84);
      if (bar.kind === 'mute') {
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(x, h / 2 - 1.5, Math.max(1.5, barW - 1), 3);
      } else if (bar.kind === 'cue') {
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(x, (h - bh) / 2, Math.max(1.5, barW - 1), bh);
      } else if (bar.kind === 'static') {
        ctx.fillStyle = '#fb7185';
        ctx.fillRect(x, (h - bh) / 2, Math.max(1.5, barW - 1), bh);
      } else {
        ctx.fillStyle = '#475569';
        ctx.fillRect(x, (h - bh) / 2, Math.max(1.5, barW - 1), bh);
      }
    }

    // Master sync reference line for multi-cam cases (Cam A cue)
    const masterCam = caseDef.cameras[0];
    if (caseDef.cameras.length > 1 && masterCam.syncCueTimeSec !== undefined) {
      const sx = (masterCam.syncCueTimeSec / caseDef.durationSec) * w;
      ctx.save();
      ctx.strokeStyle = 'rgba(22, 163, 74, 0.78)';
      ctx.lineWidth = Math.max(1.5, 1.5 * dpr);
      ctx.setLineDash([4 * dpr, 3 * dpr]);
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, h);
      ctx.stroke();
      ctx.restore();
    }

    // Dropped evidence markers
    for (const m of markers) {
      const mx = (m.t / caseDef.durationSec) * w;
      const color = MARKER_META[m.type].color;
      ctx.fillStyle = color;
      ctx.fillRect(mx - 1.5 * dpr, 0, 3 * dpr, h);
      ctx.beginPath();
      ctx.moveTo(mx - 5 * dpr, 0);
      ctx.lineTo(mx + 5 * dpr, 0);
      ctx.lineTo(mx, 7 * dpr);
      ctx.closePath();
      ctx.fill();
    }

    // Playhead
    const px = (masterTime / caseDef.durationSec) * w;
    ctx.fillStyle = '#e6ecf5';
    ctx.fillRect(px - 1 * dpr, 0, 2 * dpr, h);
  }, [waveformBars, masterTime, caseDef, activeCamera, currentDrift, markers]);

  // 60 FPS decoupled canvas render loop
  useEffect(() => {
    let rafId = 0;
    const render = (now: number) => {
      if (lastFrameRef.current === null) lastFrameRef.current = now;
      const dt = Math.min(0.1, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;

      if (playingRef.current) {
        let next = timeRef.current + dt * rateRef.current;
        if (next >= caseDef.durationSec) {
          next = caseDef.durationSec;
          playingRef.current = false;
          audioEngine.stopAmbient();
          onTimeTick(next);
          onTogglePlay();
        } else {
          timeRef.current = next;
          // Drive Web Audio procedural events using camera's drift-adjusted clock
          const camT = Math.max(
            0,
            Math.min(caseDef.durationSec, next + activeCamera.trueDriftOffsetSec + currentDrift)
          );
          const inMute = activeCamera.audioEvents.some(
            (e) => e.type === 'mute_gap' && camT >= e.t && camT <= e.t + e.duration
          );
          const inStatic = activeCamera.audioEvents.some(
            (e) => e.type === 'static' && camT >= e.t && camT <= e.t + e.duration
          );
          audioEngine.updateAmbient(true, inMute, inStatic);
          audioEngine.processEvents(camT, activeCamera.id, activeCamera.audioEvents, rateRef.current);

          if (now - lastUiSyncRef.current > 90) {
            lastUiSyncRef.current = now;
            onTimeTick(next);
          }
        }
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const rect = canvas.getBoundingClientRect();
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          const cw = Math.max(640, Math.floor(rect.width * dpr));
          const ch = Math.max(360, Math.floor(rect.height * dpr));
          if (canvas.width !== cw || canvas.height !== ch) {
            canvas.width = cw;
            canvas.height = ch;
          }
          renderBwcFrame(ctx, cw, ch, {
            caseDef,
            camera: activeCamera,
            masterTime: timeRef.current,
            manualDriftOffsetSec: currentDrift,
            nightBoost,
            contrastBoost,
            zoom,
            panX: panRef.current.x,
            panY: panRef.current.y,
            focusLevel,
            redactions,
            isPlaying: playingRef.current,
            reducedMotion,
          });
        }
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      lastFrameRef.current = null;
    };
  }, [
    caseDef,
    activeCamera,
    currentDrift,
    nightBoost,
    contrastBoost,
    zoom,
    focusLevel,
    redactions,
    reducedMotion,
    onTimeTick,
    onTogglePlay,
  ]);

  // Chime softly when player nails multi-cam sync alignment
  const handleDriftSlider = (val: number) => {
    onDriftChange(activeCamera.id, val);
    const err = Math.abs(activeCamera.trueDriftOffsetSec + val);
    if (err <= 0.3 && Math.abs(activeCamera.trueDriftOffsetSec) > 0.1) {
      if (!syncedChimedRef.current.has(activeCamera.id)) {
        syncedChimedRef.current.add(activeCamera.id);
        audioEngine.playSyncChime();
      }
    } else if (err > 0.8) {
      syncedChimedRef.current.delete(activeCamera.id);
    }
  };

  // Pointer handlers for zoom pan & FOIA redaction box creation
  const getNormalizedCoords = (e: React.PointerEvent) => {
    const el = overlayRef.current;
    if (!el) return { x: 0.5, y: 0.5 };
    const rect = el.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleOverlayPointerDown = (e: React.PointerEvent) => {
    if (!redactionMode) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormalizedCoords(e);
    setDragBox({ startX: pt.x, startY: pt.y, currX: pt.x, currY: pt.y });
  };

  const handleOverlayPointerMove = (e: React.PointerEvent) => {
    const pt = getNormalizedCoords(e);
    panRef.current = pt;
    if (redactionMode && dragBox) {
      setDragBox((prev) => (prev ? { ...prev, currX: pt.x, currY: pt.y } : null));
    }
  };

  const handleOverlayPointerUp = () => {
    if (!redactionMode || !dragBox) return;
    const x = Math.min(dragBox.startX, dragBox.currX);
    const y = Math.min(dragBox.startY, dragBox.currY);
    const w = Math.abs(dragBox.currX - dragBox.startX);
    const h = Math.abs(dragBox.currY - dragBox.startY);
    setDragBox(null);
    if (w >= 0.03 && h >= 0.03) {
      onAddRedaction({
        cameraId: activeCamera.id,
        category: selectedCategory,
        startTime: 0,
        endTime: caseDef.durationSec,
        x,
        y,
        w,
        h,
      });
      audioEngine.playMarkerDrop();
    }
  };

  const handleWaveformClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const now = performance.now();
    const aggressive = now - lastScrubRef.current < 160;
    lastScrubRef.current = now;
    audioEngine.resetTriggers();
    onSeek(frac * caseDef.durationSec, aggressive);
  };

  const isCamSynced =
    Math.abs(activeCamera.trueDriftOffsetSec) < 0.05 ||
    Math.abs(activeCamera.trueDriftOffsetSec + currentDrift) <= (caseDef.truth.syncToleranceSec ?? 1.2);

  const camRedactions = redactions.filter((r) => r.cameraId === activeCamera.id);

  return (
    <div className="flex flex-col gap-3 min-w-0">
      {/* Multi-Cam Switcher Bar (when multiple feeds exist) */}
      {caseDef.cameras.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#131822] border border-[#263042] px-3 py-2 rounded-md">
          <div className="flex items-center gap-1.5 flex-wrap">
            {caseDef.cameras.map((cam) => {
              const active = cam.id === activeCamera.id;
              const camErr = Math.abs(cam.trueDriftOffsetSec + (driftAdjustments[cam.id] ?? 0));
              const needsSync = Math.abs(cam.trueDriftOffsetSec) > 0.05;
              const aligned = !needsSync || camErr <= (caseDef.truth.syncToleranceSec ?? 1.2);
              return (
                <button
                  key={cam.id}
                  onClick={() => {
                    audioEngine.playUiClick();
                    onSelectCamera(cam.id);
                  }}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#1a2130] border-[#3b82f6] text-white'
                      : 'bg-transparent border-[#263042] text-[#8b98ad] hover:text-[#e6ecf5]'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{cam.label.split(' (')[0]}</span>
                  {needsSync && (
                    <span className={`font-mono text-[10px] ${aligned ? 'text-[#16a34a]' : 'text-[#d97706]'}`}>
                      {aligned ? 'SYNCED' : 'DRIFT'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {Math.abs(activeCamera.trueDriftOffsetSec) > 0.05 && (
            <div className="flex items-center gap-2.5 text-xs">
              <span className="text-[#8b98ad] whitespace-nowrap">Clock Drift Offset:</span>
              <input
                type="range"
                min={-8}
                max={8}
                step={0.1}
                value={currentDrift}
                onChange={(e) => handleDriftSlider(parseFloat(e.target.value))}
                aria-label="Clock drift offset slider"
                className="console-slider w-32"
              />
              <span
                className={`font-mono tabular-nums w-12 text-right font-medium ${
                  isCamSynced ? 'text-[#16a34a]' : 'text-[#d97706]'
                }`}
              >
                {currentDrift > 0 ? '+' : ''}
                {currentDrift.toFixed(1)}s
              </span>
            </div>
          )}
        </div>
      )}

      {/* Main 16:9 Recessed Forensic Canvas Viewport */}
      <div className="relative w-full aspect-video bg-[#06080c] border border-[#263042] rounded-md overflow-hidden select-none">
        <canvas ref={canvasRef} className="w-full h-full block" />

        {/* Interactive Overlay for Pan / FOIA Redaction Drawing */}
        <div
          ref={overlayRef}
          onPointerDown={handleOverlayPointerDown}
          onPointerMove={handleOverlayPointerMove}
          onPointerUp={handleOverlayPointerUp}
          className={`absolute inset-0 ${
            redactionMode ? 'cursor-crosshair' : zoom ? 'cursor-move' : 'cursor-default'
          }`}
        >
          {dragBox && (
            <div
              style={{
                left: `${Math.min(dragBox.startX, dragBox.currX) * 100}%`,
                top: `${Math.min(dragBox.startY, dragBox.currY) * 100}%`,
                width: `${Math.abs(dragBox.currX - dragBox.startX) * 100}%`,
                height: `${Math.abs(dragBox.currY - dragBox.startY) * 100}%`,
              }}
              className="absolute border-2 border-dashed border-[#f59e0b] bg-[#f59e0b]/20 pointer-events-none"
            />
          )}
        </div>

        {/* Low Focus Soft-Strain Warning Banner */}
        {focusLevel < 55 && (
          <div className="absolute top-11 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-[#0b0e14]/90 border border-[#d97706] px-3 py-1 rounded text-xs text-[#f59e0b]">
            <Eye className="w-3.5 h-3.5" />
            <span>Eye-strain active ({Math.round(focusLevel)}% Focus)</span>
            <button
              onClick={onRestEyes}
              className="underline font-medium text-white hover:text-[#fef08a] cursor-pointer whitespace-nowrap"
            >
              Rest Eyes
            </button>
          </div>
        )}
      </div>

      {/* Optical Enhancements & Redaction Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#131822] border border-[#263042] px-3 py-2 rounded-md">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={() => {
              audioEngine.playUiClick();
              onToggleNight();
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              nightBoost
                ? 'bg-[#16a34a]/20 border-[#16a34a] text-[#86efac]'
                : 'border-[#263042] text-[#8b98ad] hover:text-[#e6ecf5]'
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
            <span>Night Boost</span>
          </button>
          <button
            onClick={() => {
              audioEngine.playUiClick();
              onToggleContrast();
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              contrastBoost
                ? 'bg-[#3b82f6]/20 border-[#3b82f6] text-[#93c5fd]'
                : 'border-[#263042] text-[#8b98ad] hover:text-[#e6ecf5]'
            }`}
          >
            <Contrast className="w-3.5 h-3.5" />
            <span>Contrast</span>
          </button>
          <button
            onClick={() => {
              audioEngine.playUiClick();
              onToggleZoom();
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              zoom
                ? 'bg-[#3b82f6]/20 border-[#3b82f6] text-[#93c5fd]'
                : 'border-[#263042] text-[#8b98ad] hover:text-[#e6ecf5]'
            }`}
          >
            <ZoomIn className="w-3.5 h-3.5" />
            <span>Zoom 1.5x</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={() => {
              audioEngine.playUiClick();
              setRedactionMode((v) => !v);
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              redactionMode
                ? 'bg-[#d97706]/20 border-[#d97706] text-[#fcd34d]'
                : 'border-[#263042] text-[#8b98ad] hover:text-[#e6ecf5]'
            }`}
          >
            <Square className="w-3.5 h-3.5" />
            <span>{redactionMode ? 'Redact Draw: ON' : 'FOIA Redact'}</span>
          </button>

          {redactionMode && (
            <div className="flex items-center gap-1">
              {REDACTION_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-2 py-1 text-[11px] font-medium rounded border whitespace-nowrap cursor-pointer ${
                    selectedCategory === cat.id
                      ? 'bg-[#d97706] border-[#d97706] text-[#0b0e14]'
                      : 'border-[#263042] text-[#8b98ad] hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Active Redaction Masks List (shown if any masks drawn or in redaction mode) */}
      {(redactionMode || camRedactions.length > 0) && (
        <div className="bg-[#131822] border border-[#263042] rounded-md px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[#8b98ad]">
            {redactionMode
              ? 'Click and drag directly on the video frame to mask protected areas for full clip.'
              : 'Active redaction masks:'}
          </span>
          <div className="flex items-center gap-2 flex-wrap">
            {camRedactions.length === 0 ? (
              <span className="font-mono text-[#64748b]">0 masks applied</span>
            ) : (
              camRedactions.map((box, idx) => (
                <span
                  key={box.id}
                  className="inline-flex items-center gap-1.5 bg-[#0b0e14] border border-[#263042] px-2 py-0.5 rounded font-mono text-[11px] text-[#fcd34d]"
                >
                  <span>
                    #{idx + 1} {box.category}
                  </span>
                  <button
                    onClick={() => onDeleteRedaction(box.id)}
                    aria-label="Remove redaction mask"
                    className="text-[#8b98ad] hover:text-[#dc2626] cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </span>
              ))
            )}
          </div>
        </div>
      )}

      {/* Synchronized Audio Waveform & Scrubber */}
      <div className="bg-[#131822] border border-[#263042] rounded-md p-3 flex flex-col gap-2.5">
        <div className="flex items-center justify-between text-[11px] font-mono text-[#8b98ad] tabular-nums">
          <span>
            WAVEFORM · {activeCamera.cameraId}
            {activeCamera.syncCueLabel ? ` · Cue: ${activeCamera.syncCueLabel}` : ''}
          </span>
          <span>
            <span className="text-[#dc2626]">Red = Mute Gap</span> ·{' '}
            <span className="text-[#f59e0b]">Amber = Sync/Peak</span>
            {caseDef.cameras.length > 1 && (
              <>
                {' '}· <span className="text-[#16a34a]">Green Line = Cam A Cue</span>
              </>
            )}
          </span>
        </div>

        <canvas
          ref={waveformCanvasRef}
          onClick={handleWaveformClick}
          className="w-full h-16 rounded border border-[#263042] cursor-pointer block"
        />

        {/* Shuttle & Transport Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => onSeek(Math.max(0, masterTime - 3), false)}
              title="Rewind 3s (R)"
              className="px-2 py-1.5 border border-[#263042] rounded text-xs text-[#e6ecf5] hover:bg-[#1a2130] flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>-3s</span>
            </button>
            <button
              onClick={() => onStepFrame(-0.5)}
              title="Step Back 0.5s (Left Arrow)"
              className="p-1.5 border border-[#263042] rounded text-[#e6ecf5] hover:bg-[#1a2130] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={onTogglePlay}
              title="Play / Pause (Space)"
              className="px-3.5 py-1.5 bg-[#3b82f6] hover:bg-[#2563eb] rounded text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>
            <button
              onClick={() => onStepFrame(0.5)}
              title="Step Forward 0.5s (Right Arrow)"
              className="p-1.5 border border-[#263042] rounded text-[#e6ecf5] hover:bg-[#1a2130] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <div className="flex items-center border border-[#263042] rounded overflow-hidden ml-1">
              {([0.5, 1, 2] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => onSetRate(r)}
                  className={`px-2 py-1.5 font-mono text-[11px] tabular-nums cursor-pointer transition-colors ${
                    playbackRate === r
                      ? 'bg-[#1a2130] text-white font-semibold'
                      : 'text-[#8b98ad] hover:text-white'
                  }`}
                >
                  {r}x
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono text-xs tabular-nums text-[#e6ecf5]">
              {formatSeconds(masterTime)} / {formatSeconds(caseDef.durationSec)}
            </span>
            <button
              onClick={onToggleMute}
              title="Mute / Unmute Audio (M)"
              className="p-1.5 border border-[#263042] rounded text-[#8b98ad] hover:text-white cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4 text-[#dc2626]" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Evidence Marker Drop Toolbar */}
        <div className="pt-2 border-t border-[#263042] flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-[#8b98ad] mr-1 flex items-center gap-1">
            <Flag className="w-3 h-3" />
            <span>Drop Marker:</span>
          </span>
          {(Object.keys(MARKER_META) as MarkerType[]).map((type) => {
            const meta = MARKER_META[type];
            return (
              <button
                key={type}
                onClick={() => {
                  audioEngine.playMarkerDrop();
                  onDropMarker(type);
                }}
                className="px-2 py-1 rounded border border-[#263042] bg-[#0b0e14] hover:bg-[#1a2130] text-[11px] text-[#e6ecf5] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <span
                  className="w-2 h-2 rounded-sm shrink-0"
                  style={{ backgroundColor: meta.color }}
                />
                <span>{meta.label}</span>
                <span className="font-mono text-[10px] text-[#64748b]">{meta.key}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
