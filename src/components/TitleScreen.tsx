import React from 'react';
import { Archive, Play, RotateCcw, Shield, Volume2, VolumeX } from 'lucide-react';
import { AppSettings, SaveState } from '../types/bwc';

interface TitleScreenProps {
  save: SaveState;
  onStartNew: () => void;
  onContinue: () => void;
  onOpenArchive: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  save,
  onStartNew,
  onContinue,
  onOpenArchive,
  onUpdateSettings,
}) => {
  const completedCount = Object.keys(save.completedCases).length;

  return (
    <div className="min-h-screen bg-[#0b0e14] text-[#e6ecf5] flex flex-col justify-between">
      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          {/* Left Identity & Entry Actions */}
          <div className="lg:col-span-7 space-y-6">
            <div className="flex items-center gap-3 text-[#8b98ad] text-xs font-mono">
              <Shield className="w-4 h-4 text-[#d97706]" />
              <span>INTERNAL AFFAIRS DIVISION</span>
              <span>·</span>
              <span>COMPLIANCE DESK</span>
            </div>

            <div className="space-y-3">
              <h1 className="font-display text-5xl sm:text-6xl font-bold tracking-tight text-white leading-[0.98]">
                BWC Review:
                <br />
                Internal Affairs
              </h1>
              <p className="text-base text-[#8b98ad] max-w-xl leading-relaxed">
                Clear four escalating shifts of body-worn camera footage under strict quotas and changing department policy. Verify hashes, align drifted multi-cam audio, redact FOIA releases, and balance public trust against union scrutiny.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {save.hasActiveCareer ? (
                <>
                  <button
                    onClick={onContinue}
                    className="px-6 py-3 bg-[#3b82f6] hover:bg-[#2563eb] text-white text-sm font-semibold rounded-md flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-4 h-4" />
                    <span>Continue Shift {save.currentShift} ({completedCount}/16)</span>
                  </button>
                  <button
                    onClick={onStartNew}
                    className="px-5 py-3 border border-[#263042] hover:bg-[#131822] text-[#e6ecf5] text-sm font-medium rounded-md flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>New Career</span>
                  </button>
                </>
              ) : (
                <button
                  onClick={onStartNew}
                  className="px-6 py-3 bg-[#3b82f6] hover:bg-[#2563eb] text-white text-sm font-semibold rounded-md flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-4 h-4" />
                  <span>Start Shift 1</span>
                </button>
              )}

              <button
                onClick={onOpenArchive}
                className="px-5 py-3 border border-[#263042] hover:bg-[#131822] text-[#8b98ad] hover:text-white text-sm font-medium rounded-md flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Archive className="w-4 h-4" />
                <span>Career Archive ({save.unlockedEndings.length}/5)</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-4 border-t border-[#263042] text-xs font-mono text-[#8b98ad]">
              <span>4 Shifts · 16 Cases</span>
              <span>Multi-Cam Sync</span>
              <span>FOIA Redaction</span>
              <span>5 Endings</span>
            </div>
          </div>

          {/* Right Bespoke Forensic Seal / Desk Summary Panel */}
          <div className="lg:col-span-5 bg-[#131822] border border-[#263042] rounded-md p-6 space-y-5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs text-[#8b98ad]">SHIFT BRIEFING PROTOCOL</span>
              <span className="font-mono text-xs text-[#16a34a]">OFFLINE SAVE</span>
            </div>

            <div className="flex justify-center py-3">
              <svg
                viewBox="0 0 180 180"
                className="w-36 h-36"
                aria-label="Internal Affairs Compliance Emblem"
              >
                <circle cx="90" cy="90" r="82" fill="#0b0e14" stroke="#263042" strokeWidth="2" />
                <circle cx="90" cy="90" r="68" fill="none" stroke="#3b82f6" strokeOpacity="0.45" strokeWidth="1" strokeDasharray="4 4" />
                <path
                  d="M90 34 L132 52 V92 C132 120 112 138 90 148 C68 138 48 120 48 92 V52 Z"
                  fill="#131822"
                  stroke="#d97706"
                  strokeWidth="2.5"
                />
                <circle cx="90" cy="86" r="18" fill="none" stroke="#e6ecf5" strokeWidth="2.5" />
                <circle cx="90" cy="86" r="7" fill="#dc2626" />
                <rect x="64" y="114" width="52" height="4" rx="2" fill="#3b82f6" />
                <text
                  x="90"
                  y="162"
                  textAnchor="middle"
                  fill="#8b98ad"
                  fontSize="9"
                  fontFamily="IBM Plex Mono, monospace"
                  letterSpacing="2"
                >
                  IA · BWC UNIT
                </text>
              </svg>
            </div>

            <div className="space-y-2.5 text-xs border-t border-[#263042] pt-4">
              <div className="flex justify-between">
                <span className="text-[#8b98ad]">Playback Shuttle</span>
                <span className="font-mono text-[#e6ecf5]">Space · J / K / L · Arrows</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8b98ad]">Optical Filters</span>
                <span className="font-mono text-[#e6ecf5]">N Night · C Contrast · Z Zoom</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8b98ad]">Drop Evidence Markers</span>
                <span className="font-mono text-[#e6ecf5]">Keys 1 – 5</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8b98ad]">Policy Manual</span>
                <span className="font-mono text-[#e6ecf5]">Key P</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-[#263042]">
              <button
                onClick={() => onUpdateSettings({ muted: !save.settings.muted })}
                className="flex items-center gap-1.5 text-xs text-[#8b98ad] hover:text-white cursor-pointer"
              >
                {save.settings.muted ? <VolumeX className="w-3.5 h-3.5 text-[#dc2626]" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span>{save.settings.muted ? 'Audio Muted' : 'Audio Enabled'}</span>
              </button>

              <button
                onClick={() => onUpdateSettings({ highContrast: !save.settings.highContrast })}
                className="text-xs text-[#8b98ad] hover:text-white cursor-pointer"
              >
                High Contrast: {save.settings.highContrast ? 'On' : 'Off'}
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
