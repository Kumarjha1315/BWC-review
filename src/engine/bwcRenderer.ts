import {
  CameraFeed,
  CaseDefinition,
  RedactionBox,
  SceneActor,
  SceneActorKeyframe,
} from '../types/bwc';

export interface RenderOptions {
  caseDef: CaseDefinition;
  camera: CameraFeed;
  masterTime: number;
  manualDriftOffsetSec: number;
  nightBoost: boolean;
  contrastBoost: boolean;
  zoom: boolean;
  panX: number; // 0..1
  panY: number; // 0..1
  focusLevel: number; // 0..100
  redactions: RedactionBox[];
  showRedactionTargetsPreview?: boolean;
  isPlaying: boolean;
  reducedMotion: boolean;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function interpolateActor(actor: SceneActor, t: number): SceneActorKeyframe {
  const kfs = actor.keyframes;
  if (kfs.length === 0) {
    return { t, x: 0.5, y: 0.56, scale: 1, pose: 'standing' };
  }
  if (t <= kfs[0].t) return kfs[0];
  if (t >= kfs[kfs.length - 1].t) return kfs[kfs.length - 1];
  for (let i = 0; i < kfs.length - 1; i++) {
    const a = kfs[i];
    const b = kfs[i + 1];
    if (t >= a.t && t <= b.t) {
      const f = (t - a.t) / Math.max(0.001, b.t - a.t);
      return {
        t,
        x: lerp(a.x, b.x, f),
        y: lerp(a.y, b.y, f),
        scale: lerp(a.scale, b.scale, f),
        pose: f < 0.5 ? a.pose : b.pose,
        holding: f < 0.5 ? a.holding : b.holding,
        hiddenInDark: f < 0.5 ? a.hiddenInDark : b.hiddenInDark,
      };
    }
  }
  return kfs[kfs.length - 1];
}

function formatClock(baseTimeStr: string, elapsedSec: number): string {
  const parts = baseTimeStr.split(':').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return baseTimeStr;
  const totalSec = parts[0] * 3600 + parts[1] * 60 + parts[2] + elapsedSec;
  const h = Math.floor((totalSec / 3600) % 24);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = Math.floor(totalSec % 60);
  const ms = Math.floor((totalSec - Math.floor(totalSec)) * 10);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${ms}`;
}

export function renderBwcFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  opts: RenderOptions
) {
  const {
    caseDef,
    camera,
    masterTime,
    manualDriftOffsetSec,
    nightBoost,
    contrastBoost,
    zoom,
    panX,
    panY,
    focusLevel,
    redactions,
    reducedMotion,
  } = opts;

  // Adjusted camera time:
  // camRawTime is where this camera's footage aligns relative to masterTime.
  // If camera has trueDriftOffsetSec = +4.0, its clock runs 4s ahead, so player sets manualDriftOffsetSec = -4.0.
  const camTime = Math.max(
    0,
    Math.min(caseDef.durationSec, masterTime + camera.trueDriftOffsetSec + manualDriftOffsetSec)
  );

  // Subtle body-cam sway
  const swayAmp = reducedMotion ? 0 : (camera.cameraSwayIntensity ?? 0.5) * 4.5;
  const swayX = Math.sin(camTime * 1.9 + camera.waveformSeed) * swayAmp;
  const swayY = Math.cos(camTime * 2.8 + camera.waveformSeed * 0.3) * (swayAmp * 0.65);

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // Apply optical filter pipeline
  const filters: string[] = [];
  if (nightBoost) {
    filters.push('brightness(1.85)', 'contrast(1.22)', 'saturate(0.35)', 'hue-rotate(65deg)');
  }
  if (contrastBoost) {
    filters.push('contrast(1.42)', 'brightness(1.06)');
  }
  if (focusLevel < 65) {
    const blurPx = ((65 - focusLevel) / 65) * 2.2;
    filters.push(`blur(${blurPx.toFixed(2)}px)`);
  }
  ctx.filter = filters.length > 0 ? filters.join(' ') : 'none';

  // Apply zoom + cursor-tracking pan + subtle body sway
  ctx.save();
  if (zoom) {
    const scale = 1.5;
    const tx = -(panX * (scale - 1) * width) + swayX;
    const ty = -(panY * (scale - 1) * height) + swayY;
    ctx.translate(tx, ty);
    ctx.scale(scale, scale);
  } else {
    ctx.translate(swayX, swayY);
  }

  // 1. Background Environment
  drawEnvironment(ctx, width, height, camera, camTime);

  // 2. Cruiser Strobe Reflections (for night/traffic/crosswalk scenes)
  if (
    camera.lighting === 'night' ||
    camera.environment === 'traffic_stop' ||
    camera.environment === 'crosswalk'
  ) {
    const strobe = Math.sin(camTime * 8.5);
    const isRed = strobe > 0;
    const grad = ctx.createRadialGradient(
      isRed ? width * 0.14 : width * 0.86,
      height * 0.16,
      10,
      isRed ? width * 0.14 : width * 0.86,
      height * 0.16,
      width * 0.45
    );
    grad.addColorStop(0, isRed ? 'rgba(220,38,38,0.22)' : 'rgba(59,130,246,0.24)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  // 3. License plate (if present)
  if (camera.plateText && camera.platePos) {
    const px = camera.platePos.x * width;
    const py = camera.platePos.y * height;
    ctx.save();
    ctx.fillStyle = '#dde5ed';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    const pw = width * 0.105;
    const ph = height * 0.056;
    ctx.fillRect(px - pw / 2, py - ph / 2, pw, ph);
    ctx.strokeRect(px - pw / 2, py - ph / 2, pw, ph);
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(px - pw / 2, py - ph / 2, pw, ph * 0.22);
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 ${Math.round(height * 0.03)}px "IBM Plex Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(camera.plateText, px, py + ph * 0.1);
    ctx.restore();
  }

  // 4. Actors / Subjects
  for (const actor of camera.actors) {
    const kf = interpolateActor(actor, camTime);
    drawActor(ctx, width, height, actor, kf, camera.lighting, nightBoost, camTime);
  }

  // 5. Rain streaks
  if (camera.hasRain) {
    ctx.save();
    ctx.strokeStyle = 'rgba(210, 225, 245, 0.22)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 65; i++) {
      const rx = ((i * 97 + camTime * 220) % (width + 80)) - 40;
      const ry = ((i * 61 + camTime * 540) % (height + 80)) - 40;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 8, ry + 26);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 6. Intentional Night darkness vignette (lifted by Night Boost)
  if (camera.lighting === 'night' && !nightBoost) {
    const darkGrad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.52,
      width * 0.08,
      width * 0.5,
      height * 0.5,
      width * 0.6
    );
    darkGrad.addColorStop(0, 'rgba(6,8,14,0.08)');
    darkGrad.addColorStop(0.65, 'rgba(4,6,12,0.52)');
    darkGrad.addColorStop(1, 'rgba(2,4,8,0.88)');
    ctx.fillStyle = darkGrad;
    ctx.fillRect(0, 0, width, height);
  }

  // 7. Camera Obstruction Window (SOP-401)
  if (
    camera.obstructionWindow &&
    camTime >= camera.obstructionWindow.start &&
    camTime <= camera.obstructionWindow.end
  ) {
    ctx.save();
    ctx.fillStyle = 'rgba(5, 6, 8, 0.96)';
    ctx.fillRect(0, 0, width, height);
    // Faint fabric texture folds
    ctx.strokeStyle = 'rgba(30, 38, 52, 0.55)';
    ctx.lineWidth = 14;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(0, height * (0.1 + i * 0.16) + Math.sin(camTime * 9 + i) * 14);
      ctx.lineTo(width, height * (0.18 + i * 0.15) - Math.cos(camTime * 7 + i) * 12);
      ctx.stroke();
    }
    ctx.fillStyle = '#dc2626';
    ctx.font = `600 ${Math.round(height * 0.036)}px "IBM Plex Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.fillText('LENS OBSTRUCTED', width * 0.5, height * 0.48);
    ctx.fillStyle = '#94a3b8';
    ctx.font = `400 ${Math.round(height * 0.024)}px "IBM Plex Mono", monospace`;
    ctx.fillText('AUDIO CHANNEL REMAINS ACTIVE', width * 0.5, height * 0.54);
    ctx.restore();
  }

