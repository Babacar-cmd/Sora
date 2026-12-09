import { useEffect, useState } from 'react';
import { Mic, MicOff, Phone, PhoneOff, Volume2, VolumeX } from 'lucide-react';
import { SoraAvatar } from './SoraAvatar';
import type { LiveConnectionState } from '../hooks/useSoraLiveAudio';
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
      ? 'Sora vous répond — vous pouvez l’interrompre naturellement à tout moment'
      : micEnabled
      ? 'À l’écoute — parlez naturellement, le tour de parole est automatique'
      : 'Microphone coupé — réactivez le micro ou utilisez le mode Mixte'
    : mode === 'voice'
    ? 'Prête pour une conversation vocale naturelle en temps réel'
    : 'Mode mixte — lancez l’appel pour parler et écrire dans le même fil';

  const isCompact = mode === 'mixed';

  return (
    <section
      aria-label="Espace vocal avec Sora"
      className={`bg-white border border-[#E6E5DF] rounded-2xl transition-colors ${
        isCompact ? 'p-4 sm:p-5' : 'p-4 sm:p-7'
      }`}
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6">
        <div className="flex items-start sm:items-center gap-3.5 sm:gap-5 min-w-0">
          <SoraAvatar
            size={isCompact ? 'md' : 'lg'}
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

            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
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
