import { SopRule } from '../types/bwc';

export const SOP_MANUAL: SopRule[] = [
  // Shift 1 — SOP v1.0 (Intake & Basics)
  {
    code: 'SOP-101',
    shiftUnlocked: 1,
    title: 'Activation & Pre-Event Buffer',
    category: 'Custody',
    summary: 'Cameras must activate at dispatch or initial contact with a minimum 30-second video buffer.',
    requirement: 'Flag any clip whose pre-event buffer is below 30 seconds or activated more than 60 seconds after CAD dispatch without justification.',
    example: 'CAD dispatch 21:14:00, BWC start 21:16:12 with 8s buffer → Request Raw Dump / Flag for IA.',
    severity: 'MAJOR',
  },
  {
    code: 'SOP-102',
    shiftUnlocked: 1,
    title: 'Continuous Audio Integrity',
    category: 'Audio',
    summary: 'Audio recording must remain uninterrupted throughout any investigative contact or enforcement action.',
    requirement: 'Any unexplained mute gap longer than 3 seconds or sudden flatline during active dialogue violates audio integrity.',
    example: 'Officer verbally addresses subject, waveform drops to zero for 9 seconds before cuffing → Audio Gap.',
    severity: 'CRITICAL',
  },
  {
    code: 'SOP-103',
    shiftUnlocked: 1,
    title: 'Report-to-Footage Consistency',
    category: 'Reporting',
    summary: 'Written incident narratives must match observed timestamps, subject actions, and recorded statements.',
    requirement: 'Cross-check officer prose against video frames and transcript. Escalate material contradictions involving force, consent, or timing.',
    example: 'Report claims subject "lunged aggressively"; footage shows hands raised stationary → Flag for IA.',
    severity: 'CRITICAL',
  },
  {
    code: 'SOP-104',
    shiftUnlocked: 1,
    title: 'Chain-of-Custody & Baseline Clearance',
    category: 'Custody',
    summary: 'Files with valid hashes, full buffers, clear audio, and accurate reports are eligible for standard clearance.',
    requirement: 'Select CLEAR only when no audio gap, hash defect, location mismatch, or policy violation exists.',
    example: 'Valid SHA-256 hash, 30s buffer, polite compliant stop, accurate narrative → Clear.',
    severity: 'ADVISORY',
  },

  // Shift 2 — SOP v1.1 (FOIA, Low-Light & Hash Checks)
  {
    code: 'SOP-201',
    shiftUnlocked: 2,
    title: 'Upload Hash Verification',
    category: 'Custody',
    summary: 'Docking hash must match the server SHA-256 digest before video enters evidentiary review.',
    requirement: 'Compare Expected Hash vs. Uploaded Hash during Intake. Any character mismatch marks custody compromised.',
    example: 'Expected ends in 9F4C, uploaded ends in 9F4D → Custody Issue + Request Raw Dump.',
    severity: 'CRITICAL',
  },
  {
    code: 'SOP-202',
    shiftUnlocked: 2,
    title: 'Low-Light Optical Verification',
    category: 'Use of Force',
    summary: 'Reviewers must enhance underexposed night footage before clearing weapon-draw or object-identification claims.',
    requirement: 'Enable Night Boost and Contrast on night/alley clips to verify whether a subject actually held a weapon or an everyday item.',
    example: 'Officer reports "metallic object / pistol"; Night Boost shows a phone or flashlight → Flag for IA.',
    severity: 'CRITICAL',
  },
  {
    code: 'SOP-203',
    shiftUnlocked: 2,
    title: 'FOIA Public Release Redaction',
    category: 'FOIA',
    summary: 'Prior to public disclosure, mask faces of uncharged bystanders, juveniles, visible badges, and license plates.',
    requirement: 'Apply timed bounding-box redactions over every required target region and submit HOLD / REDACT once coverage meets standard.',
    example: 'Bystander minor walks across doorway + parked vehicle plate visible → Mask both, action HOLD / REDACT.',
    severity: 'MAJOR',
  },

  // Shift 3 — SOP v1.2 (Multi-Cam Sync, GPS & Pressure)
  {
    code: 'SOP-301',
    shiftUnlocked: 3,
    title: 'Multi-Camera Clock Alignment',
    category: 'Sync',
    summary: 'Secondary body cameras frequently experience internal clock drift exceeding 1.5 seconds.',
    requirement: 'Use the drift slider to align shared acoustic cues (siren wail, door slam, radio chirp) across Camera A and secondary feeds before ruling.',
    example: 'Door slam occurs at 14.0s on Cam A and 18.5s on Cam B → Shift Cam B by -4.5s.',
    severity: 'MAJOR',
  },
  {
    code: 'SOP-302',
    shiftUnlocked: 3,
    title: 'GPS & CAD Location Verification',
    category: 'Reporting',
    summary: 'Reported incident addresses must corroborate cruiser/officer GPS ping trails during the recording window.',
    requirement: 'Flag discrepancies exceeding two city blocks or indicating an unlogged detour during response.',
    example: 'Report lists 400 Oak St; GPS pings hold steady at 1120 Industrial Ave → Flag for IA.',
    severity: 'MAJOR',
  },
  {
    code: 'SOP-303',
    shiftUnlocked: 3,
    title: 'Supervisor De-Escalation & Interference',
    category: 'Use of Force',
    summary: 'Command staff on scene may not instruct officers to mute microphones or rewrite factual observations.',
    requirement: 'Escalate any verbal order discouraging recording, downplaying force, or altering contemporaneous statements.',
    example: 'Sergeant says "Kill the mic while we talk about the report" → Critical Flag for IA.',
    severity: 'CRITICAL',
  },

  // Shift 4 — SOP v2.0 (IA Tribunal & Obstruction)
  {
    code: 'SOP-401',
    shiftUnlocked: 4,
    title: 'Intentional Camera Obstruction',
    category: 'Custody',
    summary: 'Placing a hand, vest flap, or clipboard over the lens during detention constitutes unlawful obstruction.',
    requirement: 'Differentiate brief accidental jacket brush from deliberate coverage coinciding with verbal threats or physical strikes.',
    example: 'Lens goes black for 7s while thud and shouting register on mic → Flag for IA (SOP-401).',
    severity: 'CRITICAL',
  },
  {
    code: 'SOP-402',
    shiftUnlocked: 4,
    title: 'Compound Tribunal Referral',
    category: 'Reporting',
    summary: 'Cases combining custody tampering, audio suppression, and conflicting force testimony require direct IA tribunal referral.',
    requirement: 'Align all secondary feeds, mark primary violations, verify intake defect, and submit FLAG FOR IA or REQUEST RAW DUMP per primary directive.',
    example: 'Drifted feeds + mute gap + Night Boost disproves weapon claim → Full Tribunal Flag.',
    severity: 'CRITICAL',
  },
];

