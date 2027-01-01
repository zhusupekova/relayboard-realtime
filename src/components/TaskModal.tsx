import { Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  ChecklistItem,
  ColumnId,
  Priority,
  TaskFocusInfo,
  TaskItem,
} from '../shared/types.ts';
import { COLUMNS } from './KanbanBoard.tsx';

interface TaskModalProps {
  mode: 'create' | 'edit';
  task: TaskItem | null;
  initialColumnId: ColumnId;
  defaultAssignee: string;
  focusInfo?: TaskFocusInfo;
  clientId: string;
  onClose: () => void;
  onCreate: (input: {
    title: string;
    description: string;
    columnId: ColumnId;
    priority: Priority;
    assignee: string;
    tag: string;
    checklist?: ChecklistItem[];
  }) => void;
  onUpdate: (
    id: string,
    updates: {
      title?: string;
      description?: string;
      priority?: Priority;
      assignee?: string;
      tag?: string;
      checklist?: ChecklistItem[];
    }
  ) => void;
  onMove: (id: string, columnId: ColumnId, targetIndex: number) => void;
  onDelete: (id: string) => void;
  onAddComment: (taskId: string, text: string) => void;
  onFocusTask: (taskId: string | null) => void;
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function TaskModal({
  mode,
  task,
  initialColumnId,
  defaultAssignee,
  focusInfo,
  clientId,
  onClose,
  onCreate,
  onUpdate,
  onMove,
  onDelete,
  onAddComment,
  onFocusTask,
}: TaskModalProps) {
  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [columnId, setColumnId] = useState<ColumnId>(task?.columnId ?? initialColumnId);
  const [priority, setPriority] = useState<Priority>(task?.priority ?? 'medium');
  const [assignee, setAssignee] = useState(task?.assignee ?? defaultAssignee);
  const [tag, setTag] = useState(task?.tag ?? 'Задача');
  const [checklist, setChecklist] = useState<ChecklistItem[]>(task?.checklist ?? []);
  const [newCheckItem, setNewCheckItem] = useState('');
  const [commentText, setCommentText] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Notify room when viewing/editing an existing task
  useEffect(() => {
    if (mode === 'edit' && task?.id) {
      onFocusTask(task.id);
      return () => {
        onFocusTask(null);
      };
    }
    return undefined;
  }, [mode, task?.id, onFocusTask]);

  // Keep form synced when remote updates arrive for this task
  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setDescription(task.description);
      setColumnId(task.columnId);
      setPriority(task.priority);
      setAssignee(task.assignee);
      setTag(task.tag);
      setChecklist(task.checklist ?? []);
    }
  }, [
    task?.id,
    task?.title,
    task?.description,
    task?.columnId,
    task?.priority,
    task?.assignee,
    task?.tag,
    task?.checklist,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleAddChecklistItem = () => {
    const text = newCheckItem.trim();
    if (!text) return;
    const item: ChecklistItem = {
      id: `cl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      text: text.slice(0, 140),
      done: false,
    };
    const next = [...checklist, item];
    setChecklist(next);
    setNewCheckItem('');
    if (mode === 'edit' && task) {
      onUpdate(task.id, { checklist: next });
    }
  };

  const handleToggleChecklistItem = (itemId: string) => {
    const next = checklist.map((i) =>
      i.id === itemId ? { ...i, done: !i.done } : i
    );
    setChecklist(next);
    if (mode === 'edit' && task) {
      onUpdate(task.id, { checklist: next });
    }
  };

  const handleRemoveChecklistItem = (itemId: string) => {
    const next = checklist.filter((i) => i.id !== itemId);
    setChecklist(next);
    if (mode === 'edit' && task) {
      onUpdate(task.id, { checklist: next });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    if (mode === 'create') {
      onCreate({
        title: title.trim(),
        description: description.trim(),
        columnId,
        priority,
        assignee: assignee.trim() || defaultAssignee,
        tag: tag.trim() || 'Задача',
        checklist,
      });
      onClose();
      return;
    }

    if (task) {
      onUpdate(task.id, {
        title: title.trim(),
        description: description.trim(),
        priority,
        assignee: assignee.trim() || task.assignee,
        tag: tag.trim() || task.tag,
        checklist,
      });
      if (columnId !== task.columnId) {
        onMove(task.id, columnId, 0);
      }
      onClose();
    }
  };

  const handleCommentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!task || !commentText.trim()) return;
    onAddComment(task.id, commentText);
    setCommentText('');
  };

  const isOtherViewing = focusInfo && focusInfo.clientId !== clientId;
  const doneCount = checklist.filter((i) => i.done).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-slate-900/45 dark:bg-black/65"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        className="relative z-10 w-full max-w-2xl max-h-[90vh] flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
              {mode === 'create' ? 'Новая задача' : `${task?.code ?? 'Задача'}`}
            </h2>
            {isOtherViewing && (
              <span
                className="text-xs font-medium truncate"
                style={{ color: focusInfo.color }}
              >
                · Сейчас открыл(а): {focusInfo.name}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно"
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scroll p-6 space-y-6">
          <form id="task-modal-form" onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Название задачи
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Например: Добавить переподключение WebSocket"
                required
                maxLength={120}
                autoFocus
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Описание
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Детали реализации, критерии приёмки..."
                rows={3}
                maxLength={1000}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none resize-y"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Колонка
                </label>
                <select
                  value={columnId}
                  onChange={(e) => setColumnId(e.target.value as ColumnId)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                >
                  {COLUMNS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Приоритет
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as Priority)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                >
                  <option value="high">Высокий</option>
                  <option value="medium">Средний</option>
                  <option value="low">Низкий</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Исполнитель
                </label>
                <input
                  type="text"
                  value={assignee}
                  onChange={(e) => setAssignee(e.target.value)}
                  maxLength={40}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Категория
                </label>
                <input
                  type="text"
                  value={tag}
                  onChange={(e) => setTag(e.target.value)}
                  maxLength={24}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
          </form>

          {/* Real-time Subtasks Checklist */}
          <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                Чеклист
              </h3>
              {checklist.length > 0 && (
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {doneCount}/{checklist.length}
                </span>
              )}
            </div>

            {checklist.length > 0 && (
              <ul className="space-y-1.5">
                {checklist.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-3 py-2"
                  >
                    <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={item.done}
                        onChange={() => handleToggleChecklistItem(item.id)}
                        className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-600 shrink-0"
                      />
                      <span
                        className={`text-sm truncate ${
                          item.done
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {item.text}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => handleRemoveChecklistItem(item.id)}
                      aria-label="Удалить пункт чеклиста"
                      className="p-1 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex gap-2">
              <input
                type="text"
                value={newCheckItem}
                onChange={(e) => setNewCheckItem(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddChecklistItem();
                  }
                }}
                placeholder="Добавить подзадачу..."
                maxLength={140}
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddChecklistItem}
                disabled={!newCheckItem.trim()}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Добавить
              </button>
            </div>
          </div>

          {/* Real-time Comments Section (Edit Mode) */}
          {mode === 'edit' && task && (
            <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Комментарии
                </h3>
                <span className="text-xs font-mono text-slate-400 tabular-nums">
                  {task.comments.length}
                </span>
              </div>

              {task.comments.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Комментариев пока нет. Новые сообщения появятся у всех участников мгновенно.
                </p>
              ) : (
                <ul className="space-y-3">
                  {task.comments.map((c) => (
                    <li
                      key={c.id}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-3.5 py-2.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span
                          className="font-semibold"
                          style={{ color: c.authorColor }}
                        >
                          {c.authorName}
                        </span>
                        <span className="font-mono text-slate-400 tabular-nums">
                          {formatTime(c.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                        {c.text}
                      </p>
                    </li>
                  ))}
                </ul>
              )}

              <form onSubmit={handleCommentSubmit} className="flex gap-2">
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Написать комментарий..."
                  maxLength={600}
                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!commentText.trim()}
                  className="px-4 py-2 text-sm font-medium text-white bg-slate-900 dark:bg-slate-700 rounded-lg hover:bg-slate-800 dark:hover:bg-slate-600 disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  Отправить
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 shrink-0">
          {mode === 'edit' && task ? (
            !confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Удалить
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onDelete(task.id);
                    onClose();
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 whitespace-nowrap shrink-0"
                >
                  Подтвердить удаление
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap shrink-0"
                >
                  Отмена
                </button>
              </div>
            )
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              Отмена
            </button>
            <button
              type="submit"
              form="task-modal-form"
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 whitespace-nowrap shrink-0"
            >
              {mode === 'create' ? 'Создать задачу' : 'Сохранить'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
