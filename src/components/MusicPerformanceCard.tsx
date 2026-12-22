import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Info,
  Mic,
  Music,
  Play,
  Repeat,
  Square,
  Volume2,
} from 'lucide-react';
import type { MusicPerformance } from '../types/sora';
import { getAuthHeaders, notifyAuthUnauthorized } from '../utils/authSession';
import {
  renderPerformanceToWav,
  SoraMusicPlayer,
  type MusicPlaybackSnapshot,
} from '../utils/musicSynth';

function buildMusicMarkdown(data: MusicPerformance): string {
  const lines: string[] = [];
  lines.push(`# ${data.interpretationTitle}`);
  lines.push(`*Inspiré de « ${data.requestedTitle} » — ${data.requestedArtist}*`);
  lines.push('');
  lines.push(`- **Style** : ${data.styleLabel}`);
  lines.push(`- **Tonalité / Gamme** : ${data.key} (${data.scale})`);
  lines.push(`- **Tempo** : ${data.bpm} BPM · Mesure ${data.timeSignature}`);
  lines.push(`- **Ambiance** : ${data.mood}`);
  lines.push(`- **Structure** : ${data.structureSummary}`);
  lines.push('');
  lines.push(`> ${data.integrityNotice}`);
  lines.push('');
  lines.push('## Analyse harmonique & rythmique');
  lines.push(data.harmonicAnalysis);
  lines.push(`- **Groove** : ${data.grooveDescription}`);
  lines.push('');
  lines.push('## Sections, accords & lignes originales');
  for (const sec of data.sections) {
    lines.push(`### ${sec.name} [${sec.dynamic}] — ${sec.mood}`);
    lines.push(`- **Accords** : ${sec.chords.map((c) => `${c.symbol} (${c.roman})`).join(' | ')}`);
    if (sec.vocalLine) lines.push(`- **Ligne vocale** : ${sec.vocalLine}`);
    if (sec.expressionCue) lines.push(`- **Expression** : ${sec.expressionCue}`);
    lines.push('');
  }
  lines.push('## Guide technique vocal');
  lines.push(`- **Tessiture recommandée** : ${data.vocalGuide.recommendedRange}`);
  lines.push(`- **Respiration** : ${data.vocalGuide.breathingTip}`);
  lines.push(`- **Résonance** : ${data.vocalGuide.resonanceTip}`);
  lines.push(`- **Phrasé** : ${data.vocalGuide.phrasingTip}`);
  lines.push('### Échauffement recommandé');
  data.vocalGuide.warmupExercises.forEach((e) => lines.push(`- ${e}`));
  return lines.join('\n');
}

