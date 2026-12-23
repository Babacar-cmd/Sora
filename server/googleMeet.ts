import crypto from 'node:crypto';
import type {
  MeetAccessType,
  MeetAttendee,
  MeetScheduledEvent,
  MeetSpaceResult,
} from '../src/types/sora.ts';

const MEET_API_BASE = 'https://meet.googleapis.com/v2';
const CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i;

export class GoogleWorkspaceApiError extends Error {
  readonly status: number;
  readonly code: 'unauthorized' | 'forbidden' | 'not_found' | 'bad_request' | 'upstream';

  constructor(
    status: number,
    code: GoogleWorkspaceApiError['code'],
    message: string
  ) {
    super(message);
    this.name = 'GoogleWorkspaceApiError';
    this.status = status;
    this.code = code;
  }
}

export function sanitizeEmailList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const cleaned = item.trim().toLowerCase();
    if (!cleaned || !EMAIL_RE.test(cleaned) || seen.has(cleaned)) continue;
    seen.add(cleaned);
    out.push(cleaned);
    if (out.length >= 50) break;
  }
  return out;
}

export function normalizeAccessType(raw: unknown): MeetAccessType {
  if (raw === 'OPEN' || raw === 'TRUSTED' || raw === 'RESTRICTED') {
    return raw;
  }
  return 'TRUSTED';
}

export function normalizeTimeZone(raw: unknown): string {
  const candidate = typeof raw === 'string' && raw.trim() ? raw.trim() : 'Africa/Dakar';
  try {
    Intl.DateTimeFormat('fr-FR', { timeZone: candidate });
    return candidate;
  } catch {
    return 'Africa/Dakar';
  }
}

function safeIsoOrNull(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const parsed = new Date(raw.trim());
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

async function parseGoogleJsonError(res: Response): Promise<GoogleWorkspaceApiError> {
  let detail = '';
  let reason = '';
  try {
    const json = (await res.json()) as {
      error?: {
        message?: string;
        status?: string;
        errors?: Array<{ reason?: string; message?: string }>;
      };
    };
    detail = json?.error?.message || '';
    reason =
      json?.error?.errors?.[0]?.reason || json?.error?.status || '';
  } catch {
    try {
      detail = (await res.text()).slice(0, 200);
    } catch {
      detail = '';
    }
  }

  if (res.status === 401) {
    return new GoogleWorkspaceApiError(
      401,
      'unauthorized',
      'Votre session Google a expiré ou n’est pas valide. Reconnectez-vous avec Google pour continuer.'
    );
  }

  if (res.status === 403) {
    const lower = `${detail} ${reason}`.toLowerCase();
    if (
      lower.includes('insufficient') ||
      lower.includes('scope') ||
      lower.includes('permission')
    ) {
      return new GoogleWorkspaceApiError(
        403,
        'forbidden',
        'Autorisations Google Meet ou Google Calendar insuffisantes. Reconnectez-vous avec Google pour accorder les nouveaux accès.'
      );
    }
    if (lower.includes('not been used') || lower.includes('disabled')) {
      return new GoogleWorkspaceApiError(
        403,
        'forbidden',
        'L’API Google Meet ou Google Calendar n’est pas encore activée sur le projet Google Cloud associé.'
      );
    }
    return new GoogleWorkspaceApiError(
      403,
      'forbidden',
      detail || 'Accès refusé par Google Meet / Calendar.'
    );
  }

  if (res.status === 404) {
    return new GoogleWorkspaceApiError(
      404,
      'not_found',
      'Cette réunion ou ce salon Google Meet est introuvable.'
    );
  }

  return new GoogleWorkspaceApiError(
    res.status >= 400 && res.status < 600 ? res.status : 502,
    res.status === 400 ? 'bad_request' : 'upstream',
    detail || `Erreur Google Workspace (HTTP ${res.status}).`
  );
}

interface RawMeetSpace {
  name?: string;
  meetingUri?: string;
  meetingCode?: string;
  config?: {
    accessType?: string;
  };
}

function mapMeetSpace(
  raw: RawMeetSpace,
  title: string,
  participantMode: 'duet' | 'group'
): MeetSpaceResult {
  const accessType = normalizeAccessType(raw.config?.accessType);
  return {
    name: String(raw.name || ''),
    meetingUri: String(raw.meetingUri || ''),
    meetingCode: String(raw.meetingCode || ''),
    accessType,
    participantMode,
    title: title.trim() || (participantMode === 'duet' ? 'Réunion Babacar & Sora' : 'Réunion Google Meet'),
    createdAt: Date.now(),
  };
}

export async function createInstantMeetSpace(
  accessToken: string,
  opts: {
    title?: string;
    participantMode?: 'duet' | 'group';
    accessType?: MeetAccessType;
  } = {}
): Promise<MeetSpaceResult> {
  const participantMode: 'duet' | 'group' =
    opts.participantMode === 'group' ? 'group' : 'duet';
  const accessType = normalizeAccessType(
    opts.accessType ?? (participantMode === 'group' ? 'OPEN' : 'TRUSTED')
  );
  const title =
    typeof opts.title === 'string' && opts.title.trim()
      ? opts.title.trim().slice(0, 140)
      : participantMode === 'duet'
      ? 'Réunion Babacar & Sora'
      : 'Réunion de groupe — Babacar & Sora';

  const res = await fetch(`${MEET_API_BASE}/spaces`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      config: {
        accessType,
      },
    }),
  });

  if (!res.ok) {
    throw await parseGoogleJsonError(res);
  }

  const data = (await res.json()) as RawMeetSpace;
  return mapMeetSpace(data, title, participantMode);
}