  ctx.restore(); // end zoom/sway
  ctx.filter = 'none';

  // 8. Live FOIA Redaction Masks (unblurred, authoritative blackout overlay)
  for (const box of redactions) {
    if (box.cameraId !== camera.id) continue;
    if (masterTime < box.startTime || masterTime > box.endTime) continue;
    const bx = box.x * width;
    const by = box.y * height;
    const bw = box.w * width;
    const bh = box.h * height;
    ctx.save();
    ctx.fillStyle = '#090b10';
    ctx.fillRect(bx, by, bw, bh);
    // Subtle diagonal hatch to signal redaction block
    ctx.strokeStyle = 'rgba(217,119,6,0.45)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, by, bw, bh);
    ctx.fillStyle = '#f59e0b';
    ctx.font = `600 ${Math.max(10, Math.round(height * 0.02))}px "IBM Plex Mono", monospace`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`REDACTED · ${box.category}`, bx + 5, by + 4);
    ctx.restore();
  }

  // 9. Fisheye lens vignette + subtle scanlines
  const vig = ctx.createRadialGradient(
    width / 2,
    height / 2,
    width * 0.34,
    width / 2,
    height / 2,
    width * 0.72
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.58)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);

  // Subtle horizontal scanlines
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  for (let y = 0; y < height; y += 4) {
    ctx.fillRect(0, y, width, 1);
  }

  // 10. Authentic BWC Top & Bottom HUD Overlay
  drawBwcHud(ctx, width, height, caseDef, camera, camTime, manualDriftOffsetSec, nightBoost, contrastBoost, zoom);

  ctx.restore();
}

