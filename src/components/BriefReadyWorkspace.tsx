'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  GitBranch,
  Loader2,
  MessageSquareReply,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  CLIENT_API_TIMEOUT_MS,
  mapFetchFailureMessage,
  parseApiErrorResponse,
} from '@/lib/formatters/api-error';
import { formatCompleteAuditText } from '@/lib/formatters/export-formatter';
import { SAMPLE_CLIENT_REQUESTS, type SampleClientRequest } from '@/lib/samples';
import {
  initializeWorkspaceStorageManager,
  WorkspaceStorageError,
  type WorkspaceStorageManager,
} from '@/lib/storage/workspace-db';
import { MAX_MESSAGE_LENGTH, MIN_MESSAGE_LENGTH } from '@/lib/validation/input-validator';
import { resolveAuditContradictions } from '@/lib/verification/contradiction-resolver';
import type { TourContextSnapshot } from '@/lib/tour/tour-steps';
import type {
  AuditResult,
  AuditRevision,
  ChecklistItem,
  ClarificationQuestionState,
  ClarificationReconciliationResult,
  ClarificationReplyRecord,
  ClientQuestion,
  ContradictionResolutionRecord,
  ContradictionResolutionStatus,
  ProjectBriefData,
  ProjectType,
  ProjectWorkspace,
  RequirementChangeDiff,
  StorageBackendMode,
  WorkspaceSaveState,
} from '@/types/audit';
import { AuditReviewPanel } from './AuditReviewPanel';
import { ClarificationComparisonPanel } from './ClarificationComparisonPanel';
import { ClientQuestionsPanel } from './ClientQuestionsPanel';
import { ContradictionResolutionPanel } from './ContradictionResolutionPanel';
import { DeliverablesChecklistPanel } from './DeliverablesChecklistPanel';
import { EditableBriefPanel } from './EditableBriefPanel';
import { HeaderBar } from './HeaderBar';
import { HeroSamplePreview } from './HeroSamplePreview';
import { MessageInputPanel } from './MessageInputPanel';
import { ProductTourOverlay } from './ProductTourOverlay';
import { ProjectHistoryDrawer } from './ProjectHistoryDrawer';
import { ReadinessBar } from './ReadinessBar';
import { RevealSection } from './RevealSection';
import { SourceMessagePanel } from './SourceMessagePanel';

const AUTOSAVE_DELAY_MS = 350;

