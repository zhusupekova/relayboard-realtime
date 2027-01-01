export type ColumnId = 'backlog' | 'in_progress' | 'review' | 'done';

export type Priority = 'low' | 'medium' | 'high';

export interface TaskComment {
  id: string;
  authorId: string;
  authorName: string;
  authorColor: string;
  text: string;
  createdAt: number;
}

export interface TaskFocusInfo {
  clientId: string;
  name: string;
  color: string;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface TaskItem {
  id: string;
  code: string;
  title: string;
  description: string;
  columnId: ColumnId;
  order: number;
  priority: Priority;
  assignee: string;
  tag: string;
  checklist?: ChecklistItem[];
  comments: TaskComment[];
  createdAt: number;
  updatedAt: number;
}

export interface PresenceUser {
  clientId: string;
  name: string;
  color: string;
  joinedAt: number;
}

export interface CursorPosition {
  clientId: string;
  name: string;
  color: string;
  x: number;
  y: number;
  updatedAt: number;
}

export interface FeedMessage {
  id: string;
  kind: 'chat' | 'event';
  authorId?: string;
  authorName: string;
  authorColor?: string;
  text: string;
  createdAt: number;
}

export interface RoomSummary {
  id: string;
  name: string;
  taskCount: number;
  activeUsers: number;
}

export interface RoomState {
  id: string;
  name: string;
  nextTaskNumber: number;
  tasks: TaskItem[];
  feed: FeedMessage[];
}

export type ClientEvent =
  | {
      type: 'room:join';
      payload: {
        roomId: string;
        roomName?: string;
        clientId: string;
        name: string;
        color: string;
      };
    }
  | {
      type: 'user:update';
      payload: {
        name: string;
        color: string;
      };
    }
  | {
      type: 'cursor:move';
      payload: {
        x: number;
        y: number;
      };
    }
  | {
      type: 'task:create';
      payload: {
        id: string;
        title: string;
        description: string;
        columnId: ColumnId;
        priority: Priority;
        assignee: string;
        tag: string;
        checklist?: ChecklistItem[];
      };
    }
  | {
      type: 'task:update';
      payload: {
        id: string;
        title?: string;
        description?: string;
        priority?: Priority;
        assignee?: string;
        tag?: string;
        checklist?: ChecklistItem[];
      };
    }
  | {
      type: 'task:move';
      payload: {
        id: string;
        columnId: ColumnId;
        targetIndex: number;
      };
    }
  | {
      type: 'task:delete';
      payload: {
        id: string;
      };
    }
  | {
      type: 'task:restore';
      payload: {
        task: TaskItem;
      };
    }
  | {
      type: 'task:focus';
      payload: {
        taskId: string | null;
      };
    }
  | {
      type: 'comment:add';
      payload: {
        taskId: string;
        commentId: string;
        text: string;
      };
    }
  | {
      type: 'chat:send';
      payload: {
        id: string;
        text: string;
      };
    }
  | {
      type: 'chat:typing';
      payload: {
        isTyping: boolean;
      };
    }
  | {
      type: 'ping';
      ts?: number;
    };

export type ServerEvent =
  | {
      type: 'room:init';
      payload: {
        room: RoomState;
        users: PresenceUser[];
        rooms: RoomSummary[];
        focusMap: Record<string, TaskFocusInfo>;
      };
    }
  | {
      type: 'rooms:list';
      payload: {
        rooms: RoomSummary[];
      };
    }
  | {
      type: 'room:renamed';
      payload: {
        roomId: string;
        name: string;
      };
    }
  | {
      type: 'presence:sync';
      payload: {
        users: PresenceUser[];
      };
    }
  | {
      type: 'cursor:moved';
      payload: CursorPosition;
    }
  | {
      type: 'cursor:left';
      payload: {
        clientId: string;
      };
    }
  | {
      type: 'task:created';
      payload: {
        task: TaskItem;
        feedItem?: FeedMessage;
      };
    }
  | {
      type: 'task:updated';
      payload: {
        task: TaskItem;
        feedItem?: FeedMessage;
      };
    }
  | {
      type: 'task:moved';
      payload: {
        tasks: Array<{ id: string; columnId: ColumnId; order: number }>;
        feedItem?: FeedMessage;
      };
    }
  | {
      type: 'task:deleted';
      payload: {
        id: string;
        feedItem?: FeedMessage;
      };
    }
  | {
      type: 'task:focused';
      payload: {
        focusMap: Record<string, TaskFocusInfo>;
      };
    }
  | {
      type: 'comment:added';
      payload: {
        taskId: string;
        comment: TaskComment;
        feedItem?: FeedMessage;
      };
    }
  | {
      type: 'chat:message';
      payload: {
        message: FeedMessage;
      };
    }
  | {
      type: 'chat:typing';
      payload: {
        clientId: string;
        name: string;
        isTyping: boolean;
      };
    }
  | {
      type: 'error';
      payload: {
        message: string;
      };
    }
  | {
      type: 'pong';
      ts?: number;
    };
