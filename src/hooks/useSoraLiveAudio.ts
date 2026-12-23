import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CodeProject,
  CommunicationMode,
  DeviceInventoryPrompt,
  EmailPublicFootprintResult,
  EthicalHackingLesson,
  GmailAuthPrompt,
  GmailInboxInventoryResult,
  GmailPlatformInventoryResult,
  GroundingSource,
  LinkCloneResult,
  LinkInventoryResult,
  MemoryItem,
  MemoryMutationEvent,
  OsintFinding,
  PanelBriefing,
  PhoneActivityReport,
  PhoneInspectionPrompt,
  PhoneLocationShare,
  PhoneNumberAnalysisResult,
  PrototypeScreen,
  SecurityAuditReport,
  AssetCartographyResult,
  VulnerabilityAssessmentResult,
  AcademicThesisProject,
  MeetChatCardPayload,
  MusicPerformance,
  SharedResource,
  SocialMediaResult,
  UnifiedAppLinkItem,
} from '../types/sora';
import { StreamingWsolaTimeStretcher } from '../utils/wsolaTimeStretch';
import {
  getArchiveSessionsMap,
  getAuthToken,
  getGithubSessionId,
  getGmailAccessToken,
  getGmailTokensMap,
  getImapSessionsMap,
  getJmapSessionsMap,
  getMicrosoftSessionsMap,
  getPhoneSessionIds,
  notifyAuthUnauthorized,
  onGmailSessionChange,
} from '../utils/authSession';

const LIVE_VOICE_TEMPO = 0.88;

export type LiveConnectionState = 'idle' | 'connecting' | 'connected' | 'error';
export type MeetingMode = 'duet' | 'group';
export type MeetingListenState = 'idle' | 'listening' | 'addressed' | 'speaking';

export interface AudioInputDevice {
  deviceId: string;
  label: string;
  isHeadset: boolean;
}

interface UseSoraLiveAudioOptions {
  voiceName: string;
  mode: CommunicationMode;
  meetingMode?: MeetingMode;
  meetingParticipants?: string[];
  meetingTitle?: string;
  memoryEnabled: boolean;
  memories: MemoryItem[];
  recentHistory: Array<{ role: 'user' | 'sora'; text: string }>;
  micEnabled: boolean;
  soraVoiceEnabled: boolean;
  onUserTranscript: (text: string, isFinal: boolean) => void;
  onSoraTranscript: (text: string, isFinal: boolean) => void;
  onMemoryMutation: (ev: MemoryMutationEvent) => void;
  onOsintFinding: (finding: OsintFinding) => void;
  onSources?: (sources: GroundingSource[]) => void;
  onSocialResults?: (results: SocialMediaResult[]) => void;
  onShareCreated?: (resource: SharedResource) => void;
  onShareUpdated?: (resource: SharedResource) => void;
  onAppLinksUpdated?: (links: UnifiedAppLinkItem[]) => void;
  onPanelCreated?: (panel: PanelBriefing) => void;
  onCodeProjectCreated?: (project: CodeProject) => void;
  onPrototypesCreated?: (screens: PrototypeScreen[]) => void;
  onGmailPlatforms?: (result: GmailPlatformInventoryResult) => void;
  onGmailInbox?: (result: GmailInboxInventoryResult) => void;
  onGmailAuthNeeded?: (prompt: GmailAuthPrompt) => void;
  onEmailPublicFootprint?: (result: EmailPublicFootprintResult) => void;
  onPhoneAnalysis?: (result: PhoneNumberAnalysisResult) => void;
  onPhoneActivity?: (result: PhoneActivityReport) => void;
  onPhoneAuthNeeded?: (prompt: PhoneInspectionPrompt) => void;
  onPhoneLocationShare?: (share: PhoneLocationShare) => void;
  onLinkInventory?: (result: LinkInventoryResult) => void;
  onLinkClone?: (result: LinkCloneResult) => void;
  onDeviceInventoryPrompt?: (prompt: DeviceInventoryPrompt) => void;
  onEthicalHackingLesson?: (lesson: EthicalHackingLesson) => void;
  onSecurityAuditReport?: (report: SecurityAuditReport) => void;
  onAssetCartography?: (cartography: AssetCartographyResult) => void;
  onVulnerabilityAssessment?: (assessment: VulnerabilityAssessmentResult) => void;
  onAcademicThesis?: (thesis: AcademicThesisProject) => void;
  onMusicPerformance?: (performance: MusicPerformance) => void;
  onMeetCard?: (card: MeetChatCardPayload) => void;
}

const HEADSET_LABEL_RE =
  /\b(bluetooth|headset|headphone|earphone|earbud|airpods|buds|écouteur|ecouteur|casque|hands-free|handsfree|hfp|hsp|sco|usb|external|filaire|wired|dongle|bose|sony|jabra|sennheiser|beats|anker|soundcore|jbl|xiaomi|redmi|galaxy buds|freebuds|microphone casque)\b/i;

const BUILTIN_LABEL_RE =
  /\b(built-in|internal|speakerphone|haut-parleur|phone mic|bottom mic)\b/i;

function isLikelyHeadsetLabel(label: string): boolean {
  if (!label) return false;
  if (HEADSET_LABEL_RE.test(label)) return true;
  return false;
}

function isBuiltInPhoneMic(label: string): boolean {
  if (!label) return false;
  return BUILTIN_LABEL_RE.test(label) && !HEADSET_LABEL_RE.test(label);
}

/**
 * Bidirectional linear interpolation resampler.
 * Handles BOTH upsampling (e.g. 8000 Hz Bluetooth HFP / SCO -> 16000 Hz)
 * and downsampling (e.g. 44100 Hz / 48000 Hz phone audio -> 16000 Hz) cleanly.
 */
