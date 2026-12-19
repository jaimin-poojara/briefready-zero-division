import type {
  AuditResult,
  AuditRevision,
  ChecklistItem,
  ClarificationQuestionState,
  ClientQuestion,
  ContradictionResolutionRecord,
  ProjectType,
  ProjectWorkspace,
  RequirementChangeDiff,
  StorageBackendMode,
  WorkspaceBackupPayload,
} from '@/types/audit';
import {
  AuditRevisionSchema,
  parseAndValidateBackupJson,
  ProjectWorkspaceSchema,
  sanitizeWorkspaceTitle,
} from './workspace-schemas';
import { resolveAuditContradictions } from '../verification/contradiction-resolver';

export const BRIEFREADY_DB_NAME = 'briefready_workspace_db';
export const BRIEFREADY_DB_VERSION = 3;

const STORE_WORKSPACES = 'workspaces';
const STORE_REVISIONS = 'revisions';
const STORE_META = 'meta';
const META_ACTIVE_WORKSPACE_KEY = 'activeWorkspaceId';

export class WorkspaceStorageError extends Error {
  readonly code: 'QUOTA_EXCEEDED' | 'MIGRATION_ERROR' | 'STORAGE_BLOCKED' | 'NOT_FOUND';

  constructor(
    code: WorkspaceStorageError['code'],
    message: string
  ) {
    super(message);
    this.name = 'WorkspaceStorageError';
    this.code = code;
  }
}

export interface WorkspaceStorageAdapter {
  readonly mode: StorageBackendMode;
  getAllWorkspaces(): Promise<ProjectWorkspace[]>;
  getWorkspace(id: string): Promise<ProjectWorkspace | null>;
  putWorkspace(workspace: ProjectWorkspace): Promise<void>;
  deleteWorkspace(id: string): Promise<void>;
  getRevisionsByWorkspace(workspaceId: string): Promise<AuditRevision[]>;
  getAllRevisions(): Promise<AuditRevision[]>;
  putRevision(revision: AuditRevision): Promise<void>;
  deleteRevisionsByWorkspace(workspaceId: string): Promise<void>;
  getActiveWorkspaceId(): Promise<string | null>;
  setActiveWorkspaceId(id: string | null): Promise<void>;
  clearAll(): Promise<void>;
  replaceAll(
    workspaces: ProjectWorkspace[],
    revisions: AuditRevision[],
    activeWorkspaceId: string | null
  ): Promise<void>;
}

function createUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `br-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function cloneData<T>(value: T): T {
  if (typeof globalThis.structuredClone === 'function') {
    return globalThis.structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: string }).name;
  const code = (err as { code?: number }).code;
  return name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED' || code === 22;
}

function wrapStorageError(err: unknown, fallbackMessage: string): WorkspaceStorageError {
  if (err instanceof WorkspaceStorageError) return err;
  if (isQuotaError(err)) {
    return new WorkspaceStorageError(
      'QUOTA_EXCEEDED',
      'Browser local storage quota is full. Export a JSON backup and delete older projects to free space.'
    );
  }
  const name = err && typeof err === 'object' ? (err as { name?: string }).name : undefined;
  if (name === 'VersionError') {
    return new WorkspaceStorageError(
      'MIGRATION_ERROR',
      'Local database version mismatch detected. Export a backup or clear local data to reinitialize.'
    );
  }
  if (name === 'SecurityError') {
    return new WorkspaceStorageError(
      'STORAGE_BLOCKED',
      'Browser blocked IndexedDB access in this context.'
    );
  }
  return new WorkspaceStorageError('STORAGE_BLOCKED', fallbackMessage);
}

/**
 * In-memory fallback adapter used when IndexedDB is blocked (private browsing)
 * and in unit tests.
 */
export function createMemoryWorkspaceAdapter(): WorkspaceStorageAdapter {
  const workspaces = new Map<string, ProjectWorkspace>();
  const revisions = new Map<string, AuditRevision>();
  let activeWorkspaceId: string | null = null;

  return {
    mode: 'memory',
    async getAllWorkspaces() {
      return Array.from(workspaces.values()).map((w) => cloneData(w));
    },
    async getWorkspace(id: string) {
      const found = workspaces.get(id);
      return found ? cloneData(found) : null;
    },
    async putWorkspace(workspace: ProjectWorkspace) {
      workspaces.set(workspace.id, cloneData(workspace));
    },
    async deleteWorkspace(id: string) {
      workspaces.delete(id);
    },
    async getRevisionsByWorkspace(workspaceId: string) {
      return Array.from(revisions.values())
        .filter((r) => r.workspaceId === workspaceId)
        .map((r) => cloneData(r));
    },
    async getAllRevisions() {
      return Array.from(revisions.values()).map((r) => cloneData(r));
    },
    async putRevision(revision: AuditRevision) {
      revisions.set(revision.id, cloneData(revision));
    },
    async deleteRevisionsByWorkspace(workspaceId: string) {
      for (const [revId, rev] of revisions.entries()) {
        if (rev.workspaceId === workspaceId) {
          revisions.delete(revId);
        }
      }
    },
    async getActiveWorkspaceId() {
      return activeWorkspaceId;
    },
    async setActiveWorkspaceId(id: string | null) {
      activeWorkspaceId = id;
    },
    async clearAll() {
      workspaces.clear();
      revisions.clear();
      activeWorkspaceId = null;
    },
    async replaceAll(nextWorkspaces, nextRevisions, nextActiveId) {
      workspaces.clear();
      revisions.clear();
      for (const ws of nextWorkspaces) {
        workspaces.set(ws.id, cloneData(ws));
      }
      for (const rev of nextRevisions) {
        revisions.set(rev.id, cloneData(rev));
      }
      activeWorkspaceId = nextActiveId;
    },
  };
}

function openBriefReadyDatabase(idbFactory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let request: IDBOpenDBRequest;
    try {
      request = idbFactory.open(BRIEFREADY_DB_NAME, BRIEFREADY_DB_VERSION);
    } catch (err) {
      reject(wrapStorageError(err, 'Failed to open IndexedDB.'));
      return;
    }

    request.onupgradeneeded = (event) => {
      const db = request.result;
      const oldVersion = event.oldVersion;

      if (oldVersion < 1) {
        if (!db.objectStoreNames.contains(STORE_WORKSPACES)) {
          const wsStore = db.createObjectStore(STORE_WORKSPACES, { keyPath: 'id' });
          wsStore.createIndex('by_updatedAt', 'updatedAt', { unique: false });
          wsStore.createIndex('by_title', 'title', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORE_REVISIONS)) {
          const revStore = db.createObjectStore(STORE_REVISIONS, { keyPath: 'id' });
          revStore.createIndex('by_workspaceId', 'workspaceId', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: 'key' });
        }
      }

      if (oldVersion < 2) {
        // v2 introduces structured contradiction groups, advisory dependencies, and per-revision resolution records.
        // Stored fields are backward-compatible within existing object stores without destructive migrations.
      }

      if (oldVersion < 3) {
        // v3 adds clarification workflow states, client replies, and before/after diffs without altering key paths.
      }
    };

    request.onblocked = () => {
      reject(
        new WorkspaceStorageError(
          'MIGRATION_ERROR',
          'IndexedDB upgrade is blocked by another open BriefReady tab.'
        )
      );
    };

    request.onerror = () => {
      reject(wrapStorageError(request.error, 'Failed to open local workspace database.'));
    };

    request.onsuccess = () => {
      resolve(request.result);
    };
  });
}

function idbRequestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(wrapStorageError(req.error, 'IndexedDB request failed.'));
  });
}

function idbTxComplete(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () =>
      reject(wrapStorageError(tx.error, 'Local workspace transaction was aborted.'));
    tx.onerror = () => reject(wrapStorageError(tx.error, 'Local workspace transaction failed.'));
  });
}

export async function createIndexedDbWorkspaceAdapter(
  idbFactory?: IDBFactory
): Promise<WorkspaceStorageAdapter> {
  const factory =
    idbFactory ?? (typeof window !== 'undefined' ? window.indexedDB : undefined);
  if (!factory) {
    throw new WorkspaceStorageError('STORAGE_BLOCKED', 'IndexedDB is unavailable.');
  }

  let db = await openBriefReadyDatabase(factory);

  async function ensureDb(): Promise<IDBDatabase> {
    if (!db) {
      db = await openBriefReadyDatabase(factory!);
    }
    return db;
  }

  return {
    mode: 'indexeddb',
    async getAllWorkspaces() {
      const database = await ensureDb();
      const tx = database.transaction(STORE_WORKSPACES, 'readonly');
      const raw = await idbRequestToPromise(tx.objectStore(STORE_WORKSPACES).getAll());
      await idbTxComplete(tx);
      const valid: ProjectWorkspace[] = [];
      for (const entry of raw) {
        const parsed = ProjectWorkspaceSchema.safeParse(entry);
        if (parsed.success) valid.push(parsed.data);
      }
      return valid;
    },
    async getWorkspace(id: string) {
      const database = await ensureDb();
      const tx = database.transaction(STORE_WORKSPACES, 'readonly');
      const raw = await idbRequestToPromise(tx.objectStore(STORE_WORKSPACES).get(id));
      await idbTxComplete(tx);
      if (!raw) return null;
      const parsed = ProjectWorkspaceSchema.safeParse(raw);
      return parsed.success ? parsed.data : null;
    },
    async putWorkspace(workspace: ProjectWorkspace) {
      const database = await ensureDb();
      const tx = database.transaction(STORE_WORKSPACES, 'readwrite');
      tx.objectStore(STORE_WORKSPACES).put(workspace);
      await idbTxComplete(tx);
    },
    async deleteWorkspace(id: string) {
      const database = await ensureDb();
      const tx = database.transaction(STORE_WORKSPACES, 'readwrite');
      tx.objectStore(STORE_WORKSPACES).delete(id);
      await idbTxComplete(tx);
    },
    async getRevisionsByWorkspace(workspaceId: string) {
      const database = await ensureDb();
      const tx = database.transaction(STORE_REVISIONS, 'readonly');
      const idx = tx.objectStore(STORE_REVISIONS).index('by_workspaceId');
      const raw = await idbRequestToPromise(idx.getAll(workspaceId));
      await idbTxComplete(tx);
      const valid: AuditRevision[] = [];
      for (const entry of raw) {
        const parsed = AuditRevisionSchema.safeParse(entry);
        if (parsed.success) valid.push(parsed.data);
      }
      return valid;
    },
    async getAllRevisions() {
      const database = await ensureDb();
      const tx = database.transaction(STORE_REVISIONS, 'readonly');
      const raw = await idbRequestToPromise(tx.objectStore(STORE_REVISIONS).getAll());
      await idbTxComplete(tx);
      const valid: AuditRevision[] = [];
      for (const entry of raw) {
        const parsed = AuditRevisionSchema.safeParse(entry);
        if (parsed.success) valid.push(parsed.data);
      }
      return valid;
    },
    async putRevision(revision: AuditRevision) {
      const database = await ensureDb();
      const tx = database.transaction(STORE_REVISIONS, 'readwrite');
      tx.objectStore(STORE_REVISIONS).put(revision);
      await idbTxComplete(tx);
    },
    async deleteRevisionsByWorkspace(workspaceId: string) {
      const database = await ensureDb();
      const tx = database.transaction(STORE_REVISIONS, 'readwrite');
      const store = tx.objectStore(STORE_REVISIONS);
      const idx = store.index('by_workspaceId');
      const keys = await idbRequestToPromise(idx.getAllKeys(workspaceId));
      for (const key of keys) {
        store.delete(key);
      }
      await idbTxComplete(tx);
    },
    async getActiveWorkspaceId() {
      const database = await ensureDb();
      const tx = database.transaction(STORE_META, 'readonly');
      const record = (await idbRequestToPromise(
        tx.objectStore(STORE_META).get(META_ACTIVE_WORKSPACE_KEY)
      )) as { key: string; value?: unknown } | undefined;
      await idbTxComplete(tx);
      return typeof record?.value === 'string' ? record.value : null;
    },
    async setActiveWorkspaceId(id: string | null) {
      const database = await ensureDb();
      const tx = database.transaction(STORE_META, 'readwrite');
      tx.objectStore(STORE_META).put({ key: META_ACTIVE_WORKSPACE_KEY, value: id });
      await idbTxComplete(tx);
    },
    async clearAll() {
      const database = await ensureDb();
      const tx = database.transaction(
        [STORE_WORKSPACES, STORE_REVISIONS, STORE_META],
        'readwrite'
      );
      tx.objectStore(STORE_WORKSPACES).clear();
      tx.objectStore(STORE_REVISIONS).clear();
      tx.objectStore(STORE_META).clear();
      await idbTxComplete(tx);
    },
    async replaceAll(nextWorkspaces, nextRevisions, nextActiveId) {
      const database = await ensureDb();
      const tx = database.transaction(
        [STORE_WORKSPACES, STORE_REVISIONS, STORE_META],
        'readwrite'
      );
      const wsStore = tx.objectStore(STORE_WORKSPACES);
      const revStore = tx.objectStore(STORE_REVISIONS);
      const metaStore = tx.objectStore(STORE_META);

      wsStore.clear();
      revStore.clear();
      metaStore.clear();

      for (const ws of nextWorkspaces) {
        wsStore.put(ws);
      }
      for (const rev of nextRevisions) {
        revStore.put(rev);
      }
      metaStore.put({ key: META_ACTIVE_WORKSPACE_KEY, value: nextActiveId });
      await idbTxComplete(tx);
    },
  };
}

export function deriveWorkspaceTitleFromMessage(message: string): string {
  const firstLine = message
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  if (!firstLine) return 'Untitled Brief Project';

  const cleaned = firstLine.replace(/[.!?]+$/, '').trim();
  if (cleaned.length <= 44) return sanitizeWorkspaceTitle(cleaned);
  return sanitizeWorkspaceTitle(`${cleaned.slice(0, 41).trim()}...`);
}

export function isDefaultUntitledName(title: string): boolean {
  const lower = title.trim().toLowerCase();
  return (
    lower === 'untitled brief project' ||
    lower === 'new brief project' ||
    /^project\s+\d+$/i.test(lower)
  );
}

export function searchWorkspaces(
  workspaces: readonly ProjectWorkspace[],
  query: string
): ProjectWorkspace[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [...workspaces];

  return workspaces.filter((ws) => {
    const titleMatch = ws.title.toLowerCase().includes(normalized);
    const msgMatch = ws.draftMessage.toLowerCase().includes(normalized);
    const typeMatch = (ws.auditResult?.detectedProjectType ?? ws.draftProjectType)
      .toLowerCase()
      .includes(normalized);
    return titleMatch || msgMatch || typeMatch;
  });
}

/**
 * Serialized workspace storage manager ensuring writes never race or overwrite newer edits.
 */
export class WorkspaceStorageManager {
  private adapter: WorkspaceStorageAdapter;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(adapter: WorkspaceStorageAdapter) {
    this.adapter = adapter;
  }

  get mode(): StorageBackendMode {
    return this.adapter.mode;
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const next = this.writeQueue.then(task, task);
    this.writeQueue = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  async waitForIdle(): Promise<void> {
    await this.writeQueue;
  }

  async listWorkspaces(): Promise<ProjectWorkspace[]> {
    await this.waitForIdle();
    const list = await this.adapter.getAllWorkspaces();
    return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async getActiveWorkspaceId(): Promise<string | null> {
    await this.waitForIdle();
    return this.adapter.getActiveWorkspaceId();
  }

  async setActiveWorkspaceId(id: string | null): Promise<void> {
    return this.enqueue(() => this.adapter.setActiveWorkspaceId(id));
  }

  async createWorkspace(params: {
    title?: string;
    draftMessage?: string;
    draftProjectType?: ProjectType;
    setActive?: boolean;
  } = {}): Promise<ProjectWorkspace> {
    return this.enqueue(async () => {
      const now = new Date().toISOString();
      const workspace: ProjectWorkspace = {
        id: createUuid(),
        title: sanitizeWorkspaceTitle(params.title ?? 'Untitled Brief Project'),
        createdAt: now,
        updatedAt: now,
        activeRevisionId: null,
        draftMessage: params.draftMessage ?? '',
        draftProjectType: params.draftProjectType ?? 'auto',
        auditResult: null,
        editedBrief: null,
        editedChecklist: [],
        editedQuestions: [],
        contradictionResolutions: {},
        clarificationStates: {},
        clarificationChanges: [],
      };
      await this.adapter.putWorkspace(workspace);
      if (params.setActive !== false) {
        await this.adapter.setActiveWorkspaceId(workspace.id);
      }
      return workspace;
    });
  }

  async saveWorkspace(workspace: ProjectWorkspace): Promise<ProjectWorkspace> {
    return this.enqueue(async () => {
      const updated: ProjectWorkspace = {
        ...workspace,
        title: sanitizeWorkspaceTitle(workspace.title),
        updatedAt: new Date().toISOString(),
        contradictionResolutions: workspace.contradictionResolutions
          ? cloneData(workspace.contradictionResolutions)
          : {},
        clarificationStates: workspace.clarificationStates
          ? cloneData(workspace.clarificationStates)
          : {},
        clarificationChanges: workspace.clarificationChanges
          ? cloneData(workspace.clarificationChanges)
          : [],
      };
      await this.adapter.putWorkspace(updated);

      if (updated.activeRevisionId) {
        const revs = await this.adapter.getRevisionsByWorkspace(updated.id);
        const activeRev = revs.find((r) => r.id === updated.activeRevisionId);
        if (activeRev) {
          await this.adapter.putRevision({
            ...activeRev,
            contradictionResolutions: cloneData(updated.contradictionResolutions ?? {}),
            clarificationStates: cloneData(updated.clarificationStates ?? {}),
            clarificationChanges: cloneData(updated.clarificationChanges ?? []),
          });
        }
      }

      return updated;
    });
  }

  async renameWorkspace(workspaceId: string, newTitle: string): Promise<ProjectWorkspace> {
    return this.enqueue(async () => {
      const existing = await this.adapter.getWorkspace(workspaceId);
      if (!existing) {
        throw new WorkspaceStorageError('NOT_FOUND', `Workspace "${workspaceId}" was not found.`);
      }
      const updated: ProjectWorkspace = {
        ...existing,
        title: sanitizeWorkspaceTitle(newTitle),
        updatedAt: new Date().toISOString(),
      };
      await this.adapter.putWorkspace(updated);
      return updated;
    });
  }

  async deleteWorkspace(workspaceId: string): Promise<{
    remaining: ProjectWorkspace[];
    nextActiveWorkspace: ProjectWorkspace | null;
  }> {
    return this.enqueue(async () => {
      await this.adapter.deleteRevisionsByWorkspace(workspaceId);
      await this.adapter.deleteWorkspace(workspaceId);

      const all = (await this.adapter.getAllWorkspaces()).sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt)
      );
      const currentActive = await this.adapter.getActiveWorkspaceId();
      let nextActive: ProjectWorkspace | null =
        all.find((w) => w.id === currentActive) ?? all[0] ?? null;

      if (!nextActive) {
        nextActive = null;
      }
      await this.adapter.setActiveWorkspaceId(nextActive?.id ?? null);
      return {
        remaining: all,
        nextActiveWorkspace: nextActive,
      };
    });
  }

  async listRevisions(workspaceId: string): Promise<AuditRevision[]> {
    await this.waitForIdle();
    const list = await this.adapter.getRevisionsByWorkspace(workspaceId);
    return list.sort((a, b) => b.versionNumber - a.versionNumber);
  }

  async recordAuditRevision(
    workspaceId: string,
    auditResult: AuditResult,
    label?: string,
    options?: {
      contradictionResolutions?: Record<string, ContradictionResolutionRecord>;
      clarificationStates?: Record<string, ClarificationQuestionState>;
      clarificationChanges?: RequirementChangeDiff[];
      editedChecklist?: ChecklistItem[];
      editedQuestions?: ClientQuestion[];
    }
  ): Promise<{ workspace: ProjectWorkspace; revision: AuditRevision }> {
    return this.enqueue(async () => {
      const existing = await this.adapter.getWorkspace(workspaceId);
      if (!existing) {
        throw new WorkspaceStorageError('NOT_FOUND', `Workspace "${workspaceId}" was not found.`);
      }
      const priorRevs = await this.adapter.getRevisionsByWorkspace(workspaceId);
      const nextVersion =
        priorRevs.reduce((max, rev) => Math.max(max, rev.versionNumber), 0) + 1;

      const nextResolutions = cloneData(options?.contradictionResolutions ?? {});
      const nextClarificationStates = cloneData(options?.clarificationStates ?? {});
      const nextClarificationChanges = cloneData(
        options?.clarificationChanges ?? auditResult.clarificationChanges ?? []
      );

      const revision: AuditRevision = {
        id: createUuid(),
        workspaceId,
        versionNumber: nextVersion,
        createdAt: auditResult.auditedAt,
        label:
          label ??
          `Audit v${nextVersion} · ${auditResult.readiness.readinessScore}% ${auditResult.detectedProjectType.replace('_', ' ')}`,
        inputMessage: auditResult.originalMessage,
        selectedProjectType: auditResult.selectedProjectType,
        auditResult: cloneData(auditResult),
        contradictionResolutions: nextResolutions,
        clarificationStates: nextClarificationStates,
        clarificationChanges: nextClarificationChanges,
      };

      await this.adapter.putRevision(revision);

      const resolvedTitle = isDefaultUntitledName(existing.title)
        ? deriveWorkspaceTitleFromMessage(auditResult.originalMessage)
        : existing.title;

      const updatedWorkspace: ProjectWorkspace = {
        ...existing,
        title: resolvedTitle,
        updatedAt: new Date().toISOString(),
        activeRevisionId: revision.id,
        draftMessage: auditResult.originalMessage,
        draftProjectType: auditResult.selectedProjectType,
        auditResult: cloneData(auditResult),
        editedBrief: { ...auditResult.brief },
        editedChecklist: (options?.editedChecklist ?? auditResult.checklist).map((item) => ({
          ...item,
        })),
        editedQuestions: (options?.editedQuestions ?? auditResult.questions).map((q) => ({ ...q })),
        contradictionResolutions: cloneData(nextResolutions),
        clarificationStates: cloneData(nextClarificationStates),
        clarificationChanges: cloneData(nextClarificationChanges),
      };

      await this.adapter.putWorkspace(updatedWorkspace);
      return { workspace: updatedWorkspace, revision };
    });
  }

  async restoreRevision(
    workspaceId: string,
    revisionId: string
  ): Promise<ProjectWorkspace> {
    return this.enqueue(async () => {
      const existing = await this.adapter.getWorkspace(workspaceId);
      if (!existing) {
        throw new WorkspaceStorageError('NOT_FOUND', `Workspace "${workspaceId}" was not found.`);
      }
      const revs = await this.adapter.getRevisionsByWorkspace(workspaceId);
      const target = revs.find((r) => r.id === revisionId);
      if (!target) {
        throw new WorkspaceStorageError('NOT_FOUND', `Revision "${revisionId}" was not found.`);
      }

      const savedResolutions = cloneData(target.contradictionResolutions ?? {});
      const savedClarificationStates = cloneData(target.clarificationStates ?? {});
      const savedClarificationChanges = cloneData(
        target.clarificationChanges ?? target.auditResult.clarificationChanges ?? []
      );
      const resolvedSnapshot = resolveAuditContradictions(target.auditResult, savedResolutions);

      const restored: ProjectWorkspace = {
        ...existing,
        updatedAt: new Date().toISOString(),
        activeRevisionId: target.id,
        draftMessage: target.inputMessage,
        draftProjectType: target.selectedProjectType,
        auditResult: cloneData(target.auditResult),
        editedBrief: { ...resolvedSnapshot.brief },
        editedChecklist: resolvedSnapshot.checklist.map((item) => ({ ...item })),
        editedQuestions: resolvedSnapshot.questions.map((q) => ({ ...q })),
        contradictionResolutions: savedResolutions,
        clarificationStates: savedClarificationStates,
        clarificationChanges: savedClarificationChanges,
      };

      await this.adapter.putWorkspace(restored);
      return restored;
    });
  }

  async exportBackup(): Promise<WorkspaceBackupPayload> {
    await this.waitForIdle();
    const workspaces = (await this.adapter.getAllWorkspaces()).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    );
    const revisions = await this.adapter.getAllRevisions();
    const activeWorkspaceId = await this.adapter.getActiveWorkspaceId();

    return {
      schemaVersion: 3,
      app: 'BriefReady',
      exportedAt: new Date().toISOString(),
      activeWorkspaceId,
      workspaces,
      revisions,
    };
  }

  async importBackupJson(rawText: string): Promise<{
    workspaces: ProjectWorkspace[];
    activeWorkspace: ProjectWorkspace;
    importedWorkspaceCount: number;
    importedRevisionCount: number;
  }> {
    const validated = parseAndValidateBackupJson(rawText);

    return this.enqueue(async () => {
      const sorted = [...validated.workspaces].sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt)
      );
      const active =
        sorted.find((w) => w.id === validated.activeWorkspaceId) ?? sorted[0];

      await this.adapter.replaceAll(sorted, validated.revisions, active.id);
      return {
        workspaces: sorted,
        activeWorkspace: active,
        importedWorkspaceCount: sorted.length,
        importedRevisionCount: validated.revisions.length,
      };
    });
  }

  async clearAllData(): Promise<void> {
    return this.enqueue(async () => {
      await this.adapter.clearAll();
    });
  }
}

export async function initializeWorkspaceStorageManager(): Promise<WorkspaceStorageManager> {
  try {
    const idbAdapter = await createIndexedDbWorkspaceAdapter();
    return new WorkspaceStorageManager(idbAdapter);
  } catch {
    return new WorkspaceStorageManager(createMemoryWorkspaceAdapter());
  }
}
