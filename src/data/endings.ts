import { EndingDefinition, InstitutionalMetrics } from '../types/bwc';

export const ENDINGS: EndingDefinition[] = [
  {
    id: 'perfect_reformer',
    title: 'Consent-Decree Architect',
    classification: 'COMMENDATION',
    conditionLabel: 'Accuracy ≥ 85% · Public Trust ≥ 72 · Supervisor ≥ 68',
    summary:
      'Your meticulously sourced audits withstood both federal monitor inspection and precinct cross-examination.',
    epilogue:
      'Three weeks after your final shift, the Department appoints you Lead Forensic Auditor overseeing the citywide body-camera modernization program. Multiple wrongful-force reports are overturned solely on the timestamps you preserved.',
  },
  {
    id: 'whistleblower',
    title: 'Independent Oversight Referral',
    classification: 'OVERSIGHT',
    conditionLabel: 'Public Trust ≥ 70 · Union Risk ≥ 75',
    summary:
      'You refused to soften rulings on command interference and weapon-draw contradictions, triggering fierce pushback from the precinct union.',
    epilogue:
      'Your contract with the internal unit ends quietly—until the Civilian Oversight Board cites your archived transcripts verbatim in a public hearing. The city opens an independent review office, and your methodology becomes the new benchmark.',
  },
  {
    id: 'bureaucratic_survivor',
    title: 'Senior Compliance Analyst',
    classification: 'CAREER',
    conditionLabel: 'Balanced departmental metrics across Shift 4',
    summary:
      'You kept queues moving, prevented major litigation, and delivered reliable—if cautious—dispositions under relentless pressure.',
    epilogue:
      'Promoted to Senior Compliance Analyst on the night desk, you train the next wave of reviewers on hash verification and drift calibration. The backlog shrinks, though several thorny files remain sealed in the archive.',
  },
  {
    id: 'union_reassignment',
    title: 'Grievance Arbitration Transfer',
    classification: 'REASSIGNMENT',
    conditionLabel: 'Union Grievance Risk ≥ 90 or Supervisor ≤ 28',
    summary:
      'Too many contested flags and procedural missteps gave the Police Union grounds to freeze your docket pending arbitration.',
    epilogue:
      'Reassigned to records intake in the basement vault, your name appears on a quarterly memo reminding staff to verify timestamp drift before initiating formal IA referrals.',
  },
  {
    id: 'public_fallout',
    title: 'Public Trust Collapse',
    classification: 'SCANDAL',
    conditionLabel: 'Public Trust ≤ 30',
    summary:
      'Unredacted FOIA releases and cleared footage containing missed misconduct eroded municipal credibility past the breaking point.',
    epilogue:
      'After local reporters publish frame-by-frame comparisons showing gaps your desk failed to mark, the Compliance Division is suspended pending a state audit.',
  },
];

export function evaluateEnding(
  metrics: InstitutionalMetrics,
  overallAccuracy: number,
  earlyTrigger?: 'union' | 'trust' | 'supervisor'
): EndingDefinition {
  if (earlyTrigger === 'trust' || metrics.trust <= 30) {
    return ENDINGS.find((e) => e.id === 'public_fallout')!;
  }
  if (earlyTrigger === 'union' || earlyTrigger === 'supervisor' || metrics.union >= 90 || metrics.supervisor <= 28) {
    return ENDINGS.find((e) => e.id === 'union_reassignment')!;
  }
  if (overallAccuracy >= 85 && metrics.trust >= 72 && metrics.supervisor >= 68) {
    return ENDINGS.find((e) => e.id === 'perfect_reformer')!;
  }
  if (metrics.trust >= 70 && metrics.union >= 75) {
    return ENDINGS.find((e) => e.id === 'whistleblower')!;
  }
  return ENDINGS.find((e) => e.id === 'bureaucratic_survivor')!;
}
