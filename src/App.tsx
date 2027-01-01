import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Brain,
  Check,
  ChevronDown,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Film,
  FolderOpen,
  Globe,
  Image as ImageIcon,
  Info,
  Layers,
  Lock,
  MessageCircle,
  Mic,
  MicOff,
  Moon,
  PanelRight,
  Paperclip,
  Phone,
  Plus,
  Presentation,
  RefreshCw,
  Scale,
  ShieldCheck,
  Square,
  Sun,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AboutSoraView } from './components/AboutSoraView';
import { AccessGate } from './components/AccessGate';
import { BABACAR_AVATAR_SRC, BabacarAvatar } from './components/BabacarAvatar';
import {
  AtelierCorners,
  ChatBackdrop,
  ChatDecorSwitcher,
  DECOR_TOKENS,
  DaySeparator,
  DuoBridgeOrnament,
  formatConversationDayLabel,
  loadSavedChatDecor,
  saveChatDecor,
  type ChatDecorTheme,
} from './components/ChatAtmosphere';
import { DuoAlbumModal } from './components/DuoAlbumModal';
import { PortraitFrame } from './components/PortraitFrame';
import {
  DUO_PORTRAITS,
  getTimeOfDayMood,
  loadDuoEffectsEnabled,
  loadFavoriteDuoPortraits,
  loadSelectedDuoPortrait,
  saveDuoEffectsEnabled,
  saveFavoriteDuoPortraits,
  saveSelectedDuoPortrait,
  type DuoLockSelection,
  type DuoPortraitId,
} from './components/DuoPortraitCatalog';
import {
  CodeProjectCard,
  PrototypeGalleryCard,
} from './components/CodeProjectCard';
import { CodeStudioPanel } from './components/CodeStudioPanel';
import {
  type EmailConnectSuccessInfo,
  EmailPublicFootprintCard,
  GmailConnectCard,
  GmailInboxCard,
  GmailPlatformsCard,
} from './components/GmailInventoryCards';
import {
  PhoneActivityCard,
  PhoneAnalysisCard,
  PhoneConnectCard,
  PhoneLocationShareCard,
} from './components/PhoneInventoryCards';
import {
  LinkCloneResultCard,
  LinkInventoryCard,
} from './components/LinkCloneCards';
import { DeviceInventoryChatCard } from './components/DeviceInventoryPanel';
import { EthicalHackingLessonCard } from './components/EthicalHackingCards';
import { SecurityAuditReportCard } from './components/SecurityAuditReportCard';
import { AssetCartographyCard } from './components/AssetCartographyCard';
import { VulnerabilityAssessmentCard } from './components/VulnerabilityAssessmentCard';
import { AcademicThesisCard } from './components/AcademicThesisCard';
import { MusicPerformanceCard } from './components/MusicPerformanceCard';
import { MeetMeetingCard } from './components/MeetMeetingCard';
import { MeetPanel } from './components/MeetPanel';
import { MemoryPanel } from './components/MemoryPanel';
import { OsintPanel } from './components/OsintPanel';
import { PanelBriefingCard } from './components/PanelBriefingCard';
import {
  AppLinkControlCard,
  SharedResourceCard,
  SharesPanel,
} from './components/SharesPanel';
import { SocialResultsGrid } from './components/SocialResultsGrid';
import { SoraAvatar } from './components/SoraAvatar';
import { VoiceStage } from './components/VoiceStage';
import { useSoraLiveAudio, type MeetingMode } from './hooks/useSoraLiveAudio';
import {
  getAuthHeaders,
  notifyAuthUnauthorized,
  onAuthUnauthorized,
  setAuthToken,
  setGithubSessionId,
} from './utils/authSession';
import { initGmailAuth } from './utils/gmailAuth';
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
  type CodeProject,
  type CommunicationMode,
  type DeviceInventoryPrompt,
  type DeviceInventorySnapshot,
  type EmailPublicFootprintResult,
  type EthicalHackingLesson,
  type GmailAuthPrompt,
  type GmailInboxInventoryResult,
  type GmailPlatformInventoryResult,
  type GroundingSource,
  type LinkCloneResult,
  type LinkInventoryResult,
  type MemoryMutationEvent,
  type OsintFinding,
  type PanelBriefing,
  type PhoneActivityReport,
  type PhoneBackupSessionInfo,
  type PhoneInspectionPrompt,
  type PhoneLocationShare,
  type PhoneNumberAnalysisResult,
  type PrototypeScreen,
  type SecurityAuditReport,
  type AssetCartographyResult,
  type VulnerabilityAssessmentResult,
  type AcademicThesisProject,
  type MeetChatCardPayload,
  type MusicPerformance,
  type SharedResource,
  type SocialMediaResult,
  type UnifiedAppLinkItem,
  type VoiceOption,
} from './types/sora';

type ActiveView =
  | 'conversation'
  | 'meet'
  | 'studio'
  | 'shares'
  | 'memory'
  | 'osint'
  | 'about';

type StarterIcon = 'chat' | 'presentation' | 'layers' | 'scale';

const DISCUSSION_TOPIC_SETS: Array<
  Array<{
    kicker: string;
    prompt: string;
    icon: StarterIcon;
  }>
> = [
  [
    {
      kicker: 'Accueil & discussion libre · Wolof',
      prompt:
        'Nanga def Sora ! Je suis content de te parler, propose-moi un sujet sympa pour qu’on discute et qu’on rigole un peu.',
      icon: 'chat',
    },
    {
      kicker: 'Actualité & société · Sénégal',
      prompt:
        'Quels sont les grands sujets d’actualité ou de société qui font réagir aujourd’hui au Sénégal et en Afrique ? Parlons-en ensemble.',
      icon: 'scale',
    },
    {
      kicker: 'Tech, IA & projets innovants',
      prompt:
        'Quelle idée de projet numérique ou d’application utile au quotidien à Dakar mériterait selon toi d’être lancée cette année ?',
      icon: 'layers',
    },
    {
      kicker: 'Panel & présentation multi-formats',
      prompt:
        'Anime-moi un panel passionnant sur l’avenir de l’intelligence artificielle en Afrique avec des ressources vérifiées et un dossier téléchargeable.',
      icon: 'presentation',
    },
  ],
  [
    {
      kicker: 'Détente, humour & anecdotes',
      prompt:
        'Sora, j’ai envie de me détendre un peu : raconte-moi une anecdote drôle ou lance un sujet léger pour sourire ensemble !',
      icon: 'chat',
    },
    {
      kicker: 'Débat d’idées · Gouvernance & Droit',
      prompt:
        'Parlons d’un sujet de droit ou de gouvernance au Sénégal : quels défis majeurs pour la protection des données personnelles et le numérique ?',
      icon: 'scale',
    },
    {
      kicker: 'Comparatif systèmes & architecture',
      prompt:
        'Compare les meilleures architectures et technologies actuelles pour concevoir une plateforme web et mobile solide et rapide.',
      icon: 'layers',
    },
    {
      kicker: 'Support de présentation clé en main',
      prompt:
        'Prépare-moi une présentation claire et structurée sur un sujet stratégique, avec lien public PDF, Word et PowerPoint.',
      icon: 'presentation',
    },
  ],
  [
    {
      kicker: 'Direction artistique · Image téléchargeable',
      prompt:
        'En tant que designeuse hors pair, crée-moi une image haute qualité téléchargeable : une architecture contemporaine dakaroise au coucher du soleil doré, baignée de lumière chaude et de végétation.',
      icon: 'layers',
    },
    {
      kicker: 'Studio motion · Vidéo téléchargeable',
      prompt:
        'Crée-moi une vidéo fluide et cinématique de 6 secondes d’un studio de design minimaliste et lumineux avec vue sur l’océan Atlantique.',
      icon: 'presentation',
    },
    {
      kicker: 'Audit de documents & archives ZIP',
      prompt:
        'Explique-moi comment partager mes fichiers Word, PowerPoint, PDF, Excel ou un dossier ZIP avec toi pour que tu les analyses en profondeur.',
      icon: 'chat',
    },
    {
      kicker: 'Identité visuelle & Design UI/UX',
      prompt:
        'Conçois-moi une direction artistique complète (palette, typographies, grille et composants clés) pour lancer une application premium.',
      icon: 'scale',
    },
  ],
];

const MODE_LABELS: Record<CommunicationMode, string> = {
  text: 'Écrit',
  voice: 'Vocal',
  mixed: 'Mixte',
};

