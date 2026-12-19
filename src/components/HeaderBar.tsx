'use client';

import {
  Check,
  Database,
  FileCheck2,
  FolderKanban,
  Loader2,
  Moon,
  ShieldAlert,
  Sun,
} from 'lucide-react';
import type { WorkspaceSaveState } from '@/types/audit';
import { ScrollProgressBar } from './ScrollProgressBar';

interface HeaderBarProps {
  isDark: boolean;
  onToggleTheme: () => void;
  geminiConfigured: boolean | null;
  projectCount?: number;
  saveState?: WorkspaceSaveState;
  onOpenHistory?: () => void;
}

export function HeaderBar({
  isDark,
  onToggleTheme,
  geminiConfigured,
  projectCount = 0,
  saveState = 'idle',
  onOpenHistory,
}: HeaderBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E2DFD4] bg-[#F6F5EF]/95 backdrop-blur-md transition-colors dark:border-[#28332C] dark:bg-[#111613]/95">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <div className="btn-brand-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#C7A66A]/45 text-white shadow-[0_2px_6px_rgba(32,58,48,0.22)]">
            <FileCheck2 className="h-4 w-4" aria-hidden="true" />
          </div>

          <div className="flex min-w-0 items-baseline gap-2.5">
            <span className="shrink-0 font-display text-[19px] font-bold tracking-[-0.025em] text-[#252923] dark:text-[#F3F2EC]">
              BriefReady
            </span>
            <span className="hidden whitespace-nowrap text-xs font-medium text-[#676A61] lg:inline dark:text-[#A2A69C]">
              Never Guess Missing Details
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          {saveState !== 'idle' && (
            <span
              role="status"
              aria-live="polite"
              title={
                saveState === 'saving'
                  ? 'Saving changes locally'
                  : saveState === 'saved'
                    ? 'All changes saved to IndexedDB'
                    : saveState === 'memory_fallback'
                      ? 'Using temporary in-memory session storage'
                      : 'Local storage quota error'
              }
              className={`items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors duration-200 ${
                saveState === 'saved' ? 'hidden sm:inline-flex' : 'inline-flex'
              } ${
                saveState === 'error'
                  ? 'border border-[#E6C7C2] bg-[#FAF1EF] text-[#8A3B31] dark:border-[#5D332D] dark:bg-[#2A1A18] dark:text-[#F0BDB6]'
                  : saveState === 'memory_fallback'
                    ? 'border border-[#E6CFA0] bg-[#FBF4E4] text-[#8A5A16] dark:border-[#5D4926] dark:bg-[#262015] dark:text-[#E5C27D]'
                    : 'text-[#676A61] dark:text-[#A2A69C]'
              }`}
            >
              {saveState === 'saving' && (
                <>
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  <span className="hidden sm:inline">Saving…</span>
                </>
              )}
              {saveState === 'saved' && (
                <>
                  <Check className="h-3 w-3 text-[#47745B]" aria-hidden="true" />
                  <span className="hidden lg:inline">All changes saved</span>
                  <span className="sr-only lg:hidden">Saved</span>
                </>
              )}
              {saveState === 'memory_fallback' && (
                <>
                  <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                  <span className="hidden sm:inline">Memory fallback</span>
                </>
              )}
              {saveState === 'error' && (
                <>
                  <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                  <span className="hidden sm:inline">Storage error</span>
                </>
              )}
            </span>
          )}

          {onOpenHistory && (
            <button
              type="button"
              onClick={onOpenHistory}
              className="br-interactive-btn inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2DFD4] bg-white px-2.5 text-xs font-medium text-[#252923] shadow-[0_1px_2px_rgba(37,41,35,0.03)] hover:border-[#47745B]/50 hover:bg-[#E6E9DD]/55 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30]/70 dark:border-[#28332C] dark:bg-[#18201B] dark:text-[#F3F2EC] dark:hover:bg-[#202A24] cursor-pointer"
              aria-label="Open saved projects and audit history"
            >
              <FolderKanban
                className="h-3.5 w-3.5 text-[#203A30] dark:text-[#C7A66A]"
                aria-hidden="true"
              />
              <span>Projects</span>
              <span className="rounded bg-[#E6E9DD] px-1.5 py-0.2 font-mono text-[10.5px] font-semibold tabular-nums text-[#203A30] dark:bg-[#223028] dark:text-[#DCE6DB]">
                {projectCount}
              </span>
            </button>
          )}

          <span
            className="hidden items-center gap-1.5 whitespace-nowrap text-xs font-medium text-[#676A61] xl:inline-flex dark:text-[#A2A69C]"
            title="Workspaces and edits stay strictly in this browser's IndexedDB. No external database or accounts."
          >
            <Database
              className="h-3.5 w-3.5 text-[#47745B] dark:text-[#8FB09C]"
              aria-hidden="true"
            />
            <span>Local IndexedDB · No Cloud DB</span>
          </span>

          {geminiConfigured !== null && (
            <div
              className={`hidden items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium sm:inline-flex ${
                geminiConfigured
                  ? 'border-[#B6C8BA] bg-[#E6E9DD] text-[#203A30] dark:border-[#3A5344] dark:bg-[#1A231E] dark:text-[#DCE6DB]'
                  : 'border-[#E6CFA0] bg-[#FBF4E4] text-[#8A5A16] dark:border-[#5D4926] dark:bg-[#262015] dark:text-[#E5C27D]'
              }`}
              title={
                geminiConfigured
                  ? 'Server-side Gemini API key detected'
                  : 'GEMINI_API_KEY is not configured on the server'
              }
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  geminiConfigured ? 'bg-[#47745B] dark:bg-[#8FB09C]' : 'bg-[#C7A66A]'
                }`}
              />
              <span>{geminiConfigured ? 'AI Ready' : 'API Key Missing'}</span>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            className="br-interactive-btn inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2DFD4] bg-white text-[#676A61] shadow-[0_1px_2px_rgba(37,41,35,0.03)] hover:border-[#C8C4B6] hover:bg-[#E6E9DD]/60 hover:text-[#252923] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30]/70 dark:border-[#28332C] dark:bg-[#18201B] dark:text-[#A2A69C] dark:hover:bg-[#202A24] dark:hover:text-[#F3F2EC] cursor-pointer"
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
      <ScrollProgressBar />
    </header>
  );
}
