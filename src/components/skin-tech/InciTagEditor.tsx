'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { lookupInciEntry } from '@/lib/domain/inci-dictionary';
import { cn } from '@/lib/utils';

interface InciTagEditorProps {
  readonly value: readonly string[];
  readonly onChange: (next: string[]) => void;
  readonly disabled?: boolean;
  readonly id?: string;
  readonly max?: number;
}

function mergeTags(current: readonly string[], rawText: string, max: number): string[] {
  const next = [...current];
  const seen = new Set(current.map((t) => t.toLowerCase()));
  for (const piece of rawText.split(/[,;\n]+/)) {
    const tag = piece.trim().replace(/\s+/g, ' ');
    if (!tag || tag.length > 150 || next.length >= max) continue;
    const key = tag.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      next.push(tag);
    }
  }
  return next;
}

/** Ô nhập thẻ thành phần INCI: Enter/dấu phẩy để thêm, ✕ để xóa. Chất dễ kích ứng/hoạt chất mạnh được tô màu. */
export function InciTagEditor({ value, onChange, disabled, id, max = 80 }: InciTagEditorProps) {
  const [draft, setDraft] = useState('');

  const commit = (text: string) => {
    if (!text.trim()) return;
    onChange(mergeTags(value, text, max));
    setDraft('');
  };

  return (
    <div
      className={cn(
        'flex min-h-[46px] flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-2 transition focus-within:border-jade-700 focus-within:ring-2 focus-within:ring-jade-700/15',
        disabled && 'bg-slate-50'
      )}
    >
      {value.map((tag) => {
        const entry = lookupInciEntry(tag);
        const tone = entry?.isIrritant
          ? 'border-amber-200 bg-amber-50 text-amber-800'
          : entry?.isStrongActive
            ? 'border-violet-200 bg-violet-50 text-violet-700'
            : 'border-slate-200 bg-slate-50 text-slate-700';
        return (
          <span key={tag} className={cn('rs-chip', tone)} title={entry?.vietnameseRisk ?? entry?.vietnameseBenefit}>
            {tag}
            {!disabled && (
              <button
                type="button"
                onClick={() => onChange(value.filter((t) => t !== tag))}
                className="-mr-0.5 rounded-full p-0.5 opacity-60 transition hover:bg-black/5 hover:opacity-100"
                aria-label={`Xóa ${tag}`}
              >
                <X className="size-3" aria-hidden="true" />
              </button>
            )}
          </span>
        );
      })}
      <input
        id={id}
        value={draft}
        disabled={disabled}
        onChange={(event) => {
          const text = event.target.value;
          if (/[,;\n]/.test(text)) commit(text);
          else setDraft(text);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            commit(draft);
          } else if (event.key === 'Backspace' && draft === '' && value.length > 0) {
            onChange(value.slice(0, -1));
          }
        }}
        onBlur={() => commit(draft)}
        placeholder={value.length === 0 ? 'Nhập thành phần mỹ phẩm rồi nhấn Enter hoặc dấu phẩy…' : 'Thêm thành phần…'}
        className="min-w-[160px] flex-1 border-0 bg-transparent px-1.5 py-1 text-sm text-slate-900 outline-none placeholder:text-slate-400"
      />
    </div>
  );
}
