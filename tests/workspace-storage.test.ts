import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { runAuditPipeline } from '../src/lib/audit-service';
import {
  createMemoryWorkspaceAdapter,
  searchWorkspaces,
  WorkspaceStorageError,
  WorkspaceStorageManager,
  type WorkspaceStorageAdapter,
} from '../src/lib/storage/workspace-db';
import {
  BackupValidationError,
  parseAndValidateBackupJson,
} from '../src/lib/storage/workspace-schemas';
import type { RawGeminiExtraction } from '../src/types/audit';

async function buildSampleAudit(message: string, projectType: 'website' | 'ecommerce' = 'website') {
  const mockExtraction: RawGeminiExtraction = {
    detected_project_type: projectType,
    client_context_summary: null,
    project_objective_summary: message,
    contradictions_detected: [],
    items: [
      {
        dimension: 'Core Deliverable',
        statement: projectType === 'ecommerce' ? 'Ecommerce website' : 'Website build',
        source_quote: message.includes('ecommerce') ? 'ecommerce website' : 'website',
        evidence_explanation: 'Explicit core deliverable in request.',
        proposed_status: 'Confirmed',
        requires_human_review: false,
      },
    ],
  };

  return runAuditPipeline(message, 'auto', async () => ({
    extraction: mockExtraction,
    modelUsed: 'mock-gemini',
  }));
}