function drawEnvironment(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  camera: CameraFeed,
  t: number
) {
  const skyColors = {
    day: ['#6b859e', '#99b0c2'],
    dusk: ['#24304a', '#594a5f'],
    night: ['#070b14', '#131d2e'],
    fluorescent: ['#1c2430', '#2b3648'],
  }[camera.lighting];

  const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.56);
  skyGrad.addColorStop(0, skyColors[0]);
  skyGrad.addColorStop(1, skyColors[1]);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  switch (camera.environment) {
    case 'traffic_stop': {
      // Asphalt road
      ctx.fillStyle = camera.lighting === 'day' ? '#363c46' : '#12161e';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.52);
      ctx.lineTo(w, h * 0.52);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // Road lane markings
      ctx.strokeStyle = camera.lighting === 'day' ? '#cbd5e1' : '#475569';
      ctx.lineWidth = 4;
      ctx.setLineDash([28, 22]);
      ctx.beginPath();
      ctx.moveTo(w * 0.16, h * 0.96);
      ctx.lineTo(w * 0.48, h * 0.52);
      ctx.stroke();
      ctx.setLineDash([]);

      // Distant city skyline
      drawBuildings(ctx, w, h, camera.lighting === 'day' ? '#4f5d6b' : '#0a0f18', 0.52);

      // Parked sedan rear profile (right side)
      const cx = w * 0.65;
      const cy = h * 0.62;
      ctx.fillStyle = camera.lighting === 'day' ? '#2c3e50' : '#161f2b';
      ctx.fillRect(cx - w * 0.16, cy - h * 0.12, w * 0.32, h * 0.22);
      ctx.fillStyle = camera.lighting === 'day' ? '#5c6f82' : '#1f2b3a';
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.12, cy - h * 0.12);
      ctx.lineTo(cx - w * 0.09, cy - h * 0.22);
      ctx.lineTo(cx + w * 0.09, cy - h * 0.22);
      ctx.lineTo(cx + w * 0.12, cy - h * 0.12);
      ctx.closePath();
      ctx.fill();
      // Taillights
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(cx - w * 0.15, cy - h * 0.06, w * 0.045, h * 0.032);
      ctx.fillRect(cx + w * 0.105, cy - h * 0.06, w * 0.045, h * 0.032);
      break;
    }

    case 'storefront_alley': {
      // Narrow brick walls flanking center vanishing point
      const wallL = camera.lighting === 'night' ? '#141922' : '#322b2e';
      const wallR = camera.lighting === 'night' ? '#11161f' : '#2a2426';
      ctx.fillStyle = wallL;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w * 0.32, h * 0.28);
      ctx.lineTo(w * 0.32, h * 0.65);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = wallR;
      ctx.beginPath();
      ctx.moveTo(w, 0);
      ctx.lineTo(w * 0.68, h * 0.28);
      ctx.lineTo(w * 0.68, h * 0.65);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Alley ground
      ctx.fillStyle = camera.lighting === 'night' ? '#0c1016' : '#282d35';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(w * 0.32, h * 0.65);
      ctx.lineTo(w * 0.68, h * 0.65);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Dumpster silhouette on left
      ctx.fillStyle = camera.lighting === 'night' ? '#192229' : '#2b4a3f';
      ctx.fillRect(w * 0.14, h * 0.56, w * 0.19, h * 0.16);

      // Single alley sodium vapor lamp far back
      const lamp = ctx.createRadialGradient(w * 0.5, h * 0.25, 2, w * 0.5, h * 0.25, w * 0.22);
      lamp.addColorStop(0, 'rgba(245, 188, 92, 0.55)');
      lamp.addColorStop(1, 'rgba(245, 188, 92, 0)');
      ctx.fillStyle = lamp;
      ctx.fillRect(0, 0, w, h);
      break;
    }

    case 'apartment_hallway': {
      // Interior corridor perspective
      ctx.fillStyle = camera.lighting === 'night' ? '#161b24' : '#3a4250';
      ctx.fillRect(0, 0, w, h);
      // Ceiling
      ctx.fillStyle = camera.lighting === 'night' ? '#10141c' : '#525d6e';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w * 0.72, h * 0.28);
      ctx.lineTo(w * 0.28, h * 0.28);
      ctx.closePath();
      ctx.fill();
      // Floor
      ctx.fillStyle = camera.lighting === 'night' ? '#0d1118' : '#252c36';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(w, h);
      ctx.lineTo(w * 0.72, h * 0.68);
      ctx.lineTo(w * 0.28, h * 0.68);
      ctx.closePath();
      ctx.fill();
      // Doors
      ctx.fillStyle = camera.lighting === 'night' ? '#1d1917' : '#543c2c';
      ctx.fillRect(w * 0.14, h * 0.28, w * 0.09, h * 0.45);
      ctx.fillRect(w * 0.77, h * 0.28, w * 0.09, h * 0.45);
      // Fluorescent tube lights
      ctx.fillStyle = camera.lighting === 'night' ? 'rgba(180,200,220,0.35)' : 'rgba(240,248,255,0.85)';
      ctx.fillRect(w * 0.42, h * 0.12, w * 0.16, 6);
      ctx.fillRect(w * 0.44, h * 0.22, w * 0.12, 4);
      break;
    }

    case 'convenience_store': {
      ctx.fillStyle = '#2d3748';
      ctx.fillRect(0, 0, w, h);
      // Tiled floor
      ctx.fillStyle = '#475569';
      ctx.fillRect(0, h * 0.6, w, h * 0.4);
      // Shelves with colorful stock blocks
      const shelfColors = ['#3b82f6', '#d97706', '#16a34a', '#94a3b8'];
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(w * (0.06 + i * 0.24), h * 0.24, w * 0.18, h * 0.36);
        for (let r = 0; r < 4; r++) {
          ctx.fillStyle = shelfColors[(i + r) % shelfColors.length];
          ctx.globalAlpha = 0.55;
          ctx.fillRect(w * (0.07 + i * 0.24), h * (0.27 + r * 0.08), w * 0.16, h * 0.045);
          ctx.globalAlpha = 1;
        }
      }
      // Counter
      ctx.fillStyle = '#334155';
      ctx.fillRect(w * 0.04, h * 0.62, w * 0.32, h * 0.22);
      // Bright ceiling lights
      ctx.fillStyle = 'rgba(241,245,249,0.75)';
      ctx.fillRect(w * 0.2, h * 0.06, w * 0.2, 8);
      ctx.fillRect(w * 0.6, h * 0.06, w * 0.2, 8);
      break;
    }

    case 'parking_garage': {
      ctx.fillStyle = '#1b222c';
      ctx.fillRect(0, 0, w, h);
      // Concrete floor
      ctx.fillStyle = '#252e3a';
      ctx.fillRect(0, h * 0.58, w, h * 0.42);
      // Yellow painted stripes
      ctx.strokeStyle = 'rgba(217,119,6,0.5)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(w * 0.15, h);
      ctx.lineTo(w * 0.35, h * 0.58);
      ctx.moveTo(w * 0.85, h);
      ctx.lineTo(w * 0.65, h * 0.58);
      ctx.stroke();
      // Concrete pillars
      ctx.fillStyle = '#323d4d';
      ctx.fillRect(w * 0.14, h * 0.12, w * 0.07, h * 0.52);
      ctx.fillRect(w * 0.79, h * 0.12, w * 0.07, h * 0.52);
      ctx.fillStyle = '#ca8a04';
      ctx.fillRect(w * 0.14, h * 0.48, w * 0.07, h * 0.07);
      ctx.fillRect(w * 0.79, h * 0.48, w * 0.07, h * 0.07);
      // Ceiling tubes
      ctx.fillStyle = 'rgba(226,232,240,0.55)';
      ctx.fillRect(w * 0.35, h * 0.09, w * 0.3, 6);
      break;
    }

    case 'crosswalk': {
      drawBuildings(ctx, w, h, camera.lighting === 'night' ? '#0d1422' : '#415165', 0.48);
      ctx.fillStyle = camera.lighting === 'night' ? '#12161e' : '#313842';
      ctx.fillRect(0, h * 0.48, w, h * 0.52);
      // Zebra crosswalk bars
      ctx.fillStyle = 'rgba(226,232,240,0.65)';
      for (let i = 0; i < 6; i++) {
        const bx = w * (0.14 + i * 0.13);
        ctx.beginPath();
        ctx.moveTo(bx, h * 0.72);
        ctx.lineTo(bx + w * 0.07, h * 0.72);
        ctx.lineTo(bx + w * 0.09, h * 0.92);
        ctx.lineTo(bx - w * 0.02, h * 0.92);
        ctx.closePath();
        ctx.fill();
      }
      // Subtle streetlight pool
      const sl = ctx.createRadialGradient(w * 0.52, h * 0.28, 6, w * 0.52, h * 0.55, w * 0.34);
      sl.addColorStop(0, 'rgba(255,235,190,0.22)');
      sl.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sl;
      ctx.fillRect(0, 0, w, h);
      break;
    }

    case 'precinct_intake': {
      ctx.fillStyle = '#242d3a';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#1b222c';
      ctx.fillRect(0, h * 0.62, w, h * 0.38);
      // Booking desk
      ctx.fillStyle = '#364152';
      ctx.fillRect(w * 0.15, h * 0.54, w * 0.7, h * 0.14);
      // Height chart stripes on back wall
      ctx.strokeStyle = 'rgba(148,163,184,0.35)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 6; i++) {
        const y = h * (0.22 + i * 0.055);
        ctx.beginPath();
        ctx.moveTo(w * 0.38, y);
        ctx.lineTo(w * 0.62, y);
        ctx.stroke();
      }
      break;
    }

    case 'residential_porch': {
      drawBuildings(ctx, w, h, camera.lighting === 'day' ? '#6d7c8d' : '#232c3d', 0.48);
      // Porch steps and siding
      ctx.fillStyle = camera.lighting === 'day' ? '#7c8b99' : '#2e3846';
      ctx.fillRect(w * 0.15, h * 0.14, w * 0.7, h * 0.48);
      // Front door
      ctx.fillStyle = '#4a3525';
      ctx.fillRect(w * 0.38, h * 0.24, w * 0.14, h * 0.38);
      // Porch deck
      ctx.fillStyle = '#47433d';
      ctx.fillRect(0, h * 0.62, w, h * 0.38);
      // Porch light
      const pl = ctx.createRadialGradient(w * 0.33, h * 0.28, 2, w * 0.33, h * 0.28, w * 0.16);
      pl.addColorStop(0, 'rgba(255,214,120,0.6)');
      pl.addColorStop(1, 'rgba(255,214,120,0)');
      ctx.fillStyle = pl;
      ctx.fillRect(0, 0, w, h);
      break;
    }
  }

  // Slight animated ambient glow flicker on night scenes
  if (camera.lighting === 'night') {
    const f = 0.015 + Math.sin(t * 23) * 0.008;
    ctx.fillStyle = `rgba(255,255,255,${f})`;
    ctx.fillRect(0, 0, w, h);
  }
}

