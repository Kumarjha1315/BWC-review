import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye } from 'lucide-react';
import {
  AppSettings,
  CaseAuditResult,
  CaseWorkspaceState,
  DispositionSubmission,
  EndingDefinition,
  InspectorTab,
  IntakeVerdict,
  MarkerType,
  RedactionBox,
  SaveState,
  ScreenState,
} from './types/bwc';
import { getCasesForShift } from './data/cases';
import { SHIFT_BRIEFING_META } from './data/sops';
import { evaluateEnding } from './data/endings';
import { createInitialSave, loadSaveState, saveStateToStorage } from './engine/storage';
import { evaluateRedactionCoverage, gradeCase } from './engine/gradingEngine';
import { audioEngine } from './engine/audioEngine';
import { TitleScreen } from './components/TitleScreen';
import { ShiftBriefingModal } from './components/ShiftBriefingModal';
import { ForensicCanvasPlayer } from './components/ForensicCanvasPlayer';
import { DossierInspector } from './components/DossierInspector';
import { PolicyManualDrawer } from './components/PolicyManualDrawer';
import { CaseAuditModal, EndOfShiftAuditView } from './components/CaseAuditModal';
import { CareerArchiveView, EndingView } from './components/EndingArchiveView';

function clampMetric(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)));
}

function makeBlankWorkspace(caseId: string): CaseWorkspaceState {
  return {
    caseId,
    intakeVerdict: null,
    markers: [],
    driftAdjustments: {},
    redactions: [],
    disposition: null,
  };
}

function makeDefaultDisposition(): DispositionSubmission {
  return {
    timestampSec: 0,
    policyCode: 'SOP-104',
    audioStatus: 'NOMINAL',
    confidence: 'MEDIUM',
    action: 'CLEAR',
    notes: '',
  };
}

