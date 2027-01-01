import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  ChecklistItem,
  ClientEvent,
  ColumnId,
  FeedMessage,
  PresenceUser,
  Priority,
  RoomState,
  RoomSummary,
  ServerEvent,
  TaskFocusInfo,
  TaskItem,
} from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(__dirname, '.data');
const DATA_FILE = path.join(DATA_DIR, 'rooms.json');

const VALID_COLUMNS: ReadonlySet<ColumnId> = new Set([
  'backlog',
  'in_progress',
  'review',
  'done',
]);

const VALID_PRIORITIES: ReadonlySet<Priority> = new Set(['low', 'medium', 'high']);

const COLUMN_LABELS: Record<ColumnId, string> = {
  backlog: 'Бэклог',
  in_progress: 'В работе',
  review: 'На проверке',
  done: 'Готово',
};

interface ConnectionMeta {
  ws: WebSocket;
  clientId: string;
  name: string;
  color: string;
  roomId: string;
  joinedAt: number;
  focusedTaskId: string | null;
}

const rooms = new Map<string, RoomState>();
const connections = new Map<WebSocket, ConnectionMeta>();

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function sanitizeChecklist(raw: unknown): ChecklistItem[] {
  if (!Array.isArray(raw)) return [];
  const result: ChecklistItem[] = [];
  for (const item of raw.slice(0, 30)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const id = sanitizeText(rec.id, 64);
    const text = sanitizeText(rec.text, 140);
    if (!id || !text) continue;
    result.push({
      id,
      text,
      done: Boolean(rec.done),
    });
  }
  return result;
}

function slugifyRoomId(input: string): string {
  const cleaned = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9а-яё\-_\s]/gi, '')
    .replace(/\s+/g, '-')
    .slice(0, 48);
  return cleaned || `room-${Date.now().toString(36)}`;
}

