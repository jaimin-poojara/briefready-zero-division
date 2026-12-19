'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Database,
  Download,
  FolderPlus,
  History,
  Pencil,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { searchWorkspaces } from '@/lib/storage/workspace-db';
import { resolveAuditContradictions } from '@/lib/verification/contradiction-resolver';
import type {
  AuditRevision,
  ProjectWorkspace,
  StorageBackendMode,
} from '@/types/audit';

interface ProjectHistoryDrawerProps {
  isOpen: boolean;
  storageMode: StorageBackendMode;
  storageError: string | null;
  workspaces: ProjectWorkspace[];
  activeWorkspaceId: string | null;
  revisions: AuditRevision[];
  isBusy: boolean;
  onClose: () => void;
  onCreateProject: () => void;
  onSelectProject: (workspaceId: string) => void;
  onRenameProject: (workspaceId: string, newTitle: string) => Promise<void>;
  onDeleteProject: (workspaceId: string) => Promise<void>;
  onRestoreRevision: (revisionId: string) => Promise<void>;
  onExportBackup: () => Promise<void>;
  onImportBackup: (rawText: string) => Promise<void>;
  onClearAllLocalData: () => Promise<void>;
}

function formatShortTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ProjectHistoryDrawer({
  isOpen,
  storageMode,
  storageError,
  workspaces,
  activeWorkspaceId,
  revisions,
  isBusy,
  onClose,
  onCreateProject,
  onSelectProject,
  onRenameProject,
  onDeleteProject,
  onRestoreRevision,
  onExportBackup,
  onImportBackup,
  onClearAllLocalData,
}: ProjectHistoryDrawerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(
    null
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      searchInputRef.current?.focus();
    }, 60);
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  const filteredWorkspaces = searchWorkspaces(workspaces, searchQuery);
  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) ?? null;

  function startRename(ws: ProjectWorkspace) {
    setEditingId(ws.id);
    setEditingTitle(ws.title);
    setConfirmDeleteId(null);
  }

  async function commitRename(id: string) {
    const trimmed = editingTitle.trim();
    if (!trimmed) return;
    try {
      await onRenameProject(id, trimmed);
      setEditingId(null);
      setFeedback({ kind: 'success', text: 'Project renamed.' });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to rename project.',
      });
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      await onImportBackup(text);
      setFeedback({ kind: 'success', text: `Imported backup from "${file.name}".` });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to import JSON backup.',
      });
    }
  }

  async function handleExportClick() {
    try {
      await onExportBackup();
      setFeedback({ kind: 'success', text: 'JSON backup downloaded.' });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to export backup.',
      });
    }
  }

  return (
    <div
      className={`fixed inset-0 z-50 transition-[opacity,visibility] duration-200 ${
        isOpen
          ? 'visible pointer-events-auto opacity-100'
          : 'invisible pointer-events-none opacity-0'
      }`}
      aria-hidden={!isOpen}
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-[#141A16]/45 backdrop-blur-[2px]"
      />

      {/* Drawer Panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Local workspaces and audit history"
        className={`absolute inset-y-0 right-0 flex h-full w-full max-w-[min(28rem,100%)] flex-col border-l border-[#E2DFD4] bg-[#F6F5EF] shadow-2xl transition-transform duration-200 ease-out dark:border-[#28332C] dark:bg-[#111613] ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E2DFD4] bg-white px-4 py-4 sm:px-5 dark:border-[#28332C] dark:bg-[#171E1A]">
          <div>
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-[#203A30] dark:text-[#8FB09C]" aria-hidden="true" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#47745B] dark:text-[#C7A66A]">
                Local Workspace Store
              </span>
              <span
                className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                  storageMode === 'indexeddb'
                    ? 'border-[#B6C8BA] bg-[#E6E9DD] text-[#203A30] dark:border-[#3A5344] dark:bg-[#1F2D25] dark:text-[#DCE6DB]'
                    : 'border-[#E6CFA0] bg-[#FBF4E4] text-[#8A5A16] dark:border-[#5D4926] dark:bg-[#262015] dark:text-[#E5C27D]'
                }`}
              >
                {storageMode === 'indexeddb' ? 'IndexedDB' : 'Memory Fallback'}
              </span>
            </div>
            <h2 className="mt-1 font-display text-lg font-bold tracking-tight text-[#252923] dark:text-[#F3F2EC]">
              Projects &amp; Audit History
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close workspace history drawer"
            className="br-interactive-btn flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2DFD4] bg-[#F6F5EF] text-[#676A61] hover:border-[#C8C4B6] hover:text-[#252923] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30]/70 dark:border-[#28332C] dark:bg-[#121814] dark:text-[#A2A69C] dark:hover:text-[#F3F2EC] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Action Bar: New + Backup/Restore + Search */}
        <div className="flex flex-col gap-3 border-b border-[#E2DFD4] bg-white/70 px-4 py-3.5 sm:px-5 dark:border-[#28332C] dark:bg-[#141A16]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={onCreateProject}
              className="btn-brand-gradient inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-white shadow-sm transition-all disabled:opacity-50 cursor-pointer"
            >
              <FolderPlus className="h-3.5 w-3.5 text-[#C7A66A]" aria-hidden="true" />
              <span>New Project</span>
            </button>

            <button
              type="button"
              disabled={isBusy || workspaces.length === 0}
              onClick={handleExportClick}
              title="Export all local projects & revisions as JSON"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2DFD4] bg-white px-2.5 py-2 text-xs font-medium text-[#252923] transition-colors hover:border-[#C8C4B6] hover:bg-[#F6F5EF] disabled:opacity-50 dark:border-[#28332C] dark:bg-[#18201B] dark:text-[#F3F2EC] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Backup</span>
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => fileInputRef.current?.click()}
              title="Restore workspaces from a BriefReady JSON backup"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2DFD4] bg-white px-2.5 py-2 text-xs font-medium text-[#252923] transition-colors hover:border-[#C8C4B6] hover:bg-[#F6F5EF] disabled:opacity-50 dark:border-[#28332C] dark:bg-[#18201B] dark:text-[#F3F2EC] cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Import</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileSelect}
              className="hidden"
              aria-label="Import BriefReady backup JSON file"
            />
          </div>

          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#676A61]"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search projects by title, wording, or type…"
              aria-label="Search saved workspaces"
              className="h-9 w-full rounded-lg border border-[#E2DFD4] bg-white pr-8 pl-8.5 text-xs text-[#252923] placeholder:text-[#676A61]/70 focus:border-[#47745B] focus:outline-none focus:ring-2 focus:ring-[#47745B]/15 dark:border-[#28332C] dark:bg-[#121814] dark:text-[#F3F2EC]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search query"
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-[#676A61] hover:text-[#252923] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {(storageError || feedback) && (
            <div
              role={storageError || feedback?.kind === 'error' ? 'alert' : 'status'}
              className={`flex items-start justify-between gap-2 rounded-lg border px-3 py-2 text-[11px] leading-snug ${
                storageError || feedback?.kind === 'error'
                  ? 'border-[#E6C7C2] bg-[#FAF1EF] text-[#8A3B31] dark:border-[#5D332D] dark:bg-[#2A1A18] dark:text-[#F0BDB6]'
                  : 'border-[#B6C8BA] bg-[#E6E9DD] text-[#203A30] dark:border-[#3A5344] dark:bg-[#1F2D25] dark:text-[#DCE6DB]'
              }`}
            >
              <span className="flex items-start gap-1.5">
                {storageError || feedback?.kind === 'error' ? (
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{storageError || feedback?.text}</span>
              </span>
              {feedback && !storageError && (
                <button
                  type="button"
                  onClick={() => setFeedback(null)}
                  aria-label="Dismiss notification"
                  className="shrink-0 opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Scrollable Content: Project List + Active Revisions */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#676A61] dark:text-[#A2A69C]">
              Saved Projects ({filteredWorkspaces.length})
            </span>
          </div>

          {filteredWorkspaces.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E2DFD4] bg-white/60 p-5 text-center text-xs text-[#676A61] dark:border-[#28332C] dark:bg-[#171E1A]/50 dark:text-[#A2A69C]">
              {workspaces.length === 0
                ? 'No saved workspaces yet. Create a project or run an audit.'
                : 'No projects match your search query.'}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {filteredWorkspaces.map((ws) => {
                const isActive = ws.id === activeWorkspaceId;
                const isEditing = editingId === ws.id;
                const isConfirmingDelete = confirmDeleteId === ws.id;
                const readiness = ws.auditResult
                  ? resolveAuditContradictions(ws.auditResult, ws.contradictionResolutions)
                      .readiness
                  : undefined;

                return (
                  <div
                    key={ws.id}
                    className={`rounded-xl border p-3 transition-all duration-150 ${
                      isActive
                        ? 'border-[#203A30] bg-white shadow-[0_4px_14px_rgba(32,58,48,0.08)] dark:border-[#6EA084] dark:bg-[#171E1A]'
                        : 'border-[#E2DFD4] bg-white/85 hover:border-[#C8C4B6] dark:border-[#28332C] dark:bg-[#141A16]'
                    }`}
                  >
                    {isEditing ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              void commitRename(ws.id);
                            } else if (e.key === 'Escape') {
                              setEditingId(null);
                            }
                          }}
                          aria-label="Rename project title"
                          autoFocus
                          className="h-8 flex-1 rounded-md border border-[#47745B] bg-white px-2 text-xs font-semibold text-[#252923] focus:outline-none dark:bg-[#121814] dark:text-[#F3F2EC]"
                        />
                        <button
                          type="button"
                          onClick={() => void commitRename(ws.id)}
                          aria-label="Save project name"
                          className="rounded-md bg-[#203A30] px-2 py-1 text-[11px] font-semibold text-white cursor-pointer"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-md border border-[#E2DFD4] px-2 py-1 text-[11px] text-[#676A61] dark:border-[#28332C] dark:text-[#A2A69C] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectProject(ws.id)}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-xs font-semibold text-[#252923] dark:text-[#F3F2EC]">
                              {ws.title}
                            </span>
                            {isActive && (
                              <span className="rounded bg-[#E6E9DD] px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-[#203A30] dark:bg-[#1F2D25] dark:text-[#DCE6DB]">
                                Active
                              </span>
                            )}
                          </div>

                          <p className="mt-1 line-clamp-1 text-[11px] text-[#676A61] dark:text-[#A2A69C]">
                            {ws.draftMessage.trim() || 'Empty draft workspace'}
                          </p>

                          <div className="mt-2 flex flex-wrap items-center gap-2 text-[10.5px] text-[#676A61] dark:text-[#8E9289]">
                            {readiness ? (
                              <span className="rounded border border-[#B6C8BA] bg-[#E6E9DD]/60 px-1.5 py-0.5 font-mono font-medium text-[#203A30] dark:border-[#3A5344] dark:bg-[#1F2D25] dark:text-[#DCE6DB]">
                                {readiness.readinessScore}% · {readiness.confirmedCount}C/
                                {readiness.unclearCount}U/{readiness.missingCount}M
                              </span>
                            ) : (
                              <span className="rounded border border-[#E2DFD4] bg-[#F6F5EF] px-1.5 py-0.5 dark:border-[#28332C] dark:bg-[#121814]">
                                Draft
                              </span>
                            )}
                            <span>{formatShortTimestamp(ws.updatedAt)}</span>
                          </div>
                        </button>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startRename(ws)}
                            aria-label={`Rename "${ws.title}"`}
                            title="Rename project"
                            className="rounded p-1 text-[#676A61] hover:bg-[#F6F5EF] hover:text-[#252923] dark:text-[#A2A69C] dark:hover:bg-[#202A24] cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>

                          {isConfirmingDelete ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await onDeleteProject(ws.id);
                                    setConfirmDeleteId(null);
                                    setFeedback({ kind: 'success', text: 'Project deleted.' });
                                  } catch (err) {
                                    setFeedback({
                                      kind: 'error',
                                      text:
                                        err instanceof Error
                                          ? err.message
                                          : 'Unable to delete project.',
                                    });
                                  }
                                }}
                                className="rounded bg-[#8A3B31] px-2 py-0.5 text-[10.5px] font-semibold text-white cursor-pointer"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded border border-[#E2DFD4] px-1.5 py-0.5 text-[10.5px] text-[#676A61] dark:border-[#28332C] cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(ws.id)}
                              aria-label={`Delete "${ws.title}"`}
                              title="Delete project"
                              className="rounded p-1 text-[#676A61] hover:bg-[#FAF1EF] hover:text-[#8A3B31] dark:text-[#A2A69C] dark:hover:bg-[#2A1A18] dark:hover:text-[#F0BDB6] cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Revision History for Active Project */}
          {activeWorkspace && (
            <div className="mt-6 border-t border-[#E2DFD4] pt-4 dark:border-[#28332C]">
              <div className="mb-2.5 flex items-center gap-1.5">
                <History className="h-3.5 w-3.5 text-[#47745B] dark:text-[#C7A66A]" aria-hidden="true" />
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#252923] dark:text-[#F3F2EC]">
                  Audit Revisions · {activeWorkspace.title}
                </span>
              </div>

              {revisions.length === 0 ? (
                <p className="rounded-lg border border-dashed border-[#E2DFD4] bg-white/50 p-3 text-[11px] text-[#676A61] dark:border-[#28332C] dark:bg-[#141A16] dark:text-[#A2A69C]">
                  No completed audits in this project yet. Run <strong>Audit Request</strong> to create Revision v1.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {revisions.map((rev) => {
                    const isCurrentRev = activeWorkspace.activeRevisionId === rev.id;
                    return (
                      <div
                        key={rev.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#E2DFD4] bg-white px-3 py-2.5 dark:border-[#28332C] dark:bg-[#171E1A]"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[11px] font-semibold text-[#203A30] dark:text-[#9FC1AC]">
                              v{rev.versionNumber}
                            </span>
                            <span className="truncate text-xs font-medium text-[#252923] dark:text-[#F3F2EC]">
                              {rev.label}
                            </span>
                          </div>
                          <span className="mt-0.5 block text-[10.5px] text-[#676A61] dark:text-[#8E9289]">
                            {formatShortTimestamp(rev.createdAt)}
                          </span>
                        </div>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            try {
                              await onRestoreRevision(rev.id);
                              setFeedback({
                                kind: 'success',
                                text: `Restored v${rev.versionNumber} snapshot.`,
                              });
                            } catch (err) {
                              setFeedback({
                                kind: 'error',
                                text:
                                  err instanceof Error
                                    ? err.message
                                    : 'Unable to restore revision.',
                              });
                            }
                          }}
                          className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                            isCurrentRev
                              ? 'border-[#B6C8BA] bg-[#E6E9DD] text-[#203A30] hover:bg-[#DCE4D7] dark:border-[#3A5344] dark:bg-[#1F2D25] dark:text-[#DCE6DB]'
                              : 'border-[#E2DFD4] bg-[#F6F5EF] text-[#252923] hover:border-[#47745B] dark:border-[#28332C] dark:bg-[#121814] dark:text-[#F3F2EC]'
                          }`}
                          title="Reset editable brief & checklist to this audit revision"
                        >
                          <RotateCcw className="h-3 w-3" aria-hidden="true" />
                          <span>{isCurrentRev ? 'Re-apply' : 'Restore'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer: Privacy Disclosure & Clear All Local Data */}
        <div className="border-t border-[#E2DFD4] bg-white px-4 py-3.5 sm:px-5 dark:border-[#28332C] dark:bg-[#171E1A]">
          <div className="flex items-start gap-2 text-[10.5px] leading-relaxed text-[#676A61] dark:text-[#A2A69C]">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#47745B]" aria-hidden="true" />
            <span>
              Stored strictly in this browser&apos;s local IndexedDB—no external database, no user
              accounts, and API keys are never saved here.
            </span>
          </div>

          <div className="mt-3 flex items-center justify-end">
            {confirmClearAll ? (
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium text-[#8A3B31] dark:text-[#F0BDB6]">
                  Erase all local projects?
                </span>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={async () => {
                    try {
                      await onClearAllLocalData();
                      setConfirmClearAll(false);
                      setFeedback({ kind: 'success', text: 'All local browser data cleared.' });
                    } catch (err) {
                      setFeedback({
                        kind: 'error',
                        text:
                          err instanceof Error
                            ? err.message
                            : 'Unable to clear local browser data.',
                      });
                    }
                  }}
                  className="rounded-lg bg-[#8A3B31] px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                >
                  Yes, Clear All
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="rounded-lg border border-[#E2DFD4] px-2.5 py-1 text-[11px] text-[#676A61] dark:border-[#28332C] dark:text-[#A2A69C] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={isBusy || workspaces.length === 0}
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6C7C2] bg-[#FAF1EF] px-2.5 py-1.5 text-[11px] font-medium text-[#8A3B31] transition-colors hover:bg-[#F5E3DF] disabled:opacity-45 dark:border-[#5D332D] dark:bg-[#2A1A18] dark:text-[#F0BDB6] cursor-pointer"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                <span>Clear Local Data</span>
              </button>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
