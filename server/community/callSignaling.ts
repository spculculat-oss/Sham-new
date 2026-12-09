/**
 * «ماسنجر شام» Real-Time Signaling & Live Broadcast Server (/ws/messenger-calls).
 *
 * Server-authoritative WebSocket server for:
 * - 1:1 & group WebRTC audio/video calls (with live reactions & in-call chat)
 * - Live Broadcast Rooms («اللايف الحي») with multi-viewer WebRTC streaming, live comments,
 *   floating emoji reactions, raised hands / guest co-host promotion, and pinned fragrance formulas
 * - Instant Messenger typing & event push
 */
import type { Server as HttpServer } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { newId } from './crypto';
import type { Community } from './router';
import {
  broadcastToAllOnline,
  broadcastToUser,
  broadcastToUsers,
  countUserSockets,
  getLiveStreamsMap,
  getOnlineUserIds,
  listLiveStreamSummaries,
  registerUserSocket,
  sendWs,
  summarizeLiveStream,
  unregisterUserSocket,
  type LiveBroadcastMode,
  type LiveComment,
  type LivePinnedFormula,
  type LiveStreamRoom,
  type ParticipantInfo,
} from './realtimeHub';
import { clean, isBlocked, publicUser, USER_COLUMNS, type Ctx } from './service';
import * as svc from './service';

export type CallMode = 'audio' | 'video';

interface ActiveCall {
  callId: string;
  conversationId: string;
  isGroup: boolean;
  conversationTitle: string;
  mode: CallMode;
  callerId: string;
  participants: Map<string, ParticipantInfo>;
  acceptedIds: Set<string>;
  declinedIds: Set<string>;
  createdAt: number;
  connectedAt: number | null;
  systemLoggedEnd: boolean;
}

async function appendCallSystemMessage(ctx: Ctx, conversationId: string, senderId: string, text: string) {
  try {
    await ctx.sql.query(
      `INSERT INTO messages (id, conversation_id, sender_id, kind, body_enc) VALUES ($1, $2, $3, 'system', $4)`,
      [newId('msg'), conversationId, senderId, ctx.vault.seal(text)],
    );
    await ctx.sql.query(`UPDATE conversations SET last_at = clock_timestamp() WHERE id = $1`, [conversationId]);
    const memberRows = await ctx.sql.query(
      `SELECT user_id FROM members WHERE conversation_id = $1 AND left_at IS NULL`,
      [conversationId],
    );
    broadcastToUsers(
      memberRows.map((r) => String(r.user_id)),
      { type: 'chat:pulse', conversationId },
    );
  } catch (err) {
    console.warn('[messenger-calls] failed to log system call event:', err instanceof Error ? err.message : err);
  }
}

