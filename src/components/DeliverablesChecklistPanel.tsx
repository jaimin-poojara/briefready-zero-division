'use client';

import { useState } from 'react';
import { Check, ListChecks, Plus, Trash2 } from 'lucide-react';
import { formatChecklistText } from '@/lib/formatters/export-formatter';
import type { ChecklistItem } from '@/types/audit';
import { CopyButton } from './CopyButton';

interface DeliverablesChecklistPanelProps {
  items: ChecklistItem[];
  onToggle: (id: string) => void;
  onEditText: (id: string, text: string) => void;
  onAdd: (text: string, kind: 'confirmed_deliverable' | 'unresolved_decision' | 'custom') => void;
  onRemove: (id: string) => void;
}

export function DeliverablesChecklistPanel({
  items,
  onToggle,
  onEditText,
  onAdd,
  onRemove,
}: DeliverablesChecklistPanelProps) {
  const [newText, setNewText] = useState('');
  const [newKind, setNewKind] = useState<'unresolved_decision' | 'custom'>('unresolved_decision');

  const completedCount = items.filter((i) => i.completed).length;

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newText.trim();
    if (!trimmed) return;
    const formatted =
      newKind === 'unresolved_decision' && !trimmed.toLowerCase().includes('to be confirmed')
        ? `[To be confirmed] ${trimmed}`
        : trimmed;
    onAdd(formatted, newKind);
    setNewText('');
  }

  return (
    <section
      id="section-checklist"
      aria-label="Editable deliverables checklist"
      className="scroll-mt-24 lg:scroll-mt-36 rounded-2xl border border-[#E2DFD4] bg-white p-5 shadow-[0_8px_24px_rgba(32,58,48,0.05)] sm:p-6 dark:border-[#28332C] dark:bg-[#171E1A]"
    >
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E2DFD4] pb-4 dark:border-[#28332C]">
        <div>
          <div className="flex items-center gap-2">
            <ListChecks className="h-4 w-4 text-[#203A30] dark:text-[#8FB09C]" aria-hidden="true" />
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#47745B] dark:text-[#C7A66A]">
              Scope Checklist
            </span>
          </div>
          <h2 className="mt-0.5 font-display text-lg font-bold tracking-tight text-[#252923] dark:text-[#F3F2EC]">
            Deliverables &amp; Open Decisions
          </h2>
          <p className="mt-0.5 text-xs text-[#676A61] dark:text-[#A2A69C]">
            <span className="font-mono font-medium tabular-nums text-[#252923] dark:text-[#F3F2EC]">
              {completedCount}/{items.length}
            </span>{' '}
            checked · Unresolved decisions stay separate from agreed deliverables.
          </p>
        </div>

        <CopyButton
          label="Copy Deliverables Checklist"
          getText={() => formatChecklistText(items)}
        />
      </div>

      <div className="mt-4 flex flex-col gap-2">
        {items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#E2DFD4] p-4 text-center text-xs text-[#676A61] dark:border-[#28332C] dark:text-[#A2A69C]">
            No checklist items yet. Add one below.
          </p>
        ) : (
          items.map((item) => {
            const badgeLabel =
              item.kind === 'confirmed_deliverable'
                ? 'Confirmed'
                : item.kind === 'unresolved_decision'
                  ? 'Unresolved'
                  : 'Custom note';

            const badgeClass =
              item.kind === 'confirmed_deliverable'
                ? 'border-[#B6C8BA] bg-[#E6E9DD] text-[#203A30] dark:border-[#3A5344] dark:bg-[#1F2D25] dark:text-[#DCE6DB]'
                : item.kind === 'unresolved_decision'
                  ? 'border-[#E6CFA0] bg-[#FBF4E4] text-[#8A5A16] dark:border-[#5D4926] dark:bg-[#262015] dark:text-[#E5C27D]'
                  : 'border-[#D6D2C7] bg-[#EFECE4] text-[#585850] dark:border-[#353732] dark:bg-[#212320] dark:text-[#C8C5BC]';

            return (
              <div
                key={item.id}
                className={`group flex items-start gap-3 rounded-xl border p-3 transition-colors duration-150 ${
                  item.completed
                    ? 'border-[#E2DFD4] bg-[#F6F5EF] dark:border-[#28332C] dark:bg-[#121814]'
                    : 'border-[#E2DFD4] bg-white hover:border-[#C8C4B6] dark:border-[#28332C] dark:bg-[#141A16] dark:hover:border-[#3A453E]'
                }`}
              >
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={item.completed}
                  aria-label={`Mark "${item.text}" as ${item.completed ? 'incomplete' : 'completed'}`}
                  onClick={() => onToggle(item.id)}
                  className={`br-interactive-btn mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30] ${
                    item.completed
                      ? 'border-[#203A30] bg-[#203A30] text-white dark:border-[#8FB09C] dark:bg-[#47745B]'
                      : 'border-[#C8C3B4] bg-white hover:border-[#47745B] dark:border-[#4B544E] dark:bg-[#171E1A]'
                  }`}
                >
                  {item.completed && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
                </button>

                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${badgeClass}`}
                    >
                      {badgeLabel}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={item.text}
                    onChange={(e) => onEditText(item.id, e.target.value)}
                    aria-label={`Edit checklist item: ${item.text}`}
                    className={`w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-xs transition-colors focus:border-[#E2DFD4] focus:bg-[#F6F5EF] focus:outline-none dark:focus:border-[#28332C] dark:focus:bg-[#121814] ${
                      item.completed
                        ? 'text-[#676A61] line-through dark:text-[#989C92]'
                        : 'text-[#252923] dark:text-[#F3F2EC]'
                    }`}
                  />
                </div>

                <button
                  type="button"
                  onClick={() => onRemove(item.id)}
                  aria-label={`Remove checklist item: ${item.text}`}
                  className="mt-0.5 rounded-md p-1 text-[#676A61] opacity-75 transition-all hover:bg-[#FAF1EF] hover:text-[#8A3B31] hover:opacity-100 dark:hover:bg-[#2A1A18] dark:hover:text-[#F0BDB6] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Add item form */}
      <form onSubmit={handleAdd} className="mt-4 flex flex-col gap-2 sm:flex-row">
        <select
          value={newKind}
          onChange={(e) => setNewKind(e.target.value as 'unresolved_decision' | 'custom')}
          aria-label="Checklist item category"
          className="h-9 rounded-lg border border-[#E2DFD4] bg-[#F6F5EF] px-2.5 text-xs font-medium text-[#252923] focus:border-[#203A30] focus:outline-none dark:border-[#28332C] dark:bg-[#121814] dark:text-[#F3F2EC]"
        >
          <option value="unresolved_decision">Unresolved Decision</option>
          <option value="custom">Custom Note</option>
        </select>

        <input
          type="text"
          value={newText}
          onChange={(e) => setNewText(e.target.value)}
          placeholder="Add an open decision or checklist item…"
          aria-label="New checklist item text"
          className="h-9 flex-1 rounded-lg border border-[#E2DFD4] bg-white px-3 text-xs text-[#252923] placeholder:text-[#676A61]/70 focus:border-[#47745B] focus:outline-none focus:ring-3 focus:ring-[#47745B]/15 dark:border-[#28332C] dark:bg-[#141A16] dark:text-[#F3F2EC]"
        />

        <button
          type="submit"
          disabled={newText.trim().length === 0}
          className="btn-brand-gradient inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold text-white transition-all disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Add</span>
        </button>
      </form>
    </section>
  );
}
