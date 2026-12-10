'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { formatCompleteAuditText } from '@/lib/formatters/export-formatter';
import { SAMPLE_CLIENT_REQUESTS, type SampleClientRequest } from '@/lib/samples';
import { MAX_MESSAGE_LENGTH, MIN_MESSAGE_LENGTH } from '@/lib/validation/input-validator';
import type {
  AuditApiErrorResponse,
  AuditResult,
  ChecklistItem,
  ClientQuestion,
  ProjectBriefData,
  ProjectType,
} from '@/types/audit';
import { AuditReviewPanel } from './AuditReviewPanel';
import { ClientQuestionsPanel } from './ClientQuestionsPanel';
import { DeliverablesChecklistPanel } from './DeliverablesChecklistPanel';
import { EditableBriefPanel } from './EditableBriefPanel';
import { HeaderBar } from './HeaderBar';
import { MessageInputPanel } from './MessageInputPanel';
import { ReadinessBar } from './ReadinessBar';
import { SourceMessagePanel } from './SourceMessagePanel';

export function BriefReadyWorkspace() {
  const [isDark, setIsDark] = useState(false);
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);

  const [message, setMessage] = useState(SAMPLE_CLIENT_REQUESTS[0].message);
  const [projectType, setProjectType] = useState<ProjectType>(
    SAMPLE_CLIENT_REQUESTS[0].projectType
  );
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [auditResult, setAuditResult] = useState<AuditResult | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  const [editedBrief, setEditedBrief] = useState<ProjectBriefData | null>(null);
  const [editedChecklist, setEditedChecklist] = useState<ChecklistItem[]>([]);
  const [editedQuestions, setEditedQuestions] = useState<ClientQuestion[]>([]);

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
  }, []);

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
    setEditedBrief(null);
    setEditedChecklist([]);
    setEditedQuestions([]);
    setSelectedItemId(null);
  }

  async function handleAuditSubmit() {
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

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const response = await fetch('/api/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, projectType }),
      });

      const payload = await response.json();

      if (!response.ok) {
        const apiErr = payload as AuditApiErrorResponse;
        setErrorMessage(apiErr.error || 'Failed to audit client request.');
        return;
      }

      const result = payload as AuditResult;
      setAuditResult(result);
      setEditedBrief({ ...result.brief });
      setEditedChecklist(result.checklist.map((c) => ({ ...c })));
      setEditedQuestions(result.questions.map((q) => ({ ...q })));
      setSelectedItemId(
        result.confirmedItems[0]?.id ?? result.unclearItems[0]?.id ?? null
      );
    } catch {
      setErrorMessage(
        'Network error reaching BriefReady API. Check your connection and try again.'
      );
    } finally {
      setIsLoading(false);
    }
  }

  function handleBriefFieldChange(key: keyof ProjectBriefData, value: string) {
    setEditedBrief((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  function handleResetBrief() {
    if (auditResult) {
      setEditedBrief({ ...auditResult.brief });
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
  }

  function handleDownloadAuditTxt() {
    if (!auditResult || !editedBrief) return;
    const content = formatCompleteAuditText(
      auditResult,
      editedBrief,
      editedChecklist,
      editedQuestions
    );
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `briefready-audit-${auditResult.auditId.slice(0, 8)}.txt`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="bg-canvas-gradient flex min-h-screen flex-col text-[#252923] dark:text-[#F3F2EC]">
      <HeaderBar
        isDark={isDark}
        onToggleTheme={handleToggleTheme}
        geminiConfigured={geminiConfigured}
      />

      {/* Semrush-inspired Rich Hero Stage + Integrated Audit Workspace */}
      <section className="bg-hero-gradient relative overflow-hidden pt-10 pb-24 text-white sm:pt-12 sm:pb-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <div className="mb-3 flex items-center gap-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#C7A66A]">
                <span className="h-px w-6 bg-[#C7A66A]" aria-hidden="true" />
                <span>Evidence-Backed Requirement Auditor</span>
              </div>
              <h1 className="font-display text-3xl font-extrabold leading-[1.12] tracking-[-0.03em] text-white sm:text-4xl lg:text-[42px]">
                Audit messy client requests.{' '}
                <span className="italic font-semibold text-[#E8D2A4]">
                  Never guess missing details.
                </span>
              </h1>
              <p className="mt-3.5 max-w-2xl text-[15px] leading-relaxed text-[#DCE6DF]">
                Transform vague client messages into quote-verified briefs, deliverables checklists,
                and prioritized follow-up questions—keeping unconfirmed scope strictly marked{' '}
                <span className="font-medium text-white">To be confirmed</span>.
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-3 rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-xs text-[#E6E9DD] backdrop-blur-sm">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#C7A66A]" aria-hidden="true" />
              <div className="leading-snug">
                <div className="font-semibold text-white">Verbatim Quote Verification</div>
                <div className="text-[11px] text-[#CBD6CE]">
                  Unverified claims are blocked automatically
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <main className="relative z-10 mx-auto -mt-16 flex w-full max-w-7xl flex-1 flex-col gap-8 px-4 pb-12 sm:-mt-20 sm:px-6 lg:px-8">
        <MessageInputPanel
          message={message}
          projectType={projectType}
          isLoading={isLoading}
          errorMessage={errorMessage}
          onMessageChange={setMessage}
          onProjectTypeChange={setProjectType}
          onLoadSample={handleLoadSample}
          onClear={handleClear}
          onSubmit={handleAuditSubmit}
        />

        {isLoading && (
          <section
            aria-label="Auditing in progress"
            className="animate-editorial-enter rounded-2xl border border-[#E2DFD4] bg-white p-6 shadow-[0_8px_28px_rgba(32,58,48,0.06)] sm:p-8 dark:border-[#28332C] dark:bg-[#171E1A]"
          >
            <div className="flex items-center gap-3">
              <Loader2
                className="h-4 w-4 animate-spin text-[#203A30] dark:text-[#C7A66A]"
                aria-hidden="true"
              />
              <div>
                <p className="font-display text-base font-bold text-[#252923] dark:text-[#F3F2EC]">
                  Verifying requirements against source evidence…
                </p>
                <p className="mt-0.5 text-xs text-[#676A61] dark:text-[#A2A69C]">
                  Structured extraction → Verbatim quote &amp; semantic verification → Missing
                  baseline checks
                </p>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="h-44 animate-pulse rounded-xl border border-[#E2DFD4] bg-[#F6F5EF] lg:col-span-5 dark:border-[#28332C] dark:bg-[#121814]" />
              <div className="flex flex-col gap-3 lg:col-span-7">
                <div className="h-20 animate-pulse rounded-xl border border-[#E2DFD4] bg-[#F6F5EF] dark:border-[#28332C] dark:bg-[#121814]" />
                <div className="h-20 animate-pulse rounded-xl border border-[#E2DFD4] bg-[#F6F5EF] dark:border-[#28332C] dark:bg-[#121814]" />
              </div>
            </div>
          </section>
        )}

        {!isLoading && auditResult && editedBrief && (
          <div className="animate-editorial-enter flex flex-col gap-7">
            <ReadinessBar
              readiness={auditResult.readiness}
              detectedProjectType={auditResult.detectedProjectType}
              getCompleteAuditText={() =>
                formatCompleteAuditText(
                  auditResult,
                  editedBrief,
                  editedChecklist,
                  editedQuestions
                )
              }
              onDownloadMarkdown={handleDownloadAuditTxt}
            />

            {/* Two-column Side-by-Side Audit Workspace */}
            <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-12">
              <div className="lg:sticky lg:top-20 lg:col-span-5 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:pr-1">
                <SourceMessagePanel
                  originalMessage={auditResult.originalMessage}
                  highlights={auditResult.highlights}
                  missingItems={auditResult.missingItems}
                  alerts={auditResult.alerts}
                  selectedItemId={selectedItemId}
                  onSelectItem={setSelectedItemId}
                />
              </div>

              <div className="flex flex-col gap-6 lg:col-span-7">
                <nav
                  aria-label="Audit output sections"
                  className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#E2DFD4] bg-white px-3.5 py-2.5 shadow-[0_2px_8px_rgba(32,58,48,0.04)] dark:border-[#28332C] dark:bg-[#171E1A]"
                >
                  <span className="mr-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#47745B] dark:text-[#C7A66A]">
                    Workspace
                  </span>
                  {[
                    { href: '#section-audit', label: 'Verification' },
                    { href: '#section-brief', label: 'Project Brief' },
                    { href: '#section-checklist', label: 'Checklist' },
                    { href: '#section-questions', label: 'Client Questions' },
                  ].map((nav) => (
                    <a
                      key={nav.href}
                      href={nav.href}
                      className="rounded-lg px-2.5 py-1 text-xs font-medium text-[#676A61] transition-colors hover:bg-[#E6E9DD] hover:text-[#203A30] dark:text-[#A2A69C] dark:hover:bg-[#202A24] dark:hover:text-[#F3F2EC]"
                    >
                      {nav.label}
                    </a>
                  ))}
                </nav>

                <AuditReviewPanel
                  confirmedItems={auditResult.confirmedItems}
                  unclearItems={auditResult.unclearItems}
                  missingItems={auditResult.missingItems}
                  selectedItemId={selectedItemId}
                  onSelectItem={setSelectedItemId}
                />

                <EditableBriefPanel
                  brief={editedBrief}
                  onChangeField={handleBriefFieldChange}
                  onReset={handleResetBrief}
                />

                <DeliverablesChecklistPanel
                  items={editedChecklist}
                  onToggle={handleToggleChecklistItem}
                  onEditText={handleEditChecklistText}
                  onAdd={handleAddChecklistItem}
                  onRemove={handleRemoveChecklistItem}
                />

                <ClientQuestionsPanel
                  questions={editedQuestions}
                  onEditQuestion={handleEditQuestion}
                  onRemoveQuestion={handleRemoveQuestion}
                />
              </div>
            </div>
          </div>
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
            TryHackingMe Hackathon Round 2 · Core Rule: Never Guess Missing Details
          </span>
        </div>
      </footer>
    </div>
  );
}