export async function getMeetSpace(
  accessToken: string,
  spaceIdentifier: string
): Promise<MeetSpaceResult> {
  const cleaned = spaceIdentifier.trim().replace(/^\/+/, '');
  if (!cleaned || /[^a-zA-Z0-9\-_/]/.test(cleaned)) {
    throw new GoogleWorkspaceApiError(
      400,
      'bad_request',
      'Identifiant ou code Google Meet invalide.'
    );
  }
  const spacePath = cleaned.startsWith('spaces/') ? cleaned : `spaces/${cleaned}`;
  const res = await fetch(`${MEET_API_BASE}/${spacePath}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    throw await parseGoogleJsonError(res);
  }

  const data = (await res.json()) as RawMeetSpace;
  return mapMeetSpace(data, 'Salon Google Meet', 'group');
}

interface RawCalendarEvent {
  id?: string;
  status?: string;
  summary?: string;
  description?: string;
  htmlLink?: string;
  hangoutLink?: string;
  start?: { dateTime?: string; date?: string; timeZone?: string };
  end?: { dateTime?: string; date?: string; timeZone?: string };
  organizer?: { email?: string };
  attendees?: Array<{
    email?: string;
    displayName?: string;
    responseStatus?: string;
    organizer?: boolean;
    optional?: boolean;
  }>;
  conferenceData?: {
    conferenceId?: string;
    entryPoints?: Array<{ entryPointType?: string; uri?: string }>;
  };
}

function mapCalendarEvent(raw: RawCalendarEvent): MeetScheduledEvent {
  const videoEntry = raw.conferenceData?.entryPoints?.find(
    (e) => e.entryPointType === 'video' && typeof e.uri === 'string' && e.uri
  );
  const meetingUri = raw.hangoutLink || videoEntry?.uri || undefined;
  let meetingCode = raw.conferenceData?.conferenceId || undefined;
  if (!meetingCode && meetingUri) {
    const match = meetingUri.match(/meet\.google\.com\/([a-z0-9\-]+)/i);
    if (match) meetingCode = match[1];
  }

  const attendees: MeetAttendee[] = (raw.attendees ?? [])
    .filter((a) => typeof a.email === 'string' && a.email.trim())
    .map((a) => ({
      email: a.email!.trim(),
      displayName: a.displayName || undefined,
      responseStatus:
        a.responseStatus === 'accepted' ||
        a.responseStatus === 'declined' ||
        a.responseStatus === 'tentative' ||
        a.responseStatus === 'needsAction'
          ? a.responseStatus
          : undefined,
      organizer: Boolean(a.organizer),
      optional: Boolean(a.optional),
    }));

  const nonOrganizerCount = attendees.filter((a) => !a.organizer).length;

  return {
    id: String(raw.id || ''),
    summary: raw.summary?.trim() || 'Réunion sans titre',
    description: raw.description || undefined,
    startIso: raw.start?.dateTime || raw.start?.date || '',
    endIso: raw.end?.dateTime || raw.end?.date || '',
    timeZone: raw.start?.timeZone || undefined,
    htmlLink: raw.htmlLink || undefined,
    meetingUri,
    meetingCode,
    organizerEmail: raw.organizer?.email || undefined,
    attendees,
    participantMode: nonOrganizerCount > 0 ? 'group' : 'duet',
    status: raw.status || undefined,
  };
}

export async function listUpcomingMeetEvents(
  accessToken: string,
  maxResults = 25
): Promise<MeetScheduledEvent[]> {
  const safeMax = Math.min(Math.max(Number(maxResults) || 25, 1), 50);
  const params = new URLSearchParams({
    timeMin: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: String(safeMax),
  });

  const res = await fetch(
    `${CALENDAR_API_BASE}/calendars/primary/events?${params.toString()}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!res.ok) {
    throw await parseGoogleJsonError(res);
  }

  const data = (await res.json()) as { items?: RawCalendarEvent[] };
  return (data.items ?? [])
    .filter((ev) => ev.status !== 'cancelled' && Boolean(ev.id))
    .map(mapCalendarEvent);
}

export interface CreateMeetEventPayload {
  summary: string;
  description?: string;
  startIso: string;
  endIso: string;
  timeZone?: string;
  attendees?: string[];
  sendNotifications?: boolean;
}

