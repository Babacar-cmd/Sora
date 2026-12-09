import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CommunicationMode,
  GroundingSource,
  MemoryItem,
  MemoryMutationEvent,
  OsintFinding,
  SharedResource,
} from '../types/sora';

export type LiveConnectionState = 'idle' | 'connecting' | 'connected' | 'error';

interface UseSoraLiveAudioOptions {
  voiceName: string;
  mode: CommunicationMode;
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
  onShareCreated?: (resource: SharedResource) => void;
  onShareUpdated?: (resource: SharedResource) => void;
}

function downsampleBuffer(
  buffer: Float32Array,
  sampleRate: number,
  targetRate: number
): Float32Array {
  if (sampleRate === targetRate || sampleRate < targetRate) {
    return buffer;
  }
  const ratio = sampleRate / targetRate;
  const newLength = Math.round(buffer.length / ratio);
  const result = new Float32Array(newLength);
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
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 0x8000;
  }
  return float32;
}

export function useSoraLiveAudio(options: UseSoraLiveAudioOptions) {
  const [connectionState, setConnectionState] = useState<LiveConnectionState>('idle');
  const [liveError, setLiveError] = useState<string | null>(null);
  const [isSoraSpeaking, setIsSoraSpeaking] = useState(false);
  const [micLevel, setMicLevel] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef<number>(0);

  const micEnabledRef = useRef(options.micEnabled);
  const soraVoiceEnabledRef = useRef(options.soraVoiceEnabled);
  const callbacksRef = useRef(options);
  const hangupPendingRef = useRef(false);
  const hangupTimerRef = useRef<number | null>(null);
  const disconnectRef = useRef<() => void>(() => {});

  useEffect(() => {
    micEnabledRef.current = options.micEnabled;
    if (!options.micEnabled) {
      setMicLevel(0);
    }
  }, [options.micEnabled]);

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
    setIsSoraSpeaking(false);
  }, []);

  useEffect(() => {
    soraVoiceEnabledRef.current = options.soraVoiceEnabled;
    if (!options.soraVoiceEnabled) {
      stopPlayback();
    }
  }, [options.soraVoiceEnabled, stopPlayback]);

  useEffect(() => {
    callbacksRef.current = options;
  }, [options]);

  const playPcmChunk = useCallback((base64Audio: string) => {
    if (!soraVoiceEnabledRef.current) return;
    const ctx = outputCtxRef.current;
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const float32 = base64ToPcmFloat32(base64Audio);
    if (float32.length === 0) return;

    const audioBuffer = ctx.createBuffer(1, float32.length, 24000);
    audioBuffer.getChannelData(0).set(float32);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);

    const startTime = Math.max(ctx.currentTime, nextStartTimeRef.current);
    source.start(startTime);
    nextStartTimeRef.current = startTime + audioBuffer.duration;

    activeSourcesRef.current.add(source);
    setIsSoraSpeaking(true);

    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0) {
        setIsSoraSpeaking(false);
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
  }, []);

  const disconnect = useCallback(() => {
    hangupPendingRef.current = false;
    if (hangupTimerRef.current !== null) {
      window.clearTimeout(hangupTimerRef.current);
      hangupTimerRef.current = null;
    }
    stopPlayback();
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (inputCtxRef.current) {
      void inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      void outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    setMicLevel(0);
    setConnectionState('idle');
  }, [stopPlayback]);

  useEffect(() => {
    disconnectRef.current = disconnect;
  }, [disconnect]);

  const connect = useCallback(async () => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      return;
    }

    hangupPendingRef.current = false;
    if (hangupTimerRef.current !== null) {
      window.clearTimeout(hangupTimerRef.current);
      hangupTimerRef.current = null;
    }
    setLiveError(null);
    setConnectionState('connecting');

    try {
      // Create and resume AudioContexts synchronously on user gesture before awaiting getUserMedia
      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      if (inputCtx.state === 'suspended') {
        void inputCtx.resume();
      }
      if (outputCtx.state === 'suspended') {
        void outputCtx.resume();
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${location.host}/ws/live`);
      wsRef.current = ws;

      ws.onopen = () => {
        const currentOpts = callbacksRef.current;
        ws.send(
          JSON.stringify({
            type: 'init',
            voiceName: currentOpts.voiceName,
            mode: currentOpts.mode,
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
          code?: number;
          graceful?: boolean;
          event?: MemoryMutationEvent;
          finding?: OsintFinding;
          sources?: GroundingSource[];
          resource?: SharedResource;
        };
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }

        if (msg.type === 'ready') {
          if (inputCtx.state === 'suspended') {
            await inputCtx.resume().catch(() => {});
          }
          if (outputCtx.state === 'suspended') {
            await outputCtx.resume().catch(() => {});
          }
          setConnectionState('connected');

          const source = inputCtx.createMediaStreamSource(stream);
          const processor = inputCtx.createScriptProcessor(2048, 1, 1);
          const silentGain = inputCtx.createGain();
          silentGain.gain.value = 0;
          processorRef.current = processor;

          let lastLevelUpdate = 0;
          processor.onaudioprocess = (e) => {
            if (
              hangupPendingRef.current ||
              !micEnabledRef.current ||
              ws.readyState !== WebSocket.OPEN
            ) {
              return;
            }
            const channel = e.inputBuffer.getChannelData(0);
            const now = performance.now();
            if (now - lastLevelUpdate > 65) {
              lastLevelUpdate = now;
              let sum = 0;
              for (let i = 0; i < channel.length; i += 4) {
                sum += channel[i] * channel[i];
              }
              const rms = Math.sqrt(sum / (channel.length / 4));
              setMicLevel(Math.min(1, rms * 5.5));
            }
            const pcm16k = downsampleBuffer(channel, inputCtx.sampleRate, 16000);
            const base64 = pcmFloat32ToBase64(pcm16k);
            ws.send(JSON.stringify({ type: 'audio', data: base64 }));
          };

          source.connect(processor);
          processor.connect(silentGain);
          silentGain.connect(inputCtx.destination);
        } else if (msg.type === 'audio' && msg.data) {
          playPcmChunk(msg.data);
        } else if (msg.type === 'inputTranscript' && msg.text) {
          callbacksRef.current.onUserTranscript(msg.text, false);
        } else if (msg.type === 'outputTranscript' && msg.text) {
          callbacksRef.current.onSoraTranscript(msg.text, false);
        } else if (msg.type === 'interrupted') {
          stopPlayback();
          callbacksRef.current.onSoraTranscript('', true);
        } else if (msg.type === 'turnComplete') {
          callbacksRef.current.onUserTranscript('', true);
          callbacksRef.current.onSoraTranscript('', true);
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
        } else if (msg.type === 'shareCreated' && msg.resource) {
          callbacksRef.current.onShareCreated?.(msg.resource);
        } else if (msg.type === 'shareUpdated' && msg.resource) {
          callbacksRef.current.onShareUpdated?.(msg.resource);
        } else if (msg.type === 'closed') {
          if (hangupPendingRef.current || msg.graceful) {
            hangupPendingRef.current = true;
            if (activeSourcesRef.current.size === 0) {
              disconnectRef.current();
            }
            return;
          }
          const detail = msg.reason
            ? `Session vocale interrompue (${msg.reason}).`
            : 'La session vocale s’est fermée. Vérifiez que GEMINI_API_KEY est bien valide sur le serveur.';
          setLiveError(detail);
          setConnectionState('error');
        } else if (msg.type === 'error') {
          setLiveError(msg.message || 'Erreur de connexion vocale.');
          setConnectionState('error');
        }
      };

      ws.onerror = () => {
        setLiveError('Impossible d’établir l’appel vocal en temps réel.');
        setConnectionState('error');
      };

      ws.onclose = () => {
        setConnectionState((prev) => (prev === 'error' ? 'error' : 'idle'));
      };
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'L’accès au microphone a été refusé. Autorisez-le dans votre navigateur pour utiliser le mode vocal.'
          : err instanceof Error
          ? err.message
          : 'Impossible d’accéder au microphone.';
      setLiveError(msg);
      setConnectionState('error');
      disconnect();
    }
  }, [disconnect, playPcmChunk, stopPlayback]);

  const sendLiveText = useCallback((text: string) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify({ type: 'text', text }));
    return true;
  }, []);

  const syncContext = useCallback(
    (memoryEnabled: boolean, memories: MemoryItem[], mode: CommunicationMode) => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      ws.send(
        JSON.stringify({
          type: 'context',
          memoryEnabled,
          memories,
          mode,
        })
      );
    },
    []
  );

  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  return {
    connectionState,
    liveError,
    isSoraSpeaking,
    micLevel,
    connect,
    disconnect,
    sendLiveText,
    syncContext,
    stopPlayback,
  };
}