describe('Persistent Project Workspace & History (Improvement A)', () => {
  it('supports project create, rename, search, switch, and delete', async () => {
    const manager = new WorkspaceStorageManager(createMemoryWorkspaceAdapter());

    const ws1 = await manager.createWorkspace({
      title: 'Studio Redesign',
      draftMessage: 'Redesign our 5-page architecture studio website.',
      draftProjectType: 'website',
    });
    const ws2 = await manager.createWorkspace({
      title: 'Bakery Storefront',
      draftMessage: 'Build an attractive ecommerce website for cupcakes.',
      draftProjectType: 'ecommerce',
    });

    assert.equal(await manager.getActiveWorkspaceId(), ws2.id);

    await manager.renameWorkspace(ws1.id, 'Architecture Studio v2');
    await manager.setActiveWorkspaceId(ws1.id);
    assert.equal(await manager.getActiveWorkspaceId(), ws1.id);

    const all = await manager.listWorkspaces();
    assert.equal(all.length, 2);
    assert.equal(searchWorkspaces(all, 'cupcakes').length, 1);
    assert.equal(searchWorkspaces(all, 'architecture')[0]?.id, ws1.id);
    assert.equal(searchWorkspaces(all, 'ecommerce')[0]?.id, ws2.id);

    const afterDelete = await manager.deleteWorkspace(ws1.id);
    assert.equal(afterDelete.remaining.length, 1);
    assert.equal(afterDelete.nextActiveWorkspace?.id, ws2.id);
    assert.equal(await manager.getActiveWorkspaceId(), ws2.id);
  });

  it('serializes concurrent saves cleanly without losing latest edits', async () => {
    const baseAdapter = createMemoryWorkspaceAdapter();
    const slowAdapter: WorkspaceStorageAdapter = {
      ...baseAdapter,
      async putWorkspace(workspace) {
        await new Promise((r) => setTimeout(r, 5));
        return baseAdapter.putWorkspace(workspace);
      },
    };

    const manager = new WorkspaceStorageManager(slowAdapter);
    const ws = await manager.createWorkspace({
      title: 'Concurrency Test',
      draftMessage: 'Initial draft',
    });

    await Promise.all([
      manager.saveWorkspace({ ...ws, draftMessage: 'Edit 1' }),
      manager.saveWorkspace({ ...ws, draftMessage: 'Edit 2' }),
      manager.saveWorkspace({ ...ws, draftMessage: 'Final Edit 3' }),
    ]);

    const list = await manager.listWorkspaces();
    assert.equal(list[0]?.draftMessage, 'Final Edit 3');
  });

  it('records audit revisions, preserves edits, and restores prior revisions non-destructively', async () => {
    const manager = new WorkspaceStorageManager(createMemoryWorkspaceAdapter());
    const ws = await manager.createWorkspace({
      title: 'Untitled Brief Project',
      draftMessage: 'Build a modern website quickly.',
    });

    const audit1 = await buildSampleAudit('Build a modern website quickly.');
    const rev1Res = await manager.recordAuditRevision(ws.id, audit1);
    assert.equal(rev1Res.revision.versionNumber, 1);
    assert.equal(rev1Res.workspace.title, 'Build a modern website quickly');

    // Simulate user editing the brief manually after v1
    await manager.saveWorkspace({
      ...rev1Res.workspace,
      editedBrief: {
        ...rev1Res.workspace.editedBrief!,
        clientContext: 'Manually edited studio note',
      },
    });

    // Run v2 audit
    const audit2 = await buildSampleAudit(
      'Build an ecommerce website with Stripe checkout.',
      'ecommerce'
    );
    const rev2Res = await manager.recordAuditRevision(ws.id, audit2);
    assert.equal(rev2Res.revision.versionNumber, 2);

    const revisions = await manager.listRevisions(ws.id);
    assert.equal(revisions.length, 2);
    assert.equal(revisions[0]?.versionNumber, 2);
    assert.equal(revisions[1]?.versionNumber, 1);

    // Restore v1 non-destructively
    const restored = await manager.restoreRevision(ws.id, rev1Res.revision.id);
    assert.equal(restored.activeRevisionId, rev1Res.revision.id);
    assert.equal(restored.draftMessage, 'Build a modern website quickly.');
    assert.equal((await manager.listRevisions(ws.id)).length, 2);
  });

  it('exports JSON backups and enforces strict schema + secret guards on import', async () => {
    const manager = new WorkspaceStorageManager(createMemoryWorkspaceAdapter());
    const ws = await manager.createWorkspace({
      title: 'Export Test Project',
      draftMessage: 'Build a portfolio website.',
    });
    const audit = await buildSampleAudit('Build a portfolio website.');
    await manager.recordAuditRevision(ws.id, audit);

    const backup = await manager.exportBackup();
    const jsonText = JSON.stringify(backup);

    // Reject malformed, bad schema version, and embedded API key strings
    assert.throws(() => parseAndValidateBackupJson('{ bad json'), BackupValidationError);
    assert.throws(
      () =>
        parseAndValidateBackupJson(
          JSON.stringify({ ...backup, schemaVersion: 99 })
        ),
      BackupValidationError
    );
    assert.throws(
      () =>
        parseAndValidateBackupJson(
          jsonText.replace('Export Test Project', 'AIzaSyFakeSecretValue123456789012345')
        ),
      BackupValidationError
    );

    // Import into a clean manager and verify full state restoration
    const restoredManager = new WorkspaceStorageManager(createMemoryWorkspaceAdapter());
    const imported = await restoredManager.importBackupJson(jsonText);
    assert.equal(imported.importedWorkspaceCount, 1);
    assert.equal(imported.importedRevisionCount, 1);
    assert.equal(imported.activeWorkspace.title, 'Export Test Project');

    await restoredManager.clearAllData();
    assert.equal((await restoredManager.listWorkspaces()).length, 0);
  });

  it('surfaces QuotaExceededError cleanly without silently dropping error state', async () => {
    const baseAdapter = createMemoryWorkspaceAdapter();
    const quotaFailingAdapter: WorkspaceStorageAdapter = {
      ...baseAdapter,
      async putWorkspace() {
        const quotaErr = new Error('Storage limit reached');
        quotaErr.name = 'QuotaExceededError';
        throw new WorkspaceStorageError(
          'QUOTA_EXCEEDED',
          'Browser local storage quota is full. Export a JSON backup and delete older projects to free space.'
        );
      },
    };

    const manager = new WorkspaceStorageManager(quotaFailingAdapter);
    await assert.rejects(
      () => manager.createWorkspace({ title: 'Will Hit Quota' }),
      (err: unknown) => err instanceof WorkspaceStorageError && err.code === 'QUOTA_EXCEEDED'
    );
  });
});