export function BriefReadyWorkspace() {
  const [isDark, setIsDark] = useState(false);
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);

  const [message, setMessage] = useState(SAMPLE_CLIENT_REQUESTS[0].message);
  const [projectType, setProjectType] = useState<ProjectType>(
    SAMPLE_CLIENT_REQUESTS[0].projectType
  );
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [cooldownUntil, setCooldownUntil] = useState<number>(0);
  const [cooldownSeconds, setCooldownSeconds] = useState<number>(0);

  const [auditResult, setAuditResult] = useState<AuditResult | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  const [editedBrief, setEditedBrief] = useState<ProjectBriefData | null>(null);
  const [editedChecklist, setEditedChecklist] = useState<ChecklistItem[]>([]);
  const [editedQuestions, setEditedQuestions] = useState<ClientQuestion[]>([]);
  const [contradictionResolutions, setContradictionResolutions] = useState<
    Record<string, ContradictionResolutionRecord>
  >({});
  const [clarificationStates, setClarificationStates] = useState<
    Record<string, ClarificationQuestionState>
  >({});
  const [clarificationChanges, setClarificationChanges] = useState<RequirementChangeDiff[]>([]);
  const [selectedQuestionIdsForReconcile, setSelectedQuestionIdsForReconcile] = useState<
    string[]
  >([]);
  const [isReconciling, setIsReconciling] = useState(false);
  const [reconcileError, setReconcileError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [activeSectionId, setActiveSectionId] = useState<string>('section-audit');
  const [justCompletedAuditId, setJustCompletedAuditId] = useState<string | null>(null);
  const [isTourOpen, setIsTourOpen] = useState(false);
  const [tourStepIndex, setTourStepIndex] = useState(0);

  const scrollToAuditConsole = useCallback(() => {
    if (typeof window === 'undefined') return;
    const section = document.getElementById('section-input');
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    section?.scrollIntoView({
      behavior: prefersReduced ? 'auto' : 'smooth',
      block: 'start',
    });
    const timer = setTimeout(() => {
      document.getElementById('client-message-input')?.focus({ preventScroll: true });
    }, prefersReduced ? 0 : 280);
    return () => clearTimeout(timer);
  }, []);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const completionRef = useRef<HTMLElement | null>(null);
  const auditInFlightRef = useRef(false);
  const reconcileInFlightRef = useRef(false);
  const cooldownUntilRef = useRef(0);

  const startQuotaCooldown = useCallback((seconds: number) => {
    const safeSeconds = Math.min(300, Math.max(1, Math.ceil(seconds)));
    const until = Date.now() + safeSeconds * 1000;
    cooldownUntilRef.current = Math.max(cooldownUntilRef.current, until);
    setCooldownUntil(cooldownUntilRef.current);
    setCooldownSeconds(Math.max(1, Math.ceil((cooldownUntilRef.current - Date.now()) / 1000)));
  }, []);

  useEffect(() => {
    if (cooldownUntil <= Date.now()) {
      setCooldownSeconds(0);
      return;
    }
    const tick = () => {
      const remaining = Math.ceil((cooldownUntil - Date.now()) / 1000);
      if (remaining <= 0) {
        cooldownUntilRef.current = 0;
        setCooldownSeconds(0);
        setCooldownUntil(0);
      } else {
        setCooldownSeconds(remaining);
      }
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [cooldownUntil]);

  const scrollToCompletionSummary = useCallback(() => {
    if (typeof window === 'undefined') return;
    requestAnimationFrame(() => {
      const target = completionRef.current;
      if (!target) return;
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      target.scrollIntoView({
        behavior: prefersReduced ? 'auto' : 'smooth',
        block: 'start',
      });
    });
  }, []);

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToastMessage(msg);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2600);
  }, []);

  const effectiveAuditResult = useMemo(
    () =>
      auditResult ? resolveAuditContradictions(auditResult, contradictionResolutions) : null,
    [auditResult, contradictionResolutions]
  );

  // Persistent IndexedDB workspace & history state
  const [workspaces, setWorkspaces] = useState<ProjectWorkspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const [revisions, setRevisions] = useState<AuditRevision[]>([]);
  const [storageMode, setStorageMode] = useState<StorageBackendMode>('indexeddb');
  const [saveState, setSaveState] = useState<WorkspaceSaveState>('idle');
  const [storageError, setStorageError] = useState<string | null>(null);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isStorageBusy, setIsStorageBusy] = useState(false);

  const storageManagerRef = useRef<WorkspaceStorageManager | null>(null);
  const isHydratedRef = useRef(false);
  const skipNextAutosaveRef = useRef(false);
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const latestDraftRef = useRef({
    activeWorkspaceId,
    workspaces,
    message,
    projectType,
    auditResult,
    editedBrief,
    editedChecklist,
    editedQuestions,
    contradictionResolutions,
    clarificationStates,
    clarificationChanges,
  });

  latestDraftRef.current = {
    activeWorkspaceId,
    workspaces,
    message,
    projectType,
    auditResult,
    editedBrief,
    editedChecklist,
    editedQuestions,
    contradictionResolutions,
    clarificationStates,
    clarificationChanges,
  };

  const applyWorkspaceToEditor = useCallback(
    (ws: ProjectWorkspace, wsRevisions: AuditRevision[]) => {
      skipNextAutosaveRef.current = true;
      setActiveWorkspaceId(ws.id);
      setMessage(ws.draftMessage);
      setProjectType(ws.draftProjectType);
      setAuditResult(ws.auditResult);
      setContradictionResolutions(ws.contradictionResolutions ?? {});
      const loadedClarificationStates = ws.clarificationStates ?? {};
      setClarificationStates(loadedClarificationStates);
      setClarificationChanges(
        ws.clarificationChanges ?? ws.auditResult?.clarificationChanges ?? []
      );
      const validQuestionIds = new Set(ws.editedQuestions.map((q) => q.id));
      setSelectedQuestionIdsForReconcile(
        Object.values(loadedClarificationStates)
          .filter(
            (st) =>
              validQuestionIds.has(st.questionId) && (st.replyDraft ?? '').trim().length >= 2
          )
          .map((st) => st.questionId)
      );
      setReconcileError(null);
      setEditedBrief(ws.editedBrief ? { ...ws.editedBrief } : null);
      setEditedChecklist(ws.editedChecklist.map((c) => ({ ...c })));
      setEditedQuestions(ws.editedQuestions.map((q) => ({ ...q })));
      setSelectedItemId(
        ws.auditResult?.confirmedItems[0]?.id ?? ws.auditResult?.unclearItems[0]?.id ?? null
      );
      setRevisions(wsRevisions);
      setErrorMessage(null);
      setJustCompletedAuditId(null);
    },
    []
  );

  const persistSnapshotNow = useCallback(async () => {
    const manager = storageManagerRef.current;
    const snap = latestDraftRef.current;
    if (!manager || !isHydratedRef.current || !snap.activeWorkspaceId) return;

    const currentWs = snap.workspaces.find((w) => w.id === snap.activeWorkspaceId);
    if (!currentWs) return;

    setSaveState('saving');
    try {
      const saved = await manager.saveWorkspace({
        ...currentWs,
        draftMessage: snap.message,
        draftProjectType: snap.projectType,
        auditResult: snap.auditResult,
        editedBrief: snap.editedBrief,
        editedChecklist: snap.editedChecklist,
        editedQuestions: snap.editedQuestions,
        contradictionResolutions: snap.contradictionResolutions,
        clarificationStates: snap.clarificationStates,
        clarificationChanges: snap.clarificationChanges,
      });

      setWorkspaces((prev) =>
        prev
          .map((w) => (w.id === saved.id ? saved : w))
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      );
      setStorageError(null);
      setSaveState(manager.mode === 'memory' ? 'memory_fallback' : 'saved');
    } catch (err) {
      const msg =
        err instanceof WorkspaceStorageError
          ? err.message
          : 'Unable to save workspace changes to local IndexedDB.';
      setStorageError(msg);
      setSaveState('error');
    }
  }, []);

  const flushPendingSave = useCallback(async () => {
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
      await persistSnapshotNow();
    }
  }, [persistSnapshotNow]);

  useEffect(() => {
    const savedTheme = window.localStorage.getItem('briefready_theme');
    const shouldBeDark = savedTheme === 'dark';
    setIsDark(shouldBeDark);
    document.documentElement.classList.toggle('dark', shouldBeDark);

    fetch('/api/health')
      .then((res) => res.json())
      .then((data) => {
        if (typeof data?.geminiConfigured === 'boolean') {
          setGeminiConfigured(data.geminiConfigured);
        }
      })
      .catch(() => {
        setGeminiConfigured(null);
      });

    let cancelled = false;

    async function bootstrapWorkspaces() {
      const manager = await initializeWorkspaceStorageManager();
      if (cancelled) return;

      storageManagerRef.current = manager;
      setStorageMode(manager.mode);

      try {
        let all = await manager.listWorkspaces();
        if (all.length === 0) {
          const initial = await manager.createWorkspace({
            title: 'Untitled Brief Project',
            draftMessage: SAMPLE_CLIENT_REQUESTS[0].message,
            draftProjectType: SAMPLE_CLIENT_REQUESTS[0].projectType,
          });
          all = [initial];
        }

        const storedActiveId = await manager.getActiveWorkspaceId();
        const active = all.find((w) => w.id === storedActiveId) ?? all[0];
        if (active.id !== storedActiveId) {
          await manager.setActiveWorkspaceId(active.id);
        }

        const activeRevs = await manager.listRevisions(active.id);
        if (cancelled) return;

        setWorkspaces(all);
        applyWorkspaceToEditor(active, activeRevs);
        isHydratedRef.current = true;
        setSaveState(manager.mode === 'memory' ? 'memory_fallback' : 'saved');
      } catch (err) {
        if (cancelled) return;
        isHydratedRef.current = true;
        setStorageError(
          err instanceof Error
            ? err.message
            : 'Local workspace storage encountered an initialization error.'
        );
        setSaveState('error');
      }
    }

    void bootstrapWorkspaces();

    return () => {
      cancelled = true;
    };
  }, [applyWorkspaceToEditor]);

  useEffect(() => {
    if (!isHydratedRef.current) return;
    if (skipNextAutosaveRef.current) {
      skipNextAutosaveRef.current = false;
      return;
    }

    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
    }
    setSaveState('saving');
    autosaveTimerRef.current = setTimeout(() => {
      autosaveTimerRef.current = null;
      void persistSnapshotNow();
    }, AUTOSAVE_DELAY_MS);
  }, [
    message,
    projectType,
    auditResult,
    editedBrief,
    editedChecklist,
    editedQuestions,
    contradictionResolutions,
    clarificationStates,
    clarificationChanges,
    persistSnapshotNow,
  ]);

  useEffect(() => {
    function handleBeforeUnload() {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
        void persistSnapshotNow();
      }
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handleBeforeUnload);
    };
  }, [persistSnapshotNow]);

  useEffect(() => {
    if (!effectiveAuditResult || typeof IntersectionObserver === 'undefined') return;
    const sectionIds = [
      'section-conflicts',
      'section-audit',
      'section-brief',
      'section-checklist',
      'section-questions',
      'section-clarification-diff',
    ];
    const elements = sectionIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target?.id) {
          setActiveSectionId(visible[0].target.id);
        }
      },
      { rootMargin: '-18% 0px -65% 0px', threshold: 0.01 }
    );

    for (const el of elements) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [effectiveAuditResult, clarificationChanges.length]);

  function handleToggleTheme() {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle('dark', next);
    window.localStorage.setItem('briefready_theme', next ? 'dark' : 'light');
  }

  function handleLoadSample(sample: SampleClientRequest) {
    setMessage(sample.message);
    setProjectType(sample.projectType);
    setErrorMessage(null);
  }

  function handleClear() {
    setMessage('');
    setProjectType('auto');
    setErrorMessage(null);
    setAuditResult(null);
    setContradictionResolutions({});
    setClarificationStates({});
    setClarificationChanges([]);
    setSelectedQuestionIdsForReconcile([]);
    setReconcileError(null);
    setEditedBrief(null);
    setEditedChecklist([]);
    setEditedQuestions([]);
    setSelectedItemId(null);
  }

  async function handleAuditSubmit() {
    if (auditInFlightRef.current) {
      return;
    }
    if (cooldownUntilRef.current > Date.now()) {
      const waitSec = Math.max(1, Math.ceil((cooldownUntilRef.current - Date.now()) / 1000));
      setErrorMessage(
        `Free-tier AI requests are temporarily paused. Wait ${waitSec}s before retrying manually.`
      );
      return;
    }

    const trimmed = message.trim();
    if (trimmed.length === 0) {
      setErrorMessage(
        'Client message cannot be empty. Paste a client request or load a sample above.'
      );
      return;
    }
    if (trimmed.length < MIN_MESSAGE_LENGTH) {
      setErrorMessage(
        `Please enter at least ${MIN_MESSAGE_LENGTH} characters describing the project request.`
      );
      return;
    }
    if (message.length > MAX_MESSAGE_LENGTH) {
      setErrorMessage(
        `Client message exceeds ${MAX_MESSAGE_LENGTH.toLocaleString()} characters. Please trim unrelated text.`
      );
      return;
    }

    auditInFlightRef.current = true;
    setIsLoading(true);
    setErrorMessage(null);
    setJustCompletedAuditId(null);
    const requestController = new AbortController();
    let didTimeout = false;
    const timeoutHandle = setTimeout(() => {
      didTimeout = true;
      requestController.abort();
    }, CLIENT_API_TIMEOUT_MS);

    try {
      await flushPendingSave();
      const response = await fetch('/api/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, projectType }),
        signal: requestController.signal,
      });

      if (!response.ok) {
        const failure = await parseApiErrorResponse(response, 'audit');
        if (response.status === 429 && failure.retryAfterSeconds) {
          startQuotaCooldown(failure.retryAfterSeconds);
        }
        setErrorMessage(failure.message);
        return;
      }

      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        setErrorMessage(
          'Received an invalid response from the audit service. Your input and saved workspace remain preserved locally.'
        );
        return;
      }

      const result = payload as AuditResult;
      const manager = storageManagerRef.current;

      if (manager) {
        try {
          let targetId = activeWorkspaceId;
          if (!targetId) {
            const created = await manager.createWorkspace({
              draftMessage: message,
              draftProjectType: projectType,
            });
            targetId = created.id;
          }

          const { workspace } = await manager.recordAuditRevision(targetId, result);
          const refreshedList = await manager.listWorkspaces();
          const refreshedRevs = await manager.listRevisions(workspace.id);

          setWorkspaces(refreshedList);
          applyWorkspaceToEditor(workspace, refreshedRevs);
          setJustCompletedAuditId(result.auditId);
          setStorageError(null);
          setSaveState(manager.mode === 'memory' ? 'memory_fallback' : 'saved');
          showToast('Audit verified against original client request.');
          scrollToCompletionSummary();
          return;
        } catch (storageErr) {
          setStorageError(
            storageErr instanceof Error
              ? storageErr.message
              : 'Audit succeeded, but saving to local IndexedDB failed.'
          );
          setSaveState('error');
        }
      }

      skipNextAutosaveRef.current = true;
      setAuditResult(result);
      setJustCompletedAuditId(result.auditId);
      setContradictionResolutions({});
      setClarificationStates({});
      setClarificationChanges([]);
      setSelectedQuestionIdsForReconcile([]);
      setReconcileError(null);
      setEditedBrief({ ...result.brief });
      setEditedChecklist(result.checklist.map((c) => ({ ...c })));
      setEditedQuestions(result.questions.map((q) => ({ ...q })));
      setSelectedItemId(
        result.confirmedItems[0]?.id ?? result.unclearItems[0]?.id ?? null
      );
      showToast('Audit verified against original client request.');
      scrollToCompletionSummary();
    } catch (err) {
      setErrorMessage(mapFetchFailureMessage(err, 'audit', didTimeout));
    } finally {
      clearTimeout(timeoutHandle);
      auditInFlightRef.current = false;
      setIsLoading(false);
    }
  }

  async function handleCreateProject() {
    const manager = storageManagerRef.current;
    if (!manager) return;

    setIsStorageBusy(true);
    try {
      await flushPendingSave();
      const created = await manager.createWorkspace({
        title: `Project ${workspaces.length + 1}`,
        draftMessage: '',
        draftProjectType: 'auto',
      });
      const updatedList = await manager.listWorkspaces();
      setWorkspaces(updatedList);
      applyWorkspaceToEditor(created, []);
      setStorageError(null);
      setSaveState(manager.mode === 'memory' ? 'memory_fallback' : 'saved');
      setIsHistoryOpen(false);
      showToast(`Created "${created.title}".`);
    } catch (err) {
      setStorageError(err instanceof Error ? err.message : 'Unable to create project.');
      setSaveState('error');
    } finally {
      setIsStorageBusy(false);
    }
  }

  async function handleSelectProject(workspaceId: string) {
    const manager = storageManagerRef.current;
    if (!manager || workspaceId === activeWorkspaceId) {
      setIsHistoryOpen(false);
      return;
    }

    setIsStorageBusy(true);
    try {
      await flushPendingSave();
      await manager.setActiveWorkspaceId(workspaceId);
      const list = await manager.listWorkspaces();
      const target = list.find((w) => w.id === workspaceId);
      if (target) {
        const revs = await manager.listRevisions(target.id);
        setWorkspaces(list);
        applyWorkspaceToEditor(target, revs);
        showToast(`Switched to "${target.title}".`);
      }
      setIsHistoryOpen(false);
    } catch (err) {
      setStorageError(err instanceof Error ? err.message : 'Unable to switch project.');
      setSaveState('error');
    } finally {
      setIsStorageBusy(false);
    }
  }

  async function handleRenameProject(workspaceId: string, newTitle: string) {
    const manager = storageManagerRef.current;
    if (!manager) return;
    await flushPendingSave();
    const renamed = await manager.renameWorkspace(workspaceId, newTitle);
    const list = await manager.listWorkspaces();
    setWorkspaces(list);
    if (renamed.id === activeWorkspaceId) {
      setActiveWorkspaceId(renamed.id);
    }
  }

  async function handleDeleteProject(workspaceId: string) {
    const manager = storageManagerRef.current;
    if (!manager) return;
    setIsStorageBusy(true);
    try {
      if (workspaceId !== activeWorkspaceId) {
        await flushPendingSave();
      } else if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
      const { remaining, nextActiveWorkspace } = await manager.deleteWorkspace(workspaceId);
      if (nextActiveWorkspace) {
        const revs = await manager.listRevisions(nextActiveWorkspace.id);
        setWorkspaces(remaining);
        applyWorkspaceToEditor(nextActiveWorkspace, revs);
      } else {
        const fresh = await manager.createWorkspace({
          title: 'Untitled Brief Project',
          draftMessage: '',
          draftProjectType: 'auto',
        });
        setWorkspaces([fresh]);
        applyWorkspaceToEditor(fresh, []);
      }
      setStorageError(null);
      setSaveState(manager.mode === 'memory' ? 'memory_fallback' : 'saved');
    } finally {
      setIsStorageBusy(false);
    }
  }

  async function handleRestoreRevision(revisionId: string) {
    const manager = storageManagerRef.current;
    if (!manager || !activeWorkspaceId) return;
    setIsStorageBusy(true);
    try {
      await flushPendingSave();
      const restored = await manager.restoreRevision(activeWorkspaceId, revisionId);
      const list = await manager.listWorkspaces();
      const revs = await manager.listRevisions(activeWorkspaceId);
      setWorkspaces(list);
      applyWorkspaceToEditor(restored, revs);
      setStorageError(null);
      setSaveState(manager.mode === 'memory' ? 'memory_fallback' : 'saved');
    } finally {
      setIsStorageBusy(false);
    }
  }

  async function handleExportBackup() {
    const manager = storageManagerRef.current;
    if (!manager) return;
    await flushPendingSave();
    const backup = await manager.exportBackup();
    const json = JSON.stringify(backup, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `briefready-workspaces-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }

  async function handleImportBackup(rawText: string) {
    const manager = storageManagerRef.current;
    if (!manager) return;
    setIsStorageBusy(true);
    try {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
      const imported = await manager.importBackupJson(rawText);
      const revs = await manager.listRevisions(imported.activeWorkspace.id);
      setWorkspaces(imported.workspaces);
      applyWorkspaceToEditor(imported.activeWorkspace, revs);
      setStorageError(null);
      setSaveState(manager.mode === 'memory' ? 'memory_fallback' : 'saved');
    } finally {
      setIsStorageBusy(false);
    }
  }

  async function handleClearAllLocalData() {
    const manager = storageManagerRef.current;
    if (!manager) return;
    setIsStorageBusy(true);
    try {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
      await manager.clearAllData();
      const fresh = await manager.createWorkspace({
        title: 'Untitled Brief Project',
        draftMessage: '',
        draftProjectType: 'auto',
      });
      setWorkspaces([fresh]);
      applyWorkspaceToEditor(fresh, []);
      setStorageError(null);
      setSaveState(manager.mode === 'memory' ? 'memory_fallback' : 'saved');
    } finally {
      setIsStorageBusy(false);
    }
  }

  function handleResolveContradiction(
    groupId: string,
    status: ContradictionResolutionStatus,
    customNote?: string
  ) {
    if (!auditResult) return;

    const nextResolutions: Record<string, ContradictionResolutionRecord> = {
      ...contradictionResolutions,
    };

    if (status === 'unresolved') {
      delete nextResolutions[groupId];
    } else {
      nextResolutions[groupId] = {
        status,
        customNote: customNote?.trim() || undefined,
        updatedAt: new Date().toISOString(),
      };
    }

    const previousGeneratedBrief = effectiveAuditResult?.brief ?? auditResult.brief;
    const resolved = resolveAuditContradictions(auditResult, nextResolutions);
    setContradictionResolutions(nextResolutions);

    // Preserve user-edited brief fields while updating unmodified fields to the resolved output
    const nextBrief: ProjectBriefData = { ...resolved.brief };
    if (editedBrief) {
      for (const key of Object.keys(resolved.brief) as Array<keyof ProjectBriefData>) {
        if (editedBrief[key] !== previousGeneratedBrief[key]) {
          nextBrief[key] = editedBrief[key];
        }
      }
    }
    setEditedBrief(nextBrief);

    const existingCompletedByText = new Map(
      editedChecklist.map((item) => [item.text, item.completed])
    );
    const customItems = editedChecklist.filter((item) => item.kind === 'custom');
    const mergedChecklist = [
      ...resolved.checklist.map((item) => ({
        ...item,
        completed: existingCompletedByText.get(item.text) ?? item.completed,
      })),
      ...customItems,
    ];
    setEditedChecklist(mergedChecklist);

    // Preserve edited question text and retained answered/resolved/skipped question records
    const prevQuestionById = new Map(editedQuestions.map((q) => [q.id, q]));
    const prevGeneratedQuestionById = new Map(
      (effectiveAuditResult?.questions ?? auditResult.questions).map((q) => [q.id, q])
    );
    const resolvedQuestionIds = new Set(resolved.questions.map((q) => q.id));
    const retainedHistoryQuestions = editedQuestions.filter((q) => {
      const st = clarificationStates[q.id]?.status ?? 'open';
      return (
        (st === 'resolved' || st === 'skipped' || st === 'answered') &&
        !resolvedQuestionIds.has(q.id)
      );
    });
    const mergedQuestions: ClientQuestion[] = [
      ...resolved.questions.map((q) => {
        const prevEdited = prevQuestionById.get(q.id);
        const prevGen = prevGeneratedQuestionById.get(q.id);
        if (prevEdited && prevGen && prevEdited.question !== prevGen.question) {
          return { ...q, question: prevEdited.question };
        }
        return { ...q };
      }),
      ...retainedHistoryQuestions,
    ].map((q, idx) => ({
      ...q,
      priority: idx + 1,
    }));
    setEditedQuestions(mergedQuestions);
    showToast(
      status === 'unresolved'
        ? 'Conflict reset to Unresolved.'
        : 'Conflict decision applied to brief and readiness.'
    );
  }

  function handleBriefFieldChange(key: keyof ProjectBriefData, value: string) {
    setEditedBrief((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  function handleResetBrief() {
    if (effectiveAuditResult) {
      setEditedBrief({ ...effectiveAuditResult.brief });
      showToast('Project brief reset to verified audit output.');
    }
  }

  function handleToggleChecklistItem(id: string) {
    setEditedChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, completed: !item.completed } : item))
    );
  }

  function handleEditChecklistText(id: string, text: string) {
    setEditedChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, text } : item))
    );
  }

  function handleAddChecklistItem(
    text: string,
    kind: 'confirmed_deliverable' | 'unresolved_decision' | 'custom'
  ) {
    setEditedChecklist((prev) => [
      ...prev,
      {
        id: `chk-user-${Date.now()}`,
        text,
        kind,
        completed: false,
      },
    ]);
  }

  function handleRemoveChecklistItem(id: string) {
    setEditedChecklist((prev) => prev.filter((item) => item.id !== id));
  }

  function handleEditQuestion(id: string, value: string) {
    setEditedQuestions((prev) =>
      prev.map((q) => (q.id === id ? { ...q, question: value } : q))
    );
  }

  function handleRemoveQuestion(id: string) {
    setEditedQuestions((prev) =>
      prev
        .filter((q) => q.id !== id)
        .map((q, idx) => ({ ...q, priority: idx + 1 }))
    );
    setSelectedQuestionIdsForReconcile((prev) => prev.filter((qId) => qId !== id));
  }

  function ensureQuestionState(
    map: Record<string, ClarificationQuestionState>,
    questionId: string
  ): ClarificationQuestionState {
    return (
      map[questionId] ?? {
        questionId,
        status: 'open',
        replyHistory: [],
        affectedItemIds: [],
      }
    );
  }

  function handleMarkQuestionSent(questionId: string) {
    const now = new Date().toISOString();
    setClarificationStates((prev) => {
      const current = ensureQuestionState(prev, questionId);
      return {
        ...prev,
        [questionId]: {
          ...current,
          status: 'sent',
          sentAt: now,
        },
      };
    });
  }

  function handleReopenQuestion(questionId: string) {
    setClarificationStates((prev) => {
      const current = ensureQuestionState(prev, questionId);
      return {
        ...prev,
        [questionId]: {
          ...current,
          status: current.replyHistory.length > 0 ? 'answered' : 'open',
          skippedReason: undefined,
          skippedAt: undefined,
        },
      };
    });
  }

  function handleSkipQuestion(questionId: string, reason: string) {
    const now = new Date().toISOString();
    setClarificationStates((prev) => {
      const current = ensureQuestionState(prev, questionId);
      return {
        ...prev,
        [questionId]: {
          ...current,
          status: 'skipped',
          skippedReason: reason,
          skippedAt: now,
        },
      };
    });
    setSelectedQuestionIdsForReconcile((prev) => prev.filter((id) => id !== questionId));
  }

  function handleReplyDraftChange(questionId: string, draft: string) {
    setClarificationStates((prev) => {
      const current = ensureQuestionState(prev, questionId);
      return {
        ...prev,
        [questionId]: {
          ...current,
          replyDraft: draft,
        },
      };
    });
    if (draft.trim().length >= 2) {
      setSelectedQuestionIdsForReconcile((prev) =>
        prev.includes(questionId) ? prev : [...prev, questionId]
      );
    } else {
      setSelectedQuestionIdsForReconcile((prev) => prev.filter((id) => id !== questionId));
    }
    setReconcileError(null);
  }

  function handleToggleSelectForReconcile(questionId: string) {
    setSelectedQuestionIdsForReconcile((prev) =>
      prev.includes(questionId) ? prev.filter((id) => id !== questionId) : [...prev, questionId]
    );
  }

  async function handleReconcileReplies(overrideQuestionIds?: string[]) {
    if (!effectiveAuditResult || reconcileInFlightRef.current) return;
    if (cooldownUntilRef.current > Date.now()) {
      const waitSec = Math.max(1, Math.ceil((cooldownUntilRef.current - Date.now()) / 1000));
      setReconcileError(
        `Free-tier AI requests are temporarily paused. Wait ${waitSec}s before retrying manually. Your reply drafts remain saved.`
      );
      return;
    }

    const targetIds = overrideQuestionIds ?? selectedQuestionIdsForReconcile;
    const repliesToSubmit = targetIds
      .map((qId) => ({
        questionId: qId,
        replyText: (clarificationStates[qId]?.replyDraft ?? '').trim(),
      }))
      .filter((entry) => entry.replyText.length > 0);

    if (repliesToSubmit.length === 0) {
      setReconcileError('Enter at least one non-empty client reply before reconciling.');
      return;
    }

    reconcileInFlightRef.current = true;
    setIsReconciling(true);
    setReconcileError(null);
    const requestController = new AbortController();
    let didTimeout = false;
    const timeoutHandle = setTimeout(() => {
      didTimeout = true;
      requestController.abort();
    }, CLIENT_API_TIMEOUT_MS);

    try {
      await flushPendingSave();

      // Send current visible question list inside baseAudit so follow-up replies to already-answered/resolved questions validate cleanly
      const baseAuditForRequest: AuditResult = {
        ...effectiveAuditResult,
        questions: editedQuestions,
      };

      const response = await fetch('/api/audit/clarify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseAudit: baseAuditForRequest,
          selectedQuestionIds: repliesToSubmit.map((r) => r.questionId),
          replies: repliesToSubmit,
          contradictionResolutions,
        }),
        signal: requestController.signal,
      });

      if (!response.ok) {
        const failure = await parseApiErrorResponse(response, 'clarify');
        if (response.status === 429 && failure.retryAfterSeconds) {
          startQuotaCooldown(failure.retryAfterSeconds);
        }
        setReconcileError(failure.message);
        return;
      }

      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        setReconcileError(
          'Received an invalid response from the clarification service. Your reply drafts remain saved locally.'
        );
        return;
      }

      const reconciled = payload as ClarificationReconciliationResult;
      const now = reconciled.reconciledAt;
      const statusMap = new Map(
        reconciled.updatedQuestionStatuses.map((s) => [s.questionId, s])
      );
      const questionMetaMap = new Map(editedQuestions.map((q) => [q.id, q]));

      const nextClarificationStates: Record<string, ClarificationQuestionState> = {
        ...clarificationStates,
      };

      for (const submitted of repliesToSubmit) {
        const prevState = ensureQuestionState(nextClarificationStates, submitted.questionId);
        const qMeta = questionMetaMap.get(submitted.questionId);
        const outcome = statusMap.get(submitted.questionId);
        const replyRecord: ClarificationReplyRecord = {
          id: `reply-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          questionId: submitted.questionId,
          questionText: qMeta?.question ?? '',
          questionTopic: qMeta?.topic ?? 'Clarification',
          replyText: submitted.replyText,
          recordedAt: now,
        };

        nextClarificationStates[submitted.questionId] = {
          ...prevState,
          status: outcome?.status ?? 'answered',
          replyDraft: '',
          latestReply: replyRecord,
          replyHistory: [...prevState.replyHistory, replyRecord],
          reconciledAt: now,
          affectedItemIds: Array.from(
            new Set([...prevState.affectedItemIds, ...(outcome?.affectedItemIds ?? [])])
          ),
        };
      }

      // Preserve resolved/skipped/answered cards from editedQuestions while merging new follow-up/remaining open questions
      const updatedQuestionsById = new Map(
        reconciled.updatedAudit.questions.map((q) => [q.id, q])
      );
      const retainedHistoryQuestions = editedQuestions.filter((q) => {
        const st = nextClarificationStates[q.id]?.status ?? 'open';
        return (
          (st === 'resolved' || st === 'skipped' || st === 'answered') &&
          !updatedQuestionsById.has(q.id)
        );
      });
      const mergedQuestions: ClientQuestion[] = [
        ...reconciled.updatedAudit.questions,
        ...retainedHistoryQuestions,
      ].map((q, idx) => ({
        ...q,
        priority: idx + 1,
      }));

      const nextChanges = reconciled.updatedAudit.clarificationChanges ?? [];
      const customChecklistItems = editedChecklist.filter((item) => item.kind === 'custom');
      const existingCompletedByText = new Map(
        editedChecklist.map((item) => [item.text, item.completed])
      );
      const mergedChecklist = [
        ...reconciled.updatedAudit.checklist.map((item) => ({
          ...item,
          completed: existingCompletedByText.get(item.text) ?? item.completed,
        })),
        ...customChecklistItems,
      ];

      const manager = storageManagerRef.current;
      if (manager && activeWorkspaceId) {
        try {
          const revLabel = `Clarification · ${reconciled.updatedAudit.readiness.readinessScore}% (${repliesToSubmit.length} reply)`;
          const { workspace } = await manager.recordAuditRevision(
            activeWorkspaceId,
            reconciled.updatedAudit,
            revLabel,
            {
              contradictionResolutions,
              clarificationStates: nextClarificationStates,
              clarificationChanges: nextChanges,
              editedChecklist: mergedChecklist,
              editedQuestions: mergedQuestions,
            }
          );
          const refreshedList = await manager.listWorkspaces();
          const refreshedRevs = await manager.listRevisions(workspace.id);
          setWorkspaces(refreshedList);
          applyWorkspaceToEditor(workspace, refreshedRevs);
          setStorageError(null);
          setSaveState(manager.mode === 'memory' ? 'memory_fallback' : 'saved');
          showToast(
            `Reconciled ${repliesToSubmit.length} client ${repliesToSubmit.length === 1 ? 'reply' : 'replies'} into a new revision.`
          );
          return;
        } catch (storageErr) {
          setStorageError(
            storageErr instanceof Error
              ? storageErr.message
              : 'Reconciliation succeeded, but saving to IndexedDB failed.'
          );
          setSaveState('error');
        }
      }

      skipNextAutosaveRef.current = true;
      setAuditResult(reconciled.updatedAudit);
      setClarificationStates(nextClarificationStates);
      setClarificationChanges(nextChanges);
      setSelectedQuestionIdsForReconcile([]);
      setEditedBrief({ ...reconciled.updatedAudit.brief });
      setEditedChecklist(mergedChecklist);
      setEditedQuestions(mergedQuestions);
      showToast(
        `Reconciled ${repliesToSubmit.length} client ${repliesToSubmit.length === 1 ? 'reply' : 'replies'}.`
      );
    } catch (err) {
      setReconcileError(mapFetchFailureMessage(err, 'clarify', didTimeout));
    } finally {
      clearTimeout(timeoutHandle);
      reconcileInFlightRef.current = false;
      setIsReconciling(false);
    }
  }

  function handleDownloadAuditTxt() {
    if (!effectiveAuditResult || !editedBrief) return;
    const content = formatCompleteAuditText(
      effectiveAuditResult,
      editedBrief,
      editedChecklist,
      editedQuestions
    );
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `briefready-audit-${effectiveAuditResult.auditId.slice(0, 8)}.txt`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) ?? null;

  const tourContext = useMemo<TourContextSnapshot>(() => {
    const groups = effectiveAuditResult?.contradictionGroups ?? [];
    const unresolvedCount =
      effectiveAuditResult?.readiness.unresolvedContradictionCount ??
      groups.filter((g) => g.resolutionStatus === 'unresolved').length;

    return {
      hasAuditResult: Boolean(effectiveAuditResult && editedBrief),
      sampleCount: SAMPLE_CLIENT_REQUESTS.length,
      confirmedCount: effectiveAuditResult?.confirmedItems.length ?? 0,
      unclearCount: effectiveAuditResult?.unclearItems.length ?? 0,
      missingCount: effectiveAuditResult?.missingItems.length ?? 0,
      contradictionCount: groups.length,
      unresolvedContradictionCount: unresolvedCount,
      questionCount: editedQuestions.length,
      checklistCount: editedChecklist.length,
    };
  }, [effectiveAuditResult, editedBrief, editedQuestions.length, editedChecklist.length]);

  const handleStartTour = useCallback(() => {
    setTourStepIndex(0);
    setIsTourOpen(true);
  }, []);

  return (
    <div className="bg-canvas-gradient flex min-h-screen flex-col overflow-x-clip text-[#252923] dark:text-[#F3F2EC]">
      <HeaderBar
        isDark={isDark}
        onToggleTheme={handleToggleTheme}
        geminiConfigured={geminiConfigured}
        projectCount={workspaces.length}
        saveState={saveState}
        onOpenHistory={() => setIsHistoryOpen(true)}
      />

      <ProjectHistoryDrawer
        isOpen={isHistoryOpen}
        storageMode={storageMode}
        storageError={storageError}
        workspaces={workspaces}
        activeWorkspaceId={activeWorkspaceId}
        revisions={revisions}
        isBusy={isStorageBusy}
        onClose={() => setIsHistoryOpen(false)}
        onCreateProject={handleCreateProject}
        onSelectProject={handleSelectProject}
        onRenameProject={handleRenameProject}
        onDeleteProject={handleDeleteProject}
        onRestoreRevision={handleRestoreRevision}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        onClearAllLocalData={handleClearAllLocalData}
      />

      {/* First Impression Hero Stage + Sample Product Preview */}
      <section className="bg-hero-gradient relative overflow-hidden pt-8 pb-20 text-white sm:pt-10 sm:pb-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
            <div className="animate-editorial-enter lg:col-span-6">
              <div className="mb-3 flex items-center gap-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#C7A66A]">
                <span className="h-px w-6 bg-[#C7A66A]" aria-hidden="true" />
                <span>Evidence-Backed Requirement Auditor</span>
              </div>

              <h1 className="font-display text-3xl font-extrabold leading-[1.12] tracking-[-0.03em] text-white sm:text-4xl lg:text-[42px]">
                Stop guessing.{' '}
                <span className="italic font-semibold text-[#E8D2A4]">
                  Start building with clarity.
                </span>
              </h1>

              <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-[#DCE6DF]">
                BriefReady transforms vague client requests into verified project briefs,
                deliverables checklists, and prioritized client questions—tracing every confirmed
                requirement to an exact source quote while keeping unresolved scope strictly marked{' '}
                <span className="font-medium text-white">To be confirmed</span>.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={scrollToAuditConsole}
                  className="br-interactive-btn inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#F6F5EF] px-5 py-2.5 text-sm font-semibold text-[#203A30] shadow-[0_6px_18px_rgba(0,0,0,0.2)] hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E8D2A4] cursor-pointer"
                >
                  <span>Start Your Audit</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>

                <a
                  href="#section-how-it-works"
                  className="br-interactive-btn inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-medium text-white backdrop-blur-sm hover:border-white/40 hover:bg-white/16 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                >
                  <span>Explore How It Works</span>
                </a>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#CBD6CE]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#C7A66A]" aria-hidden="true" />
                  Verbatim Quote Verification
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <GitBranch className="h-3.5 w-3.5 text-[#C7A66A]" aria-hidden="true" />
                  Contradiction Detection
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ClipboardCheck className="h-3.5 w-3.5 text-[#C7A66A]" aria-hidden="true" />
                  Client Clarification Loop
                </span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <HeroSamplePreview />
            </div>
          </div>
        </div>
      </section>

      <main className="relative z-10 mx-auto -mt-12 flex w-full max-w-7xl flex-1 flex-col gap-8 px-4 pb-12 sm:-mt-14 sm:px-6 lg:px-8">
        <MessageInputPanel
          message={message}
          projectType={projectType}
          isLoading={isLoading}
          errorMessage={errorMessage}
          cooldownSeconds={cooldownSeconds}
          workspaceTitle={activeWorkspace?.title}
          onMessageChange={setMessage}
          onProjectTypeChange={setProjectType}
          onLoadSample={handleLoadSample}
          onClear={handleClear}
          onSubmit={handleAuditSubmit}
        />

        {isLoading && (
          <section
            aria-label="Auditing in progress"
            className="animate-editorial-enter flex flex-col gap-5"
          >
            <div className="rounded-2xl border border-[#E2DFD4] bg-white p-5 shadow-[0_8px_28px_rgba(32,58,48,0.06)] sm:p-6 dark:border-[#28332C] dark:bg-[#171E1A]">
              <div className="flex items-center gap-3">
                <Loader2
                  className="h-4 w-4 shrink-0 animate-spin text-[#203A30] dark:text-[#C7A66A]"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-display text-base font-bold text-[#252923] dark:text-[#F3F2EC]">
                    Verifying requirements against source evidence…
                  </p>
                  <p className="mt-0.5 text-xs text-[#676A61] dark:text-[#A2A69C]">
                    Structured extraction → Verbatim quote &amp; semantic verification → Contradiction
                    &amp; baseline checks
                  </p>
                </div>
              </div>
              <div className="mt-4 h-2 w-full animate-pulse rounded-full bg-[#ECEAE0] dark:bg-[#242D28]" />
            </div>

            <div className="grid grid-cols-1 gap-7 lg:grid-cols-12">
              <div className="h-64 animate-pulse rounded-2xl border border-[#E2DFD4] bg-white/80 p-5 lg:col-span-5 dark:border-[#28332C] dark:bg-[#171E1A]" />
              <div className="flex flex-col gap-4 lg:col-span-7">
                <div className="h-11 animate-pulse rounded-xl border border-[#E2DFD4] bg-white/80 dark:border-[#28332C] dark:bg-[#171E1A]" />
                <div className="h-40 animate-pulse rounded-2xl border border-[#E2DFD4] bg-white/80 dark:border-[#28332C] dark:bg-[#171E1A]" />
                <div className="h-32 animate-pulse rounded-2xl border border-[#E2DFD4] bg-white/80 dark:border-[#28332C] dark:bg-[#171E1A]" />
              </div>
            </div>
          </section>
        )}

        {!isLoading && effectiveAuditResult && editedBrief && (
          <div className="animate-editorial-enter flex flex-col gap-7">
            <ReadinessBar
              auditResult={effectiveAuditResult}
              editedBrief={editedBrief}
              editedChecklist={editedChecklist}
              editedQuestions={editedQuestions}
              clarificationStates={clarificationStates}
              clarificationChanges={clarificationChanges}
              hasFreshCompletion={justCompletedAuditId === effectiveAuditResult.auditId}
              hasActiveError={Boolean(errorMessage)}
              sectionRef={completionRef}
              getCompleteAuditText={() =>
                formatCompleteAuditText(
                  effectiveAuditResult,
                  editedBrief,
                  editedChecklist,
                  editedQuestions
                )
              }
              onDownloadMarkdown={handleDownloadAuditTxt}
              onNavigateSection={setActiveSectionId}
            />

            {/* Two-column Side-by-Side Audit Workspace */}
            <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-12">
              <div className="br-sticky-scroll lg:sticky lg:top-20 lg:col-span-5 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:pr-1">
                <SourceMessagePanel
                  originalMessage={effectiveAuditResult.originalMessage}
                  highlights={effectiveAuditResult.highlights}
                  missingItems={effectiveAuditResult.missingItems}
                  alerts={effectiveAuditResult.alerts}
                  selectedItemId={selectedItemId}
                  onSelectItem={setSelectedItemId}
                />
              </div>

              <div className="flex min-w-0 flex-col gap-6 lg:col-span-7">
                <nav
                  aria-label="Audit output sections"
                  className="lg:sticky lg:top-20 z-20 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2DFD4] bg-white/95 px-3.5 py-2.5 shadow-[0_4px_14px_rgba(32,58,48,0.06)] backdrop-blur-md dark:border-[#28332C] dark:bg-[#171E1A]/95"
                >
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="mr-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#47745B] dark:text-[#C7A66A]">
                      Workspace
                    </span>
                    {[
                      ...((effectiveAuditResult.contradictionGroups?.length ?? 0) > 0 ||
                      (effectiveAuditResult.dependencySuggestions?.length ?? 0) > 0
                        ? [{ id: 'section-conflicts', href: '#section-conflicts', label: 'Conflicts' }]
                        : []),
                      { id: 'section-audit', href: '#section-audit', label: 'Verification' },
                      { id: 'section-brief', href: '#section-brief', label: 'Project Brief' },
                      { id: 'section-checklist', href: '#section-checklist', label: 'Checklist' },
                      { id: 'section-questions', href: '#section-questions', label: 'Questions' },
                      ...(clarificationChanges.length > 0
                        ? [
                            {
                              id: 'section-clarification-diff',
                              href: '#section-clarification-diff',
                              label: 'Comparison',
                            },
                          ]
                        : []),
                    ].map((nav) => {
                      const isActive = activeSectionId === nav.id;
                      return (
                        <a
                          key={nav.href}
                          href={nav.href}
                          onClick={() => setActiveSectionId(nav.id)}
                          aria-current={isActive ? 'true' : undefined}
                          className={`br-interactive-btn rounded-lg px-2.5 py-1 text-xs font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30]/70 ${
                            isActive
                              ? 'bg-[#203A30] text-white shadow-xs dark:bg-[#47745B] dark:text-white'
                              : 'text-[#676A61] hover:bg-[#E6E9DD] hover:text-[#203A30] dark:text-[#A2A69C] dark:hover:bg-[#202A24] dark:hover:text-[#F3F2EC]'
                          }`}
                        >
                          {nav.label}
                        </a>
                      );
                    })}
                  </div>

                  <a
                    href="#section-input"
                    className="br-interactive-btn inline-flex items-center gap-1 rounded-lg border border-[#E2DFD4] bg-[#F6F5EF] px-2 py-1 text-[11px] font-medium text-[#203A30] hover:border-[#47745B]/50 hover:bg-[#E6E9DD] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30]/70 dark:border-[#28332C] dark:bg-[#121814] dark:text-[#DCE6DB]"
                    title="Jump back to Raw Client Message editor"
                  >
                    <ArrowUp className="h-3 w-3" aria-hidden="true" />
                    <span>Edit Input</span>
                  </a>
                </nav>

                <RevealSection>
                  <ContradictionResolutionPanel
                    contradictionGroups={effectiveAuditResult.contradictionGroups ?? []}
                    dependencySuggestions={effectiveAuditResult.dependencySuggestions ?? []}
                    onResolve={handleResolveContradiction}
                    onSelectItem={setSelectedItemId}
                  />
                </RevealSection>

                <RevealSection>
                  <AuditReviewPanel
                    confirmedItems={effectiveAuditResult.confirmedItems}
                    unclearItems={effectiveAuditResult.unclearItems}
                    missingItems={effectiveAuditResult.missingItems}
                    selectedItemId={selectedItemId}
                    onSelectItem={setSelectedItemId}
                  />
                </RevealSection>

                <RevealSection>
                  <EditableBriefPanel
                    brief={editedBrief}
                    onChangeField={handleBriefFieldChange}
                    onReset={handleResetBrief}
                  />
                </RevealSection>

                <RevealSection>
                  <DeliverablesChecklistPanel
                    items={editedChecklist}
                    onToggle={handleToggleChecklistItem}
                    onEditText={handleEditChecklistText}
                    onAdd={handleAddChecklistItem}
                    onRemove={handleRemoveChecklistItem}
                  />
                </RevealSection>

                <RevealSection>
                  <ClientQuestionsPanel
                    questions={editedQuestions}
                    clarificationStates={clarificationStates}
                    selectedQuestionIdsForReconcile={selectedQuestionIdsForReconcile}
                    isReconciling={isReconciling}
                    reconcileError={reconcileError}
                    cooldownSeconds={cooldownSeconds}
                    onEditQuestion={handleEditQuestion}
                    onRemoveQuestion={handleRemoveQuestion}
                    onMarkSent={handleMarkQuestionSent}
                    onReopenQuestion={handleReopenQuestion}
                    onSkipQuestion={handleSkipQuestion}
                    onReplyDraftChange={handleReplyDraftChange}
                    onToggleSelectForReconcile={handleToggleSelectForReconcile}
                    onReconcileSelected={handleReconcileReplies}
                  />
                </RevealSection>

                <RevealSection>
                  <ClarificationComparisonPanel changes={clarificationChanges} />
                </RevealSection>
              </div>
            </div>
          </div>
        )}

        {!isLoading && (
          <section
            id="section-how-it-works"
            aria-label="How BriefReady works"
            className="animate-editorial-enter scroll-mt-24 rounded-2xl border border-[#E2DFD4] bg-white/90 px-5 py-5 shadow-[0_4px_16px_rgba(32,58,48,0.04)] sm:px-6 dark:border-[#28332C] dark:bg-[#171E1A]/90"
          >
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#47745B] dark:text-[#C7A66A]">
                  How It Works
                </span>
                <h2 className="font-display text-base font-bold tracking-tight text-[#252923] dark:text-[#F3F2EC]">
                  Four-stage deterministic verification workflow
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleStartTour}
                  aria-haspopup="dialog"
                  className="br-interactive-btn inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#B6C8BA] bg-[#E6E9DD]/75 px-3 py-1.5 text-xs font-semibold text-[#203A30] hover:bg-[#E6E9DD] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30]/75 cursor-pointer dark:border-[#3A5344] dark:bg-[#1F2D25] dark:text-[#DCE6DB]"
                >
                  <Compass className="h-3.5 w-3.5 text-[#47745B] dark:text-[#C7A66A]" aria-hidden="true" />
                  <span>Take a Tour</span>
                </button>
                <button
                  type="button"
                  onClick={scrollToAuditConsole}
                  className="text-xs font-semibold text-[#203A30] underline-offset-4 hover:underline cursor-pointer dark:text-[#9FC1AC]"
                >
                  Jump to Audit Console
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  icon: ShieldCheck,
                  title: '1. Verbatim Verification',
                  desc: 'Confirmed points require exact matching source quotes.',
                },
                {
                  icon: GitBranch,
                  title: '2. Conflicts & Feasibility',
                  desc: 'Flags scope, timeline, budget, and policy contradictions.',
                },
                {
                  icon: ClipboardCheck,
                  title: '3. Editable Brief & Checklist',
                  desc: 'Absent decisions stay marked To be confirmed.',
                },
                {
                  icon: MessageSquareReply,
                  title: '4. Client Reply Loop',
                  desc: 'Track follow-ups and reconcile answers with before/after diffs.',
                },
              ].map((step, idx) => {
                const StepIcon = step.icon;
                return (
                  <RevealSection key={step.title} staggerIndex={idx} distance="sm" className="h-full">
                    <div className="flex h-full items-start gap-2.5 rounded-xl border border-[#E2DFD4]/80 bg-[#F6F5EF]/70 p-3 dark:border-[#28332C] dark:bg-[#121814]">
                      <StepIcon
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#47745B] dark:text-[#C7A66A]"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#252923] dark:text-[#F3F2EC]">
                          {step.title}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-snug text-[#676A61] dark:text-[#A2A69C]">
                          {step.desc}
                        </p>
                      </div>
                    </div>
                  </RevealSection>
                );
              })}
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-[#E2DFD4] bg-[#F6F5EF]/90 py-5 text-xs text-[#676A61] dark:border-[#28332C] dark:bg-[#111613] dark:text-[#A2A69C]">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-2 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#47745B] dark:text-[#8FB09C]" />
            <span className="font-display text-sm font-bold whitespace-nowrap text-[#252923] dark:text-[#F3F2EC]">
              BriefReady
            </span>
            <span>
              · Team ZeroDivision (Jaimin Poojara — Team Leader &amp; Dhruv Viramgama — Team Member, Parul University)
            </span>
          </div>
          <span className="text-[11px] sm:text-right">
            TryHackingMe Hackathon Round 3 · Core Rule: Never Guess Missing Details
          </span>
        </div>
      </footer>

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="animate-toast-enter fixed right-4 bottom-4 left-4 z-40 mx-auto flex max-w-sm items-center justify-between gap-3 rounded-xl border border-[#203A30] bg-[#203A30] px-4 py-2.5 text-xs font-medium text-white shadow-[0_10px_28px_rgba(32,58,48,0.28)] sm:left-auto dark:border-[#47745B] dark:bg-[#1D3127]"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#C7A66A]" aria-hidden="true" />
            <span>{toastMessage}</span>
          </span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            aria-label="Dismiss status notification"
            className="rounded p-0.5 text-white/80 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      <ProductTourOverlay
        isOpen={isTourOpen}
        stepIndex={tourStepIndex}
        context={tourContext}
        onChangeStep={setTourStepIndex}
        onClose={() => setIsTourOpen(false)}
      />
    </div>
  );
}
