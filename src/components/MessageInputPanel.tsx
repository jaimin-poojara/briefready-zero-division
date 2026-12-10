'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Eraser,
  Info,
  Loader2,
  ScanSearch,
} from 'lucide-react';
import { SAMPLE_CLIENT_REQUESTS, type SampleClientRequest } from '@/lib/samples';
import { MAX_MESSAGE_LENGTH, MIN_MESSAGE_LENGTH } from '@/lib/validation/input-validator';
import type { ProjectType } from '@/types/audit';

interface MessageInputPanelProps {
  message: string;
  projectType: ProjectType;
  isLoading: boolean;
  errorMessage: string | null;
  onMessageChange: (val: string) => void;
  onProjectTypeChange: (val: ProjectType) => void;
  onLoadSample: (sample: SampleClientRequest) => void;
  onClear: () => void;
  onSubmit: () => void;
}

const PROJECT_TYPE_OPTIONS: Array<{ value: ProjectType; label: string }> = [
  { value: 'auto', label: 'Auto-detect project type' },
  { value: 'website', label: 'Website / Marketing Site' },
  { value: 'ecommerce', label: 'E-commerce Store' },
  { value: 'webapp', label: 'Web Application / SaaS' },
  { value: 'mobile_app', label: 'Mobile App (iOS / Android)' },
  { value: 'api_backend', label: 'API / Backend Service' },
  { value: 'redesign', label: 'Website Redesign' },
];

