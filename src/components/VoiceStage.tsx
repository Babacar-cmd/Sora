import { useEffect, useState } from 'react';
import {
  Mic,
  MicOff,
  Minimize2,
  Moon,
  Phone,
  PhoneOff,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BABACAR_AVATAR_SRC, BabacarAvatar } from './BabacarAvatar';
import { SoraAvatar } from './SoraAvatar';
import type {
  AudioInputDevice,
  LiveConnectionState,
} from '../hooks/useSoraLiveAudio';
import type { CommunicationMode, VoiceOption } from '../types/sora';

interface VoiceStageProps {
  mode: CommunicationMode;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
  connectionState: LiveConnectionState;
  liveError: string | null;
  statusNotice?: string | null;
  isSoraSpeaking: boolean;
  micLevel: number;
  micEnabled: boolean;
  soraVoiceEnabled: boolean;
  selectedVoice: string;
  voices: VoiceOption[];
  audioInputs?: AudioInputDevice[];
  selectedInputId?: string;
  activeInputLabel?: string | null;
  latestMessage?: { role: 'user' | 'sora'; text: string } | null;
  onSelectMode?: (nextMode: CommunicationMode) => void;
  onSelectInputDevice?: (deviceId: string) => void;
  onConnect: () => void;
  onDisconnect: () => void;
  onToggleMic: () => void;
  onToggleSoraVoice: () => void;
  onInterruptSora: () => void;
  onSelectVoice: (voiceId: string) => void;
}