function drawBuildings(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  color: string,
  horizonYRatio: number
) {
  const hy = h * horizonYRatio;
  ctx.fillStyle = color;
  const blocks = [
    [0.02, 0.12, 0.18],
    [0.16, 0.15, 0.26],
    [0.34, 0.11, 0.16],
    [0.48, 0.14, 0.22],
    [0.66, 0.16, 0.28],
    [0.84, 0.14, 0.19],
  ];
  for (const [bx, bw, bh] of blocks) {
    ctx.fillRect(w * bx, hy - h * bh, w * bw, h * bh);
  }
}

function drawActor(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  actor: SceneActor,
  kf: SceneActorKeyframe,
  lighting: CameraFeed['lighting'],
  nightBoost: boolean,
  t: number
) {
  const x = kf.x * w;
  const y = kf.y * h;
  const s = kf.scale * (h / 450);

  ctx.save();
  ctx.translate(x, y);
  const crouchY = kf.pose === 'crouching' ? 32 * s : 0;
  ctx.translate(0, crouchY);

  // Subtle breathing motion
  const breath = Math.sin(t * 2.4 + x) * 1.5 * s;

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath();
  ctx.ellipse(0, 90 * s - crouchY * 0.4, 34 * s, 9 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  const skinColor = lighting === 'night' && !nightBoost ? '#473c37' : '#c69c7c';
  const jacket = lighting === 'night' && !nightBoost ? darkenHex(actor.jacketColor, 0.5) : actor.jacketColor;

  // Legs
  ctx.fillStyle = '#1b2029';
  ctx.fillRect(-19 * s, 32 * s, 15 * s, 58 * s);
  ctx.fillRect(4 * s, 32 * s, 15 * s, 58 * s);

  // Torso
  ctx.fillStyle = jacket;
  ctx.beginPath();
  ctx.roundRect(-27 * s, (-34 + breath) * s, 54 * s, 70 * s, 8 * s);
  ctx.fill();

  // Badge on officer uniform
  if (actor.hasBadge) {
    ctx.fillStyle = '#e5b94c';
    ctx.beginPath();
    ctx.arc(-10 * s, (-10 + breath) * s, 5.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#785a10';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Head
  ctx.fillStyle = skinColor;
  ctx.beginPath();
  ctx.arc(0, (-56 + breath) * s, 18 * s, 0, Math.PI * 2);
  ctx.fill();

  // Hair / cap silhouette
  ctx.fillStyle = actor.role === 'officer' ? '#111827' : '#26211e';
  ctx.beginPath();
  ctx.arc(0, (-62 + breath) * s, 18.5 * s, Math.PI, Math.PI * 2);
  ctx.fill();

  // Arms based on pose
  ctx.strokeStyle = jacket;
  ctx.lineWidth = 13 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (kf.pose === 'hands_up') {
    ctx.moveTo(-25 * s, (-20 + breath) * s);
    ctx.lineTo(-42 * s, (-66 + breath) * s);
    ctx.moveTo(25 * s, (-20 + breath) * s);
    ctx.lineTo(42 * s, (-66 + breath) * s);
  } else if (kf.pose === 'reaching') {
    ctx.moveTo(-25 * s, (-20 + breath) * s);
    ctx.lineTo(-32 * s, (16 + breath) * s);
    ctx.moveTo(25 * s, (-20 + breath) * s);
    ctx.lineTo(48 * s, (-8 + breath) * s);
  } else {
    ctx.moveTo(-25 * s, (-20 + breath) * s);
    ctx.lineTo(-34 * s, (22 + breath) * s);
    ctx.moveTo(25 * s, (-20 + breath) * s);
    ctx.lineTo(34 * s, (22 + breath) * s);
  }
  ctx.stroke();

  // Held object rendering (KEY for Night Boost forensic clues!)
  const handX = kf.pose === 'hands_up' ? 42 * s : kf.pose === 'reaching' ? 48 * s : 34 * s;
  const handY = kf.pose === 'hands_up' ? (-66 + breath) * s : kf.pose === 'reaching' ? (-8 + breath) * s : (22 + breath) * s;

  if (kf.holding && kf.holding !== 'none') {
    const visibleClue = !kf.hiddenInDark || nightBoost;
    ctx.save();
    ctx.translate(handX, handY);
    if (kf.holding === 'phone') {
      if (visibleClue) {
        // Distinct rectangular glowing smartphone screen!
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-7 * s, -15 * s, 14 * s, 26 * s);
        ctx.fillStyle = nightBoost ? '#e0f2fe' : '#38bdf8';
        ctx.globalAlpha = nightBoost ? 0.95 : 0.4;
        ctx.fillRect(-5 * s, -12 * s, 10 * s, 19 * s);
        ctx.globalAlpha = 1;
        if (nightBoost) {
          ctx.fillStyle = '#fef08a';
          ctx.font = `600 ${Math.max(10, Math.round(11 * s))}px "IBM Plex Mono", monospace`;
          ctx.fillText('SMARTPHONE', 14 * s, -2 * s);
        }
      } else {
        // Obscured dark lump without Night Boost
        ctx.fillStyle = '#11151d';
        ctx.fillRect(-6 * s, -6 * s, 12 * s, 12 * s);
      }
    } else if (kf.holding === 'flashlight') {
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(-6 * s, -14 * s, 12 * s, 26 * s);
      if (visibleClue) {
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(0, -14 * s, 7 * s, 0, Math.PI * 2);
        ctx.fill();
        if (nightBoost) {
          ctx.font = `600 ${Math.max(10, Math.round(11 * s))}px "IBM Plex Mono", monospace`;
          ctx.fillText('WORK FLASHLIGHT', 14 * s, -8 * s);
        }
      }
    } else if (kf.holding === 'wallet') {
      ctx.fillStyle = '#6b4226';
      ctx.fillRect(-10 * s, -6 * s, 20 * s, 12 * s);
    } else if (kf.holding === 'bag') {
      ctx.fillStyle = '#334155';
      ctx.fillRect(-16 * s, 2 * s, 32 * s, 24 * s);
    }
    ctx.restore();
  }

  ctx.restore();
}

function darkenHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.round(parseInt(clean.slice(0, 2), 16) * factor);
  const g = Math.round(parseInt(clean.slice(2, 4), 16) * factor);
  const b = Math.round(parseInt(clean.slice(4, 6), 16) * factor);
  return `rgb(${r},${g},${b})`;
}

function drawBwcHud(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  caseDef: CaseDefinition,
  camera: CameraFeed,
  camTime: number,
  manualDriftOffsetSec: number,
  nightBoost: boolean,
  contrastBoost: boolean,
  zoom: boolean
) {
  const pad = Math.max(14, Math.round(w * 0.02));
  const fs = Math.max(11, Math.round(h * 0.027));
  ctx.save();
  ctx.font = `500 ${fs}px "IBM Plex Mono", monospace`;
  ctx.textBaseline = 'top';

  // Soft gradient scrims for guaranteed HUD legibility
  const topScrim = ctx.createLinearGradient(0, 0, 0, h * 0.14);
  topScrim.addColorStop(0, 'rgba(6,8,12,0.72)');
  topScrim.addColorStop(1, 'rgba(6,8,12,0)');
  ctx.fillStyle = topScrim;
  ctx.fillRect(0, 0, w, h * 0.14);

  const botScrim = ctx.createLinearGradient(0, h * 0.86, 0, h);
  botScrim.addColorStop(0, 'rgba(6,8,12,0)');
  botScrim.addColorStop(1, 'rgba(6,8,12,0.78)');
  ctx.fillStyle = botScrim;
  ctx.fillRect(0, h * 0.86, w, h * 0.14);

  // Top-left: REC indicator (genuinely blinking live playback signal) + Timestamp
  const recOn = Math.floor(camTime * 2) % 2 === 0;
  ctx.fillStyle = recOn ? '#dc2626' : '#7f1d1d';
  ctx.beginPath();
  ctx.arc(pad + 5, pad + fs * 0.45, Math.max(4, fs * 0.34), 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#e6ecf5';
  ctx.textAlign = 'left';
  const clockStr = formatClock(caseDef.bwcActivationTime, camTime);
  ctx.fillText(`REC  ${caseDef.incidentDate}  ${clockStr}`, pad + 16, pad);

  // Top-right: Camera ID & Battery %
  const batPct = Math.round(
    lerp(camera.batteryStart, camera.batteryEnd, camTime / Math.max(1, caseDef.durationSec))
  );
  ctx.textAlign = 'right';
  ctx.fillStyle = batPct < 40 ? '#f59e0b' : '#e6ecf5';
  ctx.fillText(`${camera.cameraId} · ${camera.badgeNumber} · BAT ${batPct}%`, w - pad, pad);

  // Bottom-left: Active Optical Filters & Sync offset
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  const modeTags: string[] = [];
  if (nightBoost) modeTags.push('NIGHT BOOST');
  if (contrastBoost) modeTags.push('CONTRAST+');
  if (zoom) modeTags.push('ZOOM 1.5X');
  if (Math.abs(manualDriftOffsetSec) > 0.05) {
    modeTags.push(`SYNC ${manualDriftOffsetSec > 0 ? '+' : ''}${manualDriftOffsetSec.toFixed(1)}s`);
  }
  ctx.fillStyle = '#94a3b8';
  const gps = caseDef.gpsTrail[0];
  ctx.fillText(
    `GPS ${gps.lat.toFixed(4)}, ${gps.lng.toFixed(4)}${modeTags.length ? ' · ' + modeTags.join(' · ') : ''}`,
    pad,
    h - pad
  );

  // Bottom-right: Clip time
  ctx.textAlign = 'right';
  ctx.fillStyle = '#e6ecf5';
  ctx.fillText(
    `${formatSeconds(camTime)} / ${formatSeconds(caseDef.durationSec)}`,
    w - pad,
    h - pad
  );

  ctx.restore();
}

export function formatSeconds(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = Math.floor(s % 60);
  const tenths = Math.floor((s - Math.floor(s)) * 10);
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}.${tenths}`;
}