function createSeedRooms(): Map<string, RoomState> {
  const now = Date.now();
  const seeded = new Map<string, RoomState>();

  const sprintRoom: RoomState = {
    id: 'sprint-core',
    name: 'Основной спринт',
    nextTaskNumber: 107,
    tasks: [
      {
        id: 'seed-task-101',
        code: 'RB-101',
        title: 'Синхронизация курсоров через WebSocket',
        description:
          'Ограничить частоту отправки координат до 25 кадров в секунду и плавно интерполировать позиции других участников.',
        columnId: 'done',
        order: 0,
        priority: 'high',
        assignee: 'Анна Соколова',
        tag: 'WebSockets',
        comments: [
          {
            id: 'seed-c-1',
            authorId: 'system-anna',
            authorName: 'Анна Соколова',
            authorColor: '#2563EB',
            text: 'Проверила задержку между двумя вкладками — около 12 мс локально.',
            createdAt: now - 3600_000 * 3,
          },
        ],
        createdAt: now - 3600_000 * 8,
        updatedAt: now - 3600_000 * 3,
      },
      {
        id: 'seed-task-102',
        code: 'RB-102',
        title: 'Очередь офлайн-изменений при обрыве связи',
        description:
          'Буферизовать локальные действия на клиенте при временном разрыве соединения и пересылать их после переподключения.',
        columnId: 'review',
        order: 0,
        priority: 'high',
        assignee: 'Максим Орлов',
        tag: 'Надёжность',
        comments: [],
        createdAt: now - 3600_000 * 6,
        updatedAt: now - 3600_000 * 2,
      },
      {
        id: 'seed-task-103',
        code: 'RB-103',
        title: 'Оптимистичное перемещение карточек',
        description:
          'Обновлять порядок карточек мгновенно на клиенте с последующей сверкой серверного состояния.',
        columnId: 'in_progress',
        order: 0,
        priority: 'medium',
        assignee: 'Елена Крылова',
        tag: 'Frontend',
        checklist: [
          { id: 'cl-1', text: 'Обновлять локальный порядок без задержки', done: true },
          { id: 'cl-2', text: 'Сверять индексы после ответа сервера', done: false },
        ],
        comments: [],
        createdAt: now - 3600_000 * 5,
        updatedAt: now - 3600_000 * 1,
      },
      {
        id: 'seed-task-104',
        code: 'RB-104',
        title: 'Идемпотентная обработка создания задач',
        description:
          'Исключить дублирование карточек при повторной доставке события после реконнекта.',
        columnId: 'in_progress',
        order: 1,
        priority: 'high',
        assignee: 'Дмитрий Волков',
        tag: 'Backend',
        checklist: [
          { id: 'cl-3', text: 'Проверка дубликатов по UUID задачи', done: true },
          { id: 'cl-4', text: 'Проверка повторной доставки комментариев', done: true },
          { id: 'cl-5', text: 'Нагрузочный тест переподключения', done: false },
        ],
        comments: [],
        createdAt: now - 3600_000 * 4,
        updatedAt: now - 1800_000,
      },
      {
        id: 'seed-task-105',
        code: 'RB-105',
        title: 'Изоляция комнат и шаринг по ссылке',
        description:
          'Передавать идентификатор комнаты в URL-параметре, чтобы команда могла быстро подключаться к нужной доске.',
        columnId: 'backlog',
        order: 0,
        priority: 'medium',
        assignee: 'Анна Соколова',
        tag: 'Архитектура',
        comments: [],
        createdAt: now - 3600_000 * 2,
        updatedAt: now - 3600_000 * 2,
      },
      {
        id: 'seed-task-106',
        code: 'RB-106',
        title: 'Индикатор редактирования задачи в реальном времени',
        description:
          'Показывать другим участникам, кто в данный момент просматривает или редактирует карточку.',
        columnId: 'backlog',
        order: 1,
        priority: 'low',
        assignee: 'Елена Крылова',
        tag: 'UX',
        comments: [],
        createdAt: now - 3600_000,
        updatedAt: now - 3600_000,
      },
    ],
    feed: [
      {
        id: 'seed-f-1',
        kind: 'event',
        authorName: 'Анна Соколова',
        authorColor: '#2563EB',
        text: 'переместила RB-101 в «Готово»',
        createdAt: now - 3600_000 * 3,
      },
      {
        id: 'seed-f-2',
        kind: 'chat',
        authorId: 'system-max',
        authorName: 'Максим Орлов',
        authorColor: '#059669',
        text: 'Откройте эту же ссылку во второй вкладке браузера, чтобы проверить мгновенную синхронизацию доски и курсоров.',
        createdAt: now - 3600_000,
      },
    ],
  };

  const designRoom: RoomState = {
    id: 'product-roadmap',
    name: 'Дорожная карта продукта',
    nextTaskNumber: 205,
    tasks: [
      {
        id: 'seed-task-201',
        code: 'RB-201',
        title: 'Единая типографическая шкала для таблиц и досок',
        description:
          'Настроить табличные цифры для всех счётчиков, кодов задач и временных меток.',
        columnId: 'done',
        order: 0,
        priority: 'medium',
        assignee: 'Елена Крылова',
        tag: 'Дизайн',
        comments: [],
        createdAt: now - 7200_000,
        updatedAt: now - 3600_000,
      },
      {
        id: 'seed-task-202',
        code: 'RB-202',
        title: 'Экспорт истории событий спринта в JSON',
        description:
          'Добавить выгрузку лога активности и текущего состояния задач для ретроспективы.',
        columnId: 'in_progress',
        order: 0,
        priority: 'low',
        assignee: 'Дмитрий Волков',
        tag: 'Аналитика',
        comments: [],
        createdAt: now - 5400_000,
        updatedAt: now - 1800_000,
      },
      {
        id: 'seed-task-203',
        code: 'RB-203',
        title: 'Фильтрация задач по приоритету и поиску',
        description:
          'Добавить быстрый поиск по заголовку и коду задачи без перезагрузки страницы.',
        columnId: 'backlog',
        order: 0,
        priority: 'high',
        assignee: 'Максим Орлов',
        tag: 'Продукт',
        comments: [],
        createdAt: now - 2400_000,
        updatedAt: now - 2400_000,
      },
    ],
    feed: [
      {
        id: 'seed-f-201',
        kind: 'event',
        authorName: 'Елена Крылова',
        authorColor: '#D97706',
        text: 'создала комнату «Дорожная карта продукта»',
        createdAt: now - 7200_000,
      },
    ],
  };

  seeded.set(sprintRoom.id, sprintRoom);
  seeded.set(designRoom.id, designRoom);
  return seeded;
}

