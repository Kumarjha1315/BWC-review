import React from 'react';
import { Archive, ArrowLeft, Award, RotateCcw } from 'lucide-react';
import { ENDINGS } from '../data/endings';
import { EndingDefinition, SaveState } from '../types/bwc';

interface EndingViewProps {
  ending: EndingDefinition;
  overallAccuracy: number;
  totalPay: number;
  casesReviewed: number;
  onStartNew: () => void;
  onOpenArchive: () => void;
}

export const EndingView: React.FC<EndingViewProps> = ({
  ending,
  overallAccuracy,
  totalPay,
  casesReviewed,
  onStartNew,
  onOpenArchive,
}) => {
  const accent =
    ending.classification === 'COMMENDATION'
      ? '#16a34a'
      : ending.classification === 'SCANDAL' || ending.classification === 'REASSIGNMENT'
      ? '#dc2626'
      : '#d97706';

  return (
    <div className="min-h-screen bg-[#0b0e14] flex items-center justify-center px-6 py-10">
      <div className="w-full max-w-2xl bg-[#131822] border border-[#263042] rounded-md p-6 sm:p-8 space-y-6">
        <div className="space-y-2 border-b border-[#263042] pb-5">
          <div className="flex items-center gap-2 font-mono text-xs" style={{ color: accent }}>
            <Award className="w-4 h-4" />
            <span>{ending.classification} · ENDING RECORDED</span>
          </div>
          <h1 className="font-display text-4xl sm:text-5xl font-bold text-white">
            {ending.title}
          </h1>
          <p className="text-sm text-[#e6ecf5] leading-relaxed">{ending.summary}</p>
        </div>

        <p className="text-sm text-[#8b98ad] leading-relaxed bg-[#0b0e14] border border-[#263042] rounded p-4">
          {ending.epilogue}
        </p>

        <div className="grid grid-cols-3 gap-3 font-mono text-xs tabular-nums bg-[#0b0e14] border border-[#263042] rounded p-4">
          <div>
            <div className="text-[#8b98ad] text-[10px]">CASES REVIEWED</div>
            <div className="text-xl font-bold text-white">{casesReviewed} / 16</div>
          </div>
          <div>
            <div className="text-[#8b98ad] text-[10px]">CAREER ACCURACY</div>
            <div className="text-xl font-bold text-white">{overallAccuracy}%</div>
          </div>
          <div>
            <div className="text-[#8b98ad] text-[10px]">TOTAL PAY</div>
            <div className="text-xl font-bold text-[#16a34a]">${totalPay}</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            onClick={onOpenArchive}
            className="px-5 py-2.5 border border-[#263042] hover:bg-[#1a2130] text-[#e6ecf5] text-sm font-medium rounded flex items-center gap-2 cursor-pointer"
          >
            <Archive className="w-4 h-4" />
            <span>View Career Archive</span>
          </button>
          <button
            onClick={onStartNew}
            className="px-6 py-2.5 bg-[#3b82f6] hover:bg-[#2563eb] text-white text-sm font-semibold rounded flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Start New Career</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface CareerArchiveViewProps {
  save: SaveState;
  onBack: () => void;
}

export const CareerArchiveView: React.FC<CareerArchiveViewProps> = ({ save, onBack }) => {
  return (
    <div className="min-h-screen bg-[#0b0e14] px-6 py-10">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="flex items-center justify-between border-b border-[#263042] pb-4">
          <div>
            <div className="font-mono text-xs text-[#8b98ad]">INTERNAL AFFAIRS PERSONNEL RECORD</div>
            <h1 className="font-display text-4xl font-bold text-white">Career Archive</h1>
          </div>
          <button
            onClick={onBack}
            className="px-4 py-2 border border-[#263042] hover:bg-[#131822] text-sm text-[#e6ecf5] rounded flex items-center gap-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
        </div>

        {/* Endings Grid */}
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#e6ecf5]">Institutional Endings</span>
            <span className="font-mono text-[#8b98ad]">
              {save.unlockedEndings.length} / {ENDINGS.length} Unlocked
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {ENDINGS.map((end) => {
              const unlocked = save.unlockedEndings.includes(end.id);
              return (
                <div
                  key={end.id}
                  className={`border rounded-md p-4 space-y-1.5 ${
                    unlocked
                      ? 'bg-[#131822] border-[#3b82f6]/60'
                      : 'bg-[#0b0e14] border-[#263042] opacity-70'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className={unlocked ? 'text-[#16a34a]' : 'text-[#64748b]'}>
                      {unlocked ? 'UNLOCKED' : 'LOCKED'}
                    </span>
                    <span className="text-[#8b98ad]">{end.classification}</span>
                  </div>
                  <div className="font-display text-xl font-bold text-white">
                    {unlocked ? end.title : 'Classified Outcome'}
                  </div>
                  <p className="text-xs text-[#8b98ad]">
                    {unlocked ? end.summary : `Requirement: ${end.conditionLabel}`}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Completed Runs History */}
        <div className="space-y-3">
          <div className="text-xs font-semibold text-[#e6ecf5]">Completed Service Runs</div>
          {save.archive.length === 0 ? (
            <div className="border border-dashed border-[#263042] rounded-md p-8 text-center text-xs text-[#64748b]">
              No completed runs archived yet. Finish Shift 4 to record your first official evaluation.
            </div>
          ) : (
            <div className="border border-[#263042] rounded-md divide-y divide-[#263042] bg-[#131822]">
              {save.archive.map((run) => (
                <div
                  key={run.runId}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-white">{run.endingTitle}</div>
                    <div className="font-mono text-[11px] text-[#8b98ad]">
                      {new Date(run.completedAt).toLocaleDateString()} · {run.casesReviewed} cases ·{' '}
                      {run.shiftsCompleted} shifts
                    </div>
                  </div>
                  <div className="font-mono tabular-nums text-right">
                    <div className="text-[#e6ecf5]">{run.overallAccuracy}% acc · ${run.totalPay}</div>
                    <div className="text-[11px] text-[#8b98ad]">
                      Sup {run.finalMetrics.supervisor} · Trust {run.finalMetrics.trust} · Union{' '}
                      {run.finalMetrics.union}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