const VIEW_LABELS: Record<ActiveView, string> = {
  conversation: 'Conversation',
  meet: 'Réunions Meet',
  studio: 'Studio Code',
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
  const [authGateState, setAuthGateState] = useState<
    'loading' | 'setup' | 'login' | 'unlocked'
  >('loading');
  const [activeView, setActiveView] = useState<ActiveView>('conversation');
  const [mode, setMode] = useState<CommunicationMode>('text');
  const [topicSetIndex, setTopicSetIndex] = useState<number>(0);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return window.localStorage.getItem('sora-theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [chatDecor, setChatDecor] = useState<ChatDecorTheme>(() => loadSavedChatDecor());
  const decorTokens = DECOR_TOKENS[chatDecor];
  const handleChatDecorChange = useCallback((next: ChatDecorTheme) => {
    setChatDecor(next);
    saveChatDecor(next);
  }, []);
  const [albumOpen, setAlbumOpen] = useState(false);
  const [selectedLockPortrait, setSelectedLockPortrait] = useState<DuoLockSelection>(() =>
    loadSelectedDuoPortrait()
  );
  const [favoritePortraits, setFavoritePortraits] = useState<DuoPortraitId[]>(() =>
    loadFavoriteDuoPortraits()
  );
  const [duoEffectsEnabled, setDuoEffectsEnabled] = useState<boolean>(() =>
    loadDuoEffectsEnabled()
  );
  const [welcomePortraitIdx, setWelcomePortraitIdx] = useState(0);
  const timeMood = useMemo(() => getTimeOfDayMood(), []);
  const handleSelectLockPortrait = useCallback((next: DuoLockSelection) => {
    setSelectedLockPortrait(next);
    saveSelectedDuoPortrait(next);
  }, []);
  const handleToggleFavoritePortrait = useCallback((id: DuoPortraitId) => {
    setFavoritePortraits((prev) => {
      const next = prev.includes(id)
        ? prev.filter((item) => item !== id)
        : [...prev, id];
      saveFavoriteDuoPortraits(next);
      return next;
    });
  }, []);
  const handleToggleDuoEffects = useCallback(() => {
    setDuoEffectsEnabled((prev) => {
      const next = !prev;
      saveDuoEffectsEnabled(next);
      return next;
    });
  }, []);
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadSavedMessages());
  useEffect(() => {
    if (
      activeView !== 'conversation' ||
      messages.length > 0 ||
      authGateState !== 'unlocked'
    ) {
      return;
    }
    const id = window.setInterval(() => {
      setWelcomePortraitIdx((prev) => (prev + 1) % DUO_PORTRAITS.length);
    }, 15000);
    return () => window.clearInterval(id);
  }, [activeView, messages.length, authGateState]);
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
  const [deviceInventory, setDeviceInventory] =
    useState<DeviceInventorySnapshot | null>(null);
  const [shares, setShares] = useState<SharedResource[]>([]);
  const [codeProjects, setCodeProjects] = useState<CodeProject[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    null
  );
  const [studioInitialStage, setStudioInitialStage] = useState<
    'prototype' | 'code' | 'deploy'
  >('prototype');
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
  const scrollAreaRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const chatFileInputRef = useRef<HTMLInputElement | null>(null);
  const liveUserMsgIdRef = useRef<string | null>(null);
  const liveSoraMsgIdRef = useRef<string | null>(null);
  const pendingLiveSourcesRef = useRef<GroundingSource[]>([]);
  const pendingLiveSocialResultsRef = useRef<SocialMediaResult[]>([]);
  const pendingLiveSharesRef = useRef<SharedResource[]>([]);
  const pendingLiveAppLinksRef = useRef<UnifiedAppLinkItem[]>([]);
  const pendingLivePanelRef = useRef<PanelBriefing | null>(null);
  const pendingLiveCodeProjectsRef = useRef<CodeProject[]>([]);
  const pendingLivePrototypesRef = useRef<PrototypeScreen[] | null>(null);
  const pendingLiveGmailPlatformsRef =
    useRef<GmailPlatformInventoryResult | null>(null);
  const pendingLiveGmailInboxRef = useRef<GmailInboxInventoryResult | null>(
    null
  );
  const pendingLiveGmailAuthPromptRef = useRef<GmailAuthPrompt | null>(null);
  const pendingLiveEmailPublicFootprintRef =
    useRef<EmailPublicFootprintResult | null>(null);
  const pendingLivePhoneAnalysisRef =
    useRef<PhoneNumberAnalysisResult | null>(null);
  const pendingLivePhoneActivityRef = useRef<PhoneActivityReport | null>(null);
  const pendingLivePhoneAuthPromptRef = useRef<PhoneInspectionPrompt | null>(
    null
  );
  const pendingLivePhoneLocationShareRef = useRef<PhoneLocationShare | null>(
    null
  );
  const pendingLiveLinkInventoryRef = useRef<LinkInventoryResult | null>(null);
  const pendingLiveLinkCloneRef = useRef<LinkCloneResult | null>(null);
  const pendingLiveDeviceInventoryPromptRef =
    useRef<DeviceInventoryPrompt | null>(null);
  const pendingLiveEthicalLessonRef = useRef<EthicalHackingLesson | null>(null);
  const pendingLiveSecurityReportRef = useRef<SecurityAuditReport | null>(null);
  const pendingLiveCartographyRef = useRef<AssetCartographyResult | null>(null);
  const pendingLiveVulnRef = useRef<VulnerabilityAssessmentResult | null>(null);
  const pendingLiveThesisRef = useRef<AcademicThesisProject | null>(null);
  const pendingLiveMusicRef = useRef<MusicPerformance | null>(null);
  const pendingLiveMeetCardRef = useRef<MeetChatCardPayload | null>(null);
  const [cloningLinkMsgId, setCloningLinkMsgId] = useState<string | null>(null);
  const [linkCloneErrorByMsgId, setLinkCloneErrorByMsgId] = useState<
    Record<string, string>
  >({});
  const [togglingChatLinkId, setTogglingChatLinkId] = useState<string | null>(null);
  const [loadingMoreInboxMsgId, setLoadingMoreInboxMsgId] = useState<
    string | null
  >(null);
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

  const refreshAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/status', {
        headers: getAuthHeaders(),
        cache: 'no-store',
      });
      if (!res.ok) {
        setAuthGateState('login');
        return;
      }
      const data = (await res.json()) as {
        hasPassword?: boolean;
        authenticated?: boolean;
      };
      if (data.authenticated) {
        setAuthGateState('unlocked');
      } else if (data.hasPassword) {
        setAuthToken(null);
        setAuthGateState('login');
      } else {
        setAuthToken(null);
        setAuthGateState('setup');
      }
    } catch {
      setAuthGateState('login');
    }
  }, []);

  useEffect(() => {
    void refreshAuthStatus();
    return onAuthUnauthorized(() => {
      setAuthGateState('login');
    });
  }, [refreshAuthStatus]);

  useEffect(() => initGmailAuth(), []);

  useEffect(() => {
    if (authGateState !== 'unlocked') return;
    let cancelled = false;
    fetch('/api/voices', { headers: getAuthHeaders() })
      .then((res) => {
        if (res.status === 401) {
          notifyAuthUnauthorized();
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
    fetch('/api/shares', { headers: getAuthHeaders() })
      .then((res) => {
        if (res.status === 401) {
          notifyAuthUnauthorized();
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
    fetch('/api/studio/projects', { headers: getAuthHeaders() })
      .then((res) => {
        if (res.status === 401) {
          notifyAuthUnauthorized();
          return null;
        }
        return res.ok ? res.json() : null;
      })
      .then((data: { projects?: CodeProject[] } | null) => {
        if (!cancelled && Array.isArray(data?.projects)) {
          setCodeProjects(data.projects);
          if (data.projects.length > 0) {
            setSelectedProjectId((prev) => prev ?? data.projects![0].id);
          }
        }
      })
      .catch(() => {});
    fetch('/api/github/status', {
      headers: getAuthHeaders(),
      credentials: 'include',
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { connected?: boolean; githubSessionId?: string | null } | null) => {
        if (cancelled || !data) return;
        if (data.githubSessionId) {
          setGithubSessionId(data.githubSessionId);
        } else if (!data.connected) {
          setGithubSessionId(null);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [authGateState]);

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
          const pendingAppLinks =
            pendingLiveAppLinksRef.current.length > 0
              ? [...pendingLiveAppLinksRef.current]
              : undefined;
          pendingLiveAppLinksRef.current = [];
          const pendingPanel = pendingLivePanelRef.current ?? undefined;
          pendingLivePanelRef.current = null;
          const pendingCodeProjects =
            pendingLiveCodeProjectsRef.current.length > 0
              ? [...pendingLiveCodeProjectsRef.current]
              : undefined;
          pendingLiveCodeProjectsRef.current = [];
          const pendingPrototypes =
            pendingLivePrototypesRef.current ?? undefined;
          pendingLivePrototypesRef.current = null;
          const pendingGmailPlatforms =
            pendingLiveGmailPlatformsRef.current ?? undefined;
          pendingLiveGmailPlatformsRef.current = null;
          const pendingGmailInbox =
            pendingLiveGmailInboxRef.current ?? undefined;
          pendingLiveGmailInboxRef.current = null;
          const pendingGmailAuthPrompt =
            pendingLiveGmailAuthPromptRef.current ?? undefined;
          pendingLiveGmailAuthPromptRef.current = null;
          const pendingEmailPublicFootprint =
            pendingLiveEmailPublicFootprintRef.current ?? undefined;
          pendingLiveEmailPublicFootprintRef.current = null;
          const pendingPhoneAnalysis =
            pendingLivePhoneAnalysisRef.current ?? undefined;
          pendingLivePhoneAnalysisRef.current = null;
          const pendingPhoneActivity =
            pendingLivePhoneActivityRef.current ?? undefined;
          pendingLivePhoneActivityRef.current = null;
          const pendingPhoneAuthPrompt =
            pendingLivePhoneAuthPromptRef.current ?? undefined;
          pendingLivePhoneAuthPromptRef.current = null;
          const pendingPhoneLocationShare =
            pendingLivePhoneLocationShareRef.current ?? undefined;
          pendingLivePhoneLocationShareRef.current = null;
          const pendingLinkInventory =
            pendingLiveLinkInventoryRef.current ?? undefined;
          pendingLiveLinkInventoryRef.current = null;
          const pendingLinkClone =
            pendingLiveLinkCloneRef.current ?? undefined;
          pendingLiveLinkCloneRef.current = null;
          const pendingDeviceInventoryPrompt =
            pendingLiveDeviceInventoryPromptRef.current ?? undefined;
          pendingLiveDeviceInventoryPromptRef.current = null;
          const pendingEthicalLesson =
            pendingLiveEthicalLessonRef.current ?? undefined;
          pendingLiveEthicalLessonRef.current = null;
          const pendingSecurityReport =
            pendingLiveSecurityReportRef.current ?? undefined;
          pendingLiveSecurityReportRef.current = null;
          const pendingCartography =
            pendingLiveCartographyRef.current ?? undefined;
          pendingLiveCartographyRef.current = null;
          const pendingVuln = pendingLiveVulnRef.current ?? undefined;
          pendingLiveVulnRef.current = null;
          const pendingThesis = pendingLiveThesisRef.current ?? undefined;
          pendingLiveThesisRef.current = null;
          const pendingMusic = pendingLiveMusicRef.current ?? undefined;
          pendingLiveMusicRef.current = null;
          const pendingMeetCard = pendingLiveMeetCardRef.current ?? undefined;
          pendingLiveMeetCardRef.current = null;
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
              appLinks: pendingAppLinks,
              panelBriefing: pendingPanel,
              codeProject: pendingCodeProjects?.[0],
              codeProjects: pendingCodeProjects,
              prototypeScreens: pendingPrototypes,
              gmailPlatforms: pendingGmailPlatforms,
              gmailInbox: pendingGmailInbox,
              gmailAuthPrompt: pendingGmailAuthPrompt,
              emailPublicFootprint: pendingEmailPublicFootprint,
              phoneAnalysis: pendingPhoneAnalysis,
              phoneActivity: pendingPhoneActivity,
              phoneAuthPrompt: pendingPhoneAuthPrompt,
              phoneLocationShare: pendingPhoneLocationShare,
              linkInventory: pendingLinkInventory,
              linkClone: pendingLinkClone,
              deviceInventoryPrompt: pendingDeviceInventoryPrompt,
              ethicalHackingLesson: pendingEthicalLesson,
              securityAuditReport: pendingSecurityReport,
              assetCartography: pendingCartography,
              vulnerabilityAssessment: pendingVuln,
              academicThesis: pendingThesis,
              musicPerformance: pendingMusic,
              meetCard: pendingMeetCard,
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

  const handleLiveAppLinksUpdated = useCallback(
    (incomingLinks: UnifiedAppLinkItem[]) => {
      if (!incomingLinks.length) return;
      const mergeLinks = (existing: UnifiedAppLinkItem[]) => {
        const next = [...existing];
        for (const item of incomingLinks) {
          const idx = next.findIndex((l) => l.id === item.id);
          if (idx >= 0) {
            next[idx] = item;
          } else {
            next.push(item);
          }
        }
        return next;
      };
      const currentId = liveSoraMsgIdRef.current;
      if (currentId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === currentId
              ? { ...m, appLinks: mergeLinks(m.appLinks ?? []) }
              : m
          )
        );
        return;
      }
      pendingLiveAppLinksRef.current = mergeLinks(
        pendingLiveAppLinksRef.current
      );
    },
    []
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

  const upsertCodeProject = useCallback((project: CodeProject) => {
    setCodeProjects((prev) => {
      const idx = prev.findIndex((p) => p.id === project.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = project;
        return next;
      }
      return [project, ...prev];
    });
    setSelectedProjectId((prev) => prev ?? project.id);
    setMessages((prev) =>
      prev.map((m) => {
        const hasSingle = m.codeProject?.id === project.id;
        const hasInList = m.codeProjects?.some((p) => p.id === project.id);
        if (!hasSingle && !hasInList) return m;
        return {
          ...m,
          codeProject: hasSingle ? project : m.codeProject,
          codeProjects: hasInList
            ? m.codeProjects?.map((p) => (p.id === project.id ? project : p))
            : m.codeProjects,
        };
      })
    );
  }, []);

  const refreshCodeProjects = useCallback(async () => {
    try {
      const res = await fetch('/api/studio/projects', {
        headers: getAuthHeaders(),
        cache: 'no-store',
      });
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as { projects?: CodeProject[] };
      if (Array.isArray(data.projects)) {
        setCodeProjects(data.projects);
      }
    } catch {
      // ignore
    }
  }, []);

  const openProjectInStudio = useCallback(
    (
      project: CodeProject,
      initialStage: 'prototype' | 'code' | 'deploy' = 'code'
    ) => {
      setCodeProjects((prev) => {
        const existing = prev.find((p) => p.id === project.id);
        if (existing) return prev;
        return [project, ...prev];
      });
      setSelectedProjectId(project.id);
      setStudioInitialStage(initialStage);
      setActiveView('studio');
      setMobileNavOpen(false);
      setMobileContextOpen(false);
      // Ensure full file contents are hydrated from server
      fetch(`/api/studio/projects/${encodeURIComponent(project.id)}`, {
        headers: getAuthHeaders(),
        cache: 'no-store',
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { project?: CodeProject } | null) => {
          if (data?.project) {
            upsertCodeProject(data.project);
          }
        })
        .catch(() => {});
    },
    [upsertCodeProject]
  );

  const handleLiveCodeProjectCreated = useCallback(
    (project: CodeProject) => {
      upsertCodeProject(project);
      const currentId = liveSoraMsgIdRef.current;
      if (currentId) {
        setMessages((prev) =>
          prev.map((m) => {
            if (m.id !== currentId) return m;
            const existing =
              m.codeProjects && m.codeProjects.length > 0
                ? [...m.codeProjects]
                : m.codeProject
                ? [m.codeProject]
                : [];
            const idx = existing.findIndex((p) => p.id === project.id);
            if (idx >= 0) {
              existing[idx] = project;
            } else {
              existing.push(project);
            }
            return {
              ...m,
              codeProject: existing[0],
              codeProjects: existing,
            };
          })
        );
        return;
      }
      const pending = pendingLiveCodeProjectsRef.current;
      const idx = pending.findIndex((p) => p.id === project.id);
      if (idx >= 0) {
        pending[idx] = project;
      } else {
        pending.push(project);
      }
    },
    [upsertCodeProject]
  );

  const handleLivePrototypesCreated = useCallback(
    (screens: PrototypeScreen[]) => {
      const currentId = liveSoraMsgIdRef.current;
      if (currentId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === currentId ? { ...m, prototypeScreens: screens } : m
          )
        );
        return;
      }
      pendingLivePrototypesRef.current = screens;
    },
    []
  );

  const handleLiveGmailPlatforms = useCallback(
    (result: GmailPlatformInventoryResult) => {
      const currentId = liveSoraMsgIdRef.current;
      if (currentId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === currentId
              ? { ...m, gmailPlatforms: result, gmailAuthPrompt: undefined }
              : m
          )
        );
        return;
      }
      pendingLiveGmailPlatformsRef.current = result;
      pendingLiveGmailAuthPromptRef.current = null;
    },
    []
  );

  const handleLiveGmailInbox = useCallback(
    (result: GmailInboxInventoryResult) => {
      const currentId = liveSoraMsgIdRef.current;
      if (currentId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === currentId
              ? { ...m, gmailInbox: result, gmailAuthPrompt: undefined }
              : m
          )
        );
        return;
      }
      pendingLiveGmailInboxRef.current = result;
      pendingLiveGmailAuthPromptRef.current = null;
    },
    []
  );

  const handleLiveGmailAuthNeeded = useCallback((prompt: GmailAuthPrompt) => {
    const currentId = liveSoraMsgIdRef.current;
    if (currentId) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === currentId ? { ...m, gmailAuthPrompt: prompt } : m
        )
      );
      return;
    }
    pendingLiveGmailAuthPromptRef.current = prompt;
  }, []);

  const handleLiveEmailPublicFootprint = useCallback(
    (result: EmailPublicFootprintResult) => {
      const currentId = liveSoraMsgIdRef.current;
      if (currentId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === currentId ? { ...m, emailPublicFootprint: result } : m
          )
        );
        return;
      }
      pendingLiveEmailPublicFootprintRef.current = result;
    },
    []
  );

  const handleLivePhoneAnalysis = useCallback(
    (result: PhoneNumberAnalysisResult) => {
      const currentId = liveSoraMsgIdRef.current;
      if (currentId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === currentId ? { ...m, phoneAnalysis: result } : m
          )
        );
        return;
      }
      pendingLivePhoneAnalysisRef.current = result;
    },
    []
  );

  const handleLivePhoneActivity = useCallback((result: PhoneActivityReport) => {
    const currentId = liveSoraMsgIdRef.current;
    if (currentId) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === currentId
            ? { ...m, phoneActivity: result, phoneAuthPrompt: undefined }
            : m
        )
      );
      return;
    }
    pendingLivePhoneActivityRef.current = result;
    pendingLivePhoneAuthPromptRef.current = null;
  }, []);

  const handleLivePhoneAuthNeeded = useCallback(
    (prompt: PhoneInspectionPrompt) => {
      const currentId = liveSoraMsgIdRef.current;
      if (currentId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === currentId ? { ...m, phoneAuthPrompt: prompt } : m
          )
        );
        return;
      }
      pendingLivePhoneAuthPromptRef.current = prompt;
    },
    []
  );

  const handleLivePhoneLocationShare = useCallback(
    (share: PhoneLocationShare) => {
      const currentId = liveSoraMsgIdRef.current;
      if (currentId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === currentId ? { ...m, phoneLocationShare: share } : m
          )
        );
        return;
      }
      pendingLivePhoneLocationShareRef.current = share;
    },
    []
  );

  const handleLiveLinkInventory = useCallback((result: LinkInventoryResult) => {
    const currentId = liveSoraMsgIdRef.current;
    if (currentId) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === currentId
            ? { ...m, linkInventory: result, linkClone: undefined }
            : m
        )
      );
      return;
    }
    pendingLiveLinkInventoryRef.current = result;
    pendingLiveLinkCloneRef.current = null;
  }, []);

  const handleLiveLinkClone = useCallback((result: LinkCloneResult) => {
    const currentId = liveSoraMsgIdRef.current;
    if (currentId) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === currentId ? { ...m, linkClone: result } : m
        )
      );
      return;
    }
    pendingLiveLinkCloneRef.current = result;
  }, []);

  const handleLiveDeviceInventoryPrompt = useCallback(
    (prompt: DeviceInventoryPrompt) => {
      const currentId = liveSoraMsgIdRef.current;
      if (currentId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === currentId ? { ...m, deviceInventoryPrompt: prompt } : m
          )
        );
        return;
      }
      pendingLiveDeviceInventoryPromptRef.current = prompt;
    },
    []
  );

  const handleLiveEthicalHackingLesson = useCallback(
    (lesson: EthicalHackingLesson) => {
      const currentId = liveSoraMsgIdRef.current;
      if (currentId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === currentId ? { ...m, ethicalHackingLesson: lesson } : m
          )
        );
        return;
      }
      pendingLiveEthicalLessonRef.current = lesson;
    },
    []
  );

  const handleLiveSecurityAuditReport = useCallback(
    (report: SecurityAuditReport) => {
      const currentId = liveSoraMsgIdRef.current;
      if (currentId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === currentId ? { ...m, securityAuditReport: report } : m
          )
        );
        return;
      }
      pendingLiveSecurityReportRef.current = report;
    },
    []
  );

  const handleLiveAssetCartography = useCallback(
    (cartography: AssetCartographyResult) => {
      const currentId = liveSoraMsgIdRef.current;
      if (currentId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === currentId ? { ...m, assetCartography: cartography } : m
          )
        );
        return;
      }
      pendingLiveCartographyRef.current = cartography;
    },
    []
  );

  const handleLiveVulnAssessment = useCallback(
    (assessment: VulnerabilityAssessmentResult) => {
      const currentId = liveSoraMsgIdRef.current;
      if (currentId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === currentId
              ? { ...m, vulnerabilityAssessment: assessment }
              : m
          )
        );
        return;
      }
      pendingLiveVulnRef.current = assessment;
    },
    []
  );

  const handleLiveAcademicThesis = useCallback(
    (thesis: AcademicThesisProject) => {
      const currentId = liveSoraMsgIdRef.current;
      if (currentId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === currentId ? { ...m, academicThesis: thesis } : m
          )
        );
        return;
      }
      pendingLiveThesisRef.current = thesis;
    },
    []
  );

  const handleLiveMusicPerformance = useCallback(
    (performance: MusicPerformance) => {
      const currentId = liveSoraMsgIdRef.current;
      if (currentId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === currentId ? { ...m, musicPerformance: performance } : m
          )
        );
        return;
      }
      pendingLiveMusicRef.current = performance;
    },
    []
  );

  const handleLiveMeetCard = useCallback((card: MeetChatCardPayload) => {
    const currentId = liveSoraMsgIdRef.current;
    if (currentId) {
      setMessages((prev) =>
        prev.map((m) => (m.id === currentId ? { ...m, meetCard: card } : m))
      );
      return;
    }
    pendingLiveMeetCardRef.current = card;
  }, []);

  const recentHistory = useMemo(
    () =>
      messages
        .filter((m) => !m.isStreaming && m.text.trim().length > 0)
        .slice(-10)
        .map((m) => ({ role: m.role, text: m.text })),
    [messages]
  );

  const [meetingMode, setMeetingMode] = useState<MeetingMode>('duet');
  const [meetingParticipants, setMeetingParticipants] = useState<string[]>([]);
  const [meetingTitle, setMeetingTitle] = useState<string>('');

  const liveAudio = useSoraLiveAudio({
    voiceName: selectedVoice,
    mode,
    meetingMode,
    meetingParticipants,
    meetingTitle,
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
    onAppLinksUpdated: handleLiveAppLinksUpdated,
    onPanelCreated: handleLivePanelCreated,
    onCodeProjectCreated: handleLiveCodeProjectCreated,
    onPrototypesCreated: handleLivePrototypesCreated,
    onGmailPlatforms: handleLiveGmailPlatforms,
    onGmailInbox: handleLiveGmailInbox,
    onGmailAuthNeeded: handleLiveGmailAuthNeeded,
    onEmailPublicFootprint: handleLiveEmailPublicFootprint,
    onPhoneAnalysis: handleLivePhoneAnalysis,
    onPhoneActivity: handleLivePhoneActivity,
    onPhoneAuthNeeded: handleLivePhoneAuthNeeded,
    onPhoneLocationShare: handleLivePhoneLocationShare,
    onLinkInventory: handleLiveLinkInventory,
    onLinkClone: handleLiveLinkClone,
    onDeviceInventoryPrompt: handleLiveDeviceInventoryPrompt,
    onEthicalHackingLesson: handleLiveEthicalHackingLesson,
    onSecurityAuditReport: handleLiveSecurityAuditReport,
    onAssetCartography: handleLiveAssetCartography,
    onVulnerabilityAssessment: handleLiveVulnAssessment,
    onAcademicThesis: handleLiveAcademicThesis,
    onMusicPerformance: handleLiveMusicPerformance,
    onMeetCard: handleLiveMeetCard,
  });

  const syncedLiveContextKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (liveAudio.connectionState !== 'connected') {
      syncedLiveContextKeyRef.current = null;
      return;
    }
    const nextKey = JSON.stringify({
      memoryEnabled,
      mode,
      memories: memories.map((m) => `${m.id}:${m.content}`),
    });
    // Initial connect already sent full init payload; only sync on genuine mid-call changes
    if (syncedLiveContextKeyRef.current === null) {
      syncedLiveContextKeyRef.current = nextKey;
      return;
    }
    if (syncedLiveContextKeyRef.current !== nextKey) {
      syncedLiveContextKeyRef.current = nextKey;
      liveAudio.syncContext(memoryEnabled, memories, mode);
    }
  }, [
    memoryEnabled,
    memories,
    mode,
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
    (_voiceId: string) => {
      liveAudio.stopPlayback();
      void tts.speak(
        'voice-preview',
        'Ahaha, bonjour Babacar ! C’est Sora. Je suis ravie de te retrouver. Prends ton temps, je t’écoute et on peut discuter du sujet qui te fait plaisir.',
        'fr-fr-csagent-3'
      );
    },
    [tts, liveAudio]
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
          notifyAuthUnauthorized();
          return created;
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

  const handleSendDeviceFilesToSora = async (
    files: File[],
    promptHint?: string
  ) => {
    if (files.length === 0) return;
    const uploaded = await uploadFilesToShares(files.slice(0, 4));
    if (uploaded.length > 0) {
      setPendingAttachments((prev) => [...prev, ...uploaded].slice(0, 4));
      if (promptHint && !inputText.trim()) {
        setInputText(promptHint);
      }
      setActiveView('conversation');
      if (mode === 'voice') {
        setMode('mixed');
      }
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
        notifyAuthUnauthorized();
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

  const handleToggleChatAppLink = async (item: UnifiedAppLinkItem) => {
    setTogglingChatLinkId(item.id);
    try {
      if (item.source === 'share') {
        const updated = await handleUpdateShareLink(item.id, {
          isPublic: !item.enabled,
        });
        if (updated) {
          setMessages((prev) =>
            prev.map((m) =>
              m.appLinks?.some((l) => l.id === item.id)
                ? {
                    ...m,
                    appLinks: m.appLinks.map((l) =>
                      l.id === item.id
                        ? {
                            ...l,
                            enabled: updated.isPublic,
                            publicUrl: updated.publicUrl,
                            label: updated.title,
                            disabledReason: updated.isPublic
                              ? undefined
                              : l.disabledReason,
                            updatedAt: updated.updatedAt,
                          }
                        : l
                    ),
                  }
                : m
            )
          );
        }
        return;
      }

      const res = await fetch(`/api/app-links/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          target: item.targetUrl || item.id,
          enabled: !item.enabled,
          label: item.label,
        }),
      });
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        link?: {
          id: string;
          enabled: boolean;
          disabledReason?: string;
          updatedAt: number;
        };
        links?: UnifiedAppLinkItem[];
      };
      if (!res.ok) return;

      const updatedFromList = data.links?.find((l) => l.id === item.id);
      const nextEnabled =
        updatedFromList?.enabled ?? data.link?.enabled ?? !item.enabled;
      const nextReason =
        updatedFromList?.disabledReason ??
        (nextEnabled ? undefined : data.link?.disabledReason);
      const nextUpdatedAt =
        updatedFromList?.updatedAt ?? data.link?.updatedAt ?? Date.now();

      setMessages((prev) =>
        prev.map((m) =>
          m.appLinks?.some((l) => l.id === item.id)
            ? {
                ...m,
                appLinks: m.appLinks.map((l) =>
                  l.id === item.id
                    ? {
                        ...l,
                        enabled: nextEnabled,
                        disabledReason: nextReason,
                        updatedAt: nextUpdatedAt,
                      }
                    : l
                ),
              }
            : m
        )
      );
    } finally {
      setTogglingChatLinkId(null);
    }
  };

  const handleDeleteShare = async (id: string) => {
    try {
      const res = await fetch(`/api/shares/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      if (res.ok) {
        setShares((prev) => prev.filter((s) => s.id !== id));
      }
    } catch {
      // ignore delete errors
    }
  };

  const handleGmailConnectFromPrompt = async (
    msgId: string,
    info: EmailConnectSuccessInfo,
    prompt: GmailAuthPrompt
  ) => {
    const targetEmail = prompt.requestedEmail ?? info.email;
    const isInbox = prompt.pendingAction === 'inbox';
    const endpoint = isInbox ? '/api/email/inbox' : '/api/email/platforms';
    const payload = isInbox
      ? {
          email: targetEmail,
          query: prompt.pendingQuery,
          maxResults: 50,
          explicitConfirmed: true,
        }
      : { email: targetEmail };

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });

    const data = (await res.json().catch(() => ({}))) as {
      result?: GmailPlatformInventoryResult | GmailInboxInventoryResult;
      error?: string;
      reason?: GmailAuthPrompt['reason'];
      requestedEmail?: string;
      connectedEmail?: string;
      providerKind?: GmailAuthPrompt['providerKind'];
      providerLabel?: string;
      suggestedImapHost?: string;
      suggestedImapPort?: number;
      supportsGoogleOAuth?: boolean;
      supportsMicrosoftOAuth?: boolean;
      microsoftOAuthConfigured?: boolean;
      supportsArchiveImport?: boolean;
      supportsJmapToken?: boolean;
      supportsImap?: boolean;
      appPasswordHint?: string;
    };

    if (res.status === 401) {
      if (data.reason) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msgId
              ? {
                  ...m,
                  gmailAuthPrompt: {
                    reason: data.reason!,
                    requestedEmail: data.requestedEmail ?? targetEmail,
                    connectedEmail:
                      data.connectedEmail ??
                      (info.kind === 'gmail' ? info.email : undefined),
                    message:
                      data.error ||
                      'Veuillez vous connecter avec le compte e-mail correspondant.',
                    pendingAction: prompt.pendingAction,
                    pendingQuery: prompt.pendingQuery,
                    providerKind: data.providerKind ?? prompt.providerKind,
                    providerLabel: data.providerLabel ?? prompt.providerLabel,
                    suggestedImapHost:
                      data.suggestedImapHost ?? prompt.suggestedImapHost,
                    suggestedImapPort:
                      data.suggestedImapPort ?? prompt.suggestedImapPort,
                    supportsGoogleOAuth:
                      data.supportsGoogleOAuth ?? prompt.supportsGoogleOAuth,
                    supportsMicrosoftOAuth:
                      data.supportsMicrosoftOAuth ??
                      prompt.supportsMicrosoftOAuth,
                    microsoftOAuthConfigured:
                      data.microsoftOAuthConfigured ??
                      prompt.microsoftOAuthConfigured,
                    supportsArchiveImport:
                      data.supportsArchiveImport ??
                      prompt.supportsArchiveImport,
                    supportsJmapToken:
                      data.supportsJmapToken ?? prompt.supportsJmapToken,
                    supportsImap: data.supportsImap ?? prompt.supportsImap,
                    appPasswordHint:
                      data.appPasswordHint ?? prompt.appPasswordHint,
                  },
                }
              : m
          )
        );
        return;
      }
      notifyAuthUnauthorized();
      return;
    }

    if (!res.ok || !data.result) {
      throw new Error(
        data.error || 'Impossible de lancer l’inventaire pour cette adresse.'
      );
    }

    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== msgId) return m;
        if (isInbox) {
          return {
            ...m,
            gmailAuthPrompt: undefined,
            gmailInbox: data.result as GmailInboxInventoryResult,
          };
        }
        return {
          ...m,
          gmailAuthPrompt: undefined,
          gmailPlatforms: data.result as GmailPlatformInventoryResult,
        };
      })
    );
  };

  const handleLoadMoreInboxInChat = async (
    msgId: string,
    inbox: GmailInboxInventoryResult,
    nextPageToken: string
  ) => {
    setLoadingMoreInboxMsgId(msgId);
    try {
      const res = await fetch('/api/email/inbox', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          email: inbox.verifiedEmail,
          query: inbox.query,
          maxResults: 50,
          pageToken: nextPageToken,
          explicitConfirmed: true,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        result?: GmailInboxInventoryResult;
        error?: string;
        reason?: GmailAuthPrompt['reason'];
        requestedEmail?: string;
        connectedEmail?: string;
        providerKind?: GmailAuthPrompt['providerKind'];
        providerLabel?: string;
        suggestedImapHost?: string;
        suggestedImapPort?: number;
        supportsGoogleOAuth?: boolean;
        supportsMicrosoftOAuth?: boolean;
        microsoftOAuthConfigured?: boolean;
        supportsArchiveImport?: boolean;
        supportsJmapToken?: boolean;
        supportsImap?: boolean;
        appPasswordHint?: string;
      };
      if (res.status === 401) {
        if (data.reason) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === msgId
                ? {
                    ...m,
                    gmailAuthPrompt: {
                      reason: data.reason!,
                      requestedEmail:
                        data.requestedEmail ?? inbox.verifiedEmail,
                      connectedEmail: data.connectedEmail,
                      message:
                        data.error ||
                        'Session expirée. Reconnectez-vous en lecture seule.',
                      pendingAction: 'inbox',
                      pendingQuery: inbox.query,
                      providerKind: data.providerKind ?? inbox.providerKind,
                      providerLabel: data.providerLabel ?? inbox.providerLabel,
                      suggestedImapHost: data.suggestedImapHost,
                      suggestedImapPort: data.suggestedImapPort,
                      supportsGoogleOAuth: data.supportsGoogleOAuth,
                      supportsMicrosoftOAuth: data.supportsMicrosoftOAuth,
                      microsoftOAuthConfigured: data.microsoftOAuthConfigured,
                      supportsArchiveImport: data.supportsArchiveImport,
                      supportsJmapToken: data.supportsJmapToken,
                      supportsImap: data.supportsImap,
                      appPasswordHint: data.appPasswordHint,
                    },
                  }
                : m
            )
          );
          return;
        }
        notifyAuthUnauthorized();
        return;
      }
      if (!res.ok || !data.result) {
        setChatError(
          data.error || 'Impossible de charger les messages suivants.'
        );
        return;
      }
      const nextPage = data.result;
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== msgId || !m.gmailInbox) return m;
          const existingIds = new Set(m.gmailInbox.messages.map((x) => x.id));
          const merged = [
            ...m.gmailInbox.messages,
            ...nextPage.messages.filter((x) => !existingIds.has(x.id)),
          ];
          return {
            ...m,
            gmailInbox: {
              ...nextPage,
              messages: merged,
              scannedCount: merged.length,
            },
          };
        })
      );
    } finally {
      setLoadingMoreInboxMsgId(null);
    }
  };

  const handlePhoneConnectFromPrompt = async (
    msgId: string,
    session: PhoneBackupSessionInfo,
    prompt: PhoneInspectionPrompt
  ) => {
    const res = await fetch('/api/phone/activity', {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        sessionId: session.sessionId,
        filterNumber: prompt.phoneNumber || undefined,
        category: 'all',
        explicitConfirmed: true,
      }),
    });
    if (res.status === 401) {
      const errData = (await res.json().catch(() => ({}))) as {
        error?: string;
        reason?: string;
      };
      if (!errData.reason) {
        notifyAuthUnauthorized();
        return;
      }
      throw new Error(errData.error || 'Autorisation requise.');
    }
    const data = (await res.json().catch(() => ({}))) as {
      report?: PhoneActivityReport;
      error?: string;
    };
    if (!res.ok || !data.report) {
      throw new Error(
        data.error || 'Impossible de charger les journaux téléphoniques.'
      );
    }
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId
          ? {
              ...m,
              phoneAuthPrompt: undefined,
              phoneActivity: data.report,
              phoneAnalysis: m.phoneAnalysis ?? prompt.publicAnalysis,
            }
          : m
      )
    );
  };

  const handleCloneLinkFromCard = async (
    msgId: string,
    options: {
      inventoryId: string;
      selectedItemIds: string[];
      customName?: string;
    }
  ) => {
    setCloningLinkMsgId(msgId);
    setLinkCloneErrorByMsgId((prev) => {
      const next = { ...prev };
      delete next[msgId];
      return next;
    });
    try {
      const res = await fetch('/api/link/clone', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          inventoryId: options.inventoryId,
          explicitConfirmed: true,
          selectedItemIds: options.selectedItemIds,
          customName: options.customName,
        }),
      });
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        result?: LinkCloneResult;
        error?: string;
      };
      if (!res.ok || !data.result) {
        setLinkCloneErrorByMsgId((prev) => ({
          ...prev,
          [msgId]: data.error || 'Impossible de cloner le contenu sélectionné.',
        }));
        return;
      }
      const cloned = data.result;
      if (cloned.share) upsertShare(cloned.share);
      if (cloned.codeProject) upsertCodeProject(cloned.codeProject);
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, linkClone: cloned } : m))
      );
    } catch (err) {
      setLinkCloneErrorByMsgId((prev) => ({
        ...prev,
        [msgId]:
          err instanceof Error
            ? err.message
            : 'Erreur lors du clonage du lien.',
      }));
    } finally {
      setCloningLinkMsgId((prev) => (prev === msgId ? null : prev));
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
    const turnAppLinks: UnifiedAppLinkItem[] = [];
    let turnSources: GroundingSource[] = [];
    let turnSocialResults: SocialMediaResult[] = [];
    let turnSearchQueries: string[] = [];
    let turnPanel: PanelBriefing | undefined;
    const turnCodeProjects: CodeProject[] = [];
    let turnPrototypes: PrototypeScreen[] | undefined;
    let turnGmailPlatforms: GmailPlatformInventoryResult | undefined;
    let turnGmailInbox: GmailInboxInventoryResult | undefined;
    let turnGmailAuthPrompt: GmailAuthPrompt | undefined;
    let turnEmailPublicFootprint: EmailPublicFootprintResult | undefined;
    let turnPhoneAnalysis: PhoneNumberAnalysisResult | undefined;
    let turnPhoneActivity: PhoneActivityReport | undefined;
    let turnPhoneAuthPrompt: PhoneInspectionPrompt | undefined;
    let turnPhoneLocationShare: PhoneLocationShare | undefined;
    let turnLinkInventory: LinkInventoryResult | undefined;
    let turnLinkClone: LinkCloneResult | undefined;
    let turnDeviceInventoryPrompt: DeviceInventoryPrompt | undefined;
    let turnEthicalLesson: EthicalHackingLesson | undefined;
    let turnSecurityReport: SecurityAuditReport | undefined;
    let turnAssetCartography: AssetCartographyResult | undefined;
    let turnVulnAssessment: VulnerabilityAssessmentResult | undefined;
    let turnAcademicThesis: AcademicThesisProject | undefined;
    let turnMusicPerformance: MusicPerformance | undefined;
    let turnMeetCard: MeetChatCardPayload | undefined;

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          messages: nextHistory,
          mode,
          memoryEnabled,
          memories,
          webSearchEnabled,
        }),
      });

      if (response.status === 401) {
        notifyAuthUnauthorized();
        setMessages((prev) => prev.filter((m) => m.id !== soraPlaceholderId));
        return;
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
            const nextSharesSnapshot = [...turnSharedResources];
            setMessages((prev) =>
              prev.map((m) =>
                m.id === soraPlaceholderId
                  ? { ...m, sharedResources: nextSharesSnapshot }
                  : m
              )
            );
          } else if (
            evt.type === 'appLinksUpdate' &&
            Array.isArray(evt.links)
          ) {
            for (const item of evt.links) {
              const existingIdx = turnAppLinks.findIndex((l) => l.id === item.id);
              if (existingIdx >= 0) {
                turnAppLinks[existingIdx] = item;
              } else {
                turnAppLinks.push(item);
              }
            }
            const nextLinksSnapshot = [...turnAppLinks];
            setMessages((prev) =>
              prev.map((m) =>
                m.id === soraPlaceholderId
                  ? { ...m, appLinks: nextLinksSnapshot }
                  : m
              )
            );
          } else if (evt.type === 'panel' && evt.panel) {
            turnPanel = evt.panel;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === soraPlaceholderId ? { ...m, panelBriefing: turnPanel } : m
              )
            );
          } else if (evt.type === 'codeProject' && evt.project) {
            const existingIdx = turnCodeProjects.findIndex(
              (p) => p.id === evt.project!.id
            );
            if (existingIdx >= 0) {
              turnCodeProjects[existingIdx] = evt.project;
            } else {
              turnCodeProjects.push(evt.project);
            }
            const nextProjectsSnapshot = [...turnCodeProjects];
            upsertCodeProject(evt.project);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === soraPlaceholderId
                  ? {
                      ...m,
                      codeProject: nextProjectsSnapshot[0],
                      codeProjects: nextProjectsSnapshot,
                    }
                  : m
              )
            );
          } else if (evt.type === 'prototypes' && Array.isArray(evt.screens)) {
            turnPrototypes = evt.screens;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === soraPlaceholderId
                  ? { ...m, prototypeScreens: turnPrototypes }
                  : m
              )
            );
          } else if (evt.type === 'gmailPlatforms' && evt.result) {
            turnGmailPlatforms = evt.result as GmailPlatformInventoryResult;
            turnGmailAuthPrompt = undefined;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === soraPlaceholderId
                  ? {
                      ...m,
                      gmailPlatforms: turnGmailPlatforms,
                      gmailAuthPrompt: undefined,
                    }
                  : m
              )
            );
          } else if (evt.type === 'gmailInbox' && evt.result) {
            turnGmailInbox = evt.result as GmailInboxInventoryResult;
            turnGmailAuthPrompt = undefined;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === soraPlaceholderId
                  ? {
                      ...m,
                      gmailInbox: turnGmailInbox,
                      gmailAuthPrompt: undefined,
                    }
                  : m
              )
            );
          } else if (evt.type === 'gmailAuthPrompt' && evt.prompt) {
            turnGmailAuthPrompt = evt.prompt as GmailAuthPrompt;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === soraPlaceholderId
                  ? { ...m, gmailAuthPrompt: turnGmailAuthPrompt }
                  : m
              )
            );
          } else if (evt.type === 'emailPublicFootprint' && evt.result) {
            turnEmailPublicFootprint =
              evt.result as EmailPublicFootprintResult;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === soraPlaceholderId
                  ? { ...m, emailPublicFootprint: turnEmailPublicFootprint }
                  : m
              )
            );
          } else if (evt.type === 'phoneAnalysis' && evt.result) {
            turnPhoneAnalysis = evt.result as PhoneNumberAnalysisResult;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === soraPlaceholderId
                  ? { ...m, phoneAnalysis: turnPhoneAnalysis }
                  : m
              )
            );
          } else if (evt.type === 'phoneActivity' && evt.result) {
            turnPhoneActivity = evt.result as PhoneActivityReport;
            turnPhoneAuthPrompt = undefined;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === soraPlaceholderId
                  ? {
                      ...m,
                      phoneActivity: turnPhoneActivity,
                      phoneAuthPrompt: undefined,
                    }
                  : m
              )
            );
          } else if (evt.type === 'phoneAuthPrompt' && evt.prompt) {
            turnPhoneAuthPrompt = evt.prompt as PhoneInspectionPrompt;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === soraPlaceholderId
                  ? { ...m, phoneAuthPrompt: turnPhoneAuthPrompt }
                  : m
              )
            );
          } else if (evt.type === 'phoneLocationShare' && evt.share) {
            turnPhoneLocationShare = evt.share;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === soraPlaceholderId
                  ? { ...m, phoneLocationShare: turnPhoneLocationShare }
                  : m
              )
            );
          } else if (evt.type === 'linkInventory' && evt.result) {
            turnLinkInventory = evt.result as LinkInventoryResult;
            turnLinkClone = undefined;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === soraPlaceholderId
                  ? { ...m, linkInventory: turnLinkInventory, linkClone: undefined }
                  : m
              )
            );
          } else if (evt.type === 'linkClone' && evt.result) {
            turnLinkClone = evt.result as LinkCloneResult;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === soraPlaceholderId
                  ? { ...m, linkClone: turnLinkClone }
                  : m
              )
            );
          } else if (evt.type === 'deviceInventoryPrompt' && evt.prompt) {
            turnDeviceInventoryPrompt = evt.prompt as DeviceInventoryPrompt;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === soraPlaceholderId
                  ? { ...m, deviceInventoryPrompt: turnDeviceInventoryPrompt }
                  : m
              )
            );
          } else if (evt.type === 'ethicalHackingLesson' && evt.lesson) {
            turnEthicalLesson = evt.lesson as EthicalHackingLesson;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === soraPlaceholderId
                  ? { ...m, ethicalHackingLesson: turnEthicalLesson }
                  : m
              )
            );
          } else if (evt.type === 'securityAuditReport' && evt.report) {
            turnSecurityReport = evt.report as SecurityAuditReport;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === soraPlaceholderId
                  ? { ...m, securityAuditReport: turnSecurityReport }
                  : m
              )
            );
          } else if (evt.type === 'assetCartography' && evt.cartography) {
            turnAssetCartography = evt.cartography as AssetCartographyResult;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === soraPlaceholderId
                  ? { ...m, assetCartography: turnAssetCartography }
                  : m
              )
            );
          } else if (
            evt.type === 'vulnerabilityAssessment' &&
            evt.assessment
          ) {
            turnVulnAssessment = evt.assessment as VulnerabilityAssessmentResult;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === soraPlaceholderId
                  ? { ...m, vulnerabilityAssessment: turnVulnAssessment }
                  : m
              )
            );
          } else if (evt.type === 'academicThesis' && evt.thesis) {
            turnAcademicThesis = evt.thesis as AcademicThesisProject;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === soraPlaceholderId
                  ? { ...m, academicThesis: turnAcademicThesis }
                  : m
              )
            );
          } else if (evt.type === 'musicPerformance' && evt.performance) {
            turnMusicPerformance = evt.performance as MusicPerformance;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === soraPlaceholderId
                  ? { ...m, musicPerformance: turnMusicPerformance }
                  : m
              )
            );
          } else if (evt.type === 'meetCard' && evt.card) {
            turnMeetCard = evt.card as MeetChatCardPayload;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === soraPlaceholderId
                  ? { ...m, meetCard: turnMeetCard }
                  : m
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
                appLinks:
                  turnAppLinks.length > 0 ? turnAppLinks : undefined,
                panelBriefing: turnPanel,
                codeProject:
                  turnCodeProjects.length > 0 ? turnCodeProjects[0] : undefined,
                codeProjects:
                  turnCodeProjects.length > 0 ? [...turnCodeProjects] : undefined,
                prototypeScreens: turnPrototypes,
                gmailPlatforms: turnGmailPlatforms,
                gmailInbox: turnGmailInbox,
                gmailAuthPrompt: turnGmailAuthPrompt,
                emailPublicFootprint: turnEmailPublicFootprint,
                phoneAnalysis: turnPhoneAnalysis,
                phoneActivity: turnPhoneActivity,
                phoneAuthPrompt: turnPhoneAuthPrompt,
                phoneLocationShare: turnPhoneLocationShare,
                linkInventory: turnLinkInventory,
                linkClone: turnLinkClone,
                deviceInventoryPrompt: turnDeviceInventoryPrompt,
                ethicalHackingLesson: turnEthicalLesson,
                securityAuditReport: turnSecurityReport,
                assetCartography: turnAssetCartography,
                vulnerabilityAssessment: turnVulnAssessment,
                academicThesis: turnAcademicThesis,
                musicPerformance: turnMusicPerformance,
                meetCard: turnMeetCard,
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
    pendingLiveAppLinksRef.current = [];
    pendingLivePanelRef.current = null;
    pendingLiveCodeProjectsRef.current = [];
    pendingLivePrototypesRef.current = null;
    pendingLiveGmailPlatformsRef.current = null;
    pendingLiveGmailInboxRef.current = null;
    pendingLiveGmailAuthPromptRef.current = null;
    pendingLiveEmailPublicFootprintRef.current = null;
    pendingLivePhoneAnalysisRef.current = null;
    pendingLivePhoneActivityRef.current = null;
    pendingLivePhoneAuthPromptRef.current = null;
    pendingLivePhoneLocationShareRef.current = null;
    pendingLiveLinkInventoryRef.current = null;
    pendingLiveLinkCloneRef.current = null;
    pendingLiveDeviceInventoryPromptRef.current = null;
    pendingLiveEthicalLessonRef.current = null;
    pendingLiveSecurityReportRef.current = null;
    pendingLiveCartographyRef.current = null;
    pendingLiveVulnRef.current = null;
    pendingLiveThesisRef.current = null;
    pendingLiveMusicRef.current = null;
    pendingLiveMeetCardRef.current = null;
    setLinkCloneErrorByMsgId({});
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

  const handleLockSpace = useCallback(async () => {
    liveAudio.disconnect();
    tts.stop();
    setMobileNavOpen(false);
    setMobileContextOpen(false);
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: getAuthHeaders(),
      });
    } catch {
      // Ignore network errors while locking locally
    }
    setAuthToken(null);
    setAuthGateState('login');
  }, [liveAudio, tts]);

  if (authGateState !== 'unlocked') {
    return (
      <AccessGate
        mode={authGateState}
        theme={theme}
        onToggleTheme={toggleTheme}
        onAuthenticated={(token) => {
          setAuthToken(token);
          setAuthGateState('unlocked');
        }}
        onRefreshStatus={refreshAuthStatus}
      />
    );
  }

  return (
    <div
      className={`${
        activeView === 'conversation' ? 'h-dvh overflow-hidden' : 'min-h-dvh'
      } flex flex-col bg-[#F6F6F3] dark:bg-[#0E1113] text-[#18181B] dark:text-[#F1F0EA] transition-colors duration-200`}
    >
      {/* Top Bar Contract: Zone 1 (Wordmark) — Zone 2 (single-line links / mobile & tablet sheet trigger) — Zone 3 (1 primary action) */}
      <header className="sticky top-0 z-30 pt-safe px-safe bg-[#F6F6F3]/90 dark:bg-[#0E1113]/90 backdrop-blur-md border-b border-[#E5E4DE] dark:border-[#222A30] shrink-0">
        <div className="max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 h-14 md:h-16 flex items-center justify-between gap-2 sm:gap-4 lg:gap-8">
          <button
            type="button"
            onClick={() => selectView('conversation')}
            className="min-h-[44px] md:min-h-0 flex items-center gap-2 sm:gap-2.5 text-base min-[380px]:text-lg sm:text-xl font-bold tracking-tight text-[#18181B] dark:text-[#F5F4EF] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <SoraAvatar size="sm" />
            <span>Sora</span>
          </button>

          {/* Desktop navigation links */}
          <nav
            aria-label="Navigation principale"
            className="hidden xl:flex items-center gap-5 2xl:gap-7 text-sm font-medium"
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
              onClick={() => selectView('meet')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeView === 'meet'
                  ? 'text-[#18181B] dark:text-[#F5F4EF] underline decoration-[#0F766E] dark:decoration-[#2DD4BF] decoration-2 underline-offset-8'
                  : 'text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-[#F5F4EF]'
              }`}
            >
              Meet
            </button>
            <button
              type="button"
              onClick={() => selectView('studio')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeView === 'studio'
                  ? 'text-[#18181B] dark:text-[#F5F4EF] underline decoration-[#0F766E] dark:decoration-[#2DD4BF] decoration-2 underline-offset-8'
                  : 'text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-[#F5F4EF]'
              }`}
            >
              Studio Code{codeProjects.length > 0 ? ` (${codeProjects.length})` : ''}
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
            className="xl:hidden min-h-[44px] min-w-0 shrink px-2 sm:px-3 inline-flex items-center gap-1.5 text-sm font-medium text-[#18181B] dark:text-[#F1F0EA] rounded-lg hover:bg-[#EAEAE3]/60 dark:hover:bg-[#1B2227] transition-colors whitespace-nowrap cursor-pointer"
          >
            <span className="truncate max-w-[110px] min-[375px]:max-w-[155px] sm:max-w-[220px]">
              {VIEW_LABELS[activeView]}
            </span>
            <ChevronDown className="w-4 h-4 text-[#52525B] dark:text-[#9CA3AF] shrink-0" />
          </button>

          <div className="shrink-0 flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => void handleLockSpace()}
              title="Verrouiller l’espace de discussion"
              aria-label="Verrouiller l’espace de discussion"
              className="min-h-[40px] md:min-h-0 px-2.5 sm:px-3 py-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#52525B] dark:text-[#D4D4D8] bg-white dark:bg-[#1B2227] border border-[#DCDAD1] dark:border-[#2C353C] rounded-lg hover:border-[#0F766E]/50 hover:text-[#18181B] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
              <span className="hidden md:inline">Verrouiller</span>
            </button>
            <button
              type="button"
              onClick={handleNewSession}
              className="min-h-[40px] md:min-h-0 px-2.5 min-[380px]:px-3 sm:px-4 py-2 text-xs font-medium text-white bg-[#18181B] dark:bg-[#0F766E] rounded-lg hover:bg-[#27272A] dark:hover:bg-[#115E59] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="sm:hidden">Nouveau</span>
              <span className="hidden sm:inline">Nouvelle session</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Views */}
      {activeView === 'meet' && (
        <main className="flex-1">
          <MeetPanel
            connectionState={liveAudio.connectionState}
            liveError={liveAudio.liveError}
            statusNotice={liveAudio.statusNotice}
            isSoraSpeaking={liveAudio.isSoraSpeaking}
            meetingListenState={liveAudio.meetingListenState}
            meetingMode={meetingMode}
            meetingParticipants={meetingParticipants}
            onMeetingConfigChange={(nextMode, nextParticipants, nextTitle) => {
              setMeetingMode(nextMode);
              setMeetingParticipants(nextParticipants);
              setMeetingTitle(nextTitle ?? '');
              liveAudio.setMeetingConfig(nextMode, nextParticipants, nextTitle);
            }}
            onInviteSoraToSpeak={() => {
              liveAudio.inviteSoraToSpeak();
            }}
            micLevel={liveAudio.micLevel}
            micEnabled={micEnabled}
            soraVoiceEnabled={soraVoiceEnabled}
            messages={messages}
            onConnectLive={() => {
              tts.stop();
              setMicEnabled(true);
              void liveAudio.connect();
            }}
            onDisconnectLive={liveAudio.disconnect}
            onToggleMic={() => setMicEnabled((m) => !m)}
            onToggleSoraVoice={handleToggleSoraVoice}
            onInterruptSora={liveAudio.interruptSora}
            onSendInMeetingMessage={(text) => {
              const clean = text.trim();
              if (!clean) return;
              if (liveAudio.connectionState === 'connected') {
                setMessages((prev) => [
                  ...prev,
                  {
                    id: `msg-u-${Date.now()}`,
                    role: 'user',
                    text: clean,
                    timestamp: Date.now(),
                    mode,
                  },
                ]);
                liveAudio.sendLiveText(clean);
                return;
              }
              void handleSendText(clean);
            }}
            onStartSoraVoice={() => {
              setMeetingMode('duet');
              setMeetingParticipants([]);
              liveAudio.setMeetingConfig('duet', [], '');
              setActiveView('conversation');
              handleModeChange('voice');
            }}
            onAskSora={(promptText) => {
              setMeetingMode('duet');
              setMeetingParticipants([]);
              liveAudio.setMeetingConfig('duet', [], '');
              setActiveView('conversation');
              if (mode === 'voice') {
                setMode('mixed');
              }
              void handleSendText(promptText);
            }}
          />
        </main>
      )}

      {activeView === 'studio' && (
        <main className="flex-1">
          <CodeStudioPanel
            projects={codeProjects}
            selectedProjectId={selectedProjectId}
            initialStage={studioInitialStage}
            onSelectProject={setSelectedProjectId}
            onProjectSaved={upsertCodeProject}
            onProjectDeleted={(deletedId) => {
              setCodeProjects((prev) => prev.filter((p) => p.id !== deletedId));
              setSelectedProjectId((prev) => (prev === deletedId ? null : prev));
            }}
            onRefreshProjects={refreshCodeProjects}
          />
        </main>
      )}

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
            findings={osintFindings}
            onAddFindings={(items) =>
              setOsintFindings((prev) => [...items, ...prev])
            }
            onAskSoraAboutFinding={handleAskSoraAboutFinding}
            onShareCreated={upsertShare}
            onCodeProjectCreated={upsertCodeProject}
            onOpenInStudio={openProjectInStudio}
            deviceInventory={deviceInventory}
            onDeviceInventoryChange={setDeviceInventory}
            onSendDeviceFilesToSora={handleSendDeviceFilesToSora}
            onStartAcademyLesson={(promptText) => {
              setActiveView('conversation');
              if (mode === 'voice') {
                setMode('mixed');
              }
              void handleSendText(promptText);
            }}
          />
        </main>
      )}

      {activeView === 'about' && (
        <main className="flex-1">
          <AboutSoraView />
        </main>
      )}

      {activeView === 'conversation' && (
        <main className="relative flex-1 min-h-0 flex flex-col max-w-[1600px] w-full mx-auto overflow-hidden px-safe bg-[radial-gradient(ellipse_at_top,_rgba(15,118,110,0.055)_0%,_rgba(246,246,243,0)_58%)] dark:bg-[radial-gradient(ellipse_at_top,_rgba(45,212,191,0.065)_0%,_rgba(14,17,19,0)_58%)]">
          {/* Workspace Mode & Audio Controls Toolbar (Single compact row on phones & desktops) */}
          <div className="px-2.5 min-[380px]:px-3 sm:px-6 py-2 sm:py-2.5 border-b border-[#E6E4DC]/80 dark:border-[#222A30] flex items-center justify-between gap-1.5 sm:gap-3 bg-[#F8F7F4]/85 dark:bg-[#111518]/85 backdrop-blur-md shrink-0 overflow-x-auto no-scrollbar">
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <div className="flex items-center gap-0.5 p-0.5 sm:p-1 bg-[#EBE9E1]/90 dark:bg-[#171D22] border border-[#E0DDD3]/80 dark:border-[#252E34] rounded-xl shadow-[inset_0_1px_1px_rgba(24,24,27,0.03)] shrink-0">
                <button
                  type="button"
                  onClick={() => handleModeChange('text')}
                  className={`min-h-[36px] sm:min-h-0 inline-flex items-center gap-1.5 px-2 min-[380px]:px-2.5 sm:px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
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
                  className={`min-h-[36px] sm:min-h-0 inline-flex items-center gap-1.5 px-2 min-[380px]:px-2.5 sm:px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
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
                  className={`min-h-[36px] sm:min-h-0 inline-flex items-center gap-1.5 px-2 min-[380px]:px-2.5 sm:px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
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

            <div className="flex items-center justify-end gap-1 min-[380px]:gap-1.5 sm:gap-2 ml-auto shrink-0">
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
                className="min-h-[38px] min-w-[38px] md:min-h-0 md:min-w-0 inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DCDCD5] dark:border-[#2C353C] bg-white dark:bg-[#171D22] text-[#18181B] dark:text-[#F1F0EA] hover:bg-[#EFEFE9] dark:hover:bg-[#20282E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
                className={`min-h-[38px] min-w-[38px] md:min-h-0 md:min-w-0 inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
                <span className="hidden lg:inline">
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
                className={`min-h-[38px] min-w-[38px] md:min-h-0 md:min-w-0 inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
                <span className="hidden lg:inline">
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
                className="lg:hidden min-h-[38px] min-w-[38px] inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DCDCD5] dark:border-[#2C353C] bg-white dark:bg-[#171D22] text-[#18181B] dark:text-[#F1F0EA] hover:bg-[#EFEFE9] dark:hover:bg-[#20282E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <PanelRight className="w-4 h-4 md:w-3.5 md:h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                <span className="hidden min-[410px]:inline">Repères</span>
              </button>
            </div>
          </div>

          {/* Two-Column Workspace */}
          <div className="flex-1 flex min-h-0">
            {/* Primary Conversation Column */}
            <div className="relative flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
              <ChatBackdrop decorTheme={chatDecor} isDark={theme === 'dark'} />

              {/* Pinned compact face-to-face bar while chatting */}
              {mode === 'text' && messages.length > 0 && (
                <section
                  aria-label="Discussion écrite face à face entre Babacar et Sora"
                  className={`relative z-20 shrink-0 border-b px-3 sm:px-6 lg:px-8 py-2.5 flex flex-wrap min-[380px]:flex-nowrap items-center justify-between gap-2 backdrop-blur-md transition-colors duration-300 ${decorTokens.headerSurface}`}
                >
                  {chatDecor !== 'epure' && (
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] ${decorTokens.ribbonClass}`}
                    />
                  )}
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex items-center gap-1 shrink-0">
                      <BabacarAvatar size="sm" facing="right" />
                      <DuoBridgeOrnament decorTheme={chatDecor} />
                      <SoraAvatar size="sm" pose="dialogue" facing="left" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold text-[#18181B] dark:text-[#F5F4EF] truncate leading-tight">
                        Babacar &amp; Sora
                      </h2>
                      <p className="text-[11px] text-[#52525B] dark:text-[#9CA3AF] truncate leading-tight">
                        Échange écrit · vocal disponible
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <ChatDecorSwitcher
                      value={chatDecor}
                      onChange={handleChatDecorChange}
                      compact
                    />
                    <button
                      type="button"
                      onClick={() => setAlbumOpen(true)}
                      title="Ouvrir l’album privé de Babacar et Sora"
                      className="min-h-[34px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg bg-white/85 dark:bg-[#19212A] border border-[#DDD7CA] dark:border-[#2B3746] text-[#18181B] dark:text-[#E5EAF0] hover:border-[#C28B4E]/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-[#C28B4E] dark:text-[#D4A364]" />
                      <span className="hidden min-[440px]:inline">Album</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModeChange('voice')}
                      className="min-h-[34px] inline-flex items-center justify-center gap-1.5 px-3 py-1 text-xs font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Appel vocal</span>
                    </button>
                  </div>
                </section>
              )}

              <div
                ref={scrollAreaRef}
                onScroll={handleFeedScroll}
                className="relative z-10 flex-1 overflow-y-auto sora-scroll px-3 min-[380px]:px-4 sm:px-6 lg:px-8 py-4 sm:py-6 lg:py-8"
              >
                <div className="max-w-3xl xl:max-w-4xl mx-auto space-y-5 sm:space-y-6">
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
                      onInterruptSora={liveAudio.interruptSora}
                      onSelectVoice={handleVoiceChange}
                    />
                  )}

                  {messages.length === 0 ? (
                    <div className="py-1 sm:py-4 sora-msg-enter">
                      {/* Sculpted Editorial Welcome Showcase */}
                      <div
                        className={`relative overflow-hidden rounded-2xl sm:rounded-3xl border p-4 min-[380px]:p-5 sm:p-7 lg:p-8 transition-colors duration-300 ${decorTokens.welcomeSurface}`}
                      >
                        {chatDecor !== 'epure' && (
                          <div
                            aria-hidden="true"
                            className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] ${decorTokens.ribbonClass}`}
                          />
                        )}
                        <AtelierCorners decorTheme={chatDecor} />

                        <div className="relative z-10 flex flex-col md:flex-row md:items-center gap-5 sm:gap-7 lg:gap-9">
                          {/* Framed Transparent Cutout Portrait Showcase (auto-rotates every 15s) */}
                          <button
                            type="button"
                            onClick={() => setAlbumOpen(true)}
                            aria-label="Ouvrir l’album privé des portraits de Babacar et Sora"
                            className="group relative w-[min(256px,72vw)] sm:w-[246px] md:w-[232px] lg:w-[258px] aspect-[3/4] rounded-[26px] shrink-0 mx-auto md:mx-0 cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C28B4E] dark:focus-visible:ring-[#F3D59B]"
                          >
                            <PortraitFrame variant="welcome" className="w-full h-full">
                              {DUO_PORTRAITS.map((portrait, idx) => {
                                const isCurrent = idx === welcomePortraitIdx;
                                return (
                                  <img
                                    key={portrait.id}
                                    src={portrait.src}
                                    alt={isCurrent ? portrait.caption : ''}
                                    aria-hidden={!isCurrent}
                                    referrerPolicy="no-referrer"
                                    className={`absolute inset-x-0 bottom-0 mx-auto w-auto h-full max-w-full max-h-full object-contain object-bottom group-hover:scale-[1.025] transition-all duration-[900ms] ease-out select-none ${
                                      isCurrent ? 'opacity-100' : 'opacity-0'
                                    }`}
                                  />
                                );
                              })}
                              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/75 via-black/30 to-transparent" />
                              <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between gap-2 text-[11px] font-medium text-white/95">
                                <span className="truncate">
                                  {DUO_PORTRAITS[welcomePortraitIdx].shortLabel}
                                </span>
                                <span className="text-[#F3D59B] group-hover:translate-x-0.5 transition-transform whitespace-nowrap shrink-0">
                                  Album →
                                </span>
                              </div>
                            </PortraitFrame>
                          </button>

                          <div className="min-w-0 flex-1 text-center md:text-left">
                            <div className="flex flex-wrap items-center justify-center md:justify-between gap-2 text-xs text-[#6E7278] dark:text-[#9CA3AF]">
                              <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-2 gap-y-1">
                                <span className={`font-semibold ${decorTokens.accentText}`}>
                                  {timeMood.momentLabel}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>Français</span>
                                <span aria-hidden="true">·</span>
                                <span>Wolof</span>
                                <span aria-hidden="true">·</span>
                                <span>Anglais</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <ChatDecorSwitcher
                                  value={chatDecor}
                                  onChange={handleChatDecorChange}
                                  compact
                                />
                                <button
                                  type="button"
                                  onClick={() => setAlbumOpen(true)}
                                  title="Ouvrir l’album privé de Babacar et Sora"
                                  className="h-[29px] px-2.5 rounded-lg inline-flex items-center gap-1 text-[11px] font-medium bg-[#F2F1EC]/90 dark:bg-[#101518]/85 border border-[#E2DFD6] dark:border-[#242E35] text-[#4B4F56] dark:text-[#B8C2CC] hover:border-[#C28B4E]/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <ImageIcon className="w-3 h-3 text-[#C28B4E] dark:text-[#D4A364]" />
                                  <span className="hidden sm:inline">Album</span>
                                </button>
                              </div>
                            </div>

                            <h1 className="mt-3 text-[clamp(1.45rem,4vw,2.25rem)] font-semibold tracking-tight leading-[1.16] text-[#18181B] dark:text-[#F5F4EF]">
                              {timeMood.welcomeHeadline}
                            </h1>

                            <p className="mt-3 text-sm sm:text-[15px] text-[#4B4B53] dark:text-[#B4BAC2] leading-relaxed max-w-xl mx-auto md:mx-0">
                              Je suis Sora, toujours prête à échanger avec toi avec calme, humour et vraie écoute. Choisis un sujet ci-dessous ou écris directement ce que tu as en tête.
                            </p>

                            <div className="mt-5 sm:mt-6 flex flex-col min-[420px]:flex-row flex-wrap items-stretch min-[420px]:items-center justify-center md:justify-start gap-2.5 sm:gap-3">
                              <button
                                type="button"
                                onClick={() => handleModeChange('voice')}
                                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-xl bg-[#0F766E] text-white hover:bg-[#115E59] transition-colors text-center whitespace-normal min-[380px]:whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]/50"
                              >
                                <Phone className="w-3.5 h-3.5 shrink-0" />
                                <span>Démarrer en mode vocal</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => chatFileInputRef.current?.click()}
                                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-xl bg-white dark:bg-[#192026] text-[#18181B] dark:text-[#F1F0EA] border border-[#DCDAD1] dark:border-[#2C353C] hover:border-[#0F766E]/50 dark:hover:border-[#2DD4BF]/50 hover:bg-[#FAF9F6] dark:hover:bg-[#202830] transition-colors text-center whitespace-normal min-[380px]:whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]/40"
                              >
                                <Paperclip className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                                <span>Joindre un fichier</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="mt-6 sm:mt-7">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-3 px-0.5">
                          <p className="text-xs font-semibold text-[#52525B] dark:text-[#A1A8B0]">
                            Sujets proposés par Sora
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              setTopicSetIndex(
                                (prev) => (prev + 1) % DISCUSSION_TOPIC_SETS.length
                              )
                            }
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF] hover:underline cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Autres sujets</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {DISCUSSION_TOPIC_SETS[topicSetIndex].map((item) => {
                            const IconComp =
                              item.icon === 'presentation'
                                ? Presentation
                                : item.icon === 'layers'
                                ? Layers
                                : item.icon === 'scale'
                                ? Scale
                                : MessageCircle;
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
                                className="group text-left p-4 sm:p-5 bg-white/95 dark:bg-[#141A1F] border border-[#E5E3DB] dark:border-[#242D35] rounded-2xl hover:border-[#0F766E]/55 dark:hover:border-[#2DD4BF]/50 hover:bg-white dark:hover:bg-[#182026] transition-all duration-150 cursor-pointer flex flex-col justify-between gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]/40"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#18181B] dark:text-[#F5F4EF] min-w-0">
                                    <IconComp className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                                    <span className="truncate">{item.kicker}</span>
                                  </span>
                                  <ArrowUpRight className="w-4 h-4 text-[#A1A1AA] dark:text-[#64748B] group-hover:text-[#0F766E] dark:group-hover:text-[#2DD4BF] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0" />
                                </div>
                                <p className="text-[13.5px] sm:text-sm text-[#4B4B53] dark:text-[#A5ADB6] group-hover:text-[#18181B] dark:group-hover:text-[#F1F0EA] leading-relaxed transition-colors">
                                  {item.prompt}
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="pb-4">
                      {messages.map((msg, idx) => {
                        const prevMsg = idx > 0 ? messages[idx - 1] : null;
                        const nextMsg = idx < messages.length - 1 ? messages[idx + 1] : null;
                        const currDay = new Date(msg.timestamp).toDateString();
                        const prevDay = prevMsg ? new Date(prevMsg.timestamp).toDateString() : null;
                        const nextDay = nextMsg ? new Date(nextMsg.timestamp).toDateString() : null;
                        const showDaySeparator = idx === 0 || currDay !== prevDay;
                        const isSameSenderAsPrev =
                          Boolean(prevMsg) && prevMsg!.role === msg.role && !showDaySeparator;
                        const isSameSenderAsNext =
                          Boolean(nextMsg) && nextMsg!.role === msg.role && nextDay === currDay;
                        const dayLabel = showDaySeparator
                          ? formatConversationDayLabel(msg.timestamp)
                          : '';
                        return (
                        <Fragment key={msg.id}>
                          {showDaySeparator && dayLabel && (
                            <div className={idx === 0 ? 'mb-4' : 'mt-6 mb-4'}>
                              <DaySeparator label={dayLabel} decorTheme={chatDecor} />
                            </div>
                          )}
                        <article
                          className={`group/msg sora-msg-enter flex gap-2 min-[380px]:gap-2.5 sm:gap-3.5 ${
                            idx === 0 || showDaySeparator
                              ? ''
                              : isSameSenderAsPrev
                              ? 'mt-1.5 sm:mt-2'
                              : 'mt-4 sm:mt-5'
                          } ${
                            msg.role === 'user' ? 'justify-end items-start' : 'justify-start items-start'
                          }`}
                        >
                          {msg.role === 'sora' && (
                            <div className="pt-1 w-8 shrink-0">
                              {!isSameSenderAsPrev && (
                                <SoraAvatar size="sm" pose="dialogue" facing="right" />
                              )}
                            </div>
                          )}

                          {msg.role === 'user' ? (
                            <>
                              <div className="min-w-0 max-w-[85%] sm:max-w-[75%] flex flex-col items-end">
                                {msg.attachments && msg.attachments.length > 0 && (
                                  <div className="mb-2 flex flex-col gap-2 items-end w-full">
                                    {msg.attachments.map((att) => (
                                      <div
                                        key={att.id}
                                        className="bg-white dark:bg-[#151B1F] border border-[#E6E5DF] dark:border-[#252D33] shadow-[0_3px_12px_rgba(24,24,27,0.05)] rounded-2xl p-2 max-w-full sm:max-w-sm w-full"
                                      >
                                        {att.kind === 'video' ? (
                                          <video
                                            controls
                                            playsInline
                                            preload="metadata"
                                            src={att.rawUrl}
                                            className="w-full max-h-56 sm:max-h-60 rounded-xl bg-[#18181B]"
                                          />
                                        ) : att.kind === 'image' ? (
                                          <img
                                            src={att.rawUrl}
                                            alt={att.title}
                                            className="w-full max-h-56 sm:max-h-60 object-contain rounded-xl bg-[#FAF9F6] dark:bg-[#101417]"
                                          />
                                        ) : (
                                          <div className="flex items-center gap-3 px-2.5 py-2.5 rounded-xl bg-[#FAF9F6] dark:bg-[#1A2025] border border-[#EFEFE9] dark:border-[#252D33]">
                                            <span className="w-9 h-9 rounded-lg bg-[#EEF6F4] dark:bg-[#152524] text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
                                              {att.kind === 'archive' ? (
                                                <FileArchive className="w-4 h-4" />
                                              ) : att.fileExtension === 'xlsx' ||
                                                att.fileExtension === 'xls' ||
                                                att.fileExtension === 'csv' ? (
                                                <FileSpreadsheet className="w-4 h-4" />
                                              ) : (
                                                <FileText className="w-4 h-4" />
                                              )}
                                            </span>
                                            <div className="min-w-0 flex-1">
                                              <div className="text-xs font-semibold text-[#18181B] dark:text-[#F1F0EA] truncate">
                                                {att.title}
                                              </div>
                                              <div className="text-[11px] text-[#71717A] dark:text-[#9CA3AF] truncate">
                                                {att.summary ||
                                                  (att.fileExtension
                                                    ? `Fichier .${att.fileExtension}`
                                                    : 'Fichier partagé')}
                                              </div>
                                            </div>
                                          </div>
                                        )}
                                        <div className="mt-1.5 px-1 flex items-center justify-between gap-2 text-[11px] text-[#52525B] dark:text-[#9CA3AF] min-w-0">
                                          <span className="truncate font-medium text-[#18181B] dark:text-[#F1F0EA] min-w-0">
                                            {att.title}
                                            {att.fileExtension &&
                                            att.kind !== 'image' &&
                                            att.kind !== 'video'
                                              ? ` (.${att.fileExtension})`
                                              : ''}
                                          </span>
                                          <a
                                            href={`${att.rawUrl}?download=1`}
                                            download
                                            className="inline-flex items-center gap-1 text-[#0F766E] dark:text-[#2DD4BF] hover:underline shrink-0 font-medium"
                                          >
                                            <Download className="w-3 h-3" />
                                            <span>Télécharger</span>
                                          </a>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                                {msg.text && (
                                  <div
                                    className={`max-w-full px-3.5 sm:px-5 py-2.5 sm:py-3 rounded-2xl ${
                                      isSameSenderAsPrev ? 'rounded-tr-md' : 'rounded-tr-xs'
                                    } transition-colors duration-300 ${decorTokens.userBubble} ${
                                      msg.isTranscript
                                        ? 'ring-1 ring-[#D4A364]/45 dark:ring-[#D4A364]/35'
                                        : ''
                                    }`}
                                  >
                                    <p className="text-[14.5px] sm:text-[15px] leading-relaxed whitespace-pre-wrap break-words">
                                      {msg.text}
                                    </p>
                                  </div>
                                )}
                                {!isSameSenderAsNext && (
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
                                    {msg.text && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleCopyMessage(msg.id, msg.text)
                                        }
                                        aria-label="Copier ce message"
                                        className="ml-1 inline-flex items-center gap-1 text-[#71717A] dark:text-[#8A9199] hover:text-[#18181B] dark:hover:text-[#F1F0EA] sm:opacity-0 sm:group-hover/msg:opacity-100 sm:focus-visible:opacity-100 transition-opacity cursor-pointer"
                                      >
                                        {copiedId === msg.id ? (
                                          <Check className="w-3 h-3 text-[#0F766E] dark:text-[#2DD4BF]" />
                                        ) : (
                                          <Copy className="w-3 h-3" />
                                        )}
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                              <div className="pt-1 w-8 shrink-0">
                                {!isSameSenderAsPrev && (
                                  <BabacarAvatar size="sm" facing="left" />
                                )}
                              </div>
                            </>
                          ) : (
                            <div
                              className={`flex-1 min-w-0 max-w-full sm:max-w-[88%] rounded-2xl rounded-tl-xs px-3.5 py-3 sm:px-6 sm:py-5 transition-colors duration-300 ${decorTokens.soraBubble} ${
                                msg.isTranscript
                                  ? 'ring-1 ring-[#D4A364]/38 dark:ring-[#2DD4BF]/28'
                                  : ''
                              }`}
                            >
                              <div className={`flex items-center gap-2 text-xs text-[#71717A] dark:text-[#8A9199] pb-2.5 mb-3 border-b ${decorTokens.soraHeaderBorder}`}>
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

                              {/* Readable Visual Prototype Captures */}
                              {msg.prototypeScreens &&
                                msg.prototypeScreens.length > 0 &&
                                !msg.codeProject &&
                                !(msg.codeProjects && msg.codeProjects.length > 0) && (
                                  <PrototypeGalleryCard
                                    screens={msg.prototypeScreens}
                                    onOpenStudio={() => selectView('studio')}
                                  />
                                )}

                              {/* Full Polyglot Code Projects + ZIP + GitHub Deploy Cards */}
                              {(msg.codeProjects && msg.codeProjects.length > 0
                                ? msg.codeProjects
                                : msg.codeProject
                                ? [msg.codeProject]
                                : []
                              ).map((proj) => (
                                <CodeProjectCard
                                  key={proj.id}
                                  project={proj}
                                  onOpenInStudio={openProjectInStudio}
                                />
                              ))}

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

                              {/* Controlled Application / External Links toggled in discussion */}
                              {msg.appLinks && msg.appLinks.length > 0 && (
                                <div className="mt-4 pt-3.5 border-t border-[#EFEFE9] dark:border-[#222A30] space-y-2.5">
                                  {msg.appLinks.map((lnk) => (
                                    <AppLinkControlCard
                                      key={lnk.id}
                                      item={lnk}
                                      busy={togglingChatLinkId === lnk.id}
                                      onToggle={handleToggleChatAppLink}
                                    />
                                  ))}
                                </div>
                              )}

                              {/* Gmail Read-Only Connect Prompt, Authenticated Platforms Inventory, Public OSINT & On-Demand Inbox Inventory */}
                              {msg.gmailAuthPrompt && (
                                <GmailConnectCard
                                  prompt={msg.gmailAuthPrompt}
                                  onPublicFootprint={(fp) =>
                                    setMessages((prev) =>
                                      prev.map((m) =>
                                        m.id === msg.id
                                          ? { ...m, emailPublicFootprint: fp }
                                          : m
                                      )
                                    )
                                  }
                                  onConnected={(info, prompt) =>
                                    handleGmailConnectFromPrompt(
                                      msg.id,
                                      info,
                                      prompt
                                    )
                                  }
                                />
                              )}

                              {msg.emailPublicFootprint && (
                                <EmailPublicFootprintCard
                                  data={msg.emailPublicFootprint}
                                />
                              )}

                              {msg.gmailPlatforms && (
                                <GmailPlatformsCard
                                  data={msg.gmailPlatforms}
                                  onRequestInboxInventory={(email) => {
                                    void handleSendText(
                                      `Fais l’inventaire des messages de la boîte de réception de ${email}`
                                    );
                                  }}
                                />
                              )}

                              {msg.gmailInbox && (
                                <GmailInboxCard
                                  data={msg.gmailInbox}
                                  loadingMore={loadingMoreInboxMsgId === msg.id}
                                  onLoadMore={(nextPageToken) =>
                                    handleLoadMoreInboxInChat(
                                      msg.id,
                                      msg.gmailInbox!,
                                      nextPageToken
                                    )
                                  }
                                />
                              )}

                              {/* International Phone Analysis & Authorized Own-Line SMS / Calls Inspection */}
                              {msg.phoneAuthPrompt && (
                                <PhoneConnectCard
                                  prompt={msg.phoneAuthPrompt}
                                  onConnected={(session, prompt) =>
                                    handlePhoneConnectFromPrompt(
                                      msg.id,
                                      session,
                                      prompt
                                    )
                                  }
                                />
                              )}

                              {msg.phoneAnalysis && !msg.phoneAuthPrompt && (
                                <PhoneAnalysisCard data={msg.phoneAnalysis} />
                              )}

                              {msg.phoneActivity && (
                                <PhoneActivityCard report={msg.phoneActivity} />
                              )}

                              {msg.phoneLocationShare && (
                                <PhoneLocationShareCard
                                  share={msg.phoneLocationShare}
                                  onUpdated={(updated) =>
                                    setMessages((prev) =>
                                      prev.map((m) =>
                                        m.id === msg.id
                                          ? { ...m, phoneLocationShare: updated }
                                          : m
                                      )
                                    )
                                  }
                                  onDeleted={() =>
                                    setMessages((prev) =>
                                      prev.map((m) =>
                                        m.id === msg.id
                                          ? { ...m, phoneLocationShare: undefined }
                                          : m
                                      )
                                    )
                                  }
                                />
                              )}

                              {msg.linkInventory && (
                                <LinkInventoryCard
                                  data={msg.linkInventory}
                                  cloning={cloningLinkMsgId === msg.id}
                                  cloneError={linkCloneErrorByMsgId[msg.id] ?? null}
                                  clonedResult={msg.linkClone ?? null}
                                  onClone={(opts) =>
                                    handleCloneLinkFromCard(msg.id, opts)
                                  }
                                />
                              )}

                              {msg.linkClone && (
                                <LinkCloneResultCard
                                  data={msg.linkClone}
                                  onOpenInStudio={openProjectInStudio}
                                />
                              )}

                              {msg.deviceInventoryPrompt && (
                                <DeviceInventoryChatCard
                                  prompt={msg.deviceInventoryPrompt}
                                  snapshot={deviceInventory}
                                  onSnapshotChange={setDeviceInventory}
                                  onSendFilesToSora={handleSendDeviceFilesToSora}
                                />
                              )}

                              {msg.ethicalHackingLesson && (
                                <EthicalHackingLessonCard
                                  lesson={msg.ethicalHackingLesson}
                                  onAskNextTopic={(topicPrompt) => {
                                    if (mode === 'voice') {
                                      setMode('mixed');
                                    }
                                    void handleSendText(topicPrompt);
                                  }}
                                />
                              )}

                              {msg.securityAuditReport && (
                                <SecurityAuditReportCard
                                  report={msg.securityAuditReport}
                                  onExportDeck={(deckPrompt) => {
                                    if (mode === 'voice') {
                                      setMode('mixed');
                                    }
                                    void handleSendText(deckPrompt);
                                  }}
                                />
                              )}

                              {msg.assetCartography && (
                                <AssetCartographyCard
                                  data={msg.assetCartography}
                                  onExportDeck={(deckPrompt) => {
                                    if (mode === 'voice') {
                                      setMode('mixed');
                                    }
                                    void handleSendText(deckPrompt);
                                  }}
                                />
                              )}

                              {msg.vulnerabilityAssessment && (
                                <VulnerabilityAssessmentCard
                                  data={msg.vulnerabilityAssessment}
                                  onExportDeck={(deckPrompt) => {
                                    if (mode === 'voice') {
                                      setMode('mixed');
                                    }
                                    void handleSendText(deckPrompt);
                                  }}
                                />
                              )}

                              {msg.academicThesis && (
                                <AcademicThesisCard
                                  data={msg.academicThesis}
                                  onAskSora={(followUpPrompt) => {
                                    if (mode === 'voice') {
                                      setMode('mixed');
                                    }
                                    void handleSendText(followUpPrompt);
                                  }}
                                />
                              )}

                              {msg.musicPerformance && (
                                <MusicPerformanceCard
                                  data={msg.musicPerformance}
                                  onAskSora={(followUpPrompt) => {
                                    if (mode === 'voice') {
                                      setMode('mixed');
                                    }
                                    void handleSendText(followUpPrompt);
                                  }}
                                />
                              )}

                              {msg.meetCard && (
                                <MeetMeetingCard
                                  data={msg.meetCard}
                                  onUpdateCard={(nextCard) => {
                                    setMessages((prev) =>
                                      prev.map((m) =>
                                        m.id === msg.id
                                          ? { ...m, meetCard: nextCard }
                                          : m
                                      )
                                    );
                                  }}
                                  onStartSoraVoice={() => {
                                    handleModeChange('voice');
                                  }}
                                  onOpenMeetPanel={() => {
                                    selectView('meet');
                                  }}
                                />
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
                                            className="max-w-full min-w-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] sm:min-h-0 rounded-lg bg-[#FAF9F6] dark:bg-[#1A2025] border border-[#E6E5DF] dark:border-[#262F35] hover:border-[#0F766E]/45 dark:hover:border-[#2DD4BF]/45 hover:bg-[#F3F8F6] dark:hover:bg-[#1E2A2A] text-[#18181B] dark:text-[#E5E7EB] hover:text-[#0F766E] dark:hover:text-[#2DD4BF] transition-colors"
                                          >
                                            <Globe className="w-3 h-3 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                                            <span className="truncate max-w-[180px] sm:max-w-[250px] font-medium">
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
                                <div className="mt-3 pt-2 border-t border-[#F4F4F0] dark:border-[#222A30] flex flex-wrap items-center gap-2 sm:gap-4">
                                  {!msg.isTranscript && (
                                    <>
                                      {tts.isSpeakingId === msg.id ? (
                                        <button
                                          type="button"
                                          onClick={tts.stop}
                                          className="min-h-[38px] sm:min-h-0 px-2 -mx-2 sm:px-0 sm:mx-0 inline-flex items-center gap-1.5 text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF] hover:underline cursor-pointer"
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
                                          className="min-h-[38px] sm:min-h-0 px-2 -mx-2 sm:px-0 sm:mx-0 inline-flex items-center gap-1.5 text-xs text-[#71717A] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-[#F1F0EA] transition-colors cursor-pointer"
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
                                    className="min-h-[38px] sm:min-h-0 px-2 sm:px-0 inline-flex items-center gap-1.5 text-xs text-[#71717A] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-[#F1F0EA] transition-colors cursor-pointer"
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
                        </Fragment>
                        );
                      })}
                      <div ref={messagesEndRef} />
                    </div>
                  )}
                </div>
              </div>

              {showScrollDown && messages.length > 0 && (
                <div className="pointer-events-none absolute inset-x-0 bottom-32 sm:bottom-24 flex justify-center z-10 px-4">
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
                <div className="relative z-10 px-3 min-[380px]:px-4 sm:px-6 lg:px-8 pt-2.5 pb-safe sm:pb-5 bg-gradient-to-t from-[#F5F4EF]/90 via-[#F5F4EF]/65 to-transparent dark:from-[#0E1113]/95 dark:via-[#0E1113]/70 dark:to-transparent shrink-0">
                  <div className="max-w-3xl xl:max-w-4xl mx-auto">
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
                            ) : att.kind === 'archive' ? (
                              <span className="w-8 h-8 rounded-lg bg-[#F3F7F5] dark:bg-[#152524] text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
                                <FileArchive className="w-4 h-4" />
                              </span>
                            ) : att.kind === 'document' ? (
                              <span className="w-8 h-8 rounded-lg bg-[#F3F7F5] dark:bg-[#152524] text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
                                {att.fileExtension === 'xlsx' ||
                                att.fileExtension === 'xls' ||
                                att.fileExtension === 'csv' ? (
                                  <FileSpreadsheet className="w-4 h-4" />
                                ) : (
                                  <FileText className="w-4 h-4" />
                                )}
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
                            <span className="truncate font-medium min-w-0">
                              {att.title}
                              {att.fileExtension && att.kind !== 'image' && att.kind !== 'video'
                                ? ` (.${att.fileExtension})`
                                : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setPendingAttachments((prev) =>
                                  prev.filter((p) => p.id !== att.id)
                                )
                              }
                              aria-label="Retirer cette pièce jointe"
                              className="min-w-[32px] min-h-[32px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-1 text-[#71717A] dark:text-[#9CA3AF] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5] rounded-md cursor-pointer shrink-0"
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
                      accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.zip,image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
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
                      className={`grid grid-cols-[auto_auto_1fr_auto_auto] sm:flex sm:items-end gap-x-1 gap-y-1 sm:gap-2 rounded-2xl p-2 transition-all duration-200 ${
                        isDraggingMedia
                          ? 'bg-[#F3F8F6] dark:bg-[#142322] border border-[#0F766E] dark:border-[#2DD4BF] shadow-[0_8px_28px_rgba(15,118,110,0.14)]'
                          : `bg-white/95 dark:bg-[#151B1F]/95 backdrop-blur-md border border-[#DCDAD1] dark:border-[#293238] shadow-[0_8px_30px_rgba(24,24,27,0.07)] dark:shadow-[0_10px_30px_rgba(0,0,0,0.45)] ${decorTokens.composerFocus}`
                      }`}
                    >
                      <button
                        type="button"
                        disabled={isUploadingMedia || isSending}
                        onClick={() => chatFileInputRef.current?.click()}
                        title="Joindre Word, PowerPoint, PDF, Excel, ZIP, image ou vidéo"
                        aria-label="Joindre un fichier ou média"
                        className="row-start-2 col-start-1 sm:row-auto sm:col-auto min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2.5 rounded-xl text-[#52525B] dark:text-[#9CA3AF] hover:text-[#0F766E] dark:hover:text-[#2DD4BF] hover:bg-[#F3F7F5] dark:hover:bg-[#1B2428] disabled:opacity-40 transition-colors shrink-0 cursor-pointer"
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
                        className={`row-start-2 col-start-2 sm:row-auto sm:col-auto min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-medium border transition-all shrink-0 cursor-pointer disabled:opacity-40 ${
                          webSearchEnabled
                            ? 'bg-[#EEF6F4] dark:bg-[#132927] border-[#0F766E]/30 dark:border-[#2DD4BF]/35 text-[#0F766E] dark:text-[#2DD4BF]'
                            : 'bg-transparent border-transparent text-[#71717A] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-[#F1F0EA] hover:bg-[#F4F3EE] dark:hover:bg-[#1B2227]'
                        }`}
                      >
                        <Globe className="w-4 h-4 shrink-0" />
                        <span className="hidden min-[380px]:inline">
                          {webSearchEnabled ? 'Web actif' : 'Web'}
                        </span>
                      </button>

                      <textarea
                        ref={textareaRef}
                        rows={1}
                        value={inputText}
                        onChange={(e) => setInputText(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder={
                          isDraggingMedia
                            ? 'Dépose tes fichiers ou médias ici...'
                            : isUploadingMedia
                            ? 'Analyse et envoi du fichier en cours...'
                            : mode === 'mixed'
                            ? 'Écris un message à Sora ou parle au micro...'
                            : 'Écris un message à Sora...'
                        }
                        className="row-start-1 col-span-5 sm:row-auto sm:col-auto w-full sm:w-auto sm:flex-1 min-w-0 resize-none px-2 py-1.5 sm:py-2 text-base sm:text-[15px] text-[#18181B] dark:text-[#F1F0EA] placeholder:text-[#71717A] dark:placeholder:text-[#7E8790] bg-transparent focus:outline-none max-h-32 sm:max-h-40 leading-relaxed"
                      />

                      {mode === 'text' && (
                        <button
                          type="button"
                          onClick={handleToggleMic}
                          title="Passer en mode Mixte et activer le micro"
                          aria-label="Activer le micro en mode Mixte"
                          className="row-start-2 col-start-4 sm:row-auto sm:col-auto justify-self-end min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2.5 rounded-xl text-[#52525B] dark:text-[#9CA3AF] hover:text-[#0F766E] dark:hover:text-[#2DD4BF] hover:bg-[#F3F7F5] dark:hover:bg-[#1B2428] transition-colors shrink-0 cursor-pointer"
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
                        className="row-start-2 col-start-5 sm:row-auto sm:col-auto justify-self-end min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2.5 rounded-xl bg-gradient-to-b from-[#117E75] to-[#0D665F] text-white hover:from-[#0F766E] hover:to-[#0B554F] disabled:opacity-35 transition-all shadow-[0_3px_10px_rgba(15,118,110,0.25)] shrink-0 cursor-pointer"
                      >
                        <ArrowUp className="w-5 h-5 sm:w-4 sm:h-4" />
                      </button>
                    </form>

                    <div className="mt-1.5 hidden sm:flex items-center justify-between px-1 text-[11px] text-[#71717A] dark:text-[#8A9199]">
                      <span>PDF, Word, PowerPoint, Excel, ZIP, images ou vidéos</span>
                      <span>
                        {mode === 'mixed'
                          ? 'Écrit et voix synchronisés'
                          : 'Entrée pour envoyer · Maj + Entrée pour une ligne'}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Contextual Right Panel (Floating Editorial Sheet on Desktop) */}
            {showSidePanel && (
              <aside className="hidden lg:flex w-72 xl:w-[340px] 2xl:w-[400px] lg:my-4 lg:mr-4 lg:rounded-2xl border border-[#E4E2DA] dark:border-[#242C32] bg-[#FCFBF8]/90 dark:bg-[#14191D]/95 backdrop-blur-sm shadow-[0_6px_24px_rgba(24,24,27,0.035)] dark:shadow-[0_10px_28px_rgba(0,0,0,0.35)] flex-col shrink-0 min-h-0 overflow-hidden">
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
                    <span className="text-[#71717A] dark:text-[#8A9199] shrink-0">
                      Voix :
                    </span>
                    {voices.length > 1 ? (
                      <select
                        id="sidebar-voice-select"
                        aria-label="Voix de Sora"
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
                    ) : (
                      <span className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white dark:bg-[#1A2025] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg text-[#18181B] dark:text-[#F1F0EA] font-medium truncate">
                        {voices[0]?.label || 'Sora · Voix humaine apaisée'}
                      </span>
                    )}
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
          className="fixed inset-0 z-50 xl:hidden flex items-end sm:items-center justify-center bg-black/40 dark:bg-black/65 backdrop-blur-xs sm:p-4"
          onClick={() => setMobileNavOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[88dvh] overflow-y-auto bg-white dark:bg-[#151A1E] rounded-t-3xl sm:rounded-3xl border-t sm:border border-[#E5E4DE] dark:border-[#252D33] px-4 sm:px-5 pt-3 pb-safe"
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
                    id: 'meet' as ActiveView,
                    label: 'Réunions Meet',
                    desc: 'Visios Google Meet à deux ou en groupe',
                    Icon: Video,
                  },
                  {
                    id: 'studio' as ActiveView,
                    label: 'Studio Code',
                    desc: `${codeProjects.length} projet${codeProjects.length > 1 ? 's' : ''} · Prototypes, ZIP & GitHub`,
                    Icon: Code2,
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
          className="fixed inset-0 z-50 lg:hidden flex items-end justify-center bg-black/40 dark:bg-black/65 backdrop-blur-xs sm:p-4"
          onClick={() => setMobileContextOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Contexte et mémoire"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[88dvh] bg-white dark:bg-[#151A1E] rounded-t-3xl sm:rounded-3xl border-t sm:border border-[#E5E4DE] dark:border-[#252D33] flex flex-col overflow-hidden"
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
                {voices.length > 1 ? (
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
                ) : (
                  <div className="w-full px-3 py-2.5 text-sm bg-[#F6F6F3] dark:bg-[#1A2025] border border-[#DCDCD5] dark:border-[#2C353C] rounded-xl text-[#18181B] dark:text-[#F1F0EA]">
                    <span className="font-medium">
                      {voices[0]?.label || 'Sora · Voix humaine apaisée'}
                    </span>
                    <span className="block text-xs text-[#71717A] dark:text-[#9CA3AF] mt-0.5">
                      {voices[0]?.description ||
                        'Voix humaine féminine française, naturelle, calme et apaisée'}
                    </span>
                  </div>
                )}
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

      <DuoAlbumModal
        open={albumOpen}
        onClose={() => setAlbumOpen(false)}
        selectedLockPortrait={selectedLockPortrait}
        onSelectLockPortrait={handleSelectLockPortrait}
        favorites={favoritePortraits}
        onToggleFavorite={handleToggleFavoritePortrait}
        effectsEnabled={duoEffectsEnabled}
        onToggleEffects={handleToggleDuoEffects}
      />
    </div>
  );
}
