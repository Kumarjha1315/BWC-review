import React, { useState } from 'react';
import { BookOpen, X } from 'lucide-react';
import { SOP_MANUAL } from '../data/sops';

interface PolicyManualDrawerProps {
  open: boolean;
  onClose: () => void;
  currentShift: number;
  onCitePolicy?: (code: string) => void;
}

export const PolicyManualDrawer: React.FC<PolicyManualDrawerProps> = ({
  open,
  onClose,
  currentShift,
  onCitePolicy,
}) => {
  const [filterCat, setFilterCat] = useState<string>('ALL');

  if (!open) return null;

  const unlockedRules = SOP_MANUAL.filter((r) => r.shiftUnlocked <= currentShift);
  const categories = ['ALL', 'Custody', 'Audio', 'Reporting', 'Use of Force', 'FOIA', 'Sync'];
  const visible =
    filterCat === 'ALL'
      ? unlockedRules
      : unlockedRules.filter((r) => r.category === filterCat);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60">
      <div className="w-full max-w-md bg-[#131822] border-l border-[#263042] h-full flex flex-col">
        <div className="px-5 py-4 border-b border-[#263042] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#3b82f6]" />
            <h2 className="font-display text-xl font-bold tracking-wide text-white">
              Department Policy Manual
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close policy manual"
            className="p-1.5 text-[#8b98ad] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-[#263042] flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setFilterCat(cat)}
              className={`px-2 py-1 text-[11px] font-medium rounded border cursor-pointer whitespace-nowrap ${
                filterCat === cat
                  ? 'bg-[#3b82f6] border-[#3b82f6] text-white'
                  : 'border-[#263042] text-[#8b98ad] hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {visible.map((rule) => (
            <div
              key={rule.code}
              className="border border-[#263042] bg-[#0b0e14] rounded-md p-3.5 space-y-2"
            >
              <div className="flex items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-xs font-semibold text-[#3b82f6]">
                    {rule.code}
                  </span>
                  <span className="text-sm font-semibold text-[#e6ecf5]">
                    {rule.title}
                  </span>
                </div>
                <span className="text-[11px] font-mono text-[#8b98ad]">
                  Day {rule.shiftUnlocked}
                </span>
              </div>

              <p className="text-xs text-[#cbd5e1] leading-relaxed">{rule.summary}</p>
              <p className="text-xs text-[#8b98ad] leading-relaxed">
                <strong className="text-[#e6ecf5] font-medium">Standard: </strong>
                {rule.requirement}
              </p>
              <p className="text-[11px] font-mono text-[#64748b] bg-[#131822] p-2 rounded border border-[#1e2736]">
                Ex: {rule.example}
              </p>

              <div className="flex items-center justify-between pt-1">
                <span
                  className={`text-[11px] font-mono font-medium ${
                    rule.severity === 'CRITICAL'
                      ? 'text-[#dc2626]'
                      : rule.severity === 'MAJOR'
                      ? 'text-[#d97706]'
                      : 'text-[#16a34a]'
                  }`}
                >
                  {rule.severity} · {rule.category}
                </span>
                {onCitePolicy && (
                  <button
                    onClick={() => {
                      onCitePolicy(rule.code);
                      onClose();
                    }}
                    className="text-xs font-medium text-[#3b82f6] hover:text-[#60a5fa] cursor-pointer"
                  >
                    Cite in Disposition
                  </button>
                )}
              </div>
            </div>
          ))}

          {currentShift < 4 && (
            <p className="text-xs text-[#64748b] text-center pt-2">
              Additional policy amendments unlock in subsequent shifts.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