function loadRoomsFromDisk() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as RoomState[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        for (const room of parsed) {
          if (room && typeof room.id === 'string') {
            rooms.set(room.id, room);
          }
        }
        return;
      }
    }
  } catch (err) {
    console.error('Failed to load persisted rooms, using seed data:', err);
  }
  const seeded = createSeedRooms();
  for (const [id, room] of seeded.entries()) {
    rooms.set(id, room);
  }
  persistRoomsNow();
}

let persistTimer: ReturnType<typeof setTimeout> | null = null;

function persistRoomsNow() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const data = JSON.stringify(Array.from(rooms.values()), null, 2);
    fs.writeFileSync(DATA_FILE, data, 'utf-8');
  } catch (err) {
    console.error('Failed to persist rooms:', err);
  }
}

function schedulePersist() {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistRoomsNow();
    persistTimer = null;
  }, 350);
}

function getOrCreateRoom(roomId: string, roomName?: string): RoomState {
  const existing = rooms.get(roomId);
  if (existing) return existing;

  const newRoom: RoomState = {
    id: roomId,
    name: sanitizeText(roomName, 60) || roomId,
    nextTaskNumber: 101,
    tasks: [],
    feed: [
      {
        id: `evt-${Date.now().toString(36)}`,
        kind: 'event',
        authorName: 'Система',
        text: `комната «${sanitizeText(roomName, 60) || roomId}» создана`,
        createdAt: Date.now(),
      },
    ],
  };
  rooms.set(roomId, newRoom);
  schedulePersist();
  return newRoom;
}

function getRoomUsers(roomId: string): PresenceUser[] {
  const byClient = new Map<string, PresenceUser>();
  for (const meta of connections.values()) {
    if (meta.roomId === roomId) {
      byClient.set(meta.clientId, {
        clientId: meta.clientId,
        name: meta.name,
        color: meta.color,
        joinedAt: meta.joinedAt,
      });
    }
  }
  return Array.from(byClient.values()).sort((a, b) => a.joinedAt - b.joinedAt);
}

function getRoomFocusMap(roomId: string): Record<string, TaskFocusInfo> {
  const map: Record<string, TaskFocusInfo> = {};
  for (const meta of connections.values()) {
    if (meta.roomId === roomId && meta.focusedTaskId) {
      map[meta.focusedTaskId] = {
        clientId: meta.clientId,
        name: meta.name,
        color: meta.color,
      };
    }
  }
  return map;
}

function getRoomsSummary(): RoomSummary[] {
  const counts = new Map<string, Set<string>>();
  for (const meta of connections.values()) {
    let set = counts.get(meta.roomId);
    if (!set) {
      set = new Set();
      counts.set(meta.roomId, set);
    }
    set.add(meta.clientId);
  }

  return Array.from(rooms.values()).map((r) => ({
    id: r.id,
    name: r.name,
    taskCount: r.tasks.length,
    activeUsers: counts.get(r.id)?.size ?? 0,
  }));
}

function sendEvent(ws: WebSocket, event: ServerEvent) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(event));
  }
}

function broadcastToRoom(roomId: string, event: ServerEvent, excludeWs?: WebSocket) {
  const payload = JSON.stringify(event);
  for (const [clientWs, meta] of connections.entries()) {
    if (meta.roomId === roomId && clientWs !== excludeWs && clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(payload);
    }
  }
}

function broadcastAll(event: ServerEvent) {
  const payload = JSON.stringify(event);
  for (const [clientWs] of connections.entries()) {
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(payload);
    }
  }
}

function appendFeed(room: RoomState, item: FeedMessage) {
  room.feed.push(item);
  if (room.feed.length > 150) {
    room.feed = room.feed.slice(-150);
  }
}

function normalizeColumnOrders(room: RoomState, columnId: ColumnId) {
  const colTasks = room.tasks
    .filter((t) => t.columnId === columnId)
    .sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);
  colTasks.forEach((task, idx) => {
    task.order = idx;
  });
}

