import { ArrowLeft, ArrowRight, CheckSquare, MessageSquare, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type {
  ColumnId,
  CursorPosition,
  Priority,
  TaskFocusInfo,
  TaskItem,
} from '../shared/types.ts';

export const COLUMNS: Array<{ id: ColumnId; title: string }> = [
  { id: 'backlog', title: 'Бэклог' },
  { id: 'in_progress', title: 'В работе' },
  { id: 'review', title: 'На проверке' },
  { id: 'done', title: 'Готово' },
];

const PRIORITY_META: Record<Priority, { label: string; className: string }> = {
  high: { label: 'Высокий', className: 'text-red-600 dark:text-red-400 font-medium' },
  medium: {
    label: 'Средний',
    className: 'text-amber-600 dark:text-amber-400 font-medium',
  },
  low: { label: 'Низкий', className: 'text-slate-500 dark:text-slate-400' },
};

interface KanbanBoardProps {
  tasks: TaskItem[];
  cursors: Record<string, CursorPosition>;
  showCursors: boolean;
  focusMap: Record<string, TaskFocusInfo>;
  clientId: string;
  isLoading: boolean;
  onCursorMove: (x: number, y: number) => void;
  onSelectTask: (task: TaskItem) => void;
  onQuickCreate: (columnId: ColumnId) => void;
  onMoveTask: (taskId: string, columnId: ColumnId, targetIndex: number) => void;
}

export function KanbanBoard({
  tasks,
  cursors,
  showCursors,
  focusMap,
  clientId,
  isLoading,
  onCursorMove,
  onSelectTask,
  onQuickCreate,
  onMoveTask,
}: KanbanBoardProps) {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const [boardSize, setBoardSize] = useState({ width: 0, height: 0 });
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    columnId: ColumnId;
    index: number;
  } | null>(null);

  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;

    const update = () => {
      setBoardSize({ width: el.clientWidth, height: el.clientHeight });
    };
    update();

    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = boardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    onCursorMove(x, y);
  };

  const handleColumnDrop = (e: React.DragEvent, columnId: ColumnId, targetIndex: number) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('text/plain') || draggedTaskId;
    setDraggedTaskId(null);
    setDropTarget(null);
    if (!taskId) return;
    onMoveTask(taskId, columnId, targetIndex);
  };

  const remoteCursors = Object.values(cursors);

  return (
    <div
      ref={boardRef}
      onMouseMove={handleMouseMove}
      className="relative flex-1 overflow-x-auto overflow-y-hidden custom-scroll bg-slate-50 dark:bg-slate-950 p-5"
    >
      {/* Live Remote Cursors Overlay */}
      {showCursors && boardSize.width > 0 && (
        <div
          className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
          aria-hidden="true"
        >
          {remoteCursors.map((cursor) => {
            const px = (cursor.x / 100) * boardSize.width;
            const py = (cursor.y / 100) * boardSize.height;
            return (
              <div
                key={cursor.clientId}
                className="absolute top-0 left-0 will-change-transform"
                style={{
                  transform: `translate3d(${px}px, ${py}px, 0)`,
                  transition: 'transform 85ms linear',
                }}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 18 18"
                  fill="none"
                  className="-translate-x-0.5 -translate-y-0.5 drop-shadow-sm"
                >
                  <path
                    d="M2.5 2L15 7.5L9.2 9.6L7 15.5L2.5 2Z"
                    fill={cursor.color}
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  />
                </svg>
                <span
                  className="ml-3 -mt-1 inline-block rounded px-1.5 py-0.5 text-[11px] font-medium text-white shadow-sm whitespace-nowrap"
                  style={{ backgroundColor: cursor.color }}
                >
                  {cursor.name}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* 4-Column Kanban Grid */}
      <div className="grid h-full min-w-[980px] grid-cols-4 gap-4">
        {COLUMNS.map((col, colIndex) => {
          const colTasks = tasks
            .filter((t) => t.columnId === col.id)
            .sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);

          const isDropColumn = dropTarget?.columnId === col.id;

          return (
            <section
              key={col.id}
              onDragOver={(e) => {
                e.preventDefault();
                if (!dropTarget || dropTarget.columnId !== col.id) {
                  setDropTarget({ columnId: col.id, index: colTasks.length });
                }
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setDropTarget((prev) => (prev?.columnId === col.id ? null : prev));
                }
              }}
              onDrop={(e) =>
                handleColumnDrop(
                  e,
                  col.id,
                  dropTarget?.columnId === col.id ? dropTarget.index : colTasks.length
                )
              }
              className={`flex h-full flex-col rounded-xl border transition-colors ${
                isDropColumn
                  ? 'border-blue-400 dark:border-blue-500 bg-blue-50/40 dark:bg-blue-950/25'
                  : 'border-slate-200/80 dark:border-slate-800 bg-slate-100/75 dark:bg-slate-900/60'
              }`}
            >
              {/* Column Header */}
              <div className="flex items-center justify-between px-3.5 py-3 border-b border-slate-200/70 dark:border-slate-800 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {col.title}
                  </h3>
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    {colTasks.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onQuickCreate(col.id)}
                  aria-label={`Добавить задачу в ${col.title}`}
                  className="p-1 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors shrink-0"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {/* Column Cards */}
              <div className="flex-1 overflow-y-auto custom-scroll p-3 space-y-2.5">
                {isLoading ? (
                  <div className="space-y-2.5">
                    <div className="h-24 rounded-lg border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900 animate-pulse" />
                    <div className="h-20 rounded-lg border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900 animate-pulse" />
                  </div>
                ) : colTasks.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-300/90 dark:border-slate-700 px-3 py-6 text-center">
                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
                      В этой колонке пока нет задач
                    </p>
                    <button
                      type="button"
                      onClick={() => onQuickCreate(col.id)}
                      className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 whitespace-nowrap"
                    >
                      + Добавить задачу
                    </button>
                  </div>
                ) : (
                  colTasks.map((task, idx) => {
                    const priority = PRIORITY_META[task.priority];
                    const activeViewer = focusMap[task.id];
                    const isViewedByOther =
                      activeViewer && activeViewer.clientId !== clientId;
                    const isDragging = draggedTaskId === task.id;
                    const showInsertBefore =
                      isDropColumn && dropTarget.index === idx && draggedTaskId !== task.id;

                    const checklist = task.checklist ?? [];
                    const doneCount = checklist.filter((i) => i.done).length;

                    return (
                      <div key={task.id}>
                        {showInsertBefore && (
                          <div className="h-0.5 mb-2 rounded-full bg-blue-600 dark:bg-blue-400" />
                        )}
                        <article
                          draggable
                          onDragStart={(e) => {
                            setDraggedTaskId(task.id);
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('text/plain', task.id);
                          }}
                          onDragEnd={() => {
                            setDraggedTaskId(null);
                            setDropTarget(null);
                          }}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            const rect = e.currentTarget.getBoundingClientRect();
                            const afterMiddle = e.clientY > rect.top + rect.height / 2;
                            const targetIdx = afterMiddle ? idx + 1 : idx;
                            if (
                              !dropTarget ||
                              dropTarget.columnId !== col.id ||
                              dropTarget.index !== targetIdx
                            ) {
                              setDropTarget({ columnId: col.id, index: targetIdx });
                            }
                          }}
                          onDrop={(e) => {
                            e.stopPropagation();
                            const targetIdx =
                              dropTarget?.columnId === col.id ? dropTarget.index : idx;
                            handleColumnDrop(e, col.id, targetIdx);
                          }}
                          onClick={() => onSelectTask(task)}
                          className={`group rounded-lg border bg-white dark:bg-slate-900 p-3.5 cursor-pointer transition-colors ${
                            isDragging
                              ? 'opacity-50 border-blue-400 dark:border-blue-500'
                              : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                          }`}
                        >
                          {/* Top Metadata Line (Zero-Pill) */}
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                                {task.code}
                              </span>
                              <span
                                aria-hidden="true"
                                className="text-slate-300 dark:text-slate-700"
                              >
                                ·
                              </span>
                              <span className={`${priority.className} shrink-0`}>
                                {priority.label}
                              </span>
                            </div>

                            {/* Quick column arrows */}
                            <div
                              className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {colIndex > 0 && (
                                <button
                                  type="button"
                                  aria-label="Переместить левее"
                                  onClick={() =>
                                    onMoveTask(task.id, COLUMNS[colIndex - 1].id, 0)
                                  }
                                  className="p-1 rounded text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                                >
                                  <ArrowLeft className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {colIndex < COLUMNS.length - 1 && (
                                <button
                                  type="button"
                                  aria-label="Переместить правее"
                                  onClick={() =>
                                    onMoveTask(task.id, COLUMNS[colIndex + 1].id, 0)
                                  }
                                  className="p-1 rounded text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                                >
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Title */}
                          <h4 className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                            {task.title}
                          </h4>

                          {/* Subtle Checklist Progress Bar */}
                          {checklist.length > 0 && (
                            <div className="mt-2.5 h-1 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-blue-600 dark:bg-blue-500 transition-all duration-200"
                                style={{
                                  width: `${Math.round((doneCount / checklist.length) * 100)}%`,
                                }}
                              />
                            </div>
                          )}

                          {/* Live Focus Indicator */}
                          {isViewedByOther && (
                            <div
                              className="mt-2 text-xs font-medium truncate"
                              style={{ color: activeViewer.color }}
                            >
                              Открыл(а): {activeViewer.name}
                            </div>
                          )}

                          {/* Bottom Metadata Line (Zero-Pill) */}
                          <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <div className="flex items-center gap-1.5 min-w-0 truncate">
                              <span className="truncate">{task.tag}</span>
                              <span
                                aria-hidden="true"
                                className="text-slate-300 dark:text-slate-700"
                              >
                                ·
                              </span>
                              <span className="truncate">{task.assignee}</span>
                            </div>
                            <div className="flex items-center gap-2.5 shrink-0 font-mono tabular-nums text-slate-500 dark:text-slate-400">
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
                            </div>
                          </div>
                        </article>
                      </div>
                    );
                  })
                )}

                {isDropColumn &&
                  colTasks.length > 0 &&
                  dropTarget.index >= colTasks.length && (
                    <div className="h-0.5 mt-2 rounded-full bg-blue-600 dark:bg-blue-400" />
                  )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
