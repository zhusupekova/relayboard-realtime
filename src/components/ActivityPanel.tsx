import { Send, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { FeedMessage } from '../shared/types.ts';

interface ActivityPanelProps {
  feed: FeedMessage[];
  typingUsers: Record<string, string>;
  clientId: string;
  onSendMessage: (text: string) => void;
  onTyping: (isTyping: boolean) => void;
  onClose: () => void;
}

type FeedFilter = 'all' | 'chat' | 'event';

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ActivityPanel({
  feed,
  typingUsers,
  clientId,
  onSendMessage,
  onTyping,
  onClose,
}: ActivityPanelProps) {
  const [filter, setFilter] = useState<FeedFilter>('all');
  const [draft, setDraft] = useState('');
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const visibleFeed = feed.filter((item) => {
    if (filter === 'all') return true;
    return item.kind === filter;
  });

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [visibleFeed.length]);

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    };
  }, []);

  const handleInputChange = (val: string) => {
    setDraft(val);
    onTyping(val.trim().length > 0);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      onTyping(false);
    }, 1500);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    onSendMessage(draft);
    setDraft('');
    onTyping(false);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
  };

  const typingNames = Object.values(typingUsers);

  return (
    <aside className="w-80 xl:w-96 shrink-0 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Чат и события
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Скрыть панель"
          className="p-1 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Segmented Filter */}
      <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 shrink-0">
        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          {(
            [
              { id: 'all', label: 'Всё' },
              { id: 'chat', label: 'Чат' },
              { id: 'event', label: 'События' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Messages & Events Stream */}
      <div className="flex-1 overflow-y-auto custom-scroll px-4 py-3 space-y-3">
        {visibleFeed.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-8">
            Сообщений и событий пока нет
          </p>
        ) : (
          visibleFeed.map((item) => {
            if (item.kind === 'event') {
              return (
                <div
                  key={item.id}
                  className="text-xs text-slate-500 dark:text-slate-400 flex items-baseline justify-between gap-2 py-1"
                >
                  <p className="min-w-0 leading-relaxed">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {item.authorName}
                    </span>{' '}
                    {item.text}
                  </p>
                  <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
                    {formatTime(item.createdAt)}
                  </span>
                </div>
              );
            }

            const isMe = item.authorId === clientId;
            return (
              <div
                key={item.id}
                className={`rounded-lg border px-3 py-2.5 ${
                  isMe
                    ? 'border-blue-200 dark:border-blue-900/70 bg-blue-50/50 dark:bg-blue-950/30'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span
                    className="font-semibold truncate"
                    style={{ color: item.authorColor || '#2563EB' }}
                  >
                    {item.authorName}
                    {isMe ? ' (вы)' : ''}
                  </span>
                  <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
                    {formatTime(item.createdAt)}
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-800 dark:text-slate-200 leading-snug whitespace-pre-wrap">
                  {item.text}
                </p>
              </div>
            );
          })
        )}
        <div ref={listEndRef} />
      </div>

      {/* Typing Indicator + Composer */}
      <div className="border-t border-slate-200 dark:border-slate-800 p-3 bg-white dark:bg-slate-900 shrink-0">
        <div className="h-4 mb-1 px-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
          {typingNames.length > 0 &&
            `${typingNames.join(', ')} ${typingNames.length === 1 ? 'печатает...' : 'печатают...'}`}
        </div>
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={draft}
            onChange={(e) => handleInputChange(e.target.value)}
            placeholder="Написать в комнату..."
            maxLength={600}
            className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            aria-label="Отправить сообщение"
            className="p-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 transition-colors shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </aside>
  );
}
