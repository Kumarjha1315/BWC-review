import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  FileText,
  Flag,
  MapPin,
  MessageSquare,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  AudioStatus,
  CaseDefinition,
  CaseWorkspaceState,
  ConfidenceLevel,
  DispositionAction,
  DispositionSubmission,
  InspectorTab,
  IntakeVerdict,
} from '../types/bwc';
import { SOP_MANUAL } from '../data/sops';
import { formatSeconds } from '../engine/bwcRenderer';
import { audioEngine } from '../engine/audioEngine';

interface DossierInspectorProps {
  caseDef: CaseDefinition;
  currentShift: number;
  workspace: CaseWorkspaceState;
  activeTab: InspectorTab;
  onSelectTab: (tab: InspectorTab) => void;
  masterTime: number;
  onSeek: (t: number) => void;
  onSetIntakeVerdict: (verdict: IntakeVerdict) => void;
  onDeleteMarker: (id: string) => void;
  draftDisposition: DispositionSubmission;
  onUpdateDraftDisposition: (patch: Partial<DispositionSubmission>) => void;
  onStampCurrentTime: () => void;
  onSubmitDisposition: () => void;
  onOpenPolicyManual: () => void;
  redactionCoveragePct: number | null;
}

const TABS: { id: InspectorTab; label: string }[] = [
  { id: 'intake', label: 'Intake' },
  { id: 'report', label: 'Report & GPS' },
  { id: 'transcript', label: 'Transcript' },
  { id: 'markers', label: 'Markers' },
  { id: 'disposition', label: 'Disposition' },
];

