import React, { useEffect, useRef, useState } from 'react';

export function CopyReference({ reference }: { reference: string }) {
  const [feedback, setFeedback] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    const value = reference.replace(/^#/, '');
    let copied = false;
    try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(value); copied = true; } } catch { /* fallback */ }
    if (!copied) {
      const input = document.createElement('textarea');
      input.value = value; input.style.position = 'fixed'; input.style.opacity = '0';
      document.body.appendChild(input); input.select();
      try { copied = document.execCommand('copy'); } catch { /* unsupported */ }
      input.remove();
    }
    setFeedback(copied ? 'Copied' : 'Copy unavailable');
    clearTimeout(timer.current); timer.current = setTimeout(() => setFeedback(''), 1800);
  };
  return <span className="relative min-w-0 flex-1">
    <button type="button" onClick={() => void copy()} title="Copy reference" aria-label={'Copy ' + reference.replace(/^#/, '')}
      className="block max-w-full truncate border-0 bg-transparent p-0 text-left font-mono text-[13px]">
      {reference}
    </button>
    <span role="status" className="pointer-events-none absolute left-0 top-full z-10 whitespace-nowrap text-xs">{feedback}</span>
  </span>;
}
