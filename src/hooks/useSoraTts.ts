import { useCallback, useRef, useState } from 'react';

const BROWSER_VOICE_PROFILES: Record<
  string,
  { pitch: number; rate: number; idx: number }
> = {
  Aoede: { pitch: 1.0, rate: 0.97, idx: 0 },
  Leda: { pitch: 0.88, rate: 0.92, idx: 1 },
  Kore: { pitch: 1.08, rate: 0.99, idx: 2 },
  Zephyr: { pitch: 1.14, rate: 1.04, idx: 3 },
};

export function useSoraTts(authToken: string | null) {
  const [isSpeakingId, setIsSpeakingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const authTokenRef = useRef<string | null>(authToken);
  authTokenRef.current = authToken;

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
        const profile =
          BROWSER_VOICE_PROFILES[voiceName] ?? BROWSER_VOICE_PROFILES.Aoede;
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
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (authTokenRef.current) {
          headers.Authorization = `Bearer ${authTokenRef.current}`;
        }
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers,
          body: JSON.stringify({ text, voiceName }),
          signal: controller.signal,
        });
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