async function startServer() {
  loadRoomsFromDisk();

  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      activeConnections: connections.size,
      roomsCount: rooms.size,
    });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: getRoomsSummary() });
  });

  app.post('/api/rooms', (req, res) => {
    const rawName = sanitizeText(req.body?.name, 60);
    if (!rawName) {
      res.status(400).json({ error: 'Название комнаты обязательно' });
      return;
    }
    let baseId = slugifyRoomId(rawName);
    let candidate = baseId;
    let suffix = 2;
    while (rooms.has(candidate)) {
      candidate = `${baseId}-${suffix++}`;
    }
    const room = getOrCreateRoom(candidate, rawName);
    broadcastAll({ type: 'rooms:list', payload: { rooms: getRoomsSummary() } });
    res.status(201).json({ room });
  });

  app.patch('/api/rooms/:id', (req, res) => {
    const roomId = sanitizeText(req.params.id, 64);
    const nextName = sanitizeText(req.body?.name, 60);
    const room = rooms.get(roomId);
    if (!room) {
      res.status(404).json({ error: 'Комната не найдена' });
      return;
    }
    if (!nextName) {
      res.status(400).json({ error: 'Название комнаты обязательно' });
      return;
    }
    room.name = nextName;
    schedulePersist();
    broadcastToRoom(roomId, {
      type: 'room:renamed',
      payload: { roomId, name: nextName },
    });
    broadcastAll({ type: 'rooms:list', payload: { rooms: getRoomsSummary() } });
    res.json({ room });
  });

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws) => {
    ws.on('message', (rawData) => {
      let parsed: ClientEvent;
      try {
        parsed = JSON.parse(rawData.toString()) as ClientEvent;
      } catch {
        sendEvent(ws, { type: 'error', payload: { message: 'Некорректный формат сообщения' } });
        return;
      }

      if (!parsed || typeof parsed.type !== 'string') return;

      if (parsed.type === 'ping') {
        sendEvent(ws, {
          type: 'pong',
          ts: typeof parsed.ts === 'number' ? parsed.ts : undefined,
        });
        return;
      }

      if (parsed.type === 'room:join') {
        const roomId = slugifyRoomId(sanitizeText(parsed.payload?.roomId, 64) || 'sprint-core');
        const roomName = sanitizeText(parsed.payload?.roomName, 60);
        const clientId = sanitizeText(parsed.payload?.clientId, 64) || `u-${Date.now().toString(36)}`;
        const name = sanitizeText(parsed.payload?.name, 32) || 'Участник';
        const color = sanitizeText(parsed.payload?.color, 20) || '#2563EB';

        const prevMeta = connections.get(ws);
        const prevRoomId = prevMeta?.roomId;

        const room = getOrCreateRoom(roomId, roomName);
        const nextMeta: ConnectionMeta = {
          ws,
          clientId,
          name,
          color,
          roomId: room.id,
          joinedAt: prevMeta?.joinedAt ?? Date.now(),
          focusedTaskId: null,
        };
        connections.set(ws, nextMeta);

        if (prevRoomId && prevRoomId !== room.id) {
          broadcastToRoom(prevRoomId, { type: 'cursor:left', payload: { clientId } });
          broadcastToRoom(prevRoomId, {
            type: 'presence:sync',
            payload: { users: getRoomUsers(prevRoomId) },
          });
          broadcastToRoom(prevRoomId, {
            type: 'task:focused',
            payload: { focusMap: getRoomFocusMap(prevRoomId) },
          });
        }

        sendEvent(ws, {
          type: 'room:init',
          payload: {
            room,
            users: getRoomUsers(room.id),
            rooms: getRoomsSummary(),
            focusMap: getRoomFocusMap(room.id),
          },
        });

        broadcastToRoom(
          room.id,
          {
            type: 'presence:sync',
            payload: { users: getRoomUsers(room.id) },
          },
          ws
        );

        broadcastAll({ type: 'rooms:list', payload: { rooms: getRoomsSummary() } });
        return;
      }

      const meta = connections.get(ws);
      if (!meta) {
        sendEvent(ws, { type: 'error', payload: { message: 'Сначала подключитесь к комнате' } });
        return;
      }

      const room = rooms.get(meta.roomId);
      if (!room) return;

      switch (parsed.type) {
        case 'user:update': {
          const nextName = sanitizeText(parsed.payload?.name, 32);
          const nextColor = sanitizeText(parsed.payload?.color, 20);
          if (nextName) meta.name = nextName;
          if (nextColor) meta.color = nextColor;

          broadcastToRoom(room.id, {
            type: 'presence:sync',
            payload: { users: getRoomUsers(room.id) },
          });
          broadcastToRoom(room.id, {
            type: 'task:focused',
            payload: { focusMap: getRoomFocusMap(room.id) },
          });
          break;
        }

        case 'cursor:move': {
          const x = Number(parsed.payload?.x);
          const y = Number(parsed.payload?.y);
          if (!Number.isFinite(x) || !Number.isFinite(y)) return;

          broadcastToRoom(
            room.id,
            {
              type: 'cursor:moved',
              payload: {
                clientId: meta.clientId,
                name: meta.name,
                color: meta.color,
                x: Math.max(0, Math.min(100, x)),
                y: Math.max(0, Math.min(100, y)),
                updatedAt: Date.now(),
              },
            },
            ws
          );
          break;
        }

        case 'task:create': {
          const id = sanitizeText(parsed.payload?.id, 64);
          const title = sanitizeText(parsed.payload?.title, 120);
          if (!id || !title) return;

          // Idempotency check
          if (room.tasks.some((t) => t.id === id)) {
            return;
          }

          const columnId: ColumnId = VALID_COLUMNS.has(parsed.payload?.columnId)
            ? parsed.payload.columnId
            : 'backlog';
          const priority: Priority = VALID_PRIORITIES.has(parsed.payload?.priority)
            ? parsed.payload.priority
            : 'medium';
          const description = sanitizeText(parsed.payload?.description, 1000);
          const assignee = sanitizeText(parsed.payload?.assignee, 40) || meta.name;
          const tag = sanitizeText(parsed.payload?.tag, 24) || 'Задача';
          const checklist = sanitizeChecklist(parsed.payload?.checklist);

          const colCount = room.tasks.filter((t) => t.columnId === columnId).length;
          const code = `RB-${room.nextTaskNumber++}`;
          const now = Date.now();

          const task: TaskItem = {
            id,
            code,
            title,
            description,
            columnId,
            order: colCount,
            priority,
            assignee,
            tag,
            checklist,
            comments: [],
            createdAt: now,
            updatedAt: now,
          };

          room.tasks.push(task);

          const feedItem: FeedMessage = {
            id: `evt-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            kind: 'event',
            authorId: meta.clientId,
            authorName: meta.name,
            authorColor: meta.color,
            text: `создал(а) задачу ${code} «${title}»`,
            createdAt: now,
          };
          appendFeed(room, feedItem);
          schedulePersist();

          broadcastToRoom(room.id, {
            type: 'task:created',
            payload: { task, feedItem },
          });
          broadcastAll({ type: 'rooms:list', payload: { rooms: getRoomsSummary() } });
          break;
        }

        case 'task:update': {
          const id = sanitizeText(parsed.payload?.id, 64);
          const task = room.tasks.find((t) => t.id === id);
          if (!task) return;

          if (parsed.payload.title !== undefined) {
            const nextTitle = sanitizeText(parsed.payload.title, 120);
            if (nextTitle) task.title = nextTitle;
          }
          if (parsed.payload.description !== undefined) {
            task.description = sanitizeText(parsed.payload.description, 1000);
          }
          if (parsed.payload.priority !== undefined && VALID_PRIORITIES.has(parsed.payload.priority)) {
            task.priority = parsed.payload.priority;
          }
          if (parsed.payload.assignee !== undefined) {
            task.assignee = sanitizeText(parsed.payload.assignee, 40) || task.assignee;
          }
          if (parsed.payload.tag !== undefined) {
            task.tag = sanitizeText(parsed.payload.tag, 24) || task.tag;
          }
          if (parsed.payload.checklist !== undefined) {
            task.checklist = sanitizeChecklist(parsed.payload.checklist);
          }

          const now = Date.now();
          task.updatedAt = now;

          const feedItem: FeedMessage = {
            id: `evt-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            kind: 'event',
            authorId: meta.clientId,
            authorName: meta.name,
            authorColor: meta.color,
            text: `обновил(а) задачу ${task.code}`,
            createdAt: now,
          };
          appendFeed(room, feedItem);
          schedulePersist();

          broadcastToRoom(room.id, {
            type: 'task:updated',
            payload: { task, feedItem },
          });
          break;
        }

        case 'task:move': {
          const id = sanitizeText(parsed.payload?.id, 64);
          const targetCol = parsed.payload?.columnId;
          const targetIndexRaw = Number(parsed.payload?.targetIndex);
          if (!VALID_COLUMNS.has(targetCol)) return;

          const task = room.tasks.find((t) => t.id === id);
          if (!task) return;

          const sourceCol = task.columnId;
          task.columnId = targetCol;
          task.updatedAt = Date.now();

          const targetColTasks = room.tasks
            .filter((t) => t.columnId === targetCol && t.id !== task.id)
            .sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);

          const clampedIndex = Number.isFinite(targetIndexRaw)
            ? Math.max(0, Math.min(targetColTasks.length, targetIndexRaw))
            : targetColTasks.length;

          targetColTasks.splice(clampedIndex, 0, task);
          targetColTasks.forEach((t, idx) => {
            t.order = idx;
          });

          if (sourceCol !== targetCol) {
            normalizeColumnOrders(room, sourceCol);
          }

          const affectedTasks = room.tasks
            .filter((t) => t.columnId === targetCol || t.columnId === sourceCol)
            .map((t) => ({ id: t.id, columnId: t.columnId, order: t.order }));

          let feedItem: FeedMessage | undefined;
          if (sourceCol !== targetCol) {
            const now = Date.now();
            feedItem = {
              id: `evt-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
              kind: 'event',
              authorId: meta.clientId,
              authorName: meta.name,
              authorColor: meta.color,
              text: `перенёс(ла) ${task.code} в «${COLUMN_LABELS[targetCol]}»`,
              createdAt: now,
            };
            appendFeed(room, feedItem);
          }

          schedulePersist();

          broadcastToRoom(room.id, {
            type: 'task:moved',
            payload: { tasks: affectedTasks, feedItem },
          });
          break;
        }

        case 'task:delete': {
          const id = sanitizeText(parsed.payload?.id, 64);
          const idx = room.tasks.findIndex((t) => t.id === id);
          if (idx === -1) return;

          const [removed] = room.tasks.splice(idx, 1);
          normalizeColumnOrders(room, removed.columnId);

          const now = Date.now();
          const feedItem: FeedMessage = {
            id: `evt-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            kind: 'event',
            authorId: meta.clientId,
            authorName: meta.name,
            authorColor: meta.color,
            text: `удалил(а) задачу ${removed.code}`,
            createdAt: now,
          };
          appendFeed(room, feedItem);
          schedulePersist();

          broadcastToRoom(room.id, {
            type: 'task:deleted',
            payload: { id, feedItem },
          });
          broadcastAll({ type: 'rooms:list', payload: { rooms: getRoomsSummary() } });
          break;
        }

        case 'task:restore': {
          const rawTask = parsed.payload?.task;
          if (!rawTask || typeof rawTask.id !== 'string') return;
          const id = sanitizeText(rawTask.id, 64);
          if (!id || room.tasks.some((t) => t.id === id)) return;

          const columnId: ColumnId = VALID_COLUMNS.has(rawTask.columnId)
            ? rawTask.columnId
            : 'backlog';
          const priority: Priority = VALID_PRIORITIES.has(rawTask.priority)
            ? rawTask.priority
            : 'medium';
          const title = sanitizeText(rawTask.title, 120);
          if (!title) return;

          const now = Date.now();
          const restored: TaskItem = {
            id,
            code: sanitizeText(rawTask.code, 20) || `RB-${room.nextTaskNumber++}`,
            title,
            description: sanitizeText(rawTask.description, 1000),
            columnId,
            order: Number.isFinite(rawTask.order) ? rawTask.order : room.tasks.length,
            priority,
            assignee: sanitizeText(rawTask.assignee, 40) || meta.name,
            tag: sanitizeText(rawTask.tag, 24) || 'Задача',
            checklist: sanitizeChecklist(rawTask.checklist),
            comments: Array.isArray(rawTask.comments) ? rawTask.comments.slice(0, 100) : [],
            createdAt: typeof rawTask.createdAt === 'number' ? rawTask.createdAt : now,
            updatedAt: now,
          };

          room.tasks.push(restored);
          normalizeColumnOrders(room, columnId);

          const feedItem: FeedMessage = {
            id: `evt-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            kind: 'event',
            authorId: meta.clientId,
            authorName: meta.name,
            authorColor: meta.color,
            text: `восстановил(а) задачу ${restored.code}`,
            createdAt: now,
          };
          appendFeed(room, feedItem);
          schedulePersist();

          broadcastToRoom(room.id, {
            type: 'task:created',
            payload: { task: restored, feedItem },
          });
          broadcastAll({ type: 'rooms:list', payload: { rooms: getRoomsSummary() } });
          break;
        }

        case 'task:focus': {
          const taskId = parsed.payload?.taskId ? sanitizeText(parsed.payload.taskId, 64) : null;
          meta.focusedTaskId = taskId;
          broadcastToRoom(room.id, {
            type: 'task:focused',
            payload: { focusMap: getRoomFocusMap(room.id) },
          });
          break;
        }

        case 'comment:add': {
          const taskId = sanitizeText(parsed.payload?.taskId, 64);
          const commentId = sanitizeText(parsed.payload?.commentId, 64);
          const text = sanitizeText(parsed.payload?.text, 600);
          if (!taskId || !commentId || !text) return;

          const task = room.tasks.find((t) => t.id === taskId);
          if (!task) return;

          // Idempotency check
          if (task.comments.some((c) => c.id === commentId)) {
            return;
          }

          const now = Date.now();
          const comment = {
            id: commentId,
            authorId: meta.clientId,
            authorName: meta.name,
            authorColor: meta.color,
            text,
            createdAt: now,
          };
          task.comments.push(comment);
          task.updatedAt = now;

          const feedItem: FeedMessage = {
            id: `evt-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            kind: 'event',
            authorId: meta.clientId,
            authorName: meta.name,
            authorColor: meta.color,
            text: `прокомментировал(а) ${task.code}`,
            createdAt: now,
          };
          appendFeed(room, feedItem);
          schedulePersist();

          broadcastToRoom(room.id, {
            type: 'comment:added',
            payload: { taskId, comment, feedItem },
          });
          break;
        }

        case 'chat:send': {
          const id = sanitizeText(parsed.payload?.id, 64);
          const text = sanitizeText(parsed.payload?.text, 600);
          if (!id || !text) return;

          // Idempotency check
          if (room.feed.some((m) => m.id === id)) {
            return;
          }

          const message: FeedMessage = {
            id,
            kind: 'chat',
            authorId: meta.clientId,
            authorName: meta.name,
            authorColor: meta.color,
            text,
            createdAt: Date.now(),
          };
          appendFeed(room, message);
          schedulePersist();

          broadcastToRoom(room.id, {
            type: 'chat:message',
            payload: { message },
          });
          break;
        }

        case 'chat:typing': {
          const isTyping = Boolean(parsed.payload?.isTyping);
          broadcastToRoom(
            room.id,
            {
              type: 'chat:typing',
              payload: {
                clientId: meta.clientId,
                name: meta.name,
                isTyping,
              },
            },
            ws
          );
          break;
        }
      }
    });

    ws.on('close', () => {
      const meta = connections.get(ws);
      connections.delete(ws);
      if (meta) {
        broadcastToRoom(meta.roomId, {
          type: 'cursor:left',
          payload: { clientId: meta.clientId },
        });
        broadcastToRoom(meta.roomId, {
          type: 'presence:sync',
          payload: { users: getRoomUsers(meta.roomId) },
        });
        broadcastToRoom(meta.roomId, {
          type: 'task:focused',
          payload: { focusMap: getRoomFocusMap(meta.roomId) },
        });
        broadcastAll({ type: 'rooms:list', payload: { rooms: getRoomsSummary() } });
      }
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '127.0.0.1', () => {
    console.log(`RelayBoard server listening on http://127.0.0.1:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
