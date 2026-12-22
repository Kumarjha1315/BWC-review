import React from 'react';
import { ArrowRight, CheckCircle2, XCircle } from 'lucide-react';
import { CaseAuditResult, InstitutionalMetrics } from '../types/bwc';
import { formatActionLabel } from '../engine/gradingEngine';

interface CaseAuditModalProps {
  result: CaseAuditResult;
  onContinue: () => void;
  continueLabel: string;
}

export const CaseAuditModal: React.FC<CaseAuditModalProps> = ({
  result,
  onContinue,
  continueLabel,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-2xl bg-[#131822] border border-[#263042] rounded-md p-6 space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 border-b border-[#263042] pb-4">
          <div className="space-y-1">
            <div className="font-mono text-xs text-[#8b98ad]">
              {result.caseNumber} · AUDIT RECORD
            </div>
            <h2 className="font-display text-3xl font-bold text-white">
              {result.title}
            </h2>
          </div>
          <div className="text-right font-mono tabular-nums">
            <div
              className={`text-sm font-bold ${
                result.passed ? 'text-[#16a34a]' : 'text-[#dc2626]'
              }`}
            >
              {result.passed ? 'PASSED' : 'DEFICIENT'}
            </div>
            <div className="text-2xl font-bold text-white">{result.score}%</div>
            <div className="text-xs text-[#8b98ad]">+${result.payEarned}</div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs font-mono bg-[#0b0e14] border border-[#263042] rounded p-3">
          <div>
            <div className="text-[#64748b] text-[10px]">YOUR ACTION</div>
            <div className="text-[#e6ecf5]">{formatActionLabel(result.submittedAction)}</div>
          </div>
          <div>
            <div className="text-[#64748b] text-[10px]">EXPECTED POLICY</div>
            <div className="text-[#3b82f6]">{result.expectedPolicy}</div>
          </div>
          <div>
            <div className="text-[#64748b] text-[10px]">METRIC SHIFTS</div>
            <div className="text-[#e6ecf5] tabular-nums">
              Sup {fmtDelta(result.supervisorDelta)} · Trust {fmtDelta(result.trustDelta)} · Union{' '}
              {fmtDelta(result.unionDelta)}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="space-y-2">
            <div className="font-semibold text-[#16a34a] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>Confirmed Findings</span>
            </div>
            <ul className="space-y-1.5 text-[#cbd5e1]">
              {result.confirmedFindings.length === 0 ? (
                <li className="text-[#64748b]">None confirmed.</li>
              ) : (
                result.confirmedFindings.map((f, i) => (
                  <li key={i} className="bg-[#0b0e14] border border-[#263042] rounded px-2.5 py-1.5">
                    {f}
                  </li>
                ))
              )}
            </ul>
          </div>

          <div className="space-y-2">
            <div className="font-semibold text-[#dc2626] flex items-center gap-1.5">
              <XCircle className="w-4 h-4" />
              <span>Missed Details</span>
            </div>
            <ul className="space-y-1.5 text-[#cbd5e1]">
              {result.missedFindings.length === 0 ? (
                <li className="text-[#16a34a] bg-[#0b0e14] border border-[#263042] rounded px-2.5 py-1.5">
                  Zero missed requirements.
                </li>
              ) : (
                result.missedFindings.map((f, i) => (
                  <li key={i} className="bg-[#0b0e14] border border-[#dc2626]/40 rounded px-2.5 py-1.5">
                    {f}
                  </li>
                ))
              )}
            </ul>
          </div>
        </div>

        <div className="bg-[#0b0e14] border border-[#263042] rounded p-3.5 text-xs space-y-1">
          <div className="font-mono text-[11px] text-[#d97706]">SUPERVISOR DEBRIEF</div>
          <p className="text-[#cbd5e1] leading-relaxed">{result.debrief}</p>
        </div>

        <div className="flex justify-end">
          <button
            onClick={onContinue}
            className="px-5 py-2.5 bg-[#3b82f6] hover:bg-[#2563eb] text-white text-sm font-semibold rounded flex items-center gap-2 cursor-pointer"
          >
            <span>{continueLabel}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

interface EndOfShiftAuditProps {
  shift: number;
  shiftResults: CaseAuditResult[];
  metrics: InstitutionalMetrics;
  totalPay: number;
  onProceed: () => void;
  proceedLabel: string;
}

export const EndOfShiftAuditView: React.FC<EndOfShiftAuditProps> = ({
  shift,
  shiftResults,
  metrics,
  totalPay,
  onProceed,
  proceedLabel,
}) => {
  const avgAccuracy = shiftResults.length
    ? Math.round(shiftResults.reduce((s, r) => s + r.score, 0) / shiftResults.length)
    : 0;
  const shiftPay = shiftResults.reduce((s, r) => s + r.payEarned, 0);
  const overtimeBonus = avgAccuracy >= 80 ? 150 : 0;

  return (
    <div className="min-h-screen bg-[#0b0e14] flex items-center justify-center px-6 py-10">
      <div className="w-full max-w-3xl bg-[#131822] border border-[#263042] rounded-md p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#263042] pb-5">
          <div>
            <div className="font-mono text-xs text-[#16a34a]">END-OF-SHIFT AUDIT · DAY {shift}</div>
            <h1 className="font-display text-4xl font-bold text-white">
              Shift {shift} Complete
            </h1>
          </div>
          <div className="text-right font-mono tabular-nums">
            <div className="text-xs text-[#8b98ad]">SHIFT ACCURACY</div>
            <div className="text-3xl font-bold text-white">{avgAccuracy}%</div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs bg-[#0b0e14] border border-[#263042] rounded p-4 tabular-nums">
          <div>
            <div className="text-[#8b98ad] text-[10px]">BASE PAY</div>
            <div className="text-lg text-white font-semibold">${shiftPay}</div>
          </div>
          <div>
            <div className="text-[#8b98ad] text-[10px]">ACCURACY BONUS</div>
            <div className="text-lg text-[#16a34a] font-semibold">+${overtimeBonus}</div>
          </div>
          <div>
            <div className="text-[#8b98ad] text-[10px]">CAREER TOTAL</div>
            <div className="text-lg text-white font-semibold">${totalPay}</div>
          </div>
          <div>
            <div className="text-[#8b98ad] text-[10px]">EYE-STRAIN</div>
            <div className="text-lg text-[#3b82f6] font-semibold">RESET 100%</div>
          </div>
        </div>

        <div className="border border-[#263042] rounded overflow-hidden divide-y divide-[#263042] bg-[#0b0e14]">
          {shiftResults.map((r) => (
            <div key={r.caseId} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
              <div className="min-w-0">
                <span className="font-mono text-[#8b98ad] mr-2">{r.caseNumber}</span>
                <span className="font-medium text-[#e6ecf5]">{r.title}</span>
              </div>
              <div className="flex items-center gap-4 font-mono tabular-nums shrink-0">
                <span className={r.passed ? 'text-[#16a34a]' : 'text-[#dc2626]'}>
                  {r.score}% · {r.passed ? 'PASS' : 'MISS'}
                </span>
                <span className="text-[#8b98ad]">+${r.payEarned}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-4 text-xs font-mono tabular-nums">
          <div className="bg-[#0b0e14] border border-[#263042] rounded p-3 flex justify-between">
            <span className="text-[#8b98ad]">Supervisor</span>
            <span className="text-white font-semibold">{metrics.supervisor}%</span>
          </div>
          <div className="bg-[#0b0e14] border border-[#263042] rounded p-3 flex justify-between">
            <span className="text-[#8b98ad]">Public Trust</span>
            <span className="text-white font-semibold">{metrics.trust}%</span>
          </div>
          <div className="bg-[#0b0e14] border border-[#263042] rounded p-3 flex justify-between">
            <span className="text-[#8b98ad]">Union Risk</span>
            <span className="text-white font-semibold">{metrics.union}%</span>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            onClick={onProceed}
            className="px-6 py-2.5 bg-[#3b82f6] hover:bg-[#2563eb] text-white text-sm font-semibold rounded flex items-center gap-2 cursor-pointer"
          >
            <span>{proceedLabel}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

function fmtDelta(n: number): string {
  return n >= 0 ? `+${n}` : `${n}`;
}
