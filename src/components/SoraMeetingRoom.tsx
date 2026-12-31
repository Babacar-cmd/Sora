import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  Camera,
  CameraOff,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Hand,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  PanelRightClose,
  PanelRightOpen,
  PhoneCall,
  PhoneOff,
  Plus,
  Send,
  Sparkles,
  User,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { BABACAR_AVATAR_SRC } from './BabacarAvatar';
import type {
  LiveConnectionState,
  MeetingListenState,
  MeetingMode,
} from '../hooks/useSoraLiveAudio';
import type { ChatMessage } from '../types/sora';

export interface SoraMeetingRoomProps {
  meetingTitle?: string;
  externalMeetUrl?: string;
  connectionState: LiveConnectionState;
  liveError: string | null;
  statusNotice?: string | null;
  isSoraSpeaking: boolean;
  meetingListenState?: MeetingListenState;
  meetingMode: MeetingMode;
  meetingParticipants: string[];
  onMeetingConfigChange: (mode: MeetingMode, participants: string[]) => void;
  onInviteSoraToSpeak: () => void;
  micLevel: number;
  micEnabled: boolean;
  soraVoiceEnabled: boolean;
  messages: ChatMessage[];
  onConnect: () => void;
  onDisconnect: () => void;
  onToggleMic: () => void;
  onToggleSoraVoice: () => void;
  onInterruptSora: () => void;
  onSendMessage: (text: string) => void;
  onCloseRoom: () => void;
  onRequestSummary: (notes: string) => void;
}

const WAVE_BARS = [0.38, 0.72, 1.0, 0.64, 0.92, 0.52, 0.8];

