import { useCallback, useRef, useState } from 'react';
import { getAuthHeaders, notifyAuthUnauthorized } from '../utils/authSession';

const CALM_BROWSER_VOICE_PROFILE = { pitch: 0.92, rate: 0.75, idx: 0 };
const SORA_TTS_PLAYBACK_RATE = 0.86;

export function useSoraTts() {
  const [isSpeakingId, setIsSpeakingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const stop = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore synthesis cancel errors
      }
    }
    setIsSpeakingId(null);
  }, []);

  const speakWithBrowserFallback = useCallback(
    (text: string, voiceName: string) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setIsSpeakingId(null);
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'fr-FR';
        const profile = CALM_BROWSER_VOICE_PROFILE;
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
        utterance.onend = () => setIsSpeakingId(null);
        utterance.onerror = () => setIsSpeakingId(null);
        window.speechSynthesis.speak(utterance);
      } catch {
        setIsSpeakingId(null);
      }
    },
    []
  );

  const speak = useCallback(
    async (messageId: string, text: string, voiceName: string) => {
      stop();
      const controller = new AbortController();
      abortRef.current = controller;
      setIsSpeakingId(messageId);

      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ text, voiceName: 'fr-fr-csagent-3' }),
          signal: controller.signal,
        });
        if (res.status === 401) {
          notifyAuthUnauthorized();
          setIsSpeakingId(null);
          return;
        }
        if (!res.ok) {
          setIsSpeakingId(null);
          return;
        }
        const data = (await res.json()) as {
          audioBase64?: string;
          fallbackSpeech?: boolean;
          text?: string;
          voiceName?: string;
        };
        if (controller.signal.aborted) {
          setIsSpeakingId(null);
          return;
        }
        if (data.fallbackSpeech && data.text) {
          speakWithBrowserFallback(data.text, data.voiceName || voiceName);
          return;
        }
        if (!data.audioBase64) {
          setIsSpeakingId(null);
          return;
        }

        const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
        const pitchAwareAudio = audio as HTMLAudioElement & {
          preservesPitch?: boolean;
          mozPreservesPitch?: boolean;
          webkitPreservesPitch?: boolean;
        };
        pitchAwareAudio.preservesPitch = true;
        pitchAwareAudio.mozPreservesPitch = true;
        pitchAwareAudio.webkitPreservesPitch = true;
        audio.playbackRate = SORA_TTS_PLAYBACK_RATE;
        audioRef.current = audio;
        audio.onended = () => {
          setIsSpeakingId(null);
          audioRef.current = null;
        };
        audio.onerror = () => {
          setIsSpeakingId(null);
          audioRef.current = null;
        };
        await audio.play();
      } catch {
        setIsSpeakingId(null);
      }
    },
    [stop, speakWithBrowserFallback]
  );

  return {
    isSpeakingId,
    speak,
    stop,
  };
}
