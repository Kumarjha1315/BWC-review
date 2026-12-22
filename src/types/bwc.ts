export type ScreenState =
  | 'TITLE'
  | 'BRIEFING'
  | 'WORKSTATION'
  | 'SHIFT_AUDIT'
  | 'ENDING'
  | 'ARCHIVE';

export type InspectorTab =
  | 'intake'
  | 'report'
  | 'transcript'
  | 'markers'
  | 'disposition';

export type MarkerType =
  | 'WEAPON_DRAWN'
  | 'AUDIO_GAP'
  | 'CONTRADICTION'
  | 'POLICY_VIOLATION'
  | 'REDACTION_NEEDED';

export type DispositionAction =
  | 'CLEAR'
  | 'FLAG_IA'
  | 'REQUEST_RAW_DUMP'
  | 'HOLD_REDACT';

export type AudioStatus =
  | 'NOMINAL'
  | 'MUTE_GAP'
  | 'OBSTRUCTED'
  | 'DESYNCED'
  | 'CORRUPTED';

export type ConfidenceLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export type IntakeVerdict = 'ADMISSIBLE' | 'CUSTODY_ISSUE';

export type CaseMode =
  | 'standard'
  | 'multicam'
  | 'foia'
  | 'custody'
  | 'finale';

export type EnvironmentPreset =
  | 'traffic_stop'
  | 'apartment_hallway'
  | 'storefront_alley'
  | 'convenience_store'
  | 'parking_garage'
  | 'crosswalk'
  | 'precinct_intake'
  | 'residential_porch';

export type RedactionCategory = 'FACE' | 'BADGE' | 'MINOR' | 'LICENSE_PLATE';

export interface SopRule {
  code: string;
  shiftUnlocked: number;
  title: string;
  category: 'Custody' | 'Audio' | 'Use of Force' | 'Sync' | 'FOIA' | 'Reporting';
  summary: string;
  requirement: string;
  example: string;
  severity: 'ADVISORY' | 'MAJOR' | 'CRITICAL';
}

export interface SceneActorKeyframe {
  t: number; // seconds
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  scale: number;
  pose: 'standing' | 'hands_up' | 'reaching' | 'walking' | 'crouching' | 'turning';
  holding?: 'none' | 'phone' | 'wallet' | 'flashlight' | 'weapon' | 'bag';
  hiddenInDark?: boolean; // only clear with Night Boost
}

export interface SceneActor {
  id: string;
  label: string;
  role: 'civilian' | 'minor' | 'officer' | 'suspect' | 'witness';
  jacketColor: string;
  hasBadge?: boolean;
  keyframes: SceneActorKeyframe[];
}

export interface AudioEvent {
  t: number;
  duration: number;
  type: 'speech' | 'radio' | 'siren' | 'door_slam' | 'mute_gap' | 'static' | 'beep' | 'shouting' | 'thud';
  intensity: number; // 0..1
  label?: string;
}

export interface RedactionTarget {
  id: string;
  category: RedactionCategory;
  label: string;
  startTime: number;
  endTime: number;
  // normalized box center/size at startTime & endTime (linearly interpolated)
  startBox: { x: number; y: number; w: number; h: number };
  endBox: { x: number; y: number; w: number; h: number };
}

export interface CameraFeed {
  id: string;
  label: string;
  officerName: string;
  badgeNumber: string;
  cameraId: string;
  expectedHash: string;
  uploadedHash: string;
  batteryStart: number;
  batteryEnd: number;
  preEventBufferSec: number;
  trueDriftOffsetSec: number; // seconds this cam is drifted relative to Cam A (0 for primary)
  syncCueTimeSec?: number; // canonical shared event time
  syncCueLabel?: string; // e.g., "Cruiser Siren Peak"
  environment: EnvironmentPreset;
  lighting: 'day' | 'dusk' | 'night' | 'fluorescent';
  hasRain?: boolean;
  obstructionWindow?: { start: number; end: number; reason: string };
  plateText?: string; // visible license plate in scene
  platePos?: { x: number; y: number };
  actors: SceneActor[];
  audioEvents: AudioEvent[];
  waveformSeed: number;
  redactionTargets?: RedactionTarget[];
  cameraSwayIntensity?: number;
  lowLightClueNote?: string;
}

export interface TranscriptLine {
  id: string;
  t: number;
  cameraId: string;
  speaker: string;
  text: string;
  flaggedClue?: string;
  muted?: boolean;
}

export interface GpsPing {
  t: number;
  lat: number;
  lng: number;
  locationLabel: string;
  discrepancy?: boolean;
}

