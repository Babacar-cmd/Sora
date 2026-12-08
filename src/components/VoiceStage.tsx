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

  const statusLabel = isConnecting
    ? 'Connexion à l’appel en cours...'
    : isConnected
    ? isSoraSpeaking
      ? 'Sora vous répond — vous pouvez l’interrompre naturellement à tout moment'
      : micEnabled
      ? 'À l’écoute — parlez librement'
      : 'Microphone coupé — vous pouvez réactiver le micro ou écrire'
    : mode === 'voice'
    ? 'Prête pour un appel conversationnel en temps réel'
    : 'Mode mixte — activez le micro pour parler tout en conservant l’écrit';

  return (
    <div className="bg-white border border-[#E6E5DF] rounded-xl p-6 flex flex-col sm:flex-row items-center justify-between gap-6">
      <div className="flex items-center gap-5">
        <SoraAvatar
          size="lg"
          isSpeaking={isSoraSpeaking}
          micLevel={isConnected && micEnabled ? micLevel : 0}
        />

        <div>
          <div className="text-base font-semibold text-[#18181B]">
            Conversation vocale avec Sora
          </div>
          <p className="mt-1 text-sm text-[#52525B] max-w-md">
            {statusLabel}
          </p>

          {isConnected && (
            <div className="mt-2.5 flex items-center gap-2.5 max-w-xs">
              <span className="text-[11px] text-[#71717A] whitespace-nowrap">
                Signal micro
              </span>
              <div className="flex-1 h-1.5 bg-[#EFEFE9] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#0F766E] transition-transform duration-75 origin-left"
                  style={{
                    transform: `scaleX(${micEnabled ? Math.max(0.04, micLevel) : 0})`,
                  }}
                />
              </div>
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <label htmlFor="voice-select" className="text-xs text-[#71717A]">
              Voix de Sora :
            </label>
            <select
              id="voice-select"
              value={selectedVoice}
              disabled={isConnected || isConnecting}
              onChange={(e) => onSelectVoice(e.target.value)}
              className="text-xs px-2.5 py-1 bg-[#F6F6F3] border border-[#DCDCD5] rounded-md text-[#18181B] disabled:opacity-60 focus:outline-none"
            >
              {voices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label} — {v.description}
                </option>
              ))}
            </select>
          </div>

          {liveError && (
            <p className="mt-2 text-xs text-[#B91C1C]" role="alert">
              {liveError}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
        {!isConnected ? (
          <button
            type="button"
            disabled={isConnecting}
            onClick={onConnect}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                micEnabled
                  ? 'bg-[#F6F6F3] text-[#18181B] border-[#DCDCD5] hover:bg-[#EFEFE9]'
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
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                soraVoiceEnabled
                  ? 'bg-[#F6F6F3] text-[#18181B] border-[#DCDCD5] hover:bg-[#EFEFE9]'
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
                className="px-3.5 py-2 text-sm font-medium rounded-lg border border-[#DCDCD5] bg-white text-[#18181B] hover:bg-[#EFEFE9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Interrompre
              </button>
            )}

            <button
              type="button"
              onClick={onDisconnect}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-[#18181B] text-white hover:bg-[#27272A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <PhoneOff className="w-4 h-4" />
              <span>Raccrocher</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
