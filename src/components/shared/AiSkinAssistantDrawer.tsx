'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowRight,
  BadgeCheck,
  LoaderCircle,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import type { AssistantSuggestedProduct } from '@/app/api/assistant/route';
import { useCompare } from '@/components/marketplace/CompareContext';
import { cn, formatProductTitle, formatVnd } from '@/lib/utils';

interface AiSkinAssistantDrawerProps {
  readonly userName: string;
  readonly skinSummary: string;
}

interface ChatEntry {
  readonly id: string;
  readonly role: 'assistant' | 'user';
  readonly text: string;
  readonly source?: 'gemini' | 'domain';
  readonly products?: readonly AssistantSuggestedProduct[];
}

const QUICK_PROMPTS = [
  'Gợi ý 2 món hợp da tôi nhất đang bán',
  'Dùng BHA chung buổi với Retinol được không?',
  'Giải thích các thành phần cần tránh của tôi',
  'Cơ chế bàn giao trực tiếp qua mã QR hoạt động thế nào?',
] as const;

/** Render gọn **đậm** & xuống dòng cho tin nhắn trợ lý mà không cần thư viện markdown ngoài */
function FormattedReply({ text }: { text: string }) {
  return (
    <div className="space-y-1.5 whitespace-pre-wrap">
      {text.split('\n').map((line, i) => {
        const parts = line.split(/(\*\*[^*]+\*\*)/g);
        return (
          <p key={i} className="leading-relaxed">
            {parts.map((part, j) =>
              part.startsWith('**') && part.endsWith('**') ? (
                <strong key={j} className="font-bold text-slate-900">
                  {part.slice(2, -2)}
                </strong>
              ) : (
                <span key={j}>{part}</span>
              )
            )}
          </p>
        );
      })}
    </div>
  );
}

/**
 * Màn 02 — Trợ lý ReSkin AI nổi ở góc dưới bên phải.
 * Tự động nâng vị trí lên trên StickyCompareTray khi khay so sánh đang mở.
 */
