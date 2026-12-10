import { useEffect, useState } from 'react';
import {
  Mic,
  MicOff,
  Minimize2,
  Phone,
  PhoneOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SoraAvatar } from './SoraAvatar';
import type {
  AudioInputDevice,
  LiveConnectionState,
} from '../hooks/useSoraLiveAudio';
import type { CommunicationMode, VoiceOption } from '../types/sora';

interface VoiceStageProps {
  mode: CommunicationMode;
  connectionState: LiveConnectionState;
  liveError: string | null;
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
  connectionState,
  liveError,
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
    ? 'Établissement de la liaison vocale...'
    : isConnected
    ? isSoraSpeaking
      ? 'Sora vous répond — vous pouvez l’interrompre ou lui demander de raccrocher'
      : micEnabled
      ? 'À l’écoute — parlez naturellement, dites « raccroche » quand vous voulez terminer'
      : 'Microphone coupé — réactivez le micro pour parler'
    : mode === 'voice'
    ? 'Prête à t’écouter, Babacar — comment vas-tu aujourd’hui ?'
    : 'Mode mixte — lance l’appel, Babacar, pour parler et écrire dans le même fil';

  if (mode === 'voice') {
    const clampedMic = Math.min(1, Math.max(0, micLevel));
    const ambientScale = isSoraSpeaking
      ? 1.08
      : isConnected && micEnabled
      ? 1 + clampedMic * 0.14
      : 1;
    const ambientOpacity = isSoraSpeaking
      ? 0.24
      : isConnected && micEnabled && clampedMic > 0.05
      ? 0.18
      : 0.08;

    return (
      <section
        aria-label="Conversation vocale plein écran avec Sora"
        className="fixed inset-0 z-50 flex flex-col bg-[#F6F6F3] text-[#18181B] overflow-hidden"
      >
        {/* Top Floating Bar */}
        <header className="relative z-20 shrink-0 px-4 sm:px-6 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-lg font-bold tracking-tight text-[#18181B]">
              Sora
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52525B]">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isConnected
                    ? 'bg-[#0F766E]'
                    : isConnecting
                    ? 'bg-amber-500'
                    : 'bg-[#A1A1AA]'
                }`}
              />
              {isConnected ? (
                <span className="font-mono tabular-nums text-[#0F766E]">
                  En appel · {formatDuration(elapsedSeconds)}
                </span>
              ) : isConnecting ? (
                <span>Connexion...</span>
              ) : (
                <span>Mode vocal</span>
              )}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onSelectMode && (
              <div className="flex items-center gap-0.5 p-1 bg-[#EAEAE3] rounded-xl">
                <button
                  type="button"
                  onClick={() => onSelectMode('text')}
                  className="min-h-[34px] px-2.5 sm:px-3 py-1 text-xs font-medium rounded-lg text-[#52525B] hover:text-[#18181B] transition-colors cursor-pointer"
                >
                  Écrit
                </button>
                <button
                  type="button"
                  onClick={() => onSelectMode('voice')}
                  className="min-h-[34px] px-2.5 sm:px-3 py-1 text-xs font-medium rounded-lg bg-white text-[#18181B] shadow-xs cursor-pointer"
                >
                  Vocal
                </button>
                <button
                  type="button"
                  onClick={() => onSelectMode('mixed')}
                  className="min-h-[34px] px-2.5 sm:px-3 py-1 text-xs font-medium rounded-lg text-[#52525B] hover:text-[#18181B] transition-colors cursor-pointer inline-flex items-center gap-1"
                  title="Revenir au fil mixte écrit + vocal"
                >
                  <Minimize2 className="w-3 h-3 hidden sm:inline" />
                  <span>Mixte</span>
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Full-Screen Portrait Stage */}
        <div className="relative flex-1 min-h-0 w-full flex items-end justify-center overflow-hidden px-3 sm:px-8">
          {/* Subtle responsive voice halo behind Sora's silhouette */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/2 w-[min(78vw,540px)] h-[min(78vw,540px)] rounded-full bg-[#0F766E] blur-3xl transition-all duration-200 ease-out"
            style={{
              transform: `translate(-50%, -50%) scale(${ambientScale})`,
              opacity: ambientOpacity,
            }}
          />

          <img
            src="/sora-avatar.png"
            alt="Photo de profil officielle de Sora"
            referrerPolicy="no-referrer"
            className={`relative z-10 h-full max-h-[82dvh] w-auto max-w-full object-contain object-bottom select-none drop-shadow-[0_18px_40px_rgba(24,24,27,0.08)] transition-transform duration-300 ease-out ${
              isSoraSpeaking ? 'scale-[1.015]' : 'scale-100'
            }`}
          />

          {/* Bottom soft gradient fade so docked controls remain crisp over her robe */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-44 sm:h-52 z-10 bg-gradient-to-t from-[#F6F6F3] via-[#F6F6F3]/85 to-transparent"
          />
        </div>

        {/* Bottom Dock: Live Subtitles, Acoustic Equalizer & Call Controls */}
        <footer className="relative z-20 shrink-0 px-4 sm:px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2 flex flex-col items-center gap-3">
          {latestMessage && latestMessage.text.trim() && (
            <div className="w-full max-w-2xl px-4 py-2.5 rounded-2xl bg-white/85 backdrop-blur-md border border-[#E6E5DF] text-center shadow-xs">
              <p className="text-[11px] font-medium uppercase tracking-wide text-[#0F766E] mb-0.5">
                {latestMessage.role === 'sora' ? 'Sora' : 'Vous'}
              </p>
              <p className="text-xs sm:text-sm text-[#18181B] leading-relaxed line-clamp-2">
                {latestMessage.text}
              </p>
            </div>
          )}

          <div className="w-full max-w-xl flex flex-col items-center gap-3">
            <p className="text-xs sm:text-sm text-[#52525B] text-center leading-relaxed">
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
                            ? 'bg-[#0F766E] animate-sora-cadence'
                            : micEnabled && micLevel > 0.05
                            ? 'bg-[#0F766E]'
                            : 'bg-[#D6D5CE]'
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

                <div className="flex-1 h-1.5 bg-[#E6E5DF] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#0F766E] transition-transform duration-75 origin-left"
                    style={{
                      transform: `scaleX(${
                        micEnabled ? Math.max(0.03, micLevel) : 0
                      })`,
                    }}
                  />
                </div>
              </div>
            )}

            {!isConnected && (
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                <label htmlFor="voice-select-fullscreen" className="text-[#71717A]">
                  Voix :
                </label>
                <select
                  id="voice-select-fullscreen"
                  value={selectedVoice}
                  disabled={isConnecting}
                  onChange={(e) => onSelectVoice(e.target.value)}
                  className="min-h-[40px] sm:min-h-0 text-base sm:text-xs px-3 py-1.5 bg-white border border-[#DCDCD5] rounded-lg text-[#18181B] disabled:opacity-60 focus:outline-none focus:border-[#0F766E] max-w-full"
                >
                  {voices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label} — {v.description}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {isConnected && (audioInputs.length > 1 || activeInputLabel) && (
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                <label htmlFor="mic-select-fullscreen" className="text-[#71717A]">
                  Micro :
                </label>
                {audioInputs.length > 1 && onSelectInputDevice ? (
                  <select
                    id="mic-select-fullscreen"
                    value={selectedInputId}
                    onChange={(e) => onSelectInputDevice(e.target.value)}
                    className="min-h-[38px] sm:min-h-0 text-sm sm:text-xs px-2.5 py-1 bg-white/90 border border-[#DCDCD5] rounded-lg text-[#18181B] focus:outline-none focus:border-[#0F766E] max-w-[260px] truncate"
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
                  <span className="text-[#52525B] truncate max-w-[240px]">
                    {activeInputLabel}
                  </span>
                )}
              </div>
            )}

            {liveError && (
              <p className="text-xs text-[#B91C1C] text-center" role="alert">
                {liveError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2.5 w-full">
              {!isConnected ? (
                <button
                  type="button"
                  disabled={isConnecting}
                  onClick={onConnect}
                  className="min-h-[48px] inline-flex items-center justify-center gap-2.5 px-7 py-3 text-sm font-medium rounded-2xl bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 shadow-sm cursor-pointer"
                >
                  <Phone className="w-4 h-4" />
                  <span>{isConnecting ? 'Connexion...' : 'Démarrer l’appel'}</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onToggleMic}
                    aria-pressed={micEnabled}
                    className={`min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      micEnabled
                        ? 'bg-white text-[#18181B] border-[#DCDCD5] hover:bg-[#EFEFE9]'
                        : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                    }`}
                  >
                    {micEnabled ? (
                      <Mic className="w-4 h-4 text-[#0F766E]" />
                    ) : (
                      <MicOff className="w-4 h-4" />
                    )}
                    <span>{micEnabled ? 'Couper micro' : 'Activer micro'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleSoraVoice}
                    aria-pressed={soraVoiceEnabled}
                    className={`min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      soraVoiceEnabled
                        ? 'bg-white text-[#18181B] border-[#DCDCD5] hover:bg-[#EFEFE9]'
                        : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                    }`}
                  >
                    {soraVoiceEnabled ? (
                      <Volume2 className="w-4 h-4 text-[#0F766E]" />
                    ) : (
                      <VolumeX className="w-4 h-4" />
                    )}
                    <span>{soraVoiceEnabled ? 'Couper voix' : 'Activer voix'}</span>
                  </button>

                  {isSoraSpeaking && (
                    <button
                      type="button"
                      onClick={onInterruptSora}
                      className="min-h-[44px] px-4 py-2.5 text-xs font-medium rounded-xl border border-[#DCDCD5] bg-white text-[#18181B] hover:bg-[#EFEFE9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Interrompre
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onDisconnect}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-medium rounded-xl bg-[#18181B] text-white hover:bg-[#27272A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
      aria-label="Espace vocal avec Sora"
      className="bg-white border border-[#E6E5DF] rounded-2xl shadow-[0_2px_10px_rgba(24,24,27,0.03)] transition-colors p-4 sm:p-5"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6">
        <div className="flex items-start sm:items-center gap-3.5 sm:gap-5 min-w-0">
          <SoraAvatar
            size="md"
            isSpeaking={isSoraSpeaking}
            micLevel={isConnected && micEnabled ? micLevel : 0}
          />

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h2 className="text-[15px] sm:text-base font-semibold text-[#18181B]">
                Conversation vocale avec Sora
              </h2>
              {isConnected && (
                <span className="text-xs font-mono tabular-nums text-[#0F766E]">
                  · {formatDuration(elapsedSeconds)}
                </span>
              )}
            </div>

            <p className="mt-1 text-xs sm:text-sm text-[#52525B] leading-relaxed max-w-lg">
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
                            ? 'bg-[#0F766E] animate-sora-cadence'
                            : micEnabled && micLevel > 0.05
                            ? 'bg-[#0F766E]'
                            : 'bg-[#D6D5CE]'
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

                <div className="flex-1 h-1.5 bg-[#EFEFE9] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#0F766E] transition-transform duration-75 origin-left"
                    style={{
                      transform: `scaleX(${
                        micEnabled ? Math.max(0.03, micLevel) : 0
                      })`,
                    }}
                  />
                </div>
                <span className="text-[11px] text-[#71717A] whitespace-nowrap">
                  {isSoraSpeaking
                    ? 'Sora parle'
                    : micEnabled
                    ? 'Micro actif'
                    : 'Micro coupé'}
                </span>
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
              <div className="flex items-center gap-2">
                <label htmlFor="voice-select" className="text-[#71717A]">
                  Voix :
                </label>
                <select
                  id="voice-select"
                  value={selectedVoice}
                  disabled={isConnected || isConnecting}
                  onChange={(e) => onSelectVoice(e.target.value)}
                  className="min-h-[40px] sm:min-h-0 text-base sm:text-xs px-2.5 py-1.5 bg-[#F6F6F3] border border-[#DCDCD5] rounded-lg text-[#18181B] disabled:opacity-60 focus:outline-none focus:border-[#0F766E] max-w-full"
                >
                  {voices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label} — {v.description}
                    </option>
                  ))}
                </select>
              </div>

              {isConnected && (audioInputs.length > 1 || activeInputLabel) && (
                <div className="flex items-center gap-2 min-w-0">
                  <label htmlFor="mic-select-mixed" className="text-[#71717A] shrink-0">
                    Micro :
                  </label>
                  {audioInputs.length > 1 && onSelectInputDevice ? (
                    <select
                      id="mic-select-mixed"
                      value={selectedInputId}
                      onChange={(e) => onSelectInputDevice(e.target.value)}
                      className="min-h-[40px] sm:min-h-0 text-sm sm:text-xs px-2.5 py-1.5 bg-[#F6F6F3] border border-[#DCDCD5] rounded-lg text-[#18181B] focus:outline-none focus:border-[#0F766E] max-w-[230px] truncate"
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
                    <span className="text-[#52525B] truncate max-w-[220px]">
                      {activeInputLabel}
                    </span>
                  )}
                </div>
              )}
            </div>

            {liveError && (
              <p className="mt-2.5 text-xs text-[#B91C1C]" role="alert">
                {liveError}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full md:w-auto shrink-0">
          {!isConnected ? (
            <button
              type="button"
              disabled={isConnecting}
              onClick={onConnect}
              className="col-span-2 sm:col-span-1 w-full sm:w-auto min-h-[46px] sm:min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium rounded-xl bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Phone className="w-4 h-4" />
              <span>{isConnecting ? 'Connexion...' : 'Démarrer l’appel'}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onToggleMic}
                aria-pressed={micEnabled}
                className={`min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  micEnabled
                    ? 'bg-[#F6F6F3] text-[#18181B] border-[#DCDCD5] hover:bg-[#EFEFE9]'
                    : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                }`}
              >
                {micEnabled ? (
                  <Mic className="w-3.5 h-3.5 text-[#0F766E]" />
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
                    ? 'bg-[#F6F6F3] text-[#18181B] border-[#DCDCD5] hover:bg-[#EFEFE9]'
                    : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                }`}
              >
                {soraVoiceEnabled ? (
                  <Volume2 className="w-3.5 h-3.5 text-[#0F766E]" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
                <span>{soraVoiceEnabled ? 'Couper voix' : 'Activer voix'}</span>
              </button>

              {isSoraSpeaking && (
                <button
                  type="button"
                  onClick={onInterruptSora}
                  className="col-span-2 sm:col-span-1 min-h-[44px] sm:min-h-[38px] px-3.5 py-2 text-xs font-medium rounded-xl border border-[#DCDCD5] bg-white text-[#18181B] hover:bg-[#EFEFE9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Interrompre
                </button>
              )}

              <button
                type="button"
                onClick={onDisconnect}
                className="col-span-2 sm:col-span-1 min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium rounded-xl bg-[#18181B] text-white hover:bg-[#27272A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