const WAVE_WEIGHTS = [0.35, 0.58, 0.82, 1.0, 0.72, 0.94, 0.65, 0.88, 0.52, 0.38];

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function VoiceStage({
  mode,
  theme = 'light',
  onToggleTheme,
  connectionState,
  liveError,
  statusNotice,
  isSoraSpeaking,
  micLevel,
  micEnabled,
  soraVoiceEnabled,
  selectedVoice,
  voices,
  audioInputs = [],
  selectedInputId = '',
  activeInputLabel,
  latestMessage,
  onSelectMode,
  onSelectInputDevice,
  onConnect,
  onDisconnect,
  onToggleMic,
  onToggleSoraVoice,
  onInterruptSora,
  onSelectVoice,
}: VoiceStageProps) {
  const isConnected = connectionState === 'connected';
  const isConnecting = connectionState === 'connecting';
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (!isConnected) {
      setElapsedSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isConnected]);

  const statusLabel = isConnecting
    ? statusNotice || 'Établissement de la liaison vocale...'
    : isConnected
    ? statusNotice
      ? statusNotice
      : isSoraSpeaking
      ? 'Sora vous répond calmement — vous pouvez l’interrompre ou lui demander de raccrocher'
      : micEnabled
      ? 'En écoute silencieuse — parlez quand vous voulez, Sora attend votre demande'
      : 'Microphone coupé — réactivez le micro pour parler'
    : mode === 'voice'
    ? 'À ton écoute en silence, Babacar — démarre l’appel puis parle quand tu le souhaites'
    : 'Mode mixte — lance l’appel pour parler et écrire quand tu le souhaites';

  const clampedMic = Math.min(1, Math.max(0, micLevel));
  const isBabacarSpeaking = isConnected && micEnabled && clampedMic > 0.05 && !isSoraSpeaking;

  if (mode === 'voice') {
    const soraAmbientScale = isSoraSpeaking ? 1.08 : 1;
    const soraAmbientOpacity = isSoraSpeaking ? 0.24 : 0.08;
    const babacarAmbientScale = isConnected && micEnabled ? 1 + clampedMic * 0.14 : 1;
    const babacarAmbientOpacity = isBabacarSpeaking ? 0.24 : 0.07;

    return (
      <section
        aria-label="Conversation vocale plein écran entre Sora et Babacar"
        className="fixed inset-0 z-50 flex flex-col px-safe bg-[#F6F6F3] dark:bg-[#0E1113] bg-[radial-gradient(ellipse_at_top,_rgba(15,118,110,0.08)_0%,_rgba(246,246,243,0)_62%)] dark:bg-[radial-gradient(ellipse_at_top,_rgba(45,212,191,0.08)_0%,_rgba(14,17,19,0)_62%)] text-[#18181B] dark:text-[#F1F0EA] overflow-y-auto overscroll-contain"
      >
        {/* Top Floating Bar */}
        <header className="relative z-20 shrink-0 px-3 sm:px-6 pt-[max(0.65rem,env(safe-area-inset-top))] pb-2 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
            <span className="text-sm min-[380px]:text-base sm:text-lg font-bold tracking-tight text-[#18181B] dark:text-[#F5F4EF] whitespace-nowrap">
              Babacar · Sora
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-[#52525B] dark:text-[#A1A8B0] whitespace-nowrap">
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  isConnected
                    ? 'bg-[#0F766E] dark:bg-[#2DD4BF]'
                    : isConnecting
                    ? 'bg-amber-500'
                    : 'bg-[#A1A1AA] dark:bg-[#525B63]'
                }`}
              />
              {isConnected ? (
                <span className="font-mono tabular-nums text-[#0F766E] dark:text-[#2DD4BF]">
                  En appel · {formatDuration(elapsedSeconds)}
                </span>
              ) : isConnecting ? (
                <span>Connexion...</span>
              ) : (
                <span>Mode vocal</span>
              )}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto">
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={
                  theme === 'dark'
                    ? 'Passer en mode clair'
                    : 'Passer en mode sombre'
                }
                title={
                  theme === 'dark'
                    ? 'Passer en mode clair'
                    : 'Passer en mode sombre'
                }
                className="min-w-[40px] min-h-[40px] sm:min-w-[38px] sm:min-h-[38px] inline-flex items-center justify-center rounded-xl bg-white/90 dark:bg-[#161B1F] border border-[#E2E0D8] dark:border-[#283137] text-[#3F3F46] dark:text-[#D4D9DF] hover:text-[#18181B] dark:hover:text-white transition-colors cursor-pointer"
              >
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4 text-[#FBBF24]" />
                ) : (
                  <Moon className="w-4 h-4 text-[#0F766E]" />
                )}
              </button>
            )}

            {onSelectMode && (
              <div className="flex items-center gap-0.5 p-0.5 sm:p-1 bg-[#EAEAE3] dark:bg-[#171D22] border border-transparent dark:border-[#262F35] rounded-xl">
                <button
                  type="button"
                  onClick={() => onSelectMode('text')}
                  className="min-h-[36px] sm:min-h-[34px] px-2 min-[380px]:px-2.5 sm:px-3 py-1 text-xs font-medium rounded-lg text-[#52525B] dark:text-[#A1A8B0] hover:text-[#18181B] dark:hover:text-white transition-colors cursor-pointer"
                >
                  Écrit
                </button>
                <button
                  type="button"
                  onClick={() => onSelectMode('voice')}
                  className="min-h-[36px] sm:min-h-[34px] px-2 min-[380px]:px-2.5 sm:px-3 py-1 text-xs font-medium rounded-lg bg-white dark:bg-[#232B31] text-[#18181B] dark:text-white shadow-xs cursor-pointer"
                >
                  Vocal
                </button>
                <button
                  type="button"
                  onClick={() => onSelectMode('mixed')}
                  className="min-h-[36px] sm:min-h-[34px] px-2 min-[380px]:px-2.5 sm:px-3 py-1 text-xs font-medium rounded-lg text-[#52525B] dark:text-[#A1A8B0] hover:text-[#18181B] dark:hover:text-white transition-colors cursor-pointer inline-flex items-center gap-1"
                  title="Revenir au fil mixte écrit + vocal"
                >
                  <Minimize2 className="w-3 h-3 hidden sm:inline" />
                  <span>Mixte</span>
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Full-Screen Face-to-Face Dialogue Stage (Babacar on left facing right ↔ Sora on right facing left) */}
        <div className="relative flex-1 min-h-[160px] sm:min-h-[240px] w-full flex items-center justify-center px-3 sm:px-6 lg:px-8 py-1.5 sm:py-2">
          <div className="w-full max-w-4xl xl:max-w-5xl h-full max-h-[46dvh] sm:max-h-[58dvh] lg:max-h-[62dvh] [@media(max-height:540px)]:max-h-[38dvh] min-h-[155px] sm:min-h-[240px] grid grid-cols-2 gap-2 sm:gap-4 lg:gap-5 items-stretch">
            {/* Babacar Studio Portrait Card (Left, facing right toward Sora) */}
            <div
              className={`relative rounded-2xl sm:rounded-3xl overflow-hidden bg-gradient-to-b from-[#E5EFEA] via-[#EBE6D8] to-[#DDD5C4] dark:from-[#1A2625] dark:via-[#161D20] dark:to-[#111619] transition-all duration-300 shadow-[0_14px_38px_rgba(24,24,27,0.09)] dark:shadow-[0_16px_42px_rgba(0,0,0,0.45)] ${
                isBabacarSpeaking
                  ? 'ring-2 ring-[#0F766E] dark:ring-[#2DD4BF]'
                  : 'ring-1 ring-[#DEDAD0] dark:ring-[#283238]'
              }`}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-1/2 w-[78%] h-[78%] rounded-full bg-[#0F766E] dark:bg-[#2DD4BF] blur-3xl transition-all duration-150 ease-out"
                style={{
                  transform: `translate(-50%, -50%) scale(${babacarAmbientScale})`,
                  opacity: babacarAmbientOpacity,
                }}
              />

              <img
                src={BABACAR_AVATAR_SRC}
                alt="Photo de profil de Babacar Mbow en tenue traditionnelle sénégalaise"
                referrerPolicy="no-referrer"
                className={`relative z-10 w-full h-full object-contain object-bottom pt-2 sm:pt-5 select-none drop-shadow-[0_14px_26px_rgba(24,24,27,0.14)] transition-transform duration-200 ease-out ${
                  isBabacarSpeaking ? 'scale-[1.02]' : 'scale-100'
                }`}
              />

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-20 sm:h-28 z-10 bg-gradient-to-t from-black/80 via-black/35 to-transparent"
              />

              <div className="absolute inset-x-0 bottom-0 z-20 p-2.5 sm:p-5 flex items-end justify-between gap-1.5 sm:gap-2">
                <div className="min-w-0">
                  <p className="text-xs min-[380px]:text-sm sm:text-base font-semibold text-white tracking-tight truncate">
                    Babacar Mbow
                  </p>
                  <p className="text-[10.5px] sm:text-xs text-white/80 truncate">
                    {!isConnected
                      ? 'Vous'
                      : !micEnabled
                      ? 'Micro coupé'
                      : isBabacarSpeaking
                      ? 'Vous parlez'
                      : 'Micro actif'}
                  </p>
                </div>
                {isConnected && micEnabled && (
                  <div className="flex items-end gap-0.5 h-4 shrink-0" aria-hidden="true">
                    {[0.55, 0.95, 0.68].map((w, idx) => (
                      <span
                        key={idx}
                        className={`w-1 h-3.5 rounded-full origin-bottom transition-transform duration-75 ${
                          clampedMic > 0.05 ? 'bg-[#2DD4BF]' : 'bg-white/40'
                        }`}
                        style={{
                          transform: `scaleY(${Math.max(0.25, Math.min(1, clampedMic * 1.6 * w))})`,
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Sora Studio Portrait Card (Right, facing left toward Babacar) */}
            <div
              className={`relative rounded-2xl sm:rounded-3xl overflow-hidden bg-gradient-to-b from-[#E5EFEA] via-[#EBE6D8] to-[#DDD5C4] dark:from-[#1A2625] dark:via-[#161D20] dark:to-[#111619] transition-all duration-300 shadow-[0_14px_38px_rgba(24,24,27,0.09)] dark:shadow-[0_16px_42px_rgba(0,0,0,0.45)] ${
                isSoraSpeaking
                  ? 'ring-2 ring-[#0F766E] dark:ring-[#2DD4BF]'
                  : 'ring-1 ring-[#DEDAD0] dark:ring-[#283238]'
              }`}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-1/2 w-[78%] h-[78%] rounded-full bg-[#0F766E] dark:bg-[#2DD4BF] blur-3xl transition-all duration-200 ease-out"
                style={{
                  transform: `translate(-50%, -50%) scale(${soraAmbientScale})`,
                  opacity: soraAmbientOpacity,
                }}
              />

              <img
                src="/sora-dialogue.png"
                alt="Photo de profil de Sora en dialogue face à face"
                referrerPolicy="no-referrer"
                className={`relative z-10 w-full h-full object-contain object-bottom pt-2 sm:pt-5 select-none drop-shadow-[0_14px_26px_rgba(24,24,27,0.14)] transition-transform duration-300 ease-out ${
                  isSoraSpeaking ? 'scale-[1.02]' : 'scale-100'
                }`}
              />

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-20 sm:h-28 z-10 bg-gradient-to-t from-black/80 via-black/35 to-transparent"
              />

              <div className="absolute inset-x-0 bottom-0 z-20 p-2.5 sm:p-5 flex items-end justify-between gap-1.5 sm:gap-2">
                <div className="min-w-0">
                  <p className="text-xs min-[380px]:text-sm sm:text-base font-semibold text-white tracking-tight truncate">
                    Sora
                  </p>
                  <p className="text-[10.5px] sm:text-xs text-white/80 truncate">
                    {isSoraSpeaking
                      ? 'Parle maintenant'
                      : isConnected
                      ? 'À l’écoute'
                      : 'Conseillère'}
                  </p>
                </div>
                {isSoraSpeaking && (
                  <div className="flex items-end gap-0.5 h-4 shrink-0" aria-hidden="true">
                    {[0, 1, 2].map((bar) => (
                      <span
                        key={bar}
                        className="w-1 h-3.5 rounded-full bg-[#2DD4BF] animate-sora-cadence"
                        style={{ animationDelay: `${bar * 120}ms` }}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Dock: Live Subtitles, Acoustic Equalizer & Call Controls */}
        <footer className="relative z-20 shrink-0 px-3 sm:px-6 pb-[max(1rem,env(safe-area-inset-bottom))] pt-1.5 sm:pt-2 flex flex-col items-center gap-2 sm:gap-3">
          {latestMessage && latestMessage.text.trim() && (
            <div className="w-full max-w-2xl px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-2xl bg-white/85 dark:bg-[#161B1F]/90 backdrop-blur-md border border-[#E6E5DF] dark:border-[#262F35] text-center shadow-xs">
              <p className="text-[10.5px] sm:text-[11px] font-medium uppercase tracking-wide text-[#0F766E] dark:text-[#2DD4BF] mb-0.5">
                {latestMessage.role === 'sora' ? 'Sora' : 'Babacar'}
              </p>
              <p className="text-xs sm:text-sm text-[#18181B] dark:text-[#F1F0EA] leading-relaxed line-clamp-2">
                {latestMessage.text}
              </p>
            </div>
          )}

          <div className="w-full max-w-xl flex flex-col items-center gap-2.5 sm:gap-3">
            <p className="text-xs sm:text-sm text-[#52525B] dark:text-[#A1A8B0] text-center leading-relaxed px-1">
              {statusLabel}
            </p>

            {isConnected && (
              <div className="flex items-center gap-3 w-full max-w-xs">
                <div className="flex items-center gap-1 h-5" aria-hidden="true">
                  {WAVE_WEIGHTS.map((weight, idx) => {
                    const levelScale = micEnabled
                      ? Math.max(0.18, Math.min(1, micLevel * 1.45 * weight))
                      : 0.14;
                    return (
                      <span
                        key={idx}
                        className={`w-1 h-4 rounded-full origin-center transition-transform duration-75 ${
                          isSoraSpeaking
                            ? 'bg-[#0F766E] dark:bg-[#2DD4BF] animate-sora-cadence'
                            : micEnabled && micLevel > 0.05
                            ? 'bg-[#0F766E] dark:bg-[#2DD4BF]'
                            : 'bg-[#D6D5CE] dark:bg-[#2E373E]'
                        }`}
                        style={
                          isSoraSpeaking
                            ? { animationDelay: `${idx * 75}ms` }
                            : { transform: `scaleY(${levelScale})` }
                        }
                      />
                    );
                  })}
                </div>

                <div className="flex-1 h-1.5 bg-[#E6E5DF] dark:bg-[#252D33] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#0F766E] dark:bg-[#2DD4BF] transition-transform duration-75 origin-left"
                    style={{
                      transform: `scaleX(${
                        micEnabled ? Math.max(0.03, micLevel) : 0
                      })`,
                    }}
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
              <span className="text-[#71717A] dark:text-[#9CA3AF]">Voix :</span>
              {voices.length > 1 ? (
                <select
                  id="voice-select-fullscreen"
                  aria-label="Voix de Sora"
                  value={selectedVoice}
                  disabled={isConnecting}
                  onChange={(e) => onSelectVoice(e.target.value)}
                  className="min-h-[40px] sm:min-h-0 text-base sm:text-xs px-3 py-1.5 bg-white dark:bg-[#161B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] disabled:opacity-60 focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF] max-w-full"
                >
                  {voices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label} — {v.description}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="px-2.5 py-1 bg-white/80 dark:bg-[#161B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] font-medium">
                  {voices[0]?.label || 'Sora · Voix humaine apaisée'}
                </span>
              )}
            </div>

            {isConnected && (audioInputs.length > 1 || activeInputLabel) && (
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                <label
                  htmlFor="mic-select-fullscreen"
                  className="text-[#71717A] dark:text-[#9CA3AF]"
                >
                  Micro :
                </label>
                {audioInputs.length > 1 && onSelectInputDevice ? (
                  <select
                    id="mic-select-fullscreen"
                    value={selectedInputId}
                    onChange={(e) => onSelectInputDevice(e.target.value)}
                    className="min-h-[38px] sm:min-h-0 text-sm sm:text-xs px-2.5 py-1 bg-white/90 dark:bg-[#161B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF] max-w-[260px] truncate"
                  >
                    <option value="">
                      Auto ({activeInputLabel || 'écouteurs prioritaires'})
                    </option>
                    {audioInputs.map((inp) => (
                      <option key={inp.deviceId} value={inp.deviceId}>
                        {inp.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="text-[#52525B] dark:text-[#A1A8B0] truncate max-w-[240px]">
                    {activeInputLabel}
                  </span>
                )}
              </div>
            )}

            {liveError && (
              <p className="text-xs text-[#B91C1C] dark:text-[#FCA5A5] text-center" role="alert">
                {liveError}
              </p>
            )}

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center justify-center gap-2 sm:gap-2.5 w-full">
              {!isConnected ? (
                <>
                  <button
                    type="button"
                    disabled={isConnecting}
                    onClick={onConnect}
                    className={`${
                      isConnecting ? 'col-span-1' : 'col-span-2 sm:col-span-1'
                    } w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2.5 px-6 sm:px-7 py-3 text-sm font-medium rounded-2xl bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 shadow-sm cursor-pointer`}
                  >
                    <Phone className="w-4 h-4" />
                    <span>
                      {isConnecting
                        ? 'Connexion...'
                        : connectionState === 'error'
                        ? 'Réessayer l’appel'
                        : 'Démarrer l’appel'}
                    </span>
                  </button>
                  {isConnecting && (
                    <button
                      type="button"
                      onClick={onDisconnect}
                      className="col-span-1 w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium rounded-2xl border border-[#DCDCD5] dark:border-[#2C353C] bg-white dark:bg-[#181E23] text-[#18181B] dark:text-[#F1F0EA] hover:bg-[#EFEFE9] dark:hover:bg-[#20282F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <PhoneOff className="w-4 h-4" />
                      <span>Annuler</span>
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onToggleMic}
                    aria-pressed={micEnabled}
                    className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2.5 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      micEnabled
                        ? 'bg-white dark:bg-[#181E23] text-[#18181B] dark:text-[#F1F0EA] border-[#DCDCD5] dark:border-[#2C353C] hover:bg-[#EFEFE9] dark:hover:bg-[#20282F]'
                        : 'bg-[#FEF2F2] dark:bg-[#2C1618] text-[#B91C1C] dark:text-[#FCA5A5] border-[#FECACA] dark:border-[#7F1D1D]'
                    }`}
                  >
                    {micEnabled ? (
                      <Mic className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
                    ) : (
                      <MicOff className="w-4 h-4" />
                    )}
                    <span>{micEnabled ? 'Couper micro' : 'Activer micro'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleSoraVoice}
                    aria-pressed={soraVoiceEnabled}
                    className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2.5 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      soraVoiceEnabled
                        ? 'bg-white dark:bg-[#181E23] text-[#18181B] dark:text-[#F1F0EA] border-[#DCDCD5] dark:border-[#2C353C] hover:bg-[#EFEFE9] dark:hover:bg-[#20282F]'
                        : 'bg-[#FEF2F2] dark:bg-[#2C1618] text-[#B91C1C] dark:text-[#FCA5A5] border-[#FECACA] dark:border-[#7F1D1D]'
                    }`}
                  >
                    {soraVoiceEnabled ? (
                      <Volume2 className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
                    ) : (
                      <VolumeX className="w-4 h-4" />
                    )}
                    <span>{soraVoiceEnabled ? 'Couper voix' : 'Activer voix'}</span>
                  </button>

                  {isSoraSpeaking && (
                    <button
                      type="button"
                      onClick={onInterruptSora}
                      className="col-span-2 sm:col-span-1 min-h-[44px] px-4 py-2.5 text-xs font-medium rounded-xl border border-[#DCDCD5] dark:border-[#2C353C] bg-white dark:bg-[#181E23] text-[#18181B] dark:text-[#F1F0EA] hover:bg-[#EFEFE9] dark:hover:bg-[#20282F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Interrompre
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onDisconnect}
                    className="col-span-2 sm:col-span-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-medium rounded-xl bg-[#18181B] dark:bg-[#B91C1C] text-white hover:bg-[#27272A] dark:hover:bg-[#991B1B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <PhoneOff className="w-4 h-4" />
                    <span>Raccrocher</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </footer>
      </section>
    );
  }

  return (
    <section
      aria-label="Espace vocal avec Sora et Babacar"
      className="bg-gradient-to-br from-white via-white to-[#F4F8F7] dark:from-[#161B1F] dark:via-[#151A1E] dark:to-[#131C1B] border border-[#E4E2DA] dark:border-[#262F35] rounded-2xl shadow-[0_6px_22px_rgba(24,24,27,0.04)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.3)] transition-colors p-3.5 sm:p-5"
    >
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 sm:gap-5">
        <div className="flex flex-col min-[420px]:flex-row items-start sm:items-center gap-3 sm:gap-4 min-w-0">
          {/* Paired Face-to-Face Duo Studio Avatars: Babacar (facing right) ↔ Sora (facing left) */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="relative z-10">
              <BabacarAvatar
                size="md"
                facing="right"
                isSpeaking={isBabacarSpeaking}
                micLevel={isConnected && micEnabled ? micLevel : 0}
              />
            </div>
            <div className="relative z-20">
              <SoraAvatar
                size="md"
                pose="dialogue"
                facing="left"
                isSpeaking={isSoraSpeaking}
                micLevel={0}
              />
            </div>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h2 className="text-[15px] sm:text-base font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                Conversation vocale · Babacar &amp; Sora
              </h2>
              {isConnected && (
                <span className="text-xs font-mono tabular-nums text-[#0F766E] dark:text-[#2DD4BF]">
                  · {formatDuration(elapsedSeconds)}
                </span>
              )}
            </div>

            <p className="mt-1 text-xs sm:text-sm text-[#52525B] dark:text-[#A1A8B0] leading-relaxed max-w-lg">
              {statusLabel}
            </p>

            {/* Real acoustic equalizer & mic feedback when call is connected */}
            {isConnected && (
              <div className="mt-3 flex items-center gap-3 max-w-sm">
                <div
                  className="flex items-center gap-1 h-5"
                  aria-hidden="true"
                >
                  {WAVE_WEIGHTS.map((weight, idx) => {
                    const levelScale = micEnabled
                      ? Math.max(0.18, Math.min(1, micLevel * 1.45 * weight))
                      : 0.14;
                    return (
                      <span
                        key={idx}
                        className={`w-1 h-4 rounded-full origin-center transition-transform duration-75 ${
                          isSoraSpeaking
                            ? 'bg-[#0F766E] dark:bg-[#2DD4BF] animate-sora-cadence'
                            : micEnabled && micLevel > 0.05
                            ? 'bg-[#0F766E] dark:bg-[#2DD4BF]'
                            : 'bg-[#D6D5CE] dark:bg-[#2E373E]'
                        }`}
                        style={
                          isSoraSpeaking
                            ? { animationDelay: `${idx * 75}ms` }
                            : { transform: `scaleY(${levelScale})` }
                        }
                      />
                    );
                  })}
                </div>

                <div className="flex-1 h-1.5 bg-[#EFEFE9] dark:bg-[#252D33] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#0F766E] dark:bg-[#2DD4BF] transition-transform duration-75 origin-left"
                    style={{
                      transform: `scaleX(${
                        micEnabled ? Math.max(0.03, micLevel) : 0
                      })`,
                    }}
                  />
                </div>
                <span className="text-[11px] text-[#71717A] dark:text-[#9CA3AF] whitespace-nowrap">
                  {isSoraSpeaking
                    ? 'Sora parle'
                    : micEnabled
                    ? 'Micro actif'
                    : 'Micro coupé'}
                </span>
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs min-w-0">
              <div className="flex items-center gap-2 min-w-0 max-w-full">
                <span className="text-[#71717A] dark:text-[#9CA3AF] shrink-0">
                  Voix :
                </span>
                {voices.length > 1 ? (
                  <select
                    id="voice-select"
                    aria-label="Voix de Sora"
                    value={selectedVoice}
                    disabled={isConnecting}
                    onChange={(e) => onSelectVoice(e.target.value)}
                    className="min-h-[40px] sm:min-h-0 min-w-0 max-w-full text-base sm:text-xs px-2.5 py-1.5 bg-[#F6F6F3] dark:bg-[#1B2126] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg text-[#18181B] dark:text-[#F1F0EA] disabled:opacity-60 focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF] truncate"
                  >
                    {voices.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label} — {v.description}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="px-2.5 py-1 bg-[#F6F6F3] dark:bg-[#1B2126] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg text-[#18181B] dark:text-[#F1F0EA] font-medium truncate">
                    {voices[0]?.label || 'Sora · Voix humaine apaisée'}
                  </span>
                )}
              </div>

              {isConnected && (audioInputs.length > 1 || activeInputLabel) && (
                <div className="flex items-center gap-2 min-w-0">
                  <label
                    htmlFor="mic-select-mixed"
                    className="text-[#71717A] dark:text-[#9CA3AF] shrink-0"
                  >
                    Micro :
                  </label>
                  {audioInputs.length > 1 && onSelectInputDevice ? (
                    <select
                      id="mic-select-mixed"
                      value={selectedInputId}
                      onChange={(e) => onSelectInputDevice(e.target.value)}
                      className="min-h-[40px] sm:min-h-0 text-sm sm:text-xs px-2.5 py-1.5 bg-[#F6F6F3] dark:bg-[#1B2126] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg text-[#18181B] dark:text-[#F1F0EA] focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF] max-w-[230px] truncate"
                    >
                      <option value="">
                        Auto ({activeInputLabel || 'écouteurs prioritaires'})
                      </option>
                      {audioInputs.map((inp) => (
                        <option key={inp.deviceId} value={inp.deviceId}>
                          {inp.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-[#52525B] dark:text-[#A1A8B0] truncate max-w-[220px]">
                      {activeInputLabel}
                    </span>
                  )}
                </div>
              )}
            </div>

            {liveError && (
              <p className="mt-2.5 text-xs text-[#B91C1C] dark:text-[#FCA5A5]" role="alert">
                {liveError}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full xl:w-auto shrink-0">
          {!isConnected ? (
            <>
              <button
                type="button"
                disabled={isConnecting}
                onClick={onConnect}
                className={`${
                  isConnecting ? 'col-span-1' : 'col-span-2 sm:col-span-1'
                } w-full sm:w-auto min-h-[46px] sm:min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium rounded-xl bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer`}
              >
                <Phone className="w-4 h-4" />
                <span>
                  {isConnecting
                    ? 'Connexion...'
                    : connectionState === 'error'
                    ? 'Réessayer l’appel'
                    : 'Démarrer l’appel'}
                </span>
              </button>
              {isConnecting && (
                <button
                  type="button"
                  onClick={onDisconnect}
                  className="col-span-1 w-full sm:w-auto min-h-[46px] sm:min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-xl border border-[#DCDCD5] dark:border-[#2C353C] bg-white dark:bg-[#1C2328] text-[#18181B] dark:text-[#F1F0EA] hover:bg-[#EFEFE9] dark:hover:bg-[#242D33] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <PhoneOff className="w-4 h-4" />
                  <span>Annuler</span>
                </button>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onToggleMic}
                aria-pressed={micEnabled}
                className={`min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  micEnabled
                    ? 'bg-[#F6F6F3] dark:bg-[#1C2328] text-[#18181B] dark:text-[#F1F0EA] border-[#DCDCD5] dark:border-[#2C353C] hover:bg-[#EFEFE9] dark:hover:bg-[#242D33]'
                    : 'bg-[#FEF2F2] dark:bg-[#2C1618] text-[#B91C1C] dark:text-[#FCA5A5] border-[#FECACA] dark:border-[#7F1D1D]'
                }`}
              >
                {micEnabled ? (
                  <Mic className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                ) : (
                  <MicOff className="w-3.5 h-3.5" />
                )}
                <span>{micEnabled ? 'Couper micro' : 'Activer micro'}</span>
              </button>

              <button
                type="button"
                onClick={onToggleSoraVoice}
                aria-pressed={soraVoiceEnabled}
                className={`min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  soraVoiceEnabled
                    ? 'bg-[#F6F6F3] dark:bg-[#1C2328] text-[#18181B] dark:text-[#F1F0EA] border-[#DCDCD5] dark:border-[#2C353C] hover:bg-[#EFEFE9] dark:hover:bg-[#242D33]'
                    : 'bg-[#FEF2F2] dark:bg-[#2C1618] text-[#B91C1C] dark:text-[#FCA5A5] border-[#FECACA] dark:border-[#7F1D1D]'
                }`}
              >
                {soraVoiceEnabled ? (
                  <Volume2 className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
                <span>{soraVoiceEnabled ? 'Couper voix' : 'Activer voix'}</span>
              </button>

              {isSoraSpeaking && (
                <button
                  type="button"
                  onClick={onInterruptSora}
                  className="col-span-2 sm:col-span-1 min-h-[44px] sm:min-h-[38px] px-3.5 py-2 text-xs font-medium rounded-xl border border-[#DCDCD5] dark:border-[#2C353C] bg-white dark:bg-[#1C2328] text-[#18181B] dark:text-[#F1F0EA] hover:bg-[#EFEFE9] dark:hover:bg-[#242D33] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Interrompre
                </button>
              )}

              <button
                type="button"
                onClick={onDisconnect}
                className="col-span-2 sm:col-span-1 min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium rounded-xl bg-[#18181B] dark:bg-[#B91C1C] text-white hover:bg-[#27272A] dark:hover:bg-[#991B1B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <PhoneOff className="w-3.5 h-3.5" />
                <span>Raccrocher</span>
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
