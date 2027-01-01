import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ChecklistItem,
  ClientEvent,
  ColumnId,
  CursorPosition,
  FeedMessage,
  PresenceUser,
  Priority,
  RoomState,
  RoomSummary,
  ServerEvent,
  TaskFocusInfo,
  TaskItem,
} from '../shared/types.ts';

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting';

export interface RemoteNotice {
  id: string;
  text: string;
}

export interface UndoAction {
  id: string;
  label: string;
  run: () => void;
}

const USER_COLORS = [
  '#2563EB', // Cobalt
  '#059669', // Emerald
  '#D97706', // Amber
  '#DC2626', // Crimson
  '#4F46E5', // Indigo
  '#0D9488', // Teal
];

const DEFAULT_NAMES = [
  'Артём',
  'Мария',
  'Игорь',
  'София',
  'Никита',
  'Дарья',
  'Павел',
  'Алина',
];

function getInitialProfile() {
  const savedId = sessionStorage.getItem('rb_client_id');
  const clientId =
    savedId || `u-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  if (!savedId) sessionStorage.setItem('rb_client_id', clientId);

  const savedName = sessionStorage.getItem('rb_user_name');
  const name =
    savedName || DEFAULT_NAMES[Math.floor(Math.random() * DEFAULT_NAMES.length)];
  if (!savedName) sessionStorage.setItem('rb_user_name', name);

  const savedColor = sessionStorage.getItem('rb_user_color');
  const color =
    savedColor || USER_COLORS[Math.floor(Math.random() * USER_COLORS.length)];
  if (!savedColor) sessionStorage.setItem('rb_user_color', color);

  return { clientId, name, color };
}

function getInitialRoomId(): string {
  const params = new URLSearchParams(window.location.search);
  const fromUrl = params.get('room')?.trim();
  return fromUrl || 'sprint-core';
}

export function useRealtimeBoard() {
  const initialProfile = useRef(getInitialProfile());

  const [clientId] = useState(initialProfile.current.clientId);
  const [userName, setUserName] = useState(initialProfile.current.name);
  const [userColor, setUserColor] = useState(initialProfile.current.color);
  const [roomId, setRoomId] = useState<string>(getInitialRoomId);

  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [users, setUsers] = useState<PresenceUser[]>([]);
  const [cursors, setCursors] = useState<Record<string, CursorPosition>>({});
  const [focusMap, setFocusMap] = useState<Record<string, TaskFocusInfo>>({});
  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});
  const [pendingCount, setPendingCount] = useState(0);
  const [remoteNotice, setRemoteNotice] = useState<RemoteNotice | null>(null);
  const [undoAction, setUndoAction] = useState<UndoAction | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const pendingQueueRef = useRef<ClientEvent[]>([]);
  const reconnectAttemptRef = useRef(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastCursorSentRef = useRef(0);
  const roomIdRef = useRef(roomId);
  const profileRef = useRef({ name: userName, color: userColor });

  roomIdRef.current = roomId;
  profileRef.current = { name: userName, color: userColor };

  const pushNoticeIfRemote = useCallback(
    (feedItem?: FeedMessage) => {
      if (!feedItem) return;
      if (feedItem.authorId && feedItem.authorId === clientId) return;
      setRemoteNotice({
        id: feedItem.id,
        text: `${feedItem.authorName} ${feedItem.text}`,
      });
    },
    [clientId]
  );

  const sendRaw = useCallback((event: ClientEvent, queueIfOffline = false) => {
    if (import.meta.env.MODE === 'pages') return;
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(event));
      return true;
    }
    if (queueIfOffline) {
      pendingQueueRef.current.push(event);
      setPendingCount(pendingQueueRef.current.length);
    }
    return false;
  }, []);

  const flushPendingQueue = useCallback(() => {
    if (import.meta.env.MODE === 'pages') return;
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (pendingQueueRef.current.length === 0) return;

    const items = [...pendingQueueRef.current];
    pendingQueueRef.current = [];
    setPendingCount(0);
    for (const evt of items) {
      ws.send(JSON.stringify(evt));
    }
  }, []);

  const handleServerEvent = useCallback(
    (event: ServerEvent) => {
      switch (event.type) {
        case 'pong': {
          if (typeof event.ts === 'number') {
            const rtt = Math.max(1, Math.round(performance.now() - event.ts));
            setLatencyMs(rtt);
          }
          break;
        }

        case 'room:init': {
          setRoom(event.payload.room);
          setUsers(event.payload.users);
          setRooms(event.payload.rooms);
          setFocusMap(event.payload.focusMap);
          setCursors({});
          setTypingUsers({});
          flushPendingQueue();
          break;
        }

        case 'rooms:list': {
          setRooms(event.payload.rooms);
          break;
        }

        case 'room:renamed': {
          const { roomId: renamedId, name } = event.payload;
          setRoom((prev) =>
            prev && prev.id === renamedId ? { ...prev, name } : prev
          );
          break;
        }

        case 'presence:sync': {
          setUsers(event.payload.users);
          break;
        }

        case 'cursor:moved': {
          if (event.payload.clientId === clientId) return;
          setCursors((prev) => ({
            ...prev,
            [event.payload.clientId]: event.payload,
          }));
          break;
        }

        case 'cursor:left': {
          setCursors((prev) => {
            if (!prev[event.payload.clientId]) return prev;
            const next = { ...prev };
            delete next[event.payload.clientId];
            return next;
          });
          break;
        }

        case 'task:created': {
          const { task, feedItem } = event.payload;
          pushNoticeIfRemote(feedItem);
          setRoom((prev) => {
            if (!prev) return prev;
            const existingIdx = prev.tasks.findIndex((t) => t.id === task.id);
            const nextTasks =
              existingIdx >= 0
                ? prev.tasks.map((t, idx) => (idx === existingIdx ? task : t))
                : [...prev.tasks, task];

            const nextFeed =
              feedItem && !prev.feed.some((m) => m.id === feedItem.id)
                ? [...prev.feed, feedItem]
                : prev.feed;

            return {
              ...prev,
              tasks: nextTasks,
              feed: nextFeed,
            };
          });
          break;
        }

        case 'task:updated': {
          const { task, feedItem } = event.payload;
          pushNoticeIfRemote(feedItem);
          setRoom((prev) => {
            if (!prev) return prev;
            const nextTasks = prev.tasks.map((t) => (t.id === task.id ? task : t));
            const nextFeed =
              feedItem && !prev.feed.some((m) => m.id === feedItem.id)
                ? [...prev.feed, feedItem]
                : prev.feed;
            return {
              ...prev,
              tasks: nextTasks,
              feed: nextFeed,
            };
          });
          break;
        }

        case 'task:moved': {
          const { tasks: updates, feedItem } = event.payload;
          pushNoticeIfRemote(feedItem);
          const updateMap = new Map(updates.map((u) => [u.id, u]));
          setRoom((prev) => {
            if (!prev) return prev;
            const nextTasks = prev.tasks.map((t) => {
              const u = updateMap.get(t.id);
              return u ? { ...t, columnId: u.columnId, order: u.order } : t;
            });
            const nextFeed =
              feedItem && !prev.feed.some((m) => m.id === feedItem.id)
                ? [...prev.feed, feedItem]
                : prev.feed;
            return {
              ...prev,
              tasks: nextTasks,
              feed: nextFeed,
            };
          });
          break;
        }

        case 'task:deleted': {
          const { id, feedItem } = event.payload;
          pushNoticeIfRemote(feedItem);
          setRoom((prev) => {
            if (!prev) return prev;
            const nextTasks = prev.tasks.filter((t) => t.id !== id);
            const nextFeed =
              feedItem && !prev.feed.some((m) => m.id === feedItem.id)
                ? [...prev.feed, feedItem]
                : prev.feed;
            return {
              ...prev,
              tasks: nextTasks,
              feed: nextFeed,
            };
          });
          break;
        }

        case 'task:focused': {
          setFocusMap(event.payload.focusMap);
          break;
        }

        case 'comment:added': {
          const { taskId, comment, feedItem } = event.payload;
          pushNoticeIfRemote(feedItem);
          setRoom((prev) => {
            if (!prev) return prev;
            const nextTasks = prev.tasks.map((t) => {
              if (t.id !== taskId) return t;
              if (t.comments.some((c) => c.id === comment.id)) return t;
              return { ...t, comments: [...t.comments, comment] };
            });
            const nextFeed =
              feedItem && !prev.feed.some((m) => m.id === feedItem.id)
                ? [...prev.feed, feedItem]
                : prev.feed;
            return {
              ...prev,
              tasks: nextTasks,
              feed: nextFeed,
            };
          });
          break;
        }

        case 'chat:message': {
          const { message } = event.payload;
          setRoom((prev) => {
            if (!prev) return prev;
            if (prev.feed.some((m) => m.id === message.id)) return prev;
            return {
              ...prev,
              feed: [...prev.feed, message],
            };
          });
          break;
        }

        case 'chat:typing': {
          const { clientId: senderId, name, isTyping } = event.payload;
          if (senderId === clientId) return;
          setTypingUsers((prev) => {
            const next = { ...prev };
            if (isTyping) {
              next[senderId] = name;
            } else {
              delete next[senderId];
            }
            return next;
          });
          break;
        }
      }
    },
    [clientId, flushPendingQueue, pushNoticeIfRemote]
  );

  useEffect(() => {
    if (import.meta.env.MODE === 'pages') {
      const name = 'Демо · запуск сайта';
      const tasks: TaskItem[] = ['Проверить мобильную версию', 'Собрать галерею', 'Согласовать тексты', 'Подготовить прототип'].map((title, i) => ({
        id: String(i + 1), code: 'RB-00' + (i + 1), title, description: '',
        columnId: (['backlog', 'in_progress', 'review', 'done'] as const)[i],
        order: 0, priority: 'medium', assignee: userName, tag: 'Сайт',
        comments: [], checklist: [], createdAt: Date.now(), updatedAt: Date.now(),
      }));
      setRoom({ id: roomId, name, tasks, feed: [], nextTaskNumber: 5 });
      setRooms([{ id: roomId, name, taskCount: tasks.length, activeUsers: 1 }]);
      setStatus('connected');
      return;
    }
    let disposed = false;
    let pingTimer: ReturnType<typeof setInterval> | null = null;

    function connect() {
      if (disposed) return;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) {
          ws.close();
          return;
        }
        reconnectAttemptRef.current = 0;
        setStatus('connected');

        ws.send(
          JSON.stringify({
            type: 'room:join',
            payload: {
              roomId: roomIdRef.current,
              clientId,
              name: profileRef.current.name,
              color: profileRef.current.color,
            },
          } satisfies ClientEvent)
        );

        ws.send(JSON.stringify({ type: 'ping', ts: performance.now() } satisfies ClientEvent));

        pingTimer = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping', ts: performance.now() } satisfies ClientEvent));
          }
        }, 10000);
      };

      ws.onmessage = (msg) => {
        try {
          const data = JSON.parse(msg.data as string) as ServerEvent;
          handleServerEvent(data);
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (pingTimer) {
          clearInterval(pingTimer);
          pingTimer = null;
        }
        if (disposed) return;

        setStatus('reconnecting');
        setLatencyMs(null);
        const delay = Math.min(5000, 500 * Math.pow(1.6, reconnectAttemptRef.current));
        reconnectAttemptRef.current += 1;
        reconnectTimerRef.current = setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    }

    connect();

    return () => {
      disposed = true;
      if (pingTimer) clearInterval(pingTimer);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [clientId, handleServerEvent]);

  // Auto-dismiss remote activity notice after 3.5s
  useEffect(() => {
    if (!remoteNotice) return;
    const t = setTimeout(() => setRemoteNotice(null), 3500);
    return () => clearTimeout(t);
  }, [remoteNotice]);

  // Auto-dismiss undo toast after 5s
  useEffect(() => {
    if (!undoAction) return;
    const t = setTimeout(() => setUndoAction(null), 5000);
    return () => clearTimeout(t);
  }, [undoAction]);

  // Prune stale remote cursors if no update in 6s
  useEffect(() => {
    const timer = setInterval(() => {
      const cutoff = Date.now() - 6000;
      setCursors((prev) => {
        let changed = false;
        const next: Record<string, CursorPosition> = {};
        for (const [id, c] of Object.entries(prev)) {
          if (c.updatedAt >= cutoff) {
            next[id] = c;
          } else {
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, 2000);
    return () => clearInterval(timer);
  }, []);

  const updateProfile = useCallback(
    (name: string, color: string) => {
      const trimmed = name.trim().slice(0, 32) || 'Участник';
      setUserName(trimmed);
      setUserColor(color);
      sessionStorage.setItem('rb_user_name', trimmed);
      sessionStorage.setItem('rb_user_color', color);
      sendRaw({ type: 'user:update', payload: { name: trimmed, color } });
    },
    [sendRaw]
  );

  const switchRoom = useCallback(
    (nextRoomId: string) => {
      const cleaned = nextRoomId.trim();
      if (!cleaned || cleaned === roomIdRef.current) return;
      setRoomId(cleaned);
      const url = new URL(window.location.href);
      url.searchParams.set('room', cleaned);
      window.history.replaceState({}, '', url.toString());

      sendRaw({
        type: 'room:join',
        payload: {
          roomId: cleaned,
          clientId,
          name: profileRef.current.name,
          color: profileRef.current.color,
        },
      });
    },
    [clientId, sendRaw]
  );

  const createRoom = useCallback(
    async (name: string): Promise<string | null> => {
      const trimmed = name.trim();
      if (!trimmed) return null;
      try {
        const res = await fetch('/api/rooms', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: trimmed }),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as { room: RoomState };
        switchRoom(data.room.id);
        return data.room.id;
      } catch {
        return null;
      }
    },
    [switchRoom]
  );

  const renameRoom = useCallback(async (targetRoomId: string, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return false;
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(targetRoomId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: trimmed }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }, []);

  const emitCursorMove = useCallback(
    (x: number, y: number) => {
      const now = performance.now();
      if (now - lastCursorSentRef.current < 40) return;
      lastCursorSentRef.current = now;
      sendRaw({ type: 'cursor:move', payload: { x, y } });
    },
    [sendRaw]
  );

  const createTask = useCallback(
    (input: {
      title: string;
      description: string;
      columnId: ColumnId;
      priority: Priority;
      assignee: string;
      tag: string;
      checklist?: ChecklistItem[];
    }) => {
      const id = `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      const now = Date.now();
      const optimisticTask: TaskItem = {
        id,
        code: 'RB-...',
        title: input.title,
        description: input.description,
        columnId: input.columnId,
        order: room ? room.tasks.filter((t) => t.columnId === input.columnId).length : 0,
        priority: input.priority,
        assignee: input.assignee || userName,
        tag: input.tag || 'Задача',
        checklist: input.checklist ?? [],
        comments: [],
        createdAt: now,
        updatedAt: now,
      };

      setRoom((prev) =>
        prev
          ? {
              ...prev,
              tasks: [...prev.tasks, optimisticTask],
            }
          : prev
      );

      sendRaw(
        {
          type: 'task:create',
          payload: { id, ...input },
        },
        true
      );
    },
    [room, sendRaw, userName]
  );

  const updateTask = useCallback(
    (
      id: string,
      updates: {
        title?: string;
        description?: string;
        priority?: Priority;
        assignee?: string;
        tag?: string;
        checklist?: ChecklistItem[];
      }
    ) => {
      setRoom((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          tasks: prev.tasks.map((t) =>
            t.id === id ? { ...t, ...updates, updatedAt: Date.now() } : t
          ),
        };
      });

      sendRaw(
        {
          type: 'task:update',
          payload: { id, ...updates },
        },
        true
      );
    },
    [sendRaw]
  );

  const moveTask = useCallback(
    (id: string, columnId: ColumnId, targetIndex: number, skipUndo = false) => {
      const existing = room?.tasks.find((t) => t.id === id);
      if (existing && existing.columnId !== columnId && !skipUndo) {
        const prevCol = existing.columnId;
        const prevOrder = existing.order;
        setUndoAction({
          id: `undo-${Date.now()}`,
          label: `Задача ${existing.code} перемещена`,
          run: () => {
            moveTask(id, prevCol, prevOrder, true);
          },
        });
      }

      setRoom((prev) => {
        if (!prev) return prev;
        const moving = prev.tasks.find((t) => t.id === id);
        if (!moving) return prev;

        const targetTasks = prev.tasks
          .filter((t) => t.columnId === columnId && t.id !== id)
          .sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);

        const clamped = Math.max(0, Math.min(targetTasks.length, targetIndex));
        const updatedMoving = { ...moving, columnId, updatedAt: Date.now() };
        targetTasks.splice(clamped, 0, updatedMoving);
        const orderMap = new Map(targetTasks.map((t, idx) => [t.id, idx]));

        return {
          ...prev,
          tasks: prev.tasks.map((t) => {
            if (t.id === id) {
              return { ...updatedMoving, order: orderMap.get(id) ?? 0 };
            }
            if (t.columnId === columnId) {
              return { ...t, order: orderMap.get(t.id) ?? t.order };
            }
            return t;
          }),
        };
      });

      sendRaw(
        {
          type: 'task:move',
          payload: { id, columnId, targetIndex },
        },
        true
      );
    },
    [room, sendRaw]
  );

  const deleteTask = useCallback(
    (id: string) => {
      const snapshot = room?.tasks.find((t) => t.id === id);
      if (snapshot) {
        setUndoAction({
          id: `undo-${Date.now()}`,
          label: `Задача ${snapshot.code} удалена`,
          run: () => {
            setRoom((prev) => {
              if (!prev || prev.tasks.some((t) => t.id === snapshot.id)) return prev;
              return { ...prev, tasks: [...prev.tasks, snapshot] };
            });
            sendRaw({ type: 'task:restore', payload: { task: snapshot } }, true);
          },
        });
      }

      setRoom((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          tasks: prev.tasks.filter((t) => t.id !== id),
        };
      });
      sendRaw({ type: 'task:delete', payload: { id } }, true);
    },
    [room, sendRaw]
  );

  const setFocusedTask = useCallback(
    (taskId: string | null) => {
      sendRaw({ type: 'task:focus', payload: { taskId } });
    },
    [sendRaw]
  );

  const addComment = useCallback(
    (taskId: string, text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const commentId = `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

      setRoom((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          tasks: prev.tasks.map((t) =>
            t.id === taskId
              ? {
                  ...t,
                  comments: [
                    ...t.comments,
                    {
                      id: commentId,
                      authorId: clientId,
                      authorName: userName,
                      authorColor: userColor,
                      text: trimmed,
                      createdAt: Date.now(),
                    },
                  ],
                }
              : t
          ),
        };
      });

      sendRaw(
        {
          type: 'comment:add',
          payload: { taskId, commentId, text: trimmed },
        },
        true
      );
    },
    [clientId, sendRaw, userColor, userName]
  );

  const sendChatMessage = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const id = `msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const optimisticMsg: FeedMessage = {
        id,
        kind: 'chat',
        authorId: clientId,
        authorName: userName,
        authorColor: userColor,
        text: trimmed,
        createdAt: Date.now(),
      };

      setRoom((prev) =>
        prev ? { ...prev, feed: [...prev.feed, optimisticMsg] } : prev
      );

      sendRaw({ type: 'chat:send', payload: { id, text: trimmed } }, true);
    },
    [clientId, sendRaw, userColor, userName]
  );

  const sendTyping = useCallback(
    (isTyping: boolean) => {
      sendRaw({ type: 'chat:typing', payload: { isTyping } });
    },
    [sendRaw]
  );

  return {
    clientId,
    userName,
    userColor,
    userColors: USER_COLORS,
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
    dismissRemoteNotice: () => setRemoteNotice(null),
    undoAction,
    dismissUndo: () => setUndoAction(null),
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
  };
}