function formatDuration(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export interface MusicPerformanceCardProps {
  data: MusicPerformance;
  onAskSora?: (prompt: string) => void;
}

export function MusicPerformanceCard({
  data,
  onAskSora,
}: MusicPerformanceCardProps) {
  type TabId = 'interpretation' | 'partition' | 'voix' | 'analyse';

  const [activeTab, setActiveTab] = useState<TabId>('interpretation');
  const [bpm, setBpm] = useState(data.bpm);
  const [transpose, setTranspose] = useState(0);
  const [includeMelody, setIncludeMelody] = useState(true);
  const [loop, setLoop] = useState(false);
  const [melodyVolume, setMelodyVolume] = useState(0.75);
  const [backingVolume, setBackingVolume] = useState(0.65);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isSingingVoice, setIsSingingVoice] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [isRenderingWav, setIsRenderingWav] = useState(false);
  const [copied, setCopied] = useState(false);
  const [snapshot, setSnapshot] = useState<MusicPlaybackSnapshot | null>(null);

  const playerRef = useRef<SoraMusicPlayer | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    playerRef.current = new SoraMusicPlayer();
    return () => {
      playerRef.current?.stop();
      if (ttsAbortRef.current) ttsAbortRef.current.abort();
      if (ttsAudioRef.current) {
        ttsAudioRef.current.pause();
        ttsAudioRef.current.src = '';
      }
    };
  }, []);

  const markdown = useMemo(() => buildMusicMarkdown(data), [data]);

  const stopAll = () => {
    playerRef.current?.stop();
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current.src = '';
      ttsAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setIsPlaying(false);
    setIsSingingVoice(false);
    setSnapshot(null);
  };

  const handleTogglePlay = () => {
    if (isPlaying && !isSingingVoice) {
      stopAll();
      return;
    }
    stopAll();
    setVoiceError(null);
    setIsPlaying(true);
    playerRef.current?.play(
      data,
      {
        bpm,
        transposeSemitones: transpose,
        melodyVolume,
        backingVolume,
        includeMelody,
        loop,
      },
      (snap) => setSnapshot(snap),
      () => {
        setIsPlaying(false);
        setSnapshot(null);
      }
    );
  };

  const handleSingWithSoraVoice = async () => {
    if (isSingingVoice) {
      stopAll();
      return;
    }
    if (!data.spokenLyricsScript.trim()) return;

    stopAll();
    setVoiceError(null);
    setIsSingingVoice(true);
    setIsPlaying(true);

    // Start gentle instrumental backing without the synth melody so Sora's voice leads cleanly
    playerRef.current?.play(
      data,
      {
        bpm,
        transposeSemitones: transpose,
        melodyVolume: 0,
        backingVolume: Math.min(0.45, backingVolume * 0.65),
        includeMelody: false,
        loop: true,
      },
      (snap) => setSnapshot(snap),
      () => {}
    );

    const controller = new AbortController();
    ttsAbortRef.current = controller;

    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          text: data.spokenLyricsScript,
          voiceName: 'fr-fr-csagent-3',
        }),
        signal: controller.signal,
      });
      if (res.status === 401) {
        notifyAuthUnauthorized();
        stopAll();
        return;
      }
      if (!res.ok) {
        throw new Error('La voix de Sora est momentanément indisponible.');
      }
      const payload = (await res.json()) as {
        audioBase64?: string;
        fallbackSpeech?: boolean;
        text?: string;
      };
      if (controller.signal.aborted) return;

      if (payload.audioBase64) {
        const audio = new Audio(`data:audio/wav;base64,${payload.audioBase64}`);
        ttsAudioRef.current = audio;
        audio.playbackRate = 0.88;
        audio.onended = () => {
          stopAll();
        };
        audio.onerror = () => {
          stopAll();
          setVoiceError('Impossible de lire le flux vocal.');
        };
        await audio.play();
      } else if (payload.fallbackSpeech && payload.text && 'speechSynthesis' in window) {
        const utt = new SpeechSynthesisUtterance(payload.text);
        utt.lang = 'fr-FR';
        utt.rate = 0.82;
        utt.pitch = 0.96;
        utt.onend = () => stopAll();
        utt.onerror = () => stopAll();
        window.speechSynthesis.speak(utt);
      } else {
        throw new Error('Aucun flux audio retourné.');
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        stopAll();
        setVoiceError(
          err instanceof Error
            ? err.message
            : 'Impossible de lancer la voix de Sora.'
        );
      }
    }
  };

  const handleDownloadWav = async () => {
    setIsRenderingWav(true);
    try {
      const blob = await renderPerformanceToWav(data, {
        bpm,
        transposeSemitones: transpose,
        melodyVolume,
        backingVolume,
        includeMelody,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${data.id}.wav`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    } finally {
      setIsRenderingWav(false);
    }
  };

  const handleDownloadMarkdown = () => {
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${data.id}-partition.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const handleCopy = () => {
    void navigator.clipboard?.writeText(markdown).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  };

  const tabs: Array<{ id: TabId; label: string }> = [
    { id: 'interpretation', label: 'Interprétation' },
    { id: 'partition', label: 'Partition & Accords' },
    { id: 'voix', label: 'Technique vocale' },
    { id: 'analyse', label: 'Analyse musicale' },
  ];

  const adjustedDuration = Math.round((data.totalBeats / Math.max(52, bpm)) * 60);

  return (
    <div className="mt-4 rounded-2xl border border-[#DFDDD5] dark:border-[#253038] bg-[#FAF9F6] dark:bg-[#14191D] text-[#1A1D1F] dark:text-[#EDF1F3] overflow-hidden shadow-sm">
      {/* Header */}
      <div className="px-4 sm:px-5 pt-4 pb-3 border-b border-[#E8E6DE] dark:border-[#222B32]">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0F766E]/10 dark:bg-[#2DD4BF]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
            <Music className="h-3.5 w-3.5" />
            {data.styleLabel}
          </span>
          <span className="inline-flex items-center rounded-full border border-[#D8D6CE] dark:border-[#2E3A42] px-2 py-0.5 text-[11px] font-medium text-[#545D64] dark:text-[#AAB5BD]">
            {data.key} · {data.scale}
          </span>
          <span className="inline-flex items-center rounded-full border border-[#D8D6CE] dark:border-[#2E3A42] px-2 py-0.5 text-[11px] text-[#545D64] dark:text-[#AAB5BD]">
            {bpm} BPM · {data.timeSignature}
          </span>
          <span className="text-[11px] text-[#6A737B] dark:text-[#8B98A1] tabular-nums">
            ~{formatDuration(adjustedDuration)}
          </span>
        </div>

        <h3 className="text-base sm:text-lg font-semibold leading-snug tracking-tight">
          {data.interpretationTitle}
        </h3>
        <p className="mt-0.5 text-xs text-[#5A636A] dark:text-[#9CA8B1]">
          Référence demandée : <strong>{data.requestedTitle}</strong> — {data.requestedArtist}
        </p>

        {/* Playback controls bar */}
        <div className="mt-3 rounded-xl bg-white dark:bg-[#181F24] border border-[#E4E2D9] dark:border-[#263038] p-3 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePlay}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] hover:bg-[#0D665F] text-white px-3 py-1.5 text-xs font-medium transition-colors"
            >
              {isPlaying && !isSingingVoice ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current" />
                  Arrêter
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Jouer la mélodie
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => void handleSingWithSoraVoice()}
              disabled={!data.spokenLyricsScript.trim()}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors border ${
                isSingingVoice
                  ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] dark:text-[#2DD4BF]'
                  : 'border-[#D8D6CE] dark:border-[#2E3A42] bg-[#FAF9F6] dark:bg-[#14191D] hover:bg-[#F2F0E8] dark:hover:bg-[#1F272E]'
              }`}
            >
              <Mic className="h-3.5 w-3.5" />
              {isSingingVoice ? 'Arrêter la voix' : 'Voix de Sora sur musique'}
            </button>
            <button
              type="button"
              onClick={() => setLoop((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                loop
                  ? 'border-[#0F766E] text-[#0F766E] dark:text-[#2DD4BF] bg-[#0F766E]/10'
                  : 'border-[#D8D6CE] dark:border-[#2E3A42] text-[#5A636A] dark:text-[#9CA8B1]'
              }`}
              title="Répéter en boucle"
            >
              <Repeat className="h-3.5 w-3.5" />
              Boucle
            </button>
          </div>

          {/* Progress & active note */}
          <div className="space-y-1.5">
            <div className="h-1.5 w-full rounded-full bg-[#ECEAE2] dark:bg-[#232D35] overflow-hidden">
              <div
                className="h-full bg-[#0F766E] dark:bg-[#2DD4BF] transition-all duration-100"
                style={{ width: `${Math.round((snapshot?.progress ?? 0) * 100)}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5A636A] dark:text-[#9CA8B1]">
              <span>
                {snapshot ? (
                  <>
                    Accord : <strong className="text-[#0F766E] dark:text-[#2DD4BF]">{snapshot.chordSymbol}</strong> ({snapshot.chordRoman})
                    {snapshot.activeNote && (
                      <>
                        {' · '}Note : <strong>{snapshot.activeNote}</strong>
                      </>
                    )}
                    {snapshot.activeLyricCue && !isSingingVoice && (
                      <>
                        {' · '}<em>« {snapshot.activeLyricCue} »</em>
                      </>
                    )}
                  </>
                ) : (
                  `Prêt à jouer · ${data.structureSummary}`
                )}
              </span>
              <span className="tabular-nums">
                {transpose === 0 ? 'Ton original' : `Transp. ${transpose > 0 ? '+' : ''}${transpose} st`}
              </span>
            </div>
          </div>

          {/* Precision sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1 border-t border-[#EEECE5] dark:border-[#222B32] text-[11px]">
            <label className="space-y-1">
              <span className="flex justify-between text-[#5A636A] dark:text-[#9CA8B1]">
                <span>Tempo</span>
                <strong className="tabular-nums">{bpm} BPM</strong>
              </span>
              <input
                type="range"
                min={52}
                max={160}
                value={bpm}
                onChange={(e) => setBpm(Number(e.target.value))}
                className="w-full accent-[#0F766E]"
              />
            </label>
            <label className="space-y-1">
              <span className="flex justify-between text-[#5A636A] dark:text-[#9CA8B1]">
                <span>Transposition</span>
                <strong className="tabular-nums">{transpose > 0 ? `+${transpose}` : transpose} st</strong>
              </span>
              <input
                type="range"
                min={-6}
                max={6}
                value={transpose}
                onChange={(e) => setTranspose(Number(e.target.value))}
                className="w-full accent-[#0F766E]"
              />
            </label>
            <label className="space-y-1">
              <span className="flex items-center justify-between text-[#5A636A] dark:text-[#9CA8B1]">
                <span className="inline-flex items-center gap-1">
                  <Volume2 className="h-3 w-3" /> Mélodie
                </span>
                <strong className="tabular-nums">{Math.round(melodyVolume * 100)}%</strong>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(melodyVolume * 100)}
                onChange={(e) => setMelodyVolume(Number(e.target.value) / 100)}
                className="w-full accent-[#0F766E]"
              />
            </label>
            <label className="space-y-1">
              <span className="flex items-center justify-between text-[#5A636A] dark:text-[#9CA8B1]">
                <span className="inline-flex items-center gap-1">
                  <Volume2 className="h-3 w-3" /> Musique
                </span>
                <strong className="tabular-nums">{Math.round(backingVolume * 100)}%</strong>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(backingVolume * 100)}
                onChange={(e) => setBackingVolume(Number(e.target.value) / 100)}
                className="w-full accent-[#0F766E]"
              />
            </label>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px]">
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#545D64] dark:text-[#AAB5BD]">
              <input
                type="checkbox"
                checked={includeMelody}
                onChange={(e) => setIncludeMelody(e.target.checked)}
                className="accent-[#0F766E]"
              />
              Inclure la ligne mélodique chantée (mode karaoké si décoché)
            </label>
            {voiceError && (
              <span className="text-[#B91C1C] dark:text-[#FCA5A5]">{voiceError}</span>
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex overflow-x-auto border-b border-[#E8E6DE] dark:border-[#222B32] bg-[#F3F1EA]/70 dark:bg-[#101518]">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 px-3.5 py-2.5 text-xs font-medium transition-colors border-b-2 ${
                active
                  ? 'border-[#0F766E] dark:border-[#2DD4BF] text-[#0F766E] dark:text-[#2DD4BF] bg-[#FAF9F6] dark:bg-[#14191D]'
                  : 'border-transparent text-[#5A636A] dark:text-[#9CA8B1] hover:text-[#1A1D1F] dark:hover:text-[#EDF1F3]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Content */}
      <div className="p-4 sm:p-5 space-y-3 text-xs sm:text-sm leading-relaxed">
        <div className="rounded-xl bg-[#F3F1EA]/80 dark:bg-[#182026] border border-[#E4E2D9] dark:border-[#263038] px-3 py-2 flex items-start gap-2 text-[11px] text-[#545D64] dark:text-[#AAB5BD]">
          <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#0F766E] dark:text-[#2DD4BF]" />
          <span>{data.integrityNotice}</span>
        </div>

        {activeTab === 'interpretation' && (
          <div className="space-y-2.5">
            {data.sections.map((sec, idx) => {
              const isActive = isPlaying && snapshot?.sectionIndex === idx;
              return (
                <div
                  key={sec.id}
                  className={`rounded-xl border p-3.5 transition-colors ${
                    isActive
                      ? 'border-[#0F766E] dark:border-[#2DD4BF] bg-[#0F766E]/6 dark:bg-[#2DD4BF]/10'
                      : 'border-[#E4E2D9] dark:border-[#263038] bg-white dark:bg-[#181F24]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-xs text-[#0F766E] dark:text-[#2DD4BF]">
                        {sec.name}
                      </span>
                      <span className="rounded bg-[#F2F0E8] dark:bg-[#212A31] px-1.5 py-0.5 text-[10px] font-medium uppercase">
                        {sec.dynamic}
                      </span>
                    </div>
                    <span className="text-[11px] text-[#6A737B] dark:text-[#8B98A1]">
                      {sec.mood}
                    </span>
                  </div>
                  {sec.vocalLine ? (
                    <p className="text-sm font-medium leading-relaxed text-[#1A1D1F] dark:text-[#EDF1F3]">
                      {sec.vocalLine}
                    </p>
                  ) : (
                    <p className="text-xs italic text-[#6A737B] dark:text-[#8B98A1]">
                      (Passage instrumental)
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {sec.chords.map((c, ci) => (
                      <span
                        key={ci}
                        className="rounded-md bg-[#F2F0E8] dark:bg-[#212A31] px-2 py-0.5 text-[11px] font-mono text-[#3D464D] dark:text-[#C5CFD6]"
                      >
                        {c.symbol}
                      </span>
                    ))}
                  </div>
                  {sec.expressionCue && (
                    <p className="mt-1.5 text-[11px] italic text-[#5A636A] dark:text-[#9CA8B1]">
                      Interprétation : {sec.expressionCue}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {activeTab === 'partition' && (
          <div className="space-y-3">
            {data.sections.map((sec) => (
              <div
                key={sec.id}
                className="rounded-xl border border-[#E4E2D9] dark:border-[#263038] bg-white dark:bg-[#181F24] p-3.5 space-y-2"
              >
                <div className="font-semibold text-xs text-[#0F766E] dark:text-[#2DD4BF]">
                  {sec.name} · [{sec.dynamic}]
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {sec.chords.map((c, ci) => (
                    <div
                      key={ci}
                      className="rounded-lg bg-[#FAF9F6] dark:bg-[#13181C] border border-[#EBE9E2] dark:border-[#232C33] p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <strong className="font-mono text-sm">{c.symbol}</strong>
                        <span className="text-[11px] text-[#0F766E] dark:text-[#2DD4BF] font-medium">
                          {c.roman}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] text-[#5A636A] dark:text-[#9CA8B1]">
                        Notes : {c.notes.join(' – ')} ({c.durationBeats} temps)
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'voix' && (
          <div className="space-y-3 text-xs">
            <div className="rounded-xl border border-[#E4E2D9] dark:border-[#263038] bg-white dark:bg-[#181F24] p-3.5 space-y-2">
              <div>
                <strong className="text-[#0F766E] dark:text-[#2DD4BF]">Tessiture conseillée :</strong>{' '}
                {data.vocalGuide.recommendedRange}
              </div>
              <div>
                <strong>Respiration :</strong> {data.vocalGuide.breathingTip}
              </div>
              <div>
                <strong>Résonance :</strong> {data.vocalGuide.resonanceTip}
              </div>
              <div>
                <strong>Phrasé & nuances :</strong> {data.vocalGuide.phrasingTip}
              </div>
            </div>
            <div className="rounded-xl border border-[#E4E2D9] dark:border-[#263038] bg-white dark:bg-[#181F24] p-3.5">
              <div className="font-semibold mb-1.5">Échauffement vocal recommandé</div>
              <ul className="list-disc pl-4 space-y-1 text-[#3D464D] dark:text-[#C5CFD6]">
                {data.vocalGuide.warmupExercises.map((ex, i) => (
                  <li key={i}>{ex}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {activeTab === 'analyse' && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="rounded-xl bg-white dark:bg-[#181F24] border border-[#E4E2D9] dark:border-[#263038] p-3">
                <div className="text-[10px] uppercase tracking-wider text-[#6A737B]">Tonalité</div>
                <div className="font-semibold mt-0.5">{data.key}</div>
              </div>
              <div className="rounded-xl bg-white dark:bg-[#181F24] border border-[#E4E2D9] dark:border-[#263038] p-3">
                <div className="text-[10px] uppercase tracking-wider text-[#6A737B]">Gamme</div>
                <div className="font-semibold mt-0.5">{data.scale}</div>
              </div>
              <div className="rounded-xl bg-white dark:bg-[#181F24] border border-[#E4E2D9] dark:border-[#263038] p-3">
                <div className="text-[10px] uppercase tracking-wider text-[#6A737B]">Tempo</div>
                <div className="font-semibold mt-0.5">{data.bpm} BPM</div>
              </div>
              <div className="rounded-xl bg-white dark:bg-[#181F24] border border-[#E4E2D9] dark:border-[#263038] p-3">
                <div className="text-[10px] uppercase tracking-wider text-[#6A737B]">Mesure</div>
                <div className="font-semibold mt-0.5">{data.timeSignature}</div>
              </div>
            </div>
            <div className="rounded-xl border border-[#E4E2D9] dark:border-[#263038] bg-white dark:bg-[#181F24] p-3.5 space-y-2">
              <div>
                <strong>Analyse harmonique :</strong> {data.harmonicAnalysis}
              </div>
              <div>
                <strong>Mise en place rythmique :</strong> {data.grooveDescription}
              </div>
              <div>
                <strong>Structure :</strong> {data.structureSummary}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer export actions */}
      <div className="px-4 sm:px-5 py-3 border-t border-[#E8E6DE] dark:border-[#222B32] bg-[#F3F1EA]/70 dark:bg-[#101518] flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void handleDownloadWav()}
          disabled={isRenderingWav}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] hover:bg-[#0D665F] disabled:opacity-60 text-white px-3 py-1.5 text-xs font-medium transition-colors"
        >
          <Download className="h-3.5 w-3.5" />
          {isRenderingWav ? 'Export WAV...' : 'Audio (.wav)'}
        </button>
        <button
          type="button"
          onClick={handleDownloadMarkdown}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D6CE] dark:border-[#2E3A42] bg-white dark:bg-[#1A2127] px-3 py-1.5 text-xs font-medium hover:bg-[#F7F6F1] dark:hover:bg-[#222B32]"
        >
          <Download className="h-3.5 w-3.5" />
          Fiche (.md)
        </button>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D6CE] dark:border-[#2E3A42] bg-white dark:bg-[#1A2127] px-3 py-1.5 text-xs font-medium hover:bg-[#F7F6F1] dark:hover:bg-[#222B32]"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
          Copier
        </button>
        {onAskSora && (
          <button
            type="button"
            onClick={() =>
              onAskSora(
                `Adapte cette interprétation inspirée de « ${data.requestedTitle} » (${data.requestedArtist}) dans une version acoustique plus lente et plus douce, avec de nouvelles nuances vocales.`
              )
            }
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-[#0F766E]/30 dark:border-[#2DD4BF]/30 px-3 py-1.5 text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF] hover:bg-[#0F766E]/10"
          >
            Changer l’arrangement
          </button>
        )}
      </div>
    </div>
  );
}