export default function App() {
  const [save, setSave] = useState<SaveState>(() => loadSaveState());
  const [screen, setScreen] = useState<ScreenState>('TITLE');
  const [activeCaseId, setActiveCaseId] = useState<string>('c1-01');
  const [activeCameraId, setActiveCameraId] = useState<string>('cam-a');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('intake');
  const [policyOpen, setPolicyOpen] = useState(false);

  // Playback & optical controls
  const [masterTime, setMasterTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<0.5 | 1 | 2>(1);
  const [nightBoost, setNightBoost] = useState(false);
  const [contrastBoost, setContrastBoost] = useState(false);
  const [zoom, setZoom] = useState(false);

  // Per-case working evidence states (held during session)
  const [workspaces, setWorkspaces] = useState<Record<string, CaseWorkspaceState>>({});
  const [draftDisposition, setDraftDisposition] = useState<DispositionSubmission>(
    makeDefaultDisposition()
  );

  // Shift clock timer (seconds remaining)
  const [shiftSecondsLeft, setShiftSecondsLeft] = useState(14 * 60);

  // Audit & Ending modals
  const [pendingAudit, setPendingAudit] = useState<CaseAuditResult | null>(null);
  const [activeEnding, setActiveEnding] = useState<EndingDefinition | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  // Persist save changes to localStorage
  useEffect(() => {
    saveStateToStorage(save);
  }, [save]);

  // Apply audio & accessibility settings
  useEffect(() => {
    audioEngine.setMuted(save.settings.muted);
    audioEngine.setVolume(save.settings.volume);
    document.documentElement.classList.toggle('high-contrast', save.settings.highContrast);
  }, [save.settings]);

  // Shift countdown timer while in WORKSTATION
  useEffect(() => {
    if (screen !== 'WORKSTATION' || pendingAudit || policyOpen) return;
    const id = window.setInterval(() => {
      setShiftSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [screen, pendingAudit, policyOpen]);

  const shiftCases = useMemo(() => getCasesForShift(save.currentShift), [save.currentShift]);

  const activeCase = useMemo(() => {
    return shiftCases.find((c) => c.id === activeCaseId) ?? shiftCases[0];
  }, [shiftCases, activeCaseId]);

  const currentWorkspace = useMemo(() => {
    return workspaces[activeCase.id] ?? makeBlankWorkspace(activeCase.id);
  }, [workspaces, activeCase.id]);

  const completedIds = useMemo(
    () => new Set(Object.keys(save.completedCases)),
    [save.completedCases]
  );

  const shiftCompletedResults = useMemo(() => {
    return shiftCases
      .map((c) => save.completedCases[c.id])
      .filter((r): r is CaseAuditResult => Boolean(r));
  }, [shiftCases, save.completedCases]);

  const redactionCoveragePct = useMemo(() => {
    if (!activeCase.truth.requiresRedaction) return null;
    return Math.round(evaluateRedactionCoverage(activeCase, currentWorkspace) * 100);
  }, [activeCase, currentWorkspace]);

  // Load a specific case into the viewer cleanly
  const openCase = useCallback((caseId: string) => {
    audioEngine.stopAmbient();
    audioEngine.resetTriggers();
    setIsPlaying(false);
    setMasterTime(0);
    setPlaybackRate(1);
    setNightBoost(false);
    setContrastBoost(false);
    setZoom(false);
    setActiveCameraId('cam-a');
    setActiveCaseId(caseId);
    setInspectorTab('intake');
    setDraftDisposition(makeDefaultDisposition());
  }, []);

  const updateWorkspace = useCallback(
    (caseId: string, updater: (prev: CaseWorkspaceState) => CaseWorkspaceState) => {
      setWorkspaces((prev) => {
        const base = prev[caseId] ?? makeBlankWorkspace(caseId);
        return { ...prev, [caseId]: updater(base) };
      });
    },
    []
  );

  const handleUpdateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSave((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const handleStartNewCareer = useCallback(() => {
    audioEngine.playUiClick();
    audioEngine.stopAmbient();
    const fresh: SaveState = {
      ...createInitialSave(),
      hasActiveCareer: true,
      unlockedEndings: save.unlockedEndings,
      archive: save.archive,
      settings: save.settings,
    };
    setSave(fresh);
    setWorkspaces({});
    setPendingAudit(null);
    setActiveEnding(null);
    const firstCases = getCasesForShift(1);
    openCase(firstCases[0].id);
    setShiftSecondsLeft((SHIFT_BRIEFING_META[1]?.shiftMinutes ?? 14) * 60);
    setScreen('BRIEFING');
  }, [save.unlockedEndings, save.archive, save.settings, openCase]);

  const handleContinueCareer = useCallback(() => {
    audioEngine.playUiClick();
    const cases = getCasesForShift(save.currentShift);
    const nextOpen = cases.find((c) => !save.completedCases[c.id]) ?? cases[0];
    openCase(nextOpen.id);
    setShiftSecondsLeft((SHIFT_BRIEFING_META[save.currentShift]?.shiftMinutes ?? 14) * 60);
    setScreen('BRIEFING');
  }, [save.currentShift, save.completedCases, openCase]);

  const handleBeginShift = useCallback(() => {
    audioEngine.playUiClick();
    const cases = getCasesForShift(save.currentShift);
    const nextOpen = cases.find((c) => !save.completedCases[c.id]) ?? cases[0];
    openCase(nextOpen.id);
    setShiftSecondsLeft((SHIFT_BRIEFING_META[save.currentShift]?.shiftMinutes ?? 14) * 60);
    setScreen('WORKSTATION');
  }, [save.currentShift, save.completedCases, openCase]);

  const handleSeek = useCallback(
    (t: number, isAggressiveScrub = false) => {
      const clamped = Math.max(0, Math.min(activeCase.durationSec, t));
      setMasterTime(clamped);
      if (isAggressiveScrub) {
        setSave((prev) => ({ ...prev, focus: Math.max(20, prev.focus - 5) }));
      }
    },
    [activeCase.durationSec]
  );

  const handleRestEyes = useCallback(() => {
    audioEngine.playUiClick();
    setSave((prev) => ({ ...prev, focus: Math.min(100, prev.focus + 35) }));
    setShiftSecondsLeft((s) => Math.max(0, s - 12));
    showToast('Eyes rested (+35% Focus)');
  }, [showToast]);

  const handleDropMarker = useCallback(
    (type: MarkerType) => {
      const markerId = `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      updateWorkspace(activeCase.id, (ws) => ({
        ...ws,
        markers: [
          ...ws.markers,
          {
            id: markerId,
            t: masterTime,
            cameraId: activeCameraId,
            type,
            note: '',
          },
        ],
      }));
      showToast(`Marker dropped at ${masterTime.toFixed(1)}s (${type.replace(/_/g, ' ')})`);
    },
    [activeCase.id, masterTime, activeCameraId, updateWorkspace, showToast]
  );

  const handleDeleteMarker = useCallback(
    (id: string) => {
      updateWorkspace(activeCase.id, (ws) => ({
        ...ws,
        markers: ws.markers.filter((m) => m.id !== id),
      }));
    },
    [activeCase.id, updateWorkspace]
  );

  const handleDriftChange = useCallback(
    (cameraId: string, offsetSec: number) => {
      updateWorkspace(activeCase.id, (ws) => ({
        ...ws,
        driftAdjustments: { ...ws.driftAdjustments, [cameraId]: offsetSec },
      }));
    },
    [activeCase.id, updateWorkspace]
  );

  const handleAddRedaction = useCallback(
    (box: Omit<RedactionBox, 'id'>) => {
      const id = `r-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      updateWorkspace(activeCase.id, (ws) => ({
        ...ws,
        redactions: [...ws.redactions, { ...box, id }],
      }));
      showToast(`Redaction mask applied (${box.category})`);
    },
    [activeCase.id, updateWorkspace, showToast]
  );

  const handleDeleteRedaction = useCallback(
    (id: string) => {
      updateWorkspace(activeCase.id, (ws) => ({
        ...ws,
        redactions: ws.redactions.filter((r) => r.id !== id),
      }));
    },
    [activeCase.id, updateWorkspace]
  );

  const handleSetIntakeVerdict = useCallback(
    (verdict: IntakeVerdict) => {
      updateWorkspace(activeCase.id, (ws) => ({
        ...ws,
        intakeVerdict: verdict,
      }));
      showToast(`Intake marked: ${verdict === 'ADMISSIBLE' ? 'Admissible' : 'Custody Defect'}`);
    },
    [activeCase.id, updateWorkspace, showToast]
  );

  const handleSubmitDisposition = useCallback(() => {
    if (!currentWorkspace.intakeVerdict) {
      setInspectorTab('intake');
      showToast('Complete Intake admissibility check first');
      return;
    }
    setIsPlaying(false);
    audioEngine.stopAmbient();
    audioEngine.playStampThud();

    const finalizedWorkspace: CaseWorkspaceState = {
      ...currentWorkspace,
      disposition: draftDisposition,
    };
    const result = gradeCase(activeCase, finalizedWorkspace);

    setSave((prev) => ({
      ...prev,
      totalPay: prev.totalPay + result.payEarned,
      metrics: {
        supervisor: clampMetric(prev.metrics.supervisor + result.supervisorDelta),
        trust: clampMetric(prev.metrics.trust + result.trustDelta),
        union: clampMetric(prev.metrics.union + result.unionDelta),
      },
      completedCases: {
        ...prev.completedCases,
        [activeCase.id]: result,
      },
    }));

    setPendingAudit(result);
  }, [currentWorkspace, draftDisposition, activeCase, showToast]);

  const finishCareerWithEnding = useCallback(
    (earlyTrigger?: 'union' | 'trust' | 'supervisor') => {
      const allCompleted = Object.values(save.completedCases);
      const overallAccuracy = allCompleted.length
        ? Math.round(allCompleted.reduce((s, r) => s + r.score, 0) / allCompleted.length)
        : 0;
      const ending = evaluateEnding(save.metrics, overallAccuracy, earlyTrigger);

      const newEntry = {
        runId: `run-${Date.now()}`,
        completedAt: new Date().toISOString(),
        endingId: ending.id,
        endingTitle: ending.title,
        shiftsCompleted: save.currentShift,
        casesReviewed: allCompleted.length,
        overallAccuracy,
        totalPay: save.totalPay,
        finalMetrics: { ...save.metrics },
      };

      setSave((prev) => ({
        ...prev,
        hasActiveCareer: false,
        unlockedEndings: prev.unlockedEndings.includes(ending.id)
          ? prev.unlockedEndings
          : [...prev.unlockedEndings, ending.id],
        archive: [newEntry, ...prev.archive].slice(0, 20),
      }));
      setActiveEnding(ending);
      setScreen('ENDING');
    },
    [save]
  );

  const handleContinueAfterCaseAudit = useCallback(() => {
    setPendingAudit(null);

    // Check critical early-failure institutional triggers
    if (save.metrics.trust <= 22) {
      finishCareerWithEnding('trust');
      return;
    }
    if (save.metrics.union >= 94) {
      finishCareerWithEnding('union');
      return;
    }
    if (save.metrics.supervisor <= 20) {
      finishCareerWithEnding('supervisor');
      return;
    }

    const updatedCompleted = new Set(Object.keys(save.completedCases));
    const nextUnfinished = shiftCases.find((c) => !updatedCompleted.has(c.id));
    if (nextUnfinished) {
      openCase(nextUnfinished.id);
    } else {
      // Shift complete -> bonus & audit screen
      const results = shiftCases.map((c) => save.completedCases[c.id]).filter(Boolean);
      const avg = results.length
        ? Math.round(results.reduce((s, r) => s + r.score, 0) / results.length)
        : 0;
      if (avg >= 80) {
        setSave((prev) => ({ ...prev, totalPay: prev.totalPay + 150, focus: 100 }));
      } else {
        setSave((prev) => ({ ...prev, focus: 100 }));
      }
      setScreen('SHIFT_AUDIT');
    }
  }, [save.metrics, save.completedCases, shiftCases, openCase, finishCareerWithEnding]);

  const handleProceedFromShiftAudit = useCallback(() => {
    if (save.currentShift >= 4) {
      finishCareerWithEnding();
      return;
    }
    const nextShift = save.currentShift + 1;
    setSave((prev) => ({ ...prev, currentShift: nextShift, focus: 100 }));
    const nextCases = getCasesForShift(nextShift);
    openCase(nextCases[0].id);
    setShiftSecondsLeft((SHIFT_BRIEFING_META[nextShift]?.shiftMinutes ?? 16) * 60);
    setScreen('BRIEFING');
  }, [save.currentShift, finishCareerWithEnding, openCase]);

  // Global keyboard shortcuts (active in WORKSTATION)
  useEffect(() => {
    if (screen !== 'WORKSTATION' || pendingAudit) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      switch (e.key.toLowerCase()) {
        case ' ':
          e.preventDefault();
          setIsPlaying((p) => !p);
          break;
        case 'j':
          setPlaybackRate(0.5);
          break;
        case 'k':
          setIsPlaying(false);
          setPlaybackRate(1);
          break;
        case 'l':
          setPlaybackRate(2);
          setIsPlaying(true);
          break;
        case 'arrowleft':
          e.preventDefault();
          handleSeek(masterTime - 0.5, false);
          break;
        case 'arrowright':
          e.preventDefault();
          handleSeek(masterTime + 0.5, false);
          break;
        case 'r':
          handleSeek(masterTime - 3, false);
          break;
        case 'n':
          setNightBoost((v) => !v);
          break;
        case 'c':
          setContrastBoost((v) => !v);
          break;
        case 'z':
          setZoom((v) => !v);
          break;
        case 'p':
          setPolicyOpen((v) => !v);
          break;
        case 'm':
          handleUpdateSettings({ muted: !save.settings.muted });
          break;
        case '1':
          handleDropMarker('WEAPON_DRAWN');
          break;
        case '2':
          handleDropMarker('AUDIO_GAP');
          break;
        case '3':
          handleDropMarker('CONTRADICTION');
          break;
        case '4':
          handleDropMarker('POLICY_VIOLATION');
          break;
        case '5':
          handleDropMarker('REDACTION_NEEDED');
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    screen,
    pendingAudit,
    masterTime,
    save.settings.muted,
    handleSeek,
    handleDropMarker,
    handleUpdateSettings,
  ]);

  // ---------------- SCREEN ROUTING ----------------
  if (screen === 'TITLE') {
    return (
      <TitleScreen
        save={save}
        onStartNew={handleStartNewCareer}
        onContinue={handleContinueCareer}
        onOpenArchive={() => setScreen('ARCHIVE')}
        onUpdateSettings={handleUpdateSettings}
      />
    );
  }

  if (screen === 'ARCHIVE') {
    return (
      <CareerArchiveView
        save={save}
        onBack={() => setScreen(save.hasActiveCareer ? 'WORKSTATION' : 'TITLE')}
      />
    );
  }

  if (screen === 'BRIEFING') {
    return (
      <ShiftBriefingModal
        shift={save.currentShift}
        cases={shiftCases}
        metrics={save.metrics}
        completedIds={completedIds}
        onBeginShift={handleBeginShift}
      />
    );
  }

  if (screen === 'SHIFT_AUDIT') {
    return (
      <EndOfShiftAuditView
        shift={save.currentShift}
        shiftResults={shiftCompletedResults}
        metrics={save.metrics}
        totalPay={save.totalPay}
        onProceed={handleProceedFromShiftAudit}
        proceedLabel={save.currentShift >= 4 ? 'View Final Evaluation' : `Proceed to Shift ${save.currentShift + 1}`}
      />
    );
  }

  if (screen === 'ENDING' && activeEnding) {
    const allCompleted = Object.values(save.completedCases);
    const overallAcc = allCompleted.length
      ? Math.round(allCompleted.reduce((s, r) => s + r.score, 0) / allCompleted.length)
      : 0;
    return (
      <EndingView
        ending={activeEnding}
        overallAccuracy={overallAcc}
        totalPay={save.totalPay}
        casesReviewed={allCompleted.length}
        onStartNew={handleStartNewCareer}
        onOpenArchive={() => setScreen('ARCHIVE')}
      />
    );
  }

  // ---------------- WORKSTATION ----------------
  const shiftDoneCount = shiftCompletedResults.length;
  const shiftMins = Math.floor(shiftSecondsLeft / 60);
  const shiftSecs = shiftSecondsLeft % 60;

  return (
    <div className="min-h-screen bg-[#0b0e14] text-[#e6ecf5] flex flex-col">
      {/* Clean 3-Zone Top Bar */}
      <header className="flex items-center justify-between gap-8 px-5 py-3 border-b border-[#263042] bg-[#0f141d]">
        <div className="font-display text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          BWC Review
        </div>

        <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-[#8b98ad]">
          <button
            onClick={() => setScreen('BRIEFING')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Briefing
          </button>
          <button
            onClick={() => setPolicyOpen(true)}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Policy Manual
          </button>
          <button
            onClick={() => setScreen('ARCHIVE')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Archive
          </button>
          <button
            onClick={() => {
              audioEngine.stopAmbient();
              setIsPlaying(false);
              setScreen('TITLE');
            }}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Main Menu
          </button>
        </nav>

        <button
          onClick={() => setInspectorTab('disposition')}
          className="px-4 py-1.5 text-xs font-semibold bg-[#3b82f6] hover:bg-[#2563eb] text-white rounded whitespace-nowrap shrink-0 cursor-pointer"
        >
          Disposition
        </button>
      </header>

      {/* Secondary Workspace Toolbar: Case Queue + Shift Metrics */}
      <div className="px-5 py-2.5 border-b border-[#263042] bg-[#131822] flex flex-wrap items-center justify-between gap-3">
        {/* Case Queue Tabs */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {shiftCases.map((c, idx) => {
            const done = save.completedCases[c.id];
            const active = c.id === activeCase.id;
            return (
              <button
                key={c.id}
                onClick={() => openCase(c.id)}
                className={`px-2.5 py-1.5 rounded border text-xs font-medium flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#1a2130] border-[#3b82f6] text-white'
                    : done
                    ? 'bg-[#0b0e14] border-[#263042] text-[#8b98ad] hover:text-white'
                    : 'bg-[#0b0e14] border-[#263042] text-[#e6ecf5] hover:border-[#475569]'
                }`}
              >
                <span className="font-mono text-[11px] text-[#8b98ad]">#{idx + 1}</span>
                <span>{c.caseNumber.slice(-4)}</span>
                {done && (
                  <span
                    className={`font-mono text-[10px] ${
                      done.passed ? 'text-[#16a34a]' : 'text-[#dc2626]'
                    }`}
                  >
                    {done.score}%
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Live Telemetry Strip (Unboxed Tabular Metadata) */}
        <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums text-[#8b98ad]">
          <span>
            Day <strong className="text-white">{save.currentShift}/4</strong>
          </span>
          <span>
            Quota <strong className="text-white">{shiftDoneCount}/4</strong>
          </span>
          <span>
            Clock{' '}
            <strong className={shiftSecondsLeft < 120 ? 'text-[#dc2626]' : 'text-white'}>
              {String(shiftMins).padStart(2, '0')}:{String(shiftSecs).padStart(2, '0')}
            </strong>
          </span>
          <span className="hidden lg:inline">
            Sup <strong className="text-white">{save.metrics.supervisor}</strong> · Trust{' '}
            <strong className="text-white">{save.metrics.trust}</strong> · Union{' '}
            <strong className={save.metrics.union >= 70 ? 'text-[#d97706]' : 'text-white'}>
              {save.metrics.union}
            </strong>
          </span>
          <button
            onClick={handleRestEyes}
            title="Rest eyes to recover Focus (-12s shift clock)"
            className="flex items-center gap-1.5 text-[#e6ecf5] hover:text-[#3b82f6] cursor-pointer whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" />
            <span className={save.focus < 60 ? 'text-[#d97706]' : ''}>
              Focus {Math.round(save.focus)}%
            </span>
          </button>
        </div>
      </div>

      {/* Main Split-Screen Forensic Desk */}
      <main className="flex-1 p-4 lg:p-5 grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <section className="xl:col-span-7 2xl:col-span-8 min-w-0">
          <ForensicCanvasPlayer
            caseDef={activeCase}
            activeCameraId={activeCameraId}
            onSelectCamera={setActiveCameraId}
            masterTime={masterTime}
            isPlaying={isPlaying}
            playbackRate={playbackRate}
            nightBoost={nightBoost}
            contrastBoost={contrastBoost}
            zoom={zoom}
            focusLevel={save.focus}
            driftAdjustments={currentWorkspace.driftAdjustments}
            onDriftChange={handleDriftChange}
            markers={currentWorkspace.markers}
            onDropMarker={handleDropMarker}
            redactions={currentWorkspace.redactions}
            onAddRedaction={handleAddRedaction}
            onDeleteRedaction={handleDeleteRedaction}
            onSeek={handleSeek}
            onTogglePlay={() => setIsPlaying((p) => !p)}
            onSetRate={setPlaybackRate}
            onToggleNight={() => setNightBoost((v) => !v)}
            onToggleContrast={() => setContrastBoost((v) => !v)}
            onToggleZoom={() => setZoom((v) => !v)}
            onStepFrame={(d) => handleSeek(masterTime + d, false)}
            onTimeTick={setMasterTime}
            muted={save.settings.muted}
            onToggleMute={() => handleUpdateSettings({ muted: !save.settings.muted })}
            reducedMotion={save.settings.reducedMotion}
            onRestEyes={handleRestEyes}
          />
        </section>

        <section className="xl:col-span-5 2xl:col-span-4 min-w-0 xl:sticky xl:top-4 xl:max-h-[calc(100vh-120px)] flex flex-col">
          <DossierInspector
            caseDef={activeCase}
            currentShift={save.currentShift}
            workspace={currentWorkspace}
            activeTab={inspectorTab}
            onSelectTab={setInspectorTab}
            masterTime={masterTime}
            onSeek={(t) => handleSeek(t, false)}
            onSetIntakeVerdict={handleSetIntakeVerdict}
            onDeleteMarker={handleDeleteMarker}
            draftDisposition={draftDisposition}
            onUpdateDraftDisposition={(patch) =>
              setDraftDisposition((prev) => ({ ...prev, ...patch }))
            }
            onStampCurrentTime={() => {
              setDraftDisposition((prev) => ({
                ...prev,
                timestampSec: Number(masterTime.toFixed(1)),
              }));
              showToast(`Stamped ${masterTime.toFixed(1)}s into Disposition`);
            }}
            onSubmitDisposition={handleSubmitDisposition}
            onOpenPolicyManual={() => setPolicyOpen(true)}
            redactionCoveragePct={redactionCoveragePct}
          />
        </section>
      </main>

      {/* Slide-Over Clickable Policy Manual */}
      <PolicyManualDrawer
        open={policyOpen}
        onClose={() => setPolicyOpen(false)}
        currentShift={save.currentShift}
        onCitePolicy={(code) => {
          setDraftDisposition((prev) => ({ ...prev, policyCode: code }));
          setInspectorTab('disposition');
          showToast(`Cited ${code} in Disposition form`);
        }}
      />

      {/* Immediate Post-Ruling Supervisor Audit */}
      {pendingAudit && (
        <CaseAuditModal
          result={pendingAudit}
          onContinue={handleContinueAfterCaseAudit}
          continueLabel={
            shiftCases.every((c) => save.completedCases[c.id])
              ? `Complete Shift ${save.currentShift} Audit`
              : 'Next Case in Queue'
          }
        />
      )}

      {/* Subtle Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 bg-[#1a2130] border border-[#3b82f6] text-[#e6ecf5] text-xs font-medium px-4 py-2 rounded shadow-lg pointer-events-none">
          {toast}
        </div>
      )}
    </div>
  );
}
