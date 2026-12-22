import {
  CaseAuditResult,
  CaseDefinition,
  CaseWorkspaceState,
  RedactionTarget,
} from '../types/bwc';

function boxIoU(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number }
): number {
  const ix1 = Math.max(a.x, b.x);
  const iy1 = Math.max(a.y, b.y);
  const ix2 = Math.min(a.x + a.w, b.x + b.w);
  const iy2 = Math.min(a.y + a.h, b.y + b.h);
  if (ix2 <= ix1 || iy2 <= iy1) return 0;
  const inter = (ix2 - ix1) * (iy2 - iy1);
  const bArea = b.w * b.h;
  // Measure how much of the ground-truth target is covered by the redaction mask
  return bArea > 0 ? inter / bArea : 0;
}

function interpTarget(target: RedactionTarget, t: number) {
  const f = Math.max(
    0,
    Math.min(1, (t - target.startTime) / Math.max(0.01, target.endTime - target.startTime))
  );
  return {
    x: target.startBox.x + (target.endBox.x - target.startBox.x) * f,
    y: target.startBox.y + (target.endBox.y - target.startBox.y) * f,
    w: target.startBox.w + (target.endBox.w - target.startBox.w) * f,
    h: target.startBox.h + (target.endBox.h - target.startBox.h) * f,
  };
}

export function evaluateRedactionCoverage(
  caseDef: CaseDefinition,
  workspace: CaseWorkspaceState
): number {
  const targets = caseDef.cameras.flatMap((cam) =>
    (cam.redactionTargets ?? []).map((t) => ({ camId: cam.id, target: t }))
  );
  if (targets.length === 0) return 1;

  let totalScore = 0;
  let sampleCount = 0;

  for (const { camId, target } of targets) {
    const steps = 6;
    for (let i = 0; i <= steps; i++) {
      const sampleT = target.startTime + ((target.endTime - target.startTime) * i) / steps;
      const gtBox = interpTarget(target, sampleT);
      let bestCov = 0;
      for (const box of workspace.redactions) {
        if (box.cameraId !== camId) continue;
        if (sampleT < box.startTime || sampleT > box.endTime) continue;
        const cov = boxIoU(box, gtBox);
        if (cov > bestCov) bestCov = cov;
      }
      totalScore += Math.min(1, bestCov);
      sampleCount++;
    }
  }

  return sampleCount > 0 ? totalScore / sampleCount : 1;
}

export function evaluateMaxSyncError(
  caseDef: CaseDefinition,
  workspace: CaseWorkspaceState
): number {
  let maxErr = 0;
  for (const cam of caseDef.cameras) {
    if (Math.abs(cam.trueDriftOffsetSec) < 0.01) continue;
    const adj = workspace.driftAdjustments[cam.id] ?? 0;
    const err = Math.abs(cam.trueDriftOffsetSec + adj);
    if (err > maxErr) maxErr = err;
  }
  return maxErr;
}

