'use client';

import { useEffect, useRef } from 'react';
import { AlertTriangle, FileText, Info, Lock, ShieldAlert } from 'lucide-react';
import type {
  AuditAlert,
  MissingRequirementItem,
  SourceHighlightSpan,
} from '@/types/audit';

interface SourceMessagePanelProps {
  originalMessage: string;
  highlights: SourceHighlightSpan[];
  missingItems: MissingRequirementItem[];
  alerts: AuditAlert[];
  selectedItemId: string | null;
  onSelectItem: (itemId: string) => void;
}

export function SourceMessagePanel({
  originalMessage,
  highlights,
  missingItems,
  alerts,
  selectedItemId,
  onSelectItem,
}: SourceMessagePanelProps) {
  const activeSpanRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (selectedItemId && activeSpanRef.current) {
      activeSpanRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
  }, [selectedItemId]);

  const segments: Array<
    | { kind: 'text'; key: string; text: string }
    | { kind: 'highlight'; key: string; span: SourceHighlightSpan }
  > = [];

  let cursor = 0;
  const sortedSpans = [...highlights].sort((a, b) => a.startIndex - b.startIndex);

  for (const span of sortedSpans) {
    if (span.startIndex < cursor) continue;
    if (span.startIndex > cursor) {
      segments.push({
        kind: 'text',
        key: `txt-${cursor}-${span.startIndex}`,
        text: originalMessage.slice(cursor, span.startIndex),
      });
    }
    segments.push({
      kind: 'highlight',
      key: span.id,
      span,
    });
    cursor = span.endIndex;
  }

  if (cursor < originalMessage.length) {
    segments.push({
      kind: 'text',
      key: `txt-${cursor}-${originalMessage.length}`,
      text: originalMessage.slice(cursor),
    });
  }

  let attachedActiveRef = false;

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-2xl border border-[#E2DFD4] bg-white p-5 shadow-[0_8px_24px_rgba(32,58,48,0.05)] sm:p-6 dark:border-[#28332C] dark:bg-[#171E1A]">
        {/* Panel Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2DFD4] pb-4 dark:border-[#28332C]">
          <div>
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#203A30] dark:text-[#8FB09C]" aria-hidden="true" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#47745B] dark:text-[#C7A66A]">
                Source Evidence
              </span>
              <span className="inline-flex items-center gap-1 rounded border border-[#E2DFD4] bg-[#F6F5EF] px-1.5 py-0.5 text-[10px] font-medium text-[#676A61] dark:border-[#28332C] dark:bg-[#121814] dark:text-[#A2A69C]">
                <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                Read-only
              </span>
            </div>
            <h2 className="mt-1 font-display text-lg font-bold tracking-tight text-[#252923] dark:text-[#F3F2EC]">
              Original Client Request
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-medium">
            <span className="inline-flex items-center gap-1.5 text-[#203A30] dark:text-[#9FC1AC]">
              <span className="h-2 w-2 rounded-full bg-[#47745B]" />
              Confirmed
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#8A5A16] dark:text-[#E5C27D]">
              <span className="h-2 w-2 rounded-full bg-[#C7A66A]" />
              Unclear
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#585850] dark:text-[#A2A69C]">
              <span className="h-2 w-2 rounded-full bg-[#8E8C82]" />
              Missing
            </span>
          </div>
        </div>

        {/* Highlighted verbatim source in JetBrains Mono */}
        <div
          className="mt-4 whitespace-pre-wrap break-words rounded-xl border border-[#E2DFD4] bg-[#F6F5EF] p-4 font-mono text-[12.5px] leading-[1.85] text-[#252923] dark:border-[#28332C] dark:bg-[#121814] dark:text-[#E5E3DB]"
          aria-label="Highlighted client message"
        >
          {segments.map((seg) => {
            if (seg.kind === 'text') {
              return <span key={seg.key}>{seg.text}</span>;
            }

            const { span } = seg;
            const isActive =
              selectedItemId !== null && span.linkedItemIds.includes(selectedItemId);

            const colorClasses =
              span.status === 'Confirmed'
                ? isActive
                  ? 'bg-[#CFE0D1] text-[#152920] ring-2 ring-[#203A30]/65 dark:bg-[#2B4335] dark:text-[#F3F2EC] dark:ring-[#8FB09C]/75'
                  : 'border-b border-[#47745B] bg-[#E6E9DD] text-[#203A30] hover:bg-[#D8E2D4] dark:border-[#5D8A6D] dark:bg-[#1F2D25] dark:text-[#E6E9DD] dark:hover:bg-[#2A3B31]'
                : isActive
                  ? 'bg-[#F3DFB2] text-[#5C3A0B] ring-2 ring-[#C7A66A] dark:bg-[#493718] dark:text-[#F9E8C4] dark:ring-[#C7A66A]'
                  : 'border-b border-[#C7A66A] bg-[#FBF4E4] text-[#6B440E] hover:bg-[#F5E6C3] dark:border-[#C7A66A] dark:bg-[#2A2213] dark:text-[#F0D49B] dark:hover:bg-[#382C17]';

            const shouldAttachRef = isActive && !attachedActiveRef;
            if (shouldAttachRef) {
              attachedActiveRef = true;
            }

            return (
              <button
                key={seg.key}
                ref={shouldAttachRef ? activeSpanRef : undefined}
                type="button"
                onClick={() => {
                  const targetId = span.linkedItemIds[0];
                  if (targetId) onSelectItem(targetId);
                }}
                title={`${span.label} — click to inspect`}
                className={`inline rounded px-1 py-0.5 text-left font-medium transition-all duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30] ${colorClasses} ${
                  isActive ? 'highlight-pulse' : ''
                }`}
              >
                {span.text}
              </button>
            );
          })}
        </div>

        <p className="mt-2.5 text-[11px] leading-relaxed text-[#676A61] dark:text-[#A2A69C]">
          Click any highlighted phrase to trace its verification status. Unmatched quotes are never
          highlighted.
        </p>

        {/* Missing evidence strip (neutral warm grey) */}
        {missingItems.length > 0 && (
          <div className="mt-4 rounded-xl border border-[#D6D2C7] bg-[#EFECE4] p-3.5 dark:border-[#353732] dark:bg-[#212320]">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#585850] dark:text-[#C8C5BC]">
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                Missing Evidence
              </span>
              <span className="text-[11px] text-[#676A61] dark:text-[#A2A69C]">
                Absent from message
              </span>
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {missingItems.map((missing) => {
                const isActive = selectedItemId === missing.id;
                return (
                  <button
                    key={missing.id}
                    ref={isActive ? activeSpanRef : undefined}
                    type="button"
                    onClick={() => onSelectItem(missing.id)}
                    title={`${missing.dimension}: ${missing.reason}`}
                    className={`inline-flex items-center rounded-md border px-2 py-1 text-[11px] font-medium transition-all duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30] ${
                      isActive
                        ? 'border-[#203A30] bg-[#E2DFD4] text-[#252923] ring-2 ring-[#203A30]/20 dark:border-[#C7A66A] dark:bg-[#2E312B] dark:text-[#F3F2EC]'
                        : 'border-[#D6D2C7] bg-white text-[#585850] hover:border-[#B7B2A5] hover:bg-[#F6F5EF] dark:border-[#353732] dark:bg-[#171E1A] dark:text-[#C8C5BC] dark:hover:bg-[#282B26]'
                    }`}
                  >
                    {missing.dimension}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Verification & security alerts */}
      {alerts.length > 0 && (
        <div className="flex flex-col gap-2.5" aria-label="Verification and security alerts">
          {alerts.map((alert) => {
            const isWarning = alert.severity === 'warning';
            return (
              <div
                key={alert.id}
                className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs ${
                  isWarning
                    ? 'border-[#E6CFA0] bg-[#FBF4E4] text-[#784C10] dark:border-[#5D4926] dark:bg-[#262015] dark:text-[#F0D49B]'
                    : 'border-[#E2DFD4] bg-white text-[#252923] shadow-[0_2px_6px_rgba(32,58,48,0.03)] dark:border-[#28332C] dark:bg-[#171E1A] dark:text-[#F3F2EC]'
                }`}
              >
                {isWarning ? (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B87D22] dark:text-[#E5C27D]" />
                ) : (
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#47745B] dark:text-[#C7A66A]" />
                )}
                <div>
                  <p className="font-semibold tracking-tight">{alert.title}</p>
                  <p className="mt-0.5 leading-relaxed opacity-90">{alert.message}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