function resampleToTargetRate(
  buffer: Float32Array,
  sourceRate: number,
  targetRate: number
): Float32Array {
  if (!Number.isFinite(sourceRate) || sourceRate <= 0 || sourceRate === targetRate) {
    return buffer;
  }
  const ratio = sourceRate / targetRate;
  const newLength = Math.max(1, Math.round(buffer.length / ratio));
  const result = new Float32Array(newLength);

  if (sourceRate > targetRate) {
    // Box-filter averaging for clean anti-aliased downsampling
    let offsetResult = 0;
    let offsetBuffer = 0;
    while (offsetResult < result.length) {
      const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
      let accum = 0;
      let count = 0;
      for (let i = offsetBuffer; i < nextOffsetBuffer && i < buffer.length; i++) {
        accum += buffer[i];
        count++;
      }
      result[offsetResult] = count > 0 ? accum / count : 0;
      offsetResult++;
      offsetBuffer = nextOffsetBuffer;
    }
    return result;
  }

  // Linear interpolation for clean upsampling (e.g. 8000 Hz / 11025 Hz HFP -> 16000 Hz)
  for (let i = 0; i < newLength; i++) {
    const srcPos = i * ratio;
    const idx0 = Math.floor(srcPos);
    const idx1 = Math.min(idx0 + 1, buffer.length - 1);
    const frac = srcPos - idx0;
    result[i] = buffer[idx0] * (1 - frac) + buffer[idx1] * frac;
  }
  return result;
}

/**
 * Removes DC offset (common on inline wired / Bluetooth headset mics)
 * and applies smooth adaptive gain normalization for quiet lapel mics
 * without amplifying background hiss or causing digital clipping.
 */
function conditionMicBuffer(
  raw: Float32Array,
  gainState: { gain: number }
): { conditioned: Float32Array; rms: number; rawRms: number } {
  const len = raw.length;
  if (len === 0) return { conditioned: raw, rms: 0, rawRms: 0 };

  let mean = 0;
  for (let i = 0; i < len; i++) {
    mean += raw[i];
  }
  mean /= len;

  let sumSq = 0;
  const centered = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const v = raw[i] - mean;
    centered[i] = v;
    sumSq += v * v;
  }

  const rawRms = Math.sqrt(sumSq / len);

  // Clean noise gate: zero out quiet ambient room hum (< 0.011 RMS) so VAD never
  // triggers on silence or background noise and detects end-of-speech promptly.
  if (rawRms < 0.011) {
    gainState.gain = Math.max(1.0, gainState.gain * 0.85);
    centered.fill(0);
    return { conditioned: centered, rms: 0, rawRms };
  }

  // Gentle adaptive AGC: lift genuine soft speech (0.014 - 0.09 RMS) toward ~0.13 RMS
  // without over-amplifying room noise or speakerphone bleed.
  const targetGain =
    rawRms > 0.014 ? Math.min(2.4, Math.max(1.0, 0.13 / rawRms)) : 1.0;
  const alpha = targetGain < gainState.gain ? 0.35 : 0.08;
  gainState.gain = gainState.gain + (targetGain - gainState.gain) * alpha;

  const g = gainState.gain;
  if (g > 1.02) {
    let boostedSq = 0;
    for (let i = 0; i < len; i++) {
      const scaled = centered[i] * g;
      const limited = Math.abs(scaled) > 0.85 ? Math.tanh(scaled) : scaled;
      centered[i] = limited;
      boostedSq += limited * limited;
    }
    return { conditioned: centered, rms: Math.sqrt(boostedSq / len), rawRms };
  }

  return { conditioned: centered, rms: rawRms, rawRms };
}

function pcmFloat32ToBase64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToPcmFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const evenLen = binary.length - (binary.length % 2);
  if (evenLen === 0) return new Float32Array(0);
  const bytes = new Uint8Array(evenLen);
  for (let i = 0; i < evenLen; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 0x8000;
  }
  return float32;
}

async function listAudioInputs(): Promise<AudioInputDevice[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const seen = new Set<string>();
    const inputs: AudioInputDevice[] = [];
    for (const d of devices) {
      if (d.kind !== 'audioinput') continue;
      if (!d.deviceId || seen.has(d.deviceId)) continue;
      // Skip Android/Chrome 'communications' alias if we already keep specific inputs
      if (d.deviceId === 'communications') continue;
      seen.add(d.deviceId);
      const label = d.label?.trim() || (d.deviceId === 'default' ? 'Microphone par défaut' : `Micro ${inputs.length + 1}`);
      inputs.push({
        deviceId: d.deviceId,
        label,
        isHeadset: isLikelyHeadsetLabel(label),
      });
    }
    return inputs;
  } catch {
    return [];
  }
}