export function attachMessengerCallServer(server: HttpServer, community: Community) {
  const wss = new WebSocketServer({ noServer: true });
  const socketToUser = new Map<WebSocket, ParticipantInfo>();
  const activeCalls = new Map<string, ActiveCall>();
  const liveStreams = getLiveStreamsMap();

  const broadcastToCall = (call: ActiveCall, payload: Record<string, unknown>, exceptUserId?: string) => {
    for (const uid of call.participants.keys()) {
      if (uid === exceptUserId) continue;
      broadcastToUser(uid, payload);
    }
  };

  const broadcastToLiveRoom = (
    room: LiveStreamRoom,
    payload: Record<string, unknown>,
    exceptUserId?: string,
  ) => {
    if (room.host.id !== exceptUserId) {
      broadcastToUser(room.host.id, payload);
    }
    for (const vid of room.viewers.keys()) {
      if (vid === exceptUserId || vid === room.host.id) continue;
      broadcastToUser(vid, payload);
    }
  };

  const finalizeCall = async (
    call: ActiveCall,
    reason: 'hangup' | 'missed' | 'declined' | 'disconnect',
    byUserId: string,
  ) => {
    if (!activeCalls.has(call.callId)) return;
    activeCalls.delete(call.callId);

    const durationSec = call.connectedAt
      ? Math.max(1, Math.round((Date.now() - call.connectedAt) / 1000))
      : 0;

    broadcastToCall(call, {
      type: 'call:ended',
      callId: call.callId,
      conversationId: call.conversationId,
      reason,
      byUserId,
      durationSec,
    });

    if (!call.systemLoggedEnd) {
      call.systemLoggedEnd = true;
      const ctx = await community.ready();
      if (ctx) {
        const marker =
          reason === 'declined'
            ? 'call_declined'
            : durationSec > 0
            ? `call_ended:${durationSec}`
            : 'call_missed';
        await appendCallSystemMessage(ctx, call.conversationId, call.callerId, marker);
      }
    }
  };

  const finalizeLiveStream = async (room: LiveStreamRoom) => {
    if (!liveStreams.has(room.streamId)) return;
    liveStreams.delete(room.streamId);
    broadcastToLiveRoom(room, {
      type: 'live:ended',
      streamId: room.streamId,
      title: room.title,
    });
    broadcastToAllOnline({
      type: 'live:rooms',
      streams: listLiveStreamSummaries(),
    });
    if (room.conversationId) {
      const ctx = await community.ready();
      if (ctx) {
        await appendCallSystemMessage(ctx, room.conversationId, room.host.id, `live_ended:${room.title}`);
      }
    }
  };

  server.on('upgrade', (request, socket, head) => {
    let pathname = '';
    try {
      const url = new URL(request.url || '', 'http://localhost');
      pathname = url.pathname;
    } catch {
      return;
    }

    if (pathname !== '/ws/messenger-calls') {
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  wss.on('connection', async (ws, request) => {
    let token = '';
    try {
      const url = new URL(request.url || '', 'http://localhost');
      token = (url.searchParams.get('token') || '').trim();
    } catch {
      token = '';
    }

    const ctx = await community.ready();
    const sessionUser = ctx && token ? await svc.authenticate(ctx, token) : undefined;
    if (!ctx || !sessionUser) {
      sendWs(ws, { type: 'error', code: 'UNAUTHENTICATED', message: 'Sign in required for Messenger calls.' });
      ws.close(4401, 'Unauthorized');
      return;
    }

    const [userRow] = await ctx.sql.query(
      `SELECT ${USER_COLUMNS} FROM ${svc.USER_FROM} WHERE u.id = $1`,
      [sessionUser.id],
    );
    const selfInfo: ParticipantInfo = userRow
      ? {
          id: userRow.id,
          name: userRow.name,
          handle: userRow.handle,
          avatar: userRow.avatar || null,
        }
      : {
          id: sessionUser.id,
          name: sessionUser.name,
          handle: sessionUser.handle,
          avatar: null,
        };

    const wasOffline = countUserSockets(selfInfo.id) === 0;
    socketToUser.set(ws, selfInfo);
    registerUserSocket(selfInfo.id, ws);

    sendWs(ws, {
      type: 'ready',
      userId: selfInfo.id,
      onlineUserIds: getOnlineUserIds(),
      liveStreams: listLiveStreamSummaries(),
    });

    if (wasOffline) {
      broadcastToAllOnline({ type: 'presence:user', userId: selfInfo.id, online: true }, selfInfo.id);
    }

    // If any active ringing call is waiting for this user, surface it right away
    for (const call of activeCalls.values()) {
      if (
        call.participants.has(selfInfo.id) &&
        call.callerId !== selfInfo.id &&
        !call.acceptedIds.has(selfInfo.id) &&
        !call.declinedIds.has(selfInfo.id) &&
        !call.connectedAt
      ) {
        const caller = call.participants.get(call.callerId);
        if (caller) {
          sendWs(ws, {
            type: 'call:incoming',
            callId: call.callId,
            conversationId: call.conversationId,
            mode: call.mode,
            caller,
            isGroup: call.isGroup,
            conversationTitle: call.conversationTitle,
          });
        }
      }
    }

    ws.on('message', async (raw) => {
      let msg: Record<string, any>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, any>;
      } catch {
        return;
      }

      const type = String(msg.type || '');
      const liveCtx = await community.ready();
      if (!liveCtx) return;

      if (type === 'presence:ping') {
        await liveCtx.sql
          .query(`UPDATE users SET last_seen = clock_timestamp() WHERE id = $1`, [selfInfo.id])
          .catch(() => {});
        sendWs(ws, { type: 'presence:pong', serverTime: new Date().toISOString() });
        return;
      }

      /* ------------------------------- instant typing over WS ------------------------------- */
      if (type === 'chat:typing') {
        const conversationId = String(msg.conversationId || '').trim();
        if (!conversationId) return;
        const memberRows = await liveCtx.sql
          .query(
            `SELECT user_id FROM members WHERE conversation_id = $1 AND left_at IS NULL`,
            [conversationId],
          )
          .catch(() => []);
        const isMember = memberRows.some((r) => String(r.user_id) === selfInfo.id);
        if (!isMember) return;
        broadcastToUsers(
          memberRows.map((r) => String(r.user_id)),
          {
            type: 'chat:typing',
            conversationId,
            userId: selfInfo.id,
            name: selfInfo.name,
            active: msg.active !== false,
          },
          selfInfo.id,
        );
        return;
      }

      /* ---------------------------------- 1:1 / group calls ---------------------------------- */
      if (type === 'call:start') {
        const conversationId = String(msg.conversationId || '').trim();
        const mode: CallMode = msg.mode === 'video' ? 'video' : 'audio';
        if (!conversationId) {
          sendWs(ws, { type: 'call:error', code: 'INVALID_CONVERSATION' });
          return;
        }

        const [membership] = await liveCtx.sql.query(
          `SELECT mb.*, c.kind, c.title FROM members mb JOIN conversations c ON c.id = mb.conversation_id
           WHERE mb.conversation_id = $1 AND mb.user_id = $2 AND mb.left_at IS NULL`,
          [conversationId, selfInfo.id],
        );
        if (!membership) {
          sendWs(ws, { type: 'call:error', code: 'NOT_FOUND' });
          return;
        }

        const memberRows = await liveCtx.sql.query(
          `SELECT ${USER_COLUMNS} FROM members mb JOIN users u ON u.id = mb.user_id LEFT JOIN merchants m ON m.user_id = u.id
           WHERE mb.conversation_id = $1 AND mb.left_at IS NULL`,
          [conversationId],
        );

        const others = memberRows.filter((r) => r.id !== selfInfo.id);
        if (membership.kind === 'direct' && others[0]) {
          if (await isBlocked(liveCtx.sql, selfInfo.id, others[0].id)) {
            sendWs(ws, { type: 'call:error', code: 'BLOCKED' });
            return;
          }
          await liveCtx.sql.query(
            `UPDATE members SET left_at = NULL WHERE conversation_id = $1 AND user_id = $2`,
            [conversationId, others[0].id],
          );
        }

        for (const existing of activeCalls.values()) {
          if (existing.conversationId === conversationId && existing.callerId === selfInfo.id) {
            await finalizeCall(existing, 'hangup', selfInfo.id);
          }
        }

        const participants = new Map<string, ParticipantInfo>();
        for (const row of memberRows) {
          const pub = publicUser(row);
          participants.set(pub.id, {
            id: pub.id,
            name: pub.name,
            handle: pub.handle,
            avatar: pub.avatar,
          });
        }
        if (!participants.has(selfInfo.id)) {
          participants.set(selfInfo.id, selfInfo);
        }

        const callId = newId('call');
        const call: ActiveCall = {
          callId,
          conversationId,
          isGroup: membership.kind === 'group',
          conversationTitle: membership.title || '',
          mode,
          callerId: selfInfo.id,
          participants,
          acceptedIds: new Set([selfInfo.id]),
          declinedIds: new Set(),
          createdAt: Date.now(),
          connectedAt: null,
          systemLoggedEnd: false,
        };
        activeCalls.set(callId, call);

        const onlinePeerIds = others
          .map((o) => String(o.id))
          .filter((uid) => countUserSockets(uid) > 0);

        await appendCallSystemMessage(liveCtx, conversationId, selfInfo.id, `call_started:${mode}`);

        sendWs(ws, {
          type: 'call:created',
          callId,
          conversationId,
          mode,
          isGroup: call.isGroup,
          conversationTitle: call.conversationTitle,
          onlinePeerIds,
          peers: others.map((o) => ({
            id: o.id,
            name: o.name,
            handle: o.handle,
            avatar: o.avatar || null,
          })),
        });

        for (const peer of others) {
          broadcastToUser(String(peer.id), {
            type: 'call:incoming',
            callId,
            conversationId,
            mode,
            caller: selfInfo,
            isGroup: call.isGroup,
            conversationTitle: call.conversationTitle,
          });
        }
        return;
      }

      if (type === 'call:accept') {
        const callId = String(msg.callId || '');
        const call = activeCalls.get(callId);
        if (!call || !call.participants.has(selfInfo.id)) {
          sendWs(ws, { type: 'call:ended', callId, reason: 'missed', durationSec: 0 });
          return;
        }
        call.acceptedIds.add(selfInfo.id);
        if (!call.connectedAt) call.connectedAt = Date.now();

        broadcastToUser(selfInfo.id, { type: 'call:dismiss', callId }, ws);

        for (const uid of call.acceptedIds) {
          if (uid === selfInfo.id) continue;
          broadcastToUser(uid, {
            type: 'call:accepted',
            callId,
            conversationId: call.conversationId,
            mode: call.mode,
            peer: selfInfo,
          });
        }
        return;
      }

      if (type === 'call:decline') {
        const callId = String(msg.callId || '');
        const call = activeCalls.get(callId);
        if (!call || !call.participants.has(selfInfo.id)) return;
        call.declinedIds.add(selfInfo.id);
        broadcastToUser(selfInfo.id, { type: 'call:dismiss', callId }, ws);

        const remainingCallees = [...call.participants.keys()].filter(
          (uid) => uid !== call.callerId && !call.declinedIds.has(uid),
        );
        if (!call.isGroup || remainingCallees.length === 0) {
          await finalizeCall(call, 'declined', selfInfo.id);
        }
        return;
      }

      if (type === 'call:signal') {
        const callId = String(msg.callId || '');
        const toUserId = String(msg.toUserId || '');
        const signalType = String(msg.signalType || '');
        const call = activeCalls.get(callId);
        if (!call || !call.participants.has(selfInfo.id) || !call.participants.has(toUserId)) return;
        if (!['offer', 'answer', 'ice'].includes(signalType)) return;

        broadcastToUser(toUserId, {
          type: 'call:signal',
          callId,
          fromUserId: selfInfo.id,
          signalType,
          payload: msg.payload,
        });
        return;
      }

      if (type === 'call:media-state') {
        const callId = String(msg.callId || '');
        const call = activeCalls.get(callId);
        if (!call || !call.participants.has(selfInfo.id)) return;
        broadcastToCall(
          call,
          {
            type: 'call:media-state',
            callId,
            userId: selfInfo.id,
            audioMuted: Boolean(msg.audioMuted),
            videoOff: Boolean(msg.videoOff),
            screenSharing: Boolean(msg.screenSharing),
          },
          selfInfo.id,
        );
        return;
      }

      if (type === 'call:reaction') {
        const callId = String(msg.callId || '');
        const emoji = clean(msg.emoji, 12);
        const call = activeCalls.get(callId);
        if (!call || !call.participants.has(selfInfo.id) || !emoji) return;
        broadcastToCall(call, {
          type: 'call:reaction',
          callId,
          id: newId('creact'),
          userId: selfInfo.id,
          userName: selfInfo.name,
          emoji,
        });
        return;
      }

      if (type === 'call:chat') {
        const callId = String(msg.callId || '');
        const text = clean(msg.text, 500);
        const call = activeCalls.get(callId);
        if (!call || !call.participants.has(selfInfo.id) || !text) return;
        broadcastToCall(call, {
          type: 'call:chat',
          callId,
          id: newId('cmsg'),
          user: selfInfo,
          text,
          at: new Date().toISOString(),
        });
        return;
      }

      if (type === 'call:end') {
        const callId = String(msg.callId || '');
        const call = activeCalls.get(callId);
        if (!call || !call.participants.has(selfInfo.id)) return;
        await finalizeCall(call, call.connectedAt ? 'hangup' : 'missed', selfInfo.id);
        return;
      }

      /* ------------------------- Live Broadcast Rooms («اللايف الحي») ------------------------- */
      if (type === 'live:list') {
        sendWs(ws, { type: 'live:rooms', streams: listLiveStreamSummaries() });
        return;
      }

      if (type === 'live:start') {
        const title = clean(msg.title, 120) || `${selfInfo.name} · Live`;
        const category = clean(msg.category, 40) || 'atelier';
        const mode: LiveBroadcastMode = msg.mode === 'audio' ? 'audio' : msg.mode === 'chat' ? 'chat' : 'video';
        const conversationId = typeof msg.conversationId === 'string' && msg.conversationId.trim()
          ? msg.conversationId.trim()
          : null;

        if (conversationId) {
          const [mb] = await liveCtx.sql.query(
            `SELECT 1 FROM members WHERE conversation_id = $1 AND user_id = $2 AND left_at IS NULL`,
            [conversationId, selfInfo.id],
          );
          if (!mb) {
            sendWs(ws, { type: 'live:error', code: 'NOT_FOUND' });
            return;
          }
        }

        // End any previous live broadcast held by this host
        for (const existing of liveStreams.values()) {
          if (existing.host.id === selfInfo.id) {
            await finalizeLiveStream(existing);
          }
        }

        let pinnedFormula: LivePinnedFormula | null = null;
        if (msg.pinnedFormula && typeof msg.pinnedFormula === 'object') {
          const fTitle = clean((msg.pinnedFormula as Record<string, unknown>).title, 100);
          if (fTitle) {
            pinnedFormula = {
              id: typeof (msg.pinnedFormula as Record<string, unknown>).id === 'string'
                ? String((msg.pinnedFormula as Record<string, unknown>).id)
                : undefined,
              title: fTitle,
              subtitle: clean((msg.pinnedFormula as Record<string, unknown>).subtitle, 120) || undefined,
            };
          }
        }

        const streamId = newId('live');
        const room: LiveStreamRoom = {
          streamId,
          title,
          category,
          mode,
          conversationId,
          host: selfInfo,
          startedAt: new Date().toISOString(),
          viewers: new Map(),
          coHostIds: new Set(),
          raisedHands: new Map(),
          comments: [],
          pinnedFormula,
        };
        liveStreams.set(streamId, room);

        const summary = summarizeLiveStream(room);
        sendWs(ws, { type: 'live:created', stream: summary });

        if (conversationId) {
          await appendCallSystemMessage(liveCtx, conversationId, selfInfo.id, `live_started:${title}`);
        }

        broadcastToAllOnline({
          type: 'live:rooms',
          streams: listLiveStreamSummaries(),
        });
        broadcastToAllOnline(
          {
            type: 'live:started',
            stream: summary,
          },
          selfInfo.id,
        );
        return;
      }

      if (type === 'live:join') {
        const streamId = String(msg.streamId || '').trim();
        const room = liveStreams.get(streamId);
        if (!room) {
          sendWs(ws, { type: 'live:ended', streamId });
          return;
        }
        if (room.host.id === selfInfo.id) {
          sendWs(ws, {
            type: 'live:joined',
            stream: summarizeLiveStream(room),
            comments: room.comments,
            viewers: [...room.viewers.values()],
            raisedHands: [...room.raisedHands.values()],
          });
          return;
        }

        room.viewers.set(selfInfo.id, selfInfo);
        const summary = summarizeLiveStream(room);
        sendWs(ws, {
          type: 'live:joined',
          stream: summary,
          comments: room.comments,
          viewers: [...room.viewers.values()],
          raisedHands: [...room.raisedHands.values()],
        });

        // Ask Host (and any active co-hosts) to open WebRTC stream toward this viewer
        broadcastToUser(room.host.id, {
          type: 'live:viewer-joined',
          streamId,
          viewer: selfInfo,
          viewerCount: room.viewers.size,
        });
        broadcastToLiveRoom(
          room,
          {
            type: 'live:viewer-count',
            streamId,
            viewerCount: room.viewers.size,
            viewers: [...room.viewers.values()],
          },
          room.host.id,
        );
        broadcastToAllOnline({ type: 'live:rooms', streams: listLiveStreamSummaries() });
        return;
      }

      if (type === 'live:leave') {
        const streamId = String(msg.streamId || '').trim();
        const room = liveStreams.get(streamId);
        if (!room) return;
        room.viewers.delete(selfInfo.id);
        room.coHostIds.delete(selfInfo.id);
        room.raisedHands.delete(selfInfo.id);
        broadcastToLiveRoom(room, {
          type: 'live:viewer-left',
          streamId,
          viewerId: selfInfo.id,
          viewerCount: room.viewers.size,
          viewers: [...room.viewers.values()],
          coHostIds: [...room.coHostIds],
        });
        broadcastToAllOnline({ type: 'live:rooms', streams: listLiveStreamSummaries() });
        return;
      }

      if (type === 'live:signal') {
        const streamId = String(msg.streamId || '').trim();
        const toUserId = String(msg.toUserId || '').trim();
        const signalType = String(msg.signalType || '');
        const room = liveStreams.get(streamId);
        if (!room || !['offer', 'answer', 'ice'].includes(signalType)) return;
        const senderInRoom = room.host.id === selfInfo.id || room.viewers.has(selfInfo.id);
        const targetInRoom = room.host.id === toUserId || room.viewers.has(toUserId);
        if (!senderInRoom || !targetInRoom) return;

        broadcastToUser(toUserId, {
          type: 'live:signal',
          streamId,
          fromUserId: selfInfo.id,
          signalType,
          payload: msg.payload,
        });
        return;
      }

      if (type === 'live:comment') {
        const streamId = String(msg.streamId || '').trim();
        const text = clean(msg.text, 400);
        const room = liveStreams.get(streamId);
        if (!room || !text) return;
        if (room.host.id !== selfInfo.id && !room.viewers.has(selfInfo.id)) return;
        const comment: LiveComment = {
          id: newId('lc'),
          user: selfInfo,
          text,
          at: new Date().toISOString(),
        };
        room.comments.push(comment);
        if (room.comments.length > 60) room.comments.shift();
        broadcastToLiveRoom(room, {
          type: 'live:comment',
          streamId,
          comment,
        });
        return;
      }

      if (type === 'live:reaction') {
        const streamId = String(msg.streamId || '').trim();
        const emoji = clean(msg.emoji, 12);
        const room = liveStreams.get(streamId);
        if (!room || !emoji) return;
        broadcastToLiveRoom(room, {
          type: 'live:reaction',
          streamId,
          id: newId('lr'),
          userId: selfInfo.id,
          emoji,
        });
        return;
      }

      if (type === 'live:hand-raise') {
        const streamId = String(msg.streamId || '').trim();
        const room = liveStreams.get(streamId);
        if (!room || !room.viewers.has(selfInfo.id)) return;
        const raised = msg.raised !== false;
        if (raised) room.raisedHands.set(selfInfo.id, selfInfo);
        else room.raisedHands.delete(selfInfo.id);

        broadcastToUser(room.host.id, {
          type: 'live:raised-hands',
          streamId,
          raisedHands: [...room.raisedHands.values()],
        });
        return;
      }

      if (type === 'live:admit-guest') {
        const streamId = String(msg.streamId || '').trim();
        const guestId = String(msg.guestId || '').trim();
        const allow = msg.allow !== false;
        const room = liveStreams.get(streamId);
        if (!room || room.host.id !== selfInfo.id || !room.viewers.has(guestId)) return;

        room.raisedHands.delete(guestId);
        if (allow) room.coHostIds.add(guestId);
        else room.coHostIds.delete(guestId);

        broadcastToUser(room.host.id, {
          type: 'live:raised-hands',
          streamId,
          raisedHands: [...room.raisedHands.values()],
        });
        broadcastToLiveRoom(room, {
          type: 'live:cohosts',
          streamId,
          coHostIds: [...room.coHostIds],
          targetUserId: guestId,
          admitted: allow,
        });
        return;
      }

      if (type === 'live:pin-formula') {
        const streamId = String(msg.streamId || '').trim();
        const room = liveStreams.get(streamId);
        if (!room || room.host.id !== selfInfo.id) return;
        const f = msg.formula as Record<string, unknown> | null;
        if (f && typeof f === 'object' && clean(f.title, 100)) {
          room.pinnedFormula = {
            id: typeof f.id === 'string' ? f.id : undefined,
            title: clean(f.title, 100),
            subtitle: clean(f.subtitle, 120) || undefined,
          };
        } else {
          room.pinnedFormula = null;
        }
        broadcastToLiveRoom(room, {
          type: 'live:pinned-formula',
          streamId,
          pinnedFormula: room.pinnedFormula,
        });
        broadcastToAllOnline({ type: 'live:rooms', streams: listLiveStreamSummaries() });
        return;
      }

      if (type === 'live:end') {
        const streamId = String(msg.streamId || '').trim();
        const room = liveStreams.get(streamId);
        if (!room || room.host.id !== selfInfo.id) return;
        await finalizeLiveStream(room);
      }
    });

    ws.on('close', async () => {
      const info = socketToUser.get(ws);
      socketToUser.delete(ws);
      if (!info) return;
      const remaining = unregisterUserSocket(info.id, ws);
      if (remaining === 0) {
        broadcastToAllOnline({ type: 'presence:user', userId: info.id, online: false }, info.id);
        // Clean up any active call where this user was caller or sole connected peer
        for (const call of activeCalls.values()) {
          if (!call.participants.has(info.id)) continue;
          if (call.callerId === info.id || (!call.isGroup && call.acceptedIds.has(info.id))) {
            await finalizeCall(call, 'disconnect', info.id);
          }
        }
        // Clean up any live stream hosted or viewed by this user
        for (const room of liveStreams.values()) {
          if (room.host.id === info.id) {
            await finalizeLiveStream(room);
          } else if (room.viewers.has(info.id)) {
            room.viewers.delete(info.id);
            room.coHostIds.delete(info.id);
            room.raisedHands.delete(info.id);
            broadcastToLiveRoom(room, {
              type: 'live:viewer-left',
              streamId: room.streamId,
              viewerId: info.id,
              viewerCount: room.viewers.size,
              viewers: [...room.viewers.values()],
              coHostIds: [...room.coHostIds],
            });
            broadcastToAllOnline({ type: 'live:rooms', streams: listLiveStreamSummaries() });
          }
        }
      }
    });
  });

  return wss;
}
