import { useCallback, useRef, useState } from 'react';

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
    setIsSpeakingId(null);
  }, []);

  const speak = useCallback(
    async (messageId: string, text: string, voiceName: string) => {
      stop();
      const controller = new AbortController();
      abortRef.current = controller;
      setIsSpeakingId(messageId);

      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, voiceName }),
          signal: controller.signal,
        });
        if (!res.ok) {
          setIsSpeakingId(null);
          return;
        }
        const data = (await res.json()) as { audioBase64?: string };
        if (!data.audioBase64 || controller.signal.aborted) {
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
    [stop]
  );

  return {
    isSpeakingId,
    speak,
    stop,
  };
}
