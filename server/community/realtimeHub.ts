/**
 * Shared real-time push & presence hub for «ماسنجر شام».
 * Bridges REST mutations in router.ts with connected WebSocket clients in callSignaling.ts
 * so messages, edits, deletions, reactions, typing, read receipts, and Live Broadcast rooms
 * sync instantaneously with zero polling latency.
 */
import type { WebSocket } from 'ws';

export interface ParticipantInfo {
  id: string;
  name: string;
  handle: string;
  avatar: string | null;
}

export interface LiveComment {
  id: string;
  user: ParticipantInfo;
  text: string;
  at: string;
}

export interface LivePinnedFormula {
  id?: string;
  title: string;
  subtitle?: string;
}

export type LiveBroadcastMode = 'video' | 'audio' | 'chat';

export interface LiveStreamRoom {
  streamId: string;
  title: string;
  category: string;
  mode: LiveBroadcastMode;
  conversationId: string | null;
  host: ParticipantInfo;
  startedAt: string;
  viewers: Map<string, ParticipantInfo>;
  coHostIds: Set<string>;
  raisedHands: Map<string, ParticipantInfo>;
  comments: LiveComment[];
  pinnedFormula: LivePinnedFormula | null;
}

export interface LiveStreamSummary {
  streamId: string;
  title: string;
  category: string;
  mode: LiveBroadcastMode;
  conversationId: string | null;
  host: ParticipantInfo;
  startedAt: string;
  viewerCount: number;
  coHostIds: string[];
  pinnedFormula: LivePinnedFormula | null;
}

const userSockets = new Map<string, Set<WebSocket>>();
const liveStreams = new Map<string, LiveStreamRoom>();

export function sendWs(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

export function registerUserSocket(userId: string, ws: WebSocket) {
  let set = userSockets.get(userId);
  if (!set) {
    set = new Set();
    userSockets.set(userId, set);
  }
  set.add(ws);
}

export function unregisterUserSocket(userId: string, ws: WebSocket): number {
  const set = userSockets.get(userId);
  if (!set) return 0;
  set.delete(ws);
  if (set.size === 0) {
    userSockets.delete(userId);
    return 0;
  }
  return set.size;
}

export function countUserSockets(userId: string): number {
  return userSockets.get(userId)?.size || 0;
}

export function getOnlineUserIds(): string[] {
  return [...userSockets.keys()];
}

export function broadcastToUser(
  userId: string,
  payload: Record<string, unknown>,
  exceptSocket?: WebSocket,
) {
  const sockets = userSockets.get(userId);
  if (!sockets) return;
  for (const sock of sockets) {
    if (sock !== exceptSocket) {
      sendWs(sock, payload);
    }
  }
}

export function broadcastToUsers(
  userIds: string[],
  payload: Record<string, unknown>,
  exceptUserId?: string,
) {
  const unique = new Set(userIds);
  for (const uid of unique) {
    if (uid === exceptUserId) continue;
    broadcastToUser(uid, payload);
  }
}

export function broadcastToAllOnline(
  payload: Record<string, unknown>,
  exceptUserId?: string,
) {
  for (const uid of userSockets.keys()) {
    if (uid === exceptUserId) continue;
    broadcastToUser(uid, payload);
  }
}

export function getLiveStreamsMap(): Map<string, LiveStreamRoom> {
  return liveStreams;
}

export function summarizeLiveStream(room: LiveStreamRoom): LiveStreamSummary {
  return {
    streamId: room.streamId,
    title: room.title,
    category: room.category,
    mode: room.mode,
    conversationId: room.conversationId,
    host: room.host,
    startedAt: room.startedAt,
    viewerCount: room.viewers.size,
    coHostIds: [...room.coHostIds],
    pinnedFormula: room.pinnedFormula,
  };
}

export function listLiveStreamSummaries(): LiveStreamSummary[] {
  return [...liveStreams.values()].map(summarizeLiveStream);
}
