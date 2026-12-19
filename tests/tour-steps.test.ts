import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeTooltipPlacement,
  resolveTourStepContent,
  TOUR_STEPS,
  type TourContextSnapshot,
} from '@/lib/tour/tour-steps';

const PRE_AUDIT_CTX: TourContextSnapshot = {
  hasAuditResult: false,
  sampleCount: 4,
  confirmedCount: 0,
  unclearCount: 0,
  missingCount: 0,
  contradictionCount: 0,
  unresolvedContradictionCount: 0,
  questionCount: 0,
  checklistCount: 0,
};

const POST_AUDIT_WITH_CONFLICTS: TourContextSnapshot = {
  hasAuditResult: true,
  sampleCount: 4,
  confirmedCount: 2,
  unclearCount: 3,
  missingCount: 6,
  contradictionCount: 2,
  unresolvedContradictionCount: 1,
  questionCount: 8,
  checklistCount: 10,
};

describe('Guided Product Tour Step Resolution & Viewport Placement', () => {
  it('defines all 5 expected tour steps and targets', () => {
    assert.equal(TOUR_STEPS.length, 5);
    assert.deepEqual(
      TOUR_STEPS.map((s) => s.title),
      [
        'Enter Client Request',
        'Verify Requirements',
        'Resolve Contradictions',
        'Client Clarification',
        'Final Verified Brief',
      ]
    );
  });

  it('honestly marks post-audit targets unavailable pre-audit without fabricating UI states', () => {
    const step1 = resolveTourStepContent(0, PRE_AUDIT_CTX, true);
    assert.equal(step1.stepNumber, 1);
    assert.equal(step1.targetAvailable, true);
    assert.match(step1.contextNote ?? '', /4 sample requests/);

    for (const idx of [1, 2, 3, 4]) {
      const step = resolveTourStepContent(idx, PRE_AUDIT_CTX, false);
      assert.equal(step.targetAvailable, false);
      assert.match(step.contextNote ?? '', /No live audit|Run an audit/i);
    }
  });

  it('handles 0 contradictions honestly even when an audit is open', () => {
    const cleanAudit: TourContextSnapshot = {
      ...POST_AUDIT_WITH_CONFLICTS,
      contradictionCount: 0,
      unresolvedContradictionCount: 0,
    };

    const step3 = resolveTourStepContent(2, cleanAudit, false);
    assert.equal(step3.stepNumber, 3);
    assert.equal(step3.targetAvailable, false);
    assert.match(step3.contextNote ?? '', /No contradictions were detected/i);
  });

  it('activates all 5 targets when audit + conflicts exist and shows final completion message', () => {
    const steps = TOUR_STEPS.map((_, idx) =>
      resolveTourStepContent(idx, POST_AUDIT_WITH_CONFLICTS, true)
    );
    assert.ok(steps.every((s) => s.targetAvailable));
    assert.equal(steps[4]?.completionCallout, "You're ready to use BriefReady!");
  });

  it('keeps tooltip placement within viewport bounds across desktop, tablet, and mobile', () => {
    const desktopPlacement = computeTooltipPlacement(
      { top: 120, left: 620, width: 700, height: 420 },
      1440,
      900,
      360,
      260
    );
    assert.equal(desktopPlacement.mode, 'floating');
    assert.ok((desktopPlacement.left ?? 0) >= 12);
    assert.ok((desktopPlacement.left ?? 0) + desktopPlacement.width <= 1440 - 12);
    assert.ok((desktopPlacement.top ?? 0) >= 76);
    assert.ok((desktopPlacement.top ?? 0) + 260 <= 900 - 12);

    const tallSectionFallback = computeTooltipPlacement(
      { top: 80, left: 200, width: 960, height: 920 },
      1024,
      768,
      360,
      260
    );
    assert.equal(tallSectionFallback.mode, 'floating');
    assert.ok((tallSectionFallback.top ?? 0) >= 76);
    assert.ok((tallSectionFallback.top ?? 0) + 260 <= 768 - 12);

    const centeredFallback = computeTooltipPlacement(null, 1280, 800, 360, 260);
    assert.equal(centeredFallback.mode, 'centered');
    assert.ok((centeredFallback.top ?? 0) >= 76);

    const mobilePlacement = computeTooltipPlacement(
      { top: 100, left: 16, width: 358, height: 300 },
      390,
      844,
      360,
      260
    );
    assert.equal(mobilePlacement.mode, 'mobile_sheet');
    assert.ok(mobilePlacement.width <= 390 - 24);
  });
});