export function gradeCase(
  caseDef: CaseDefinition,
  workspace: CaseWorkspaceState
): CaseAuditResult {
  const disp = workspace.disposition!;
  const confirmed: string[] = [];
  const missed: string[] = [];
  let earned = 0;
  let possible = 0;

  // 1. Intake admissibility check (15 pts)
  possible += 15;
  if (workspace.intakeVerdict === caseDef.truth.intakeVerdict) {
    earned += 15;
    confirmed.push(`Intake admissibility verified (${caseDef.truth.intakeVerdict === 'ADMISSIBLE' ? 'Admissible' : 'Custody Defect'})`);
  } else {
    missed.push(`Intake verdict mismatch — expected ${caseDef.truth.intakeVerdict === 'ADMISSIBLE' ? 'Admissible' : 'Custody Issue'}`);
  }

  // 2. Primary Action ruling (35 pts)
  possible += 35;
  if (caseDef.truth.acceptableActions.includes(disp.action)) {
    earned += 35;
    confirmed.push(`Disposition action accepted (${formatActionLabel(disp.action)})`);
  } else {
    missed.push(`Disposition action ${formatActionLabel(disp.action)} incorrect — expected ${caseDef.truth.acceptableActions.map(formatActionLabel).join(' or ')}`);
  }

  // 3. Policy Code citation (20 pts)
  possible += 20;
  if (caseDef.truth.acceptablePolicyCodes.includes(disp.policyCode)) {
    earned += 20;
    confirmed.push(`Correct policy cited (${disp.policyCode})`);
  } else {
    missed.push(`Policy code ${disp.policyCode} off-target — primary code is ${caseDef.truth.primaryPolicyCode}`);
  }

  // 4. Audio Status check (10 pts)
  possible += 10;
  if (disp.audioStatus === caseDef.truth.audioStatus) {
    earned += 10;
    confirmed.push(`Audio integrity accurately logged (${disp.audioStatus.replace('_', ' ')})`);
  } else {
    missed.push(`Audio status missed — expected ${caseDef.truth.audioStatus.replace('_', ' ')}`);
  }

  // 5. Key Timestamp accuracy (10 pts)
  possible += 10;
  const tsDiff = Math.abs(disp.timestampSec - caseDef.truth.keyTimestampSec);
  if (tsDiff <= caseDef.truth.keyTimestampToleranceSec) {
    earned += 10;
    confirmed.push(`Key event timestamp anchored (${disp.timestampSec.toFixed(1)}s)`);
  } else {
    missed.push(`Timestamp ${disp.timestampSec.toFixed(1)}s missed target window (~${caseDef.truth.keyTimestampSec.toFixed(1)}s)`);
  }

  // 6. Evidence Marker bonus/check (10 pts)
  possible += 10;
  if (caseDef.anomalies.length === 0) {
    if (workspace.markers.length === 0) {
      earned += 10;
      confirmed.push('Properly kept clean stop free of false violation markers');
    } else {
      earned += 4;
      missed.push('Added unnecessary violation markers on a clean baseline stop');
    }
  } else {
    const hitAnomaly = caseDef.anomalies.some((a) =>
      workspace.markers.some((m) => Math.abs(m.t - a.timestampSec) <= 7.0)
    );
    if (hitAnomaly) {
      earned += 10;
      confirmed.push('Timestamped evidence marker placed near primary anomaly');
    } else {
      missed.push(`No evidence marker placed near ${caseDef.anomalies[0].timestampSec.toFixed(1)}s (${caseDef.anomalies[0].title})`);
    }
  }

  // 7. Multi-cam Sync Alignment (if required)
  let syncErrorSec: number | undefined;
  if (caseDef.truth.requiresSyncAlignment) {
    possible += 20;
    syncErrorSec = evaluateMaxSyncError(caseDef, workspace);
    const tol = caseDef.truth.syncToleranceSec ?? 1.2;
    if (syncErrorSec <= tol) {
      earned += 20;
      confirmed.push(`Multi-cam drift aligned within ${syncErrorSec.toFixed(1)}s tolerance`);
    } else {
      missed.push(`Secondary camera clock remained misaligned by ${syncErrorSec.toFixed(1)}s (tolerance ±${tol.toFixed(1)}s)`);
    }
  }

  // 8. FOIA Redaction Coverage (if required)
  let redactionCoverage: number | undefined;
  if (caseDef.truth.requiresRedaction) {
    possible += 25;
    redactionCoverage = evaluateRedactionCoverage(caseDef, workspace);
    const minCov = caseDef.truth.minRedactionCoverage ?? 0.42;
    const pct = Math.round(redactionCoverage * 100);
    if (redactionCoverage >= minCov) {
      earned += 25;
      confirmed.push(`FOIA redaction coverage passed (${pct}% target area masked)`);
    } else {
      const partial = Math.round((redactionCoverage / minCov) * 12);
      earned += partial;
      missed.push(`FOIA redaction coverage insufficient (${pct}%, need ≥${Math.round(minCov * 100)}%)`);
    }
  }

  const score = Math.round((earned / Math.max(1, possible)) * 100);
  const passed = score >= 62;
  const impact = passed ? caseDef.metricImpactOnCorrect : caseDef.metricImpactOnWrong;
  const payEarned = passed
    ? Math.round(caseDef.quotaPay * (0.85 + (score / 100) * 0.25))
    : Math.round(caseDef.quotaPay * 0.35);

  return {
    caseId: caseDef.id,
    caseNumber: caseDef.caseNumber,
    title: caseDef.title,
    shift: caseDef.shift,
    passed,
    score,
    payEarned,
    confirmedFindings: confirmed,
    missedFindings: missed,
    syncErrorSec,
    redactionCoverage,
    submittedAction: disp.action,
    expectedActions: caseDef.truth.acceptableActions,
    submittedPolicy: disp.policyCode,
    expectedPolicy: caseDef.truth.primaryPolicyCode,
    supervisorDelta: impact.supervisor,
    trustDelta: impact.trust,
    unionDelta: impact.union,
    debrief: caseDef.supervisorDebrief,
    completedAt: new Date().toISOString(),
  };
}

export function formatActionLabel(action: string): string {
  switch (action) {
    case 'CLEAR':
      return 'CLEAR';
    case 'FLAG_IA':
      return 'FLAG FOR IA';
    case 'REQUEST_RAW_DUMP':
      return 'REQUEST RAW DUMP';
    case 'HOLD_REDACT':
      return 'HOLD / REDACT';
    default:
      return action;
  }
}
