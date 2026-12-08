import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import {
  ArrowUp,
  ExternalLink,
  Mic,
  MicOff,
  PanelRight,
  ShieldCheck,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AboutSoraView } from './components/AboutSoraView';
import { MemoryPanel } from './components/MemoryPanel';
import { OsintPanel } from './components/OsintPanel';
import { SoraAvatar } from './components/SoraAvatar';
import { VoiceStage } from './components/VoiceStage';
import { useSoraLiveAudio } from './hooks/useSoraLiveAudio';
import {
  loadSavedMessages,
  persistMessages,
  useSoraMemory,
} from './hooks/useSoraMemory';
import { useSoraTts } from './hooks/useSoraTts';
import {
  CURATED_FEMALE_VOICES,
  MEMORY_CATEGORY_LABELS,
  type ChatMessage,
  type CommunicationMode,
  type GroundingSource,
  type MemoryMutationEvent,
  type OsintFinding,
  type VoiceOption,
} from './types/sora';

type ActiveView = 'conversation' | 'memory' | 'osint' | 'about';

const STARTER_PROMPTS = [
  'Bonjour Sora, comment vas-tu aujourd’hui ?',
  'Nanga def Sora ? On peut discuter un peu ?',
  'J’aimerais vérifier si mon adresse e-mail apparaît dans une fuite de données.',
  'Peux-tu vérifier la sécurité DNS et RDAP du domaine lemonde.fr ?',
];

function isSafeHttpUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('conversation');
  const [mode, setMode] = useState<CommunicationMode>('text');
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadSavedMessages());
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [showSidePanel, setShowSidePanel] = useState(true);

  const [micEnabled, setMicEnabled] = useState(true);
  const [soraVoiceEnabled, setSoraVoiceEnabled] = useState(true);
  const [voices, setVoices] = useState<VoiceOption[]>(CURATED_FEMALE_VOICES);
  const [osintFindings, setOsintFindings] = useState<OsintFinding[]>([]);

  const {
    memoryEnabled,
    setMemoryEnabled,
    memories,
    addMemory,
    updateMemory,
    deleteMemory,
    clearAllMemories,
    applyMemoryMutation,
    selectedVoice,
    setSelectedVoice,
  } = useSoraMemory();

  const tts = useSoraTts();

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const liveUserMsgIdRef = useRef<string | null>(null);
  const liveSoraMsgIdRef = useRef<string | null>(null);
  const modeRef = useRef(mode);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    persistMessages(messages);
  }, [messages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isSending]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/voices')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { voices?: VoiceOption[] } | null) => {
        if (!cancelled && data?.voices && data.voices.length > 0) {
          setVoices(data.voices);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLiveUserTranscript = useCallback(
    (chunk: string, isFinal: boolean) => {
      if (chunk) {
        setMessages((prev) => {
          const currentId = liveUserMsgIdRef.current;
          if (currentId) {
            return prev.map((m) =>
              m.id === currentId ? { ...m, text: m.text + chunk } : m
            );
          }
          const newId = `msg-u-${Date.now()}`;
          liveUserMsgIdRef.current = newId;
          return [
            ...prev,
            {
              id: newId,
              role: 'user',
              text: chunk,
              timestamp: Date.now(),
              mode: modeRef.current,
              isTranscript: true,
            },
          ];
        });
      }
      if (isFinal) {
        liveUserMsgIdRef.current = null;
      }
    },
    []
  );

  const handleLiveSoraTranscript = useCallback(
    (chunk: string, isFinal: boolean) => {
      if (chunk) {
        setMessages((prev) => {
          const currentId = liveSoraMsgIdRef.current;
          if (currentId) {
            return prev.map((m) =>
              m.id === currentId ? { ...m, text: m.text + chunk } : m
            );
          }
          const newId = `msg-s-${Date.now()}`;
          liveSoraMsgIdRef.current = newId;
          return [
            ...prev,
            {
              id: newId,
              role: 'sora',
              text: chunk,
              timestamp: Date.now(),
              mode: modeRef.current,
              isTranscript: true,
            },
          ];
        });
      }
      if (isFinal) {
        liveSoraMsgIdRef.current = null;
      }
    },
    []
  );

  const handleOsintFinding = useCallback((finding: OsintFinding) => {
    setOsintFindings((prev) => [finding, ...prev]);
  }, []);

  const recentHistory = useMemo(
    () =>
      messages
        .filter((m) => !m.isStreaming && m.text.trim().length > 0)
        .slice(-10)
        .map((m) => ({ role: m.role, text: m.text })),
    [messages]
  );

  const liveAudio = useSoraLiveAudio({
    voiceName: selectedVoice,
    mode,
    memoryEnabled,
    memories,
    recentHistory,
    micEnabled,
    soraVoiceEnabled,
    onUserTranscript: handleLiveUserTranscript,
    onSoraTranscript: handleLiveSoraTranscript,
    onMemoryMutation: (ev: MemoryMutationEvent) => applyMemoryMutation(ev),
    onOsintFinding: handleOsintFinding,
  });

  useEffect(() => {
    if (liveAudio.connectionState === 'connected') {
      liveAudio.syncContext(memoryEnabled, memories, mode);
    }
  }, [memoryEnabled, memories, mode, liveAudio.connectionState, liveAudio.syncContext]);

  const handleModeChange = (nextMode: CommunicationMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    if (nextMode === 'text') {
      if (liveAudio.connectionState === 'connected' || liveAudio.connectionState === 'connecting') {
        liveAudio.disconnect();
      }
    } else {
      tts.stop();
    }
  };

  const handleToggleMic = () => {
    if (mode === 'text') {
      setMode('mixed');
      setMicEnabled(true);
      void liveAudio.connect();
      return;
    }
    const next = !micEnabled;
    setMicEnabled(next);
    if (next && liveAudio.connectionState === 'idle') {
      void liveAudio.connect();
    }
  };

  const handleToggleSoraVoice = () => {
    const next = !soraVoiceEnabled;
    setSoraVoiceEnabled(next);
    if (!next) {
      tts.stop();
    }
  };

  const handleSendText = async (overrideText?: string) => {
    const text = (overrideText ?? inputText).trim();
    if (!text || isSending) return;

    setChatError(null);
    if (!overrideText) {
      setInputText('');
    }
    tts.stop();

    const userMsg: ChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      text,
      timestamp: Date.now(),
      mode,
    };

    // If Live WebSocket is active (e.g., Mode Mixte with active call), route into Live session for seamless audio+text
    if (mode === 'mixed' && liveAudio.connectionState === 'connected') {
      setMessages((prev) => [...prev, userMsg]);
      liveAudio.sendLiveText(text);
      return;
    }

    const soraPlaceholderId = `msg-s-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const soraPlaceholder: ChatMessage = {
      id: soraPlaceholderId,
      role: 'sora',
      text: '',
      timestamp: Date.now(),
      mode,
      isStreaming: true,
    };

    const nextHistory = [...messages, userMsg];
    setMessages([...nextHistory, soraPlaceholder]);
    setIsSending(true);

    let fullReply = '';
    const turnFindings: OsintFinding[] = [];
    let turnSources: GroundingSource[] = [];

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextHistory,
          mode,
          memoryEnabled,
          memories,
        }),
      });

      if (!response.ok || !response.body) {
        const errBody = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || 'Impossible de contacter Sora.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() ?? '';

        for (const rawEvent of events) {
          const line = rawEvent.trim();
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;

          let evt: {
            type?: string;
            text?: string;
            message?: string;
            sources?: GroundingSource[];
            finding?: OsintFinding;
            event?: MemoryMutationEvent;
          };
          try {
            evt = JSON.parse(jsonStr);
          } catch {
            continue;
          }

          if (evt.type === 'delta' && evt.text) {
            fullReply += evt.text;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === soraPlaceholderId ? { ...m, text: fullReply } : m
              )
            );
          } else if (evt.type === 'sources' && Array.isArray(evt.sources)) {
            turnSources = evt.sources;
          } else if (evt.type === 'osint' && evt.finding) {
            turnFindings.push(evt.finding);
            setOsintFindings((prev) => [evt.finding!, ...prev]);
          } else if (evt.type === 'memory' && evt.event) {
            applyMemoryMutation(evt.event);
          } else if (evt.type === 'error') {
            throw new Error(evt.message || 'Erreur lors de la génération.');
          }
        }
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === soraPlaceholderId
            ? {
                ...m,
                text: fullReply || 'Je suis là. Tu voulais ajouter quelque chose ?',
                sources: turnSources.length > 0 ? turnSources : undefined,
                osintFindings: turnFindings.length > 0 ? turnFindings : undefined,
                isStreaming: false,
              }
            : m
        )
      );

      // In Mode Mixte when Sora's voice is unmuted and Live call isn't running, speak response naturally via TTS
      if (mode === 'mixed' && soraVoiceEnabled && fullReply.trim()) {
        void tts.speak(soraPlaceholderId, fullReply, selectedVoice);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Une erreur est survenue.';
      setChatError(msg);
      setMessages((prev) => prev.filter((m) => m.id !== soraPlaceholderId));
    } finally {
      setIsSending(false);
    }
  };

  const handleNewSession = () => {
    liveAudio.disconnect();
    tts.stop();
    liveUserMsgIdRef.current = null;
    liveSoraMsgIdRef.current = null;
    setMessages([]);
    setChatError(null);
    setActiveView('conversation');
  };

  const handleAskSoraAboutFinding = (finding: OsintFinding) => {
    setActiveView('conversation');
    if (mode === 'voice') {
      setMode('mixed');
    }
    const prompt = `Sora, peux-tu m’expliquer clairement ce que révèle cette analyse pour « ${finding.target} » (${finding.summary}) et quelles précautions éventuelles tu recommandes ?`;
    void handleSendText(prompt);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSendText();
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F6F3] text-[#18181B]">
      {/* Top Bar Contract: Zone 1 (Wordmark) — Zone 2 (4 single-line links) — Zone 3 (1 primary action) */}
      <header className="sticky top-0 z-30 bg-[#F6F6F3]/95 backdrop-blur-xs border-b border-[#E5E4DE]">
        <div className="max-w-[1440px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveView('conversation')}
            className="text-xl font-bold tracking-tight text-[#18181B] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Sora
          </button>

          <nav
            aria-label="Navigation principale"
            className="flex items-center gap-6 overflow-x-auto text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => setActiveView('conversation')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeView === 'conversation'
                  ? 'text-[#18181B] underline decoration-[#0F766E] decoration-2 underline-offset-8'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              Conversation
            </button>
            <button
              type="button"
              onClick={() => setActiveView('memory')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeView === 'memory'
                  ? 'text-[#18181B] underline decoration-[#0F766E] decoration-2 underline-offset-8'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              Mémoire
            </button>
            <button
              type="button"
              onClick={() => setActiveView('osint')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeView === 'osint'
                  ? 'text-[#18181B] underline decoration-[#0F766E] decoration-2 underline-offset-8'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              Vérification OSINT
            </button>
            <button
              type="button"
              onClick={() => setActiveView('about')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeView === 'about'
                  ? 'text-[#18181B] underline decoration-[#0F766E] decoration-2 underline-offset-8'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              À propos
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handleNewSession}
              className="px-4 py-2 text-xs font-medium text-white bg-[#18181B] rounded-lg hover:bg-[#27272A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Nouvelle session
            </button>
          </div>
        </div>
      </header>

      {/* Main Views */}
      {activeView === 'memory' && (
        <main className="flex-1">
          <MemoryPanel
            memoryEnabled={memoryEnabled}
            onToggleMemory={setMemoryEnabled}
            memories={memories}
            onAddMemory={addMemory}
            onUpdateMemory={updateMemory}
            onDeleteMemory={deleteMemory}
            onClearAll={clearAllMemories}
          />
        </main>
      )}

      {activeView === 'osint' && (
        <main className="flex-1">
          <OsintPanel
            findings={osintFindings}
            onAddFindings={(items) =>
              setOsintFindings((prev) => [...items, ...prev])
            }
            onAskSoraAboutFinding={handleAskSoraAboutFinding}
          />
        </main>
      )}

      {activeView === 'about' && (
        <main className="flex-1">
          <AboutSoraView />
        </main>
      )}

      {activeView === 'conversation' && (
        <main className="flex-1 flex flex-col max-w-[1440px] w-full mx-auto">
          {/* Workspace Mode & Audio Controls Toolbar */}
          <div className="px-6 py-3 border-b border-[#E5E4DE] flex flex-wrap items-center justify-between gap-4 bg-[#F6F6F3]">
            <div className="flex items-center gap-1 p-1 bg-[#EAEAE3] rounded-lg">
              <button
                type="button"
                onClick={() => handleModeChange('text')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'text'
                    ? 'bg-white text-[#18181B] shadow-xs'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                Écrit
              </button>
              <button
                type="button"
                onClick={() => handleModeChange('voice')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'voice'
                    ? 'bg-white text-[#18181B] shadow-xs'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                Vocal
              </button>
              <button
                type="button"
                onClick={() => handleModeChange('mixed')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'mixed'
                    ? 'bg-white text-[#18181B] shadow-xs'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                Mixte
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleToggleMic}
                aria-pressed={micEnabled && mode !== 'text'}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode !== 'text' && micEnabled
                    ? 'bg-white text-[#0F766E] border-[#0F766E]/40'
                    : 'bg-white text-[#3F3F46] border-[#DCDCD5] hover:bg-[#EFEFE9]'
                }`}
              >
                {mode !== 'text' && micEnabled ? (
                  <Mic className="w-3.5 h-3.5" />
                ) : (
                  <MicOff className="w-3.5 h-3.5" />
                )}
                <span>
                  {mode === 'text'
                    ? 'Activer le micro'
                    : micEnabled
                    ? 'Micro actif'
                    : 'Micro coupé'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleToggleSoraVoice}
                aria-pressed={soraVoiceEnabled}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  soraVoiceEnabled
                    ? 'bg-white text-[#18181B] border-[#DCDCD5] hover:bg-[#EFEFE9]'
                    : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                }`}
              >
                {soraVoiceEnabled ? (
                  <Volume2 className="w-3.5 h-3.5 text-[#0F766E]" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
                <span>
                  {soraVoiceEnabled ? 'Voix de Sora active' : 'Voix de Sora coupée'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowSidePanel((v) => !v)}
                aria-label="Afficher ou masquer le panneau latéral"
                className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DCDCD5] bg-white text-[#3F3F46] hover:bg-[#EFEFE9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <PanelRight className="w-3.5 h-3.5" />
                <span>Contexte</span>
              </button>
            </div>
          </div>

          {/* Two-Column Workspace */}
          <div className="flex-1 flex min-h-0">
            {/* Primary Conversation Column */}
            <div className="flex-1 flex flex-col min-w-0">
              <div className="flex-1 overflow-y-auto px-6 py-6">
                <div className="max-w-3xl mx-auto space-y-6">
                  {(mode === 'voice' || mode === 'mixed') && (
                    <VoiceStage
                      mode={mode}
                      connectionState={liveAudio.connectionState}
                      liveError={liveAudio.liveError}
                      isSoraSpeaking={liveAudio.isSoraSpeaking}
                      micLevel={liveAudio.micLevel}
                      micEnabled={micEnabled}
                      soraVoiceEnabled={soraVoiceEnabled}
                      selectedVoice={selectedVoice}
                      voices={voices}
                      onConnect={() => {
                        setMicEnabled(true);
                        void liveAudio.connect();
                      }}
                      onDisconnect={liveAudio.disconnect}
                      onToggleMic={() => setMicEnabled((m) => !m)}
                      onToggleSoraVoice={handleToggleSoraVoice}
                      onInterruptSora={liveAudio.stopPlayback}
                      onSelectVoice={setSelectedVoice}
                    />
                  )}

                  {messages.length === 0 ? (
                    <div className="py-8">
                      <div className="flex items-start gap-4">
                        <SoraAvatar size="md" />
                        <div>
                          <h1 className="text-xl font-semibold text-[#18181B]">
                            Coucou ! Je suis Sora.
                          </h1>
                          <p className="mt-1.5 text-[15px] text-[#52525B] leading-relaxed max-w-xl">
                            On peut discuter tranquillement en français, en wolof ou en anglais, passer à la voix quand tu veux, ou mener ensemble une vérification numérique responsable. De quoi as-tu envie de parler aujourd’hui ?
                          </p>
                        </div>
                      </div>

                      <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3 pl-0 sm:pl-14">
                        {STARTER_PROMPTS.map((prompt) => (
                          <button
                            key={prompt}
                            type="button"
                            onClick={() => {
                              if (mode === 'voice') {
                                setMode('mixed');
                              }
                              void handleSendText(prompt);
                            }}
                            className="text-left p-3.5 text-sm text-[#18181B] bg-white border border-[#E6E5DF] rounded-lg hover:border-[#0F766E]/50 hover:bg-[#FAF9F6] transition-colors cursor-pointer"
                          >
                            {prompt}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-6">
                      {messages.map((msg) => (
                        <div
                          key={msg.id}
                          className={`flex gap-3.5 ${
                            msg.role === 'user' ? 'justify-end' : 'justify-start'
                          }`}
                        >
                          {msg.role === 'sora' && <SoraAvatar size="sm" />}

                          <div
                            className={`max-w-[85%] sm:max-w-[78%] ${
                              msg.role === 'user'
                                ? 'bg-[#18181B] text-white px-4 py-3 rounded-2xl rounded-tr-sm'
                                : 'flex-1 min-w-0'
                            }`}
                          >
                            {msg.role === 'sora' && (
                              <div className="flex items-center gap-2 text-xs text-[#71717A] mb-1">
                                <span className="font-medium text-[#18181B]">
                                  Sora
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">
                                  {new Intl.DateTimeFormat('fr-FR', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  }).format(new Date(msg.timestamp))}
                                </span>
                                {msg.isTranscript && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>Vocal</span>
                                  </>
                                )}
                              </div>
                            )}

                            {msg.role === 'user' ? (
                              <p className="text-[15px] leading-relaxed whitespace-pre-wrap">
                                {msg.text}
                              </p>
                            ) : (
                              <div className="sora-prose text-[15px] text-[#18181B] leading-relaxed">
                                {msg.text ? (
                                  <Markdown
                                    components={{
                                      a: ({ href, children }) =>
                                        isSafeHttpUrl(href) ? (
                                          <a
                                            href={href}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                          >
                                            {children}
                                          </a>
                                        ) : (
                                          <span>{children}</span>
                                        ),
                                    }}
                                  >
                                    {msg.text}
                                  </Markdown>
                                ) : (
                                  <span className="text-[#71717A]">
                                    Sora réfléchit...
                                  </span>
                                )}
                              </div>
                            )}

                            {/* Inline OSINT Findings inside message */}
                            {msg.osintFindings && msg.osintFindings.length > 0 && (
                              <div className="mt-3 space-y-2.5">
                                {msg.osintFindings.map((finding) => (
                                  <div
                                    key={finding.id}
                                    className="p-3.5 bg-white border border-[#E6E5DF] rounded-lg"
                                  >
                                    <div className="flex items-center gap-2 text-xs font-medium text-[#0F766E]">
                                      <ShieldCheck className="w-3.5 h-3.5" />
                                      <span>{finding.summary}</span>
                                    </div>
                                    <dl className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                                      {Object.entries(finding.details).map(
                                        ([k, v]) => (
                                          <div key={k} className="min-w-0">
                                            <dt className="text-[#71717A]">
                                              {k.replace(/_/g, ' ')}
                                            </dt>
                                            <dd className="font-mono text-[#18181B] break-all">
                                              {typeof v === 'boolean'
                                                ? v
                                                  ? 'Présent'
                                                  : 'Absent'
                                                : Array.isArray(v)
                                                ? v.join(', ')
                                                : v}
                                            </dd>
                                          </div>
                                        )
                                      )}
                                    </dl>
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Clickable Grounding Sources */}
                            {msg.sources && msg.sources.length > 0 && (
                              <div className="mt-3 pt-2.5 border-t border-[#E6E5DF] flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
                                {msg.sources
                                  .filter((s) => isSafeHttpUrl(s.uri))
                                  .map((src) => (
                                    <a
                                      key={src.uri}
                                      href={src.uri}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-[#0F766E] hover:underline"
                                    >
                                      <span className="truncate max-w-[220px]">
                                        {src.title}
                                      </span>
                                      <ExternalLink className="w-3 h-3 shrink-0" />
                                    </a>
                                  ))}
                              </div>
                            )}

                            {/* Listen / Stop TTS action on written Sora messages */}
                            {msg.role === 'sora' &&
                              !msg.isStreaming &&
                              !msg.isTranscript &&
                              msg.text && (
                                <div className="mt-2">
                                  {tts.isSpeakingId === msg.id ? (
                                    <button
                                      type="button"
                                      onClick={tts.stop}
                                      className="inline-flex items-center gap-1 text-xs text-[#0F766E] hover:underline cursor-pointer"
                                    >
                                      <Square className="w-3 h-3 fill-current" />
                                      <span>Arrêter la lecture</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void tts.speak(
                                          msg.id,
                                          msg.text,
                                          selectedVoice
                                        )
                                      }
                                      className="inline-flex items-center gap-1 text-xs text-[#71717A] hover:text-[#18181B] transition-colors cursor-pointer"
                                    >
                                      <Volume2 className="w-3.5 h-3.5" />
                                      <span>Écouter</span>
                                    </button>
                                  )}
                                </div>
                              )}
                          </div>
                        </div>
                      ))}
                      <div ref={messagesEndRef} />
                    </div>
                  )}
                </div>
              </div>

              {/* Composer (Shown in Écrit & Mixte modes) */}
              {mode !== 'voice' && (
                <div className="px-6 py-4 border-t border-[#E5E4DE] bg-[#F6F6F3]">
                  <div className="max-w-3xl mx-auto">
                    {chatError && (
                      <p className="mb-2 text-xs text-[#B91C1C]" role="alert">
                        {chatError}
                      </p>
                    )}

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleSendText();
                      }}
                      className="flex items-end gap-2 bg-white border border-[#DCDCD5] rounded-xl p-2 focus-within:border-[#0F766E] transition-colors"
                    >
                      <textarea
                        rows={1}
                        value={inputText}
                        onChange={(e) => setInputText(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder={
                          mode === 'mixed'
                            ? 'Écrivez ou parlez librement à Sora...'
                            : 'Écrivez votre message à Sora...'
                        }
                        className="flex-1 resize-none px-2.5 py-2 text-[15px] text-[#18181B] placeholder:text-[#71717A] bg-transparent focus:outline-none max-h-36"
                      />

                      <button
                        type="submit"
                        disabled={isSending || !inputText.trim()}
                        aria-label="Envoyer"
                        className="p-2.5 rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-40 transition-colors shrink-0 cursor-pointer"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </div>

            {/* Contextual Right Panel (Desktop) */}
            {showSidePanel && (
              <aside className="hidden lg:flex w-80 xl:w-96 border-l border-[#E5E4DE] bg-white flex-col shrink-0">
                <div className="p-5 border-b border-[#EFEFE9]">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-[#18181B]">
                      Mémoire conversationnelle
                    </h2>
                    <button
                      type="button"
                      onClick={() => setMemoryEnabled(!memoryEnabled)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        memoryEnabled
                          ? 'bg-[#0F766E] text-white border-[#0F766E]'
                          : 'bg-[#F6F6F3] text-[#3F3F46] border-[#DCDCD5]'
                      }`}
                    >
                      {memoryEnabled ? 'Active' : 'En pause'}
                    </button>
                  </div>
                  <p className="mt-1.5 text-xs text-[#52525B] leading-relaxed">
                    {memoryEnabled
                      ? 'Sora retient vos préférences et projets utiles avec votre accord.'
                      : 'Activez la mémoire pour que Sora garde le fil entre vos sessions.'}
                  </p>
                </div>

                <div className="flex-1 overflow-y-auto p-5 space-y-6">
                  <div>
                    <div className="flex items-center justify-between text-xs text-[#71717A] mb-3">
                      <span>Éléments mémorisés ({memories.length})</span>
                      <button
                        type="button"
                        onClick={() => setActiveView('memory')}
                        className="text-[#0F766E] hover:underline font-medium cursor-pointer"
                      >
                        Gérer
                      </button>
                    </div>

                    {memories.length === 0 ? (
                      <p className="text-xs text-[#71717A] leading-relaxed">
                        Aucun élément enregistré. Vous pouvez ajouter des préférences ou demander à Sora de retenir un projet.
                      </p>
                    ) : (
                      <ul className="divide-y divide-[#EFEFE9]">
                        {memories.slice(0, 6).map((m) => (
                          <li key={m.id} className="py-2.5">
                            <div className="text-[11px] font-medium text-[#0F766E]">
                              {MEMORY_CATEGORY_LABELS[m.category]}
                            </div>
                            <p className="mt-0.5 text-xs text-[#18181B] leading-relaxed">
                              {m.content}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {osintFindings.length > 0 && (
                    <div className="pt-5 border-t border-[#EFEFE9]">
                      <div className="flex items-center justify-between text-xs text-[#71717A] mb-3">
                        <span>Vérifications récentes</span>
                        <button
                          type="button"
                          onClick={() => setActiveView('osint')}
                          className="text-[#0F766E] hover:underline font-medium cursor-pointer"
                        >
                          Tout voir
                        </button>
                      </div>
                      <ul className="space-y-2.5">
                        {osintFindings.slice(0, 3).map((f) => (
                          <li
                            key={f.id}
                            className="p-2.5 rounded-lg bg-[#F6F6F3] border border-[#E6E5DF]"
                          >
                            <div className="text-xs font-medium text-[#18181B] truncate">
                              {f.target}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[#52525B]">
                              {f.summary}
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </aside>
            )}
          </div>
        </main>
      )}
    </div>
  );
}
