'use client';

import { useState } from 'react';
import { AlertCircle, Check, Copy } from 'lucide-react';

interface CopyButtonProps {
  label: string;
  getText: () => string;
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md';
  className?: string;
}

export function CopyButton({
  label,
  getText,
  variant = 'secondary',
  size = 'sm',
  className = '',
}: CopyButtonProps) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'error'>('idle');

  async function handleCopy() {
    const text = getText();
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(textarea);
        if (!ok) throw new Error('Copy command failed');
      }
      setStatus('copied');
      setTimeout(() => setStatus('idle'), 2200);
    } catch {
      setStatus('error');
      setTimeout(() => setStatus('idle'), 2800);
    }
  }

  const baseStyles =
    'inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30]/60 focus-visible:ring-offset-1 dark:focus-visible:ring-[#C7A66A] cursor-pointer';

  const sizeStyles = size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-[13px]';

  const variantStyles =
    variant === 'primary'
      ? 'btn-brand-gradient text-white shadow-[0_2px_6px_rgba(32,58,48,0.2)] active:translate-y-[0.5px]'
      : variant === 'ghost'
        ? 'text-[#676A61] hover:bg-[#E6E9DD] hover:text-[#252923] dark:text-[#A2A69C] dark:hover:bg-[#1A231E] dark:hover:text-[#F3F2EC]'
        : 'border border-[#E2DFD4] bg-white text-[#252923] shadow-[0_1px_2px_rgba(37,41,35,0.03)] hover:border-[#C8C4B6] hover:bg-[#F6F5EF] dark:border-[#28332C] dark:bg-[#18201B] dark:text-[#F3F2EC] dark:hover:bg-[#202A24]';

  const stateOverride =
    status === 'copied'
      ? 'border border-[#B6C8BA] bg-[#E6E9DD] text-[#203A30] dark:border-[#3A5344] dark:bg-[#1F2D25] dark:text-[#DCE6DB]'
      : status === 'error'
        ? 'border border-[#E6C7C2] bg-[#FAF1EF] text-[#8A3B31] dark:border-[#5D332D] dark:bg-[#2A1A18] dark:text-[#F0BDB6]'
        : '';

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`${baseStyles} ${sizeStyles} ${status === 'idle' ? variantStyles : stateOverride} ${className}`}
      aria-live="polite"
    >
      {status === 'copied' ? (
        <>
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Copied</span>
        </>
      ) : status === 'error' ? (
        <>
          <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Copy failed</span>
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}