export const DossierInspector: React.FC<DossierInspectorProps> = ({
  caseDef,
  currentShift,
  workspace,
  activeTab,
  onSelectTab,
  masterTime,
  onSeek,
  onSetIntakeVerdict,
  onDeleteMarker,
  draftDisposition,
  onUpdateDraftDisposition,
  onStampCurrentTime,
  onSubmitDisposition,
  onOpenPolicyManual,
  redactionCoveragePct,
}) => {
  const unlockedSops = SOP_MANUAL.filter((s) => s.shiftUnlocked <= currentShift);
  const canSubmit = Boolean(workspace.intakeVerdict);

  return (
    <div className="flex flex-col h-full min-h-[540px] bg-[#131822] border border-[#263042] rounded-md overflow-hidden">
      {/* Header summary */}
      <div className="px-4 py-3 border-b border-[#263042] flex items-baseline justify-between gap-2 bg-[#0f141d]">
        <div className="min-w-0">
          <div className="font-mono text-[11px] text-[#8b98ad]">
            {caseDef.caseNumber} · {caseDef.mode.toUpperCase()} · {caseDef.priority}
          </div>
          <h2 className="font-display text-xl font-bold text-white truncate">
            {caseDef.title}
          </h2>
        </div>
        <span className="font-mono text-xs text-[#16a34a] shrink-0">
          ${caseDef.quotaPay}
        </span>
      </div>

      {/* Tab Navigation */}
      <div className="flex border-b border-[#263042] bg-[#0b0e14] overflow-x-auto">
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          const badge =
            tab.id === 'markers' && workspace.markers.length > 0
              ? ` (${workspace.markers.length})`
              : tab.id === 'intake' && !workspace.intakeVerdict
              ? ' *'
              : '';
          return (
            <button
              key={tab.id}
              onClick={() => {
                audioEngine.playUiClick();
                onSelectTab(tab.id);
              }}
              className={`px-3 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'border-[#3b82f6] text-white bg-[#131822]'
                  : 'border-transparent text-[#8b98ad] hover:text-[#e6ecf5]'
              }`}
            >
              {tab.label}
              <span className={tab.id === 'intake' && !workspace.intakeVerdict ? 'text-[#d97706]' : 'text-[#8b98ad]'}>
                {badge}
              </span>
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* ---------------- INTAKE ---------------- */}
        {activeTab === 'intake' && (
          <div className="space-y-4 text-xs">
            <p className="text-[#8b98ad] leading-relaxed">
              Verify chain-of-custody hashes, CAD dispatch latency, and pre-event buffer (minimum 30s per SOP-101) before submitting disposition.
            </p>

            <div className="grid grid-cols-2 gap-3 font-mono bg-[#0b0e14] border border-[#263042] p-3 rounded">
              <div>
                <div className="text-[10px] text-[#64748b]">CAD DISPATCH</div>
                <div className="text-[#e6ecf5] tabular-nums">{caseDef.cadDispatchTime}</div>
              </div>
              <div>
                <div className="text-[10px] text-[#64748b]">BWC ACTIVATION</div>
                <div className="text-[#e6ecf5] tabular-nums">{caseDef.bwcActivationTime}</div>
              </div>
              <div>
                <div className="text-[10px] text-[#64748b]">INCIDENT DATE</div>
                <div className="text-[#e6ecf5] tabular-nums">{caseDef.incidentDate}</div>
              </div>
              <div>
                <div className="text-[10px] text-[#64748b]">LOCATION (CAD)</div>
                <div className="text-[#e6ecf5] truncate">{caseDef.locationSummary}</div>
              </div>
            </div>

            {caseDef.cameras.map((cam) => {
              const hashMatch = cam.expectedHash === cam.uploadedHash;
              const bufferOk = cam.preEventBufferSec >= 30;
              return (
                <div
                  key={cam.id}
                  className="bg-[#0b0e14] border border-[#263042] rounded p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between font-medium text-[#e6ecf5]">
                    <span>{cam.label}</span>
                    <span className="font-mono text-[11px] text-[#8b98ad]">
                      {cam.cameraId} · {cam.badgeNumber}
                    </span>
                  </div>

                  <div className="space-y-1.5 font-mono text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-[#8b98ad]">Expected SHA-256:</span>
                      <span className="text-[#e6ecf5]">{cam.expectedHash}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#8b98ad]">Uploaded SHA-256:</span>
                      <span className={hashMatch ? 'text-[#16a34a]' : 'text-[#dc2626] font-semibold'}>
                        {cam.uploadedHash} {hashMatch ? '(MATCH)' : '(MISMATCH)'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#8b98ad]">Pre-Event Buffer:</span>
                      <span className={bufferOk ? 'text-[#16a34a]' : 'text-[#d97706] font-semibold'}>
                        {cam.preEventBufferSec}s {bufferOk ? '(OK)' : '(<30s SHORT)'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#8b98ad]">Battery Curve:</span>
                      <span className="text-[#e6ecf5] tabular-nums">
                        {cam.batteryStart}% → {cam.batteryEnd}%
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}

            <div className="pt-2 space-y-2">
              <div className="font-medium text-[#e6ecf5] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#3b82f6]" />
                <span>Intake Admissibility Ruling</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => {
                    audioEngine.playUiClick();
                    onSetIntakeVerdict('ADMISSIBLE');
                  }}
                  className={`py-2.5 px-3 rounded border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    workspace.intakeVerdict === 'ADMISSIBLE'
                      ? 'bg-[#16a34a]/20 border-[#16a34a] text-[#86efac]'
                      : 'border-[#263042] bg-[#0b0e14] text-[#8b98ad] hover:text-white'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Admissible</span>
                </button>
                <button
                  onClick={() => {
                    audioEngine.playUiClick();
                    onSetIntakeVerdict('CUSTODY_ISSUE');
                  }}
                  className={`py-2.5 px-3 rounded border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    workspace.intakeVerdict === 'CUSTODY_ISSUE'
                      ? 'bg-[#d97706]/20 border-[#d97706] text-[#fcd34d]'
                      : 'border-[#263042] bg-[#0b0e14] text-[#8b98ad] hover:text-white'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Custody Defect</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ---------------- REPORT & GPS ---------------- */}
        {activeTab === 'report' && (
          <div className="space-y-4 text-xs">
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[#e6ecf5] font-semibold">
                <FileText className="w-4 h-4 text-[#3b82f6]" />
                <span>Officer Written Narrative</span>
              </div>
              <div className="bg-[#0b0e14] border border-[#263042] rounded p-3.5 text-[#cbd5e1] leading-relaxed">
                {caseDef.officerReport}
              </div>
              <div className="flex justify-between font-mono text-[11px] bg-[#0b0e14] border border-[#263042] rounded px-3 py-2">
                <span className="text-[#8b98ad]">Reported Address:</span>
                <span className="text-[#e6ecf5]">{caseDef.reportedLocation}</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[#e6ecf5] font-semibold">
                <MapPin className="w-4 h-4 text-[#d97706]" />
                <span>Cruiser / Officer GPS Ping Log</span>
              </div>

              {/* Stylized tactical mini-map */}
              <div className="bg-[#070a0f] border border-[#263042] rounded p-2">
                <svg viewBox="0 0 320 120" className="w-full h-28 block">
                  {/* Grid lines */}
                  {[30, 60, 90].map((y) => (
                    <line key={`h-${y}`} x1="0" y1={y} x2="320" y2={y} stroke="#1a2130" strokeWidth="1" />
                  ))}
                  {[64, 128, 192, 256].map((x) => (
                    <line key={`v-${x}`} x1={x} y1="0" x2={x} y2="120" stroke="#1a2130" strokeWidth="1" />
                  ))}
                  {/* Street blocks */}
                  <rect x="20" y="16" width="80" height="34" fill="#111827" stroke="#1f2937" />
                  <rect x="120" y="16" width="90" height="34" fill="#111827" stroke="#1f2937" />
                  <rect x="230" y="16" width="70" height="34" fill="#111827" stroke="#1f2937" />
                  <rect x="20" y="68" width="120" height="36" fill="#111827" stroke="#1f2937" />
                  <rect x="160" y="68" width="140" height="36" fill="#111827" stroke="#1f2937" />

                  {/* Reported location pin if discrepancy */}
                  {caseDef.gpsTrail.some((p) => p.discrepancy) && (
                    <g>
                      <circle cx="80" cy="34" r="6" fill="none" stroke="#8b98ad" strokeWidth="1.5" strokeDasharray="2 2" />
                      <text x="92" y="37" fill="#8b98ad" fontSize="9" fontFamily="IBM Plex Mono">
                        REPORTED
                      </text>
                      <line x1="86" y1="38" x2="215" y2="82" stroke="#dc2626" strokeWidth="1.5" strokeDasharray="4 3" />
                    </g>
                  )}

                  {/* Actual GPS Ping */}
                  <circle
                    cx={caseDef.gpsTrail.some((p) => p.discrepancy) ? 220 : 160}
                    cy={caseDef.gpsTrail.some((p) => p.discrepancy) ? 84 : 60}
                    r="6"
                    fill={caseDef.gpsTrail.some((p) => p.discrepancy) ? '#dc2626' : '#16a34a'}
                  />
                  <text
                    x={caseDef.gpsTrail.some((p) => p.discrepancy) ? 232 : 172}
                    y={caseDef.gpsTrail.some((p) => p.discrepancy) ? 87 : 63}
                    fill="#e6ecf5"
                    fontSize="9"
                    fontFamily="IBM Plex Mono"
                  >
                    GPS LOCK
                  </text>
                </svg>
              </div>

              <div className="space-y-1.5">
                {caseDef.gpsTrail.map((ping, idx) => (
                  <button
                    key={idx}
                    onClick={() => onSeek(ping.t)}
                    className="w-full flex items-center justify-between bg-[#0b0e14] hover:bg-[#1a2130] border border-[#263042] rounded px-3 py-2 font-mono text-[11px] cursor-pointer"
                  >
                    <span className="text-[#8b98ad] tabular-nums">{formatSeconds(ping.t)}</span>
                    <span className={ping.discrepancy ? 'text-[#dc2626] font-semibold' : 'text-[#e6ecf5]'}>
                      {ping.locationLabel}
                    </span>
                    <span className="text-[#64748b] tabular-nums">
                      {ping.lat.toFixed(4)}, {ping.lng.toFixed(4)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ---------------- TRANSCRIPT ---------------- */}
        {activeTab === 'transcript' && (
          <div className="space-y-2 text-xs">
            <p className="text-[#8b98ad] flex items-center gap-1.5 pb-1">
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Click any line to seek playback directly to that timestamp.</span>
            </p>
            {caseDef.transcript.map((line) => {
              const active = Math.abs(masterTime - line.t) < 2.2;
              return (
                <button
                  key={line.id}
                  onClick={() => {
                    audioEngine.playUiClick();
                    onSeek(line.t);
                  }}
                  className={`w-full text-left p-2.5 rounded border transition-colors cursor-pointer space-y-1 ${
                    active
                      ? 'bg-[#1a2130] border-[#3b82f6]'
                      : line.muted
                      ? 'bg-[#dc2626]/10 border-[#dc2626]/40 hover:border-[#dc2626]'
                      : 'bg-[#0b0e14] border-[#263042] hover:bg-[#1a2130]'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="font-semibold text-[#e6ecf5]">{line.speaker}</span>
                    <span className="text-[#8b98ad] tabular-nums">
                      {formatSeconds(line.t)} · {line.cameraId.toUpperCase()}
                    </span>
                  </div>
                  <p className={`leading-relaxed ${line.muted ? 'text-[#fca5a5] font-mono text-[11px]' : 'text-[#cbd5e1]'}`}>
                    {line.text}
                  </p>
                  {line.flaggedClue && (
                    <div className="text-[11px] text-[#f59e0b] font-mono">
                      Note: {line.flaggedClue}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* ---------------- MARKERS ---------------- */}
        {activeTab === 'markers' && (
          <div className="space-y-3 text-xs">
            <p className="text-[#8b98ad] flex items-center gap-1.5">
              <Flag className="w-3.5 h-3.5" />
              <span>Use toolbar buttons or keys 1–5 below the waveform to drop markers at exact timestamps.</span>
            </p>
            {workspace.markers.length === 0 ? (
              <div className="bg-[#0b0e14] border border-dashed border-[#263042] rounded p-6 text-center text-[#64748b]">
                No evidence markers dropped yet. Clean stops should remain unmarked.
              </div>
            ) : (
              workspace.markers
                .slice()
                .sort((a, b) => a.t - b.t)
                .map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 bg-[#0b0e14] border border-[#263042] rounded px-3 py-2"
                  >
                    <button
                      onClick={() => onSeek(m.t)}
                      className="flex-1 text-left flex items-center gap-2.5 cursor-pointer min-w-0"
                    >
                      <span className="font-mono text-[#3b82f6] tabular-nums shrink-0">
                        {formatSeconds(m.t)}
                      </span>
                      <span className="font-medium text-[#e6ecf5] truncate">
                        {m.type.replace(/_/g, ' ')}
                      </span>
                    </button>
                    <button
                      onClick={() => onDeleteMarker(m.id)}
                      aria-label="Delete marker"
                      className="text-[#64748b] hover:text-[#dc2626] p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
            )}
          </div>
        )}

        {/* ---------------- DISPOSITION ---------------- */}
        {activeTab === 'disposition' && (
          <div className="space-y-3.5 text-xs">
            {!workspace.intakeVerdict && (
              <div className="bg-[#d97706]/10 border border-[#d97706]/50 text-[#fcd34d] rounded px-3 py-2 flex items-center justify-between gap-2">
                <span>Complete Intake admissibility check before filing ruling.</span>
                <button
                  onClick={() => onSelectTab('intake')}
                  className="underline font-semibold whitespace-nowrap cursor-pointer"
                >
                  Go to Intake
                </button>
              </div>
            )}

            {caseDef.truth.requiresRedaction && redactionCoveragePct !== null && (
              <div className="bg-[#0b0e14] border border-[#263042] rounded px-3 py-2 flex items-center justify-between">
                <span className="text-[#8b98ad]">FOIA Mask Coverage:</span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    redactionCoveragePct >= Math.round((caseDef.truth.minRedactionCoverage ?? 0.42) * 100)
                      ? 'text-[#16a34a]'
                      : 'text-[#d97706]'
                  }`}
                >
                  {redactionCoveragePct}% (Target ≥{Math.round((caseDef.truth.minRedactionCoverage ?? 0.42) * 100)}%)
                </span>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-[#8b98ad] block font-medium">Key Timestamp (seconds)</label>
              <div className="flex gap-2">
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  max={caseDef.durationSec}
                  value={draftDisposition.timestampSec}
                  onChange={(e) =>
                    onUpdateDraftDisposition({
                      timestampSec: Math.max(0, parseFloat(e.target.value) || 0),
                    })
                  }
                  className="flex-1 bg-[#0b0e14] border border-[#263042] rounded px-2.5 py-2 font-mono text-[#e6ecf5] tabular-nums"
                />
                <button
                  onClick={onStampCurrentTime}
                  className="px-3 py-2 bg-[#1a2130] border border-[#263042] hover:border-[#3b82f6] rounded text-[#e6ecf5] whitespace-nowrap cursor-pointer"
                >
                  Stamp {formatSeconds(masterTime)}
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-[#8b98ad] font-medium">Primary Policy Code</label>
                <button
                  onClick={onOpenPolicyManual}
                  className="text-[#3b82f6] hover:underline cursor-pointer"
                >
                  Open Manual
                </button>
              </div>
              <select
                value={draftDisposition.policyCode}
                onChange={(e) => onUpdateDraftDisposition({ policyCode: e.target.value })}
                className="w-full bg-[#0b0e14] border border-[#263042] rounded px-2.5 py-2 text-[#e6ecf5]"
              >
                {unlockedSops.map((sop) => (
                  <option key={sop.code} value={sop.code}>
                    {sop.code} — {sop.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-[#8b98ad] block font-medium">Audio Status</label>
                <select
                  value={draftDisposition.audioStatus}
                  onChange={(e) =>
                    onUpdateDraftDisposition({ audioStatus: e.target.value as AudioStatus })
                  }
                  className="w-full bg-[#0b0e14] border border-[#263042] rounded px-2.5 py-2 text-[#e6ecf5]"
                >
                  <option value="NOMINAL">Nominal</option>
                  <option value="MUTE_GAP">Mute Gap</option>
                  <option value="OBSTRUCTED">Obstructed</option>
                  <option value="DESYNCED">Desynced</option>
                  <option value="CORRUPTED">Corrupted</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[#8b98ad] block font-medium">Confidence</label>
                <select
                  value={draftDisposition.confidence}
                  onChange={(e) =>
                    onUpdateDraftDisposition({ confidence: e.target.value as ConfidenceLevel })
                  }
                  className="w-full bg-[#0b0e14] border border-[#263042] rounded px-2.5 py-2 text-[#e6ecf5]"
                >
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[#8b98ad] block font-medium">Formal Action</label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'CLEAR', label: 'Clear Case' },
                    { id: 'FLAG_IA', label: 'Flag for IA' },
                    { id: 'REQUEST_RAW_DUMP', label: 'Request Raw Dump' },
                    { id: 'HOLD_REDACT', label: 'Hold / Redact' },
                  ] as { id: DispositionAction; label: string }[]
                ).map((opt) => {
                  const active = draftDisposition.action === opt.id;
                  return (
                    <button
                      key={opt.id}
                      onClick={() => {
                        audioEngine.playUiClick();
                        onUpdateDraftDisposition({ action: opt.id });
                      }}
                      className={`py-2 px-2.5 rounded border text-xs font-semibold cursor-pointer transition-colors ${
                        active
                          ? opt.id === 'CLEAR'
                            ? 'bg-[#16a34a]/20 border-[#16a34a] text-[#86efac]'
                            : opt.id === 'FLAG_IA'
                            ? 'bg-[#dc2626]/20 border-[#dc2626] text-[#fca5a5]'
                            : 'bg-[#d97706]/20 border-[#d97706] text-[#fcd34d]'
                          : 'bg-[#0b0e14] border-[#263042] text-[#8b98ad] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[#8b98ad] block font-medium">Reviewer Notes (optional)</label>
              <textarea
                rows={2}
                value={draftDisposition.notes}
                onChange={(e) => onUpdateDraftDisposition({ notes: e.target.value })}
                placeholder="Summarize contradiction, hash issue, or sync offset..."
                className="w-full bg-[#0b0e14] border border-[#263042] rounded px-2.5 py-2 text-[#e6ecf5] placeholder-[#64748b]"
              />
            </div>

            <button
              disabled={!canSubmit}
              onClick={onSubmitDisposition}
              className={`w-full py-2.5 rounded font-semibold text-sm flex items-center justify-center gap-2 transition-colors ${
                canSubmit
                  ? 'bg-[#3b82f6] hover:bg-[#2563eb] text-white cursor-pointer'
                  : 'bg-[#1e2736] text-[#64748b] cursor-not-allowed'
              }`}
            >
              <ClipboardList className="w-4 h-4" />
              <span>File Official Disposition</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