export const SHIFT_BRIEFING_META: Record<
  number,
  { title: string; sopVersion: string; directive: string; quotaTarget: number; shiftMinutes: number }
> = {
  1: {
    title: 'Day 1 · Intake & Baseline Audit',
    sopVersion: 'SOP v1.0',
    directive:
      'Welcome to the Compliance Desk. Clear your 4-case queue by checking intake metadata, listening for audio gaps, and matching footage against written officer reports.',
    quotaTarget: 4,
    shiftMinutes: 14,
  },
  2: {
    title: 'Day 2 · Hash Integrity & FOIA Queue',
    sopVersion: 'SOP v1.1',
    directive:
      'New mandate in effect: verify SHA-256 hashes at intake, engage Night Boost on low-light reviews, and mask all protected persons/plates on FOIA public release clips.',
    quotaTarget: 4,
    shiftMinutes: 16,
  },
  3: {
    title: 'Day 3 · Multi-Cam Sync & Oversight',
    sopVersion: 'SOP v1.2',
    directive:
      'Clock drift alerts are up across Precinct 4. Align secondary feeds using shared audio cues before submitting rulings, and audit GPS trails for unreported detours.',
    quotaTarget: 4,
    shiftMinutes: 18,
  },
  4: {
    title: 'Day 4 · Internal Affairs Tribunal',
    sopVersion: 'SOP v2.0',
    directive:
      'Final shift under consent-decree scrutiny. Expect obstructed lenses, raw-dump requests, sensitive media FOIA packages, and a multi-cam capstone tribunal.',
    quotaTarget: 4,
    shiftMinutes: 20,
  },
};
