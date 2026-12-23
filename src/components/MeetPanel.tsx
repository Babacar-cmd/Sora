import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  LogOut,
  Mic,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import type {
  MeetAccessType,
  MeetScheduledEvent,
  MeetSpaceResult,
} from '../types/sora';
import { getAuthHeaders, onGmailSessionChange } from '../utils/authSession';
import {
  GmailPopupAuthError,
  getCachedGmailAuthState,
  googleSignInForWorkspace,
  logoutGmail,
} from '../utils/gmailAuth';
import { GoogleAuthErrorHelp } from './GoogleAuthErrorHelp';
import { GoogleSignInButton } from './GoogleSignInButton';
import { SoraMeetingRoom } from './SoraMeetingRoom';
import type {
  LiveConnectionState,
  MeetingListenState,
  MeetingMode,
} from '../hooks/useSoraLiveAudio';
import type { ChatMessage } from '../types/sora';

interface MeetPanelProps {
  connectionState: LiveConnectionState;
  liveError: string | null;
  statusNotice?: string | null;
  isSoraSpeaking: boolean;
  meetingListenState: MeetingListenState;
  meetingMode: MeetingMode;
  meetingParticipants: string[];
  onMeetingConfigChange: (
    mode: MeetingMode,
    participants: string[],
    title?: string
  ) => void;
  onInviteSoraToSpeak: () => void;
  micLevel: number;
  micEnabled: boolean;
  soraVoiceEnabled: boolean;
  messages: ChatMessage[];
  onConnectLive: () => void;
  onDisconnectLive: () => void;
  onToggleMic: () => void;
  onToggleSoraVoice: () => void;
  onInterruptSora: () => void;
  onSendInMeetingMessage: (text: string) => void;
  onStartSoraVoice: () => void;
  onAskSora: (prompt: string) => void;
}

type PendingActionModal =
  | {
      kind: 'create';
      summary: string;
      description: string;
      startIso: string;
      endIso: string;
      timeZone: string;
      attendees: string[];
      participantMode: 'duet' | 'group';
    }
  | {
      kind: 'update';
      eventId: string;
      summary: string;
      description: string;
      startIso: string;
      endIso: string;
      timeZone: string;
      attendees: string[];
    }
  | {
      kind: 'delete';
      event: MeetScheduledEvent;
    };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i;

