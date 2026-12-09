/**
 * Real-time WebSocket + WebRTC engine for «ماسنجر شام»:
 * - Instant chat message/edit/delete/reaction/read/typing push
 * - 1:1 & group WebRTC audio/video calls with adaptive HD bitrate, device switching,
 *   Web Audio mic level detection, pc.getStats() telemetry, reactions & in-call chat
 * - Live Broadcast Rooms («اللايف الحي») with multi-viewer WebRTC streaming, comments,
 *   floating reactions, raised hands / co-host promotion & pinned perfume formulas
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { API_BASE, isStaticHosting } from '../utils/api';
import { getSessionToken, type Message, type PublicUser } from './api';
import type { SessionState } from './session';
import { tx, type Lang } from './ui';

export type CallMode = 'audio' | 'video';
export type LiveBroadcastMode = 'video' | 'audio' | 'chat';
export type VideoQualityPreset = 'hd' | 'balanced' | 'saver';

export interface CallPeerInfo {
  id: string;
  name: string;
  handle: string;
  avatar: string | null;
}

export interface IncomingCallOffer {
  callId: string;
  conversationId: string;
  mode: CallMode;
  caller: CallPeerInfo;
  isGroup: boolean;
  conversationTitle: string;
}

export interface PeerMediaState {
  audioMuted: boolean;
  videoOff: boolean;
  screenSharing: boolean;
}

export interface CallReactionBubble {
  id: string;
  userId: string;
  userName: string;
  emoji: string;
  createdAt: number;
}

export interface CallChatMessage {
  id: string;
  user: CallPeerInfo;
  text: string;
  at: string;
}

export interface ConnectionStatsSnapshot {
  rttMs: number | null;
  kbps: number | null;
  quality: 'excellent' | 'good' | 'fair';
}

export interface ActiveCallState {
  callId: string;
  conversationId: string;
  mode: CallMode;
  direction: 'outgoing' | 'incoming';
  status: 'ringing' | 'connecting' | 'connected';
  isGroup: boolean;
  conversationTitle: string;
  peers: CallPeerInfo[];
  onlinePeersCount: number;
  startedAt: number;
  connectedAt: number | null;
  localStream: MediaStream | null;
  remoteStreams: Record<string, MediaStream>;
  peerMediaState: Record<string, PeerMediaState>;
  audioMuted: boolean;
  videoOff: boolean;
  screenSharing: boolean;
  reactions: CallReactionBubble[];
  chatMessages: CallChatMessage[];
}

export interface LivePinnedFormula {
  id?: string;
  title: string;
  subtitle?: string;
}

export interface LiveStreamSummary {
  streamId: string;
  title: string;
  category: string;
  mode?: LiveBroadcastMode;
  conversationId: string | null;
  host: CallPeerInfo;
  startedAt: string;
  viewerCount: number;
  coHostIds: string[];
  pinnedFormula: LivePinnedFormula | null;
}

export interface LiveStreamComment {
  id: string;
  user: CallPeerInfo;
  text: string;
  at: string;
}

export interface LiveReactionBurst {
  id: string;
  emoji: string;
  xOffset: number;
  createdAt: number;
}

export interface ActiveLiveState {
  streamId: string;
  title: string;
  category: string;
  mode: LiveBroadcastMode;
  conversationId: string | null;
  role: 'host' | 'viewer' | 'cohost';
  host: CallPeerInfo;
  startedAt: string;
  viewerCount: number;
  viewers: CallPeerInfo[];
  coHostIds: string[];
  raisedHands: CallPeerInfo[];
  handRaisedByMe: boolean;
  pinnedFormula: LivePinnedFormula | null;
  localStream: MediaStream | null;
  hostStream: MediaStream | null;
  guestStreams: Record<string, MediaStream>;
  audioMuted: boolean;
  videoOff: boolean;
  screenSharing: boolean;
  comments: LiveStreamComment[];
  reactions: LiveReactionBurst[];
}

export type MessengerWsEvent =
  | { type: 'chat:message'; conversationId: string; message: Message }
  | { type: 'chat:message-edited'; conversationId: string; messageId: string; text: string; editedAt: string }
  | { type: 'chat:message-deleted'; conversationId: string; messageId: string }
  | { type: 'chat:reaction'; conversationId: string; messageId: string; reactions: Record<string, number>; myReaction: string | null }
  | { type: 'chat:pinned'; conversationId: string; pinnedMessage: Message | null }
  | { type: 'chat:read'; conversationId: string; userId: string; lastReadAt: string }
  | { type: 'chat:typing'; conversationId: string; userId: string; name?: string; active: boolean }
  | { type: 'chat:pulse'; conversationId?: string }
  | { type: 'presence:user'; userId: string; online: boolean };

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

const QUALITY_CONFIG: Record<VideoQualityPreset, { width: number; height: number; maxBitrate: number }> = {
  hd: { width: 1920, height: 1080, maxBitrate: 2_400_000 },
  balanced: { width: 1280, height: 720, maxBitrate: 1_100_000 },
  saver: { width: 640, height: 360, maxBitrate: 420_000 },
};

function wsCallUrl(token: string): string {
  const base = API_BASE
    ? API_BASE.replace(/^http/i, 'ws')
    : `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}`;
  return `${base}/ws/messenger-calls?token=${encodeURIComponent(token)}`;
}

function startRingTone(kind: 'incoming' | 'outgoing'): () => void {
  if (typeof window === 'undefined') return () => {};
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return () => {};
  let stopped = false;
  let timer: ReturnType<typeof setInterval> | undefined;
  let ctx: AudioContext | null = null;

  const playPulse = () => {
    if (stopped) return;
    try {
      ctx ||= new Ctx();
      if (ctx.state === 'suspended') void ctx.resume();
      const now = ctx.currentTime;
      const freqs = kind === 'incoming' ? [523.25, 659.25] : [440, 480];
      freqs.forEach((freq, idx) => {
        if (!ctx) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.14);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.045, now + idx * 0.14 + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.36);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.38);
      });
    } catch {
      // Ignore autoplay restriction until user interacts
    }
  };

  playPulse();
  timer = setInterval(playPulse, kind === 'incoming' ? 2200 : 2800);

  return () => {
    stopped = true;
    if (timer) clearInterval(timer);
    if (ctx) {
      ctx.close().catch(() => {});
      ctx = null;
    }
  };
}

export function useMessengerCall(session: SessionState, lang: Lang, toast: (msg: string) => void) {
  const t = tx(lang);
  const [wsReady, setWsReady] = useState(false);
  const [incomingCall, setIncomingCall] = useState<IncomingCallOffer | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCallState | null>(null);
  const [liveRooms, setLiveRooms] = useState<LiveStreamSummary[]>([]);
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>([]);
  const [activeLive, setActiveLive] = useState<ActiveLiveState | null>(null);
  const [videoQuality, setVideoQualityState] = useState<VideoQualityPreset>('balanced');
  const [connStats, setConnStats] = useState<ConnectionStatsSnapshot>({
    rttMs: null,
    kbps: null,
    quality: 'excellent',
  });
  const [localAudioLevel, setLocalAudioLevel] = useState(0);
  const [devices, setDevices] = useState<{ cameras: MediaDeviceInfo[]; mics: MediaDeviceInfo[] }>({
    cameras: [],
    mics: [],
  });
  const [selectedCameraId, setSelectedCameraId] = useState('');
  const [selectedMicId, setSelectedMicId] = useState('');

  const wsRef = useRef<WebSocket | null>(null);
  const activeCallRef = useRef<ActiveCallState | null>(null);
  const activeLiveRef = useRef<ActiveLiveState | null>(null);
  const incomingRef = useRef<IncomingCallOffer | null>(null);
  const qualityRef = useRef<VideoQualityPreset>(videoQuality);
  const chatListenersRef = useRef<Set<(ev: MessengerWsEvent) => void>>(new Set());

  const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());

  const livePcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const livePendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());

  const cameraTrackRef = useRef<MediaStreamTrack | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const stopRingRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    activeCallRef.current = activeCall;
  }, [activeCall]);

  useEffect(() => {
    activeLiveRef.current = activeLive;
  }, [activeLive]);

  useEffect(() => {
    incomingRef.current = incomingCall;
  }, [incomingCall]);

  useEffect(() => {
    qualityRef.current = videoQuality;
  }, [videoQuality]);

  const subscribeChatEvent = useCallback((listener: (ev: MessengerWsEvent) => void) => {
    chatListenersRef.current.add(listener);
    return () => {
      chatListenersRef.current.delete(listener);
    };
  }, []);

  const refreshDevices = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const cameras = list.filter((d) => d.kind === 'videoinput');
      const mics = list.filter((d) => d.kind === 'audioinput');
      setDevices({ cameras, mics });
      if (!selectedCameraId && cameras[0]) setSelectedCameraId(cameras[0].deviceId);
      if (!selectedMicId && mics[0]) setSelectedMicId(mics[0].deviceId);
    } catch {
      // Ignore permission state
    }
  }, [selectedCameraId, selectedMicId]);

  const stopRing = useCallback(() => {
    if (stopRingRef.current) {
      stopRingRef.current();
      stopRingRef.current = null;
    }
  }, []);

  const cleanupCallMedia = useCallback(() => {
    stopRing();
    for (const pc of pcsRef.current.values()) {
      try {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.onconnectionstatechange = null;
        pc.close();
      } catch {}
    }
    pcsRef.current.clear();
    pendingIceRef.current.clear();

    const cur = activeCallRef.current;
    cur?.localStream?.getTracks().forEach((tr) => {
      try {
        tr.stop();
      } catch {}
    });
    cameraTrackRef.current?.stop();
    cameraTrackRef.current = null;
    screenStreamRef.current?.getTracks().forEach((tr) => {
      try {
        tr.stop();
      } catch {}
    });
    screenStreamRef.current = null;
  }, [stopRing]);

  const cleanupLiveMedia = useCallback(() => {
    for (const pc of livePcsRef.current.values()) {
      try {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.close();
      } catch {}
    }
    livePcsRef.current.clear();
    livePendingIceRef.current.clear();

    const cur = activeLiveRef.current;
    cur?.localStream?.getTracks().forEach((tr) => {
      try {
        tr.stop();
      } catch {}
    });
    if (cur && !activeCallRef.current) {
      cameraTrackRef.current?.stop();
      cameraTrackRef.current = null;
      screenStreamRef.current?.getTracks().forEach((tr) => {
        try {
          tr.stop();
        } catch {}
      });
      screenStreamRef.current = null;
    }
  }, []);

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }, []);

  const sendTypingWs = useCallback(
    (conversationId: string, active = true) => {
      sendWs({ type: 'chat:typing', conversationId, active });
    },
    [sendWs],
  );

  // Measure real-time mic RMS energy via Web Audio AnalyserNode while active call or live host/cohost stream runs
  const monitoredStream =
    activeCall?.localStream ||
    (activeLive && activeLive.role !== 'viewer' ? activeLive.localStream : null);

  useEffect(() => {
    if (!monitoredStream || typeof window === 'undefined') {
      setLocalAudioLevel(0);
      return;
    }
    const audioTrack = monitoredStream.getAudioTracks()[0];
    if (!audioTrack || audioTrack.readyState !== 'live') {
      setLocalAudioLevel(0);
      return;
    }
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;

    let ctx: AudioContext | null = null;
    let raf = 0;
    try {
      ctx = new Ctx();
      const source = ctx.createMediaStreamSource(new MediaStream([audioTrack]));
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      let lastTick = 0;
      const sample = (ts: number) => {
        if (ts - lastTick > 110) {
          lastTick = ts;
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i += 1) sum += data[i];
          const avg = sum / Math.max(1, data.length);
          setLocalAudioLevel(Math.min(100, Math.round((avg / 110) * 100)));
        }
        raf = requestAnimationFrame(sample);
      };
      raf = requestAnimationFrame(sample);
    } catch {
      setLocalAudioLevel(0);
    }

    return () => {
      if (raf) cancelAnimationFrame(raf);
      if (ctx) ctx.close().catch(() => {});
    };
  }, [monitoredStream]);

  // Sample real WebRTC pc.getStats() telemetry every 2.5 seconds during an active call or live session
  useEffect(() => {
    if (!activeCall && !activeLive) {
      setConnStats({ rttMs: null, kbps: null, quality: 'excellent' });
      return;
    }
    let lastBytes = 0;
    let lastTs = 0;

    const id = setInterval(async () => {
      const pc = [...pcsRef.current.values(), ...livePcsRef.current.values()].find(
        (p) => p.connectionState === 'connected' || p.iceConnectionState === 'connected',
      );
      if (!pc?.getStats) return;
      try {
        const stats = await pc.getStats();
        let rttMs: number | null = null;
        let bytes = 0;
        let ts = Date.now();
        stats.forEach((report) => {
          if (report.type === 'candidate-pair' && report.state === 'succeeded' && typeof report.currentRoundTripTime === 'number') {
            rttMs = Math.round(report.currentRoundTripTime * 1000);
          }
          if ((report.type === 'outbound-rtp' || report.type === 'inbound-rtp') && !report.isRemote) {
            const b = Number(report.bytesSent ?? report.bytesReceived ?? 0);
            if (b > bytes) {
              bytes = b;
              ts = Number(report.timestamp || ts);
            }
          }
        });
        let kbps: number | null = null;
        if (lastTs && ts > lastTs && bytes >= lastBytes) {
          kbps = Math.round(((bytes - lastBytes) * 8) / ((ts - lastTs) / 1000) / 1000);
        }
        lastBytes = bytes;
        lastTs = ts;
        const quality: ConnectionStatsSnapshot['quality'] =
          rttMs === null || rttMs < 140 ? 'excellent' : rttMs < 320 ? 'good' : 'fair';
        setConnStats({ rttMs, kbps, quality });
      } catch {
        // Ignore transient getStats error
      }
    }, 2500);

    return () => clearInterval(id);
  }, [Boolean(activeCall), Boolean(activeLive)]);

  const applyQualityToPeers = useCallback(async (preset: VideoQualityPreset) => {
    const cfg = QUALITY_CONFIG[preset];
    if (cameraTrackRef.current?.applyConstraints) {
      await cameraTrackRef.current
        .applyConstraints({ width: { ideal: cfg.width }, height: { ideal: cfg.height } })
        .catch(() => {});
    }
    const allPcs = [...pcsRef.current.values(), ...livePcsRef.current.values()];
    for (const pc of allPcs) {
      for (const sender of pc.getSenders()) {
        if (sender.track?.kind !== 'video') continue;
        try {
          const params = sender.getParameters();
          if (!params.encodings || params.encodings.length === 0) {
            params.encodings = [{}];
          }
          params.encodings[0].maxBitrate = cfg.maxBitrate;
          await sender.setParameters(params);
        } catch {
          // Some browsers restrict setParameters before negotiation completes
        }
      }
    }
  }, []);

  const setVideoQuality = useCallback(
    async (preset: VideoQualityPreset) => {
      setVideoQualityState(preset);
      qualityRef.current = preset;
      await applyQualityToPeers(preset);
    },
    [applyQualityToPeers],
  );

  const createPeerConnection = useCallback(
    (callId: string, peerId: string): RTCPeerConnection => {
      const existing = pcsRef.current.get(peerId);
      if (existing) {
        try {
          existing.close();
        } catch {}
      }

      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      pcsRef.current.set(peerId, pc);

      const localStream = activeCallRef.current?.localStream;
      if (localStream) {
        for (const track of localStream.getTracks()) {
          pc.addTrack(track, localStream);
        }
      }

      pc.onicecandidate = (e) => {
        if (e.candidate) {
          sendWs({
            type: 'call:signal',
            callId,
            toUserId: peerId,
            signalType: 'ice',
            payload: e.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (e) => {
        const stream = e.streams[0] || new MediaStream([e.track]);
        setActiveCall((prev) => {
          if (!prev || prev.callId !== callId) return prev;
          return {
            ...prev,
            status: 'connected',
            connectedAt: prev.connectedAt || Date.now(),
            remoteStreams: { ...prev.remoteStreams, [peerId]: stream },
          };
        });
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          stopRing();
          void applyQualityToPeers(qualityRef.current);
          setActiveCall((prev) =>
            prev && prev.callId === callId
              ? { ...prev, status: 'connected', connectedAt: prev.connectedAt || Date.now() }
              : prev,
          );
        }
      };

      return pc;
    },
    [applyQualityToPeers, sendWs, stopRing],
  );

  const createLivePeerConnection = useCallback(
    (streamId: string, peerId: string, roleForStream: 'host' | 'viewer' | 'cohost'): RTCPeerConnection => {
      const existing = livePcsRef.current.get(peerId);
      if (existing) {
        try {
          existing.close();
        } catch {}
      }

      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      livePcsRef.current.set(peerId, pc);

      const localStream = activeLiveRef.current?.localStream;
      if (localStream && (roleForStream === 'host' || roleForStream === 'cohost')) {
        for (const track of localStream.getTracks()) {
          pc.addTrack(track, localStream);
        }
      }

      pc.onicecandidate = (e) => {
        if (e.candidate) {
          sendWs({
            type: 'live:signal',
            streamId,
            toUserId: peerId,
            signalType: 'ice',
            payload: e.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (e) => {
        const stream = e.streams[0] || new MediaStream([e.track]);
        setActiveLive((prev) => {
          if (!prev || prev.streamId !== streamId) return prev;
          if (peerId === prev.host.id) {
            return { ...prev, hostStream: stream };
          }
          return { ...prev, guestStreams: { ...prev.guestStreams, [peerId]: stream } };
        });
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          void applyQualityToPeers(qualityRef.current);
        }
      };

      return pc;
    },
    [applyQualityToPeers, sendWs],
  );

  const acquireLocalStream = useCallback(
    async (mode: CallMode): Promise<{ stream: MediaStream; videoEnabled: boolean }> => {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('NO_MEDIA_DEVICES');
      }
      const q = QUALITY_CONFIG[qualityRef.current];
      const audioConstraints: MediaTrackConstraints = {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        ...(selectedMicId ? { deviceId: { exact: selectedMicId } } : {}),
      };
      if (mode === 'video') {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: audioConstraints,
            video: {
              width: { ideal: q.width },
              height: { ideal: q.height },
              ...(selectedCameraId ? { deviceId: { exact: selectedCameraId } } : { facingMode: 'user' }),
            },
          });
          cameraTrackRef.current = stream.getVideoTracks()[0] || null;
          void refreshDevices();
          return { stream, videoEnabled: true };
        } catch {
          const audioOnly = await navigator.mediaDevices.getUserMedia({
            audio: audioConstraints,
            video: false,
          });
          toast(t('تعذر فتح الكاميرا — تم المتابعة بالصوت فقط', 'Camera unavailable — continuing with audio'));
          void refreshDevices();
          return { stream: audioOnly, videoEnabled: false };
        }
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: audioConstraints,
        video: false,
      });
      void refreshDevices();
      return { stream, videoEnabled: false };
    },
    [refreshDevices, selectedCameraId, selectedMicId, t, toast],
  );

  // Connect WebSocket whenever community member is signed in
  useEffect(() => {
    if (session.status !== 'member' || isStaticHosting) {
      setWsReady(false);
      return;
    }
    const token = getSessionToken();
    if (!token) return;

    let closedByEffect = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    let pingTimer: ReturnType<typeof setInterval> | undefined;
    let attempt = 0;

    const connect = () => {
      if (closedByEffect) return;
      const ws = new WebSocket(wsCallUrl(token));
      wsRef.current = ws;

      ws.onopen = () => {
        attempt = 0;
        setWsReady(true);
        ws.send(JSON.stringify({ type: 'live:list' }));
        pingTimer = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'presence:ping' }));
          }
        }, 25_000);
      };

      ws.onmessage = async (event) => {
        let msg: Record<string, any>;
        try {
          msg = JSON.parse(String(event.data || '{}')) as Record<string, any>;
        } catch {
          return;
        }

        const type = String(msg.type || '');

        if (type === 'ready') {
          if (Array.isArray(msg.liveStreams)) {
            setLiveRooms(msg.liveStreams as LiveStreamSummary[]);
          }
          if (Array.isArray(msg.onlineUserIds)) {
            setOnlineUserIds(msg.onlineUserIds.map(String));
          }
          return;
        }

        if (type === 'presence:user') {
          const uid = String(msg.userId || '');
          const isOnline = Boolean(msg.online);
          if (uid) {
            setOnlineUserIds((prev) =>
              isOnline ? (prev.includes(uid) ? prev : [...prev, uid]) : prev.filter((id) => id !== uid),
            );
            const ev = { type: 'presence:user', userId: uid, online: isOnline } as MessengerWsEvent;
            for (const listener of chatListenersRef.current) {
              try {
                listener(ev);
              } catch {}
            }
          }
          return;
        }

        // Dispatch chat real-time events to subscribed Messenger / Dock views
        if (type.startsWith('chat:')) {
          const ev = msg as unknown as MessengerWsEvent;
          for (const listener of chatListenersRef.current) {
            try {
              listener(ev);
            } catch {}
          }
          return;
        }

        /* -------------------------- 1:1 / group call handlers -------------------------- */
        if (type === 'call:incoming') {
          if (activeCallRef.current) {
            ws.send(JSON.stringify({ type: 'call:decline', callId: msg.callId }));
            return;
          }
          setIncomingCall({
            callId: String(msg.callId),
            conversationId: String(msg.conversationId),
            mode: msg.mode === 'video' ? 'video' : 'audio',
            caller: msg.caller as CallPeerInfo,
            isGroup: Boolean(msg.isGroup),
            conversationTitle: String(msg.conversationTitle || ''),
          });
          stopRing();
          stopRingRef.current = startRingTone('incoming');
          return;
        }

        if (type === 'call:dismiss') {
          if (incomingRef.current?.callId === msg.callId) {
            stopRing();
            setIncomingCall(null);
          }
          return;
        }

        if (type === 'call:created') {
          const onlineCount = Array.isArray(msg.onlinePeerIds) ? msg.onlinePeerIds.length : 0;
          setActiveCall((prev) =>
            prev && prev.conversationId === msg.conversationId
              ? {
                  ...prev,
                  callId: String(msg.callId),
                  peers: Array.isArray(msg.peers) ? (msg.peers as CallPeerInfo[]) : prev.peers,
                  onlinePeersCount: onlineCount,
                }
              : prev,
          );
          if (onlineCount === 0) {
            toast(t('الطرف الآخر غير متصل الآن — بانتظار دخوله', 'Peer is currently offline — waiting to join'));
          }
          return;
        }

        if (type === 'call:accepted') {
          const cur = activeCallRef.current;
          const peer = msg.peer as CallPeerInfo | undefined;
          if (!cur || cur.callId !== msg.callId || !peer) return;
          stopRing();
          setActiveCall((prev) =>
            prev
              ? {
                  ...prev,
                  status: 'connecting',
                  connectedAt: prev.connectedAt || Date.now(),
                  peers: prev.peers.some((p) => p.id === peer.id) ? prev.peers : [...prev.peers, peer],
                }
              : prev,
          );
          try {
            const pc = createPeerConnection(cur.callId, peer.id);
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            ws.send(
              JSON.stringify({
                type: 'call:signal',
                callId: cur.callId,
                toUserId: peer.id,
                signalType: 'offer',
                payload: offer,
              }),
            );
          } catch (err) {
            console.error('[messenger-call] offer failed:', err);
          }
          return;
        }

        if (type === 'call:signal') {
          const cur = activeCallRef.current;
          const fromUserId = String(msg.fromUserId || '');
          const signalType = String(msg.signalType || '');
          if (!cur || cur.callId !== msg.callId || !fromUserId) return;

          if (signalType === 'offer') {
            try {
              const pc = pcsRef.current.get(fromUserId) || createPeerConnection(cur.callId, fromUserId);
              await pc.setRemoteDescription(new RTCSessionDescription(msg.payload));
              const queued = pendingIceRef.current.get(fromUserId) || [];
              pendingIceRef.current.delete(fromUserId);
              for (const cand of queued) {
                await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
              }
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              ws.send(
                JSON.stringify({
                  type: 'call:signal',
                  callId: cur.callId,
                  toUserId: fromUserId,
                  signalType: 'answer',
                  payload: answer,
                }),
              );
            } catch (err) {
              console.error('[messenger-call] answer failed:', err);
            }
          } else if (signalType === 'answer') {
            const pc = pcsRef.current.get(fromUserId);
            if (!pc) return;
            try {
              await pc.setRemoteDescription(new RTCSessionDescription(msg.payload));
              const queued = pendingIceRef.current.get(fromUserId) || [];
              pendingIceRef.current.delete(fromUserId);
              for (const cand of queued) {
                await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
              }
            } catch (err) {
              console.error('[messenger-call] remote answer failed:', err);
            }
          } else if (signalType === 'ice') {
            const pc = pcsRef.current.get(fromUserId);
            if (pc && pc.remoteDescription) {
              await pc.addIceCandidate(new RTCIceCandidate(msg.payload)).catch(() => {});
            } else {
              const list = pendingIceRef.current.get(fromUserId) || [];
              list.push(msg.payload);
              pendingIceRef.current.set(fromUserId, list);
            }
          }
          return;
        }

        if (type === 'call:media-state') {
          const cur = activeCallRef.current;
          if (!cur || cur.callId !== msg.callId) return;
          const uid = String(msg.userId || '');
          setActiveCall((prev) =>
            prev
              ? {
                  ...prev,
                  peerMediaState: {
                    ...prev.peerMediaState,
                    [uid]: {
                      audioMuted: Boolean(msg.audioMuted),
                      videoOff: Boolean(msg.videoOff),
                      screenSharing: Boolean(msg.screenSharing),
                    },
                  },
                }
              : prev,
          );
          return;
        }

        if (type === 'call:reaction') {
          const cur = activeCallRef.current;
          if (!cur || cur.callId !== msg.callId) return;
          const bubble: CallReactionBubble = {
            id: String(msg.id || Date.now()),
            userId: String(msg.userId || ''),
            userName: String(msg.userName || ''),
            emoji: String(msg.emoji || '✨'),
            createdAt: Date.now(),
          };
          setActiveCall((prev) =>
            prev
              ? { ...prev, reactions: [...prev.reactions.slice(-14), bubble] }
              : prev,
          );
          return;
        }

        if (type === 'call:chat') {
          const cur = activeCallRef.current;
          if (!cur || cur.callId !== msg.callId) return;
          const entry: CallChatMessage = {
            id: String(msg.id || Date.now()),
            user: msg.user as CallPeerInfo,
            text: String(msg.text || ''),
            at: String(msg.at || new Date().toISOString()),
          };
          setActiveCall((prev) =>
            prev
              ? { ...prev, chatMessages: [...prev.chatMessages.slice(-40), entry] }
              : prev,
          );
          return;
        }

        if (type === 'call:ended') {
          if (incomingRef.current?.callId === msg.callId) {
            stopRing();
            setIncomingCall(null);
          }
          if (activeCallRef.current?.callId === msg.callId) {
            cleanupCallMedia();
            setActiveCall(null);
            const reason = String(msg.reason || 'hangup');
            const sec = Number(msg.durationSec || 0);
            if (reason === 'declined') {
              toast(t('تم رفض المكالمة', 'Call declined'));
            } else if (reason === 'missed') {
              toast(t('لم يتم الرد على المكالمة', 'Call unanswered'));
            } else if (sec > 0) {
              toast(t(`انتهت المكالمة (${sec} ث)`, `Call ended (${sec}s)`));
            } else {
              toast(t('انتهت المكالمة', 'Call ended'));
            }
          }
          return;
        }

        if (type === 'call:error') {
          cleanupCallMedia();
          setActiveCall(null);
          toast(
            msg.code === 'BLOCKED'
              ? t('لا يمكن الاتصال بهذا الحساب', 'Cannot call this account')
              : t('تعذر بدء المكالمة الآن', 'Unable to place call right now'),
          );
          return;
        }

        /* -------------------------- Live Broadcast handlers («اللايف الحي») -------------------------- */
        if (type === 'live:rooms') {
          setLiveRooms(Array.isArray(msg.streams) ? (msg.streams as LiveStreamSummary[]) : []);
          return;
        }

        if (type === 'live:started') {
          const stream = msg.stream as LiveStreamSummary | undefined;
          if (stream?.host?.name) {
            toast(t(`🔴 بدأ ${stream.host.name} بثاً حياً: ${stream.title}`, `🔴 ${stream.host.name} went LIVE: ${stream.title}`));
          }
          return;
        }

        if (type === 'live:created') {
          const stream = msg.stream as LiveStreamSummary;
          setActiveLive((prev) =>
            prev && prev.role === 'host'
              ? {
                  ...prev,
                  streamId: stream.streamId,
                  title: stream.title,
                  category: stream.category,
                  mode: stream.mode || prev.mode,
                  startedAt: stream.startedAt,
                  host: stream.host,
                  pinnedFormula: stream.pinnedFormula,
                }
              : prev,
          );
          return;
        }

        if (type === 'live:joined') {
          const stream = msg.stream as LiveStreamSummary;
          setActiveLive((prev) =>
            prev
              ? {
                  ...prev,
                  streamId: stream.streamId,
                  title: stream.title,
                  category: stream.category,
                  mode: stream.mode || prev.mode || 'video',
                  host: stream.host,
                  startedAt: stream.startedAt,
                  viewerCount: stream.viewerCount,
                  viewers: Array.isArray(msg.viewers) ? (msg.viewers as CallPeerInfo[]) : [],
                  coHostIds: stream.coHostIds || [],
                  raisedHands: Array.isArray(msg.raisedHands) ? (msg.raisedHands as CallPeerInfo[]) : [],
                  pinnedFormula: stream.pinnedFormula,
                  comments: Array.isArray(msg.comments) ? (msg.comments as LiveStreamComment[]) : [],
                }
              : prev,
          );
          return;
        }

        if (type === 'live:viewer-joined') {
          const cur = activeLiveRef.current;
          const viewer = msg.viewer as CallPeerInfo | undefined;
          if (!cur || cur.streamId !== msg.streamId || !viewer) return;
          setActiveLive((prev) =>
            prev
              ? {
                  ...prev,
                  viewerCount: Number(msg.viewerCount || prev.viewerCount),
                  viewers: prev.viewers.some((v) => v.id === viewer.id) ? prev.viewers : [...prev.viewers, viewer],
                }
              : prev,
          );
          if ((cur.role === 'host' || cur.role === 'cohost') && cur.localStream) {
            try {
              const pc = createLivePeerConnection(cur.streamId, viewer.id, cur.role);
              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);
              ws.send(
                JSON.stringify({
                  type: 'live:signal',
                  streamId: cur.streamId,
                  toUserId: viewer.id,
                  signalType: 'offer',
                  payload: offer,
                }),
              );
            } catch (err) {
              console.error('[live-stream] host offer failed:', err);
            }
          }
          return;
        }

        if (type === 'live:viewer-count') {
          setActiveLive((prev) =>
            prev && prev.streamId === msg.streamId
              ? {
                  ...prev,
                  viewerCount: Number(msg.viewerCount || 0),
                  viewers: Array.isArray(msg.viewers) ? (msg.viewers as CallPeerInfo[]) : prev.viewers,
                }
              : prev,
          );
          return;
        }

        if (type === 'live:viewer-left') {
          const vid = String(msg.viewerId || '');
          const pc = livePcsRef.current.get(vid);
          if (pc) {
            try {
              pc.close();
            } catch {}
            livePcsRef.current.delete(vid);
          }
          setActiveLive((prev) => {
            if (!prev || prev.streamId !== msg.streamId) return prev;
            const nextGuests = { ...prev.guestStreams };
            delete nextGuests[vid];
            return {
              ...prev,
              viewerCount: Number(msg.viewerCount || 0),
              viewers: Array.isArray(msg.viewers) ? (msg.viewers as CallPeerInfo[]) : prev.viewers,
              coHostIds: Array.isArray(msg.coHostIds) ? (msg.coHostIds as string[]) : prev.coHostIds,
              guestStreams: nextGuests,
            };
          });
          return;
        }

        if (type === 'live:signal') {
          const cur = activeLiveRef.current;
          const fromUserId = String(msg.fromUserId || '');
          const signalType = String(msg.signalType || '');
          if (!cur || cur.streamId !== msg.streamId || !fromUserId) return;

          if (signalType === 'offer') {
            try {
              const pc = livePcsRef.current.get(fromUserId) || createLivePeerConnection(cur.streamId, fromUserId, cur.role);
              await pc.setRemoteDescription(new RTCSessionDescription(msg.payload));
              const queued = livePendingIceRef.current.get(fromUserId) || [];
              livePendingIceRef.current.delete(fromUserId);
              for (const cand of queued) {
                await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
              }
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              ws.send(
                JSON.stringify({
                  type: 'live:signal',
                  streamId: cur.streamId,
                  toUserId: fromUserId,
                  signalType: 'answer',
                  payload: answer,
                }),
              );
            } catch (err) {
              console.error('[live-stream] viewer answer failed:', err);
            }
          } else if (signalType === 'answer') {
            const pc = livePcsRef.current.get(fromUserId);
            if (!pc) return;
            try {
              await pc.setRemoteDescription(new RTCSessionDescription(msg.payload));
              const queued = livePendingIceRef.current.get(fromUserId) || [];
              livePendingIceRef.current.delete(fromUserId);
              for (const cand of queued) {
                await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
              }
            } catch (err) {
              console.error('[live-stream] answer apply failed:', err);
            }
          } else if (signalType === 'ice') {
            const pc = livePcsRef.current.get(fromUserId);
            if (pc && pc.remoteDescription) {
              await pc.addIceCandidate(new RTCIceCandidate(msg.payload)).catch(() => {});
            } else {
              const list = livePendingIceRef.current.get(fromUserId) || [];
              list.push(msg.payload);
              livePendingIceRef.current.set(fromUserId, list);
            }
          }
          return;
        }

        if (type === 'live:comment') {
          const comment = msg.comment as LiveStreamComment | undefined;
          if (!comment) return;
          setActiveLive((prev) =>
            prev && prev.streamId === msg.streamId
              ? { ...prev, comments: [...prev.comments.slice(-59), comment] }
              : prev,
          );
          return;
        }

        if (type === 'live:reaction') {
          const burst: LiveReactionBurst = {
            id: String(msg.id || Date.now()),
            emoji: String(msg.emoji || '❤️'),
            xOffset: Math.round(12 + Math.random() * 76),
            createdAt: Date.now(),
          };
          setActiveLive((prev) =>
            prev && prev.streamId === msg.streamId
              ? { ...prev, reactions: [...prev.reactions.slice(-18), burst] }
              : prev,
          );
          return;
        }

        if (type === 'live:raised-hands') {
          setActiveLive((prev) =>
            prev && prev.streamId === msg.streamId
              ? { ...prev, raisedHands: Array.isArray(msg.raisedHands) ? (msg.raisedHands as CallPeerInfo[]) : [] }
              : prev,
          );
          return;
        }

        if (type === 'live:cohosts') {
          const cur = activeLiveRef.current;
          if (!cur || cur.streamId !== msg.streamId) return;
          const myId = session.me?.id;
          const nextCoHosts = Array.isArray(msg.coHostIds) ? (msg.coHostIds as string[]) : [];
          const iAmCohost = Boolean(myId && nextCoHosts.includes(myId));

          if (msg.targetUserId === myId) {
            if (msg.admitted) {
              toast(t('تمت دعوتك كمتحدث مباشر في البث!', 'You have been admitted as a live co-host!'));
              try {
                const { stream } = await acquireLocalStream('audio');
                const pc = livePcsRef.current.get(cur.host.id) || createLivePeerConnection(cur.streamId, cur.host.id, 'cohost');
                for (const track of stream.getTracks()) {
                  pc.addTrack(track, stream);
                }
                const offer = await pc.createOffer();
                await pc.setLocalDescription(offer);
                ws.send(
                  JSON.stringify({
                    type: 'live:signal',
                    streamId: cur.streamId,
                    toUserId: cur.host.id,
                    signalType: 'offer',
                    payload: offer,
                  }),
                );
                setActiveLive((prev) =>
                  prev
                    ? { ...prev, role: 'cohost', localStream: stream, handRaisedByMe: false, coHostIds: nextCoHosts }
                    : prev,
                );
                return;
              } catch {
                toast(t('اسمح بالميكروفون للمشاركة في المداخلة', 'Allow microphone access to join on stage'));
              }
            } else {
              cur.localStream?.getTracks().forEach((tr) => tr.stop());
              setActiveLive((prev) =>
                prev
                  ? { ...prev, role: 'viewer', localStream: null, handRaisedByMe: false, coHostIds: nextCoHosts }
                  : prev,
              );
              return;
            }
          }

          setActiveLive((prev) =>
            prev
              ? {
                  ...prev,
                  role: prev.role === 'host' ? 'host' : iAmCohost ? 'cohost' : 'viewer',
                  coHostIds: nextCoHosts,
                }
              : prev,
          );
          return;
        }

        if (type === 'live:pinned-formula') {
          setActiveLive((prev) =>
            prev && prev.streamId === msg.streamId
              ? { ...prev, pinnedFormula: (msg.pinnedFormula as LivePinnedFormula | null) || null }
              : prev,
          );
          return;
        }

        if (type === 'live:ended') {
          if (activeLiveRef.current?.streamId === msg.streamId) {
            cleanupLiveMedia();
            setActiveLive(null);
            toast(t('انتهى البث المباشر', 'Live broadcast has ended'));
          }
        }
      };

      ws.onclose = () => {
        setWsReady(false);
        if (pingTimer) clearInterval(pingTimer);
        if (!closedByEffect) {
          attempt += 1;
          const delay = Math.min(10_000, 1200 * attempt);
          reconnectTimer = setTimeout(connect, delay);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      closedByEffect = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (pingTimer) clearInterval(pingTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setWsReady(false);
    };
  }, [session.status, session.me?.id, acquireLocalStream, cleanupCallMedia, cleanupLiveMedia, createLivePeerConnection, createPeerConnection, stopRing, t, toast]);

  useEffect(() => () => {
    cleanupCallMedia();
    cleanupLiveMedia();
  }, [cleanupCallMedia, cleanupLiveMedia]);

  /* ------------------------------ Device switching ------------------------------ */
  const switchMediaDevice = useCallback(
    async (kind: 'video' | 'audio', deviceId: string) => {
      if (kind === 'video') setSelectedCameraId(deviceId);
      else setSelectedMicId(deviceId);

      const stream = activeCallRef.current?.localStream || activeLiveRef.current?.localStream;
      if (!stream || !navigator.mediaDevices?.getUserMedia) return;

      try {
        const nextStream = await navigator.mediaDevices.getUserMedia(
          kind === 'video'
            ? { video: { deviceId: { exact: deviceId }, width: { ideal: QUALITY_CONFIG[qualityRef.current].width }, height: { ideal: QUALITY_CONFIG[qualityRef.current].height } } }
            : { audio: { deviceId: { exact: deviceId }, echoCancellation: true, noiseSuppression: true, autoGainControl: true } },
        );
        const newTrack = kind === 'video' ? nextStream.getVideoTracks()[0] : nextStream.getAudioTracks()[0];
        if (!newTrack) return;

        const oldTracks = kind === 'video' ? stream.getVideoTracks() : stream.getAudioTracks();
        for (const old of oldTracks) {
          stream.removeTrack(old);
          old.stop();
        }
        stream.addTrack(newTrack);
        if (kind === 'video') cameraTrackRef.current = newTrack;

        for (const pc of [...pcsRef.current.values(), ...livePcsRef.current.values()]) {
          const sender = pc.getSenders().find((s) => s.track?.kind === kind);
          if (sender) await sender.replaceTrack(newTrack);
        }
      } catch {
        toast(t('تعذر التبديل لهذا الجهاز الآن', 'Unable to switch device right now'));
      }
    },
    [t, toast],
  );

  /* ------------------------------ Call actions ------------------------------ */
  const startCall = useCallback(
    async (
      conversationId: string,
      mode: CallMode,
      peerPreview?: PublicUser | null,
      meta?: { isGroup?: boolean; title?: string },
    ) => {
      if (activeCallRef.current) {
        toast(t('لديك مكالمة جارية بالفعل', 'You already have an active call'));
        return;
      }
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
        toast(t('جاري الاتصال بخادم المكالمات المباشرة، حاول خلال ثوانٍ', 'Connecting to real-time server, try again in a second'));
        return;
      }

      try {
        const { stream, videoEnabled } = await acquireLocalStream(mode);
        const tempId = `pending_${Date.now()}`;
        const initialPeers: CallPeerInfo[] = peerPreview
          ? [{ id: peerPreview.id, name: peerPreview.name, handle: peerPreview.handle, avatar: peerPreview.avatar }]
          : [];

        setActiveCall({
          callId: tempId,
          conversationId,
          mode,
          direction: 'outgoing',
          status: 'ringing',
          isGroup: Boolean(meta?.isGroup),
          conversationTitle: meta?.title || '',
          peers: initialPeers,
          onlinePeersCount: 1,
          startedAt: Date.now(),
          connectedAt: null,
          localStream: stream,
          remoteStreams: {},
          peerMediaState: {},
          audioMuted: false,
          videoOff: !videoEnabled,
          screenSharing: false,
          reactions: [],
          chatMessages: [],
        });

        stopRing();
        stopRingRef.current = startRingTone('outgoing');

        sendWs({ type: 'call:start', conversationId, mode });
      } catch {
        toast(t('يرجى السماح بالوصول للميكروفون لإجراء المكالمة', 'Please allow microphone access to start a live call'));
      }
    },
    [acquireLocalStream, sendWs, stopRing, t, toast],
  );

  const acceptIncomingCall = useCallback(
    async (overrideMode?: CallMode) => {
      const offer = incomingRef.current;
      if (!offer) return;
      const mode = overrideMode || offer.mode;
      stopRing();

      try {
        const { stream, videoEnabled } = await acquireLocalStream(mode);
        setIncomingCall(null);
        setActiveCall({
          callId: offer.callId,
          conversationId: offer.conversationId,
          mode,
          direction: 'incoming',
          status: 'connecting',
          isGroup: offer.isGroup,
          conversationTitle: offer.conversationTitle,
          peers: [offer.caller],
          onlinePeersCount: 1,
          startedAt: Date.now(),
          connectedAt: Date.now(),
          localStream: stream,
          remoteStreams: {},
          peerMediaState: {},
          audioMuted: false,
          videoOff: !videoEnabled,
          screenSharing: false,
          reactions: [],
          chatMessages: [],
        });

        sendWs({ type: 'call:accept', callId: offer.callId, mode });
      } catch {
        toast(t('تعذر الوصول للميكروفون للرد على المكالمة', 'Microphone access is required to answer'));
      }
    },
    [acquireLocalStream, sendWs, stopRing, t, toast],
  );

  const declineIncomingCall = useCallback(() => {
    const offer = incomingRef.current;
    if (!offer) return;
    stopRing();
    setIncomingCall(null);
    sendWs({ type: 'call:decline', callId: offer.callId });
  }, [sendWs, stopRing]);

  const endCall = useCallback(() => {
    const cur = activeCallRef.current;
    if (!cur) return;
    sendWs({ type: 'call:end', callId: cur.callId });
    cleanupCallMedia();
    setActiveCall(null);
  }, [cleanupCallMedia, sendWs]);

  const syncMediaState = useCallback(
    (audioMuted: boolean, videoOff: boolean, screenSharing: boolean) => {
      const cur = activeCallRef.current;
      if (!cur) return;
      sendWs({
        type: 'call:media-state',
        callId: cur.callId,
        audioMuted,
        videoOff,
        screenSharing,
      });
    },
    [sendWs],
  );

  const toggleMute = useCallback(() => {
    const cur = activeCallRef.current;
    if (!cur?.localStream) return;
    const nextMuted = !cur.audioMuted;
    cur.localStream.getAudioTracks().forEach((tr) => {
      tr.enabled = !nextMuted;
    });
    setActiveCall((prev) => (prev ? { ...prev, audioMuted: nextMuted } : prev));
    syncMediaState(nextMuted, cur.videoOff, cur.screenSharing);
  }, [syncMediaState]);

  const toggleCamera = useCallback(async () => {
    const cur = activeCallRef.current;
    if (!cur?.localStream) return;

    const existingVideo = cur.localStream.getVideoTracks()[0];
    if (existingVideo) {
      const nextOff = !cur.videoOff;
      existingVideo.enabled = !nextOff;
      setActiveCall((prev) => (prev ? { ...prev, videoOff: nextOff, mode: nextOff ? prev.mode : 'video' } : prev));
      syncMediaState(cur.audioMuted, nextOff, cur.screenSharing);
      return;
    }

    try {
      const q = QUALITY_CONFIG[qualityRef.current];
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: q.width }, height: { ideal: q.height }, facingMode: 'user' },
      });
      const camTrack = camStream.getVideoTracks()[0];
      if (!camTrack) return;
      cameraTrackRef.current = camTrack;
      cur.localStream.addTrack(camTrack);
      for (const [peerId, pc] of pcsRef.current.entries()) {
        pc.addTrack(camTrack, cur.localStream);
        if (pc.signalingState === 'stable') {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          sendWs({ type: 'call:signal', callId: cur.callId, toUserId: peerId, signalType: 'offer', payload: offer });
        }
      }
      setActiveCall((prev) => (prev ? { ...prev, videoOff: false, mode: 'video' } : prev));
      syncMediaState(cur.audioMuted, false, cur.screenSharing);
    } catch {
      toast(t('تعذر تشغيل الكاميرا على هذا الجهاز', 'Camera unavailable on this device'));
    }
  }, [sendWs, syncMediaState, t, toast]);

  const toggleScreenShare = useCallback(async () => {
    const cur = activeCallRef.current;
    if (!cur?.localStream) return;

    if (cur.screenSharing) {
      screenStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      screenStreamRef.current = null;
      const cam = cameraTrackRef.current;
      for (const pc of pcsRef.current.values()) {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) await sender.replaceTrack(cam || null);
      }
      setActiveCall((prev) => (prev ? { ...prev, screenSharing: false } : prev));
      syncMediaState(cur.audioMuted, cur.videoOff, false);
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      toast(t('مشاركة الشاشة غير مدعومة في هذا المتصفح', 'Screen sharing not supported in this browser'));
      return;
    }

    try {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const screenTrack = display.getVideoTracks()[0];
      if (!screenTrack) return;
      screenStreamRef.current = display;
      for (const [peerId, pc] of pcsRef.current.entries()) {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) {
          await sender.replaceTrack(screenTrack);
        } else {
          pc.addTrack(screenTrack, cur.localStream);
          if (pc.signalingState === 'stable') {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            sendWs({ type: 'call:signal', callId: cur.callId, toUserId: peerId, signalType: 'offer', payload: offer });
          }
        }
      }
      screenTrack.onended = () => {
        if (activeCallRef.current?.screenSharing) {
          void toggleScreenShare();
        }
      };
      setActiveCall((prev) => (prev ? { ...prev, screenSharing: true, mode: 'video' } : prev));
      syncMediaState(cur.audioMuted, cur.videoOff, true);
    } catch {
      // User cancelled screen share picker
    }
  }, [sendWs, syncMediaState, t, toast]);

  const sendCallReaction = useCallback(
    (emoji: string) => {
      const cur = activeCallRef.current;
      if (!cur) return;
      sendWs({ type: 'call:reaction', callId: cur.callId, emoji });
    },
    [sendWs],
  );

  const sendCallChat = useCallback(
    (text: string) => {
      const cur = activeCallRef.current;
      if (!cur || !text.trim()) return;
      sendWs({ type: 'call:chat', callId: cur.callId, text: text.trim() });
    },
    [sendWs],
  );

  /* ------------------------------ Live Broadcast actions ------------------------------ */
  const startLiveBroadcast = useCallback(
    async (opts: {
      title: string;
      category?: string;
      mode?: LiveBroadcastMode;
      conversationId?: string | null;
      pinnedFormula?: LivePinnedFormula | null;
    }) => {
      if (activeLiveRef.current) {
        toast(t('لديك بث حي نشط بالفعل', 'You already have an active live broadcast'));
        return;
      }
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
        toast(t('جاري الاتصال بخادم البث المباشر، حاول بعد لحظة', 'Connecting to live server, try again in a moment'));
        return;
      }
      let mode: LiveBroadcastMode = opts.mode || 'chat';
      let stream: MediaStream | null = null;
      let videoEnabled = false;

      if (mode !== 'chat') {
        try {
          const acquired = await acquireLocalStream(mode);
          stream = acquired.stream;
          videoEnabled = acquired.videoEnabled;
        } catch {
          mode = 'chat';
          toast(t('تعذر الوصول للمايك أو الكاميرا — تم فتح غرفة لايف شات تفاعلية', 'Mic/Camera unavailable — started interactive Live Chat room'));
        }
      }

      const me = session.me;
      const selfHost: CallPeerInfo = {
        id: me?.id || 'me',
        name: me?.name || t('مذيع البث', 'Host'),
        handle: me?.handle || 'host',
        avatar: me?.avatar || null,
      };
      setActiveLive({
        streamId: `pending_live_${Date.now()}`,
        title: opts.title,
        category: opts.category || 'atelier',
        mode,
        conversationId: opts.conversationId || null,
        role: 'host',
        host: selfHost,
        startedAt: new Date().toISOString(),
        viewerCount: 0,
        viewers: [],
        coHostIds: [],
        raisedHands: [],
        handRaisedByMe: false,
        pinnedFormula: opts.pinnedFormula || null,
        localStream: stream,
        hostStream: null,
        guestStreams: {},
        audioMuted: !stream,
        videoOff: !videoEnabled,
        screenSharing: false,
        comments: [],
        reactions: [],
      });

      sendWs({
        type: 'live:start',
        title: opts.title,
        category: opts.category || 'atelier',
        mode,
        conversationId: opts.conversationId || null,
        pinnedFormula: opts.pinnedFormula || null,
      });
    },
    [acquireLocalStream, sendWs, session.me, t, toast],
  );

  const joinLiveStream = useCallback(
    (streamSummary: LiveStreamSummary) => {
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
        toast(t('جاري الاتصال بخادم البث الحي', 'Connecting to live server'));
        return;
      }
      if (activeLiveRef.current?.streamId === streamSummary.streamId) return;
      cleanupLiveMedia();

      const amHost = session.me?.id === streamSummary.host.id;
      setActiveLive({
        streamId: streamSummary.streamId,
        title: streamSummary.title,
        category: streamSummary.category,
        mode: streamSummary.mode || 'video',
        conversationId: streamSummary.conversationId,
        role: amHost ? 'host' : 'viewer',
        host: streamSummary.host,
        startedAt: streamSummary.startedAt,
        viewerCount: streamSummary.viewerCount,
        viewers: [],
        coHostIds: streamSummary.coHostIds || [],
        raisedHands: [],
        handRaisedByMe: false,
        pinnedFormula: streamSummary.pinnedFormula,
        localStream: null,
        hostStream: null,
        guestStreams: {},
        audioMuted: false,
        videoOff: false,
        screenSharing: false,
        comments: [],
        reactions: [],
      });
      sendWs({ type: 'live:join', streamId: streamSummary.streamId });
    },
    [cleanupLiveMedia, sendWs, session.me?.id, t, toast],
  );

  const leaveLiveStream = useCallback(() => {
    const cur = activeLiveRef.current;
    if (!cur) return;
    if (cur.role === 'host') {
      sendWs({ type: 'live:end', streamId: cur.streamId });
    } else {
      sendWs({ type: 'live:leave', streamId: cur.streamId });
    }
    cleanupLiveMedia();
    setActiveLive(null);
  }, [cleanupLiveMedia, sendWs]);

  const sendLiveComment = useCallback(
    (text: string) => {
      const cur = activeLiveRef.current;
      if (!cur || !text.trim()) return;
      sendWs({ type: 'live:comment', streamId: cur.streamId, text: text.trim() });
    },
    [sendWs],
  );

  const sendLiveReaction = useCallback(
    (emoji: string) => {
      const cur = activeLiveRef.current;
      if (!cur) return;
      sendWs({ type: 'live:reaction', streamId: cur.streamId, emoji });
    },
    [sendWs],
  );

  const toggleLiveHandRaise = useCallback(() => {
    const cur = activeLiveRef.current;
    if (!cur || cur.role !== 'viewer') return;
    const next = !cur.handRaisedByMe;
    setActiveLive((prev) => (prev ? { ...prev, handRaisedByMe: next } : prev));
    sendWs({ type: 'live:hand-raise', streamId: cur.streamId, raised: next });
  }, [sendWs]);

  const admitLiveGuest = useCallback(
    (guestId: string, allow = true) => {
      const cur = activeLiveRef.current;
      if (!cur || cur.role !== 'host') return;
      sendWs({ type: 'live:admit-guest', streamId: cur.streamId, guestId, allow });
    },
    [sendWs],
  );

  const pinLiveFormula = useCallback(
    (formula: LivePinnedFormula | null) => {
      const cur = activeLiveRef.current;
      if (!cur || cur.role !== 'host') return;
      sendWs({ type: 'live:pin-formula', streamId: cur.streamId, formula });
    },
    [sendWs],
  );

  const toggleLiveMute = useCallback(() => {
    const cur = activeLiveRef.current;
    if (!cur?.localStream) return;
    const nextMuted = !cur.audioMuted;
    cur.localStream.getAudioTracks().forEach((tr) => {
      tr.enabled = !nextMuted;
    });
    setActiveLive((prev) => (prev ? { ...prev, audioMuted: nextMuted } : prev));
  }, []);

  const toggleLiveCamera = useCallback(() => {
    const cur = activeLiveRef.current;
    if (!cur?.localStream) return;
    const nextOff = !cur.videoOff;
    cur.localStream.getVideoTracks().forEach((tr) => {
      tr.enabled = !nextOff;
    });
    setActiveLive((prev) => (prev ? { ...prev, videoOff: nextOff } : prev));
  }, []);

  const toggleLiveScreenShare = useCallback(async () => {
    const cur = activeLiveRef.current;
    if (!cur?.localStream || cur.role !== 'host') return;

    if (cur.screenSharing) {
      screenStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      screenStreamRef.current = null;
      const cam = cameraTrackRef.current;
      for (const pc of livePcsRef.current.values()) {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) await sender.replaceTrack(cam || null);
      }
      setActiveLive((prev) => (prev ? { ...prev, screenSharing: false } : prev));
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      toast(t('مشاركة الشاشة غير مدعومة في هذا المتصفح', 'Screen sharing not supported in this browser'));
      return;
    }

    try {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const screenTrack = display.getVideoTracks()[0];
      if (!screenTrack) return;
      screenStreamRef.current = display;
      for (const pc of livePcsRef.current.values()) {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) await sender.replaceTrack(screenTrack);
      }
      screenTrack.onended = () => {
        if (activeLiveRef.current?.screenSharing) {
          void toggleLiveScreenShare();
        }
      };
      setActiveLive((prev) => (prev ? { ...prev, screenSharing: true } : prev));
    } catch {
      // User cancelled share picker
    }
  }, [t, toast]);

  return {
    wsReady,
    onlineUserIds,
    subscribeChatEvent,
    sendTypingWs,
    incomingCall,
    activeCall,
    startCall,
    acceptIncomingCall,
    declineIncomingCall,
    endCall,
    toggleMute,
    toggleCamera,
    toggleScreenShare,
    sendCallReaction,
    sendCallChat,
    // Upgraded WebRTC telemetry & hardware controls
    videoQuality,
    setVideoQuality,
    connStats,
    localAudioLevel,
    devices,
    selectedCameraId,
    selectedMicId,
    switchMediaDevice,
    // Live Broadcast Studio («اللايف الحي»)
    liveRooms,
    activeLive,
    startLiveBroadcast,
    joinLiveStream,
    leaveLiveStream,
    sendLiveComment,
    sendLiveReaction,
    toggleLiveHandRaise,
    admitLiveGuest,
    pinLiveFormula,
    toggleLiveMute,
    toggleLiveCamera,
    toggleLiveScreenShare,
  };
}
