import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Brain,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Film,
  FolderOpen,
  Globe,
  Image as ImageIcon,
  Info,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  MessageCircle,
  Mic,
  MicOff,
  Moon,
  PanelRight,
  Paperclip,
  Phone,
  Plus,
  Presentation,
  Scale,
  ShieldCheck,
  Square,
  Sun,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AboutSoraView } from './components/AboutSoraView';
import { BabacarAuthGate, type AccountProfile } from './components/BabacarAuthGate';
import { BABACAR_AVATAR_SRC, BabacarAvatar } from './components/BabacarAvatar';
import { MemoryPanel } from './components/MemoryPanel';
import { OsintPanel } from './components/OsintPanel';
import { PanelBriefingCard } from './components/PanelBriefingCard';
import { SharedResourceCard, SharesPanel } from './components/SharesPanel';
import { SocialResultsGrid } from './components/SocialResultsGrid';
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
  type ChatAttachment,
  type ChatMessage,
  type CommunicationMode,
  type GroundingSource,
  type MemoryMutationEvent,
  type OsintFinding,
  type PanelBriefing,
  type SharedResource,
  type SocialMediaResult,
  type VoiceOption,
} from './types/sora';

type ActiveView = 'conversation' | 'shares' | 'memory' | 'osint' | 'about';

type StarterIcon = 'chat' | 'presentation' | 'layers' | 'scale';

const STARTER_PROMPTS: Array<{
  kicker: string;
  prompt: string;
  icon: StarterIcon;
}> = [
  {
    kicker: 'Conversation · Wolof',
    prompt: 'Nanga def Sora ? On peut discuter un peu ?',
    icon: 'chat',
  },
  {
    kicker: 'Présentations · PDF / Word / PPT',
    prompt:
      'Prépare-moi une présentation claire sur notre architecture cloud et envoie-la avec un lien public PDF, Word et PowerPoint.',
    icon: 'presentation',
  },
  {
    kicker: 'Comparatif systèmes & Stack',
    prompt:
      'Compare les différents systèmes, architectures et technologies pour concevoir et déployer une plateforme web ou mobile solide.',
    icon: 'layers',
  },
  {
    kicker: 'Droit sénégalais · Sécurité · Data',
    prompt:
      'Analyse un point de droit sénégalais (Code du travail, COCC, OHADA, CDP), sécurise une API ou explore des données chiffrées.',
    icon: 'scale',
  },
];

const MODE_LABELS: Record<CommunicationMode, string> = {
  text: 'Écrit',
  voice: 'Vocal',
  mixed: 'Mixte',
};

