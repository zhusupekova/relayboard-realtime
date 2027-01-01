import { useMemo } from 'react';
import type { FeedMessage, Priority, TaskItem } from '../shared/types.ts';
import { COLUMNS } from './KanbanBoard.tsx';

interface RoomAnalyticsViewProps {
  tasks: TaskItem[];
  feed: FeedMessage[];
  activeUsersCount: number;
}

const PRIORITY_LABELS: Record<Priority, { label: string; barClass: string }> = {
  high: { label: 'Высокий', barClass: 'bg-red-600 dark:bg-red-500' },
  medium: { label: 'Средний', barClass: 'bg-amber-500 dark:bg-amber-400' },
  low: { label: 'Низкий', barClass: 'bg-slate-400 dark:bg-slate-500' },
};

export function RoomAnalyticsView({
  tasks,
  feed,
  activeUsersCount,
}: RoomAnalyticsViewProps) {
  const stats = useMemo(() => {
    const total = tasks.length;
    const done = tasks.filter((t) => t.columnId === 'done').length;
    const completionPct = total > 0 ? Math.round((done / total) * 100) : 0;

    let totalChecklist = 0;
    let doneChecklist = 0;
    let totalComments = 0;

    const byColumn = COLUMNS.map((c) => {
      const count = tasks.filter((t) => t.columnId === c.id).length;
      return {
        id: c.id,
        title: c.title,
        count,
        pct: total > 0 ? Math.round((count / total) * 100) : 0,
      };
    });

    const byPriority: Array<{ id: Priority; label: string; count: number; pct: number; barClass: string }> = (
      ['high', 'medium', 'low'] as const
    ).map((p) => {
      const count = tasks.filter((t) => t.priority === p).length;
      return {
        id: p,
        label: PRIORITY_LABELS[p].label,
        barClass: PRIORITY_LABELS[p].barClass,
        count,
        pct: total > 0 ? Math.round((count / total) * 100) : 0,
      };
    });

    const assigneeMap = new Map<string, { total: number; done: number }>();
    for (const t of tasks) {
      totalComments += t.comments.length;
      for (const item of t.checklist ?? []) {
        totalChecklist += 1;
        if (item.done) doneChecklist += 1;
      }

      const key = t.assignee || 'Без исполнителя';
      const prev = assigneeMap.get(key) ?? { total: 0, done: 0 };
      prev.total += 1;
      if (t.columnId === 'done') prev.done += 1;
      assigneeMap.set(key, prev);
    }

    const byAssignee = Array.from(assigneeMap.entries())
      .map(([name, val]) => ({
        name,
        total: val.total,
        done: val.done,
        open: val.total - val.done,
        pct: val.total > 0 ? Math.round((val.done / val.total) * 100) : 0,
      }))
      .sort((a, b) => b.total - a.total);

    return {
      total,
      done,
      completionPct,
      totalChecklist,
      doneChecklist,
      checklistPct:
        totalChecklist > 0 ? Math.round((doneChecklist / totalChecklist) * 100) : 0,
      totalComments,
      chatCount: feed.filter((f) => f.kind === 'chat').length,
      byColumn,
      byPriority,
      byAssignee,
    };
  }, [tasks, feed]);

  return (
    <div className="flex-1 overflow-y-auto custom-scroll bg-slate-50 dark:bg-slate-950 p-5">
      <div className="max-w-5xl space-y-5">
        {/* Top KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Всего задач
            </div>
            <div className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {stats.total}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Завершено {stats.done} ({stats.completionPct}%)
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Подзадачи чеклистов
            </div>
            <div className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {stats.doneChecklist}/{stats.totalChecklist}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Прогресс {stats.checklistPct}%
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Обсуждение
            </div>
            <div className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {stats.totalComments + stats.chatCount}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {stats.totalComments} комм. · {stats.chatCount} в чате
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Участников сейчас
            </div>
            <div className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {activeUsersCount}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Активных в комнате
            </div>
          </div>
        </div>

        {/* Breakdowns */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* By Column */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Распределение по этапам
            </h3>
            <div className="space-y-3">
              {stats.byColumn.map((col) => (
                <div key={col.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {col.title}
                    </span>
                    <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {col.count} ({col.pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-blue-600 dark:bg-blue-500 transition-all duration-200"
                      style={{ width: `${col.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* By Priority */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Приоритеты задач
            </h3>
            <div className="space-y-3">
              {stats.byPriority.map((p) => (
                <div key={p.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {p.label}
                    </span>
                    <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {p.count} ({p.pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-200 ${p.barClass}`}
                      style={{ width: `${p.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Workload by Assignee */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Нагрузка по исполнителям
            </h3>
          </div>
          {stats.byAssignee.length === 0 ? (
            <div className="p-6 text-xs text-slate-500 dark:text-slate-400 text-center">
              В комнате пока нет задач
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-5">Исполнитель</th>
                  <th className="py-2.5 px-4 text-right">В работе</th>
                  <th className="py-2.5 px-4 text-right">Готово</th>
                  <th className="py-2.5 px-4 text-right">Всего</th>
                  <th className="py-2.5 px-5 w-44">Выполнение</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {stats.byAssignee.map((row) => (
                  <tr key={row.name} className="h-10">
                    <td className="px-5 py-2 font-medium text-slate-800 dark:text-slate-200">
                      {row.name}
                    </td>
                    <td className="px-4 py-2 text-right font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                      {row.open}
                    </td>
                    <td className="px-4 py-2 text-right font-mono text-xs text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {row.done}
                    </td>
                    <td className="px-4 py-2 text-right font-mono text-xs text-slate-900 dark:text-slate-100 tabular-nums font-medium">
                      {row.total}
                    </td>
                    <td className="px-5 py-2">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500"
                            style={{ width: `${row.pct}%` }}
                          />
                        </div>
                        <span className="w-9 text-right font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {row.pct}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </div>
  );
}