function getDefaultDateTimeValues(): {
  date: string;
  startTime: string;
  endTime: string;
} {
  const now = new Date();
  const start = new Date(now.getTime() + 30 * 60 * 1000);
  start.setMinutes(Math.ceil(start.getMinutes() / 15) * 15, 0, 0);
  const end = new Date(start.getTime() + 45 * 60 * 1000);

  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(
    start.getDate()
  )}`;
  const startTime = `${pad(start.getHours())}:${pad(start.getMinutes())}`;
  const endTime = `${pad(end.getHours())}:${pad(end.getMinutes())}`;
  return { date, startTime, endTime };
}

function formatEventDateTime(startIso?: string, endIso?: string, timeZone?: string): string {
  if (!startIso) return 'Horaire non précisé';
  const start = new Date(startIso);
  if (Number.isNaN(start.getTime())) return startIso;
  const tz = timeZone || undefined;
  const day = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: tz,
  }).format(start);
  const t1 = new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: tz,
  }).format(start);
  if (!endIso) return `${day} · ${t1}`;
  const end = new Date(endIso);
  if (Number.isNaN(end.getTime())) return `${day} · ${t1}`;
  const t2 = new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: tz,
  }).format(end);
  return `${day} · ${t1} – ${t2}`;
}

export function MeetPanel({
  connectionState,
  liveError,
  statusNotice,
  isSoraSpeaking,
  meetingListenState,
  meetingMode,
  meetingParticipants,
  onMeetingConfigChange,
  onInviteSoraToSpeak,
  micLevel,
  micEnabled,
  soraVoiceEnabled,
  messages,
  onConnectLive,
  onDisconnectLive,
  onToggleMic,
  onToggleSoraVoice,
  onInterruptSora,
  onSendInMeetingMessage,
  onStartSoraVoice,
  onAskSora,
}: MeetPanelProps) {
  const [authState, setAuthState] = useState(() => getCachedGmailAuthState());
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authPopupError, setAuthPopupError] = useState<GmailPopupAuthError | null>(null);

  // Integrated Babacar & Sora meeting room state
  const [roomOpen, setRoomOpen] = useState(false);
  const [roomTitle, setRoomTitle] = useState('Réunion face à face · Babacar & Sora');
  const [roomExternalMeetUrl, setRoomExternalMeetUrl] = useState<string | undefined>(undefined);

  const openSoraRoom = (opts?: {
    title?: string;
    externalMeetUrl?: string;
    autoConnect?: boolean;
    mode?: MeetingMode;
    participants?: string[];
  }) => {
    const nextTitle = opts?.title || 'Réunion face à face · Babacar & Sora';
    const nextMode: MeetingMode =
      opts?.mode ?? (opts?.externalMeetUrl ? 'group' : 'duet');
    const nextParticipants = opts?.participants ?? [];
    setRoomTitle(nextTitle);
    setRoomExternalMeetUrl(opts?.externalMeetUrl);
    onMeetingConfigChange(nextMode, nextParticipants, nextTitle);
    setRoomOpen(true);
    if (opts?.autoConnect && connectionState === 'idle') {
      onConnectLive();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const [events, setEvents] = useState<MeetScheduledEvent[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [eventsError, setEventsError] = useState<string | null>(null);

  const [instantSpace, setInstantSpace] = useState<MeetSpaceResult | null>(null);
  const [creatingSpaceMode, setCreatingSpaceMode] = useState<'duet' | 'group' | null>(null);
  const [spaceAccessType, setSpaceAccessType] = useState<MeetAccessType>('TRUSTED');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Schedule / Edit form
  const defaults = getDefaultDateTimeValues();
  const browserTz =
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Dakar';
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [participantMode, setParticipantMode] = useState<'duet' | 'group'>('duet');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(defaults.date);
  const [startTime, setStartTime] = useState(defaults.startTime);
  const [endTime, setEndTime] = useState(defaults.endTime);
  const [timeZone, setTimeZone] = useState(browserTz);
  const [guestInput, setGuestInput] = useState('');
  const [guests, setGuests] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // Confirmation modal (mandatory for create/update/delete mutating Calendar actions)
  const [pendingModal, setPendingModal] = useState<PendingActionModal | null>(null);
  const [modalBusy, setModalBusy] = useState(false);

  useEffect(() => {
    return onGmailSessionChange(() => {
      setAuthState(getCachedGmailAuthState());
    });
  }, []);

  const fetchEvents = useCallback(async () => {
    const cached = getCachedGmailAuthState();
    if (!cached.connected) return;
    setLoadingEvents(true);
    setEventsError(null);
    try {
      const res = await fetch('/api/meet/events', {
        headers: getAuthHeaders(),
      });
      const json = (await res.json()) as {
        events?: MeetScheduledEvent[];
        error?: string;
        code?: string;
      };
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          setEventsError(
            json.error ||
              'Votre autorisation Google Meet / Calendar doit être renouvelée. Reconnectez-vous avec Google.'
          );
          return;
        }
        throw new Error(json.error || 'Impossible de charger les réunions.');
      }
      setEvents(json.events ?? []);
    } catch (err) {
      setEventsError(
        err instanceof Error
          ? err.message
          : 'Erreur lors de la récupération de votre agenda.'
      );
    } finally {
      setLoadingEvents(false);
    }
  }, []);

  useEffect(() => {
    if (authState.connected) {
      void fetchEvents();
    } else {
      setEvents([]);
      setInstantSpace(null);
    }
  }, [authState.connected, fetchEvents]);

  const handleSignIn = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    setAuthPopupError(null);
    try {
      await googleSignInForWorkspace();
      setAuthState(getCachedGmailAuthState());
    } catch (err) {
      if (err instanceof GmailPopupAuthError) {
        setAuthPopupError(err);
        setAuthNotice(err.message);
      } else {
        setAuthNotice(
          err instanceof Error
            ? err.message
            : 'La connexion Google a été annulée ou bloquée. Autorise les fenêtres pop-up et réessaie.'
        );
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignOut = async () => {
    await logoutGmail();
    setAuthState(getCachedGmailAuthState());
    setEvents([]);
    setInstantSpace(null);
    setStatusBanner(null);
    setEventsError(null);
  };

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setStatusBanner('Impossible de copier automatiquement le lien.');
    }
  };

  const handleCreateInstantSpace = async (mode: 'duet' | 'group') => {
    setCreatingSpaceMode(mode);
    setEventsError(null);
    setStatusBanner(null);
    try {
      const res = await fetch('/api/meet/spaces', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          title:
            mode === 'duet'
              ? 'Salon instantané · Babacar & Sora'
              : 'Réunion instantanée de groupe · Babacar & Sora',
          participantMode: mode,
          accessType: mode === 'group' ? 'OPEN' : spaceAccessType,
        }),
      });
      const json = (await res.json()) as {
        space?: MeetSpaceResult;
        error?: string;
      };
      if (!res.ok || !json.space) {
        throw new Error(json.error || 'Création du salon Google Meet impossible.');
      }
      setInstantSpace(json.space);
      setStatusBanner(
        mode === 'duet'
          ? 'Salon Meet à deux prêt ! Rejoins-le et active le compagnon vocal Sora.'
          : 'Salon Meet de groupe prêt ! Partage le lien avec les participants.'
      );
    } catch (err) {
      setEventsError(
        err instanceof Error ? err.message : 'Erreur lors de la création du salon.'
      );
    } finally {
      setCreatingSpaceMode(null);
    }
  };

  const addGuestFromInput = () => {
    const rawParts = guestInput
      .split(/[,;\s]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (rawParts.length === 0) return;

    const invalid = rawParts.find((e) => !EMAIL_RE.test(e));
    if (invalid) {
      setFormError(`Adresse e-mail invalide : ${invalid}`);
      return;
    }

    setGuests((prev) => {
      const merged = new Set(prev);
      for (const e of rawParts) merged.add(e);
      return Array.from(merged).slice(0, 50);
    });
    setGuestInput('');
    setFormError(null);
  };

  const resetForm = () => {
    const next = getDefaultDateTimeValues();
    setEditingEventId(null);
    setTitle('');
    setDescription('');
    setDate(next.date);
    setStartTime(next.startTime);
    setEndTime(next.endTime);
    setGuests([]);
    setGuestInput('');
    setFormError(null);
  };

  const startEditEvent = (ev: MeetScheduledEvent) => {
    setEditingEventId(ev.id);
    setTitle(ev.summary);
    setDescription(ev.description || '');
    setTimeZone(ev.timeZone || browserTz);
    const start = new Date(ev.startIso);
    const end = new Date(ev.endIso);
    const pad = (n: number) => String(n).padStart(2, '0');
    if (!Number.isNaN(start.getTime())) {
      setDate(
        `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(
          start.getDate()
        )}`
      );
      setStartTime(`${pad(start.getHours())}:${pad(start.getMinutes())}`);
    }
    if (!Number.isNaN(end.getTime())) {
      setEndTime(`${pad(end.getHours())}:${pad(end.getMinutes())}`);
    }
    const nonOrg = ev.attendees.filter((a) => !a.organizer).map((a) => a.email);
    setGuests(nonOrg);
    setParticipantMode(nonOrg.length > 0 ? 'group' : 'duet');
    setFormError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setStatusBanner(null);

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormError('Indique un titre pour la réunion.');
      return;
    }

    const startDate = new Date(`${date}T${startTime}:00`);
    const endDate = new Date(`${date}T${endTime}:00`);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      setFormError('Vérifie la date et les horaires de la réunion.');
      return;
    }
    if (endDate.getTime() <= startDate.getTime()) {
      setFormError('L’heure de fin doit être après l’heure de début.');
      return;
    }

    const finalGuests = participantMode === 'group' ? [...guests] : [];
    if (participantMode === 'group' && guestInput.trim()) {
      const candidate = guestInput.trim().toLowerCase();
      if (!EMAIL_RE.test(candidate)) {
        setFormError(`Adresse e-mail invalide : ${candidate}`);
        return;
      }
      if (!finalGuests.includes(candidate)) {
        finalGuests.push(candidate);
      }
      setGuests(finalGuests);
      setGuestInput('');
    }

    if (editingEventId) {
      setPendingModal({
        kind: 'update',
        eventId: editingEventId,
        summary: cleanTitle,
        description: description.trim(),
        startIso: startDate.toISOString(),
        endIso: endDate.toISOString(),
        timeZone,
        attendees: finalGuests,
      });
    } else {
      setPendingModal({
        kind: 'create',
        summary: cleanTitle,
        description: description.trim(),
        startIso: startDate.toISOString(),
        endIso: endDate.toISOString(),
        timeZone,
        attendees: finalGuests,
        participantMode,
      });
    }
  };

  const handleConfirmModal = async () => {
    if (!pendingModal) return;
    setModalBusy(true);
    setEventsError(null);
    try {
      if (pendingModal.kind === 'create') {
        const res = await fetch('/api/meet/events', {
          method: 'POST',
          headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            summary: pendingModal.summary,
            description: pendingModal.description,
            startIso: pendingModal.startIso,
            endIso: pendingModal.endIso,
            timeZone: pendingModal.timeZone,
            attendees: pendingModal.attendees,
            sendNotifications: pendingModal.attendees.length > 0,
          }),
        });
        const json = (await res.json()) as {
          event?: MeetScheduledEvent;
          error?: string;
        };
        if (!res.ok || !json.event) {
          throw new Error(json.error || 'Échec de la création de la réunion.');
        }
        setStatusBanner(
          pendingModal.attendees.length > 0
            ? `Réunion « ${json.event.summary} » créée et invitations envoyées.`
            : `Réunion à deux « ${json.event.summary} » créée avec son lien Meet.`
        );
        resetForm();
        await fetchEvents();
      } else if (pendingModal.kind === 'update') {
        const res = await fetch(
          `/api/meet/events/${encodeURIComponent(pendingModal.eventId)}`,
          {
            method: 'PATCH',
            headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({
              summary: pendingModal.summary,
              description: pendingModal.description,
              startIso: pendingModal.startIso,
              endIso: pendingModal.endIso,
              timeZone: pendingModal.timeZone,
              attendees: pendingModal.attendees,
              sendNotifications: pendingModal.attendees.length > 0,
            }),
          }
        );
        const json = (await res.json()) as {
          event?: MeetScheduledEvent;
          error?: string;
        };
        if (!res.ok || !json.event) {
          throw new Error(json.error || 'Échec de la mise à jour.');
        }
        setStatusBanner(`Réunion « ${json.event.summary} » mise à jour.`);
        resetForm();
        await fetchEvents();
      } else if (pendingModal.kind === 'delete') {
        const res = await fetch(
          `/api/meet/events/${encodeURIComponent(pendingModal.event.id)}`,
          {
            method: 'DELETE',
            headers: getAuthHeaders(),
          }
        );
        if (!res.ok) {
          const json = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(json.error || 'Impossible d’annuler cette réunion.');
        }
        setStatusBanner(`Réunion « ${pendingModal.event.summary} » annulée.`);
        if (editingEventId === pendingModal.event.id) {
          resetForm();
        }
        await fetchEvents();
      }
      setPendingModal(null);
    } catch (err) {
      setEventsError(
        err instanceof Error ? err.message : 'Une erreur est survenue.'
      );
      setPendingModal(null);
    } finally {
      setModalBusy(false);
    }
  };

  // Active integrated Sora meeting room (works both signed-in and signed-out of Google!)
  if (roomOpen) {
    return (
      <div className="max-w-[1440px] mx-auto px-2.5 sm:px-5 lg:px-6 py-2.5 sm:py-3.5">
        <SoraMeetingRoom
          meetingTitle={roomTitle}
          externalMeetUrl={roomExternalMeetUrl}
          connectionState={connectionState}
          liveError={liveError}
          statusNotice={statusNotice}
          isSoraSpeaking={isSoraSpeaking}
          meetingListenState={meetingListenState}
          meetingMode={meetingMode}
          meetingParticipants={meetingParticipants}
          onMeetingConfigChange={(nextMode, nextParticipants) =>
            onMeetingConfigChange(nextMode, nextParticipants, roomTitle)
          }
          onInviteSoraToSpeak={onInviteSoraToSpeak}
          micLevel={micLevel}
          micEnabled={micEnabled}
          soraVoiceEnabled={soraVoiceEnabled}
          messages={messages}
          onConnect={onConnectLive}
          onDisconnect={onDisconnectLive}
          onToggleMic={onToggleMic}
          onToggleSoraVoice={onToggleSoraVoice}
          onInterruptSora={onInterruptSora}
          onSendMessage={onSendInMeetingMessage}
          onCloseRoom={() => {
            onMeetingConfigChange('duet', [], '');
            setRoomOpen(false);
          }}
          onRequestSummary={(notes) => {
            onMeetingConfigChange('duet', [], '');
            setRoomOpen(false);
            onAskSora(
              `Fais-moi un compte-rendu structuré (points clés, décisions prises et prochaines actions) de notre réunion « ${roomTitle} ».${
                notes.trim() ? `\n\nNotes prises pendant la réunion :\n${notes.trim()}` : ''
              }`
            );
          }}
        />
      </div>
    );
  }

  // Signed-out connect screen (no fake/mocked meetings ever shown)
  if (!authState.connected) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        {/* Direct Integrated Room with Sora — available immediately without Google login */}
        <div className="rounded-3xl border border-[#0F766E]/35 dark:border-[#2DD4BF]/30 bg-gradient-to-br from-[#0F2422] via-[#131D22] to-[#11171B] p-6 sm:p-8 text-white shadow-[0_14px_38px_rgba(0,0,0,0.28)] flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="min-w-0 flex-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-[#2DD4BF]">
              <span className="w-2 h-2 rounded-full bg-[#2DD4BF] animate-pulse" />
              <span>Salle intégrée · Sora est présente en direct</span>
            </div>
            <h1 className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight text-white">
              Réunion face à face · Babacar &amp; Sora
            </h1>
            <p className="mt-2 text-sm text-[#B8C4CC] max-w-xl leading-relaxed">
              Rejoins directement Sora dans cette salle de visioconférence intégrée (micro, caméra,
              partage d’écran, discussion en direct et prise de notes).
            </p>
          </div>
          <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => openSoraRoom({ autoConnect: true, mode: 'duet' })}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold rounded-2xl bg-[#0F766E] hover:bg-[#149187] text-white transition-colors shrink-0 cursor-pointer"
            >
              <Video className="w-4 h-4" />
              <span>Démarrer à deux avec Sora</span>
            </button>
            <button
              type="button"
              onClick={() =>
                openSoraRoom({
                  title: 'Réunion de groupe · Écoute discrète Sora',
                  autoConnect: true,
                  mode: 'group',
                })
              }
              className="min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-2xl border border-[#2DD4BF]/35 bg-white/[0.04] hover:bg-white/[0.1] text-[#7CE8DA] transition-colors shrink-0 cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" />
              <span>Mode groupe (écoute discrète)</span>
            </button>
          </div>
        </div>

        <div className="rounded-3xl border border-[#E4E2DA] dark:border-[#262F35] bg-gradient-to-br from-white via-[#FCFBF8] to-[#F2F7F6] dark:from-[#151B1F] dark:via-[#14191D] dark:to-[#111A19] p-6 sm:p-9 shadow-[0_12px_36px_rgba(24,24,27,0.05)] text-center">
          <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#18181B] dark:text-[#F5F4EF]">
            Inviter d’autres personnes avec Google Meet
          </h2>
          <p className="mt-2.5 text-sm text-[#52525B] dark:text-[#A1A8B0] max-w-xl mx-auto leading-relaxed">
            Connecte ton compte Google pour créer des liens Google Meet externes et planifier des
            réunions de groupe dans Google Calendar. Note : Google n’autorise pas Sora à entrer en
            vidéo à l’intérieur de meet.google.com — utilise la salle intégrée ci-dessus pour échanger directement avec elle.
          </p>

          <div className="mt-6 flex flex-col items-center gap-3.5">
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <GoogleSignInButton
                label="Se connecter avec Google"
                loading={isLoggingIn}
                onClick={() => void handleSignIn()}
              />
              <button
                type="button"
                onClick={onStartSoraVoice}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border border-[#0F766E]/35 dark:border-[#2DD4BF]/35 text-[#0F766E] dark:text-[#2DD4BF] hover:bg-[#0F766E]/8 transition-colors cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>Discussion vocale</span>
              </button>
            </div>
            {authNotice && (
              <GoogleAuthErrorHelp
                message={authNotice}
                popupError={authPopupError}
              />
            )}
            <p className="text-[11.5px] text-[#71717A] dark:text-[#9CA3AF]">
              Services utilisés : Google Meet et Google Calendar (ainsi que Gmail lecture seule déjà activé).
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E5E4DE] dark:border-[#222A30]">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.06em] text-[#0F766E] dark:text-[#2DD4BF]">
            Collaboration vidéo · Google Meet &amp; Calendar
          </div>
          <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-[#18181B] dark:text-[#F5F4EF]">
            Réunions de Babacar &amp; Sora
          </h1>
          <p className="mt-1 text-sm text-[#52525B] dark:text-[#A1A8B0]">
            Connecté avec <span className="font-medium text-[#18181B] dark:text-[#F1F0EA]">{authState.email}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onStartSoraVoice}
            className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-[#0F766E] text-white hover:bg-[#115E59] transition-colors cursor-pointer"
          >
            <Mic className="w-3.5 h-3.5" />
            <span>Compagnon vocal Sora</span>
          </button>
          <button
            type="button"
            onClick={() => void fetchEvents()}
            disabled={loadingEvents}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl border border-[#DCDAD1] dark:border-[#2C353C] bg-white dark:bg-[#171D22] text-[#18181B] dark:text-[#F1F0EA] hover:bg-[#EFEFE9] dark:hover:bg-[#20282E] transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingEvents ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border border-[#DCDAD1] dark:border-[#2C353C] text-[#52525B] dark:text-[#CBD5E1] hover:bg-[#EFEFE9] dark:hover:bg-[#20282E] transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Déconnecter</span>
          </button>
        </div>
      </div>

      {/* Notices */}
      {statusBanner && (
        <div className="rounded-xl border border-[#0F766E]/30 bg-[#F0FBF9] dark:bg-[#122624] px-4 py-3 text-xs font-medium text-[#0F524C] dark:text-[#7CE8DA] flex items-center justify-between gap-2">
          <span>{statusBanner}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="p-0.5 hover:opacity-75 cursor-pointer"
            aria-label="Fermer la notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {eventsError && (
        <div className="rounded-xl border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2C1618] px-4 py-3 text-xs text-[#B91C1C] dark:text-[#FCA5A5] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{eventsError}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleSignIn()}
              className="px-2.5 py-1 rounded-lg bg-white/80 dark:bg-black/30 font-medium hover:underline cursor-pointer"
            >
              Reconnecter Google
            </button>
            <button
              type="button"
              onClick={() => void fetchEvents()}
              className="px-2.5 py-1 rounded-lg font-medium hover:underline cursor-pointer"
            >
              Réessayer
            </button>
          </div>
        </div>
      )}

      {/* Primary Feature: Integrated Meeting Room WITH Sora */}
      <section className="rounded-3xl border border-[#0F766E]/35 dark:border-[#2DD4BF]/30 bg-gradient-to-br from-[#0F2422] via-[#131D22] to-[#11171B] p-5 sm:p-7 text-white shadow-[0_14px_34px_rgba(0,0,0,0.22)] flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="min-w-0 flex-1">
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#2DD4BF]">
            <span className="w-2 h-2 rounded-full bg-[#2DD4BF] animate-pulse" />
            <span>Réunion à deux · Sora est ici en direct</span>
          </div>
          <h2 className="mt-1.5 text-xl sm:text-2xl font-semibold tracking-tight text-white">
            Salle de réunion intégrée · Babacar &amp; Sora
          </h2>
          <p className="mt-1.5 text-xs sm:text-sm text-[#B8C4CC] max-w-2xl leading-relaxed">
            C’est ici que tu retrouves Sora en face à face (voix en direct, caméra, partage d’écran,
            discussion et compte-rendu automatique). Google n’autorise pas les assistants externes à
            rejoindre directement la vidéo à l’intérieur de <span className="font-mono text-[#E2E8F0]">meet.google.com</span>.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => openSoraRoom({ autoConnect: true, mode: 'duet' })}
            className="min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-3 text-xs sm:text-sm font-semibold rounded-2xl bg-[#0F766E] hover:bg-[#149187] text-white transition-colors shrink-0 cursor-pointer"
          >
            <Video className="w-4 h-4" />
            <span>Ouvrir à deux avec Sora</span>
          </button>
          <button
            type="button"
            onClick={() =>
              openSoraRoom({
                title: 'Réunion de groupe · Écoute discrète Sora',
                autoConnect: true,
                mode: 'group',
              })
            }
            className="min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-2xl border border-[#2DD4BF]/35 bg-white/[0.04] hover:bg-white/[0.1] text-[#7CE8DA] transition-colors shrink-0 cursor-pointer"
          >
            <Users className="w-3.5 h-3.5" />
            <span>Mode groupe (écoute discrète)</span>
          </button>
        </div>
      </section>

      {/* External Google Meet Rooms (for inviting human participants) */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[#E4E2DA] dark:border-[#262F35] bg-white dark:bg-[#151B1F] p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#0F766E] dark:text-[#2DD4BF]">
              <Video className="w-4 h-4" />
              <span>Google Meet externe · Privé</span>
            </div>
            <h2 className="mt-2 text-base font-semibold text-[#18181B] dark:text-[#F5F4EF]">
              Lien Google Meet privé (sans Sora dans la salle Meet)
            </h2>
            <p className="mt-1 text-xs text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
              Crée un vrai salon <span className="font-mono">meet.google.com</span> pour inviter une
              personne externe. Garde la salle intégrée ci-dessus ouverte si tu veux Sora avec toi en parallèle.
            </p>
            <div className="mt-3 flex items-center gap-2">
              <label htmlFor="meet-access-type" className="text-[11.5px] text-[#71717A] dark:text-[#9CA3AF]">
                Accès :
              </label>
              <select
                id="meet-access-type"
                value={spaceAccessType}
                onChange={(e) => setSpaceAccessType(e.target.value as MeetAccessType)}
                className="text-xs rounded-lg border border-[#DCDAD1] dark:border-[#2C353C] bg-[#FAF9F6] dark:bg-[#1A2126] px-2.5 py-1 text-[#18181B] dark:text-[#F1F0EA]"
              >
                <option value="TRUSTED">Personnes invitées / de confiance</option>
                <option value="RESTRICTED">Sur approbation stricte</option>
                <option value="OPEN">Ouvert avec le lien</option>
              </select>
            </div>
          </div>
          <button
            type="button"
            disabled={creatingSpaceMode !== null}
            onClick={() => void handleCreateInstantSpace('duet')}
            className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl border border-[#0F766E]/40 text-[#0F766E] dark:text-[#2DD4BF] hover:bg-[#0F766E]/8 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {creatingSpaceMode === 'duet' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ExternalLink className="w-4 h-4" />
            )}
            <span>Créer un lien Google Meet privé</span>
          </button>
        </div>

        <div className="rounded-2xl border border-[#E4E2DA] dark:border-[#262F35] bg-white dark:bg-[#151B1F] p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#9A6A32] dark:text-[#E5B77E]">
              <Users className="w-4 h-4" />
              <span>Google Meet externe · Groupe</span>
            </div>
            <h2 className="mt-2 text-base font-semibold text-[#18181B] dark:text-[#F5F4EF]">
              Réunion avec d’autres personnes
            </h2>
            <p className="mt-1 text-xs text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
              Génère immédiatement un lien Google Meet ouvert au partage pour inviter des
              collaborateurs, des amis ou ton équipe (avec Sora disponible en compagnon parallèle ici).
            </p>
          </div>
          <button
            type="button"
            disabled={creatingSpaceMode !== null}
            onClick={() => void handleCreateInstantSpace('group')}
            className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-[#18181B] dark:bg-[#243038] text-white hover:bg-[#27272A] dark:hover:bg-[#2F3F49] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {creatingSpaceMode === 'group' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <UserPlus className="w-4 h-4" />
            )}
            <span>Créer un Meet ouvert au groupe</span>
          </button>
        </div>
      </section>

      {/* Active Instant Space Banner */}
      {instantSpace && (
        <section className="rounded-2xl border border-[#0F766E]/35 dark:border-[#2DD4BF]/35 bg-gradient-to-r from-[#F0FAF8] via-white to-[#F4F8F7] dark:from-[#122422] dark:via-[#151D20] dark:to-[#111A1B] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[#0F766E] dark:text-[#2DD4BF]">
              Lien Google Meet externe prêt · Code {instantSpace.meetingCode}
            </div>
            <h3 className="mt-0.5 text-base font-semibold text-[#18181B] dark:text-[#F5F4EF]">
              {instantSpace.title}
            </h3>
            <p className="mt-1 text-xs font-mono text-[#52525B] dark:text-[#A1A8B0] break-all">
              {instantSpace.meetingUri}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                openSoraRoom({
                  title: instantSpace.title,
                  externalMeetUrl: instantSpace.meetingUri,
                  mode: instantSpace.participantMode === 'group' ? 'group' : 'duet',
                  autoConnect: true,
                })
              }
              className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-[#0F766E] text-white hover:bg-[#115E59] cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Ouvrir la salle Sora liée</span>
            </button>
            <a
              href={instantSpace.meetingUri}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl border border-[#0F766E]/40 text-[#0F766E] dark:text-[#2DD4BF] hover:bg-[#0F766E]/8"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Ouvrir Meet</span>
            </a>
            <button
              type="button"
              onClick={() => void handleCopy(instantSpace.meetingUri, 'active-space')}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl border border-[#DCDAD1] dark:border-[#2C353C] bg-white dark:bg-[#182024] text-[#18181B] dark:text-[#F1F0EA] hover:bg-[#F5F4F0] cursor-pointer"
            >
              {copiedId === 'active-space' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#0F766E]" />
                  <span>Copié</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copier</span>
                </>
              )}
            </button>
          </div>
        </section>
      )}

      {/* Main 2-column grid: Schedule Form + Upcoming Events */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Schedule Form */}
        <section className="lg:col-span-5 rounded-2xl border border-[#E4E2DA] dark:border-[#262F35] bg-white dark:bg-[#151B1F] p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-semibold text-[#18181B] dark:text-[#F5F4EF] flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
              <span>{editingEventId ? 'Modifier la réunion' : 'Planifier une réunion'}</span>
            </h2>
            {editingEventId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs text-[#71717A] hover:text-[#18181B] dark:hover:text-white cursor-pointer"
              >
                Annuler l’édition
              </button>
            )}
          </div>

          <form onSubmit={handleSubmitForm} className="space-y-4">
            {/* Mode toggle */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F2F1EC] dark:bg-[#1A2126]">
              <button
                type="button"
                onClick={() => setParticipantMode('duet')}
                className={`py-2 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  participantMode === 'duet'
                    ? 'bg-white dark:bg-[#263138] text-[#18181B] dark:text-white shadow-sm'
                    : 'text-[#52525B] dark:text-[#9CA3AF]'
                }`}
              >
                À deux (Babacar &amp; Sora)
              </button>
              <button
                type="button"
                onClick={() => setParticipantMode('group')}
                className={`py-2 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  participantMode === 'group'
                    ? 'bg-white dark:bg-[#263138] text-[#18181B] dark:text-white shadow-sm'
                    : 'text-[#52525B] dark:text-[#9CA3AF]'
                }`}
              >
                Avec d’autres personnes
              </button>
            </div>

            <div>
              <label htmlFor="meet-title" className="block text-xs font-medium text-[#3F3F46] dark:text-[#CBD5E1] mb-1">
                Titre de la réunion
              </label>
              <input
                id="meet-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  participantMode === 'duet'
                    ? 'Point projet avec Sora'
                    : 'Réunion d’équipe · Lancement'
                }
                className="w-full rounded-xl border border-[#DCDAD1] dark:border-[#2C353C] bg-[#FAF9F6] dark:bg-[#111619] px-3 py-2 text-sm text-[#18181B] dark:text-[#F5F4EF] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/40"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-3">
                <label htmlFor="meet-date" className="block text-xs font-medium text-[#3F3F46] dark:text-[#CBD5E1] mb-1">
                  Date
                </label>
                <input
                  id="meet-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-xl border border-[#DCDAD1] dark:border-[#2C353C] bg-[#FAF9F6] dark:bg-[#111619] px-3 py-2 text-sm text-[#18181B] dark:text-[#F5F4EF]"
                />
              </div>
              <div>
                <label htmlFor="meet-start" className="block text-xs font-medium text-[#3F3F46] dark:text-[#CBD5E1] mb-1">
                  Début
                </label>
                <input
                  id="meet-start"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full rounded-xl border border-[#DCDAD1] dark:border-[#2C353C] bg-[#FAF9F6] dark:bg-[#111619] px-3 py-2 text-sm text-[#18181B] dark:text-[#F5F4EF]"
                />
              </div>
              <div>
                <label htmlFor="meet-end" className="block text-xs font-medium text-[#3F3F46] dark:text-[#CBD5E1] mb-1">
                  Fin
                </label>
                <input
                  id="meet-end"
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full rounded-xl border border-[#DCDAD1] dark:border-[#2C353C] bg-[#FAF9F6] dark:bg-[#111619] px-3 py-2 text-sm text-[#18181B] dark:text-[#F5F4EF]"
                />
              </div>
              <div>
                <label htmlFor="meet-tz" className="block text-xs font-medium text-[#3F3F46] dark:text-[#CBD5E1] mb-1">
                  Fuseau
                </label>
                <select
                  id="meet-tz"
                  value={timeZone}
                  onChange={(e) => setTimeZone(e.target.value)}
                  className="w-full rounded-xl border border-[#DCDAD1] dark:border-[#2C353C] bg-[#FAF9F6] dark:bg-[#111619] px-2 py-2 text-xs text-[#18181B] dark:text-[#F5F4EF]"
                >
                  <option value="Africa/Dakar">Africa/Dakar</option>
                  <option value="Europe/Paris">Europe/Paris</option>
                  <option value="UTC">UTC</option>
                  <option value="America/New_York">America/New_York</option>
                  <option value="Africa/Abidjan">Africa/Abidjan</option>
                  <option value="Africa/Casablanca">Africa/Casablanca</option>
                </select>
              </div>
            </div>

            {participantMode === 'group' && (
              <div>
                <label htmlFor="meet-guests" className="block text-xs font-medium text-[#3F3F46] dark:text-[#CBD5E1] mb-1">
                  Participants invités (e-mails)
                </label>
                <div className="flex gap-2">
                  <input
                    id="meet-guests"
                    type="text"
                    value={guestInput}
                    onChange={(e) => setGuestInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ',') {
                        e.preventDefault();
                        addGuestFromInput();
                      }
                    }}
                    placeholder="prenom@exemple.com"
                    className="flex-1 min-w-0 rounded-xl border border-[#DCDAD1] dark:border-[#2C353C] bg-[#FAF9F6] dark:bg-[#111619] px-3 py-2 text-sm text-[#18181B] dark:text-[#F5F4EF]"
                  />
                  <button
                    type="button"
                    onClick={addGuestFromInput}
                    className="px-3 py-2 rounded-xl border border-[#DCDAD1] dark:border-[#2C353C] bg-white dark:bg-[#1B2227] text-[#18181B] dark:text-[#F1F0EA] hover:bg-[#EFEFE9] cursor-pointer"
                    aria-label="Ajouter ce participant"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                {guests.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {guests.map((email) => (
                      <span
                        key={email}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0F766E]/10 dark:bg-[#2DD4BF]/15 text-[#0F766E] dark:text-[#2DD4BF] text-xs"
                      >
                        <span>{email}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setGuests((prev) => prev.filter((item) => item !== email))
                          }
                          aria-label={`Retirer ${email}`}
                          className="hover:opacity-70 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div>
              <label htmlFor="meet-desc" className="block text-xs font-medium text-[#3F3F46] dark:text-[#CBD5E1] mb-1">
                Ordre du jour / notes
              </label>
              <textarea
                id="meet-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Points à aborder, objectifs, décisions attendues..."
                className="w-full rounded-xl border border-[#DCDAD1] dark:border-[#2C353C] bg-[#FAF9F6] dark:bg-[#111619] px-3 py-2 text-sm text-[#18181B] dark:text-[#F5F4EF]"
              />
            </div>

            {formError && (
              <p className="text-xs text-[#B91C1C] dark:text-[#FCA5A5] flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{formError}</span>
              </p>
            )}

            <button
              type="submit"
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-[#0F766E] text-white hover:bg-[#115E59] transition-colors cursor-pointer"
            >
              <Calendar className="w-4 h-4" />
              <span>
                {editingEventId
                  ? 'Enregistrer les modifications'
                  : participantMode === 'group' && guests.length > 0
                  ? `Planifier et inviter (${guests.length})`
                  : 'Planifier la réunion Google Meet'}
              </span>
            </button>
          </form>
        </section>

        {/* Upcoming Events List */}
        <section className="lg:col-span-7 rounded-2xl border border-[#E4E2DA] dark:border-[#262F35] bg-white dark:bg-[#151B1F] p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-semibold text-[#18181B] dark:text-[#F5F4EF] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
              <span>Réunions à venir ({events.length})</span>
            </h2>
          </div>

          {loadingEvents ? (
            <div className="space-y-3" aria-label="Chargement des réunions">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="h-24 rounded-xl bg-[#F2F1EC] dark:bg-[#1C2328] animate-pulse"
                />
              ))}
            </div>
          ) : events.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#DCDAD1] dark:border-[#2C353C] py-12 px-6 text-center">
              <Calendar className="w-8 h-8 mx-auto text-[#A1A1AA]" />
              <h3 className="mt-3 text-sm font-medium text-[#18181B] dark:text-[#F5F4EF]">
                Aucune réunion planifiée
              </h3>
              <p className="mt-1 text-xs text-[#71717A] dark:text-[#9CA3AF]">
                Lance un salon Google Meet instantané ci-dessus ou planifie une réunion avec le formulaire.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {events.map((ev) => (
                <article
                  key={ev.id}
                  className="rounded-xl border border-[#ECEAE2] dark:border-[#242D33] bg-[#FCFBF8] dark:bg-[#111619] p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-medium uppercase tracking-wide text-[#0F766E] dark:text-[#2DD4BF]">
                        {ev.participantMode === 'group'
                          ? `Groupe · ${ev.attendees.length} participant(s)`
                          : 'À deux · Babacar & Sora'}
                      </div>
                      <h3 className="mt-0.5 text-sm font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                        {ev.summary}
                      </h3>
                      <p className="mt-0.5 text-xs text-[#52525B] dark:text-[#A1A8B0]">
                        {formatEventDateTime(ev.startIso, ev.endIso, ev.timeZone)}
                      </p>
                    </div>
                  </div>

                  {ev.description && (
                    <p className="text-xs text-[#52525B] dark:text-[#9CA3AF] line-clamp-2 whitespace-pre-line">
                      {ev.description}
                    </p>
                  )}

                  {ev.attendees.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {ev.attendees.map((a) => (
                        <span
                          key={a.email}
                          className="text-[11px] px-2 py-0.5 rounded-md bg-white dark:bg-[#1A2126] border border-[#E4E2DA] dark:border-[#2A3339] text-[#52525B] dark:text-[#CBD5E1]"
                        >
                          {a.displayName || a.email}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {ev.meetingUri && (
                      <a
                        href={ev.meetingUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59]"
                      >
                        <Video className="w-3.5 h-3.5" />
                        <span>Rejoindre Meet</span>
                      </a>
                    )}
                    {ev.meetingUri && (
                      <button
                        type="button"
                        onClick={() => void handleCopy(ev.meetingUri!, ev.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DCDAD1] dark:border-[#2C353C] bg-white dark:bg-[#171D22] text-[#18181B] dark:text-[#F1F0EA] hover:bg-[#EFEFE9] cursor-pointer"
                      >
                        {copiedId === ev.id ? (
                          <Check className="w-3.5 h-3.5 text-[#0F766E]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedId === ev.id ? 'Copié' : 'Copier'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        openSoraRoom({
                          title: ev.summary,
                          externalMeetUrl: ev.meetingUri,
                          mode:
                            ev.participantMode === 'group' || ev.attendees.length > 0
                              ? 'group'
                              : 'duet',
                          participants: ev.attendees
                            .filter((a) => !a.organizer)
                            .map((a) => a.displayName?.trim() || a.email.split('@')[0]),
                          autoConnect: true,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#0F766E]/35 text-[#0F766E] dark:text-[#2DD4BF] hover:bg-[#0F766E]/8 cursor-pointer"
                    >
                      <Mic className="w-3 h-3" />
                      <span>Ouvrir avec Sora</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onAskSora(
                          `Prépare-moi un ordre du jour structuré et les questions clés pour la réunion Google Meet « ${ev.summary} » prévue le ${formatEventDateTime(ev.startIso, ev.endIso, ev.timeZone)}${
                            ev.attendees.length > 0
                              ? ` avec ${ev.attendees.map((a) => a.email).join(', ')}`
                              : ' en tête-à-tête entre Babacar et Sora'
                          }.`
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#DCDAD1] dark:border-[#2C353C] text-[#0F766E] dark:text-[#2DD4BF] hover:bg-[#0F766E]/8 cursor-pointer"
                    >
                      Préparer avec Sora
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditEvent(ev)}
                      aria-label={`Modifier ${ev.summary}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border border-[#DCDAD1] dark:border-[#2C353C] text-[#52525B] dark:text-[#CBD5E1] hover:bg-[#EFEFE9] dark:hover:bg-[#20282E] cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Modifier</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingModal({ kind: 'delete', event: ev })}
                      aria-label={`Annuler ${ev.summary}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border border-[#FECACA] dark:border-[#7F1D1D] text-[#B91C1C] dark:text-[#FCA5A5] hover:bg-[#FEF2F2] dark:hover:bg-[#2C1618] cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Annuler</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Mandatory Confirmation Dialog for Mutating / Destructive Calendar Operations */}
      {pendingModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E4E2DA] dark:border-[#2A3339] bg-white dark:bg-[#151B1F] p-6 shadow-2xl">
            <h3 className="text-base font-semibold text-[#18181B] dark:text-[#F5F4EF]">
              {pendingModal.kind === 'create'
                ? 'Confirmer la création de la réunion'
                : pendingModal.kind === 'update'
                ? 'Confirmer la modification de la réunion'
                : 'Confirmer l’annulation de la réunion'}
            </h3>
            <p className="mt-2 text-sm text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
              {pendingModal.kind === 'create' && (
                <>
                  Tu vas créer <strong>« {pendingModal.summary} »</strong> dans Google Calendar
                  avec un lien Google Meet automatique
                  {pendingModal.attendees.length > 0
                    ? ` et envoyer des invitations à ${pendingModal.attendees.length} participant(s) (${pendingModal.attendees.join(', ')}).`
                    : ' pour un échange à deux.'}
                </>
              )}
              {pendingModal.kind === 'update' && (
                <>
                  Tu vas mettre à jour <strong>« {pendingModal.summary} »</strong> dans Google
                  Calendar
                  {pendingModal.attendees.length > 0
                    ? ` et notifier les ${pendingModal.attendees.length} participant(s).`
                    : '.'}
                </>
              )}
              {pendingModal.kind === 'delete' && (
                <>
                  Tu vas supprimer définitivement{' '}
                  <strong>« {pendingModal.event.summary} »</strong> de Google Calendar
                  {pendingModal.event.attendees.length > 0
                    ? ` et prévenir les ${pendingModal.event.attendees.length} participant(s) de son annulation.`
                    : '.'}{' '}
                  Cette action est irréversible.
                </>
              )}
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={modalBusy}
                onClick={() => setPendingModal(null)}
                className="min-h-[38px] px-4 py-2 text-xs font-medium rounded-xl border border-[#DCDAD1] dark:border-[#2C353C] text-[#52525B] dark:text-[#CBD5E1] hover:bg-[#F5F4F0] dark:hover:bg-[#1F272D] cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={modalBusy}
                onClick={() => void handleConfirmModal()}
                className={`min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl text-white disabled:opacity-60 cursor-pointer ${
                  pendingModal.kind === 'delete'
                    ? 'bg-[#B91C1C] hover:bg-[#991B1B]'
                    : 'bg-[#0F766E] hover:bg-[#115E59]'
                }`}
              >
                {modalBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {pendingModal.kind === 'delete'
                    ? 'Confirmer la suppression'
                    : 'Confirmer'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
