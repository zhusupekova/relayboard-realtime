import { Check, Hash, Plus, X } from 'lucide-react';
import { useState } from 'react';
import type { PresenceUser, RoomSummary } from '../shared/types.ts';

interface BoardSidebarProps {
  rooms: RoomSummary[];
  currentRoomId: string;
  users: PresenceUser[];
  clientId: string;
  userName: string;
  userColor: string;
  userColors: string[];
  onUpdateProfile: (name: string, color: string) => void;
  onSwitchRoom: (roomId: string) => void;
  onCreateRoom: (name: string) => Promise<string | null>;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function BoardSidebar({
  rooms,
  currentRoomId,
  users,
  clientId,
  userName,
  userColor,
  userColors,
  onUpdateProfile,
  onSwitchRoom,
  onCreateRoom,
  mobileOpen,
  onCloseMobile,
}: BoardSidebarProps) {
  const [editingProfile, setEditingProfile] = useState(false);
  const [draftName, setDraftName] = useState(userName);
  const [draftColor, setDraftColor] = useState(userColor);

  const [creatingRoom, setCreatingRoom] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [isSubmittingRoom, setIsSubmittingRoom] = useState(false);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile(draftName, draftColor);
    setEditingProfile(false);
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomName.trim() || isSubmittingRoom) return;
    setIsSubmittingRoom(true);
    await onCreateRoom(newRoomName);
    setNewRoomName('');
    setCreatingRoom(false);
    setIsSubmittingRoom(false);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      {/* Brand Zone */}
      <div className="flex h-14 items-center justify-between px-5 border-b border-slate-200 dark:border-slate-800 shrink-0">
        <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
          RelayBoard
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Закрыть меню"
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto custom-scroll px-4 py-5 space-y-6">
        {/* Rooms Section */}
        <section>
          <div className="flex items-center justify-between px-1 mb-2.5">
            <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400 tracking-tight">
              Комнаты
            </h2>
            <button
              type="button"
              onClick={() => setCreatingRoom((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Новая
            </button>
          </div>

          {creatingRoom && (
            <form onSubmit={handleCreateRoom} className="mb-3 space-y-2">
              <input
                type="text"
                value={newRoomName}
                onChange={(e) => setNewRoomName(e.target.value)}
                placeholder="Название комнаты..."
                maxLength={60}
                autoFocus
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={isSubmittingRoom || !newRoomName.trim()}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  Создать
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCreatingRoom(false);
                    setNewRoomName('');
                  }}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 whitespace-nowrap shrink-0"
                >
                  Отмена
                </button>
              </div>
            </form>
          )}

          <ul className="space-y-1">
            {rooms.map((r) => {
              const isActive = r.id === currentRoomId;
              return (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSwitchRoom(r.id);
                      onCloseMobile();
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors flex items-start justify-between gap-2 ${
                      isActive
                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <Hash
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isActive
                            ? 'text-blue-600 dark:text-blue-400'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{r.name}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                          {r.taskCount} задач · {r.activeUsers} онлайн
                        </div>
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <hr className="border-slate-200 dark:border-slate-800" />

        {/* Online Participants */}
        <section>
          <div className="flex items-center justify-between px-1 mb-2.5">
            <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400 tracking-tight">
              Участники онлайн
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {users.length}
            </span>
          </div>

          <ul className="space-y-1.5">
            {users.map((u) => {
              const isMe = u.clientId === clientId;
              const initial = u.name.trim().charAt(0).toUpperCase() || 'У';
              return (
                <li
                  key={u.clientId}
                  className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold text-white shrink-0"
                      style={{ backgroundColor: u.color }}
                    >
                      {initial}
                    </span>
                    <span className="text-sm text-slate-800 dark:text-slate-200 font-medium truncate">
                      {u.name}
                    </span>
                  </div>
                  {isMe && (
                    <span className="text-xs text-slate-400 dark:text-slate-500 shrink-0">
                      Вы
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      {/* Current User Profile Footer */}
      <div className="border-t border-slate-200 dark:border-slate-800 p-4 bg-slate-50/70 dark:bg-slate-900/90 shrink-0">
        {!editingProfile ? (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold text-white shrink-0"
                style={{ backgroundColor: userColor }}
              >
                {userName.trim().charAt(0).toUpperCase() || 'У'}
              </span>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {userName}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Ваш профиль
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setDraftName(userName);
                setDraftColor(userColor);
                setEditingProfile(true);
              }}
              className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              Изменить
            </button>
          </div>
        ) : (
          <form onSubmit={handleSaveProfile} className="space-y-2.5">
            <input
              type="text"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder="Ваше имя"
              maxLength={32}
              autoFocus
              className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
            />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                {userColors.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setDraftColor(c)}
                    aria-label={`Выбрать цвет ${c}`}
                    className="w-5 h-5 rounded-full flex items-center justify-center transition-transform hover:scale-110"
                    style={{ backgroundColor: c }}
                  >
                    {draftColor === c && <Check className="w-3 h-3 text-white" />}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="submit"
                  className="px-2.5 py-1 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 whitespace-nowrap shrink-0"
                >
                  Сохранить
                </button>
                <button
                  type="button"
                  onClick={() => setEditingProfile(false)}
                  className="px-2 py-1 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 whitespace-nowrap shrink-0"
                >
                  Отмена
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-64 shrink-0 h-full">{sidebarContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
