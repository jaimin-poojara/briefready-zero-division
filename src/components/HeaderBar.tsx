'use client';

import { FileCheck2, Moon, ShieldCheck, Sun } from 'lucide-react';

interface HeaderBarProps {
  isDark: boolean;
  onToggleTheme: () => void;
  geminiConfigured: boolean | null;
}

export function HeaderBar({ isDark, onToggleTheme, geminiConfigured }: HeaderBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E2DFD4] bg-[#F6F5EF]/95 backdrop-blur-md transition-colors dark:border-[#28332C] dark:bg-[#111613]/95">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <div className="btn-brand-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#C7A66A]/45 text-white shadow-[0_2px_6px_rgba(32,58,48,0.22)]">
            <FileCheck2 className="h-4 w-4" aria-hidden="true" />
          </div>

          <div className="flex min-w-0 items-baseline gap-2.5">
            <span className="font-display text-[19px] font-bold tracking-[-0.025em] text-[#252923] dark:text-[#F3F2EC]">
              BriefReady
            </span>
            <span className="hidden text-xs font-medium text-[#676A61] sm:inline dark:text-[#A2A69C]">
              Never Guess Missing Details
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          <span
            className="hidden items-center gap-1.5 text-xs font-medium text-[#676A61] md:inline-flex dark:text-[#A2A69C]"
            title="No accounts or database. Client text is processed in-session only."
          >
            <ShieldCheck
              className="h-3.5 w-3.5 text-[#47745B] dark:text-[#8FB09C]"
              aria-hidden="true"
            />
            <span>Session-only · No DB</span>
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
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2DFD4] bg-white text-[#676A61] shadow-[0_1px_2px_rgba(37,41,35,0.03)] transition-colors hover:border-[#C8C4B6] hover:bg-[#E6E9DD]/60 hover:text-[#252923] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30]/60 dark:border-[#28332C] dark:bg-[#18201B] dark:text-[#A2A69C] dark:hover:bg-[#202A24] dark:hover:text-[#F3F2EC] cursor-pointer"
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
    </header>
  );
}