export interface CaseAnomaly {
  id: string;
  title: string;
  description: string;
  timestampSec: number;
  cameraId: string;
  markerType: MarkerType;
  policyCode: string;
  weight: number; // scoring weight
  requiresNightBoost?: boolean;
  requiresContrast?: boolean;
  requiresZoom?: boolean;
}

export interface CaseDefinition {
  id: string;
  caseNumber: string;
  shift: number;
  orderInShift: number;
  title: string;
  shortDesc: string;
  mode: CaseMode;
  durationSec: number;
  incidentDate: string;
  cadDispatchTime: string;
  bwcActivationTime: string;
  locationSummary: string;
  priority: 'ROUTINE' | 'ELEVATED' | 'CRITICAL';
  quotaPay: number;
  cameras: CameraFeed[];
  transcript: TranscriptLine[];
  officerReport: string;
  reportedLocation: string;
  gpsTrail: GpsPing[];
  anomalies: CaseAnomaly[];
  truth: {
    intakeVerdict: IntakeVerdict;
    acceptableActions: DispositionAction[];
    primaryPolicyCode: string;
    acceptablePolicyCodes: string[];
    audioStatus: AudioStatus;
    keyTimestampSec: number;
    keyTimestampToleranceSec: number;
    requiresSyncAlignment?: boolean;
    syncToleranceSec?: number;
    requiresRedaction?: boolean;
    minRedactionCoverage?: number; // 0..1
  };
  metricImpactOnCorrect: { supervisor: number; trust: number; union: number };
  metricImpactOnWrong: { supervisor: number; trust: number; union: number };
  supervisorDebrief: string;
}

export interface EvidenceMarker {
  id: string;
  t: number;
  cameraId: string;
  type: MarkerType;
  note: string;
}

export interface RedactionBox {
  id: string;
  cameraId: string;
  category: RedactionCategory;
  startTime: number;
  endTime: number;
  x: number; // normalized 0..1 left
  y: number; // normalized 0..1 top
  w: number; // normalized 0..1 width
  h: number; // normalized 0..1 height
}

export interface DispositionSubmission {
  timestampSec: number;
  policyCode: string;
  audioStatus: AudioStatus;
  confidence: ConfidenceLevel;
  action: DispositionAction;
  notes: string;
}

export interface CaseWorkspaceState {
  caseId: string;
  intakeVerdict: IntakeVerdict | null;
  markers: EvidenceMarker[];
  driftAdjustments: Record<string, number>; // cameraId -> manual offset seconds
  redactions: RedactionBox[];
  disposition: DispositionSubmission | null;
}

export interface CaseAuditResult {
  caseId: string;
  caseNumber: string;
  title: string;
  shift: number;
  passed: boolean;
  score: number; // 0..100
  payEarned: number;
  confirmedFindings: string[];
  missedFindings: string[];
  syncErrorSec?: number;
  redactionCoverage?: number;
  submittedAction: DispositionAction;
  expectedActions: DispositionAction[];
  submittedPolicy: string;
  expectedPolicy: string;
  supervisorDelta: number;
  trustDelta: number;
  unionDelta: number;
  debrief: string;
  completedAt: string;
}

export interface InstitutionalMetrics {
  supervisor: number; // 0..100
  trust: number; // 0..100
  union: number; // 0..100 (higher = more grievance risk!)
}

export interface EndingDefinition {
  id: string;
  title: string;
  classification: 'COMMENDATION' | 'CAREER' | 'REASSIGNMENT' | 'SCANDAL' | 'OVERSIGHT';
  summary: string;
  epilogue: string;
  conditionLabel: string;
}

export interface CareerArchiveEntry {
  runId: string;
  completedAt: string;
  endingId: string;
  endingTitle: string;
  shiftsCompleted: number;
  casesReviewed: number;
  overallAccuracy: number;
  totalPay: number;
  finalMetrics: InstitutionalMetrics;
}

export interface AppSettings {
  muted: boolean;
  volume: number;
  highContrast: boolean;
  reducedMotion: boolean;
}

export interface SaveState {
  version: number;
  hasActiveCareer: boolean;
  currentShift: number; // 1..4
  metrics: InstitutionalMetrics;
  focus: number; // 0..100
  totalPay: number;
  completedCases: Record<string, CaseAuditResult>;
  shiftStartTimestamps: Record<number, number>;
  shiftBacklog: number;
  unlockedEndings: string[];
  archive: CareerArchiveEntry[];
  settings: AppSettings;
}
