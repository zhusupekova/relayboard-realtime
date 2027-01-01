import {
  BarChart3,
  Check,
  Download,
  Kanban,
  Link2,
  Menu,
  MessageSquare,
  Moon,
  MousePointer2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sun,
  Table2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityPanel } from './components/ActivityPanel.tsx';
import { BoardSidebar } from './components/BoardSidebar.tsx';
import { KanbanBoard } from './components/KanbanBoard.tsx';
import { RoomAnalyticsView } from './components/RoomAnalyticsView.tsx';
import { TaskModal } from './components/TaskModal.tsx';
import { TaskTableView } from './components/TaskTableView.tsx';
import { useRealtimeBoard } from './hooks/useRealtimeBoard.ts';
import type { ColumnId, Priority } from './shared/types.ts';

type PriorityFilter = 'all' | Priority;
type WorkspaceView = 'board' | 'table' | 'analytics';

export default function App() {
  const {
    clientId,
    userName,
    userColor,
    userColors,
    roomId,
    room,
    rooms,
    users,
    cursors,
    focusMap,
    typingUsers,
    status,
    latencyMs,
    pendingCount,
    remoteNotice,
    dismissRemoteNotice,
    undoAction,
    dismissUndo,
    updateProfile,
    switchRoom,
    createRoom,
    renameRoom,
    emitCursorMove,
    createTask,
    updateTask,
    moveTask,
    deleteTask,
    setFocusedTask,
    addComment,
    sendChatMessage,
    sendTyping,
  } = useRealtimeBoard();

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(true);
  const [showCursors, setShowCursors] = useState(true);
  const [view, setView] = useState<WorkspaceView>('board');
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('all');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [copiedLink, setCopiedLink] = useState(false);

  const [renamingRoom, setRenamingRoom] = useState(false);
  const [draftRoomName, setDraftRoomName] = useState('');

  const [isDark, setIsDark] = useState(() =>
    typeof document !== 'undefined'
      ? document.documentElement.classList.contains('dark')
      : false
  );

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [modalState, setModalState] = useState<
    | { mode: 'closed' }
    | { mode: 'create'; columnId: ColumnId }
    | { mode: 'edit'; taskId: string }
  >({ mode: 'closed' });

  const toggleTheme = () => {
    setIsDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      try {
        localStorage.setItem('rb_theme', next ? 'dark' : 'light');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  // Reset assignee filter when switching rooms if assignee no longer exists
  useEffect(() => {
    setAssigneeFilter('all');
    setRenamingRoom(false);
  }, [roomId]);

  // Global keyboard shortcuts: `/` search, `N` new task, `1`/`2`/`3` view switch
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const isEditable =
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target?.isContentEditable;

      if (isEditable || modalState.mode !== 'closed' || renamingRoom) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'n' || e.key === 'N' || e.key === 'т' || e.key === 'Т') {
        e.preventDefault();
        setModalState({ mode: 'create', columnId: 'backlog' });
      } else if (e.key === '1') {
        setView('board');
      } else if (e.key === '2') {
        setView('table');
      } else if (e.key === '3') {
        setView('analytics');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalState.mode, renamingRoom]);

  const availableAssignees = useMemo(() => {
    if (!room) return [];
    const set = new Set<string>();
    for (const t of room.tasks) {
      if (t.assignee) set.add(t.assignee);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ru'));
  }, [room]);

  const filteredTasks = useMemo(() => {
    if (!room) return [];
    const q = searchQuery.trim().toLowerCase();
    return room.tasks.filter((task) => {
      if (priorityFilter !== 'all' && task.priority !== priorityFilter) {
        return false;
      }
      if (assigneeFilter !== 'all' && task.assignee !== assigneeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        task.title.toLowerCase().includes(q) ||
        task.code.toLowerCase().includes(q) ||
        task.assignee.toLowerCase().includes(q) ||
        task.tag.toLowerCase().includes(q)
      );
    });
  }, [room, searchQuery, priorityFilter, assigneeFilter]);

  const sprintStats = useMemo(() => {
    const total = room?.tasks.length ?? 0;
    const done = room?.tasks.filter((t) => t.columnId === 'done').length ?? 0;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, done, pct };
  }, [room]);

  const activeEditTask = useMemo(() => {
    if (modalState.mode !== 'edit' || !room) return null;
    return room.tasks.find((t) => t.id === modalState.taskId) ?? null;
  }, [modalState, room]);

  const handleCopyShareLink = async () => {
    const url = new URL(window.location.href);
    url.searchParams.set('room', roomId);
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      window.history.replaceState({}, '', url.toString());
    }
  };

  const handleExportRoom = () => {
    if (!room) return;
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        room,
      },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${room.id}-snapshot.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftRoomName.trim()) {
      setRenamingRoom(false);
      return;
    }
    await renameRoom(roomId, draftRoomName);
    setRenamingRoom(false);
  };

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <BoardSidebar
        rooms={rooms}
        currentRoomId={roomId}
        users={users}
        clientId={clientId}
        userName={userName}
        userColor={userColor}
        userColors={userColors}
        onUpdateProfile={updateProfile}
        onSwitchRoom={switchRoom}
        onCreateRoom={createRoom}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0 h-full">
        {/* Top Header */}
        <header className="h-14 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 sm:px-5 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Открыть меню комнат"
              className="lg:hidden p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Breadcrumbs + Inline Room Rename */}
            <nav
              aria-label="Навигация"
              className="flex items-center gap-2 text-sm min-w-0"
            >
              <span className="hidden sm:inline text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                Комнаты
              </span>
              <span
                aria-hidden="true"
                className="hidden sm:inline text-slate-300 dark:text-slate-700 shrink-0"
              >
                /
              </span>

              {!renamingRoom ? (
                <div className="flex items-center gap-1.5 min-w-0 group">
                  <h1 className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {room?.name ?? 'Подключение...'}
                  </h1>
                  {room && (
                    <button
                      type="button"
                      onClick={() => {
                        setDraftRoomName(room.name);
                        setRenamingRoom(true);
                      }}
                      aria-label="Переименовать комнату"
                      className="p-1 rounded text-slate-400 opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-slate-700 dark:hover:text-slate-200 transition-opacity shrink-0"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ) : (
                <form onSubmit={handleRenameSubmit} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={draftRoomName}
                    onChange={(e) => setDraftRoomName(e.target.value)}
                    onBlur={handleRenameSubmit}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setRenamingRoom(false);
                    }}
                    maxLength={60}
                    autoFocus
                    className="rounded-md border border-blue-500 bg-white dark:bg-slate-950 px-2 py-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100 focus:outline-none w-48"
                  />
                </form>
              )}
            </nav>

            {/* Real WebSocket Connection Status + Measured RTT */}
            <div className="hidden md:flex items-center gap-1.5 pl-2.5 border-l border-slate-200 dark:border-slate-800 text-xs whitespace-nowrap shrink-0">
              <span
                className={`w-2 h-2 rounded-full ${
                  status === 'connected'
                    ? 'bg-emerald-600 dark:bg-emerald-500'
                    : 'bg-amber-500 animate-pulse'
                }`}
                aria-hidden="true"
              />
              <span
                className={
                  status === 'connected'
                    ? 'text-slate-600 dark:text-slate-300'
                    : 'text-amber-700 dark:text-amber-400 font-medium'
                }
              >
                {status === 'connected'
                  ? (import.meta.env.MODE === 'pages' ? 'Локально' : 'Подключено')
                  : status === 'connecting'
                    ? 'Подключение...'
                    : 'Переподключение...'}
              </span>
              {status === 'connected' && latencyMs !== null && (
                <span className="font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                  · {latencyMs} мс
                </span>
              )}
              {pendingCount > 0 && (
                <span className="font-mono text-amber-700 dark:text-amber-400 tabular-nums">
                  ({pendingCount} в очереди)
                </span>
              )}
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Ссылка скопирована</span>
                </>
              ) : (
                <>
                  <Link2 className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  <span className="hidden sm:inline">Пригласить по ссылке</span>
                  <span className="sm:hidden">Ссылка</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setModalState({ mode: 'create', columnId: 'backlog' })}
              title="Создать задачу (клавиша N)"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Новая задача</span>
            </button>
          </div>
        </header>

        {/* Workspace Toolbar */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            {/* Workspace View Switcher */}
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg shrink-0">
              <button
                type="button"
                onClick={() => setView('board')}
                title="Доска (клавиша 1)"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  view === 'board'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Kanban className="w-3.5 h-3.5" />
                <span>Доска</span>
              </button>
              <button
                type="button"
                onClick={() => setView('table')}
                title="Таблица (клавиша 2)"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  view === 'table'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>Таблица</span>
              </button>
              <button
                type="button"
                onClick={() => setView('analytics')}
                title="Аналитика (клавиша 3)"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  view === 'analytics'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Аналитика</span>
              </button>
            </div>

            {view !== 'analytics' && (
              <>
                <div className="relative w-44 sm:w-52">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Поиск (/)..."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                {/* Priority Segmented Filter */}
                <div className="hidden sm:flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  {(
                    [
                      { id: 'all', label: 'Все' },
                      { id: 'high', label: 'Высокий' },
                      { id: 'medium', label: 'Средний' },
                      { id: 'low', label: 'Низкий' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setPriorityFilter(item.id)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        priorityFilter === item.id
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                {/* Assignee Filter */}
                {availableAssignees.length > 0 && (
                  <select
                    aria-label="Фильтр по исполнителю"
                    value={assigneeFilter}
                    onChange={(e) => setAssigneeFilter(e.target.value)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:border-blue-600 focus:outline-none max-w-[160px]"
                  >
                    <option value="all">Все исполнители</option>
                    {availableAssignees.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                )}
              </>
            )}

            {/* Live Sprint Progress */}
            {room && (
              <div className="hidden 2xl:flex items-center gap-2.5 pl-2.5 border-l border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap shrink-0">
                <span className="tabular-nums">
                  Готово: {sprintStats.done} / {sprintStats.total} ({sprintStats.pct}%)
                </span>
                <div className="w-16 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-200"
                    style={{ width: `${sprintStats.pct}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportRoom}
              disabled={!room}
              title="Скачать снимок комнаты в JSON"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">JSON</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Включить светлую тему' : 'Включить тёмную тему'}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors shrink-0"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {view === 'board' && (
              <button
                type="button"
                onClick={() => setShowCursors((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  showCursors
                    ? 'border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <MousePointer2 className="w-3.5 h-3.5" />
                <span>Курсоры: {showCursors ? 'Вкл' : 'Выкл'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setActivityOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                activityOpen
                  ? 'border-slate-900 dark:border-slate-100 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Чат и события</span>
            </button>
          </div>
        </div>

        {/* Main Workspace Viewport */}
        <main className="flex-1 flex min-h-0 overflow-hidden relative">
          {view === 'board' && (
            <KanbanBoard
              tasks={filteredTasks}
              cursors={cursors}
              showCursors={showCursors}
              focusMap={focusMap}
              clientId={clientId}
              isLoading={!room}
              onCursorMove={emitCursorMove}
              onSelectTask={(task) =>
                setModalState({ mode: 'edit', taskId: task.id })
              }
              onQuickCreate={(columnId) =>
                setModalState({ mode: 'create', columnId })
              }
              onMoveTask={moveTask}
            />
          )}

          {view === 'table' && (
            <TaskTableView
              tasks={filteredTasks}
              focusMap={focusMap}
              clientId={clientId}
              onSelectTask={(task) =>
                setModalState({ mode: 'edit', taskId: task.id })
              }
              onMoveTask={moveTask}
              onUpdateTask={updateTask}
              onQuickCreate={() =>
                setModalState({ mode: 'create', columnId: 'backlog' })
              }
            />
          )}

          {view === 'analytics' && (
            <RoomAnalyticsView
              tasks={room?.tasks ?? []}
              feed={room?.feed ?? []}
              activeUsersCount={users.length}
            />
          )}

          {activityOpen && (
            <ActivityPanel
              feed={room?.feed ?? []}
              typingUsers={typingUsers}
              clientId={clientId}
              onSendMessage={sendChatMessage}
              onTyping={sendTyping}
              onClose={() => setActivityOpen(false)}
            />
          )}

          {/* Bottom-left Toasts (Undo + Remote Activity Notice) */}
          <div className="absolute bottom-4 left-4 z-40 flex flex-col gap-2 max-w-sm">
            {undoAction && (
              <div className="flex items-center gap-3 rounded-lg border border-slate-800 dark:border-slate-700 bg-slate-900 dark:bg-slate-800 text-white px-3.5 py-2 shadow-lg text-xs">
                <span className="truncate">{undoAction.label}</span>
                <button
                  type="button"
                  onClick={() => {
                    undoAction.run();
                    dismissUndo();
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-blue-400 hover:text-blue-300 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  Отменить
                </button>
                <button
                  type="button"
                  onClick={dismissUndo}
                  aria-label="Закрыть"
                  className="text-slate-400 hover:text-white shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {remoteNotice && (
              <div className="flex items-center gap-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 shadow-lg text-xs text-slate-700 dark:text-slate-200">
                <span className="truncate">{remoteNotice.text}</span>
                <button
                  type="button"
                  onClick={dismissRemoteNotice}
                  aria-label="Скрыть уведомление"
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-100 shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </main>
      </div>

      {modalState.mode !== 'closed' && (
        <TaskModal
          mode={modalState.mode}
          task={activeEditTask}
          initialColumnId={
            modalState.mode === 'create' ? modalState.columnId : 'backlog'
          }
          defaultAssignee={userName}
          focusInfo={
            activeEditTask ? focusMap[activeEditTask.id] : undefined
          }
          clientId={clientId}
          onClose={() => setModalState({ mode: 'closed' })}
          onCreate={createTask}
          onUpdate={updateTask}
          onMove={moveTask}
          onDelete={deleteTask}
          onAddComment={addComment}
          onFocusTask={setFocusedTask}
        />
      )}
    </div>
  );
}
