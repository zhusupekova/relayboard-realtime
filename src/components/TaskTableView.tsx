import { ArrowUpDown, CheckSquare, MessageSquare } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ColumnId, Priority, TaskFocusInfo, TaskItem } from '../shared/types.ts';
import { COLUMNS } from './KanbanBoard.tsx';

type SortKey = 'code' | 'title' | 'columnId' | 'priority' | 'assignee' | 'updatedAt';
type SortDir = 'asc' | 'desc';

const PRIORITY_WEIGHT: Record<Priority, number> = {
  high: 3,
  medium: 2,
  low: 1,
};

const COLUMN_WEIGHT: Record<ColumnId, number> = {
  backlog: 0,
  in_progress: 1,
  review: 2,
  done: 3,
};

const PRIORITY_STYLES: Record<Priority, string> = {
  high: 'text-red-600 dark:text-red-400 font-medium',
  medium: 'text-amber-600 dark:text-amber-400 font-medium',
  low: 'text-slate-600 dark:text-slate-400',
};

interface TaskTableViewProps {
  tasks: TaskItem[];
  focusMap: Record<string, TaskFocusInfo>;
  clientId: string;
  onSelectTask: (task: TaskItem) => void;
  onMoveTask: (taskId: string, columnId: ColumnId, targetIndex: number) => void;
  onUpdateTask: (id: string, updates: { priority?: Priority }) => void;
  onQuickCreate: () => void;
}

function formatDateTime(ts: number): string {
  return new Date(ts).toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function TaskTableView({
  tasks,
  focusMap,
  clientId,
  onSelectTask,
  onMoveTask,
  onUpdateTask,
  onQuickCreate,
}: TaskTableViewProps) {
  const [sortKey, setSortKey] = useState<SortKey>('updatedAt');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'updatedAt' ? 'desc' : 'asc');
    }
  };

  const sortedTasks = useMemo(() => {
    const copy = [...tasks];
    copy.sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'code':
          cmp = a.code.localeCompare(b.code, 'ru');
          break;
        case 'title':
          cmp = a.title.localeCompare(b.title, 'ru');
          break;
        case 'columnId':
          cmp = COLUMN_WEIGHT[a.columnId] - COLUMN_WEIGHT[b.columnId];
          break;
        case 'priority':
          cmp = PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
          break;
        case 'assignee':
          cmp = a.assignee.localeCompare(b.assignee, 'ru');
          break;
        case 'updatedAt':
          cmp = a.updatedAt - b.updatedAt;
          break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [tasks, sortKey, sortDir]);

  if (tasks.length === 0) {
    return (
      <div className="flex-1 bg-slate-50 dark:bg-slate-950 p-6 flex items-center justify-center">
        <div className="text-center max-w-sm">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Нет задач по текущим фильтрам
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Сбросьте строку поиска или создайте новую задачу в этой комнате.
          </p>
          <button
            type="button"
            onClick={onQuickCreate}
            className="mt-4 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 whitespace-nowrap"
          >
            + Новая задача
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-auto custom-scroll bg-slate-50 dark:bg-slate-950 p-5">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 text-xs font-semibold text-slate-500 dark:text-slate-400">
                {(
                  [
                    { key: 'code', label: 'Код' },
                    { key: 'title', label: 'Задача' },
                    { key: 'columnId', label: 'Статус' },
                    { key: 'priority', label: 'Приоритет' },
                    { key: 'assignee', label: 'Исполнитель' },
                  ] as const
                ).map((col) => (
                  <th key={col.key} className="py-2.5 px-3.5 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort(col.key)}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100"
                    >
                      <span>{col.label}</span>
                      <ArrowUpDown className="w-3 h-3 opacity-60" />
                    </button>
                  </th>
                ))}
                <th className="py-2.5 px-3.5 whitespace-nowrap">Детали</th>
                <th className="py-2.5 px-3.5 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('updatedAt')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100"
                  >
                    <span>Обновлено</span>
                    <ArrowUpDown className="w-3 h-3 opacity-60" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {sortedTasks.map((task) => {
                const viewer = focusMap[task.id];
                const isOtherViewing = viewer && viewer.clientId !== clientId;
                const checklist = task.checklist ?? [];
                const doneCount = checklist.filter((i) => i.done).length;

                return (
                  <tr
                    key={task.id}
                    onClick={() => onSelectTask(task)}
                    className="h-11 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                  >
                    <td className="px-3.5 py-2 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {task.code}
                    </td>

                    <td className="px-3.5 py-2 min-w-[240px] max-w-md">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {task.title}
                        </span>
                        <span className="text-xs text-slate-400 dark:text-slate-500 shrink-0">
                          · {task.tag}
                        </span>
                      </div>
                      {isOtherViewing && (
                        <div
                          className="text-[11px] font-medium"
                          style={{ color: viewer.color }}
                        >
                          Открыл(а): {viewer.name}
                        </div>
                      )}
                    </td>

                    <td
                      className="px-3.5 py-2 whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <select
                        aria-label={`Статус ${task.code}`}
                        value={task.columnId}
                        onChange={(e) =>
                          onMoveTask(task.id, e.target.value as ColumnId, 0)
                        }
                        className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs font-medium text-slate-800 dark:text-slate-200 focus:border-blue-600 focus:outline-none"
                      >
                        {COLUMNS.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.title}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td
                      className="px-3.5 py-2 whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <select
                        aria-label={`Приоритет ${task.code}`}
                        value={task.priority}
                        onChange={(e) =>
                          onUpdateTask(task.id, {
                            priority: e.target.value as Priority,
                          })
                        }
                        className={`rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs focus:border-blue-600 focus:outline-none ${PRIORITY_STYLES[task.priority]}`}
                      >
                        <option value="high">Высокий</option>
                        <option value="medium">Средний</option>
                        <option value="low">Низкий</option>
                      </select>
                    </td>

                    <td className="px-3.5 py-2 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {task.assignee}
                    </td>

                    <td className="px-3.5 py-2 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        {checklist.length > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <CheckSquare className="w-3 h-3" />
                            {doneCount}/{checklist.length}
                          </span>
                        )}
                        {task.comments.length > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <MessageSquare className="w-3 h-3" />
                            {task.comments.length}
                          </span>
                        )}
                        {checklist.length === 0 && task.comments.length === 0 && (
                          <span className="text-slate-300 dark:text-slate-700">—</span>
                        )}
                      </div>
                    </td>

                    <td className="px-3.5 py-2 text-right font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {formatDateTime(task.updatedAt)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