export async function createScheduledMeetEvent(
  accessToken: string,
  payload: CreateMeetEventPayload
): Promise<MeetScheduledEvent> {
  const summary = (payload.summary || '').trim().slice(0, 180);
  if (!summary) {
    throw new GoogleWorkspaceApiError(
      400,
      'bad_request',
      'Veuillez renseigner un titre pour la réunion.'
    );
  }

  const startIso = safeIsoOrNull(payload.startIso);
  const endIso = safeIsoOrNull(payload.endIso);
  if (!startIso || !endIso) {
    throw new GoogleWorkspaceApiError(
      400,
      'bad_request',
      'Les dates de début et de fin doivent être valides.'
    );
  }

  if (new Date(endIso).getTime() <= new Date(startIso).getTime()) {
    throw new GoogleWorkspaceApiError(
      400,
      'bad_request',
      'L’heure de fin doit être postérieure à l’heure de début.'
    );
  }

  const timeZone = normalizeTimeZone(payload.timeZone);
  const attendees = sanitizeEmailList(payload.attendees ?? []);
  const sendUpdates =
    attendees.length > 0 && payload.sendNotifications !== false ? 'all' : 'none';

  const body: Record<string, unknown> = {
    summary,
    description:
      (payload.description || '').trim() ||
      (attendees.length > 0
        ? 'Réunion Google Meet préparée par Babacar et Sora.'
        : 'Réunion à deux — Babacar & Sora (accompagnement vocal en direct dans Sora).'),
    start: {
      dateTime: startIso,
      timeZone,
    },
    end: {
      dateTime: endIso,
      timeZone,
    },
    conferenceData: {
      createRequest: {
        requestId: `sora-meet-${crypto.randomUUID()}`,
        conferenceSolutionKey: {
          type: 'hangoutsMeet',
        },
      },
    },
  };

  if (attendees.length > 0) {
    body.attendees = attendees.map((email) => ({ email }));
  }

  const params = new URLSearchParams({
    conferenceDataVersion: '1',
    sendUpdates,
  });

  const res = await fetch(
    `${CALENDAR_API_BASE}/calendars/primary/events?${params.toString()}`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    }
  );

  if (!res.ok) {
    throw await parseGoogleJsonError(res);
  }

  const data = (await res.json()) as RawCalendarEvent;
  return mapCalendarEvent(data);
}

export async function updateScheduledMeetEvent(
  accessToken: string,
  eventId: string,
  payload: Partial<CreateMeetEventPayload>
): Promise<MeetScheduledEvent> {
  const safeId = eventId.trim();
  if (!safeId || /[^a-zA-Z0-9_\-]/.test(safeId)) {
    throw new GoogleWorkspaceApiError(
      400,
      'bad_request',
      'Identifiant d’événement invalide.'
    );
  }

  const patch: Record<string, unknown> = {};
  if (typeof payload.summary === 'string' && payload.summary.trim()) {
    patch.summary = payload.summary.trim().slice(0, 180);
  }
  if (typeof payload.description === 'string') {
    patch.description = payload.description.trim();
  }

  const timeZone = normalizeTimeZone(payload.timeZone);
  if (payload.startIso) {
    const startIso = safeIsoOrNull(payload.startIso);
    if (!startIso) {
      throw new GoogleWorkspaceApiError(400, 'bad_request', 'Date de début invalide.');
    }
    patch.start = { dateTime: startIso, timeZone };
  }
  if (payload.endIso) {
    const endIso = safeIsoOrNull(payload.endIso);
    if (!endIso) {
      throw new GoogleWorkspaceApiError(400, 'bad_request', 'Date de fin invalide.');
    }
    patch.end = { dateTime: endIso, timeZone };
  }
  if (Array.isArray(payload.attendees)) {
    const cleaned = sanitizeEmailList(payload.attendees);
    patch.attendees = cleaned.map((email) => ({ email }));
  }

  const params = new URLSearchParams({
    sendUpdates: payload.sendNotifications === false ? 'none' : 'all',
  });

  const res = await fetch(
    `${CALENDAR_API_BASE}/calendars/primary/events/${encodeURIComponent(safeId)}?${params.toString()}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(patch),
    }
  );

  if (!res.ok) {
    throw await parseGoogleJsonError(res);
  }

  const data = (await res.json()) as RawCalendarEvent;
  return mapCalendarEvent(data);
}

export async function deleteScheduledMeetEvent(
  accessToken: string,
  eventId: string,
  sendNotifications = true
): Promise<void> {
  const safeId = eventId.trim();
  if (!safeId || /[^a-zA-Z0-9_\-]/.test(safeId)) {
    throw new GoogleWorkspaceApiError(
      400,
      'bad_request',
      'Identifiant d’événement invalide.'
    );
  }

  const params = new URLSearchParams({
    sendUpdates: sendNotifications ? 'all' : 'none',
  });

  const res = await fetch(
    `${CALENDAR_API_BASE}/calendars/primary/events/${encodeURIComponent(safeId)}?${params.toString()}`,
    {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!res.ok && res.status !== 204 && res.status !== 410) {
    throw await parseGoogleJsonError(res);
  }
}
