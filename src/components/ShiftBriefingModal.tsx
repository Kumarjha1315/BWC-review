import React from 'react';
import { ArrowRight, BookOpen, Shield } from 'lucide-react';
import { CaseDefinition, InstitutionalMetrics } from '../types/bwc';
import { SHIFT_BRIEFING_META, SOP_MANUAL } from '../data/sops';

interface ShiftBriefingModalProps {
  shift: number;
  cases: CaseDefinition[];
  metrics: InstitutionalMetrics;
  completedIds: Set<string>;
  onBeginShift: () => void;
}

export const ShiftBriefingModal: React.FC<ShiftBriefingModalProps> = ({
  shift,
  cases,
  metrics,
  completedIds,
  onBeginShift,
}) => {
  const meta = SHIFT_BRIEFING_META[shift] ?? SHIFT_BRIEFING_META[1];
  const newSops = SOP_MANUAL.filter((s) => s.shiftUnlocked === shift);

  return (
    <div className="min-h-screen bg-[#0b0e14] flex items-center justify-center px-6 py-10">
      <div className="w-full max-w-3xl bg-[#131822] border border-[#263042] rounded-md p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#263042] pb-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 font-mono text-xs text-[#d97706]">
              <Shield className="w-4 h-4" />
              <span>INTERNAL AFFAIRS BRIEFING</span>
              <span>·</span>
              <span>{meta.sopVersion}</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
              {meta.title}
            </h1>
            <p className="text-sm text-[#8b98ad] max-w-xl leading-relaxed">
              {meta.directive}
            </p>
          </div>

          <div className="font-mono text-xs text-right space-y-1 tabular-nums">
            <div className="text-[#8b98ad]">QUOTA TARGET</div>
            <div className="text-xl font-bold text-white">{meta.quotaTarget} Cases</div>
            <div className="text-[#8b98ad]">{meta.shiftMinutes}:00 Shift Window</div>
          </div>
        </div>

        {/* Departmental Meters */}
        <div className="grid grid-cols-3 gap-4 bg-[#0b0e14] border border-[#263042] rounded p-4">
          <MeterBlock label="Supervisor Score" value={metrics.supervisor} goodHigh />
          <MeterBlock label="Public Trust" value={metrics.trust} goodHigh />
          <MeterBlock label="Union Risk" value={metrics.union} goodHigh={false} />
        </div>

        {/* New SOP Updates */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#e6ecf5]">
            <BookOpen className="w-4 h-4 text-[#3b82f6]" />
            <span>New Policy Rules Effective Today ({meta.sopVersion})</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {newSops.map((sop) => (
              <div
                key={sop.code}
                className="bg-[#0b0e14] border border-[#263042] rounded p-3 text-xs space-y-1"
              >
                <div className="flex items-center justify-between font-mono">
                  <span className="text-[#3b82f6] font-semibold">{sop.code}</span>
                  <span className="text-[10px] text-[#8b98ad]">{sop.severity}</span>
                </div>
                <div className="font-semibold text-[#e6ecf5]">{sop.title}</div>
                <p className="text-[#8b98ad] leading-snug">{sop.summary}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Queue Preview */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-[#e6ecf5]">Daily Case Queue</div>
          <div className="divide-y divide-[#263042] border border-[#263042] rounded bg-[#0b0e14]">
            {cases.map((c) => {
              const done = completedIds.has(c.id);
              return (
                <div
                  key={c.id}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-mono text-[#8b98ad] mr-2">{c.caseNumber}</span>
                    <span className="font-medium text-[#e6ecf5]">{c.title}</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[11px] shrink-0">
                    <span className="text-[#8b98ad] uppercase">{c.mode}</span>
                    <span className={done ? 'text-[#16a34a]' : 'text-[#d97706]'}>
                      {done ? 'FILED' : `$${c.quotaPay}`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            onClick={onBeginShift}
            className="px-6 py-2.5 bg-[#3b82f6] hover:bg-[#2563eb] text-white text-sm font-semibold rounded-md flex items-center gap-2 cursor-pointer"
          >
            <span>Open Workstation</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

const MeterBlock: React.FC<{ label: string; value: number; goodHigh: boolean }> = ({
  label,
  value,
  goodHigh,
}) => {
  const color = goodHigh
    ? value >= 65
      ? '#16a34a'
      : value >= 40
      ? '#d97706'
      : '#dc2626'
    : value <= 35
    ? '#16a34a'
    : value <= 68
    ? '#d97706'
    : '#dc2626';

  return (
    <div className="space-y-1.5">
      <div className="flex justify-between text-xs">
        <span className="text-[#8b98ad]">{label}</span>
        <span className="font-mono tabular-nums font-semibold" style={{ color }}>
          {value}%
        </span>
      </div>
      <div className="h-1.5 bg-[#1a2130] rounded overflow-hidden">
        <div
          className="h-full transition-all duration-300"
          style={{ width: `${Math.max(0, Math.min(100, value))}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
};