const VIEW_LABELS: Record<ActiveView, string> = {
  conversation: 'Conversation',
  shares: 'Partages',
  memory: 'Mémoire',
  osint: 'Vérification OSINT',
  about: 'À propos',
};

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
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return window.localStorage.getItem('sora-theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadSavedMessages());
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [showSidePanel, setShowSidePanel] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileContextOpen, setMobileContextOpen] = useState(false);

  const [micEnabled, setMicEnabled] = useState(true);
  const [soraVoiceEnabled, setSoraVoiceEnabled] = useState(true);
  const [voices, setVoices] = useState<VoiceOption[]>(CURATED_FEMALE_VOICES);
  const [osintFindings, setOsintFindings] = useState<OsintFinding[]>([]);
  const [shares, setShares] = useState<SharedResource[]>([]);
  const [pendingAttachments, setPendingAttachments] = useState<ChatAttachment[]>([]);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [quickNote, setQuickNote] = useState('');
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [isDraggingMedia, setIsDraggingMedia] = useState(false);
  const [webSearchEnabled, setWebSearchEnabled] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('sora-web-search');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authAccount, setAuthAccount] = useState<AccountProfile | null>(null);
  const [hasAccount, setHasAccount] = useState<boolean>(false);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [authConnectionError, setAuthConnectionError] = useState<string | null>(null);
  const [authCheckNonce, setAuthCheckNonce] = useState<number>(0);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [passwordFormOpen, setPasswordFormOpen] = useState(false);
  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmNewPasswordInput, setConfirmNewPasswordInput] = useState('');
  const [passwordChangeStatus, setPasswordChangeStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [changingPassword, setChangingPassword] = useState(false);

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

  const tts = useSoraTts(authToken);

  const authTokenRef = useRef<string | null>(authToken);
  authTokenRef.current = authToken;

  const getAuthHeaders = useCallback(
    (extra?: Record<string, string>): Record<string, string> => {
      const headers: Record<string, string> = { ...(extra ?? {}) };
      if (authTokenRef.current) {
        headers.Authorization = `Bearer ${authTokenRef.current}`;
      }
      return headers;
    },
    []
  );

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const scrollAreaRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const chatFileInputRef = useRef<HTMLInputElement | null>(null);
  const liveUserMsgIdRef = useRef<string | null>(null);
  const liveSoraMsgIdRef = useRef<string | null>(null);
  const pendingLiveSourcesRef = useRef<GroundingSource[]>([]);
  const pendingLiveSocialResultsRef = useRef<SocialMediaResult[]>([]);
  const pendingLiveSharesRef = useRef<SharedResource[]>([]);
  const pendingLivePanelRef = useRef<PanelBriefing | null>(null);
  const modeRef = useRef(mode);
  const selectedVoiceRef = useRef(selectedVoice);

  useEffect(() => {
    selectedVoiceRef.current = selectedVoice;
  }, [selectedVoice]);

  useEffect(() => {
    if (!mobileNavOpen && !mobileContextOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileNavOpen(false);
        setMobileContextOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileNavOpen, mobileContextOpen]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    try {
      window.localStorage.setItem('sora-theme', theme);
    } catch {
      // ignore storage errors
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#0E1113' : '#F6F6F3');
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const toggleWebSearch = useCallback(() => {
    setWebSearchEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('sora-web-search', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  useEffect(() => {
    persistMessages(messages);
  }, [messages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isSending]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [inputText]);

  useEffect(() => {
    let cancelled = false;
    setAuthChecking(true);
    setAuthConnectionError(null);

    const fetchStatusWithRetry = async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        if (cancelled) return;
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 14000);
        try {
          const res = await fetch('/api/auth/status', {
            cache: 'no-store',
            signal: controller.signal,
          });
          window.clearTimeout(timer);
          if (res.ok) {
            const data = (await res.json()) as { hasAccount?: boolean };
            if (!cancelled && typeof data.hasAccount === 'boolean') {
              setHasAccount(data.hasAccount);
              setAuthConnectionError(null);
              setAuthChecking(false);
              return;
            }
          }
        } catch {
          window.clearTimeout(timer);
        }
        if (attempt < 2) {
          await new Promise((r) => window.setTimeout(r, 2000));
        }
      }
      if (!cancelled) {
        setAuthConnectionError(
          'Impossible de joindre le serveur Sora pour le moment. Vérifiez votre connexion mobile ou réessayez (le serveur Render peut mettre 30 secondes à se réveiller).'
        );
        setAuthChecking(false);
      }
    };

    void fetchStatusWithRetry();
    return () => {
      cancelled = true;
    };
  }, [authCheckNonce]);

  useEffect(() => {
    if (!authToken) return;
    let cancelled = false;
    const headers = { Authorization: `Bearer ${authToken}` };
    fetch('/api/voices', { headers })
      .then((res) => {
        if (res.status === 401) {
          setAuthToken(null);
          return null;
        }
        return res.ok ? res.json() : null;
      })
      .then((data: { voices?: VoiceOption[] } | null) => {
        if (!cancelled && data?.voices && data.voices.length > 0) {
          setVoices(data.voices);
        }
      })
      .catch(() => {});
    fetch('/api/shares', { headers })
      .then((res) => {
        if (res.status === 401) {
          setAuthToken(null);
          return null;
        }
        return res.ok ? res.json() : null;
      })
      .then((data: { shares?: SharedResource[] } | null) => {
        if (!cancelled && Array.isArray(data?.shares)) {
          setShares(data.shares);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [authToken]);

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
          const pendingSources =
            pendingLiveSourcesRef.current.length > 0
              ? [...pendingLiveSourcesRef.current]
              : undefined;
          pendingLiveSourcesRef.current = [];
          const pendingSocial =
            pendingLiveSocialResultsRef.current.length > 0
              ? [...pendingLiveSocialResultsRef.current]
              : undefined;
          pendingLiveSocialResultsRef.current = [];
          const pendingShares =
            pendingLiveSharesRef.current.length > 0
              ? [...pendingLiveSharesRef.current]
              : undefined;
          pendingLiveSharesRef.current = [];
          const pendingPanel = pendingLivePanelRef.current ?? undefined;
          pendingLivePanelRef.current = null;
          return [
            ...prev,
            {
              id: newId,
              role: 'sora',
              text: chunk,
              timestamp: Date.now(),
              mode: modeRef.current,
              isTranscript: true,
              sources: pendingSources,
              socialResults: pendingSocial,
              sharedResources: pendingShares,
              panelBriefing: pendingPanel,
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

  const handleLiveSources = useCallback((incomingSources: GroundingSource[]) => {
    if (!incomingSources.length) return;
    const currentId = liveSoraMsgIdRef.current;
    if (currentId) {
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== currentId) return m;
          const merged = [...(m.sources ?? [])];
          for (const src of incomingSources) {
            if (!merged.some((existing) => existing.uri === src.uri)) {
              merged.push(src);
            }
          }
          return { ...m, sources: merged };
        })
      );
      return;
    }
    for (const src of incomingSources) {
      if (!pendingLiveSourcesRef.current.some((s) => s.uri === src.uri)) {
        pendingLiveSourcesRef.current.push(src);
      }
    }
  }, []);

  const handleLiveSocialResults = useCallback(
    (incomingResults: SocialMediaResult[]) => {
      if (!incomingResults.length) return;
      const currentId = liveSoraMsgIdRef.current;
      if (currentId) {
        setMessages((prev) =>
          prev.map((m) => {
            if (m.id !== currentId) return m;
            const merged = [...(m.socialResults ?? [])];
            for (const item of incomingResults) {
              if (!merged.some((existing) => existing.url === item.url)) {
                merged.push(item);
              }
            }
            return { ...m, socialResults: merged };
          })
        );
        return;
      }
      for (const item of incomingResults) {
        if (!pendingLiveSocialResultsRef.current.some((s) => s.url === item.url)) {
          pendingLiveSocialResultsRef.current.push(item);
        }
      }
    },
    []
  );

  const handleOsintFinding = useCallback((finding: OsintFinding) => {
    setOsintFindings((prev) => [finding, ...prev]);
  }, []);

  const upsertShare = useCallback((resource: SharedResource) => {
    setShares((prev) => {
      const idx = prev.findIndex((s) => s.id === resource.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = resource;
        return next;
      }
      return [resource, ...prev];
    });
    setMessages((prev) =>
      prev.map((m) => {
        const hasShared = m.sharedResources?.some((s) => s.id === resource.id);
        const hasAttachment = m.attachments?.some((a) => a.shareId === resource.id);
        if (!hasShared && !hasAttachment) return m;
        return {
          ...m,
          sharedResources: hasShared
            ? m.sharedResources?.map((s) => (s.id === resource.id ? resource : s))
            : m.sharedResources,
          attachments: hasAttachment
            ? m.attachments?.map((a) =>
                a.shareId === resource.id
                  ? {
                      ...a,
                      slug: resource.slug,
                      title: resource.title,
                      publicUrl: resource.publicUrl,
                      rawUrl: resource.rawUrl,
                    }
                  : a
              )
            : m.attachments,
        };
      })
    );
  }, []);

  const handleLiveShareCreated = useCallback(
    (resource: SharedResource) => {
      upsertShare(resource);
      const currentId = liveSoraMsgIdRef.current;
      if (currentId) {
        setMessages((prev) =>
          prev.map((m) => {
            if (m.id !== currentId) return m;
            const existing = m.sharedResources ?? [];
            if (existing.some((s) => s.id === resource.id)) return m;
            return { ...m, sharedResources: [...existing, resource] };
          })
        );
        return;
      }
      if (!pendingLiveSharesRef.current.some((s) => s.id === resource.id)) {
        pendingLiveSharesRef.current.push(resource);
      }
    },
    [upsertShare]
  );

  const handleLivePanelCreated = useCallback((panel: PanelBriefing) => {
    const currentId = liveSoraMsgIdRef.current;
    if (currentId) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === currentId ? { ...m, panelBriefing: panel } : m
        )
      );
      return;
    }
    pendingLivePanelRef.current = panel;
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
    authToken,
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
    onSources: handleLiveSources,
    onSocialResults: handleLiveSocialResults,
    onShareCreated: handleLiveShareCreated,
    onShareUpdated: upsertShare,
    onPanelCreated: handleLivePanelCreated,
  });

  useEffect(() => {
    if (liveAudio.connectionState === 'connected') {
      liveAudio.syncContext(memoryEnabled, memories, mode, selectedVoice);
    }
  }, [
    memoryEnabled,
    memories,
    mode,
    selectedVoice,
    liveAudio.connectionState,
    liveAudio.syncContext,
  ]);

  const handleVoiceChange = useCallback(
    (nextVoice: string) => {
      const clean = nextVoice.trim();
      if (!clean) return;
      selectedVoiceRef.current = clean;
      setSelectedVoice(clean);
      tts.stop();
      if (liveAudio.connectionState === 'connected') {
        liveAudio.setVoice(clean);
      }
    },
    [setSelectedVoice, tts, liveAudio]
  );

  const handlePreviewVoice = useCallback(
    (voiceId: string) => {
      liveAudio.stopPlayback();
      const chosen = voices.find((v) => v.id === voiceId);
      const label = chosen?.label ?? voiceId;
      void tts.speak(
        'voice-preview',
        `Bonjour Babacar, c’est Sora avec ma voix ${label}.`,
        voiceId
      );
    },
    [voices, tts, liveAudio]
  );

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

  const uploadFilesToShares = async (
    files: FileList | File[]
  ): Promise<ChatAttachment[]> => {
    const fileArray = Array.from(files).slice(0, 4);
    if (fileArray.length === 0) return [];
    setIsUploadingMedia(true);
    setUploadError(null);
    const created: ChatAttachment[] = [];
    try {
      for (const file of fileArray) {
        const form = new FormData();
        form.append('file', file);
        const res = await fetch('/api/upload', {
          method: 'POST',
          headers: getAuthHeaders(),
          body: form,
        });
        if (res.status === 401) {
          setAuthToken(null);
          throw new Error('Session expirée. Veuillez saisir le mot de passe de Babacar.');
        }
        const data = (await res.json().catch(() => ({}))) as {
          attachment?: ChatAttachment;
          share?: SharedResource;
          error?: string;
        };
        if (!res.ok || !data.attachment || !data.share) {
          throw new Error(
            data.error || `Impossible d’envoyer ${file.name}.`
          );
        }
        upsertShare(data.share);
        created.push(data.attachment);
      }
      return created;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Erreur lors de l’envoi du média.';
      setUploadError(msg);
      setChatError(msg);
      return created;
    } finally {
      setIsUploadingMedia(false);
    }
  };

  const handlePickChatMedia = async (files: FileList | File[]) => {
    const uploaded = await uploadFilesToShares(files);
    if (uploaded.length > 0) {
      setPendingAttachments((prev) => [...prev, ...uploaded].slice(0, 4));
    }
  };

  const handleUpdateShareLink = async (
    id: string,
    patch: { slug?: string; isPublic?: boolean; title?: string }
  ): Promise<SharedResource | null> => {
    try {
      const res = await fetch(`/api/shares/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(patch),
      });
      if (res.status === 401) {
        setAuthToken(null);
        return null;
      }
      const data = (await res.json().catch(() => ({}))) as {
        share?: SharedResource;
      };
      if (!res.ok || !data.share) return null;
      upsertShare(data.share);
      return data.share;
    } catch {
      return null;
    }
  };

  const handleDeleteShare = async (id: string) => {
    try {
      const res = await fetch(`/api/shares/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      if (res.status === 401) {
        setAuthToken(null);
        return;
      }
      if (res.ok) {
        setShares((prev) => prev.filter((s) => s.id !== id));
      }
    } catch {
      // ignore delete errors
    }
  };

  const handleSendText = async (overrideText?: string) => {
    const text = (overrideText ?? inputText).trim();
    const attachmentsToSend = overrideText ? [] : pendingAttachments;
    if ((!text && attachmentsToSend.length === 0) || isSending || isUploadingMedia) {
      return;
    }

    setChatError(null);
    if (!overrideText) {
      setInputText('');
      setPendingAttachments([]);
    }
    tts.stop();

    const userMsg: ChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      text,
      timestamp: Date.now(),
      mode,
      attachments: attachmentsToSend.length > 0 ? attachmentsToSend : undefined,
    };

    // If Live WebSocket is active with text-only prompt, route into Live session for seamless audio+text
    if (
      mode === 'mixed' &&
      liveAudio.connectionState === 'connected' &&
      attachmentsToSend.length === 0
    ) {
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
    const turnSharedResources: SharedResource[] = [];
    let turnSources: GroundingSource[] = [];
    let turnSocialResults: SocialMediaResult[] = [];
    let turnSearchQueries: string[] = [];
    let turnPanel: PanelBriefing | undefined;

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          messages: nextHistory,
          mode,
          memoryEnabled,
          memories,
          webSearchEnabled,
        }),
      });

      if (response.status === 401) {
        setAuthToken(null);
        throw new Error('Session verrouillée. Veuillez saisir le mot de passe de Babacar.');
      }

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
            active?: boolean;
            queries?: string[];
            sources?: GroundingSource[];
            results?: SocialMediaResult[];
            finding?: OsintFinding;
            event?: MemoryMutationEvent;
            resource?: SharedResource;
            panel?: PanelBriefing;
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
                m.id === soraPlaceholderId
                  ? { ...m, text: fullReply, isSearchingWeb: false }
                  : m
              )
            );
          } else if (evt.type === 'searchStatus') {
            if (Array.isArray(evt.queries) && evt.queries.length > 0) {
              turnSearchQueries = evt.queries;
            }
            const isSearching = Boolean(evt.active);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === soraPlaceholderId
                  ? {
                      ...m,
                      isSearchingWeb: isSearching,
                      searchQueries:
                        turnSearchQueries.length > 0 ? turnSearchQueries : m.searchQueries,
                    }
                  : m
              )
            );
          } else if (evt.type === 'sources' && Array.isArray(evt.sources)) {
            turnSources = evt.sources;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === soraPlaceholderId
                  ? { ...m, sources: turnSources }
                  : m
              )
            );
          } else if (evt.type === 'socialResults' && Array.isArray(evt.results)) {
            turnSocialResults = evt.results;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === soraPlaceholderId
                  ? { ...m, socialResults: turnSocialResults }
                  : m
              )
            );
          } else if (evt.type === 'osint' && evt.finding) {
            turnFindings.push(evt.finding);
            setOsintFindings((prev) => [evt.finding!, ...prev]);
          } else if (evt.type === 'memory' && evt.event) {
            applyMemoryMutation(evt.event);
          } else if (
            (evt.type === 'share' || evt.type === 'shareUpdate') &&
            evt.resource
          ) {
            upsertShare(evt.resource);
            const existingIdx = turnSharedResources.findIndex(
              (r) => r.id === evt.resource!.id
            );
            if (existingIdx >= 0) {
              turnSharedResources[existingIdx] = evt.resource;
            } else {
              turnSharedResources.push(evt.resource);
            }
          } else if (evt.type === 'panel' && evt.panel) {
            turnPanel = evt.panel;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === soraPlaceholderId ? { ...m, panelBriefing: turnPanel } : m
              )
            );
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
                socialResults:
                  turnSocialResults.length > 0 ? turnSocialResults : undefined,
                searchQueries:
                  turnSearchQueries.length > 0 ? turnSearchQueries : undefined,
                isSearchingWeb: false,
                osintFindings: turnFindings.length > 0 ? turnFindings : undefined,
                sharedResources:
                  turnSharedResources.length > 0 ? turnSharedResources : undefined,
                panelBriefing: turnPanel,
                isStreaming: false,
              }
            : m
        )
      );

      // In Mode Mixte when Sora's voice is unmuted and Live call isn't running, speak response naturally via TTS
      if (mode === 'mixed' && soraVoiceEnabled && fullReply.trim()) {
        void tts.speak(soraPlaceholderId, fullReply, selectedVoiceRef.current);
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
    pendingLiveSourcesRef.current = [];
    pendingLiveSocialResultsRef.current = [];
    pendingLiveSharesRef.current = [];
    pendingLivePanelRef.current = null;
    setMessages([]);
    setPendingAttachments([]);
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

  const handleDiscussShareWithSora = (resource: SharedResource) => {
    setActiveView('conversation');
    if (mode === 'voice') {
      setMode('mixed');
    }
    const prompt = `Sora, regardons ensemble « ${resource.title} » (lien actuel : ${resource.publicUrl}). Peux-tu m’aider à l’améliorer ou à ajuster son lien public si besoin ?`;
    void handleSendText(prompt);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSendText();
    }
  };

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1500);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleFeedScroll = () => {
    const el = scrollAreaRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollDown(distanceFromBottom > 180);
  };

  const handleAddQuickNote = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickNote.trim();
    if (!cleaned) return;
    if (!memoryEnabled) {
      setMemoryEnabled(true);
    }
    addMemory('notes', cleaned);
    setQuickNote('');
  };

  const activeVoiceOption = voices.find((v) => v.id === selectedVoice);

  const selectView = (view: ActiveView) => {
    setActiveView(view);
    setMobileNavOpen(false);
    setMobileContextOpen(false);
  };

  const handleLockWorkspace = async () => {
    const tokenToRevoke = authTokenRef.current;
    liveAudio.disconnect();
    tts.stop();
    setAuthToken(null);
    setAuthAccount(null);
    setAccountMenuOpen(false);
    setPasswordFormOpen(false);
    setPasswordChangeStatus(null);
    setMobileNavOpen(false);
    setMobileContextOpen(false);
    if (tokenToRevoke) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${tokenToRevoke}` },
        });
      } catch {
        // ignore logout network failure
      }
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordChangeStatus(null);
    if (!currentPasswordInput || newPasswordInput.trim().length < 6) {
      setPasswordChangeStatus({
        type: 'error',
        message: 'Le nouveau mot de passe doit contenir au moins 6 caractères.',
      });
      return;
    }
    if (newPasswordInput !== confirmNewPasswordInput) {
      setPasswordChangeStatus({
        type: 'error',
        message: 'Les deux nouveaux mots de passe ne correspondent pas.',
      });
      return;
    }
    setChangingPassword(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          currentPassword: currentPasswordInput,
          newPassword: newPasswordInput,
        }),
      });
      if (res.status === 401) {
        setAuthToken(null);
        setAuthAccount(null);
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setPasswordChangeStatus({
          type: 'error',
          message: data.error || 'Impossible de modifier le mot de passe.',
        });
        return;
      }
      setCurrentPasswordInput('');
      setNewPasswordInput('');
      setConfirmNewPasswordInput('');
      setPasswordChangeStatus({
        type: 'success',
        message: 'Mot de passe mis à jour avec succès.',
      });
    } catch {
      setPasswordChangeStatus({
        type: 'error',
        message: 'Impossible de joindre le serveur.',
      });
    } finally {
      setChangingPassword(false);
    }
  };

  if (!authToken) {
    return (
      <BabacarAuthGate
        hasAccount={hasAccount}
        checking={authChecking}
        connectionError={authConnectionError}
        theme={theme}
        onToggleTheme={toggleTheme}
        onRetryStatus={() => setAuthCheckNonce((n) => n + 1)}
        onAccountExists={() => setHasAccount(true)}
        onAuthenticated={(token, account) => {
          setHasAccount(true);
          setAuthAccount(account);
          setAuthToken(token);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen min-h-dvh flex flex-col bg-[#F6F6F3] dark:bg-[#0E1113] text-[#18181B] dark:text-[#F1F0EA] transition-colors duration-200">
      {/* Top Bar Contract: Zone 1 (Wordmark) — Zone 2 (single-line links / mobile & tablet sheet trigger) — Zone 3 (1 primary action) */}
      <header className="sticky top-0 z-30 bg-[#F6F6F3]/90 dark:bg-[#0E1113]/90 backdrop-blur-md border-b border-[#E5E4DE] dark:border-[#222A30]">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-6 h-14 md:h-16 flex items-center justify-between gap-2 sm:gap-4 lg:gap-8">
          <button
            type="button"
            onClick={() => selectView('conversation')}
            className="min-h-[44px] md:min-h-0 flex items-center gap-2 sm:gap-2.5 text-lg sm:text-xl font-bold tracking-tight text-[#18181B] dark:text-[#F5F4EF] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <SoraAvatar size="sm" />
            <span>Sora</span>
          </button>

          {/* Desktop navigation links */}
          <nav
            aria-label="Navigation principale"
            className="hidden lg:flex items-center gap-6 text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => selectView('conversation')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeView === 'conversation'
                  ? 'text-[#18181B] dark:text-[#F5F4EF] underline decoration-[#0F766E] dark:decoration-[#2DD4BF] decoration-2 underline-offset-8'
                  : 'text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-[#F5F4EF]'
              }`}
            >
              Conversation
            </button>
            <button
              type="button"
              onClick={() => selectView('shares')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeView === 'shares'
                  ? 'text-[#18181B] dark:text-[#F5F4EF] underline decoration-[#0F766E] dark:decoration-[#2DD4BF] decoration-2 underline-offset-8'
                  : 'text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-[#F5F4EF]'
              }`}
            >
              Partages{shares.length > 0 ? ` (${shares.length})` : ''}
            </button>
            <button
              type="button"
              onClick={() => selectView('memory')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeView === 'memory'
                  ? 'text-[#18181B] dark:text-[#F5F4EF] underline decoration-[#0F766E] dark:decoration-[#2DD4BF] decoration-2 underline-offset-8'
                  : 'text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-[#F5F4EF]'
              }`}
            >
              Mémoire
            </button>
            <button
              type="button"
              onClick={() => selectView('osint')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeView === 'osint'
                  ? 'text-[#18181B] dark:text-[#F5F4EF] underline decoration-[#0F766E] dark:decoration-[#2DD4BF] decoration-2 underline-offset-8'
                  : 'text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-[#F5F4EF]'
              }`}
            >
              Vérification OSINT
            </button>
            <button
              type="button"
              onClick={() => selectView('about')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeView === 'about'
                  ? 'text-[#18181B] dark:text-[#F5F4EF] underline decoration-[#0F766E] dark:decoration-[#2DD4BF] decoration-2 underline-offset-8'
                  : 'text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-[#F5F4EF]'
              }`}
            >
              À propos
            </button>
          </nav>

          {/* Mobile & tablet navigation sheet trigger */}
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-expanded={mobileNavOpen}
            aria-label="Changer de section"
            className="lg:hidden min-h-[44px] min-w-0 shrink px-2.5 sm:px-3 inline-flex items-center gap-1.5 text-sm font-medium text-[#18181B] dark:text-[#F1F0EA] rounded-lg hover:bg-[#EAEAE3]/60 dark:hover:bg-[#1B2227] transition-colors whitespace-nowrap cursor-pointer"
          >
            <span className="truncate max-w-[125px] sm:max-w-[200px]">
              {VIEW_LABELS[activeView]}
            </span>
            <ChevronDown className="w-4 h-4 text-[#52525B] dark:text-[#9CA3AF] shrink-0" />
          </button>

          <div className="shrink-0 flex items-center gap-2 relative">
            <button
              type="button"
              onClick={() => {
                setAccountMenuOpen((prev) => !prev);
                setPasswordChangeStatus(null);
              }}
              aria-expanded={accountMenuOpen}
              title={`Compte ${authAccount?.displayName || 'Babacar'}`}
              className="min-h-[40px] md:min-h-0 px-2.5 sm:px-3 py-2 text-xs font-medium text-[#52525B] dark:text-[#CBD5E1] bg-white dark:bg-[#171E23] border border-[#DCDCD5] dark:border-[#2A333A] rounded-lg hover:text-[#18181B] dark:hover:text-white hover:border-[#0F766E]/45 dark:hover:border-[#2DD4BF]/45 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <User className="w-3.5 h-3.5 shrink-0 text-[#0F766E] dark:text-[#2DD4BF]" />
              <span className="hidden md:inline max-w-[110px] truncate">
                {authAccount?.displayName || 'Babacar'}
              </span>
              <ChevronDown className="w-3 h-3 shrink-0 opacity-70" />
            </button>

            {accountMenuOpen && (
              <>
                <button
                  type="button"
                  aria-label="Fermer le menu du compte"
                  onClick={() => setAccountMenuOpen(false)}
                  className="fixed inset-0 z-40 cursor-default"
                />
                <div className="absolute right-0 top-12 z-50 w-72 rounded-2xl bg-white dark:bg-[#151A1E] border border-[#E4E2DA] dark:border-[#263038] shadow-[0_18px_45px_rgba(24,24,27,0.12)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.5)] p-4 space-y-3">
                  <div className="flex items-center gap-2.5 pb-3 border-b border-[#EEEDE8] dark:border-[#232C33]">
                    <BabacarAvatar size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#18181B] dark:text-[#F5F4EF] truncate">
                        {authAccount?.displayName || 'Babacar'}
                      </p>
                      <p className="text-xs text-[#71717A] dark:text-[#9CA3AF] truncate">
                        {authAccount?.identifier || 'Compte privé'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setPasswordFormOpen((prev) => !prev);
                      setPasswordChangeStatus(null);
                    }}
                    className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-[#3F3F46] dark:text-[#CBD5E1] hover:bg-[#F4F3EE] dark:hover:bg-[#1C2329] inline-flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <KeyRound className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                      Changer de mot de passe
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${
                        passwordFormOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {passwordFormOpen && (
                    <form
                      onSubmit={handleChangePassword}
                      className="space-y-2 pt-1 pb-1"
                    >
                      <input
                        type="password"
                        autoComplete="current-password"
                        value={currentPasswordInput}
                        onChange={(e) => setCurrentPasswordInput(e.target.value)}
                        placeholder="Mot de passe actuel"
                        className="w-full px-3 py-2 text-xs bg-[#FAF9F6] dark:bg-[#101418] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg text-[#18181B] dark:text-[#F1F0EA] focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
                      />
                      <input
                        type="password"
                        autoComplete="new-password"
                        value={newPasswordInput}
                        onChange={(e) => setNewPasswordInput(e.target.value)}
                        placeholder="Nouveau mot de passe (6+ car.)"
                        className="w-full px-3 py-2 text-xs bg-[#FAF9F6] dark:bg-[#101418] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg text-[#18181B] dark:text-[#F1F0EA] focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
                      />
                      <input
                        type="password"
                        autoComplete="new-password"
                        value={confirmNewPasswordInput}
                        onChange={(e) =>
                          setConfirmNewPasswordInput(e.target.value)
                        }
                        placeholder="Confirmer le nouveau mot de passe"
                        className="w-full px-3 py-2 text-xs bg-[#FAF9F6] dark:bg-[#101418] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg text-[#18181B] dark:text-[#F1F0EA] focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
                      />
                      {passwordChangeStatus && (
                        <p
                          className={`text-[11px] leading-snug ${
                            passwordChangeStatus.type === 'success'
                              ? 'text-[#0F766E] dark:text-[#2DD4BF]'
                              : 'text-[#B91C1C] dark:text-[#FCA5A5]'
                          }`}
                        >
                          {passwordChangeStatus.message}
                        </p>
                      )}
                      <button
                        type="submit"
                        disabled={changingPassword}
                        className="w-full py-2 px-3 rounded-lg bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white text-xs font-medium transition-colors cursor-pointer"
                      >
                        {changingPassword ? 'Mise à jour...' : 'Enregistrer'}
                      </button>
                    </form>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleLockWorkspace()}
                    className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-[#B91C1C] dark:text-[#FCA5A5] hover:bg-[#FEF2F2] dark:hover:bg-[#2C1618] inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5 shrink-0" />
                    Se déconnecter
                  </button>
                </div>
              </>
            )}

            <button
              type="button"
              onClick={handleNewSession}
              className="min-h-[40px] md:min-h-0 px-3 sm:px-4 py-2 text-xs font-medium text-white bg-[#18181B] dark:bg-[#0F766E] rounded-lg hover:bg-[#27272A] dark:hover:bg-[#115E59] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="sm:hidden">Nouveau</span>
              <span className="hidden sm:inline">Nouvelle session</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Views */}
      {activeView === 'shares' && (
        <main className="flex-1">
          <SharesPanel
            shares={shares}
            onUploadFiles={async (files) => {
              await uploadFilesToShares(files);
            }}
            isUploading={isUploadingMedia}
            uploadError={uploadError}
            onUpdateLink={handleUpdateShareLink}
            onDeleteShare={handleDeleteShare}
            onDiscussWithSora={handleDiscussShareWithSora}
          />
        </main>
      )}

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
            authToken={authToken}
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
        <main className="relative flex-1 flex flex-col max-w-[1440px] w-full mx-auto h-[calc(100dvh-3.5rem)] md:h-[calc(100dvh-4rem)] overflow-hidden bg-[radial-gradient(ellipse_at_top,_rgba(15,118,110,0.055)_0%,_rgba(246,246,243,0)_58%)] dark:bg-[radial-gradient(ellipse_at_top,_rgba(45,212,191,0.065)_0%,_rgba(14,17,19,0)_58%)]">
          {/* Workspace Mode & Audio Controls Toolbar */}
          <div className="px-3 sm:px-6 py-2 sm:py-2.5 border-b border-[#E6E4DC]/80 dark:border-[#222A30] flex flex-wrap items-center justify-between gap-2 sm:gap-3 bg-[#F8F7F4]/85 dark:bg-[#111518]/85 backdrop-blur-md shrink-0">
            <div className="flex items-center gap-2.5 sm:gap-3 shrink-0 max-w-full">
              <div className="flex items-center gap-0.5 sm:gap-1 p-1 bg-[#EBE9E1]/90 dark:bg-[#171D22] border border-[#E0DDD3]/80 dark:border-[#252E34] rounded-xl shadow-[inset_0_1px_1px_rgba(24,24,27,0.03)] shrink-0">
                <button
                  type="button"
                  onClick={() => handleModeChange('text')}
                  className={`min-h-[34px] sm:min-h-0 inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === 'text'
                      ? 'bg-white dark:bg-[#232B31] text-[#18181B] dark:text-white shadow-[0_1px_3px_rgba(24,24,27,0.08)]'
                      : 'text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-white'
                  }`}
                >
                  <MessageCircle className={`w-3.5 h-3.5 hidden sm:inline ${mode === 'text' ? 'text-[#0F766E] dark:text-[#2DD4BF]' : ''}`} />
                  <span>Écrit</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleModeChange('voice')}
                  className={`min-h-[34px] sm:min-h-0 inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === 'voice'
                      ? 'bg-white dark:bg-[#232B31] text-[#18181B] dark:text-white shadow-[0_1px_3px_rgba(24,24,27,0.08)]'
                      : 'text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-white'
                  }`}
                >
                  <Phone className={`w-3.5 h-3.5 hidden sm:inline ${mode === 'voice' ? 'text-[#0F766E] dark:text-[#2DD4BF]' : ''}`} />
                  <span>Vocal</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleModeChange('mixed')}
                  className={`min-h-[34px] sm:min-h-0 inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === 'mixed'
                      ? 'bg-white dark:bg-[#232B31] text-[#18181B] dark:text-white shadow-[0_1px_3px_rgba(24,24,27,0.08)]'
                      : 'text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-white'
                  }`}
                >
                  <Mic className={`w-3.5 h-3.5 hidden sm:inline ${mode === 'mixed' ? 'text-[#0F766E] dark:text-[#2DD4BF]' : ''}`} />
                  <span>Mixte</span>
                </button>
              </div>

              {messages.length > 0 && (
                <span className="hidden xl:inline text-xs text-[#71717A] dark:text-[#8A9199] tabular-nums whitespace-nowrap">
                  {messages.length} {messages.length > 1 ? 'échanges' : 'échange'}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2 ml-auto shrink-0">
              {/* Light / Dark Mode Switch */}
              <button
                type="button"
                onClick={toggleTheme}
                aria-pressed={theme === 'dark'}
                aria-label={
                  theme === 'dark'
                    ? 'Activer le mode clair'
                    : 'Activer le mode sombre'
                }
                title={
                  theme === 'dark'
                    ? 'Passer au mode clair'
                    : 'Passer au mode sombre'
                }
                className="min-h-[36px] min-w-[36px] md:min-h-0 md:min-w-0 inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DCDCD5] dark:border-[#2C353C] bg-white dark:bg-[#171D22] text-[#18181B] dark:text-[#F1F0EA] hover:bg-[#EFEFE9] dark:hover:bg-[#20282E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4 md:w-3.5 md:h-3.5 text-[#FBBF24] shrink-0" />
                ) : (
                  <Moon className="w-4 h-4 md:w-3.5 md:h-3.5 text-[#0F766E] shrink-0" />
                )}
                <span className="hidden xl:inline">
                  {theme === 'dark' ? 'Clair' : 'Sombre'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleToggleMic}
                aria-pressed={micEnabled && mode !== 'text'}
                aria-label={
                  mode === 'text'
                    ? 'Activer le micro'
                    : micEnabled
                    ? 'Micro actif'
                    : 'Micro coupé'
                }
                className={`min-h-[36px] min-w-[36px] md:min-h-0 md:min-w-0 inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode !== 'text' && micEnabled
                    ? 'bg-white dark:bg-[#142322] text-[#0F766E] dark:text-[#2DD4BF] border-[#0F766E]/40 dark:border-[#2DD4BF]/40'
                    : 'bg-white dark:bg-[#171D22] text-[#3F3F46] dark:text-[#CBD5E1] border-[#DCDCD5] dark:border-[#2C353C] hover:bg-[#EFEFE9] dark:hover:bg-[#20282E]'
                }`}
              >
                {mode !== 'text' && micEnabled ? (
                  <Mic className="w-4 h-4 md:w-3.5 md:h-3.5 shrink-0" />
                ) : (
                  <MicOff className="w-4 h-4 md:w-3.5 md:h-3.5 shrink-0" />
                )}
                <span className="hidden md:inline">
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
                aria-label={
                  soraVoiceEnabled ? 'Voix de Sora active' : 'Voix de Sora coupée'
                }
                className={`min-h-[36px] min-w-[36px] md:min-h-0 md:min-w-0 inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  soraVoiceEnabled
                    ? 'bg-white dark:bg-[#171D22] text-[#18181B] dark:text-[#F1F0EA] border-[#DCDCD5] dark:border-[#2C353C] hover:bg-[#EFEFE9] dark:hover:bg-[#20282E]'
                    : 'bg-[#FEF2F2] dark:bg-[#2C1618] text-[#B91C1C] dark:text-[#FCA5A5] border-[#FECACA] dark:border-[#7F1D1D]'
                }`}
              >
                {soraVoiceEnabled ? (
                  <Volume2 className="w-4 h-4 md:w-3.5 md:h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                ) : (
                  <VolumeX className="w-4 h-4 md:w-3.5 md:h-3.5 shrink-0" />
                )}
                <span className="hidden md:inline">
                  {soraVoiceEnabled ? 'Voix de Sora active' : 'Voix de Sora coupée'}
                </span>
              </button>

              {/* Desktop side panel toggle */}
              <button
                type="button"
                onClick={() => setShowSidePanel((v) => !v)}
                aria-pressed={showSidePanel}
                aria-label="Afficher ou masquer le panneau latéral"
                className={`hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showSidePanel
                    ? 'bg-white dark:bg-[#171D22] text-[#18181B] dark:text-[#F1F0EA] border-[#DCDCD5] dark:border-[#2C353C] hover:bg-[#EFEFE9] dark:hover:bg-[#20282E]'
                    : 'bg-transparent text-[#52525B] dark:text-[#9CA3AF] border-[#DCDCD5] dark:border-[#2C353C] hover:bg-white dark:hover:bg-[#171D22]'
                }`}
              >
                <PanelRight className="w-3.5 h-3.5" />
                <span>Contexte</span>
              </button>

              {/* Mobile / tablet context bottom-sheet trigger */}
              <button
                type="button"
                onClick={() => setMobileContextOpen(true)}
                aria-expanded={mobileContextOpen}
                aria-label="Ouvrir la mémoire et le contexte"
                className="lg:hidden min-h-[36px] inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DCDCD5] dark:border-[#2C353C] bg-white dark:bg-[#171D22] text-[#18181B] dark:text-[#F1F0EA] hover:bg-[#EFEFE9] dark:hover:bg-[#20282E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <PanelRight className="w-4 h-4 md:w-3.5 md:h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                <span>Repères</span>
              </button>
            </div>
          </div>

          {/* Two-Column Workspace */}
          <div className="flex-1 flex min-h-0">
            {/* Primary Conversation Column */}
            <div className="relative flex-1 flex flex-col min-w-0 min-h-0">
              <div
                ref={scrollAreaRef}
                onScroll={handleFeedScroll}
                className="flex-1 overflow-y-auto sora-scroll px-4 sm:px-8 py-4 sm:py-8"
              >
                <div className="max-w-3xl mx-auto space-y-6">
                  {(mode === 'voice' || mode === 'mixed') && (
                    <VoiceStage
                      mode={mode}
                      theme={theme}
                      onToggleTheme={toggleTheme}
                      connectionState={liveAudio.connectionState}
                      liveError={liveAudio.liveError}
                      statusNotice={liveAudio.statusNotice}
                      isSoraSpeaking={liveAudio.isSoraSpeaking}
                      micLevel={liveAudio.micLevel}
                      micEnabled={micEnabled}
                      soraVoiceEnabled={soraVoiceEnabled}
                      selectedVoice={selectedVoice}
                      voices={voices}
                      audioInputs={liveAudio.audioInputs}
                      selectedInputId={liveAudio.selectedInputId}
                      activeInputLabel={liveAudio.activeInputLabel}
                      latestMessage={
                        messages.length > 0
                          ? {
                              role: messages[messages.length - 1].role,
                              text: messages[messages.length - 1].text,
                            }
                          : null
                      }
                      onSelectMode={handleModeChange}
                      onSelectInputDevice={(deviceId) =>
                        void liveAudio.selectInputDevice(deviceId)
                      }
                      onConnect={() => {
                        tts.stop();
                        setMicEnabled(true);
                        void liveAudio.connect();
                      }}
                      onDisconnect={liveAudio.disconnect}
                      onToggleMic={() => setMicEnabled((m) => !m)}
                      onToggleSoraVoice={handleToggleSoraVoice}
                      onInterruptSora={liveAudio.stopPlayback}
                      onSelectVoice={handleVoiceChange}
                    />
                  )}

                  {mode === 'text' && messages.length > 0 && (
                    <section
                      aria-label="Discussion écrite face à face entre Babacar et Sora"
                      className="bg-gradient-to-br from-white via-white to-[#F4F8F7] dark:from-[#161B1F] dark:via-[#151A1E] dark:to-[#131C1B] border border-[#E4E2DA] dark:border-[#262F35] rounded-2xl shadow-[0_6px_22px_rgba(24,24,27,0.04)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.3)] px-4 py-3.5 sm:px-5 sm:py-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="flex items-center gap-2 shrink-0">
                          <BabacarAvatar size="md" facing="right" />
                          <SoraAvatar size="md" pose="dialogue" facing="left" />
                        </div>
                        <div className="min-w-0">
                          <h2 className="text-sm sm:text-[15px] font-semibold text-[#18181B] dark:text-[#F5F4EF] truncate">
                            Discussion écrite · Babacar &amp; Sora
                          </h2>
                          <p className="text-xs text-[#52525B] dark:text-[#A1A8B0] truncate">
                            Échange direct en texte — passez en vocal à tout moment
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleModeChange('voice')}
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-xl bg-[#0F766E] text-white hover:bg-[#115E59] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>Appel vocal</span>
                      </button>
                    </section>
                  )}

                  {messages.length === 0 ? (
                    <div className="py-3 sm:py-7 sora-msg-enter">
                      {/* Sculpted Editorial Welcome Showcase */}
                      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-white via-[#FCFBF8] to-[#F4F7F6] dark:from-[#151B1F] dark:via-[#14191D] dark:to-[#111919] border border-[#E4E2DA] dark:border-[#252D33] shadow-[0_12px_36px_rgba(24,24,27,0.05)] dark:shadow-[0_14px_38px_rgba(0,0,0,0.45)] p-5 sm:p-8">
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute -top-20 -right-16 w-72 h-72 rounded-full bg-[#0F766E]/[0.06] dark:bg-[#2DD4BF]/[0.07] blur-3xl"
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute -bottom-24 left-12 w-64 h-64 rounded-full bg-[#C28B4E]/[0.07] dark:bg-[#C28B4E]/[0.05] blur-3xl"
                        />

                        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center gap-6 sm:gap-8">
                          {/* Face-to-Face Duo Studio Portrait (Babacar facing right ↔ Sora facing left) */}
                          <div className="relative w-full max-w-[270px] sm:w-64 md:w-72 aspect-[4/2.9] rounded-2xl overflow-hidden bg-gradient-to-b from-[#E5EFEA] via-[#EBE6D8] to-[#DDD5C4] dark:from-[#1A2625] dark:via-[#161D20] dark:to-[#111619] border border-[#DFDBD0] dark:border-[#283238] shrink-0 mx-auto sm:mx-0 shadow-[0_10px_28px_rgba(24,24,27,0.08),inset_0_1px_0_rgba(255,255,255,0.7)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.4)] grid grid-cols-2 items-end px-2 pt-2">
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-x-4 top-4 h-24 rounded-full bg-[#0F766E]/15 dark:bg-[#2DD4BF]/15 blur-2xl"
                            />
                            <img
                              src={BABACAR_AVATAR_SRC}
                              alt="Portrait de Babacar Mbow face à Sora"
                              referrerPolicy="no-referrer"
                              className="relative z-10 w-full h-full object-contain object-bottom select-none drop-shadow-[0_10px_18px_rgba(24,24,27,0.12)]"
                            />
                            <img
                              src="/sora-dialogue.png"
                              alt="Portrait de Sora face à Babacar"
                              referrerPolicy="no-referrer"
                              className="relative z-10 w-full h-full object-contain object-bottom select-none drop-shadow-[0_10px_18px_rgba(24,24,27,0.12)]"
                            />
                          </div>

                          <div className="min-w-0 flex-1 text-center sm:text-left">
                            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-xs text-[#71717A] dark:text-[#9CA3AF]">
                              <span className="font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
                                Conseillère analytique &amp; juridique
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>Français</span>
                              <span aria-hidden="true">·</span>
                              <span>Wolof</span>
                              <span aria-hidden="true">·</span>
                              <span>Anglais</span>
                            </div>

                            <h1 className="mt-2.5 text-[clamp(1.75rem,3.2vw,2.35rem)] font-semibold tracking-tight leading-[1.12] text-[#18181B] dark:text-[#F5F4EF]">
                              Bonjour Babacar, je suis Sora.
                            </h1>

                            <p className="mt-3 text-[15px] text-[#4B4B53] dark:text-[#B4BAC2] leading-relaxed max-w-xl">
                              Comment vas-tu aujourd’hui ? Dis-moi ce que tu as en tête ou ce qui te préoccupe : on peut échanger sereinement, analyser tes projets, comparer des architectures, consulter le droit sénégalais ou préparer tes présentations.
                            </p>

                            <div className="mt-6 flex flex-wrap items-center justify-center sm:justify-start gap-3">
                              <button
                                type="button"
                                onClick={() => handleModeChange('voice')}
                                className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-xl bg-gradient-to-b from-[#117E75] to-[#0D665F] text-white hover:from-[#0F766E] hover:to-[#0B554F] transition-all whitespace-nowrap shrink-0 shadow-[0_4px_14px_rgba(15,118,110,0.24)] cursor-pointer"
                              >
                                <Phone className="w-3.5 h-3.5 shrink-0" />
                                <span>Démarrer en mode vocal</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => chatFileInputRef.current?.click()}
                                className="min-h-[44px] inline-flex items-center gap-2 px-4.5 py-2.5 text-xs font-medium rounded-xl bg-white dark:bg-[#1B2227] text-[#18181B] dark:text-[#F1F0EA] border border-[#DCDAD1] dark:border-[#2C353C] hover:border-[#0F766E]/45 dark:hover:border-[#2DD4BF]/50 hover:bg-[#FAF9F6] dark:hover:bg-[#222A30] transition-all whitespace-nowrap shrink-0 shadow-[0_1px_3px_rgba(24,24,27,0.04)] cursor-pointer"
                              >
                                <Paperclip className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                                <span>Joindre un média</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="mt-8">
                        <div className="flex items-center justify-between mb-3.5 px-1">
                          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#71717A] dark:text-[#9CA3AF]">
                            Quelques pistes pour commencer
                          </p>
                          <span className="hidden sm:inline text-xs text-[#71717A] dark:text-[#8A9199]">
                            Cliquez pour lancer directement la discussion
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                          {STARTER_PROMPTS.map((item) => {
                            const IconComp =
                              item.icon === 'presentation'
                                ? Presentation
                                : item.icon === 'layers'
                                ? Layers
                                : item.icon === 'scale'
                                ? Scale
                                : MessageCircle;
                            const iconTone =
                              item.icon === 'presentation'
                                ? 'bg-[#FEF6EC] text-[#B45309] dark:bg-[#2A2013] dark:text-[#FBBF24]'
                                : item.icon === 'layers'
                                ? 'bg-[#EEF4FC] text-[#1D4ED8] dark:bg-[#142033] dark:text-[#60A5FA]'
                                : item.icon === 'scale'
                                ? 'bg-[#F2F7F4] text-[#15803D] dark:bg-[#12261B] dark:text-[#4ADE80]'
                                : 'bg-[#EEF7F6] text-[#0F766E] dark:bg-[#122624] dark:text-[#2DD4BF]';
                            return (
                              <button
                                key={item.prompt}
                                type="button"
                                onClick={() => {
                                  if (mode === 'voice') {
                                    setMode('mixed');
                                  }
                                  void handleSendText(item.prompt);
                                }}
                                className="group text-left p-4.5 sm:p-5 bg-white/95 dark:bg-[#151B1F] border border-[#E5E3DB] dark:border-[#252E34] rounded-2xl hover:border-[#0F766E]/55 dark:hover:border-[#2DD4BF]/50 hover:bg-white dark:hover:bg-[#192025] hover:shadow-[0_10px_28px_rgba(24,24,27,0.06)] dark:hover:shadow-[0_10px_28px_rgba(0,0,0,0.35)] hover:-translate-y-0.5 transition-all duration-200 cursor-pointer flex flex-col justify-between gap-3.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-2.5 text-xs font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                                    <span className={`w-8 h-8 rounded-xl inline-flex items-center justify-center shrink-0 ${iconTone}`}>
                                      <IconComp className="w-4 h-4" />
                                    </span>
                                    <span>{item.kicker}</span>
                                  </span>
                                  <ArrowUpRight className="w-4 h-4 text-[#A1A1AA] dark:text-[#64748B] group-hover:text-[#0F766E] dark:group-hover:text-[#2DD4BF] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0" />
                                </div>
                                <p className="text-[13.5px] sm:text-sm text-[#3F3F46] dark:text-[#A1A8B0] group-hover:text-[#18181B] dark:group-hover:text-[#F1F0EA] leading-relaxed transition-colors">
                                  {item.prompt}
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-6 pb-4">
                      {messages.map((msg) => (
                        <article
                          key={msg.id}
                          className={`sora-msg-enter flex gap-3 sm:gap-3.5 ${
                            msg.role === 'user' ? 'justify-end items-start' : 'justify-start items-start'
                          }`}
                        >
                          {msg.role === 'sora' && (
                            <div className="pt-1 shrink-0">
                              <SoraAvatar size="sm" pose="dialogue" facing="right" />
                            </div>
                          )}

                          {msg.role === 'user' ? (
                            <>
                              <div className="max-w-[84%] sm:max-w-[72%] flex flex-col items-end">
                                {msg.attachments && msg.attachments.length > 0 && (
                                  <div className="mb-2 flex flex-col gap-2 items-end w-full">
                                    {msg.attachments.map((att) => (
                                      <div
                                        key={att.id}
                                        className="bg-white dark:bg-[#151B1F] border border-[#E6E5DF] dark:border-[#252D33] shadow-[0_3px_12px_rgba(24,24,27,0.05)] rounded-2xl p-2 max-w-sm w-full"
                                      >
                                        {att.kind === 'video' ? (
                                          <video
                                            controls
                                            playsInline
                                            preload="metadata"
                                            src={att.rawUrl}
                                            className="w-full max-h-60 rounded-xl bg-[#18181B]"
                                          />
                                        ) : (
                                          <img
                                            src={att.rawUrl}
                                            alt={att.title}
                                            className="w-full max-h-60 object-contain rounded-xl bg-[#FAF9F6] dark:bg-[#101417]"
                                          />
                                        )}
                                        <div className="mt-1.5 px-1 flex items-center justify-between gap-2 text-[11px] text-[#52525B] dark:text-[#9CA3AF]">
                                          <span className="truncate font-medium text-[#18181B] dark:text-[#F1F0EA]">
                                            {att.title}
                                          </span>
                                          <a
                                            href={att.publicUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="text-[#0F766E] dark:text-[#2DD4BF] hover:underline shrink-0 font-mono"
                                          >
                                            {att.publicUrl}
                                          </a>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                                {msg.text && (
                                  <div className="bg-gradient-to-br from-[#232429] to-[#161619] dark:from-[#173935] dark:to-[#112A27] text-[#FAF9F6] dark:text-[#F2F7F6] dark:border dark:border-[#22534D] shadow-[0_4px_14px_rgba(24,24,27,0.13)] dark:shadow-[0_4px_16px_rgba(0,0,0,0.3)] px-4 sm:px-5 py-2.5 sm:py-3 rounded-2xl rounded-tr-xs">
                                    <p className="text-[15px] leading-relaxed whitespace-pre-wrap">
                                      {msg.text}
                                    </p>
                                  </div>
                                )}
                                <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[#71717A] dark:text-[#8A9199] px-1">
                                  <span>Babacar</span>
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
                              </div>
                              <div className="pt-1 shrink-0">
                                <BabacarAvatar size="sm" facing="left" />
                              </div>
                            </>
                          ) : (
                            <div className="flex-1 min-w-0 max-w-[94%] sm:max-w-[86%] bg-white dark:bg-[#151A1E] border border-[#E5E3DB] dark:border-[#252D33] shadow-[0_4px_18px_rgba(24,24,27,0.04)] dark:shadow-[0_6px_22px_rgba(0,0,0,0.3)] rounded-2xl rounded-tl-xs px-4 py-3.5 sm:px-6 sm:py-5">
                              <div className="flex items-center gap-2 text-xs text-[#71717A] dark:text-[#8A9199] pb-2.5 mb-3 border-b border-[#F2F0E9] dark:border-[#222A30]">
                                <span className="font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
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
                                    <span className="text-[#0F766E] dark:text-[#2DD4BF] font-medium">
                                      Vocal
                                    </span>
                                  </>
                                )}
                              </div>

                              <div className="sora-prose text-[15px] text-[#18181B] dark:text-[#E8E7E1] leading-[1.7]">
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
                                  <div className="flex items-center gap-2.5 py-1 text-sm text-[#71717A] dark:text-[#9CA3AF]">
                                    {msg.isSearchingWeb ? (
                                      <>
                                        <Globe className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] animate-spin shrink-0" />
                                        <span className="truncate">
                                          Recherche web en direct
                                          {msg.searchQueries && msg.searchQueries.length > 0
                                            ? ` : « ${msg.searchQueries[msg.searchQueries.length - 1]} »`
                                            : '...'}
                                        </span>
                                      </>
                                    ) : (
                                      <>
                                        <span
                                          className="inline-flex items-end gap-1 h-4"
                                          aria-hidden="true"
                                        >
                                          <span className="w-1 h-3.5 rounded-full bg-[#0F766E] dark:bg-[#2DD4BF] animate-sora-cadence" />
                                          <span
                                            className="w-1 h-3.5 rounded-full bg-[#0F766E] dark:bg-[#2DD4BF] animate-sora-cadence"
                                            style={{ animationDelay: '150ms' }}
                                          />
                                          <span
                                            className="w-1 h-3.5 rounded-full bg-[#0F766E] dark:bg-[#2DD4BF] animate-sora-cadence"
                                            style={{ animationDelay: '300ms' }}
                                          />
                                        </span>
                                        <span>Sora rédige sa réponse...</span>
                                      </>
                                    )}
                                  </div>
                                )}
                              </div>

                              {/* Inline OSINT Findings inside message */}
                              {msg.osintFindings && msg.osintFindings.length > 0 && (
                                <div className="mt-4 pt-3.5 border-t border-[#EFEFE9] dark:border-[#222A30] space-y-3">
                                  {msg.osintFindings.map((finding) => (
                                    <div
                                      key={finding.id}
                                      className="p-3.5 bg-[#FAF9F6] dark:bg-[#1A2025] border border-[#EAE9E2] dark:border-[#262F35] rounded-xl"
                                    >
                                      <div className="flex items-center gap-2 text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF]">
                                        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                        <span>{finding.summary}</span>
                                      </div>
                                      <dl className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs">
                                        {Object.entries(finding.details).map(
                                          ([k, v]) => (
                                            <div key={k} className="min-w-0">
                                              <dt className="text-[#71717A] dark:text-[#9CA3AF]">
                                                {k.replace(/_/g, ' ')}
                                              </dt>
                                              <dd className="font-mono text-[#18181B] dark:text-[#E5E7EB] break-all">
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

                              {/* Interactive Expert Panel with Tangible Resources */}
                              {msg.panelBriefing && (
                                <PanelBriefingCard
                                  panel={msg.panelBriefing}
                                  onSelectDebateQuestion={(q) => {
                                    void handleSendText(q);
                                  }}
                                />
                              )}

                              {/* Generated Presentations, Visuals & Shared Links inside message */}
                              {msg.sharedResources &&
                                msg.sharedResources.filter(
                                  (r) => r.id !== msg.panelBriefing?.dossierShare?.id
                                ).length > 0 && (
                                  <div className="mt-4 pt-3.5 border-t border-[#EFEFE9] dark:border-[#222A30] space-y-3">
                                    {msg.sharedResources
                                      .filter(
                                        (r) => r.id !== msg.panelBriefing?.dossierShare?.id
                                      )
                                      .map((resItem) => (
                                        <SharedResourceCard
                                          key={resItem.id}
                                          resource={resItem}
                                          onUpdateLink={handleUpdateShareLink}
                                        />
                                      ))}
                                  </div>
                                )}

                              {/* Verified Social Media Videos & Public Posts (TikTok, Instagram, Facebook, Snapchat) */}
                              {msg.socialResults && msg.socialResults.length > 0 && (
                                <SocialResultsGrid results={msg.socialResults} />
                              )}

                              {/* Clickable Grounding Sources & Web Search Queries */}
                              {((msg.sources && msg.sources.length > 0) ||
                                (msg.searchQueries && msg.searchQueries.length > 0)) && (
                                <div className="mt-4 pt-3.5 border-t border-[#EFEFE9] dark:border-[#222A30] space-y-2 text-xs">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#0F766E] dark:text-[#2DD4BF]">
                                      <Globe className="w-3.5 h-3.5 shrink-0" />
                                      <span>
                                        {msg.sources && msg.sources.length > 0
                                          ? 'Recherche web directe · Sources vérifiées'
                                          : 'Recherche web directe'}
                                      </span>
                                    </p>
                                    {msg.searchQueries && msg.searchQueries.length > 0 && (
                                      <span className="text-[11px] text-[#71717A] dark:text-[#9CA3AF] truncate max-w-full sm:max-w-[340px]">
                                        Requête : {msg.searchQueries.slice(0, 2).join(' · ')}
                                      </span>
                                    )}
                                  </div>
                                  {msg.sources && msg.sources.length > 0 && (
                                    <div className="flex flex-wrap gap-2">
                                      {msg.sources
                                        .filter((s) => isSafeHttpUrl(s.uri))
                                        .map((src) => (
                                          <a
                                            key={src.uri}
                                            href={src.uri}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#FAF9F6] dark:bg-[#1A2025] border border-[#E6E5DF] dark:border-[#262F35] hover:border-[#0F766E]/45 dark:hover:border-[#2DD4BF]/45 hover:bg-[#F3F8F6] dark:hover:bg-[#1E2A2A] text-[#18181B] dark:text-[#E5E7EB] hover:text-[#0F766E] dark:hover:text-[#2DD4BF] transition-colors"
                                          >
                                            <Globe className="w-3 h-3 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                                            <span className="truncate max-w-[230px] font-medium">
                                              {src.title}
                                            </span>
                                            <ExternalLink className="w-3 h-3 text-[#71717A] dark:text-[#9CA3AF] shrink-0" />
                                          </a>
                                        ))}
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* Message Actions (Listen / Copy) */}
                              {!msg.isStreaming && msg.text && (
                                <div className="mt-3.5 pt-2.5 border-t border-[#F4F4F0] dark:border-[#222A30] flex flex-wrap items-center gap-4">
                                  {!msg.isTranscript && (
                                    <>
                                      {tts.isSpeakingId === msg.id ? (
                                        <button
                                          type="button"
                                          onClick={tts.stop}
                                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF] hover:underline cursor-pointer"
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
                                              selectedVoiceRef.current
                                            )
                                          }
                                          className="inline-flex items-center gap-1.5 text-xs text-[#71717A] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-[#F1F0EA] transition-colors cursor-pointer"
                                        >
                                          <Volume2 className="w-3.5 h-3.5" />
                                          <span>Écouter</span>
                                        </button>
                                      )}
                                    </>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleCopyMessage(msg.id, msg.text)
                                    }
                                    className="inline-flex items-center gap-1.5 text-xs text-[#71717A] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-[#F1F0EA] transition-colors cursor-pointer"
                                  >
                                    {copiedId === msg.id ? (
                                      <>
                                        <Check className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                                        <span className="text-[#0F766E] dark:text-[#2DD4BF] font-medium">
                                          Copié
                                        </span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3.5 h-3.5" />
                                        <span>Copier</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </article>
                      ))}
                      <div ref={messagesEndRef} />
                    </div>
                  )}
                </div>
              </div>

              {showScrollDown && messages.length > 0 && (
                <div className="pointer-events-none absolute inset-x-0 bottom-24 sm:bottom-28 flex justify-center z-10">
                  <button
                    type="button"
                    onClick={() =>
                      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
                    }
                    className="pointer-events-auto min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-4 py-2 sm:py-1.5 text-xs font-medium bg-white/95 dark:bg-[#1A2126]/95 backdrop-blur-md border border-[#DCDCD5] dark:border-[#2C353C] text-[#18181B] dark:text-[#F1F0EA] rounded-full shadow-[0_6px_18px_rgba(24,24,27,0.1)] dark:shadow-[0_6px_18px_rgba(0,0,0,0.45)] hover:bg-[#FAF9F6] dark:hover:bg-[#222A30] transition-all cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                    <span>Aller aux derniers messages</span>
                  </button>
                </div>
              )}

              {/* Composer (Shown in Écrit & Mixte modes) */}
              {mode !== 'voice' && (
                <div className="px-3.5 sm:px-8 pt-3 pb-safe sm:pb-5 bg-gradient-to-t from-[#F5F4EF] via-[#F5F4EF]/95 to-transparent dark:from-[#0E1113] dark:via-[#0E1113]/95 dark:to-transparent shrink-0">
                  <div className="max-w-3xl mx-auto">
                    {chatError && (
                      <p className="mb-2 text-xs text-[#B91C1C] dark:text-[#FCA5A5]" role="alert">
                        {chatError}
                      </p>
                    )}

                    {pendingAttachments.length > 0 && (
                      <div className="mb-2.5 flex flex-wrap gap-2">
                        {pendingAttachments.map((att) => (
                          <div
                            key={att.id}
                            className="inline-flex items-center gap-2 bg-white dark:bg-[#171D22] border border-[#DCDCD5] dark:border-[#2A3339] shadow-xs rounded-xl pl-1.5 pr-1.5 py-1.5 text-xs text-[#18181B] dark:text-[#F1F0EA] max-w-full sm:max-w-[260px]"
                          >
                            {att.kind === 'video' ? (
                              <span className="w-8 h-8 rounded-lg bg-[#F3F7F5] dark:bg-[#152524] text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
                                <Film className="w-4 h-4" />
                              </span>
                            ) : att.rawUrl ? (
                              <img
                                src={att.rawUrl}
                                alt={att.title}
                                className="w-8 h-8 rounded-lg object-cover bg-[#FAF9F6] dark:bg-[#101417] shrink-0"
                              />
                            ) : (
                              <span className="w-8 h-8 rounded-lg bg-[#F3F7F5] dark:bg-[#152524] text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
                                <ImageIcon className="w-4 h-4" />
                              </span>
                            )}
                            <span className="truncate font-medium">{att.title}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setPendingAttachments((prev) =>
                                  prev.filter((p) => p.id !== att.id)
                                )
                              }
                              aria-label="Retirer cette pièce jointe"
                              className="p-1 text-[#71717A] dark:text-[#9CA3AF] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5] rounded-md cursor-pointer shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <input
                      ref={chatFileInputRef}
                      type="file"
                      multiple
                      accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files && e.target.files.length > 0) {
                          void handlePickChatMedia(e.target.files);
                          e.target.value = '';
                        }
                      }}
                    />

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleSendText();
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDraggingMedia(true);
                      }}
                      onDragLeave={(e) => {
                        e.preventDefault();
                        setIsDraggingMedia(false);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDraggingMedia(false);
                        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                          void handlePickChatMedia(e.dataTransfer.files);
                        }
                      }}
                      className={`flex items-end gap-1.5 sm:gap-2 rounded-2xl p-1.5 sm:p-2 transition-all duration-200 ${
                        isDraggingMedia
                          ? 'bg-[#F3F8F6] dark:bg-[#142322] border border-[#0F766E] dark:border-[#2DD4BF] shadow-[0_8px_28px_rgba(15,118,110,0.14)]'
                          : 'bg-white/95 dark:bg-[#151B1F]/95 backdrop-blur-md border border-[#DCDAD1] dark:border-[#293238] shadow-[0_8px_30px_rgba(24,24,27,0.07)] dark:shadow-[0_10px_30px_rgba(0,0,0,0.45)] focus-within:border-[#0F766E] dark:focus-within:border-[#2DD4BF] focus-within:shadow-[0_10px_32px_rgba(15,118,110,0.12)]'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={isUploadingMedia || isSending}
                        onClick={() => chatFileInputRef.current?.click()}
                        title="Joindre une image ou une vidéo"
                        aria-label="Joindre une image ou une vidéo"
                        className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2.5 rounded-xl text-[#52525B] dark:text-[#9CA3AF] hover:text-[#0F766E] dark:hover:text-[#2DD4BF] hover:bg-[#F3F7F5] dark:hover:bg-[#1B2428] disabled:opacity-40 transition-colors shrink-0 cursor-pointer"
                      >
                        <Paperclip className="w-5 h-5 sm:w-4 sm:h-4" />
                      </button>

                      <button
                        type="button"
                        disabled={isSending}
                        onClick={toggleWebSearch}
                        aria-pressed={webSearchEnabled}
                        title={
                          webSearchEnabled
                            ? 'Recherche web directe activée (cliquez pour mettre en pause)'
                            : 'Recherche web directe en pause (cliquez pour activer)'
                        }
                        className={`min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 sm:py-2 rounded-xl text-xs font-medium border transition-all shrink-0 cursor-pointer disabled:opacity-40 ${
                          webSearchEnabled
                            ? 'bg-[#EEF6F4] dark:bg-[#132927] border-[#0F766E]/30 dark:border-[#2DD4BF]/35 text-[#0F766E] dark:text-[#2DD4BF]'
                            : 'bg-transparent border-transparent text-[#71717A] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-[#F1F0EA] hover:bg-[#F4F3EE] dark:hover:bg-[#1B2227]'
                        }`}
                      >
                        <Globe className="w-4 h-4 shrink-0" />
                        <span className="hidden sm:inline">Web</span>
                      </button>

                      <textarea
                        ref={textareaRef}
                        rows={1}
                        value={inputText}
                        onChange={(e) => setInputText(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder={
                          isDraggingMedia
                            ? 'Déposez votre image ou vidéo ici...'
                            : isUploadingMedia
                            ? 'Envoi du média en cours...'
                            : mode === 'mixed'
                            ? 'Écris, colle un lien ou parle à Sora...'
                            : webSearchEnabled
                            ? 'Pose une question, demande une recherche web ou colle un lien...'
                            : 'Écris à Sora, joins un média ou demande une présentation...'
                        }
                        className="flex-1 min-w-0 resize-none px-1.5 sm:px-2 py-2 text-base sm:text-[15px] text-[#18181B] dark:text-[#F1F0EA] placeholder:text-[#71717A] dark:placeholder:text-[#7E8790] bg-transparent focus:outline-none max-h-36 sm:max-h-40 leading-relaxed"
                      />

                      {mode === 'text' && (
                        <button
                          type="button"
                          onClick={handleToggleMic}
                          title="Passer en mode Mixte et activer le micro"
                          aria-label="Activer le micro en mode Mixte"
                          className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2.5 rounded-xl text-[#52525B] dark:text-[#9CA3AF] hover:text-[#0F766E] dark:hover:text-[#2DD4BF] hover:bg-[#F3F7F5] dark:hover:bg-[#1B2428] transition-colors shrink-0 cursor-pointer"
                        >
                          <Mic className="w-5 h-5 sm:w-4 sm:h-4" />
                        </button>
                      )}

                      <button
                        type="submit"
                        disabled={
                          isSending ||
                          isUploadingMedia ||
                          (!inputText.trim() && pendingAttachments.length === 0)
                        }
                        aria-label="Envoyer"
                        className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2.5 rounded-xl bg-gradient-to-b from-[#117E75] to-[#0D665F] text-white hover:from-[#0F766E] hover:to-[#0B554F] disabled:opacity-35 transition-all shadow-[0_3px_10px_rgba(15,118,110,0.25)] shrink-0 cursor-pointer"
                      >
                        <ArrowUp className="w-5 h-5 sm:w-4 sm:h-4" />
                      </button>
                    </form>

                    <div className="mt-1.5 hidden sm:flex items-center justify-between px-1 text-[11px] text-[#71717A] dark:text-[#8A9199]">
                      <span>
                        Entrée pour envoyer · Glisse une image ou vidéo pour la partager
                      </span>
                      <span>
                        {mode === 'mixed'
                          ? 'Écrit et voix synchronisés'
                          : 'Mode écrit'}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Contextual Right Panel (Floating Editorial Sheet on Desktop) */}
            {showSidePanel && (
              <aside className="hidden lg:flex w-80 xl:w-96 lg:my-4 lg:mr-4 lg:rounded-2xl border border-[#E4E2DA] dark:border-[#242C32] bg-[#FCFBF8]/90 dark:bg-[#14191D]/95 backdrop-blur-sm shadow-[0_6px_24px_rgba(24,24,27,0.035)] dark:shadow-[0_10px_28px_rgba(0,0,0,0.35)] flex-col shrink-0 min-h-0 overflow-hidden">
                <div className="px-5 py-4 border-b border-[#EFEFE9] dark:border-[#222A30] space-y-2.5 text-xs text-[#52525B] dark:text-[#9CA3AF]">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[#71717A] dark:text-[#8A9199]">Session</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="font-medium text-[#18181B] dark:text-[#F1F0EA]">
                        {MODE_LABELS[mode]}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        tts.isSpeakingId === 'voice-preview'
                          ? tts.stop()
                          : handlePreviewVoice(selectedVoice)
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0F766E] dark:text-[#2DD4BF] hover:underline cursor-pointer"
                    >
                      {tts.isSpeakingId === 'voice-preview' ? (
                        <>
                          <Square className="w-3 h-3 fill-current" />
                          <span>Arrêter</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>Tester</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="sidebar-voice-select"
                      className="text-[#71717A] dark:text-[#8A9199] shrink-0"
                    >
                      Voix :
                    </label>
                    <select
                      id="sidebar-voice-select"
                      value={selectedVoice}
                      onChange={(e) => handleVoiceChange(e.target.value)}
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white dark:bg-[#1A2025] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg text-[#18181B] dark:text-[#F1F0EA] focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF] truncate"
                    >
                      {voices.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label} — {v.description}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="p-5 border-b border-[#EFEFE9] dark:border-[#222A30]">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                      Mémoire conversationnelle
                    </h2>
                    <button
                      type="button"
                      onClick={() => setMemoryEnabled(!memoryEnabled)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        memoryEnabled
                          ? 'bg-[#0F766E] text-white border-[#0F766E]'
                          : 'bg-[#F6F6F3] dark:bg-[#1B2227] text-[#3F3F46] dark:text-[#CBD5E1] border-[#DCDCD5] dark:border-[#2C353C]'
                      }`}
                    >
                      {memoryEnabled ? 'Active' : 'En pause'}
                    </button>
                  </div>
                  <p className="mt-1.5 text-xs text-[#52525B] dark:text-[#9CA3AF] leading-relaxed">
                    {memoryEnabled
                      ? 'Sora retient vos préférences et projets utiles avec votre accord.'
                      : 'Activez la mémoire pour que Sora garde le fil entre vos sessions.'}
                  </p>

                  <form
                    onSubmit={handleAddQuickNote}
                    className="mt-3 flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      value={quickNote}
                      onChange={(e) => setQuickNote(e.target.value)}
                      placeholder="Ajouter un repère rapide..."
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white dark:bg-[#1A2025] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg text-[#18181B] dark:text-[#F1F0EA] placeholder:text-[#71717A] dark:placeholder:text-[#7E8790] focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
                    />
                    <button
                      type="submit"
                      disabled={!quickNote.trim()}
                      aria-label="Ajouter un repère en mémoire"
                      className="p-1.5 rounded-lg bg-[#18181B] dark:bg-[#0F766E] text-white hover:bg-[#27272A] dark:hover:bg-[#115E59] disabled:opacity-35 transition-colors shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </div>

                <div className="flex-1 overflow-y-auto sora-scroll p-5 space-y-6">
                  <div>
                    <div className="flex items-center justify-between text-xs text-[#71717A] dark:text-[#9CA3AF] mb-3">
                      <span className="tabular-nums">
                        Éléments mémorisés ({memories.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveView('memory')}
                        className="text-[#0F766E] dark:text-[#2DD4BF] hover:underline font-medium cursor-pointer"
                      >
                        Gérer
                      </button>
                    </div>

                    {memories.length === 0 ? (
                      <p className="text-xs text-[#71717A] dark:text-[#8A9199] leading-relaxed">
                        Aucun élément enregistré. Ajoutez un repère ci-dessus ou demandez directement à Sora de retenir une préférence.
                      </p>
                    ) : (
                      <ul className="divide-y divide-[#EFEFE9] dark:divide-[#222A30]">
                        {memories.slice(0, 8).map((m) => (
                          <li key={m.id} className="py-2.5">
                            <div className="text-[11px] font-medium text-[#0F766E] dark:text-[#2DD4BF]">
                              {MEMORY_CATEGORY_LABELS[m.category]}
                            </div>
                            <p className="mt-0.5 text-xs text-[#18181B] dark:text-[#E5E7EB] leading-relaxed">
                              {m.content}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {shares.length > 0 && (
                    <div className="pt-5 border-t border-[#EFEFE9] dark:border-[#222A30]">
                      <div className="flex items-center justify-between text-xs text-[#71717A] dark:text-[#9CA3AF] mb-3">
                        <span className="tabular-nums">
                          Partages &amp; liens ({shares.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveView('shares')}
                          className="text-[#0F766E] dark:text-[#2DD4BF] hover:underline font-medium cursor-pointer"
                        >
                          Tout voir
                        </button>
                      </div>
                      <ul className="divide-y divide-[#EFEFE9] dark:divide-[#222A30]">
                        {shares.slice(0, 4).map((s) => (
                          <li key={s.id} className="py-2.5">
                            <button
                              type="button"
                              onClick={() => setActiveView('shares')}
                              className="w-full text-left group cursor-pointer"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-medium text-[#18181B] dark:text-[#F1F0EA] group-hover:text-[#0F766E] dark:group-hover:text-[#2DD4BF] truncate transition-colors">
                                  {s.title}
                                </span>
                                <ArrowUpRight className="w-3 h-3 text-[#A1A1AA] dark:text-[#64748B] group-hover:text-[#0F766E] dark:group-hover:text-[#2DD4BF] shrink-0" />
                              </div>
                              <div className="mt-0.5 font-mono text-[11px] text-[#52525B] dark:text-[#9CA3AF] truncate">
                                {s.publicUrl}
                              </div>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {osintFindings.length > 0 && (
                    <div className="pt-5 border-t border-[#EFEFE9] dark:border-[#222A30]">
                      <div className="flex items-center justify-between text-xs text-[#71717A] dark:text-[#9CA3AF] mb-3">
                        <span>Vérifications récentes</span>
                        <button
                          type="button"
                          onClick={() => setActiveView('osint')}
                          className="text-[#0F766E] dark:text-[#2DD4BF] hover:underline font-medium cursor-pointer"
                        >
                          Tout voir
                        </button>
                      </div>
                      <ul className="divide-y divide-[#EFEFE9] dark:divide-[#222A30]">
                        {osintFindings.slice(0, 4).map((f) => (
                          <li key={f.id} className="py-2.5">
                            <button
                              type="button"
                              onClick={() => handleAskSoraAboutFinding(f)}
                              className="w-full text-left group cursor-pointer"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-medium text-[#18181B] dark:text-[#F1F0EA] group-hover:text-[#0F766E] dark:group-hover:text-[#2DD4BF] truncate transition-colors">
                                  {f.target}
                                </span>
                                <ArrowUpRight className="w-3 h-3 text-[#A1A1AA] dark:text-[#64748B] group-hover:text-[#0F766E] dark:group-hover:text-[#2DD4BF] shrink-0" />
                              </div>
                              <div className="mt-0.5 text-[11px] text-[#52525B] dark:text-[#9CA3AF] leading-relaxed">
                                {f.summary}
                              </div>
                            </button>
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

      {/* Mobile & Tablet Navigation Bottom Sheet */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex items-end bg-black/40 dark:bg-black/65 backdrop-blur-xs"
          onClick={() => setMobileNavOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
            onClick={(e) => e.stopPropagation()}
            className="w-full bg-white dark:bg-[#151A1E] rounded-t-3xl border-t border-[#E5E4DE] dark:border-[#252D33] px-5 pt-3 pb-safe"
          >
            <div
              aria-hidden="true"
              className="w-10 h-1.5 bg-[#D4D4CE] dark:bg-[#333D45] rounded-full mx-auto mb-3"
            />
            <div className="flex items-center justify-between pb-3 border-b border-[#EFEFE9] dark:border-[#222A30]">
              <span className="text-sm font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                Espaces Sora
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Fermer"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#52525B] dark:text-[#9CA3AF] rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="py-2 divide-y divide-[#EFEFE9] dark:divide-[#222A30]">
              {(
                [
                  {
                    id: 'conversation' as ActiveView,
                    label: 'Conversation',
                    desc: 'Échanger par écrit ou à l’oral',
                    Icon: MessageCircle,
                  },
                  {
                    id: 'shares' as ActiveView,
                    label: 'Partages',
                    desc: `${shares.length} média${shares.length > 1 ? 's' : ''} & présentations`,
                    Icon: FolderOpen,
                  },
                  {
                    id: 'memory' as ActiveView,
                    label: 'Mémoire',
                    desc: `${memories.length} repère${memories.length > 1 ? 's' : ''} enregistré${memories.length > 1 ? 's' : ''}`,
                    Icon: Brain,
                  },
                  {
                    id: 'osint' as ActiveView,
                    label: 'Vérification OSINT',
                    desc: 'Audit DNS, RDAP et exposition e-mail',
                    Icon: ShieldCheck,
                  },
                  {
                    id: 'about' as ActiveView,
                    label: 'À propos',
                    desc: 'Principes et fonctionnement de Sora',
                    Icon: Info,
                  },
                ] as const
              ).map(({ id, label, desc, Icon }) => {
                const active = activeView === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => selectView(id)}
                    className="w-full min-h-[56px] py-3 flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                          active
                            ? 'bg-[#0F766E] text-white'
                            : 'bg-[#F6F6F3] dark:bg-[#1C2328] text-[#3F3F46] dark:text-[#CBD5E1]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div
                          className={`text-sm font-medium ${
                            active ? 'text-[#0F766E] dark:text-[#2DD4BF]' : 'text-[#18181B] dark:text-[#F1F0EA]'
                          }`}
                        >
                          {label}
                        </div>
                        <div className="text-xs text-[#71717A] dark:text-[#9CA3AF] truncate">
                          {desc}
                        </div>
                      </div>
                    </div>
                    {active && <Check className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Mobile Context & Memory Bottom Sheet */}
      {mobileContextOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex items-end bg-black/40 dark:bg-black/65 backdrop-blur-xs"
          onClick={() => setMobileContextOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Contexte et mémoire"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[82dvh] bg-white dark:bg-[#151A1E] rounded-t-3xl border-t border-[#E5E4DE] dark:border-[#252D33] flex flex-col"
          >
            <div className="px-5 pt-3 pb-4 border-b border-[#EFEFE9] dark:border-[#222A30] shrink-0">
              <div
                aria-hidden="true"
                className="w-10 h-1.5 bg-[#D4D4CE] dark:bg-[#333D45] rounded-full mx-auto mb-3"
              />
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                    Repères &amp; Mémoire
                  </h2>
                  <p className="text-xs text-[#71717A] dark:text-[#9CA3AF]">
                    Mode {MODE_LABELS[mode]} · Voix {activeVoiceOption?.label ?? selectedVoice}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileContextOpen(false)}
                  aria-label="Fermer"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#52525B] dark:text-[#9CA3AF] rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 pb-safe space-y-6">
              <div className="space-y-2 pb-4 border-b border-[#EFEFE9] dark:border-[#222A30]">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="mobile-voice-select"
                    className="text-sm font-medium text-[#18181B] dark:text-[#F1F0EA]"
                  >
                    Voix de Sora
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      tts.isSpeakingId === 'voice-preview'
                        ? tts.stop()
                        : handlePreviewVoice(selectedVoice)
                    }
                    className="min-h-[36px] px-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF] cursor-pointer"
                  >
                    {tts.isSpeakingId === 'voice-preview' ? (
                      <>
                        <Square className="w-3 h-3 fill-current" />
                        <span>Arrêter</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Tester la voix</span>
                      </>
                    )}
                  </button>
                </div>
                <select
                  id="mobile-voice-select"
                  value={selectedVoice}
                  onChange={(e) => handleVoiceChange(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-[#F6F6F3] dark:bg-[#1A2025] border border-[#DCDCD5] dark:border-[#2C353C] rounded-xl text-[#18181B] dark:text-[#F1F0EA] focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
                >
                  {voices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label} — {v.description}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-[#18181B] dark:text-[#F1F0EA]">
                    Mémoire conversationnelle
                  </span>
                  <button
                    type="button"
                    onClick={() => setMemoryEnabled(!memoryEnabled)}
                    className={`min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      memoryEnabled
                        ? 'bg-[#0F766E] text-white border-[#0F766E]'
                        : 'bg-[#F6F6F3] dark:bg-[#1C2328] text-[#3F3F46] dark:text-[#CBD5E1] border-[#DCDCD5] dark:border-[#2C353C]'
                    }`}
                  >
                    {memoryEnabled ? 'Active' : 'En pause'}
                  </button>
                </div>

                <form
                  onSubmit={handleAddQuickNote}
                  className="mt-3 flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={quickNote}
                    onChange={(e) => setQuickNote(e.target.value)}
                    placeholder="Ajouter un repère rapide..."
                    className="min-h-[44px] flex-1 min-w-0 px-3 py-2 text-base bg-[#F6F6F3] dark:bg-[#1A2025] border border-[#DCDCD5] dark:border-[#2C353C] rounded-xl text-[#18181B] dark:text-[#F1F0EA] placeholder:text-[#71717A] dark:placeholder:text-[#7E8790] focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
                  />
                  <button
                    type="submit"
                    disabled={!quickNote.trim()}
                    aria-label="Ajouter un repère"
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-[#18181B] dark:bg-[#0F766E] text-white hover:bg-[#27272A] dark:hover:bg-[#115E59] disabled:opacity-35 transition-colors shrink-0 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </form>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs text-[#71717A] dark:text-[#9CA3AF] mb-2">
                  <span className="tabular-nums">
                    Éléments mémorisés ({memories.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => selectView('memory')}
                    className="min-h-[36px] px-2 text-[#0F766E] dark:text-[#2DD4BF] font-medium cursor-pointer"
                  >
                    Gérer
                  </button>
                </div>

                {memories.length === 0 ? (
                  <p className="text-xs text-[#71717A] dark:text-[#8A9199] leading-relaxed">
                    Aucun élément enregistré. Ajoutez un repère ci-dessus ou demandez directement à Sora de retenir une préférence.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#EFEFE9] dark:divide-[#222A30]">
                    {memories.slice(0, 8).map((m) => (
                      <li key={m.id} className="py-3">
                        <div className="text-[11px] font-medium text-[#0F766E] dark:text-[#2DD4BF]">
                          {MEMORY_CATEGORY_LABELS[m.category]}
                        </div>
                        <p className="mt-0.5 text-sm text-[#18181B] dark:text-[#E5E7EB] leading-relaxed">
                          {m.content}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {shares.length > 0 && (
                <div className="pt-4 border-t border-[#EFEFE9] dark:border-[#222A30]">
                  <div className="flex items-center justify-between text-xs text-[#71717A] dark:text-[#9CA3AF] mb-2">
                    <span className="tabular-nums">
                      Partages &amp; liens ({shares.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => selectView('shares')}
                      className="min-h-[36px] px-2 text-[#0F766E] dark:text-[#2DD4BF] font-medium cursor-pointer"
                    >
                      Tout voir
                    </button>
                  </div>
                  <ul className="divide-y divide-[#EFEFE9] dark:divide-[#222A30]">
                    {shares.slice(0, 4).map((s) => (
                      <li key={s.id} className="py-2.5">
                        <button
                          type="button"
                          onClick={() => selectView('shares')}
                          className="w-full min-h-[44px] text-left flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-[#18181B] dark:text-[#F1F0EA] truncate">
                              {s.title}
                            </div>
                            <div className="font-mono text-xs text-[#52525B] dark:text-[#9CA3AF] truncate">
                              {s.publicUrl}
                            </div>
                          </div>
                          <ArrowUpRight className="w-4 h-4 text-[#A1A1AA] dark:text-[#64748B] shrink-0" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {osintFindings.length > 0 && (
                <div className="pt-4 border-t border-[#EFEFE9] dark:border-[#222A30]">
                  <div className="flex items-center justify-between text-xs text-[#71717A] dark:text-[#9CA3AF] mb-2">
                    <span>Vérifications récentes</span>
                    <button
                      type="button"
                      onClick={() => selectView('osint')}
                      className="min-h-[36px] px-2 text-[#0F766E] dark:text-[#2DD4BF] font-medium cursor-pointer"
                    >
                      Tout voir
                    </button>
                  </div>
                  <ul className="divide-y divide-[#EFEFE9] dark:divide-[#222A30]">
                    {osintFindings.slice(0, 4).map((f) => (
                      <li key={f.id} className="py-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setMobileContextOpen(false);
                            handleAskSoraAboutFinding(f);
                          }}
                          className="w-full min-h-[44px] text-left flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-[#18181B] dark:text-[#F1F0EA] truncate">
                              {f.target}
                            </div>
                            <div className="text-xs text-[#52525B] dark:text-[#9CA3AF] truncate">
                              {f.summary}
                            </div>
                          </div>
                          <ArrowUpRight className="w-4 h-4 text-[#A1A1AA] dark:text-[#64748B] shrink-0" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
