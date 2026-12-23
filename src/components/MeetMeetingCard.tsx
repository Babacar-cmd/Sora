import { useState } from 'react';
import {
  Calendar,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Mic,
  Users,
  Video,
  AlertCircle,
  Clock,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import type {
  MeetChatCardPayload,
  MeetScheduledEvent,
  MeetSpaceResult,
} from '../types/sora';
import { getAuthHeaders } from '../utils/authSession';
import {
  GmailPopupAuthError,
  googleSignInForWorkspace,
} from '../utils/gmailAuth';
import { GoogleAuthErrorHelp } from './GoogleAuthErrorHelp';
import { GoogleSignInButton } from './GoogleSignInButton';

interface MeetMeetingCardProps {
  data: MeetChatCardPayload;
  onUpdateCard?: (next: MeetChatCardPayload) => void;
  onStartSoraVoice?: () => void;
  onOpenMeetPanel?: () => void;
}

function formatDateTimeRange(startIso?: string, endIso?: string, timeZone?: string): string {
  if (!startIso) return 'Horaire à définir';
  const start = new Date(startIso);
  if (Number.isNaN(start.getTime())) return startIso;
  const tz = timeZone || undefined;
  const dateLabel = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: tz,
  }).format(start);
  const startTime = new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: tz,
  }).format(start);
  if (!endIso) return `${dateLabel} · ${startTime}`;
  const end = new Date(endIso);
  if (Number.isNaN(end.getTime())) return `${dateLabel} · ${startTime}`;
  const endTime = new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: tz,
  }).format(end);
  return `${dateLabel} · ${startTime} – ${endTime}`;
}