export function MessageInputPanel({
  message,
  projectType,
  isLoading,
  errorMessage,
  onMessageChange,
  onProjectTypeChange,
  onLoadSample,
  onClear,
  onSubmit,
}: MessageInputPanelProps) {
  const [previewSampleId, setPreviewSampleId] = useState<string>(SAMPLE_CLIENT_REQUESTS[0].id);

  const charCount = message.length;
  const trimmedLen = message.trim().length;
  const isTooLong = charCount > MAX_MESSAGE_LENGTH;
  const isTooShort = trimmedLen > 0 && trimmedLen < MIN_MESSAGE_LENGTH;

  const matchedSample = SAMPLE_CLIENT_REQUESTS.find(
    (s) => s.message.trim() === message.trim()
  );
  const previewSample =
    matchedSample ??
    SAMPLE_CLIENT_REQUESTS.find((s) => s.id === previewSampleId) ??
    SAMPLE_CLIENT_REQUESTS[0];
  const isPreviewLoaded = message.trim() === previewSample.message.trim();

  function handleSelectSample(sample: SampleClientRequest) {
    setPreviewSampleId(sample.id);
    onLoadSample(sample);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !isLoading) {
      e.preventDefault();
      onSubmit();
    }
  }

  return (
    <section
      aria-label="Client message audit workspace"
      className="animate-editorial-enter overflow-hidden rounded-2xl border border-[#E2DFD4] bg-white shadow-[0_18px_45px_rgba(32,58,48,0.12)] dark:border-[#28332C] dark:bg-[#171E1A] dark:shadow-[0_18px_45px_rgba(0,0,0,0.4)]"
    >
      {/* Workspace Top Bar */}
      <div className="flex flex-col gap-3 border-b border-[#E2DFD4] bg-[#F6F5EF]/60 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7 dark:border-[#28332C] dark:bg-[#121814]">
        <div>
          <h2 className="font-display text-base font-bold tracking-tight text-[#252923] dark:text-[#F3F2EC]">
            Client Request Audit Console
          </h2>
          <p className="text-xs text-[#676A61] dark:text-[#A2A69C]">
            Every confirmed point requires a verbatim quote; unconfirmed items stay marked To be
            confirmed.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <label
            htmlFor="project-type-select"
            className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#676A61] dark:text-[#A2A69C]"
          >
            Baseline
          </label>
          <select
            id="project-type-select"
            value={projectType}
            onChange={(e) => onProjectTypeChange(e.target.value as ProjectType)}
            disabled={isLoading}
            className="h-9 rounded-lg border border-[#E2DFD4] bg-white px-3 text-xs font-medium text-[#252923] shadow-[0_1px_2px_rgba(37,41,35,0.04)] transition-colors hover:border-[#47745B]/50 focus:border-[#203A30] focus:outline-none focus:ring-3 focus:ring-[#47745B]/15 dark:border-[#28332C] dark:bg-[#18201B] dark:text-[#F3F2EC]"
          >
            {PROJECT_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Asymmetric 7/5 Composer & Sample Library */}
      <div className="grid grid-cols-1 gap-6 p-5 sm:p-7 lg:grid-cols-12 lg:gap-7">
        {/* Left (7 cols): Primary Input Composer */}
        <div className="flex flex-col justify-between lg:col-span-7">
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <label
                htmlFor="client-message-input"
                className="text-xs font-semibold tracking-tight text-[#252923] dark:text-[#F3F2EC]"
              >
                Raw Client Message
              </label>
              <span className="hidden items-center gap-1.5 text-[11px] text-[#676A61] sm:inline-flex dark:text-[#A2A69C]">
                <kbd className="rounded border border-[#E2DFD4] bg-[#F6F5EF] px-1.5 py-0.5 font-mono text-[10px] text-[#676A61] dark:border-[#28332C] dark:bg-[#121814] dark:text-[#A2A69C]">
                  Ctrl/⌘ + Enter
                </kbd>
                <span>to run audit</span>
              </span>
            </div>

            <div
              className={`overflow-hidden rounded-xl border transition-all duration-150 ${
                isTooLong
                  ? 'border-[#C97163] focus-within:ring-3 focus-within:ring-[#C97163]/20'
                  : 'border-[#E2DFD4] focus-within:border-[#47745B] focus-within:ring-3 focus-within:ring-[#47745B]/15 dark:border-[#28332C] dark:focus-within:border-[#6EA084]'
              }`}
            >
              <textarea
                id="client-message-input"
                rows={6}
                value={message}
                onChange={(e) => onMessageChange(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={isLoading}
                placeholder='Paste a WhatsApp message, email, or DM here — e.g. "Build a modern website quickly."'
                className="w-full resize-y bg-white p-4 text-[14px] leading-[1.7] text-[#252923] placeholder:text-[#676A61]/60 focus:outline-none dark:bg-[#131915] dark:text-[#F3F2EC] dark:placeholder:text-[#77766E]"
              />

              <div className="flex flex-col gap-2.5 border-t border-[#E2DFD4] bg-[#F6F5EF]/80 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-[#28332C] dark:bg-[#121814]">
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      isTooLong
                        ? 'font-semibold text-[#9B3B2E] dark:text-[#F0BDB6]'
                        : isTooShort
                          ? 'text-[#8A5A16] dark:text-[#E5C27D]'
                          : 'text-[#676A61] dark:text-[#A2A69C]'
                    }`}
                  >
                    {charCount.toLocaleString()} / {MAX_MESSAGE_LENGTH.toLocaleString()} chars
                  </span>
                  {isTooShort && (
                    <span className="text-[11px] text-[#8A5A16] dark:text-[#E5C27D]">
                      Minimum {MIN_MESSAGE_LENGTH} characters
                    </span>
                  )}
                  {isTooLong && (
                    <span className="text-[11px] font-medium text-[#9B3B2E] dark:text-[#F0BDB6]">
                      Exceeds maximum length
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClear}
                    disabled={isLoading || message.length === 0}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2DFD4] bg-white px-3 py-2 text-xs font-medium text-[#676A61] shadow-[0_1px_1px_rgba(37,41,35,0.02)] transition-colors hover:border-[#C8C4B6] hover:bg-[#E6E9DD]/50 hover:text-[#252923] disabled:cursor-not-allowed disabled:opacity-45 dark:border-[#28332C] dark:bg-[#18201B] dark:text-[#A2A69C] dark:hover:bg-[#202A24] dark:hover:text-[#F3F2EC] cursor-pointer"
                  >
                    <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Clear</span>
                  </button>

                  <button
                    type="button"
                    onClick={onSubmit}
                    disabled={isLoading || isTooLong}
                    className="btn-brand-gradient inline-flex items-center gap-2 rounded-lg px-4 py-2 text-[13px] font-semibold text-white shadow-[0_3px_10px_rgba(32,58,48,0.24)] transition-all duration-150 active:translate-y-[0.5px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30]/70 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Auditing Request…</span>
                      </>
                    ) : (
                      <>
                        <ScanSearch className="h-4 w-4 text-[#C7A66A]" aria-hidden="true" />
                        <span>Audit Request</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-[#676A61] dark:text-[#A2A69C]">
            <Info
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#47745B] dark:text-[#C7A66A]"
              aria-hidden="true"
            />
            <span>
              No accounts or database. Messages are processed server-side via Google Gemini on
              Vercel—do not paste passwords, IDs, or private legal documents.
            </span>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="mt-3.5 flex items-start gap-2.5 rounded-xl border border-[#E6C7C2] bg-[#FAF1EF] px-3.5 py-2.5 text-xs leading-relaxed text-[#8A3B31] dark:border-[#5D332D] dark:bg-[#2A1A18] dark:text-[#F0BDB6]"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-[#9B3B2E] dark:text-[#F0BDB6]"
                aria-hidden="true"
              />
              <span>{errorMessage}</span>
            </div>
          )}
        </div>

        {/* Right (5 cols): Interactive Sample Requests & Verbatim Preview */}
        <aside
          aria-label="Sample client requests"
          className="flex flex-col justify-between rounded-xl border border-[#E2DFD4] bg-gradient-to-br from-[#F6F5EF] to-[#E6E9DD]/65 p-4 sm:p-5 lg:col-span-5 dark:border-[#28332C] dark:from-[#121814] dark:to-[#18221D]"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#203A30] dark:text-[#C7A66A]">
                Sample Requests
              </span>
              <span className="text-[11px] text-[#676A61] dark:text-[#A2A69C]">
                Select to populate
              </span>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-1">
              {SAMPLE_CLIENT_REQUESTS.map((sample) => {
                const isSelected = message.trim() === sample.message.trim();
                return (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => handleSelectSample(sample)}
                    disabled={isLoading}
                    title={sample.description}
                    aria-pressed={isSelected}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-[11.5px] font-medium transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30]/60 cursor-pointer ${
                      isSelected
                        ? 'border-[#203A30] bg-[#E6E9DD] text-[#203A30] shadow-[0_1px_2px_rgba(32,58,48,0.08)] dark:border-[#6EA084] dark:bg-[#1E2B24] dark:text-[#F3F2EC]'
                        : 'border-[#E2DFD4] bg-white/90 text-[#252923] hover:border-[#47745B]/50 hover:bg-white dark:border-[#28332C] dark:bg-[#171E1A] dark:text-[#D5D3CA] dark:hover:border-[#47745B]'
                    }`}
                  >
                    <span className="truncate">{sample.label}</span>
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                        isSelected ? 'bg-[#C7A66A]' : 'bg-[#C8C4B6] dark:bg-[#49554E]'
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>
          </div>

          <div
            aria-label="Example client request preview"
            className="mt-4 rounded-xl border border-[#E2DFD4] bg-white p-3.5 shadow-[0_2px_6px_rgba(32,58,48,0.04)] dark:border-[#28332C] dark:bg-[#171E1A]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-display text-xs font-semibold text-[#252923] dark:text-[#F3F2EC]">
                {previewSample.label}
              </span>

              {isPreviewLoaded ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-[#E6E9DD] px-2 py-0.5 text-[10px] font-semibold text-[#203A30] dark:bg-[#1E2B24] dark:text-[#DCE6DB]">
                  <Check className="h-3 w-3" aria-hidden="true" />
                  Loaded in editor
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => handleSelectSample(previewSample)}
                  disabled={isLoading}
                  className="inline-flex items-center gap-1 rounded-md border border-[#E2DFD4] bg-[#F6F5EF] px-2 py-0.5 text-[10px] font-semibold text-[#203A30] transition-colors hover:border-[#47745B] hover:bg-[#E6E9DD] dark:border-[#28332C] dark:bg-[#121814] dark:text-[#DCE6DB] cursor-pointer"
                >
                  <span>Use example</span>
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>

            <p className="mt-1 text-[11px] leading-relaxed text-[#676A61] dark:text-[#A2A69C]">
              {previewSample.description}
            </p>

            <p className="mt-2.5 whitespace-pre-wrap rounded-lg border border-[#E2DFD4] bg-[#F6F5EF] px-3 py-2 font-mono text-[11.5px] leading-relaxed text-[#252923] dark:border-[#28332C] dark:bg-[#121814] dark:text-[#E5E3DB]">
              {previewSample.message}
            </p>
          </div>
        </aside>
      </div>
    </section>
  );
}