export function AiSkinAssistantDrawer({ userName, skinSummary }: AiSkinAssistantDrawerProps) {
  const pathname = usePathname();
  const { compareItems, isTrayCollapsed } = useCompare();

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatEntry[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: `Xin chào **${userName}**! Mình là **Trợ lý ReSkin AI**.\nHồ sơ hiện tại của bạn: **${skinSummary}**.\nBạn muốn tìm mỹ phẩm hợp da, kiểm tra xung đột hoạt chất hay hỏi về bàn giao trực tiếp qua mã QR và Ví bảo chứng?`,
      source: 'domain',
    },
  ]);

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open, loading]);

  const trayVisible = compareItems.length > 0 && pathname !== '/compare';
  const bottomOffsetClass = trayVisible
    ? isTrayCollapsed
      ? 'bottom-16'
      : 'bottom-28 sm:bottom-24'
    : 'bottom-4';

  const askAssistant = async (rawQuestion?: string) => {
    const question = (rawQuestion ?? input).trim();
    if (!question || loading) return;

    setInput('');
    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: 'user', text: question },
    ]);
    setLoading(true);

    try {
      const response = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: question }),
      });

      const payload = (await response.json()) as {
        reply?: string;
        source?: 'gemini' | 'domain';
        suggestedProducts?: AssistantSuggestedProduct[];
        error?: string;
      };

      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          text:
            payload.reply ??
            payload.error ??
            'Rất tiếc, mình chưa kết nối được dữ liệu. Bạn thử hỏi lại nhé!',
          source: payload.source ?? 'domain',
          products: payload.suggestedProducts ?? [],
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          text: 'Mất kết nối tạm thời tới trợ lý. Vui lòng thử lại sau vài giây.',
          source: 'domain',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={cn(
        'fixed right-3.5 z-40 transition-[bottom] duration-200 sm:right-4',
        bottomOffsetClass
      )}
    >
      {open ? (
        <div
          role="dialog"
          aria-label="Trợ lý ReSkin AI"
          className="flex h-[min(78vh,540px)] w-[min(92vw,390px)] animate-pop-in flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-pop"
        >
          {/* Header — Icon Sparkles gọn nhẹ đồng bộ Skin-Tech SaaS */}
          <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-forest-900 to-jade-700 px-4 py-3 text-white">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/15">
                <Sparkles className="size-4 text-jade-200" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-extrabold leading-tight">Trợ lý ReSkin AI</p>
                <p className="truncate text-[11px] text-jade-100">
                  {loading ? 'Đang phân tích hồ sơ da…' : `${userName} · ${skinSummary}`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Đóng Trợ lý ReSkin"
              className="rounded-xl p-1.5 text-white/80 transition hover:bg-white/15 hover:text-white"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>

          {/* Luồng tin nhắn */}
          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-slate-50/50 p-4">
            {messages.map((entry) => (
              <div
                key={entry.id}
                className={cn(
                  'flex flex-col gap-2',
                  entry.role === 'user' ? 'items-end' : 'items-start'
                )}
              >
                <div
                  className={cn(
                    'max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs',
                    entry.role === 'user'
                      ? 'rounded-br-sm bg-forest-900 font-medium text-white'
                      : 'rounded-bl-sm border border-slate-200/80 bg-white text-slate-700 shadow-xs'
                  )}
                >
                  {entry.role === 'assistant' ? (
                    <FormattedReply text={entry.text} />
                  ) : (
                    <p className="leading-relaxed">{entry.text}</p>
                  )}
                  {entry.role === 'assistant' && entry.source && (
                    <p className="mt-1.5 text-[10px] font-semibold text-slate-400">
                      {entry.source === 'gemini'
                        ? '✦ Trợ lý ReSkin AI · Dữ liệu trực tiếp'
                        : 'Trợ lý phân tích dữ liệu ReSkin'}
                    </p>
                  )}
                </div>

                {/* Thẻ sản phẩm gợi ý có link trực tiếp */}
                {entry.products && entry.products.length > 0 && (
                  <div className="w-full max-w-[92%] space-y-1.5">
                    {entry.products.map((p) => (
                      <Link
                        key={p.id}
                        href={`/products/${p.id}`}
                        onClick={() => setOpen(false)}
                        className="flex items-center justify-between gap-2.5 rounded-xl border border-jade-100 bg-white p-2.5 shadow-xs transition hover:border-jade-700 hover:bg-jade-50/40"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-1 truncate text-xs font-bold text-slate-900">
                            <span className="truncate">
                              {p.brand} · {formatProductTitle(p.title)}
                            </span>
                            {p.isVerified && (
                              <BadgeCheck className="size-3.5 shrink-0 text-jade-700" aria-hidden="true" />
                            )}
                          </p>
                          <p className="mt-0.5 text-[11px] font-extrabold tabular-nums text-forest-900">
                            {formatVnd(p.price)}
                          </p>
                        </div>
                        <span
                          className={cn(
                            'rs-chip shrink-0 !px-2 !py-0.5 text-[11px] font-extrabold tabular-nums',
                            p.tier === 'green'
                              ? 'border-jade-200 bg-jade-50 text-jade-800'
                              : p.tier === 'yellow'
                                ? 'border-amber-200 bg-amber-50 text-amber-800'
                                : 'border-rose-200 bg-rose-50 text-rose-700'
                          )}
                        >
                          {p.score}/100
                        </span>
                        <ArrowRight className="size-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-500">
                <LoaderCircle className="size-3.5 animate-spin text-jade-700" aria-hidden="true" />
                Đang đối chiếu Hồ sơ cơ địa da và sản phẩm trên sàn…
              </div>
            )}
          </div>

          {/* 4 chip câu hỏi nhanh 1 chạm */}
          <div className="border-t border-slate-100 bg-white px-3 py-2">
            <div className="scrollbar-none flex gap-1.5 overflow-x-auto pb-1">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={loading}
                  onClick={() => void askAssistant(prompt)}
                  className="shrink-0 rounded-full border border-jade-200 bg-jade-50/70 px-2.5 py-1 text-[11px] font-semibold text-forest-900 transition hover:bg-jade-100"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>

          {/* Ô nhập câu hỏi */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void askAssistant();
            }}
            className="flex items-center gap-2 border-t border-slate-200/80 bg-white p-3"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Hỏi về độ hợp da, thành phần mỹ phẩm, mã ưu đãi..."
              className="rs-input !py-2 text-xs"
            />
            <button
              type="submit"
              disabled={loading || input.trim().length === 0}
              aria-label="Gửi câu hỏi"
              className="rs-btn-primary size-9 shrink-0 !p-0"
            >
              <Send className="size-4" aria-hidden="true" />
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Mở Trợ lý ReSkin AI"
          className="group flex items-center gap-2 rounded-full bg-gradient-to-r from-forest-900 to-jade-700 px-3.5 py-2.5 text-xs font-extrabold text-white shadow-lg hover:from-forest-800 hover:to-jade-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-jade-500 focus-visible:ring-offset-2 sm:gap-2.5 sm:py-2 sm:pl-2.5 sm:pr-4 sm:shadow-pop"
        >
          <span className="flex size-6 items-center justify-center rounded-full border border-white/15 bg-white/15 sm:size-8">
            <Sparkles className="size-3.5 text-jade-200 sm:size-4" aria-hidden="true" />
          </span>
          <span className="sm:hidden">Hỏi AI</span>
          <span className="hidden sm:inline">Trợ lý ReSkin AI</span>
        </button>
      )}
    </div>
  );
}