export function MeetMeetingCard({
  data,
  onUpdateCard,
  onStartSoraVoice,
  onOpenMeetPanel,
}: MeetMeetingCardProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [popupError, setPopupError] = useState<GmailPopupAuthError | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const handleCopy = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setError('Impossible de copier automatiquement le lien.');
    }
  };

  const executeDraftCreation = async () => {
    if (!data.draft) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/meet/events', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          summary: data.draft.summary,
          description: data.draft.description,
          startIso: data.draft.startIso,
          endIso: data.draft.endIso,
          timeZone: data.draft.timeZone,
          attendees: data.draft.attendees,
          sendNotifications: data.draft.attendees.length > 0,
        }),
      });
      const json = (await res.json()) as { event?: MeetScheduledEvent; error?: string };
      if (!res.ok || !json.event) {
        if (res.status === 401 || res.status === 403) {
          onUpdateCard?.({
            kind: 'auth_prompt',
            authPrompt: {
              reason: res.status === 401 ? 'token_expired' : 'missing_scopes',
              message:
                json.error ||
                'Reconnectez-vous avec Google pour autoriser la création de la réunion Meet.',
              pendingAction: 'schedule_meeting',
              pendingDraft: data.draft,
            },
          });
          return;
        }
        throw new Error(json.error || 'Échec de la planification.');
      }
      setConfirmOpen(false);
      onUpdateCard?.({
        kind: 'event',
        event: json.event,
        note: 'Réunion créée dans Google Calendar avec lien Google Meet.',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la création.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setError(null);
    setPopupError(null);
    try {
      await googleSignInForWorkspace();
      const prompt = data.authPrompt;
      if (!prompt) {
        onOpenMeetPanel?.();
        return;
      }

      if (prompt.pendingAction === 'create_instant_space') {
        const res = await fetch('/api/meet/spaces', {
          method: 'POST',
          headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            title: prompt.pendingTitle || 'Réunion Babacar & Sora',
            participantMode: prompt.pendingParticipantMode || 'duet',
          }),
        });
        const json = (await res.json()) as { space?: MeetSpaceResult; error?: string };
        if (!res.ok || !json.space) {
          throw new Error(json.error || 'Impossible de créer le salon Google Meet.');
        }
        onUpdateCard?.({ kind: 'space', space: json.space });
      } else if (prompt.pendingAction === 'list_upcoming') {
        const res = await fetch('/api/meet/events', {
          headers: getAuthHeaders(),
        });
        const json = (await res.json()) as { events?: MeetScheduledEvent[]; error?: string };
        if (!res.ok) {
          throw new Error(json.error || 'Impossible de charger les réunions.');
        }
        onUpdateCard?.({ kind: 'events_list', events: json.events ?? [] });
      } else if (prompt.pendingAction === 'schedule_meeting' && prompt.pendingDraft) {
        onUpdateCard?.({
          kind: 'schedule_draft',
          draft: prompt.pendingDraft,
        });
      }
    } catch (err) {
      if (err instanceof GmailPopupAuthError) {
        setPopupError(err);
        setError(err.message);
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Connexion Google interrompue. Veuillez réessayer.'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  if (data.kind === 'auth_prompt' && data.authPrompt) {
    return (
      <div className="mt-3 rounded-2xl border border-[#DFDDD4] dark:border-[#2A3339] bg-white dark:bg-[#151B1F] p-4 sm:p-5 shadow-[0_6px_22px_rgba(24,24,27,0.05)]">
        <div className="flex items-start gap-3">
          <span className="w-9 h-9 rounded-xl bg-[#0F766E]/10 dark:bg-[#2DD4BF]/12 text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
            <Video className="w-4 h-4" />
          </span>
          <div className="min-w-0 flex-1">
            <h4 className="text-sm font-semibold text-[#18181B] dark:text-[#F5F4EF]">
              Connexion Google Meet &amp; Calendar requise
            </h4>
            <p className="mt-1 text-xs text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
              {data.authPrompt.message}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              <GoogleSignInButton
                label="Connecter Google Meet"
                loading={busy}
                onClick={() => void handleGoogleSignIn()}
              />
              {onOpenMeetPanel && (
                <button
                  type="button"
                  onClick={onOpenMeetPanel}
                  className="min-h-[42px] px-3.5 py-2 text-xs font-medium rounded-lg border border-[#DCDAD1] dark:border-[#2C353C] text-[#18181B] dark:text-[#F1F0EA] hover:bg-[#F5F4F0] dark:hover:bg-[#1F272D] transition-colors cursor-pointer"
                >
                  Ouvrir l’espace Réunions
                </button>
              )}
            </div>
            {error && (
              <div className="mt-3">
                <GoogleAuthErrorHelp message={error} popupError={popupError} />
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (data.kind === 'space' && data.space) {
    const space = data.space;
    const isDuet = space.participantMode === 'duet';
    return (
      <div className="mt-3 rounded-2xl border border-[#0F766E]/25 dark:border-[#2DD4BF]/25 bg-gradient-to-br from-white via-[#FAFDFC] to-[#F0F7F5] dark:from-[#151D1E] dark:via-[#141A1D] dark:to-[#111919] p-4 sm:p-5 shadow-[0_8px_24px_rgba(15,118,110,0.08)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-[#0F766E] text-white flex items-center justify-center shrink-0">
              <Video className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium uppercase tracking-wide text-[#0F766E] dark:text-[#2DD4BF]">
                <span>{isDuet ? 'À deux · Babacar & Sora' : 'Réunion de groupe'}</span>
                <span aria-hidden="true">·</span>
                <span>Salon prêt</span>
              </div>
              <h4 className="mt-0.5 text-sm sm:text-base font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                {space.title}
              </h4>
              <p className="mt-1 text-xs font-mono text-[#52525B] dark:text-[#A1A8B0] break-all">
                {space.meetingUri}
              </p>
            </div>
          </div>

          <span className="text-[11px] font-medium px-2 py-1 rounded-md bg-white dark:bg-[#1B2428] border border-[#DCDAD1] dark:border-[#2B373D] text-[#52525B] dark:text-[#CBD5E1]">
            Code : {space.meetingCode || '—'}
          </span>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <a
            href={space.meetingUri}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-[#0F766E] text-white hover:bg-[#115E59] transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Rejoindre Google Meet</span>
          </a>
          <button
            type="button"
            onClick={() => void handleCopy(space.meetingUri, 'space')}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl border border-[#DCDAD1] dark:border-[#2C353C] bg-white dark:bg-[#182024] text-[#18181B] dark:text-[#F1F0EA] hover:bg-[#F5F4F0] dark:hover:bg-[#212B31] transition-colors cursor-pointer"
          >
            {copiedKey === 'space' ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                <span>Lien copié</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copier le lien</span>
              </>
            )}
          </button>
          {onStartSoraVoice && (
            <button
              type="button"
              onClick={onStartSoraVoice}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl border border-[#0F766E]/35 dark:border-[#2DD4BF]/35 text-[#0F766E] dark:text-[#2DD4BF] hover:bg-[#0F766E]/8 transition-colors cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Compagnon vocal Sora</span>
            </button>
          )}
        </div>
        <p className="mt-3 text-[11.5px] text-[#71717A] dark:text-[#9CA3AF]">
          Note : Google n’autorise pas Sora à rejoindre directement la vidéo à l’intérieur de meet.google.com. Pour te réunir face à face avec Sora (à deux ou en parallèle d’un appel Meet avec d’autres invités), clique sur « Compagnon vocal Sora » ou ouvre la salle intégrée dans l’onglet Meet.
        </p>
        {error && (
          <p className="mt-2 text-xs text-[#B91C1C] dark:text-[#FCA5A5]">{error}</p>
        )}
      </div>
    );
  }

  if (data.kind === 'schedule_draft' && data.draft) {
    const draft = data.draft;
    const isGroup = draft.attendees.length > 0;
    return (
      <div className="mt-3 rounded-2xl border border-[#C28B4E]/40 dark:border-[#C28B4E]/45 bg-[#FFFDF8] dark:bg-[#191713] p-4 sm:p-5 shadow-[0_6px_22px_rgba(24,24,27,0.05)]">
        <div className="flex items-start gap-3">
          <span className="w-9 h-9 rounded-xl bg-[#C28B4E]/15 text-[#9A6A32] dark:text-[#E5B77E] flex items-center justify-center shrink-0">
            <Calendar className="w-4 h-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[#9A6A32] dark:text-[#E5B77E]">
              Validation requise avant création
            </div>
            <h4 className="mt-0.5 text-sm sm:text-base font-semibold text-[#18181B] dark:text-[#F5F4EF]">
              {draft.summary}
            </h4>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-[#52525B] dark:text-[#C4C7CE]">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>
                {formatDateTimeRange(draft.startIso, draft.endIso, draft.timeZone)} ({draft.timeZone})
              </span>
            </p>
            <div className="mt-2 text-xs text-[#52525B] dark:text-[#B4BAC2]">
              <span className="font-medium text-[#18181B] dark:text-[#F1F0EA]">
                Mode :
              </span>{' '}
              {isGroup
                ? `Réunion avec ${draft.attendees.length} invité(s) (${draft.attendees.join(', ')})`
                : 'Réunion à deux — Babacar & Sora'}
            </div>
            {draft.description && (
              <p className="mt-2 text-xs text-[#52525B] dark:text-[#A1A8B0] whitespace-pre-line bg-white/70 dark:bg-[#12100E] border border-[#E6DFD1] dark:border-[#2E2921] rounded-lg p-2.5">
                {draft.description}
              </p>
            )}

            {!confirmOpen ? (
              <div className="mt-3.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmOpen(true)}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-[#0F766E] text-white hover:bg-[#115E59] transition-colors cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>
                    {isGroup
                      ? 'Vérifier et envoyer les invitations'
                      : 'Créer la réunion Meet'}
                  </span>
                </button>
                {onOpenMeetPanel && (
                  <button
                    type="button"
                    onClick={onOpenMeetPanel}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl border border-[#DCDAD1] dark:border-[#2C353C] bg-white dark:bg-[#1C2125] text-[#18181B] dark:text-[#F1F0EA] hover:bg-[#F5F4F0] cursor-pointer"
                  >
                    Modifier dans Réunions
                  </button>
                )}
              </div>
            ) : (
              <div className="mt-3.5 rounded-xl border border-[#0F766E]/35 bg-white dark:bg-[#141A1D] p-3">
                <p className="text-xs text-[#18181B] dark:text-[#F1F0EA] font-medium">
                  {isGroup
                    ? `Confirmer la création de « ${draft.summary} » dans Google Calendar et l’envoi des invitations à ${draft.attendees.length} participant(s) ?`
                    : `Confirmer la création de « ${draft.summary} » dans Google Calendar avec un lien Google Meet ?`}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void executeDraftCreation()}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-60 cursor-pointer"
                  >
                    {busy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Check className="w-3.5 h-3.5" />
                    )}
                    <span>Confirmer</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmOpen(false)}
                    className="min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DCDAD1] dark:border-[#2C353C] text-[#52525B] dark:text-[#CBD5E1] hover:bg-[#F5F4F0] dark:hover:bg-[#1F272D] cursor-pointer"
                  >
                    Annuler
                  </button>
                </div>
              </div>
            )}

            {error && (
              <p className="mt-2.5 flex items-center gap-1.5 text-xs text-[#B91C1C] dark:text-[#FCA5A5]">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{error}</span>
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (data.kind === 'event' && data.event) {
    const ev = data.event;
    return (
      <div className="mt-3 rounded-2xl border border-[#0F766E]/25 dark:border-[#2DD4BF]/25 bg-white dark:bg-[#151B1F] p-4 sm:p-5 shadow-[0_6px_22px_rgba(24,24,27,0.05)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-[#0F766E] dark:text-[#2DD4BF]">
              <UserCheck className="w-3.5 h-3.5" />
              <span>
                {ev.participantMode === 'group'
                  ? `Réunion de groupe · ${ev.attendees.length} participant(s)`
                  : 'Réunion à deux · Babacar & Sora'}
              </span>
            </div>
            <h4 className="mt-1 text-sm sm:text-base font-semibold text-[#18181B] dark:text-[#F5F4EF]">
              {ev.summary}
            </h4>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-[#52525B] dark:text-[#A1A8B0]">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>{formatDateTimeRange(ev.startIso, ev.endIso, ev.timeZone)}</span>
            </p>
          </div>
        </div>

        {ev.attendees.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {ev.attendees.map((a) => (
              <span
                key={a.email}
                className="text-[11px] px-2 py-0.5 rounded-md bg-[#F4F4F0] dark:bg-[#1E262C] text-[#3F3F46] dark:text-[#CBD5E1]"
              >
                {a.displayName || a.email}
              </span>
            ))}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {ev.meetingUri && (
            <a
              href={ev.meetingUri}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-[#0F766E] text-white hover:bg-[#115E59] transition-colors"
            >
              <Video className="w-3.5 h-3.5" />
              <span>Rejoindre Meet</span>
            </a>
          )}
          {ev.meetingUri && (
            <button
              type="button"
              onClick={() => void handleCopy(ev.meetingUri!, ev.id)}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border border-[#DCDAD1] dark:border-[#2C353C] text-[#18181B] dark:text-[#F1F0EA] hover:bg-[#F5F4F0] dark:hover:bg-[#1F272D] cursor-pointer"
            >
              {copiedKey === ev.id ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#0F766E]" />
                  <span>Copié</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copier le lien</span>
                </>
              )}
            </button>
          )}
          {ev.htmlLink && (
            <a
              href={ev.htmlLink}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border border-[#DCDAD1] dark:border-[#2C353C] text-[#52525B] dark:text-[#CBD5E1] hover:bg-[#F5F4F0] dark:hover:bg-[#1F272D]"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Agenda</span>
            </a>
          )}
        </div>
      </div>
    );
  }

  if (data.kind === 'events_list') {
    const events = data.events ?? [];
    return (
      <div className="mt-3 rounded-2xl border border-[#DFDDD4] dark:border-[#2A3339] bg-white dark:bg-[#151B1F] p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
            <h4 className="text-sm font-semibold text-[#18181B] dark:text-[#F5F4EF]">
              Prochaines réunions Google Meet ({events.length})
            </h4>
          </div>
          {onOpenMeetPanel && (
            <button
              type="button"
              onClick={onOpenMeetPanel}
              className="text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF] hover:underline cursor-pointer"
            >
              Tout gérer
            </button>
          )}
        </div>
        {events.length === 0 ? (
          <p className="text-xs text-[#71717A] dark:text-[#9CA3AF]">
            Aucune réunion planifiée prochainement dans Google Calendar.
          </p>
        ) : (
          <ul className="divide-y divide-[#ECEAE2] dark:divide-[#242D33]">
            {events.slice(0, 6).map((ev) => (
              <li key={ev.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#18181B] dark:text-[#F5F4EF] truncate">
                    {ev.summary}
                  </div>
                  <div className="text-[11px] text-[#71717A] dark:text-[#9CA3AF]">
                    {formatDateTimeRange(ev.startIso, ev.endIso, ev.timeZone)}
                    {ev.attendees.length > 0 ? ` · ${ev.attendees.length} invité(s)` : ' · À deux'}
                  </div>
                </div>
                {ev.meetingUri && (
                  <a
                    href={ev.meetingUri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#2DD4BF]/15 dark:text-[#2DD4BF] hover:bg-[#0F766E]/20"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Meet</span>
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return null;
}
