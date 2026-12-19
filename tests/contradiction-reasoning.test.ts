import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { runAuditPipeline } from '../src/lib/audit-service';
import { resolveAuditContradictions } from '../src/lib/verification/contradiction-resolver';
import {
  createMemoryWorkspaceAdapter,
  WorkspaceStorageManager,
} from '../src/lib/storage/workspace-db';
import { parseAndValidateBackupJson } from '../src/lib/storage/workspace-schemas';
import type { AuditResult, RawGeminiExtraction, WorkspaceBackupPayload } from '../src/types/audit';

function makeExtractor(extraction: RawGeminiExtraction) {
  return async () => ({
    extraction,
    modelUsed: 'mock-gemini',
  });
}

describe('Improvement B — Advanced Contradiction & Requirement Reasoning', () => {
  it('Detects budget_scope conflict cleanly without inventing price thresholds', async () => {
    const msg =
      'Build a full marketplace with mobile app and admin dashboard under a fixed budget of $250.';

    const result = await runAuditPipeline(
      msg,
      'auto',
      makeExtractor({
        detected_project_type: 'webapp',
        contradictions_detected: [],
        items: [
          {
            dimension: 'Core Deliverable',
            statement: 'Marketplace with mobile app',
            source_quote: 'full marketplace with mobile app',
            evidence_explanation: 'Marketplace and mobile app requested.',
            proposed_status: 'Confirmed',
            requires_human_review: false,
          },
          {
            dimension: 'Budget & Payment',
            statement: 'Fixed budget of $250',
            source_quote: 'fixed budget of $250',
            evidence_explanation: 'Explicit fixed budget mentioned.',
            proposed_status: 'Confirmed',
            requires_human_review: false,
          },
        ],
      })
    );

    const budgetGroup = result.contradictionGroups?.find((g) => g.category === 'budget_scope');
    assert.ok(budgetGroup, 'Expected budget_scope contradiction group');
    assert.equal(budgetGroup.severity, 'blocking');
    assert.equal(budgetGroup.isFeasibilityWarning, true);
    assert.equal(budgetGroup.requiresHumanReview, true);
    assert.ok(budgetGroup.sideA.quotes.some((q) => /fixed budget of \$250/i.test(q)));
    assert.ok(
      budgetGroup.sideB.quotes.some((q) => /marketplace|mobile app|admin dashboard/i.test(q))
    );
    assert.equal(/\$\d{4,}/.test(budgetGroup.explanation), false);
    assert.ok(result.confirmedItems.length === 0);
  });

  it('Distinguishes advisory timeline feasibility warning from confirmed deliverables', async () => {
    const msg =
      'Build an e-commerce website with React and Stripe payment integration in 4 days.';

    const result = await runAuditPipeline(
      msg,
      'ecommerce',
      makeExtractor({
        detected_project_type: 'ecommerce',
        contradictions_detected: [],
        items: [
          {
            dimension: 'Core Deliverable',
            statement: 'E-commerce website built with React',
            source_quote: 'e-commerce website with React',
            evidence_explanation: 'Explicitly requested deliverable and stack.',
            proposed_status: 'Confirmed',
            requires_human_review: false,
          },
          {
            dimension: 'Timeline',
            statement: 'Delivery in 4 days',
            source_quote: 'in 4 days',
            evidence_explanation: 'Four-day timeline mentioned.',
            proposed_status: 'Confirmed',
            requires_human_review: false,
          },
        ],
      })
    );

    const timelineGroup = result.contradictionGroups?.find(
      (g) => g.category === 'timeline_feasibility'
    );
    assert.ok(timelineGroup);
    assert.equal(timelineGroup.severity, 'advisory');
    assert.equal(timelineGroup.isFeasibilityWarning, true);
    assert.equal(timelineGroup.requiresHumanReview, true);
    assert.ok(
      result.confirmedItems.some((i) => i.statement === 'E-commerce website built with React')
    );
    assert.ok(result.unclearItems.some((i) => i.sourceQuote === 'in 4 days'));
  });

  it('Detects feature_policy conflicts for guest-only vs authenticated features and explicit prohibitions', async () => {
    const msg =
      'Visitors must use guest-only access with no user login, include saved order history, and keep no analytics even though Google Analytics is required.';

    const result = await runAuditPipeline(
      msg,
      'webapp',
      makeExtractor({
        detected_project_type: 'webapp',
        contradictions_detected: [],
        items: [
          {
            dimension: 'Features',
            statement: 'Guest-only access',
            source_quote: 'guest-only access',
            evidence_explanation: 'Requests guest-only mode.',
            proposed_status: 'Confirmed',
            requires_human_review: false,
          },
          {
            dimension: 'Features',
            statement: 'Saved order history',
            source_quote: 'saved order history',
            evidence_explanation: 'Requests saved history.',
            proposed_status: 'Confirmed',
            requires_human_review: false,
          },
        ],
      })
    );

    const policyGroups =
      result.contradictionGroups?.filter((g) => g.category === 'feature_policy') ?? [];
    assert.ok(policyGroups.length >= 2);
    assert.ok(
      policyGroups.some((g) => g.allVerifiedQuotes.some((q) => /guest-only|no user login/i.test(q)))
    );
    assert.ok(
      policyGroups.some((g) => g.allVerifiedQuotes.some((q) => /Google Analytics/i.test(q)))
    );
  });

  it('Detects technical_architecture conflicts for offline-only vs online services and no-external-APIs vs third-party APIs', async () => {
    const msg =
      'Build a desktop web portal with 100% offline operation and no external APIs, plus real-time sync, Stripe checkout, and Google Maps.';

    const result = await runAuditPipeline(
      msg,
      'webapp',
      makeExtractor({
        detected_project_type: 'webapp',
        contradictions_detected: [],
        items: [
          {
            dimension: 'Core Deliverable',
            statement: 'Desktop web portal',
            source_quote: 'desktop web portal',
            evidence_explanation: 'Explicit portal deliverable.',
            proposed_status: 'Confirmed',
            requires_human_review: false,
          },
        ],
      })
    );

    const techGroups =
      result.contradictionGroups?.filter((g) => g.category === 'technical_architecture') ?? [];
    assert.ok(techGroups.length >= 2);
    assert.ok(
      techGroups.some(
        (g) =>
          g.allVerifiedQuotes.some((q) => /100% offline/i.test(q)) &&
          g.allVerifiedQuotes.some((q) => /real-time sync|Stripe/i.test(q))
      )
    );
    assert.ok(
      techGroups.some(
        (g) =>
          g.allVerifiedQuotes.some((q) => /no external APIs/i.test(q)) &&
          g.allVerifiedQuotes.some((q) => /Stripe|Google Maps/i.test(q))
      )
    );
  });

  it('Detects cms_platform conflicts without false positives on clean "no WordPress" Next.js requests', async () => {
    const conflictMsg =
      'Custom code only with no CMS, and make sure non-technical team can edit pages themselves via WordPress.';
    const conflictResult = await runAuditPipeline(
      conflictMsg,
      'website',
      makeExtractor({
        detected_project_type: 'website',
        contradictions_detected: [],
        items: [
          {
            dimension: 'Technical Stack',
            statement: 'WordPress',
            source_quote: 'WordPress',
            evidence_explanation: 'WordPress mentioned.',
            proposed_status: 'Confirmed',
            requires_human_review: false,
          },
        ],
      })
    );

    const cmsGroup = conflictResult.contradictionGroups?.find(
      (g) => g.category === 'cms_platform'
    );
    assert.ok(cmsGroup);
    assert.equal(cmsGroup.severity, 'blocking');

    const cleanMsg = 'Build a 4-page marketing website using Next.js with no WordPress.';
    const cleanResult = await runAuditPipeline(
      cleanMsg,
      'website',
      makeExtractor({
        detected_project_type: 'website',
        contradictions_detected: [],
        items: [
          {
            dimension: 'Core Deliverable',
            statement: 'Marketing website',
            source_quote: 'marketing website',
            evidence_explanation: 'Explicit marketing website.',
            proposed_status: 'Confirmed',
            requires_human_review: false,
          },
        ],
      })
    );
    assert.equal(cleanResult.contradictionGroups?.length ?? 0, 0);
  });

  it('Rejects fabricated AI quotes and flags single-quote ambiguous AI conflicts for human review', async () => {
    const msg = 'Build a company portal with strict data privacy controls.';
    const result = await runAuditPipeline(
      msg,
      'webapp',
      makeExtractor({
        detected_project_type: 'webapp',
        contradictions_detected: [
          {
            description: 'Ambiguous privacy policy vs public sharing.',
            quotes: ['strict data privacy controls', 'public open directory'],
          },
          {
            description: 'Completely hallucinated conflict.',
            quotes: ['nonexistent phrase one', 'nonexistent phrase two'],
          },
        ],
        items: [
          {
            dimension: 'Core Deliverable',
            statement: 'Company portal',
            source_quote: 'company portal',
            evidence_explanation: 'Portal requested.',
            proposed_status: 'Confirmed',
            requires_human_review: false,
          },
        ],
      })
    );

    assert.equal(result.contradictionGroups?.length, 1);
    const group = result.contradictionGroups![0];
    assert.equal(group.requiresHumanReview, true);
    assert.equal(group.severity, 'advisory');
    assert.deepEqual(group.sideA.quotes, ['strict data privacy controls']);
    assert.deepEqual(group.sideB.quotes, []);
  });

  it('Generates strictly advisory dependency suggestions that never inflate Confirmed counts', async () => {
    const msg =
      'Build a customer portal with user accounts, online payments, live chat, and file uploads.';
    const result = await runAuditPipeline(
      msg,
      'webapp',
      makeExtractor({
        detected_project_type: 'webapp',
        contradictions_detected: [],
        items: [
          {
            dimension: 'Core Deliverable',
            statement: 'Customer portal',
            source_quote: 'customer portal',
            evidence_explanation: 'Explicit portal.',
            proposed_status: 'Confirmed',
            requires_human_review: false,
          },
          {
            dimension: 'Features',
            statement: 'User accounts and online payments',
            source_quote: 'user accounts, online payments',
            evidence_explanation: 'Explicit account and payment features.',
            proposed_status: 'Confirmed',
            requires_human_review: false,
          },
        ],
      })
    );

    const deps = result.dependencySuggestions ?? [];
    assert.ok(deps.length >= 3);
    for (const dep of deps) {
      assert.ok(dep.status === 'Advisory' || dep.status === 'Unclear');
      assert.equal(dep.requiresHumanReview, true);
    }
    assert.equal(result.confirmedItems.length, 2);
    assert.equal(result.readiness.confirmedCount, 2);
    assert.equal(result.readiness.advisoryDependencyCount, deps.length);
  });

  it('Resolves contradictions via Side A, Side B, or Custom Clarification while preserving original evidence and updating readiness', async () => {
    const msg =
      'Build a portfolio website with one-page site scope and 5 pages overall using React.';
    const baseAudit = await runAuditPipeline(
      msg,
      'website',
      makeExtractor({
        detected_project_type: 'website',
        contradictions_detected: [],
        items: [
          {
            dimension: 'Core Deliverable',
            statement: 'Portfolio website',
            source_quote: 'portfolio website',
            evidence_explanation: 'Explicit deliverable.',
            proposed_status: 'Confirmed',
            requires_human_review: false,
          },
          {
            dimension: 'Technical Stack',
            statement: 'Built with React',
            source_quote: 'using React',
            evidence_explanation: 'Explicit framework.',
            proposed_status: 'Confirmed',
            requires_human_review: false,
          },
          {
            dimension: 'Scope & Pages',
            statement: 'One-page site scope',
            source_quote: 'one-page site',
            evidence_explanation: 'Single-page phrase.',
            proposed_status: 'Confirmed',
            requires_human_review: false,
          },
          {
            dimension: 'Scope & Pages',
            statement: 'Five pages included',
            source_quote: '5 pages',
            evidence_explanation: 'Explicit page count.',
            proposed_status: 'Confirmed',
            requires_human_review: false,
          },
        ],
      })
    );

    const scopeGroup = baseAudit.contradictionGroups?.find((g) => g.category === 'scope_pages');
    assert.ok(scopeGroup);
    assert.equal(baseAudit.readiness.unresolvedContradictionCount, 1);

    // Choose Side B ("5 pages")
    const resolvedSideB = resolveAuditContradictions(baseAudit, {
      [scopeGroup.id]: {
        status: 'accepted_side_b',
        updatedAt: '2026-12-15T12:00:00.000Z',
      },
    });

    assert.equal(resolvedSideB.readiness.unresolvedContradictionCount, 0);
    assert.equal(resolvedSideB.readiness.resolvedContradictionCount, 1);
    assert.ok(
      resolvedSideB.readiness.readinessScore > baseAudit.readiness.readinessScore,
      'Readiness score should improve after resolving blocking conflict'
    );
    assert.ok(resolvedSideB.confirmedItems.some((i) => i.statement === 'Five pages included'));
    assert.equal(
      resolvedSideB.confirmedItems.some((i) => i.statement === 'One-page site scope'),
      false
    );
    assert.ok(resolvedSideB.brief.projectScope.includes('Five pages included'));
    // Original quotes remain preserved in contradictionGroups & superseded unclear record
    const updatedGroup = resolvedSideB.contradictionGroups!.find((g) => g.id === scopeGroup.id)!;
    assert.equal(updatedGroup.resolutionStatus, 'accepted_side_b');
    assert.deepEqual(updatedGroup.sideA.quotes, scopeGroup.sideA.quotes);
    assert.deepEqual(updatedGroup.sideB.quotes, scopeGroup.sideB.quotes);
    assert.ok(
      resolvedSideB.unclearItems.some(
        (i) =>
          i.sourceQuote === 'one-page site' &&
          /Superseded by user resolution/i.test(i.downgradeReason ?? '')
      )
    );

    // Custom clarification must NEVER convert unverified user notes into Confirmed
    const resolvedCustom = resolveAuditContradictions(baseAudit, {
      [scopeGroup.id]: {
        status: 'custom_clarified',
        customNote: 'Launch Phase 1 as 3 landing sections, then expand later',
        updatedAt: '2026-12-15T12:05:00.000Z',
      },
    });
    assert.equal(
      resolvedCustom.confirmedItems.some((i) => /3 landing sections/i.test(i.statement)),
      false
    );
    assert.equal(resolvedCustom.confirmedItems.some((i) => i.dimension === 'Scope & Pages'), false);
    assert.ok(resolvedCustom.brief.projectScope.startsWith('To be confirmed'));
    assert.ok(resolvedCustom.brief.projectScope.includes('3 landing sections'));
  });

  it('Persists contradiction resolutions across revisions, backup export/import, and remains v1-compatible', async () => {
    const manager = new WorkspaceStorageManager(createMemoryWorkspaceAdapter());
    const ws = await manager.createWorkspace({ title: 'Conflict Persistence Project' });

    const msg = 'Build a 5-page portfolio site with one-page site wording.';
    const baseAudit = await runAuditPipeline(
      msg,
      'website',
      makeExtractor({
        detected_project_type: 'website',
        contradictions_detected: [],
        items: [
          {
            dimension: 'Scope & Pages',
            statement: 'One-page site wording',
            source_quote: 'one-page site',
            evidence_explanation: 'Single-page constraint.',
            proposed_status: 'Confirmed',
            requires_human_review: false,
          },
          {
            dimension: 'Scope & Pages',
            statement: 'Five pages',
            source_quote: '5-page',
            evidence_explanation: 'Multi-page wording.',
            proposed_status: 'Confirmed',
            requires_human_review: false,
          },
        ],
      })
    );

    const rev1 = await manager.recordAuditRevision(ws.id, baseAudit);
    const conflictId = baseAudit.contradictionGroups![0].id;

    const saved = await manager.saveWorkspace({
      ...rev1.workspace,
      contradictionResolutions: {
        [conflictId]: {
          status: 'accepted_side_b',
          updatedAt: '2026-12-15T12:10:00.000Z',
        },
      },
    });
    assert.equal(saved.contradictionResolutions?.[conflictId]?.status, 'accepted_side_b');

    // Create a second revision and verify restoring v1 restores v1's resolution record
    const cleanAudit = await runAuditPipeline(
      'Build a portfolio website using React.',
      'website',
      makeExtractor({
        detected_project_type: 'website',
        contradictions_detected: [],
        items: [
          {
            dimension: 'Core Deliverable',
            statement: 'Portfolio website',
            source_quote: 'portfolio website',
            evidence_explanation: 'Deliverable stated.',
            proposed_status: 'Confirmed',
            requires_human_review: false,
          },
        ],
      })
    );
    await manager.recordAuditRevision(ws.id, cleanAudit);

    const restoredV1 = await manager.restoreRevision(ws.id, rev1.revision.id);
    assert.equal(restoredV1.contradictionResolutions?.[conflictId]?.status, 'accepted_side_b');

    // Backup export / import roundtrip (v3 current export + v2 compatibility)
    const backup = await manager.exportBackup();
    assert.equal(backup.schemaVersion, 3);
    assert.equal(
      parseAndValidateBackupJson(JSON.stringify({ ...backup, schemaVersion: 2 })).schemaVersion,
      2
    );
    const importedManager = new WorkspaceStorageManager(createMemoryWorkspaceAdapter());
    const imported = await importedManager.importBackupJson(JSON.stringify(backup));
    assert.equal(
      imported.activeWorkspace.contradictionResolutions?.[conflictId]?.status,
      'accepted_side_b'
    );

    // Backward-compatible v1 backup without contradictionGroups / contradictionResolutions
    const legacyAudit: AuditResult = { ...cleanAudit };
    delete legacyAudit.contradictionGroups;
    delete legacyAudit.dependencySuggestions;

    const v1Payload: WorkspaceBackupPayload = {
      schemaVersion: 1,
      app: 'BriefReady',
      exportedAt: '2026-12-14T10:00:00.000Z',
      activeWorkspaceId: ws.id,
      workspaces: [
        {
          id: ws.id,
          title: 'Legacy v1 Project',
          createdAt: '2026-12-14T10:00:00.000Z',
          updatedAt: '2026-12-14T10:00:00.000Z',
          activeRevisionId: 'rev-legacy',
          draftMessage: legacyAudit.originalMessage,
          draftProjectType: 'website',
          auditResult: legacyAudit,
          editedBrief: legacyAudit.brief,
          editedChecklist: legacyAudit.checklist,
          editedQuestions: legacyAudit.questions,
        },
      ],
      revisions: [
        {
          id: 'rev-legacy',
          workspaceId: ws.id,
          versionNumber: 1,
          createdAt: '2026-12-14T10:00:00.000Z',
          label: 'Audit v1',
          inputMessage: legacyAudit.originalMessage,
          selectedProjectType: 'website',
          auditResult: legacyAudit,
        },
      ],
    };

    const parsedLegacy = parseAndValidateBackupJson(JSON.stringify(v1Payload));
    assert.equal(parsedLegacy.workspaces[0]?.title, 'Legacy v1 Project');
  });
});
