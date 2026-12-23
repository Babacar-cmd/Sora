import { useEffect, useRef, useState } from 'react';
import {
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
  PhoneCall,
  PhoneOff,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { BABACAR_AVATAR_SRC } from './BabacarAvatar';
import type { LiveConnectionState } from '../hooks/useSoraLiveAudio';
import type { ChatMessage } from '../types/sora';

export interface SoraMeetingRoomProps {
  meetingTitle?: string;
  externalMeetUrl?: string;
  connectionState: LiveConnectionState;
  liveError: string | null;
  statusNotice?: string | null;
  isSoraSpeaking: boolean;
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

const WAVE_BARS = [0.4, 0.72, 1.0, 0.68, 0.9, 0.54, 0.82];

function formatElapsed(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function SoraMeetingRoom({
  meetingTitle = 'Réunion face à face · Babacar & Sora',
  externalMeetUrl,
  connectionState,
  liveError,
  statusNotice,
  isSoraSpeaking,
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
  const [notes, setNotes] = useState('');
  const [copiedMeet, setCopiedMeet] = useState(false);
  const [copiedNotes, setCopiedNotes] = useState(false);

  const cameraStreamRef = useRef<MediaStream | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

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

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, drawerTab, drawerOpen]);

  // Attach camera stream to video element when ready
  useEffect(() => {
    if (cameraOn && cameraVideoRef.current && cameraStreamRef.current) {
      cameraVideoRef.current.srcObject = cameraStreamRef.current;
    }
  }, [cameraOn, screenOn]);

  // Attach screen stream to video element when ready
  useEffect(() => {
    if (screenOn && screenVideoRef.current && screenStreamRef.current) {
      screenVideoRef.current.srcObject = screenStreamRef.current;
    }
  }, [screenOn]);

  // Stop local media tracks cleanly when leaving the meeting room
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
  const recentMessages = messages.slice(-24);

  return (
    <section
      aria-label="Salle de réunion intégrée Babacar et Sora"
      className="rounded-3xl bg-[#0F1417] text-[#F4F4F1] border border-[#232D33] shadow-[0_24px_60px_rgba(0,0,0,0.45)] overflow-hidden flex flex-col min-h-[560px]"
    >
      {/* Top Bar */}
      <div className="px-4 sm:px-6 py-3.5 border-b border-[#1E272D] flex flex-wrap items-center justify-between gap-3 bg-[#12181C]">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              isConnected
                ? 'bg-[#2DD4BF] animate-pulse'
                : isConnecting
                ? 'bg-[#FBBF24] animate-pulse'
                : 'bg-[#525E66]'
            }`}
          />
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-semibold text-white truncate">
              {meetingTitle}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#9BA6AE]">
              <span>
                {isConnected
                  ? `Sora est en ligne · ${formatElapsed(elapsedSec)}`
                  : isConnecting
                  ? 'Connexion en cours avec Sora…'
                  : 'Prêt à démarrer — clique sur Rejoindre avec Sora'}
              </span>
              {externalMeetUrl && (
                <>
                  <span aria-hidden="true">·</span>
                  <a
                    href={externalMeetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#2DD4BF] hover:underline"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Google Meet invités</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => void copyText(externalMeetUrl, 'meet')}
                    className="inline-flex items-center gap-1 text-[#CBD5E1] hover:text-white cursor-pointer"
                  >
                    {copiedMeet ? <Check className="w-3 h-3 text-[#2DD4BF]" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedMeet ? 'Copié' : 'Copier'}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLeave}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#CBD5E1] bg-[#1C242A] border border-[#2C3740] hover:bg-[#253038] hover:text-white transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
          <span>Fermer la salle</span>
        </button>
      </div>

      {/* Status / Errors */}
      {(liveError || cameraError || screenError || statusNotice) && (
        <div className="px-4 sm:px-6 py-2 bg-[#171F24] border-b border-[#222D34] text-xs flex flex-wrap items-center gap-x-4 gap-y-1">
          {liveError && <span className="text-[#FCA5A5]">{liveError}</span>}
          {cameraError && <span className="text-[#FCD34D]">{cameraError}</span>}
          {screenError && <span className="text-[#FCD34D]">{screenError}</span>}
          {statusNotice && !liveError && (
            <span className="text-[#7CE8DA]">{statusNotice}</span>
          )}
        </div>
      )}

      {/* Main Content Area: Stage + Collapsible Drawer */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Video Stage */}
        <div className="flex-1 p-3 sm:p-5 flex flex-col gap-3 min-w-0">
          {screenOn && (
            <div className="relative rounded-2xl overflow-hidden bg-black border border-[#2A353D] aspect-video max-h-[340px] w-full flex items-center justify-center">
              <video
                ref={screenVideoRef}
                autoPlay
                muted
                playsInline
                className="w-full h-full object-contain"
              />
              <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-black/70 text-[11px] font-medium text-white backdrop-blur-sm">
                Ton écran partagé
              </span>
              <button
                type="button"
                onClick={stopScreenShare}
                className="absolute bottom-3 right-3 px-3 py-1.5 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-medium cursor-pointer"
              >
                Arrêter le partage
              </button>
            </div>
          )}

          {/* Participant Tiles: Babacar & Sora */}
          <div
            className={`grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 ${
              screenOn ? 'h-44 sm:h-48' : 'flex-1 min-h-[300px] sm:min-h-[360px]'
            }`}
          >
            {/* Babacar Tile */}
            <div
              className={`relative rounded-2xl overflow-hidden border transition-all bg-gradient-to-b from-[#2A2033] via-[#1C1A24] to-[#13171B] flex items-center justify-center ${
                isConnected && micEnabled && clampedMic > 0.12
                  ? 'border-[#2DD4BF] shadow-[0_0_0_2px_rgba(45,212,191,0.3)]'
                  : 'border-[#28333B]'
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
                <div className="flex flex-col items-center justify-center p-4">
                  <div
                    className={`rounded-full overflow-hidden border-2 transition-transform duration-150 ${
                      screenOn ? 'w-20 h-20' : 'w-28 h-28 sm:w-36 sm:h-36'
                    } ${
                      isConnected && micEnabled && clampedMic > 0.12
                        ? 'border-[#2DD4BF] scale-[1.03]'
                        : 'border-white/20'
                    }`}
                  >
                    <img
                      src={BABACAR_AVATAR_SRC}
                      alt="Babacar Mbow"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              )}

              {/* Bottom left name tag */}
              <div className="absolute bottom-3 left-3 flex items-center gap-2 px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-sm text-xs font-medium text-white">
                <span>Babacar MBOW</span>
              </div>

              {/* Top right mic indicator */}
              <div
                className={`absolute top-3 right-3 w-7 h-7 rounded-full flex items-center justify-center ${
                  micEnabled && isConnected
                    ? 'bg-[#0F766E]/90 text-white'
                    : 'bg-black/60 text-[#FCA5A5]'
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
              className={`relative rounded-2xl overflow-hidden border transition-all bg-gradient-to-b from-[#13312E] via-[#132024] to-[#0E1418] flex flex-col items-center justify-center ${
                isSoraSpeaking
                  ? 'border-[#2DD4BF] shadow-[0_0_0_2px_rgba(45,212,191,0.45),0_0_32px_rgba(45,212,191,0.18)]'
                  : isConnected
                  ? 'border-[#214643]'
                  : 'border-[#28333B]'
              }`}
            >
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(45,212,191,0.16),transparent_62%)] transition-opacity duration-300 ${
                  isSoraSpeaking ? 'opacity-100' : isConnected ? 'opacity-50' : 'opacity-15'
                }`}
              />

              <div
                className={`relative z-10 rounded-full overflow-hidden border-2 transition-all duration-200 ${
                  screenOn ? 'w-20 h-20' : 'w-28 h-28 sm:w-36 sm:h-36'
                } ${
                  isSoraSpeaking
                    ? 'border-[#2DD4BF] scale-[1.04]'
                    : isConnected
                    ? 'border-[#2DD4BF]/50'
                    : 'border-white/20'
                }`}
              >
                <img
                  src="/sora-dialogue.png"
                  alt="Sora en réunion"
                  className="w-full h-full object-cover object-top"
                />
              </div>

              {isConnected && (
                <div
                  className="relative z-10 mt-3 flex items-center gap-1 h-5"
                  aria-hidden="true"
                >
                  {WAVE_BARS.map((w, i) => (
                    <span
                      key={i}
                      className={`w-1 rounded-full transition-all duration-150 ${
                        isSoraSpeaking ? 'bg-[#2DD4BF]' : 'bg-[#2DD4BF]/40'
                      }`}
                      style={{
                        height: isSoraSpeaking
                          ? `${Math.max(6, Math.round(w * 20))}px`
                          : '4px',
                      }}
                    />
                  ))}
                </div>
              )}

              {/* Bottom left Sora name tag */}
              <div className="absolute bottom-3 left-3 flex items-center gap-2 px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-sm text-xs font-medium text-white">
                <span>Sora</span>
                <span className="text-[10px] text-[#2DD4BF] font-semibold">
                  {isSoraSpeaking
                    ? 'Parle…'
                    : isConnected
                    ? 'En direct'
                    : isConnecting
                    ? 'Connexion…'
                    : 'Prête'}
                </span>
              </div>

              {/* Top right speaker status */}
              <div
                className={`absolute top-3 right-3 w-7 h-7 rounded-full flex items-center justify-center ${
                  soraVoiceEnabled ? 'bg-[#0F766E]/90 text-white' : 'bg-black/60 text-[#FCA5A5]'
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
            <p className="text-[11px] text-[#8E9CA5] text-center px-2">
              Ton appel de groupe Google Meet se déroule dans l’onglet Meet externe avec tes invités humains. Sora reste ici en direct avec toi pour co-animer, répondre et rédiger le compte-rendu.
            </p>
          )}
        </div>

        {/* Collapsible Side Drawer (Chat & Notes) */}
        {drawerOpen && (
          <aside className="w-full lg:w-80 xl:w-96 border-t lg:border-t-0 lg:border-l border-[#1E272D] bg-[#13191E] flex flex-col max-h-[340px] lg:max-h-none">
            <div className="flex border-b border-[#1E272D]">
              <button
                type="button"
                onClick={() => setDrawerTab('chat')}
                className={`flex-1 py-2.5 text-xs font-medium flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                  drawerTab === 'chat'
                    ? 'border-[#2DD4BF] text-white'
                    : 'border-transparent text-[#8B98A1] hover:text-white'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Discussion</span>
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('notes')}
                className={`flex-1 py-2.5 text-xs font-medium flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                  drawerTab === 'notes'
                    ? 'border-[#2DD4BF] text-white'
                    : 'border-transparent text-[#8B98A1] hover:text-white'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Notes</span>
              </button>
            </div>

            {drawerTab === 'chat' ? (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                  {recentMessages.length === 0 ? (
                    <p className="text-xs text-[#7D8A94] text-center py-6">
                      Parle au micro ou écris ici : Sora te répond en direct pendant la réunion.
                    </p>
                  ) : (
                    recentMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`rounded-xl px-3 py-2 text-xs leading-relaxed ${
                          msg.role === 'user'
                            ? 'bg-[#1F2C33] text-[#E6F4F2] ml-4'
                            : 'bg-[#172323] border border-[#233836] text-[#F1F5F4] mr-4'
                        }`}
                      >
                        <div className="text-[10px] font-semibold uppercase tracking-wide mb-0.5 text-[#2DD4BF]">
                          {msg.role === 'user' ? 'Babacar' : 'Sora'}
                        </div>
                        <div className="whitespace-pre-wrap break-words">
                          {msg.text}
                        </div>
                      </div>
                    ))
                  )}
                  <div ref={chatEndRef} />
                </div>

                <form
                  onSubmit={handleSendChat}
                  className="p-2.5 border-t border-[#1E272D] flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Envoyer un message à Sora…"
                    className="flex-1 min-w-0 rounded-xl bg-[#0E1317] border border-[#27323A] px-3 py-2 text-xs text-white placeholder-[#6B7A85] focus:outline-none focus:border-[#2DD4BF]"
                  />
                  <button
                    type="submit"
                    disabled={!chatInput.trim()}
                    aria-label="Envoyer"
                    className="w-8 h-8 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-40 text-white flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            ) : (
              <div className="flex-1 flex flex-col p-3 gap-2.5 min-h-0">
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Prends tes notes ici pendant la réunion (décisions, actions, questions…)"
                  className="flex-1 min-h-[140px] w-full resize-none rounded-xl bg-[#0E1317] border border-[#27323A] p-3 text-xs text-white placeholder-[#6B7A85] focus:outline-none focus:border-[#2DD4BF]"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!notes.trim()}
                    onClick={() => void copyText(notes, 'notes')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#2C3740] text-xs text-[#CBD5E1] hover:bg-[#1E272E] disabled:opacity-40 cursor-pointer"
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
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-xs font-medium text-white cursor-pointer"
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

      {/* Bottom Floating Call Dock */}
      <div className="px-4 py-3.5 border-t border-[#1E272D] bg-[#11161A] flex flex-wrap items-center justify-center gap-2 sm:gap-2.5">
        <button
          type="button"
          onClick={onToggleMic}
          title={micEnabled ? 'Couper le micro' : 'Activer le micro'}
          className={`h-11 px-4 rounded-full inline-flex items-center gap-2 text-xs font-medium transition-colors cursor-pointer ${
            micEnabled
              ? 'bg-[#212C33] text-white hover:bg-[#2B3942]'
              : 'bg-[#7F1D1D] text-white hover:bg-[#991B1B]'
          }`}
        >
          {micEnabled ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
          <span className="hidden sm:inline">{micEnabled ? 'Micro' : 'Muet'}</span>
        </button>

        <button
          type="button"
          onClick={() => void toggleCamera()}
          title={cameraOn ? 'Couper la caméra' : 'Activer la caméra'}
          className={`h-11 px-4 rounded-full inline-flex items-center gap-2 text-xs font-medium transition-colors cursor-pointer ${
            cameraOn
              ? 'bg-[#0F766E] text-white hover:bg-[#115E59]'
              : 'bg-[#212C33] text-white hover:bg-[#2B3942]'
          }`}
        >
          {cameraOn ? <Camera className="w-4 h-4" /> : <CameraOff className="w-4 h-4" />}
          <span className="hidden sm:inline">{cameraOn ? 'Caméra ON' : 'Caméra'}</span>
        </button>

        <button
          type="button"
          onClick={() => void toggleScreenShare()}
          title={screenOn ? 'Arrêter le partage d’écran' : 'Partager mon écran'}
          className={`h-11 px-4 rounded-full inline-flex items-center gap-2 text-xs font-medium transition-colors cursor-pointer ${
            screenOn
              ? 'bg-[#0F766E] text-white hover:bg-[#115E59]'
              : 'bg-[#212C33] text-white hover:bg-[#2B3942]'
          }`}
        >
          <MonitorUp className="w-4 h-4" />
          <span className="hidden sm:inline">{screenOn ? 'Partage ON' : 'Partager'}</span>
        </button>

        <button
          type="button"
          onClick={onToggleSoraVoice}
          title={soraVoiceEnabled ? 'Couper la voix de Sora' : 'Activer la voix de Sora'}
          className={`h-11 px-4 rounded-full inline-flex items-center gap-2 text-xs font-medium transition-colors cursor-pointer ${
            soraVoiceEnabled
              ? 'bg-[#212C33] text-white hover:bg-[#2B3942]'
              : 'bg-[#7F1D1D] text-white hover:bg-[#991B1B]'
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
            className="h-11 px-4 rounded-full inline-flex items-center gap-2 text-xs font-medium bg-[#3F321A] text-[#FCD34D] hover:bg-[#524121] cursor-pointer"
          >
            <Hand className="w-4 h-4" />
            <span className="hidden sm:inline">Parler</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setDrawerOpen((v) => !v)}
          className={`h-11 px-4 rounded-full inline-flex items-center gap-2 text-xs font-medium transition-colors cursor-pointer ${
            drawerOpen
              ? 'bg-[#1B3937] text-[#2DD4BF]'
              : 'bg-[#212C33] text-white hover:bg-[#2B3942]'
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          <span className="hidden sm:inline">Chat &amp; Notes</span>
        </button>

        {isConnected || isConnecting ? (
          <button
            type="button"
            onClick={onDisconnect}
            className="h-11 px-5 rounded-full inline-flex items-center gap-2 text-xs font-semibold bg-[#DC2626] hover:bg-[#B91C1C] text-white transition-colors cursor-pointer"
          >
            <PhoneOff className="w-4 h-4" />
            <span>Raccrocher</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onConnect}
            className="h-11 px-5 rounded-full inline-flex items-center gap-2 text-xs font-semibold bg-[#0F766E] hover:bg-[#115E59] text-white transition-colors cursor-pointer"
          >
            <PhoneCall className="w-4 h-4" />
            <span>Rejoindre avec Sora</span>
          </button>
        )}
      </div>
    </section>
  );
}