function formatElapsed(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function formatMessageTime(ts: number): string {
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

export function SoraMeetingRoom({
  meetingTitle = 'Réunion face à face · Babacar & Sora',
  externalMeetUrl,
  connectionState,
  liveError,
  statusNotice,
  isSoraSpeaking,
  meetingListenState = 'idle',
  meetingMode,
  meetingParticipants,
  onMeetingConfigChange,
  onInviteSoraToSpeak,
  micLevel,
  micEnabled,
  soraVoiceEnabled,
  messages,
  onConnect,
  onDisconnect,
  onToggleMic,
  onToggleSoraVoice,
  onInterruptSora,
  onSendMessage,
  onCloseRoom,
  onRequestSummary,
}: SoraMeetingRoomProps) {
  const [elapsedSec, setElapsedSec] = useState(0);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [screenOn, setScreenOn] = useState(false);
  const [screenError, setScreenError] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [drawerTab, setDrawerTab] = useState<'chat' | 'notes'>('chat');
  const [chatInput, setChatInput] = useState('');
  const [participantInput, setParticipantInput] = useState('');
  const [notes, setNotes] = useState('');
  const [copiedMeet, setCopiedMeet] = useState(false);
  const [copiedNotes, setCopiedNotes] = useState(false);
  const [showJumpBottom, setShowJumpBottom] = useState(false);

  const isGroupMode = meetingMode === 'group';
  const isAddressed = isGroupMode && meetingListenState === 'addressed' && !isSoraSpeaking;

  const handleAddParticipant = () => {
    const rawParts = participantInput
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (rawParts.length === 0) return;
    const existingLower = new Set(meetingParticipants.map((p) => p.toLowerCase()));
    const next = [...meetingParticipants];
    for (const part of rawParts) {
      if (part.toLowerCase() === 'sora') continue;
      if (existingLower.has(part.toLowerCase())) continue;
      existingLower.add(part.toLowerCase());
      next.push(part.slice(0, 48));
      if (next.length >= 20) break;
    }
    setParticipantInput('');
    onMeetingConfigChange(meetingMode, next);
  };

  const handleRemoveParticipant = (name: string) => {
    onMeetingConfigChange(
      meetingMode,
      meetingParticipants.filter((p) => p !== name)
    );
  };

  const cameraStreamRef = useRef<MediaStream | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const shouldStickBottomRef = useRef(true);

  const isConnected = connectionState === 'connected';
  const isConnecting = connectionState === 'connecting';

  useEffect(() => {
    if (!isConnected) {
      setElapsedSec(0);
      return;
    }
    const id = window.setInterval(() => setElapsedSec((v) => v + 1), 1000);
    return () => window.clearInterval(id);
  }, [isConnected]);

  // Keep latest text in view ONLY inside the transcript scroll container (never scrolls the page)
  const latestMsg = messages[messages.length - 1];
  const latestTextLen = latestMsg?.text?.length ?? 0;

  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el || drawerTab !== 'chat' || !drawerOpen) return;
    if (shouldStickBottomRef.current) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
      setShowJumpBottom(false);
    } else {
      setShowJumpBottom(true);
    }
  }, [messages.length, latestTextLen, drawerTab, drawerOpen]);

  const handleChatScroll = () => {
    const el = chatScrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distance < 72;
    shouldStickBottomRef.current = nearBottom;
    if (nearBottom) {
      setShowJumpBottom(false);
    }
  };

  const scrollToLatest = () => {
    const el = chatScrollRef.current;
    if (!el) return;
    shouldStickBottomRef.current = true;
    setShowJumpBottom(false);
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  };

  useEffect(() => {
    if (cameraOn && cameraVideoRef.current && cameraStreamRef.current) {
      cameraVideoRef.current.srcObject = cameraStreamRef.current;
    }
  }, [cameraOn, screenOn]);

  useEffect(() => {
    if (screenOn && screenVideoRef.current && screenStreamRef.current) {
      screenVideoRef.current.srcObject = screenStreamRef.current;
    }
  }, [screenOn]);

  useEffect(() => {
    return () => {
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((t) => t.stop());
        cameraStreamRef.current = null;
      }
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
      }
    };
  }, []);

  const stopCamera = () => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
    }
    setCameraOn(false);
  };

  const toggleCamera = async () => {
    setCameraError(null);
    if (cameraOn) {
      stopCamera();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Caméra non prise en charge sur ce navigateur.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      cameraStreamRef.current = stream;
      setCameraOn(true);
    } catch {
      setCameraError('Accès caméra refusé ou indisponible. Ton portrait reste affiché.');
      setCameraOn(false);
    }
  };

  const stopScreenShare = () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    setScreenOn(false);
  };

  const toggleScreenShare = async () => {
    setScreenError(null);
    if (screenOn) {
      stopScreenShare();
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setScreenError('Le partage d’écran n’est pas disponible sur cet appareil.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      const [track] = stream.getVideoTracks();
      if (track) {
        track.onended = () => {
          stopScreenShare();
        };
      }
      screenStreamRef.current = stream;
      setScreenOn(true);
    } catch {
      setScreenError('Partage d’écran annulé ou refusé.');
      setScreenOn(false);
    }
  };

  const handleLeave = () => {
    stopCamera();
    stopScreenShare();
    if (isConnected || isConnecting) {
      onDisconnect();
    }
    onCloseRoom();
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text) return;
    shouldStickBottomRef.current = true;
    setChatInput('');
    onSendMessage(text);
  };

  const copyText = async (value: string, kind: 'meet' | 'notes') => {
    try {
      await navigator.clipboard.writeText(value);
      if (kind === 'meet') {
        setCopiedMeet(true);
        window.setTimeout(() => setCopiedMeet(false), 1800);
      } else {
        setCopiedNotes(true);
        window.setTimeout(() => setCopiedNotes(false), 1800);
      }
    } catch {
      // ignore clipboard errors
    }
  };

  const clampedMic = Math.min(1, Math.max(0, micLevel));
  const babacarSpeaking = isConnected && micEnabled && clampedMic > 0.12;
  const visibleMessages = messages;

  return (
    <section
      aria-label="Salle de réunion intégrée Babacar et Sora"
      className="relative rounded-[26px] bg-[#0B1013] text-[#F4F4F1] border border-white/[0.08] shadow-[0_28px_80px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.06)] overflow-hidden flex flex-col lg:h-[calc(100dvh-6.25rem)] lg:max-h-[820px] lg:min-h-[560px]"
    >
      {/* Subtle Ambient Studio Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -left-24 w-96 h-96 rounded-full bg-[#4F3B66]/[0.16] blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 left-1/3 w-96 h-96 rounded-full bg-[#0F766E]/[0.18] blur-3xl"
      />

      {/* Compact Top Bar */}
      <header className="relative z-10 shrink-0 px-4 sm:px-6 h-14 sm:h-16 border-b border-white/[0.07] bg-[#0E1418]/85 backdrop-blur-xl flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`relative flex h-2.5 w-2.5 shrink-0 ${
              isConnected ? 'text-[#2DD4BF]' : isConnecting ? 'text-[#FBBF24]' : 'text-[#5C6973]'
            }`}
          >
            {(isConnected || isConnecting) && (
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-current opacity-65" />
            )}
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-current" />
          </span>

          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-sm sm:text-[15px] font-semibold tracking-tight text-white truncate">
                {meetingTitle}
              </h2>
              {isConnected && (
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium tabular-nums bg-[#2DD4BF]/12 text-[#2DD4BF] border border-[#2DD4BF]/25 shrink-0">
                  {formatElapsed(elapsedSec)}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#8FA0AB]">
              <span className="truncate">
                {isConnected
                  ? isSoraSpeaking
                    ? isGroupMode
                      ? 'Sora participe à la discussion…'
                      : 'Sora vous répond en direct…'
                    : isAddressed
                    ? 'Sollicitée — Sora prépare sa réponse…'
                    : isGroupMode
                    ? 'Écoute discrète — dites « Sora » pour lui poser une question'
                    : 'Sora est à l’écoute'
                  : isConnecting
                  ? 'Connexion en cours avec Sora…'
                  : isGroupMode
                  ? 'Mode groupe prêt — elle restera silencieuse tant qu’on ne l’appelle pas'
                  : 'Prêt à démarrer — clique sur Rejoindre avec Sora'}
              </span>
              {externalMeetUrl && (
                <>
                  <span aria-hidden="true">·</span>
                  <a
                    href={externalMeetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#2DD4BF] hover:underline shrink-0"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Meet invités</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => void copyText(externalMeetUrl, 'meet')}
                    className="inline-flex items-center gap-1 text-[#CBD5E1] hover:text-white cursor-pointer shrink-0"
                  >
                    {copiedMeet ? (
                      <Check className="w-3 h-3 text-[#2DD4BF]" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedMeet ? 'Copié' : 'Copier'}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Live Duet / Group Discreet Listening Switch */}
          <div
            role="group"
            aria-label="Mode de participation de Sora"
            className="hidden sm:inline-flex items-center p-0.5 rounded-lg bg-white/[0.05] border border-white/[0.09]"
          >
            <button
              type="button"
              onClick={() => onMeetingConfigChange('duet', meetingParticipants)}
              className={`h-7 inline-flex items-center gap-1 px-2.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                !isGroupMode
                  ? 'bg-[#17302E] text-[#5EEAD4] border border-[#2DD4BF]/30'
                  : 'text-[#9BA8B0] hover:text-white border border-transparent'
              }`}
            >
              <User className="w-3 h-3" />
              <span>À deux</span>
            </button>
            <button
              type="button"
              onClick={() => onMeetingConfigChange('group', meetingParticipants)}
              className={`h-7 inline-flex items-center gap-1 px-2.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                isGroupMode
                  ? 'bg-[#17302E] text-[#5EEAD4] border border-[#2DD4BF]/30'
                  : 'text-[#9BA8B0] hover:text-white border border-transparent'
              }`}
            >
              <Users className="w-3 h-3" />
              <span>À plusieurs</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            aria-label={drawerOpen ? 'Masquer la discussion' : 'Afficher la discussion'}
            className="hidden lg:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium text-[#C3CFD6] bg-white/[0.04] border border-white/[0.09] hover:bg-white/[0.09] hover:text-white transition-colors cursor-pointer"
          >
            {drawerOpen ? (
              <PanelRightClose className="w-3.5 h-3.5" />
            ) : (
              <PanelRightOpen className="w-3.5 h-3.5" />
            )}
            <span>{drawerOpen ? 'Plein écran' : `Discussion (${visibleMessages.length})`}</span>
          </button>

          <button
            type="button"
            onClick={handleLeave}
            className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-medium text-[#D5DFE5] bg-white/[0.05] border border-white/[0.1] hover:bg-white/[0.11] hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Fermer la salle</span>
          </button>
        </div>
      </header>

      {/* Inline Status / Alerts */}
      {(liveError || cameraError || screenError || statusNotice) && (
        <div className="relative z-10 shrink-0 px-4 sm:px-6 py-2 bg-[#141B20]/90 border-b border-white/[0.07] text-[11.5px] flex flex-wrap items-center gap-x-4 gap-y-1">
          {liveError && <span className="text-[#FCA5A5]">{liveError}</span>}
          {cameraError && <span className="text-[#FCD34D]">{cameraError}</span>}
          {screenError && <span className="text-[#FCD34D]">{screenError}</span>}
          {statusNotice && !liveError && (
            <span className="text-[#7CE8DA]">{statusNotice}</span>
          )}
        </div>
      )}

      {/* Main Split Workspace — Strictly height-bounded on desktop (`min-h-0 overflow-hidden`) */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Left: Video Stage (ALWAYS nicely framed & visible!) */}
        <div className="flex-1 min-w-0 min-h-0 p-3 sm:p-4 lg:p-5 flex flex-col gap-3 overflow-hidden">
          {screenOn && (
            <div className="relative rounded-2xl overflow-hidden bg-black border border-white/[0.12] flex-[1.4] min-h-[180px] flex items-center justify-center shadow-inner">
              <video
                ref={screenVideoRef}
                autoPlay
                muted
                playsInline
                className="w-full h-full object-contain"
              />
              <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/65 text-[11px] font-medium text-white backdrop-blur-md border border-white/10">
                Ton écran partagé
              </span>
              <button
                type="button"
                onClick={stopScreenShare}
                className="absolute bottom-3 right-3 px-3 py-1.5 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-medium shadow-lg cursor-pointer"
              >
                Arrêter le partage
              </button>
            </div>
          )}

          {/* Babacar & Sora Video Tiles */}
          <div
            className={`grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 min-h-0 ${
              screenOn
                ? 'h-36 sm:h-40 shrink-0'
                : 'flex-1 h-[280px] sm:h-[340px] lg:h-full'
            }`}
          >
            {/* Babacar Tile */}
            <div
              className={`group relative rounded-[20px] overflow-hidden border transition-all duration-300 bg-[radial-gradient(circle_at_50%_35%,#3A2948_0%,#1D1B28_55%,#121519_100%)] flex items-center justify-center min-h-[160px] ${
                babacarSpeaking
                  ? 'border-[#2DD4BF]/80 shadow-[0_0_0_2px_rgba(45,212,191,0.32),0_18px_40px_rgba(0,0,0,0.35)]'
                  : 'border-white/[0.08] shadow-[0_14px_34px_rgba(0,0,0,0.3)]'
              }`}
            >
              {cameraOn ? (
                <video
                  ref={cameraVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover scale-x-[-1]"
                />
              ) : (
                <div className="relative flex flex-col items-center justify-center">
                  {/* Voice-reactive aura ring */}
                  <div
                    aria-hidden="true"
                    className={`absolute rounded-full bg-[#2DD4BF]/20 blur-xl transition-all duration-200 ${
                      screenOn ? 'w-20 h-20' : 'w-32 h-32 sm:w-40 sm:h-40'
                    } ${babacarSpeaking ? 'opacity-100 scale-110' : 'opacity-0 scale-95'}`}
                  />
                  <div
                    className={`relative rounded-full p-[3px] transition-all duration-200 ${
                      babacarSpeaking
                        ? 'bg-gradient-to-tr from-[#2DD4BF] via-[#5EEAD4] to-[#99F6E4] scale-[1.03]'
                        : 'bg-white/15'
                    }`}
                  >
                    <div
                      className={`rounded-full overflow-hidden bg-[#1D1A26] ${
                        screenOn
                          ? 'w-16 h-16 sm:w-20 sm:h-20'
                          : 'w-24 h-24 sm:w-32 sm:h-32 xl:w-36 xl:h-36'
                      }`}
                    >
                      <img
                        src={BABACAR_AVATAR_SRC}
                        alt="Babacar MBOW"
                        className="w-full h-full object-cover object-top"
                      />
                    </div>
                  </div>
                  {!screenOn && (
                    <span className="mt-3 text-[11px] font-medium tracking-wide text-white/55">
                      {cameraOn ? '' : 'Caméra désactivée'}
                    </span>
                  )}
                </div>
              )}

              {/* Bottom left badge */}
              <div className="absolute bottom-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/10 text-[11.5px] font-medium text-white">
                <span>Babacar MBOW</span>
              </div>

              {/* Top right mic badge */}
              <div
                className={`absolute top-3 right-3 w-8 h-8 rounded-full flex items-center justify-center backdrop-blur-md border transition-colors ${
                  micEnabled && isConnected
                    ? 'bg-[#0F766E]/85 border-[#2DD4BF]/40 text-white'
                    : 'bg-black/55 border-white/10 text-[#FCA5A5]'
                }`}
              >
                {micEnabled && isConnected ? (
                  <Mic className="w-3.5 h-3.5" />
                ) : (
                  <MicOff className="w-3.5 h-3.5" />
                )}
              </div>
            </div>

            {/* Sora Live Participant Tile */}
            <div
              className={`group relative rounded-[20px] overflow-hidden border transition-all duration-300 bg-[radial-gradient(circle_at_50%_32%,#174843_0%,#112729_56%,#0C1417_100%)] flex items-center justify-center min-h-[160px] ${
                isSoraSpeaking
                  ? 'border-[#2DD4BF] shadow-[0_0_0_2px_rgba(45,212,191,0.45),0_0_40px_rgba(45,212,191,0.22)]'
                  : isConnected
                  ? 'border-[#2DD4BF]/30 shadow-[0_14px_34px_rgba(0,0,0,0.3)]'
                  : 'border-white/[0.08] shadow-[0_14px_34px_rgba(0,0,0,0.3)]'
              }`}
            >
              {/* Soft radiant background glow when active */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(45,212,191,0.22),transparent_64%)] transition-opacity duration-300 ${
                  isSoraSpeaking ? 'opacity-100' : isConnected ? 'opacity-55' : 'opacity-20'
                }`}
              />

              <div className="relative z-10 flex flex-col items-center justify-center">
                <div
                  className={`relative rounded-full p-[3px] transition-all duration-200 ${
                    isSoraSpeaking
                      ? 'bg-gradient-to-tr from-[#0F766E] via-[#2DD4BF] to-[#99F6E4] scale-[1.04]'
                      : isConnected
                      ? 'bg-[#2DD4BF]/45'
                      : 'bg-white/15'
                  }`}
                >
                  <div
                    className={`rounded-full overflow-hidden bg-[#102022] ${
                      screenOn
                        ? 'w-16 h-16 sm:w-20 sm:h-20'
                        : 'w-24 h-24 sm:w-32 sm:h-32 xl:w-36 xl:h-36'
                    }`}
                  >
                    <img
                      src="/sora-dialogue.png"
                      alt="Sora en réunion"
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                </div>

                {/* Live Voice Equalizer */}
                {!screenOn && (
                  <div
                    className="mt-3.5 flex items-center justify-center gap-1 h-5"
                    aria-hidden="true"
                  >
                    {WAVE_BARS.map((w, i) => (
                      <span
                        key={i}
                        className={`w-1 rounded-full transition-all duration-150 ${
                          isSoraSpeaking
                            ? 'bg-[#2DD4BF] shadow-[0_0_8px_rgba(45,212,191,0.6)]'
                            : isConnected
                            ? 'bg-[#2DD4BF]/40'
                            : 'bg-white/18'
                        }`}
                        style={{
                          height: isSoraSpeaking
                            ? `${Math.max(6, Math.round(w * 20))}px`
                            : isConnected
                            ? '5px'
                            : '3px',
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Bottom left badge */}
              <div className="absolute bottom-3 left-3 flex items-center gap-2 px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/10 text-[11.5px] font-medium text-white">
                <span>Sora</span>
                <span
                  className={`text-[10px] font-semibold ${
                    isSoraSpeaking
                      ? 'text-[#2DD4BF]'
                      : isAddressed
                      ? 'text-[#FCD34D]'
                      : isConnected
                      ? 'text-[#7CE8DA]'
                      : 'text-[#9BA8B0]'
                  }`}
                >
                  {isSoraSpeaking
                    ? 'Parle…'
                    : isAddressed
                    ? 'Sollicitée…'
                    : isConnected
                    ? isGroupMode
                      ? 'Écoute discrète'
                      : 'En direct'
                    : isConnecting
                    ? 'Connexion…'
                    : 'Prête'}
                </span>
              </div>

              {/* Top right speaker badge */}
              <div
                className={`absolute top-3 right-3 w-8 h-8 rounded-full flex items-center justify-center backdrop-blur-md border transition-colors ${
                  soraVoiceEnabled
                    ? 'bg-[#0F766E]/85 border-[#2DD4BF]/40 text-white'
                    : 'bg-black/55 border-white/10 text-[#FCA5A5]'
                }`}
              >
                {soraVoiceEnabled ? (
                  <Volume2 className="w-3.5 h-3.5" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
              </div>
            </div>
          </div>

          {externalMeetUrl && (
            <p className="shrink-0 text-[11px] text-[#8E9CA5] text-center px-2">
              Appel Google Meet externe actif avec tes invités humains — Sora reste ici en direct pour co-animer et rédiger le compte-rendu.
            </p>
          )}
        </div>

        {/* Right: Bounded, Independently Scrollable Transcript & Notes Drawer */}
        {drawerOpen && (
          <aside className="relative w-full lg:w-[340px] xl:w-[380px] shrink-0 h-[360px] lg:h-full min-h-0 border-t lg:border-t-0 lg:border-l border-white/[0.08] bg-[#0F151B]/95 backdrop-blur-md flex flex-col overflow-hidden">
            {/* Signature Babacar & Sora woven accent ribbon */}
            <div
              aria-hidden="true"
              className="pointer-events-none shrink-0 h-[2px] w-full bg-gradient-to-r from-[#60A5FA]/70 via-[#2DD4BF] to-[#D4A364]/80"
            />
            {/* Segmented Drawer Tabs */}
            <div className="relative z-10 shrink-0 px-3 pt-3 pb-2.5 border-b border-white/[0.07]">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setDrawerTab('chat')}
                  className={`py-2 px-2.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    drawerTab === 'chat'
                      ? 'bg-[#17302E] text-[#5EEAD4] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] border border-[#2DD4BF]/25'
                      : 'text-[#8FA0AB] hover:text-white border border-transparent'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Discussion</span>
                  {visibleMessages.length > 0 && (
                    <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] tabular-nums bg-white/[0.08] text-current">
                      {visibleMessages.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerTab('notes')}
                  className={`py-2 px-2.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    drawerTab === 'notes'
                      ? 'bg-[#17302E] text-[#5EEAD4] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] border border-[#2DD4BF]/25'
                      : 'text-[#8FA0AB] hover:text-white border border-transparent'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Notes</span>
                </button>
              </div>
            </div>

            {drawerTab === 'chat' ? (
              <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
                {/* Compact Group Meeting Mode Controls inside Drawer */}
                {isGroupMode && (
                  <div className="shrink-0 px-3 py-2.5 border-b border-white/[0.07] bg-[#0E1818]/90 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[10.5px]">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#5EEAD4]">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isSoraSpeaking
                              ? 'bg-[#2DD4BF] animate-ping'
                              : isAddressed
                              ? 'bg-[#FBBF24] animate-pulse'
                              : 'bg-[#2DD4BF]/70'
                          }`}
                        />
                        <span>
                          {isSoraSpeaking
                            ? 'Sora s’exprime'
                            : isAddressed
                            ? 'Interpellée — répond…'
                            : 'Silencieuse jusqu’à ce qu’on l’appelle'}
                        </span>
                      </span>
                      <span className="text-[#7D8C96]">Dites « Sora »</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      {meetingParticipants.map((name) => (
                        <span
                          key={name}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/[0.08] text-[10.5px] text-[#D1DCE2]"
                        >
                          <span>{name}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveParticipant(name)}
                            aria-label={`Retirer ${name}`}
                            className="text-[#8FA0AB] hover:text-white cursor-pointer"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        </span>
                      ))}
                      <div className="flex items-center gap-1 flex-1 min-w-[120px]">
                        <input
                          type="text"
                          value={participantInput}
                          onChange={(e) => setParticipantInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddParticipant();
                            }
                          }}
                          placeholder="Prénom invité…"
                          className="flex-1 min-w-0 h-6 rounded-md bg-white/[0.04] border border-white/[0.09] px-2 text-[10.5px] text-white placeholder-[#71828E] focus:outline-none focus:border-[#2DD4BF]/60"
                        />
                        <button
                          type="button"
                          onClick={handleAddParticipant}
                          aria-label="Ajouter ce participant"
                          className="h-6 w-6 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-[#CBD5E1] flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Independently scrollable real-time transcript stream */}
                <div
                  ref={chatScrollRef}
                  onScroll={handleChatScroll}
                  className="flex-1 min-h-0 overflow-y-auto sora-scroll sora-motif-meeting px-3.5 py-3 space-y-2.5"
                >
                  {visibleMessages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center px-5 py-8">
                      <span className="w-10 h-10 rounded-2xl bg-[#2DD4BF]/10 border border-[#2DD4BF]/20 text-[#2DD4BF] flex items-center justify-center mb-3">
                        {isGroupMode ? (
                          <Users className="w-4 h-4" />
                        ) : (
                          <MessageSquare className="w-4 h-4" />
                        )}
                      </span>
                      <p className="text-xs font-medium text-[#D6E0E6]">
                        {isGroupMode
                          ? 'Écoute discrète de réunion activée'
                          : 'Transcription en temps réel'}
                      </p>
                      <p className="mt-1 text-[11.5px] text-[#7D8C96] leading-relaxed">
                        {isGroupMode
                          ? 'Sora suit toute la discussion en silence comme un participant humain. Elle ne parle que si on prononce « Sora », qu’on lui écrit ici, ou qu’on clique sur « Donner la parole ».'
                          : 'Parle au micro ou écris un message ci-dessous : chaque échange avec Sora s’affiche ici en direct sans jamais agrandir l’écran.'}
                      </p>
                    </div>
                  ) : (
                    visibleMessages.map((msg) => {
                      const isSora = msg.role === 'sora';
                      return (
                        <article
                          key={msg.id}
                          className={`rounded-2xl px-3.5 py-2.5 text-[12.5px] leading-relaxed transition-colors ${
                            isSora
                              ? 'bg-gradient-to-br from-[#122625] to-[#101D1E] border border-[#2DD4BF]/18 text-[#EAF4F3] mr-3'
                              : 'bg-[#1B242B] border border-white/[0.08] text-[#F1F5F9] ml-6'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <div className="flex items-center gap-1.5">
                              {isSora && (
                                <img
                                  src="/sora-dialogue.png"
                                  alt=""
                                  aria-hidden="true"
                                  className="w-4 h-4 rounded-full object-cover object-top ring-1 ring-[#2DD4BF]/40"
                                />
                              )}
                              <span
                                className={`text-[10.5px] font-semibold uppercase tracking-wider ${
                                  isSora ? 'text-[#2DD4BF]' : 'text-[#9CB3C4]'
                                }`}
                              >
                                {isSora ? 'Sora' : 'Babacar'}
                              </span>
                              {msg.isStreaming && (
                                <span className="inline-flex items-center gap-1 text-[10px] text-[#5EEAD4]">
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#2DD4BF] animate-pulse" />
                                  en direct
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] tabular-nums text-[#768792]">
                              {formatMessageTime(msg.timestamp)}
                            </span>
                          </div>
                          <p className="whitespace-pre-wrap break-words text-[#E5ECEB]">
                            {msg.text}
                          </p>
                        </article>
                      );
                    })
                  )}
                </div>

                {/* Floating jump-to-latest pill when scrolled up */}
                {showJumpBottom && (
                  <button
                    type="button"
                    onClick={scrollToLatest}
                    className="absolute bottom-16 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#0F766E] hover:bg-[#149187] text-white text-[11px] font-medium shadow-[0_8px_22px_rgba(0,0,0,0.45)] cursor-pointer"
                  >
                    <ArrowDown className="w-3 h-3" />
                    <span>Propos en direct</span>
                  </button>
                )}

                {/* Sticky Bottom Message Composer */}
                <form
                  onSubmit={handleSendChat}
                  className="shrink-0 p-3 border-t border-white/[0.07] bg-[#0D1317]/90 flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder={
                      isGroupMode
                        ? 'Poser une question à Sora…'
                        : 'Écrire à Sora pendant la réunion…'
                    }
                    className="flex-1 min-w-0 h-9 rounded-xl bg-white/[0.05] border border-white/[0.1] px-3 text-xs text-white placeholder-[#71828E] focus:outline-none focus:border-[#2DD4BF]/70 focus:bg-white/[0.07] transition-colors"
                  />
                  <button
                    type="submit"
                    disabled={!chatInput.trim()}
                    aria-label="Envoyer"
                    className="w-9 h-9 rounded-xl bg-[#0F766E] hover:bg-[#149187] disabled:opacity-35 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            ) : (
              <div className="flex-1 min-h-0 flex flex-col p-3.5 gap-3 overflow-hidden">
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Note ici les décisions, idées fortes et prochaines actions de la réunion…"
                  className="flex-1 min-h-0 w-full resize-none rounded-xl bg-white/[0.04] border border-white/[0.09] p-3 text-xs leading-relaxed text-white placeholder-[#71828E] focus:outline-none focus:border-[#2DD4BF]/70 sora-scroll"
                />
                <div className="shrink-0 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!notes.trim()}
                    onClick={() => void copyText(notes, 'notes')}
                    className="h-9 inline-flex items-center gap-1.5 px-3 rounded-xl border border-white/[0.1] bg-white/[0.04] text-xs text-[#CBD5E1] hover:bg-white/[0.09] disabled:opacity-40 cursor-pointer"
                  >
                    {copiedNotes ? (
                      <Check className="w-3.5 h-3.5 text-[#2DD4BF]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedNotes ? 'Copié' : 'Copier'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRequestSummary(notes)}
                    className="flex-1 h-9 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl bg-[#0F766E] hover:bg-[#149187] text-xs font-semibold text-white transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Compte-rendu Sora</span>
                  </button>
                </div>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Pinned Floating Call Dock */}
      <footer className="relative z-10 shrink-0 px-3 sm:px-6 py-3 border-t border-white/[0.07] bg-[#0D1317]/90 backdrop-blur-xl flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={onToggleMic}
          title={micEnabled ? 'Couper le micro' : 'Activer le micro'}
          className={`h-10 sm:h-11 px-3.5 sm:px-4 rounded-full inline-flex items-center gap-2 text-xs font-medium border transition-all cursor-pointer ${
            micEnabled
              ? 'bg-white/[0.07] border-white/[0.1] text-white hover:bg-white/[0.13]'
              : 'bg-[#7F1D1D]/90 border-[#EF4444]/40 text-white hover:bg-[#991B1B]'
          }`}
        >
          {micEnabled ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
          <span className="hidden sm:inline">{micEnabled ? 'Micro' : 'Muet'}</span>
        </button>

        <button
          type="button"
          onClick={() => void toggleCamera()}
          title={cameraOn ? 'Couper la caméra' : 'Activer la caméra'}
          className={`h-10 sm:h-11 px-3.5 sm:px-4 rounded-full inline-flex items-center gap-2 text-xs font-medium border transition-all cursor-pointer ${
            cameraOn
              ? 'bg-[#0F766E] border-[#2DD4BF]/40 text-white hover:bg-[#149187]'
              : 'bg-white/[0.07] border-white/[0.1] text-white hover:bg-white/[0.13]'
          }`}
        >
          {cameraOn ? <Camera className="w-4 h-4" /> : <CameraOff className="w-4 h-4" />}
          <span className="hidden sm:inline">{cameraOn ? 'Caméra ON' : 'Caméra'}</span>
        </button>

        <button
          type="button"
          onClick={() => void toggleScreenShare()}
          title={screenOn ? 'Arrêter le partage d’écran' : 'Partager mon écran'}
          className={`h-10 sm:h-11 px-3.5 sm:px-4 rounded-full inline-flex items-center gap-2 text-xs font-medium border transition-all cursor-pointer ${
            screenOn
              ? 'bg-[#0F766E] border-[#2DD4BF]/40 text-white hover:bg-[#149187]'
              : 'bg-white/[0.07] border-white/[0.1] text-white hover:bg-white/[0.13]'
          }`}
        >
          <MonitorUp className="w-4 h-4" />
          <span className="hidden sm:inline">{screenOn ? 'Partage ON' : 'Partager'}</span>
        </button>

        <button
          type="button"
          onClick={onToggleSoraVoice}
          title={soraVoiceEnabled ? 'Couper la voix de Sora' : 'Activer la voix de Sora'}
          className={`h-10 sm:h-11 px-3.5 sm:px-4 rounded-full inline-flex items-center gap-2 text-xs font-medium border transition-all cursor-pointer ${
            soraVoiceEnabled
              ? 'bg-white/[0.07] border-white/[0.1] text-white hover:bg-white/[0.13]'
              : 'bg-[#7F1D1D]/90 border-[#EF4444]/40 text-white hover:bg-[#991B1B]'
          }`}
        >
          {soraVoiceEnabled ? (
            <Volume2 className="w-4 h-4 text-[#2DD4BF]" />
          ) : (
            <VolumeX className="w-4 h-4" />
          )}
          <span className="hidden sm:inline">Voix Sora</span>
        </button>

        {isSoraSpeaking && (
          <button
            type="button"
            onClick={onInterruptSora}
            title="Interrompre Sora pour parler"
            className="h-10 sm:h-11 px-3.5 sm:px-4 rounded-full inline-flex items-center gap-2 text-xs font-medium border border-[#FBBF24]/35 bg-[#3F321A]/85 text-[#FCD34D] hover:bg-[#524121] cursor-pointer"
          >
            <Hand className="w-4 h-4" />
            <span className="hidden sm:inline">Parler</span>
          </button>
        )}

        {isGroupMode && isConnected && !isSoraSpeaking && (
          <button
            type="button"
            onClick={onInviteSoraToSpeak}
            title="Passer la parole à Sora maintenant"
            className="h-10 sm:h-11 px-3.5 sm:px-4 rounded-full inline-flex items-center gap-2 text-xs font-medium border border-[#2DD4BF]/40 bg-[#13322F] text-[#5EEAD4] hover:bg-[#19423E] transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span className="hidden sm:inline">Donner la parole</span>
          </button>
        )}

        <button
          type="button"
          onClick={() =>
            onMeetingConfigChange(isGroupMode ? 'duet' : 'group', meetingParticipants)
          }
          title={
            isGroupMode
              ? 'Basculer en mode À deux'
              : 'Basculer en mode À plusieurs (écoute discrète)'
          }
          className={`sm:hidden h-10 px-3 rounded-full inline-flex items-center gap-1.5 text-xs font-medium border transition-all cursor-pointer ${
            isGroupMode
              ? 'bg-[#17302E] border-[#2DD4BF]/35 text-[#5EEAD4]'
              : 'bg-white/[0.07] border-white/[0.1] text-white'
          }`}
        >
          {isGroupMode ? <Users className="w-4 h-4" /> : <User className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={() => setDrawerOpen((v) => !v)}
          className={`h-10 sm:h-11 px-3.5 sm:px-4 rounded-full inline-flex items-center gap-2 text-xs font-medium border transition-all cursor-pointer ${
            drawerOpen
              ? 'bg-[#17302E] border-[#2DD4BF]/35 text-[#5EEAD4]'
              : 'bg-white/[0.07] border-white/[0.1] text-white hover:bg-white/[0.13]'
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          <span className="hidden sm:inline">Chat &amp; Notes</span>
        </button>

        {isConnected || isConnecting ? (
          <button
            type="button"
            onClick={onDisconnect}
            className="h-10 sm:h-11 px-5 rounded-full inline-flex items-center gap-2 text-xs font-semibold bg-[#DC2626] hover:bg-[#B91C1C] text-white shadow-[0_8px_22px_rgba(220,38,38,0.3)] transition-all cursor-pointer"
          >
            <PhoneOff className="w-4 h-4" />
            <span>Raccrocher</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onConnect}
            className="h-10 sm:h-11 px-5 rounded-full inline-flex items-center gap-2 text-xs font-semibold bg-gradient-to-b from-[#149187] to-[#0F766E] hover:from-[#16A398] hover:to-[#115E59] text-white shadow-[0_8px_22px_rgba(15,118,110,0.35)] transition-all cursor-pointer"
          >
            <PhoneCall className="w-4 h-4" />
            <span>Rejoindre avec Sora</span>
          </button>
        )}
      </footer>
    </section>
  );
}