async function openPreferredMicStream(preferredDeviceId?: string): Promise<MediaStream> {
  const baseConstraints: MediaTrackConstraints = {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
    channelCount: 1,
    ...(preferredDeviceId ? { deviceId: { exact: preferredDeviceId } } : {}),
  };
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: baseConstraints });
  } catch {
    // Some mobile headsets reject channelCount: 1 or exact deviceId constraint
    if (preferredDeviceId) {
      try {
        return await navigator.mediaDevices.getUserMedia({
          audio: {
            deviceId: { ideal: preferredDeviceId },
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } catch {
        // Fall through to generic constraint
      }
    }
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch {
      return await navigator.mediaDevices.getUserMedia({ audio: true });
    }
  }
}

function formatLiveCloseReason(raw?: string): string {
  const msg = (raw || '').trim();
  const lower = msg.toLowerCase();
  if (
    lower.includes('high demand') ||
    lower.includes('overload') ||
    lower.includes('temporar') ||
    lower.includes('try again') ||
    lower.includes('503') ||
    lower.includes('unavailable')
  ) {
    return 'Le service vocal connaît un pic d’affluence temporaire. Appuyez sur « Réessayer l’appel » pour relancer la liaison.';
  }
  if (lower.includes('quota') || lower.includes('429') || lower.includes('resource_exhausted')) {
    return 'Le quota vocal temporaire est atteint. Patientez quelques secondes puis réessayez.';
  }
  if (
    lower.includes('inactiv') ||
    lower.includes('idle') ||
    lower.includes('timed out') ||
    lower.includes('timeout')
  ) {
    return 'La session vocale s’est mise en veille après une période de silence. Cliquez sur « Rejoindre avec Sora » pour la reprendre.';
  }
  if (msg) {
    return msg;
  }
  return 'La session vocale s’est interrompue. Appuyez sur « Réessayer l’appel » pour vous reconnecter.';
}

export function useSoraLiveAudio(options: UseSoraLiveAudioOptions) {
  const [connectionState, setConnectionState] = useState<LiveConnectionState>('idle');
  const [liveError, setLiveError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [isSoraSpeaking, setIsSoraSpeaking] = useState(false);
  const [meetingListenState, setMeetingListenState] =
    useState<MeetingListenState>('idle');
  const [micLevel, setMicLevel] = useState(0);
  const [audioInputs, setAudioInputs] = useState<AudioInputDevice[]>([]);
  const [selectedInputId, setSelectedInputId] = useState<string>('');
  const [activeInputLabel, setActiveInputLabel] = useState<string | null>(null);

  const connectionStateRef = useRef<LiveConnectionState>('idle');
  const wsRef = useRef<WebSocket | null>(null);
  // Unified AudioContext prevents mobile Bluetooth HFP/SCO vs A2DP audio session conflicts
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const silentGainRef = useRef<GainNode | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef<number>(0);
  const wsolaRef = useRef<StreamingWsolaTimeStretcher>(
    new StreamingWsolaTimeStretcher(LIVE_VOICE_TEMPO, 24000)
  );
  const agcGainRef = useRef<{ gain: number }>({ gain: 1.0 });

  const micEnabledRef = useRef(options.micEnabled);
  const soraVoiceEnabledRef = useRef(options.soraVoiceEnabled);
  const callbacksRef = useRef(options);
  const selectedInputIdRef = useRef(selectedInputId);
  const hangupPendingRef = useRef(false);
  const hangupTimerRef = useRef<number | null>(null);
  const deviceSwapTimerRef = useRef<number | null>(null);
  const connectTimeoutRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const connectAttemptIdRef = useRef(0);
  const isSwappingMicRef = useRef(false);
  const userSpokeForCurrentTurnRef = useRef(false);
  const disconnectRef = useRef<() => void>(() => {});

  const clearConnectTimeout = useCallback(() => {
    if (connectTimeoutRef.current !== null) {
      window.clearTimeout(connectTimeoutRef.current);
      connectTimeoutRef.current = null;
    }
  }, []);

  const showTransientNotice = useCallback((message: string, durationMs = 4500) => {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    setStatusNotice(message);
    noticeTimerRef.current = window.setTimeout(() => {
      noticeTimerRef.current = null;
      setStatusNotice((prev) => (prev === message ? null : prev));
    }, durationMs);
  }, []);

  useEffect(() => {
    connectionStateRef.current = connectionState;
  }, [connectionState]);

  useEffect(() => {
    selectedInputIdRef.current = selectedInputId;
  }, [selectedInputId]);

  useEffect(() => {
    const wasEnabled = micEnabledRef.current;
    micEnabledRef.current = options.micEnabled;
    if (!options.micEnabled) {
      setMicLevel(0);
      if (
        wasEnabled &&
        !hangupPendingRef.current &&
        wsRef.current?.readyState === WebSocket.OPEN
      ) {
        wsRef.current.send(JSON.stringify({ type: 'micMuted' }));
      }
    }
  }, [options.micEnabled]);

  const notifyPlaybackState = useCallback((playing: boolean) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'playbackState', playing }));
    }
  }, []);

  const stopPlayback = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // already stopped
      }
    }
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
    wsolaRef.current.reset();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore synthesis cancel errors
      }
    }
    setIsSoraSpeaking(false);
    notifyPlaybackState(false);
  }, [notifyPlaybackState]);

  const interruptSora = useCallback(() => {
    stopPlayback();
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'interrupt' }));
    }
  }, [stopPlayback]);

  useEffect(() => {
    soraVoiceEnabledRef.current = options.soraVoiceEnabled;
    if (!options.soraVoiceEnabled) {
      stopPlayback();
    }
  }, [options.soraVoiceEnabled, stopPlayback]);

  callbacksRef.current = options;

  const tearDownInputGraph = useCallback(() => {
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // ignore
      }
      sourceNodeRef.current = null;
    }
    if (processorRef.current) {
      try {
        processorRef.current.onaudioprocess = null;
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (silentGainRef.current) {
      try {
        silentGainRef.current.disconnect();
      } catch {
        // ignore
      }
      silentGainRef.current = null;
    }
  }, []);

  const bindStreamToAudioCtx = useCallback(
    (ctx: AudioContext, stream: MediaStream, ws: WebSocket) => {
      tearDownInputGraph();

      const track = stream.getAudioTracks()[0];
      setActiveInputLabel(track?.label?.trim() || null);
      agcGainRef.current.gain = 1.0;

      const source = ctx.createMediaStreamSource(stream);
      const bufferSize =
        ctx.sampleRate >= 32000 ? 2048 : ctx.sampleRate >= 14000 ? 1024 : 512;
      const processor = ctx.createScriptProcessor(bufferSize, 1, 1);
      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;

      sourceNodeRef.current = source;
      processorRef.current = processor;
      silentGainRef.current = silentGain;

      let lastLevelUpdate = 0;
      const preRollFrames: string[] = [];
      let speechGateOpen = false;
      let speechFramesStreak = 0;
      let lastSpeechDetectedMs = 0;
      let noiseFloorRms = 0.012;
      // Ignore the first 700ms after opening/rebinding the mic so hardware DC pops and
      // OS AGC startup spikes can never wake Sora before Babacar actually speaks.
      const micWarmupUntilMs = performance.now() + 700;
      const frameDurationMs = Math.max(16, (bufferSize / ctx.sampleRate) * 1000);
      const silentStreakNeeded = Math.max(4, Math.ceil(170 / frameDurationMs));
      const bargeInStreakNeeded = Math.max(5, Math.ceil(230 / frameDurationMs));

      processor.onaudioprocess = (e) => {
        if (
          hangupPendingRef.current ||
          !micEnabledRef.current ||
          ws.readyState !== WebSocket.OPEN
        ) {
          speechGateOpen = false;
          speechFramesStreak = 0;
          preRollFrames.length = 0;
          return;
        }
        const channel = e.inputBuffer.getChannelData(0);
        const { conditioned, rms, rawRms } = conditionMicBuffer(
          channel,
          agcGainRef.current
        );

        const now = performance.now();

        // Hardware warm-up window: calibrate ambient noise floor without streaming audio
        if (now < micWarmupUntilMs) {
          noiseFloorRms = Math.min(
            0.04,
            Math.max(0.008, noiseFloorRms * 0.85 + rawRms * 0.15)
          );
          if (now - lastLevelUpdate > 65) {
            lastLevelUpdate = now;
            setMicLevel(0);
          }
          return;
        }

        if (now - lastLevelUpdate > 65) {
          lastLevelUpdate = now;
          setMicLevel(speechGateOpen ? Math.min(1, rms * 5.2) : Math.min(0.25, rms * 2.2));
        }

        const pcm16k = resampleToTargetRate(conditioned, ctx.sampleRate, 16000);
        const base64 = pcmFloat32ToBase64(pcm16k);

        // Strict adaptive voice-activity gate: never stream idle room noise, clicks,
        // breaths, or silence before Babacar clearly speaks.
        const soraCurrentlyPlaying = activeSourcesRef.current.size > 0;
        const openThreshold = soraCurrentlyPlaying
          ? Math.max(0.068, noiseFloorRms * 3.5)
          : Math.max(0.026, noiseFloorRms * 2.5);
        const requiredStreak = soraCurrentlyPlaying
          ? bargeInStreakNeeded
          : silentStreakNeeded;

        if (!speechGateOpen) {
          preRollFrames.push(base64);
          if (preRollFrames.length > 5) preRollFrames.shift();

          if (rawRms >= openThreshold) {
            speechFramesStreak += 1;
            if (speechFramesStreak >= requiredStreak) {
              if (soraCurrentlyPlaying) {
                // Immediately yield the floor so Sora listens as soon as Babacar speaks
                stopPlayback();
              }
              speechGateOpen = true;
              userSpokeForCurrentTurnRef.current = true;
              speechFramesStreak = 0;
              lastSpeechDetectedMs = now;
              for (const frame of preRollFrames) {
                ws.send(JSON.stringify({ type: 'audio', data: frame }));
              }
              preRollFrames.length = 0;
            }
          } else {
            speechFramesStreak = 0;
            // Track steady ambient noise floor only when below speech threshold
            if (!soraCurrentlyPlaying) {
              noiseFloorRms = Math.min(
                0.045,
                Math.max(0.008, noiseFloorRms * 0.96 + rawRms * 0.04)
              );
            }
          }
          return;
        }

        const keepOpenThreshold = Math.max(0.015, noiseFloorRms * 1.45);
        if (rawRms >= keepOpenThreshold) {
          lastSpeechDetectedMs = now;
        }
        ws.send(JSON.stringify({ type: 'audio', data: base64 }));

        // Keep streaming clean digital silence for 1650ms after speech ends so patient
        // server VAD (1150ms pause tolerance) never cuts Babacar off mid-thought.
        if (now - lastSpeechDetectedMs >= 1650) {
          speechGateOpen = false;
          speechFramesStreak = 0;
          preRollFrames.length = 0;
        }
      };

      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(ctx.destination);
    },
    [stopPlayback, tearDownInputGraph]
  );

  const rebindBestMicrophone = useCallback(
    async (explicitDeviceId?: string) => {
      const ctx = audioCtxRef.current;
      const ws = wsRef.current;
      if (!ctx || !ws || ws.readyState !== WebSocket.OPEN || isSwappingMicRef.current) {
        return;
      }
      isSwappingMicRef.current = true;
      try {
        if (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted') {
          await ctx.resume().catch(() => {});
        }

        const inputs = await listAudioInputs();
        setAudioInputs(inputs);

        const targetId =
          explicitDeviceId !== undefined
            ? explicitDeviceId
            : selectedInputIdRef.current;

        let chosenId = targetId;
        if (!chosenId) {
          const headset = inputs.find((d) => d.isHeadset);
          if (headset) {
            chosenId = headset.deviceId;
          }
        }

        const currentTrack = streamRef.current?.getAudioTracks()[0];
        const currentDeviceId = currentTrack?.getSettings?.().deviceId;
        const currentIsEnded = !currentTrack || currentTrack.readyState === 'ended';

        // Avoid needless re-open if already capturing the desired active track
        if (
          !currentIsEnded &&
          explicitDeviceId === undefined &&
          chosenId &&
          currentDeviceId === chosenId
        ) {
          return;
        }
        if (
          !currentIsEnded &&
          explicitDeviceId === undefined &&
          !chosenId &&
          inputs.length <= 1
        ) {
          return;
        }

        const nextStream = await openPreferredMicStream(chosenId || undefined);
        const oldStream = streamRef.current;
        streamRef.current = nextStream;

        const nextTrack = nextStream.getAudioTracks()[0];
        if (nextTrack) {
          nextTrack.onended = () => {
            if (wsRef.current?.readyState === WebSocket.OPEN && !hangupPendingRef.current) {
              if (deviceSwapTimerRef.current !== null) {
                window.clearTimeout(deviceSwapTimerRef.current);
              }
              deviceSwapTimerRef.current = window.setTimeout(() => {
                void rebindBestMicrophone();
              }, 260);
            }
          };
        }

        bindStreamToAudioCtx(ctx, nextStream, ws);

        if (oldStream && oldStream !== nextStream) {
          for (const t of oldStream.getTracks()) {
            t.stop();
          }
        }
      } catch {
        // Keep existing mic stream if rebind fails
      } finally {
        isSwappingMicRef.current = false;
      }
    },
    [bindStreamToAudioCtx]
  );

  const selectInputDevice = useCallback(
    async (deviceId: string) => {
      setSelectedInputId(deviceId);
      selectedInputIdRef.current = deviceId;
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        await rebindBestMicrophone(deviceId);
      }
    },
    [rebindBestMicrophone]
  );

  const enqueueFloat32Pcm = useCallback(
    (samples: Float32Array) => {
      if (!soraVoiceEnabledRef.current || samples.length === 0) return;
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      if (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted') {
        void ctx.resume().catch(() => {});
      }

      const wasEmpty = activeSourcesRef.current.size === 0;
      if (wasEmpty) {
        const fadeSamples = Math.min(48, samples.length);
        for (let i = 0; i < fadeSamples; i++) {
          samples[i] *= i / fadeSamples;
        }
      }

      // Web Audio automatically resamples 24kHz AudioBuffer to hardware ctx.sampleRate
      const audioBuffer = ctx.createBuffer(1, samples.length, 24000);
      audioBuffer.getChannelData(0).set(samples);

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(ctx.destination);

      const startTime =
        nextStartTimeRef.current > ctx.currentTime
          ? nextStartTimeRef.current
          : ctx.currentTime + 0.02;
      source.start(startTime);
      nextStartTimeRef.current = startTime + audioBuffer.duration;

      activeSourcesRef.current.add(source);
      setIsSoraSpeaking(true);
      if (wasEmpty) {
        notifyPlaybackState(true);
      }

      source.onended = () => {
        activeSourcesRef.current.delete(source);
        if (activeSourcesRef.current.size === 0) {
          setIsSoraSpeaking(false);
          notifyPlaybackState(false);
          if (hangupPendingRef.current) {
            if (hangupTimerRef.current !== null) {
              window.clearTimeout(hangupTimerRef.current);
            }
            hangupTimerRef.current = window.setTimeout(() => {
              disconnectRef.current();
            }, 280);
          }
        }
      };
    },
    [notifyPlaybackState]
  );

  const playPcmChunk = useCallback(
    (base64Audio: string) => {
      if (!soraVoiceEnabledRef.current) return;
      const float32 = base64ToPcmFloat32(base64Audio);
      if (float32.length === 0) return;
      const stretched = wsolaRef.current.process(float32);
      if (stretched.length > 0) {
        enqueueFloat32Pcm(stretched);
      }
    },
    [enqueueFloat32Pcm]
  );

  const flushPendingPcm = useCallback(() => {
    const tail = wsolaRef.current.flush();
    if (tail.length > 0) {
      enqueueFloat32Pcm(tail);
    }
  }, [enqueueFloat32Pcm]);

  const releaseMediaAndSocket = useCallback(() => {
    clearConnectTimeout();
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    if (hangupTimerRef.current !== null) {
      window.clearTimeout(hangupTimerRef.current);
      hangupTimerRef.current = null;
    }
    if (deviceSwapTimerRef.current !== null) {
      window.clearTimeout(deviceSwapTimerRef.current);
      deviceSwapTimerRef.current = null;
    }
    userSpokeForCurrentTurnRef.current = false;
    stopPlayback();
    tearDownInputGraph();

    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.onended = null;
        track.stop();
      }
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.onstatechange = null;
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (wsRef.current) {
      const wsToClose = wsRef.current;
      wsRef.current = null;
      wsToClose.onopen = null;
      wsToClose.onmessage = null;
      wsToClose.onerror = null;
      wsToClose.onclose = null;
      try {
        wsToClose.close();
      } catch {
        // ignore
      }
    }
    setActiveInputLabel(null);
    setMeetingListenState('idle');
    setMicLevel(0);
  }, [clearConnectTimeout, stopPlayback, tearDownInputGraph]);

  const disconnect = useCallback(() => {
    connectAttemptIdRef.current += 1;
    hangupPendingRef.current = false;
    releaseMediaAndSocket();
    setStatusNotice(null);
    setLiveError(null);
    setConnectionState('idle');
    connectionStateRef.current = 'idle';
  }, [releaseMediaAndSocket]);

  useEffect(() => {
    disconnectRef.current = disconnect;
  }, [disconnect]);

  // Watch for earphone plug/unplug or Bluetooth headset pairing mid-session
  useEffect(() => {
    const md = navigator.mediaDevices;
    if (!md?.addEventListener) return;

    const handleDeviceChange = () => {
      void listAudioInputs().then(setAudioInputs);
      if (wsRef.current?.readyState === WebSocket.OPEN && !hangupPendingRef.current) {
        if (deviceSwapTimerRef.current !== null) {
          window.clearTimeout(deviceSwapTimerRef.current);
        }
        deviceSwapTimerRef.current = window.setTimeout(() => {
          void rebindBestMicrophone();
        }, 380);
      }
    };

    md.addEventListener('devicechange', handleDeviceChange);
    return () => {
      md.removeEventListener('devicechange', handleDeviceChange);
    };
  }, [rebindBestMicrophone]);

  const connect = useCallback(async () => {
    if (
      (connectionStateRef.current === 'connected' ||
        connectionStateRef.current === 'connecting') &&
      wsRef.current &&
      (wsRef.current.readyState === WebSocket.OPEN ||
        wsRef.current.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    // Always clean up any stale socket or media stream before starting a fresh call
    releaseMediaAndSocket();

    const attemptId = ++connectAttemptIdRef.current;
    hangupPendingRef.current = false;
    setLiveError(null);
    setStatusNotice(null);
    setConnectionState('connecting');
    connectionStateRef.current = 'connecting';

    try {
      // Single unified AudioContext at native OS/headset sample rate avoids mobile
      // Bluetooth HFP/SCO routing conflicts when earphones are connected.
      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtxCtor) {
        throw new Error(
          'Votre navigateur mobile ne prend pas en charge l’audio en direct. Essayez Google Chrome.'
        );
      }
      const audioCtx = new AudioCtxCtor();
      audioCtxRef.current = audioCtx;
      if (audioCtx.state === 'suspended') {
        void audioCtx.resume();
      }
      audioCtx.onstatechange = () => {
        if (
          wsRef.current?.readyState === WebSocket.OPEN &&
          (audioCtx.state === 'suspended' || (audioCtx.state as string) === 'interrupted')
        ) {
          void audioCtx.resume().catch(() => {});
        }
      };

      let stream = await openPreferredMicStream(selectedInputIdRef.current || undefined);

      // Abort cleanly if the user cancelled while waiting for mic permission
      if (connectAttemptIdRef.current !== attemptId) {
        for (const t of stream.getTracks()) t.stop();
        return;
      }

      // Once permission is granted, labels become visible: prefer connected headset/earphone mic
      const inputs = await listAudioInputs();
      if (connectAttemptIdRef.current !== attemptId) {
        for (const t of stream.getTracks()) t.stop();
        return;
      }
      setAudioInputs(inputs);

      if (!selectedInputIdRef.current) {
        const headset = inputs.find((d) => d.isHeadset);
        const currentTrack = stream.getAudioTracks()[0];
        const currentLabel = currentTrack?.label || '';
        const currentDeviceId = currentTrack?.getSettings?.().deviceId;

        if (
          headset &&
          currentDeviceId !== headset.deviceId &&
          (isBuiltInPhoneMic(currentLabel) || !isLikelyHeadsetLabel(currentLabel))
        ) {
          try {
            const headsetStream = await openPreferredMicStream(headset.deviceId);
            if (connectAttemptIdRef.current !== attemptId) {
              for (const t of headsetStream.getTracks()) t.stop();
              for (const t of stream.getTracks()) t.stop();
              return;
            }
            for (const t of stream.getTracks()) {
              t.stop();
            }
            stream = headsetStream;
          } catch {
            // Keep initial stream if switching to headset deviceId is rejected by OS
          }
        }
      }

      streamRef.current = stream;
      const initialTrack = stream.getAudioTracks()[0];
      setActiveInputLabel(initialTrack?.label?.trim() || null);
      if (initialTrack) {
        initialTrack.onended = () => {
          if (wsRef.current?.readyState === WebSocket.OPEN && !hangupPendingRef.current) {
            if (deviceSwapTimerRef.current !== null) {
              window.clearTimeout(deviceSwapTimerRef.current);
            }
            deviceSwapTimerRef.current = window.setTimeout(() => {
              void rebindBestMicrophone();
            }, 260);
          }
        };
      }

      const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${location.host}/ws/live`);
      wsRef.current = ws;

      const armConnectTimeout = () => {
        clearConnectTimeout();
        connectTimeoutRef.current = window.setTimeout(() => {
          if (wsRef.current !== ws || connectionStateRef.current !== 'connecting') {
            return;
          }
          setStatusNotice(null);
          setLiveError(
            'La connexion vocale a pris trop de temps. Vérifiez votre réseau et appuyez sur « Réessayer l’appel ».'
          );
          setConnectionState('error');
          connectionStateRef.current = 'error';
          releaseMediaAndSocket();
        }, 18000);
      };
      armConnectTimeout();

      ws.onopen = () => {
        const currentOpts = callbacksRef.current;
        ws.send(
          JSON.stringify({
            type: 'init',
            authToken: getAuthToken() ?? '',
            githubSessionId: getGithubSessionId() ?? undefined,
            gmailAccessToken: getGmailAccessToken() ?? undefined,
            gmailTokensMap: getGmailTokensMap(),
            imapSessionsMap: getImapSessionsMap(),
            microsoftSessionsMap: getMicrosoftSessionsMap(),
            archiveSessionsMap: getArchiveSessionsMap(),
            jmapSessionsMap: getJmapSessionsMap(),
            phoneSessionIds: getPhoneSessionIds(),
            voiceName: currentOpts.voiceName,
            mode: currentOpts.mode,
            meetingMode: currentOpts.meetingMode ?? 'duet',
            meetingParticipants: currentOpts.meetingParticipants ?? [],
            meetingTitle: currentOpts.meetingTitle ?? '',
            memoryEnabled: currentOpts.memoryEnabled,
            memories: currentOpts.memories,
            recentHistory: currentOpts.recentHistory,
          })
        );
      };

      ws.onmessage = async (event) => {
        let msg: {
          type?: string;
          data?: string;
          text?: string;
          message?: string;
          reason?: string;
          code?: number | string;
          graceful?: boolean;
          suppressed?: boolean;
          state?: MeetingListenState;
          active?: boolean;
          query?: string;
          event?: MemoryMutationEvent;
          finding?: OsintFinding;
          sources?: GroundingSource[];
          results?: SocialMediaResult[];
          resource?: SharedResource;
          links?: UnifiedAppLinkItem[];
          panel?: PanelBriefing;
          project?: CodeProject;
          screens?: PrototypeScreen[];
          result?:
            | GmailPlatformInventoryResult
            | GmailInboxInventoryResult
            | EmailPublicFootprintResult
            | PhoneNumberAnalysisResult
            | PhoneActivityReport
            | PhoneLocationShare
            | LinkInventoryResult
            | LinkCloneResult;
          prompt?:
            | GmailAuthPrompt
            | PhoneInspectionPrompt
            | DeviceInventoryPrompt;
          share?: PhoneLocationShare;
          lesson?: EthicalHackingLesson;
          report?: SecurityAuditReport;
          cartography?: AssetCartographyResult;
          assessment?: VulnerabilityAssessmentResult;
          thesis?: AcademicThesisProject;
          performance?: MusicPerformance;
          card?: MeetChatCardPayload;
          voiceName?: string;
        };
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }

        if (msg.type === 'ready') {
          clearConnectTimeout();
          if (audioCtx.state === 'suspended' || (audioCtx.state as string) === 'interrupted') {
            await audioCtx.resume().catch(() => {});
          }
          setLiveError(null);
          setStatusNotice(null);
          setConnectionState('connected');
          connectionStateRef.current = 'connected';
          if (streamRef.current) {
            bindStreamToAudioCtx(audioCtx, streamRef.current, ws);
          }
        } else if (msg.type === 'reconnecting') {
          armConnectTimeout();
          setLiveError(null);
          setStatusNotice(
            msg.message ||
              'Pic d’affluence vocal détecté — reconnexion automatique en cours...'
          );
          setConnectionState('connecting');
          connectionStateRef.current = 'connecting';
        } else if (msg.type === 'notice' && msg.message) {
          showTransientNotice(msg.message);
        } else if (msg.type === 'meetingListenState' && msg.state) {
          setMeetingListenState(msg.state);
        } else if (msg.type === 'toolContinuing') {
          userSpokeForCurrentTurnRef.current = true;
        } else if (msg.type === 'searchStatus') {
          if (msg.active) {
            userSpokeForCurrentTurnRef.current = true;
            const q = typeof msg.query === 'string' && msg.query.trim() ? ` : ${msg.query.trim()}` : '';
            setStatusNotice(`Recherche web en direct${q}...`);
          } else {
            setStatusNotice(null);
          }
        } else if (msg.type === 'audio' && msg.data) {
          if (!userSpokeForCurrentTurnRef.current) return;
          playPcmChunk(msg.data);
        } else if (msg.type === 'voiceApplied' && msg.voiceName) {
          setStatusNotice(null);
        } else if (msg.type === 'speakFallback' && msg.text) {
          if (!userSpokeForCurrentTurnRef.current) return;
          if (
            soraVoiceEnabledRef.current &&
            typeof window !== 'undefined' &&
            'speechSynthesis' in window
          ) {
            try {
              window.speechSynthesis.cancel();
              const utterance = new SpeechSynthesisUtterance(msg.text);
              utterance.lang = 'fr-FR';
              const profile = { pitch: 0.92, rate: 0.75, idx: 0 };
              utterance.pitch = profile.pitch;
              utterance.rate = profile.rate;
              const voices = window.speechSynthesis.getVoices();
              const frFemaleVoices = voices.filter(
                (v) =>
                  v.lang.toLowerCase().startsWith('fr') &&
                  /female|femme|amelie|audrey|denise|julie|hortense|marie|google français/i.test(
                    v.name
                  )
              );
              const frAllVoices = voices.filter((v) =>
                v.lang.toLowerCase().startsWith('fr')
              );
              const pool = frFemaleVoices.length > 0 ? frFemaleVoices : frAllVoices;
              if (pool.length > 0) {
                utterance.voice = pool[profile.idx % pool.length];
              }
              utterance.onstart = () => {
                setIsSoraSpeaking(true);
                notifyPlaybackState(true);
              };
              utterance.onend = () => {
                setIsSoraSpeaking(false);
                notifyPlaybackState(false);
              };
              utterance.onerror = () => {
                setIsSoraSpeaking(false);
                notifyPlaybackState(false);
              };
              window.speechSynthesis.speak(utterance);
            } catch {
              setIsSoraSpeaking(false);
            }
          }
        } else if (msg.type === 'inputTranscript' && msg.text) {
          userSpokeForCurrentTurnRef.current = true;
          callbacksRef.current.onUserTranscript(msg.text, false);
        } else if (msg.type === 'outputTranscript' && msg.text) {
          if (!userSpokeForCurrentTurnRef.current) return;
          callbacksRef.current.onSoraTranscript(msg.text, false);
        } else if (msg.type === 'interrupted') {
          stopPlayback();
          callbacksRef.current.onSoraTranscript('', true);
        } else if (msg.type === 'turnComplete') {
          flushPendingPcm();
          userSpokeForCurrentTurnRef.current = false;
          setStatusNotice(null);
          callbacksRef.current.onUserTranscript('', true);
          if (!msg.suppressed) {
            callbacksRef.current.onSoraTranscript('', true);
          }
          if (hangupPendingRef.current && activeSourcesRef.current.size === 0) {
            if (hangupTimerRef.current !== null) {
              window.clearTimeout(hangupTimerRef.current);
            }
            hangupTimerRef.current = window.setTimeout(() => {
              disconnectRef.current();
            }, 300);
          }
        } else if (msg.type === 'hangupRequested') {
          hangupPendingRef.current = true;
          setMicLevel(0);
          if (hangupTimerRef.current !== null) {
            window.clearTimeout(hangupTimerRef.current);
          }
          hangupTimerRef.current = window.setTimeout(() => {
            disconnectRef.current();
          }, 5500);
        } else if (msg.type === 'memoryAction' && msg.event) {
          callbacksRef.current.onMemoryMutation(msg.event);
        } else if (msg.type === 'osintFinding' && msg.finding) {
          callbacksRef.current.onOsintFinding(msg.finding);
        } else if (msg.type === 'sources' && Array.isArray(msg.sources)) {
          callbacksRef.current.onSources?.(msg.sources);
        } else if (msg.type === 'socialResults' && Array.isArray(msg.results)) {
          callbacksRef.current.onSocialResults?.(msg.results);
        } else if (msg.type === 'shareCreated' && msg.resource) {
          callbacksRef.current.onShareCreated?.(msg.resource);
        } else if (msg.type === 'shareUpdated' && msg.resource) {
          callbacksRef.current.onShareUpdated?.(msg.resource);
        } else if (msg.type === 'appLinksUpdated' && Array.isArray(msg.links)) {
          callbacksRef.current.onAppLinksUpdated?.(msg.links);
        } else if (msg.type === 'panelCreated' && msg.panel) {
          callbacksRef.current.onPanelCreated?.(msg.panel);
        } else if (msg.type === 'codeProjectCreated' && msg.project) {
          callbacksRef.current.onCodeProjectCreated?.(msg.project);
        } else if (
          msg.type === 'prototypesCreated' &&
          Array.isArray(msg.screens)
        ) {
          callbacksRef.current.onPrototypesCreated?.(msg.screens);
        } else if (msg.type === 'gmailPlatforms' && msg.result) {
          callbacksRef.current.onGmailPlatforms?.(
            msg.result as GmailPlatformInventoryResult
          );
        } else if (msg.type === 'gmailInbox' && msg.result) {
          callbacksRef.current.onGmailInbox?.(
            msg.result as GmailInboxInventoryResult
          );
        } else if (msg.type === 'gmailAuthPrompt' && msg.prompt) {
          callbacksRef.current.onGmailAuthNeeded?.(msg.prompt as GmailAuthPrompt);
        } else if (msg.type === 'emailPublicFootprint' && msg.result) {
          callbacksRef.current.onEmailPublicFootprint?.(
            msg.result as EmailPublicFootprintResult
          );
        } else if (msg.type === 'phoneAnalysis' && msg.result) {
          callbacksRef.current.onPhoneAnalysis?.(
            msg.result as PhoneNumberAnalysisResult
          );
        } else if (msg.type === 'phoneActivity' && msg.result) {
          callbacksRef.current.onPhoneActivity?.(
            msg.result as PhoneActivityReport
          );
        } else if (msg.type === 'phoneAuthPrompt' && msg.prompt) {
          callbacksRef.current.onPhoneAuthNeeded?.(
            msg.prompt as PhoneInspectionPrompt
          );
        } else if (msg.type === 'phoneLocationShare' && msg.share) {
          callbacksRef.current.onPhoneLocationShare?.(
            msg.share as PhoneLocationShare
          );
        } else if (msg.type === 'linkInventory' && msg.result) {
          callbacksRef.current.onLinkInventory?.(
            msg.result as LinkInventoryResult
          );
        } else if (msg.type === 'linkClone' && msg.result) {
          callbacksRef.current.onLinkClone?.(msg.result as LinkCloneResult);
        } else if (msg.type === 'deviceInventoryPrompt' && msg.prompt) {
          callbacksRef.current.onDeviceInventoryPrompt?.(
            msg.prompt as DeviceInventoryPrompt
          );
        } else if (msg.type === 'ethicalHackingLesson' && msg.lesson) {
          callbacksRef.current.onEthicalHackingLesson?.(
            msg.lesson as EthicalHackingLesson
          );
        } else if (msg.type === 'securityAuditReport' && msg.report) {
          callbacksRef.current.onSecurityAuditReport?.(
            msg.report as SecurityAuditReport
          );
        } else if (msg.type === 'assetCartography' && msg.cartography) {
          callbacksRef.current.onAssetCartography?.(
            msg.cartography as AssetCartographyResult
          );
        } else if (msg.type === 'vulnerabilityAssessment' && msg.assessment) {
          callbacksRef.current.onVulnerabilityAssessment?.(
            msg.assessment as VulnerabilityAssessmentResult
          );
        } else if (msg.type === 'academicThesis' && msg.thesis) {
          callbacksRef.current.onAcademicThesis?.(
            msg.thesis as AcademicThesisProject
          );
        } else if (msg.type === 'musicPerformance' && msg.performance) {
          callbacksRef.current.onMusicPerformance?.(
            msg.performance as MusicPerformance
          );
        } else if (msg.type === 'meetCard' && msg.card) {
          callbacksRef.current.onMeetCard?.(msg.card as MeetChatCardPayload);
        } else if (msg.type === 'closed') {
          if (hangupPendingRef.current || msg.graceful) {
            hangupPendingRef.current = true;
            if (activeSourcesRef.current.size === 0) {
              disconnectRef.current();
            }
            return;
          }
          setStatusNotice(null);
          setLiveError(formatLiveCloseReason(msg.reason));
          setConnectionState('error');
          connectionStateRef.current = 'error';
          releaseMediaAndSocket();
        } else if (msg.type === 'error') {
          if (msg.code === 'UNAUTHORIZED') {
            releaseMediaAndSocket();
            setConnectionState('idle');
            connectionStateRef.current = 'idle';
            notifyAuthUnauthorized();
            return;
          }
          setStatusNotice(null);
          setLiveError(formatLiveCloseReason(msg.message));
          setConnectionState('error');
          connectionStateRef.current = 'error';
          releaseMediaAndSocket();
        }
      };

      ws.onerror = () => {
        if (wsRef.current !== ws) return;
        clearConnectTimeout();
        setStatusNotice(null);
        setLiveError('Impossible d’établir l’appel vocal en temps réel.');
        setConnectionState('error');
        connectionStateRef.current = 'error';
        releaseMediaAndSocket();
      };

      ws.onclose = () => {
        if (wsRef.current !== ws) return;
        clearConnectTimeout();
        wsRef.current = null;
        if (hangupPendingRef.current) {
          hangupPendingRef.current = false;
          releaseMediaAndSocket();
          setStatusNotice(null);
          setConnectionState('idle');
          connectionStateRef.current = 'idle';
          return;
        }
        const prev = connectionStateRef.current;
        releaseMediaAndSocket();
        if (prev === 'connected' || prev === 'connecting') {
          setStatusNotice(null);
          setLiveError(
            'La liaison vocale a été interrompue. Appuyez sur « Réessayer l’appel » pour vous reconnecter.'
          );
          setConnectionState('error');
          connectionStateRef.current = 'error';
        } else if (prev !== 'error') {
          setConnectionState('idle');
          connectionStateRef.current = 'idle';
        }
      };
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'L’accès au microphone a été refusé. Autorisez-le dans votre navigateur pour utiliser le mode vocal.'
          : err instanceof Error
          ? err.message
          : 'Impossible d’accéder au microphone.';
      setStatusNotice(null);
      setLiveError(msg);
      setConnectionState('error');
      connectionStateRef.current = 'error';
      releaseMediaAndSocket();
    }
  }, [
    bindStreamToAudioCtx,
    clearConnectTimeout,
    flushPendingPcm,
    playPcmChunk,
    rebindBestMicrophone,
    releaseMediaAndSocket,
    showTransientNotice,
    stopPlayback,
  ]);

  const sendLiveText = useCallback((text: string) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    userSpokeForCurrentTurnRef.current = true;
    ws.send(JSON.stringify({ type: 'text', text }));
    return true;
  }, []);

  const setMeetingConfig = useCallback(
    (
      nextMeetingMode: MeetingMode,
      nextParticipants?: string[],
      nextTitle?: string
    ) => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      ws.send(
        JSON.stringify({
          type: 'setMeetingMode',
          meetingMode: nextMeetingMode,
          ...(nextParticipants !== undefined
            ? { meetingParticipants: nextParticipants }
            : {}),
          ...(nextTitle !== undefined ? { meetingTitle: nextTitle } : {}),
        })
      );
    },
    []
  );

  const inviteSoraToSpeak = useCallback((customPrompt?: string) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    userSpokeForCurrentTurnRef.current = true;
    setMeetingListenState('addressed');
    ws.send(
      JSON.stringify({
        type: 'inviteSoraToSpeak',
        ...(customPrompt ? { text: customPrompt } : {}),
      })
    );
    return true;
  }, []);

  const syncContext = useCallback(
    (
      memoryEnabled: boolean,
      memories: MemoryItem[],
      mode: CommunicationMode,
      voiceName?: string
    ) => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      ws.send(
        JSON.stringify({
          type: 'context',
          memoryEnabled,
          memories,
          mode,
          ...(voiceName ? { voiceName } : {}),
        })
      );
    },
    []
  );

  const setVoice = useCallback(
    (voiceName: string) => {
      const clean = voiceName.trim();
      if (!clean) return;
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      stopPlayback();
      ws.send(JSON.stringify({ type: 'setVoice', voiceName: clean }));
    },
    [stopPlayback]
  );

  useEffect(() => {
    return onGmailSessionChange(() => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'setGmailToken',
            gmailAccessToken: getGmailAccessToken() ?? '',
            gmailTokensMap: getGmailTokensMap(),
            imapSessionsMap: getImapSessionsMap(),
            microsoftSessionsMap: getMicrosoftSessionsMap(),
            archiveSessionsMap: getArchiveSessionsMap(),
            jmapSessionsMap: getJmapSessionsMap(),
            phoneSessionIds: getPhoneSessionIds(),
          })
        );
      }
    });
  }, []);

  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  return {
    connectionState,
    liveError,
    statusNotice,
    isSoraSpeaking,
    meetingListenState,
    micLevel,
    audioInputs,
    selectedInputId,
    activeInputLabel,
    selectInputDevice,
    connect,
    disconnect,
    sendLiveText,
    setMeetingConfig,
    inviteSoraToSpeak,
    syncContext,
    setVoice,
    stopPlayback,
    interruptSora,
  };
}
