import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  KeyRound,
  Loader2,
  MapPin,
  MessageSquare,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
  Voicemail,
} from 'lucide-react';
import type {
  PhoneActivityReport,
  PhoneBackupSessionInfo,
  PhoneCallEntry,
  PhoneInspectionPrompt,
  PhoneLocationShare,
  PhoneNumberAnalysisResult,
  PhoneSmsEntry,
} from '../types/sora';
import {
  getAuthHeaders,
  notifyAuthUnauthorized,
  setPhoneSession,
} from '../utils/authSession';

function isSafeHttpUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function formatDateTimeFr(ts?: number, isoFallback?: string): string {
  if (ts && Number.isFinite(ts) && ts > 0) {
    try {
      return new Intl.DateTimeFormat('fr-FR', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(ts));
    } catch {
      // fall through
    }
  }
  if (isoFallback) {
    const d = new Date(isoFallback);
    if (!Number.isNaN(d.getTime())) {
      try {
        return new Intl.DateTimeFormat('fr-FR', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }).format(d);
      } catch {
        return isoFallback;
      }
    }
  }
  return 'Date inconnue';
}

function formatDurationFr(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0 s';
  const s = Math.round(seconds);
  if (s < 60) return `${s} s`;
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  if (mins < 60) {
    return rem > 0 ? `${mins} min ${String(rem).padStart(2, '0')} s` : `${mins} min`;
  }
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `${hrs} h ${String(remMins).padStart(2, '0')} min`;
}

function getCallStatusMeta(callType: PhoneCallEntry['callType']) {
  switch (callType) {
    case 'missed':
      return {
        label: 'Appel manqué',
        Icon: PhoneMissed,
        toneClass: 'text-[#B91C1C] dark:text-[#FCA5A5]',
      };
    case 'incoming':
      return {
        label: 'Appel entrant',
        Icon: PhoneIncoming,
        toneClass: 'text-[#0F766E] dark:text-[#2DD4BF]',
      };
    case 'outgoing':
      return {
        label: 'Appel sortant',
        Icon: PhoneOutgoing,
        toneClass: 'text-[#1D4ED8] dark:text-[#93C5FD]',
      };
    case 'rejected':
      return {
        label: 'Appel rejeté',
        Icon: ShieldAlert,
        toneClass: 'text-[#B45309] dark:text-[#FCD34D]',
      };
    case 'voicemail':
      return {
        label: 'Messagerie vocale',
        Icon: Voicemail,
        toneClass: 'text-[#6D28D9] dark:text-[#C4B5FD]',
      };
    default:
      return {
        label: 'Appel',
        Icon: Phone,
        toneClass: 'text-[#52525B] dark:text-[#9CA3AF]',
      };
  }
}

interface PhoneAnalysisCardProps {
  data: PhoneNumberAnalysisResult;
  onFilterLogs?: (e164: string) => void;
}

export function PhoneAnalysisCard({
  data,
  onFilterLogs,
}: PhoneAnalysisCardProps) {
  return (
    <section
      aria-label="Analyse internationale du numéro de téléphone"
      className="mt-4 p-4 sm:p-5 rounded-2xl bg-[#FAF9F6] dark:bg-[#192025] border border-[#E2E0D8] dark:border-[#2A343B] space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-[#EAE9E2] dark:border-[#262F35]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF]">
            <Phone className="w-3.5 h-3.5 shrink-0" />
            <span>Analyse téléphonique internationale</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{data.e164}</span>
            {data.countryName && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#52525B] dark:text-[#CBD5E1]">
                  {data.countryName} ({data.callingCode})
                </span>
              </>
            )}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
            {data.isValid ? (
              <span className="inline-flex items-center gap-1 font-medium text-[#0F766E] dark:text-[#2DD4BF]">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Numéro valide (ITU / E.164)</span>
              </span>
            ) : data.isPossible ? (
              <span className="inline-flex items-center gap-1 font-medium text-[#B45309] dark:text-[#FCD34D]">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>Longueur compatible, attribution non confirmée</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 font-medium text-[#B91C1C] dark:text-[#FCA5A5]">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                <span>Format invalide ou incomplet</span>
              </span>
            )}
            <span aria-hidden="true" className="text-[#A1A1AA]">
              ·
            </span>
            <span className="text-[#52525B] dark:text-[#A1A8B0]">
              Type : <strong className="text-[#18181B] dark:text-[#F5F4EF]">{data.numberType}</strong>
            </span>
          </div>
        </div>

        {onFilterLogs && (
          <button
            type="button"
            onClick={() => onFilterLogs(data.e164)}
            className="min-h-[38px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white dark:bg-[#151B1F] text-[#18181B] dark:text-[#F1F0EA] border border-[#DCDAD1] dark:border-[#2C353C] hover:border-[#0F766E]/50 dark:hover:border-[#2DD4BF]/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Search className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
            <span>Filtrer dans mes journaux</span>
          </button>
        )}
      </div>

      <dl className="grid grid-cols-1 sm:grid-cols-3 gap-x-5 gap-y-3 text-xs">
        <div className="min-w-0">
          <dt className="text-[#71717A] dark:text-[#9CA3AF]">Format international</dt>
          <dd className="mt-0.5 font-mono tabular-nums text-[#18181B] dark:text-[#F5F4EF] break-all">
            {data.internationalFormat}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-[#71717A] dark:text-[#9CA3AF]">Format national</dt>
          <dd className="mt-0.5 font-mono tabular-nums text-[#18181B] dark:text-[#F5F4EF] break-all">
            {data.nationalFormat}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-[#71717A] dark:text-[#9CA3AF]">Indicatif &amp; zone</dt>
          <dd className="mt-0.5 text-[#18181B] dark:text-[#F5F4EF] tabular-nums">
            {data.callingCode}
            {data.countryCode ? ` · ISO ${data.countryCode}` : ''}
            {data.countryName ? ` (${data.countryName})` : ''}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-[#71717A] dark:text-[#9CA3AF]">Type de ligne</dt>
          <dd className="mt-0.5 text-[#18181B] dark:text-[#F5F4EF]">
            {data.numberType}
          </dd>
        </div>
        <div className="min-w-0 sm:col-span-2">
          <dt className="text-[#71717A] dark:text-[#9CA3AF]">Fuseau horaire indicatif</dt>
          <dd className="mt-0.5 text-[#18181B] dark:text-[#F5F4EF]">
            {data.timezoneHint}
          </dd>
        </div>
      </dl>

      <div className="pt-3 border-t border-[#EAE9E2] dark:border-[#262F35] space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-[#18181B] dark:text-[#F5F4EF]">
          <Globe className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
          <span>Mentions publiques indexées</span>
          <span aria-hidden="true" className="text-[#A1A1AA]">
            ·
          </span>
          <span className="tabular-nums text-[#71717A] dark:text-[#9CA3AF]">
            {data.publicMentions.length} résultat
            {data.publicMentions.length > 1 ? 's' : ''}
          </span>
        </div>

        {data.publicMentions.length === 0 ? (
          <p className="text-xs text-[#71717A] dark:text-[#9CA3AF]">
            Aucune mention publique ouverte retrouvée pour ce numéro sur les flux web indexés.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {data.publicMentions.map((mention, idx) => (
              <div
                key={`${mention.url}-${idx}`}
                className="p-3 rounded-xl bg-white dark:bg-[#151B1F] border border-[#E6E5DF] dark:border-[#252D33] space-y-1 min-w-0"
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-[#0F766E] dark:text-[#2DD4BF] truncate">
                    {mention.source}
                  </span>
                  {mention.publishedAt && (
                    <span className="text-[#71717A] dark:text-[#9CA3AF] tabular-nums shrink-0">
                      {mention.publishedAt}
                    </span>
                  )}
                </div>
                {isSafeHttpUrl(mention.url) ? (
                  <a
                    href={mention.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-start gap-1 text-xs font-medium text-[#18181B] dark:text-[#F5F4EF] hover:text-[#0F766E] dark:hover:text-[#2DD4BF] hover:underline break-words"
                  >
                    <span>{mention.title}</span>
                    <ExternalLink className="w-3 h-3 shrink-0 mt-0.5" />
                  </a>
                ) : (
                  <div className="text-xs font-medium text-[#18181B] dark:text-[#F5F4EF] break-words">
                    {mention.title}
                  </div>
                )}
                {mention.snippet && (
                  <p className="text-[11px] text-[#71717A] dark:text-[#9CA3AF] line-clamp-2">
                    {mention.snippet}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <p className="text-[11px] text-[#71717A] dark:text-[#9CA3AF] leading-relaxed">
        {data.note}
      </p>
    </section>
  );
}

interface PhoneConnectCardProps {
  prompt: PhoneInspectionPrompt;
  onConnected?: (
    session: PhoneBackupSessionInfo,
    prompt: PhoneInspectionPrompt
  ) => Promise<void> | void;
}

export function PhoneConnectCard({ prompt, onConnected }: PhoneConnectCardProps) {
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const [showTwilioForm, setShowTwilioForm] = useState(false);
  const [ownerPhone, setOwnerPhone] = useState(prompt.phoneNumber || '');
  const [accountSid, setAccountSid] = useState('');
  const [authToken, setAuthToken] = useState('');
  const [uploadingBackup, setUploadingBackup] = useState(false);
  const [connectingTwilio, setConnectingTwilio] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleBackupSelected = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setUploadingBackup(true);
    try {
      const formData = new FormData();
      formData.append('backup', file);
      const cleanOwner = ownerPhone.trim();
      if (cleanOwner) {
        formData.append('phoneNumber', cleanOwner);
      }
      const res = await fetch('/api/phone/backup/import', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: formData,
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
        session?: PhoneBackupSessionInfo;
        error?: string;
      };
      if (!res.ok || !data.session) {
        throw new Error(
          data.error || 'Impossible d’importer cette sauvegarde SMS/appels.'
        );
      }
      setPhoneSession(data.session);
      await onConnected?.(data.session, prompt);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erreur lors de l’import de la sauvegarde téléphonique.'
      );
    } finally {
      setUploadingBackup(false);
      if (backupInputRef.current) {
        backupInputRef.current.value = '';
      }
    }
  };

  const handleTwilioConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanSid = accountSid.trim();
    const cleanToken = authToken.trim();
    if (!/^AC[a-fA-F0-9]{32}$/.test(cleanSid)) {
      setError(
        'Identifiant Twilio invalide : il doit commencer par AC suivi de 32 caractères hexadécimaux.'
      );
      return;
    }
    if (!cleanToken) {
      setError('Saisissez votre Auth Token Twilio (stocké en mémoire uniquement).');
      return;
    }
    setConnectingTwilio(true);
    try {
      const res = await fetch('/api/phone/twilio/connect', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          accountSid: cleanSid,
          authToken: cleanToken,
          phoneNumber: ownerPhone.trim() || undefined,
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
        throw new Error(errData.error || 'Identifiants Twilio refusés.');
      }
      const data = (await res.json().catch(() => ({}))) as {
        session?: PhoneBackupSessionInfo;
        error?: string;
      };
      if (!res.ok || !data.session) {
        throw new Error(
          data.error || 'Impossible de connecter ce compte VoIP Twilio.'
        );
      }
      setPhoneSession(data.session);
      setAccountSid('');
      setAuthToken('');
      setShowTwilioForm(false);
      await onConnected?.(data.session, prompt);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erreur lors de la connexion au compte VoIP Twilio.'
      );
    } finally {
      setConnectingTwilio(false);
    }
  };

  return (
    <div className="mt-4 p-4 sm:p-5 rounded-2xl bg-[#FAF9F6] dark:bg-[#192025] border border-[#E2E0D8] dark:border-[#2A343B] space-y-4">
      <div className="flex items-start gap-3">
        <span className="w-9 h-9 rounded-xl bg-[#EEF7F6] dark:bg-[#132624] text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
          <KeyRound className="w-4 h-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h4 className="text-sm font-semibold text-[#18181B] dark:text-[#F5F4EF]">
            Consulter vos propres SMS, appels manqués et appels récents
          </h4>
          <p className="mt-1 text-xs sm:text-[13px] text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
            {prompt.message}
          </p>
        </div>
      </div>

      {prompt.publicAnalysis && (
        <PhoneAnalysisCard data={prompt.publicAnalysis} />
      )}

      <div className="space-y-2.5 pt-1">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-[#0F766E] dark:text-[#2DD4BF]">
          Sources personnelles autorisées (lecture seule)
        </div>

        <input
          ref={backupInputRef}
          type="file"
          accept=".xml,.csv,.json,.txt"
          className="hidden"
          onChange={(e) => void handleBackupSelected(e.target.files?.[0])}
        />

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={uploadingBackup}
            onClick={() => backupInputRef.current?.click()}
            className="min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {uploadingBackup ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5" />
            )}
            <span>
              {uploadingBackup
                ? 'Import en cours...'
                : 'Importer ma sauvegarde (.xml / .csv / .json / .txt)'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowTwilioForm((v) => !v);
              setError(null);
            }}
            className={`min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showTwilioForm
                ? 'bg-[#18181B] dark:bg-[#232B31] text-white border-[#18181B] dark:border-[#232B31]'
                : 'bg-white dark:bg-[#151B1F] text-[#18181B] dark:text-[#F1F0EA] border-[#DCDCD5] dark:border-[#2C353C] hover:border-[#0F766E]/60'
            }`}
          >
            <Phone className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
            <span>Connecter mon compte VoIP Twilio</span>
          </button>
        </div>

        <p className="text-[11px] text-[#71717A] dark:text-[#9CA3AF] leading-relaxed">
          Session conservée uniquement en mémoire serveur · Lecture seule · Aucun accès aux messages ou appels d’un numéro tiers.
        </p>
      </div>

      {showTwilioForm && (
        <form
          onSubmit={(e) => void handleTwilioConnect(e)}
          className="p-3.5 rounded-xl bg-white dark:bg-[#151B1F] border border-[#E2E0D8] dark:border-[#2A343B] space-y-2.5"
        >
          <div className="text-xs font-semibold text-[#18181B] dark:text-[#F5F4EF]">
            Connexion lecture seule à votre ligne VoIP Twilio
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              required
              value={accountSid}
              onChange={(e) => setAccountSid(e.target.value)}
              placeholder="Account SID (ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx)"
              className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F6] dark:bg-[#161B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA]"
            />
            <input
              type="password"
              required
              value={authToken}
              onChange={(e) => setAuthToken(e.target.value)}
              placeholder="Auth Token Twilio"
              className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F6] dark:bg-[#161B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA]"
            />
          </div>
          <input
            type="tel"
            value={ownerPhone}
            onChange={(e) => setOwnerPhone(e.target.value)}
            placeholder="Votre numéro E.164 optionnel (ex. +221 77 000 00 00)"
            className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F6] dark:bg-[#161B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA]"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="submit"
              disabled={connectingTwilio}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {connectingTwilio && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {connectingTwilio
                  ? 'Vérification Twilio...'
                  : 'Autoriser en lecture seule'}
              </span>
            </button>
            <span className="text-[11px] text-[#71717A] dark:text-[#9CA3AF]">
              Expiration automatique après 2 h
            </span>
          </div>
        </form>
      )}

      {error && (
        <p className="text-xs text-[#B91C1C] dark:text-[#FCA5A5]" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

type ActivityTabFilter = 'all' | 'missed' | 'calls' | 'sms';

type TimelineItem =
  | { kind: 'call'; timestamp: number; call: PhoneCallEntry }
  | { kind: 'sms'; timestamp: number; sms: PhoneSmsEntry };

export function PhoneActivityCard({ report }: { report: PhoneActivityReport }) {
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<ActivityTabFilter>('all');

  const timelineItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qDigits = q.replace(/[^\d+]/g, '');

    const matchEntry = (
      numberVal: string,
      contactName?: string,
      bodyText?: string
    ) => {
      if (!q) return true;
      if (numberVal.toLowerCase().includes(q)) return true;
      if (contactName && contactName.toLowerCase().includes(q)) return true;
      if (bodyText && bodyText.toLowerCase().includes(q)) return true;
      if (qDigits.length >= 3) {
        const cleanDigits = numberVal.replace(/[^\d+]/g, '');
        if (cleanDigits.includes(qDigits)) return true;
      }
      return false;
    };

    const list: TimelineItem[] = [];
    if (tab === 'all' || tab === 'missed' || tab === 'calls') {
      for (const call of report.recentCalls) {
        if (tab === 'missed' && call.callType !== 'missed') continue;
        if (!matchEntry(call.number, call.contactName)) continue;
        list.push({ kind: 'call', timestamp: call.timestamp, call });
      }
    }
    if (tab === 'all' || tab === 'sms') {
      for (const sms of report.recentSms) {
        if (!matchEntry(sms.address, sms.contactName, sms.body)) continue;
        list.push({ kind: 'sms', timestamp: sms.timestamp, sms });
      }
    }

    return list.sort((a, b) => b.timestamp - a.timestamp);
  }, [report.recentCalls, report.recentSms, search, tab]);

  return (
    <section
      aria-label="Journaux téléphoniques autorisés"
      className="mt-4 p-4 sm:p-5 rounded-2xl bg-[#FAF9F6] dark:bg-[#192025] border border-[#E2E0D8] dark:border-[#2A343B] space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 pb-3 border-b border-[#EAE9E2] dark:border-[#262F35]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF]">
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span>
              {report.sourceKind === 'twilio_voip'
                ? 'Journaux VoIP Twilio (lecture seule)'
                : 'Sauvegarde téléphonique personnelle'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-[#18181B] dark:text-[#F5F4EF] truncate">
              {report.sourceLabel}
            </span>
            {report.targetFilter && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Filtre : {report.targetFilter}
                </span>
              </>
            )}
          </div>
          <p className="mt-1 text-xs text-[#52525B] dark:text-[#A1A8B0] tabular-nums">
            Données issues exclusivement de votre source autorisée · généré le{' '}
            {formatDateTimeFr(report.generatedAt)}
          </p>
        </div>
      </div>

      {/* 4-Metric KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="p-3 rounded-xl bg-white dark:bg-[#151B1F] border border-[#E6E5DF] dark:border-[#252D33]">
          <div className="text-[11px] text-[#71717A] dark:text-[#9CA3AF]">SMS</div>
          <div className="mt-1 text-lg font-semibold text-[#18181B] dark:text-[#F5F4EF] tabular-nums">
            {report.totalSmsCount}
          </div>
        </div>
        <div className="p-3 rounded-xl bg-white dark:bg-[#151B1F] border border-[#E6E5DF] dark:border-[#252D33]">
          <div className="text-[11px] text-[#71717A] dark:text-[#9CA3AF]">
            Appels récents
          </div>
          <div className="mt-1 text-lg font-semibold text-[#18181B] dark:text-[#F5F4EF] tabular-nums">
            {report.totalCallCount}
          </div>
        </div>
        <div className="p-3 rounded-xl bg-white dark:bg-[#151B1F] border border-[#E6E5DF] dark:border-[#252D33]">
          <div className="text-[11px] text-[#71717A] dark:text-[#9CA3AF]">
            Appels manqués
          </div>
          <div className="mt-1 text-lg font-semibold text-[#B91C1C] dark:text-[#FCA5A5] tabular-nums">
            {report.missedCallsCount}
          </div>
        </div>
        <div className="p-3 rounded-xl bg-white dark:bg-[#151B1F] border border-[#E6E5DF] dark:border-[#252D33]">
          <div className="text-[11px] text-[#71717A] dark:text-[#9CA3AF]">
            Entrants / Sortants
          </div>
          <div className="mt-1 text-lg font-semibold text-[#18181B] dark:text-[#F5F4EF] tabular-nums">
            {report.incomingCallsCount} / {report.outgoingCallsCount}
          </div>
        </div>
      </div>

      {/* Top Contacts Summary */}
      {report.topContacts.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-medium text-[#18181B] dark:text-[#F5F4EF]">
            Correspondants les plus actifs
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {report.topContacts.slice(0, 6).map((c) => (
              <div
                key={c.number}
                className="px-3 py-2 rounded-xl bg-white dark:bg-[#151B1F] border border-[#E6E5DF] dark:border-[#252D33] flex items-center justify-between gap-2 text-xs min-w-0"
              >
                <div className="min-w-0">
                  <div className="font-medium text-[#18181B] dark:text-[#F5F4EF] truncate">
                    {c.contactName || c.number}
                  </div>
                  {c.contactName && (
                    <div className="font-mono text-[11px] text-[#71717A] dark:text-[#9CA3AF] truncate tabular-nums">
                      {c.number}
                    </div>
                  )}
                </div>
                <div className="text-[11px] text-[#52525B] dark:text-[#CBD5E1] text-right tabular-nums shrink-0">
                  <span>{c.smsCount} SMS</span>
                  <span aria-hidden="true"> · </span>
                  <span>{c.callCount} appels</span>
                  {c.missedCount > 0 && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span className="text-[#B91C1C] dark:text-[#FCA5A5] font-medium">
                        {c.missedCount} manq.
                      </span>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search & Segmented Filter */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher par numéro, contact ou texte SMS..."
            className="w-full pl-8 pr-3 py-2 text-xs bg-white dark:bg-[#151B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] placeholder:text-[#71717A] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: 'Tous' },
              { id: 'missed', label: 'Appels manqués' },
              { id: 'calls', label: 'Appels récents' },
              { id: 'sms', label: 'SMS' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setTab(f.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === f.id
                  ? 'bg-[#0F766E] text-white border-[#0F766E]'
                  : 'bg-white dark:bg-[#151B1F] text-[#52525B] dark:text-[#CBD5E1] border-[#DCDCD5] dark:border-[#2A3339] hover:border-[#0F766E]/50'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Entries List */}
      {timelineItems.length === 0 ? (
        <div className="py-6 text-center text-xs text-[#71717A] dark:text-[#9CA3AF] border border-dashed border-[#DCDCD5] dark:border-[#2A3339] rounded-xl">
          Aucun appel ou SMS ne correspond à votre filtre dans cette source autorisée.
        </div>
      ) : (
        <div className="max-h-[420px] overflow-y-auto sora-scroll pr-1 space-y-2">
          {timelineItems.map((item) => {
            if (item.kind === 'call') {
              const { call } = item;
              const meta = getCallStatusMeta(call.callType);
              const StatusIcon = meta.Icon;
              return (
                <article
                  key={`call-${call.id}`}
                  className="p-3 rounded-xl bg-white dark:bg-[#151B1F] border border-[#E6E5DF] dark:border-[#252D33] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${meta.toneClass}`}
                      >
                        <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>{meta.label}</span>
                      </span>
                      <span aria-hidden="true" className="text-[#A1A1AA]">
                        ·
                      </span>
                      <span className="font-semibold text-[#18181B] dark:text-[#F5F4EF] truncate">
                        {call.contactName || call.number}
                      </span>
                      {call.contactName && (
                        <span className="font-mono text-[11px] text-[#71717A] dark:text-[#9CA3AF] tabular-nums">
                          {call.number}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#71717A] dark:text-[#9CA3AF] tabular-nums">
                      Durée : {formatDurationFr(call.durationSeconds)}
                    </div>
                  </div>
                  <div className="text-[11px] text-[#71717A] dark:text-[#9CA3AF] tabular-nums shrink-0">
                    {formatDateTimeFr(call.timestamp, call.dateIso)}
                  </div>
                </article>
              );
            }

            const { sms } = item;
            const directionLabel =
              sms.direction === 'incoming'
                ? 'SMS reçu'
                : sms.direction === 'outgoing'
                ? 'SMS envoyé'
                : 'SMS';
            return (
              <article
                key={`sms-${sms.id}`}
                className="p-3 rounded-xl bg-white dark:bg-[#151B1F] border border-[#E6E5DF] dark:border-[#252D33] space-y-1.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                    <span className="inline-flex items-center gap-1 font-medium text-[#0F766E] dark:text-[#2DD4BF]">
                      <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                      <span>{directionLabel}</span>
                    </span>
                    <span aria-hidden="true" className="text-[#A1A1AA]">
                      ·
                    </span>
                    <span className="font-semibold text-[#18181B] dark:text-[#F5F4EF] truncate">
                      {sms.contactName || sms.address}
                    </span>
                    {sms.contactName && (
                      <span className="font-mono text-[11px] text-[#71717A] dark:text-[#9CA3AF] tabular-nums">
                        {sms.address}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-[#71717A] dark:text-[#9CA3AF] tabular-nums shrink-0">
                    {formatDateTimeFr(sms.timestamp, sms.dateIso)}
                  </span>
                </div>
                <p className="text-xs text-[#3F3F46] dark:text-[#D4D4D8] whitespace-pre-wrap break-words leading-relaxed">
                  {sms.body}
                </p>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export interface PhoneLocationShareCardProps {
  share: PhoneLocationShare;
  onUpdated?: (share: PhoneLocationShare) => void;
  onDeleted?: (id: string) => void;
}

export function PhoneLocationShareCard({
  share,
  onUpdated,
  onDeleted,
}: PhoneLocationShareCardProps) {
  const [copied, setCopied] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const absoluteShareUrl = useMemo(() => {
    if (typeof window === 'undefined') return share.shareUrl;
    return `${window.location.origin}${share.shareUrl}`;
  }, [share.shareUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(absoluteShareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setActionError('Impossible de copier automatiquement le lien.');
    }
  };

  const handleRefresh = async () => {
    setActionError(null);
    setRefreshing(true);
    try {
      const res = await fetch(
        `/api/phone/location-shares/${encodeURIComponent(share.id)}`,
        {
          headers: getAuthHeaders(),
          credentials: 'include',
        }
      );
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        share?: PhoneLocationShare;
        error?: string;
      };
      if (!res.ok || !data.share) {
        setActionError(data.error || 'Lien introuvable ou expiré.');
        return;
      }
      onUpdated?.(data.share);
    } catch {
      setActionError('Erreur lors de l’actualisation.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleDelete = async () => {
    setActionError(null);
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/phone/location-shares/${encodeURIComponent(share.id)}`,
        {
          method: 'DELETE',
          headers: getAuthHeaders(),
          credentials: 'include',
        }
      );
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setActionError(data.error || 'Suppression impossible.');
        return;
      }
      onDeleted?.(share.id);
    } catch {
      setActionError('Erreur lors de la révocation du lien.');
    } finally {
      setDeleting(false);
    }
  };

  const statusLabel =
    share.status === 'shared'
      ? 'Position partagée avec accord'
      : share.status === 'expired'
      ? 'Expiré'
      : 'En attente de consentement';

  const statusColor =
    share.status === 'shared'
      ? 'text-[#0F766E] dark:text-[#2DD4BF]'
      : share.status === 'expired'
      ? 'text-[#B91C1C] dark:text-[#FCA5A5]'
      : 'text-[#B45309] dark:text-[#FCD34D]';

  const coords = share.coordinates;
  const osmUrl = coords
    ? `https://www.openstreetmap.org/?mlat=${coords.lat}&mlon=${coords.lng}#map=16/${coords.lat}/${coords.lng}`
    : null;
  const gmapsUrl = coords
    ? `https://www.google.com/maps?q=${coords.lat},${coords.lng}`
    : null;

  return (
    <section
      aria-label={`Partage de position ${share.label}`}
      className="mt-4 p-4 sm:p-5 rounded-xl bg-white dark:bg-[#151A1E] border border-[#E6E5DF] dark:border-[#252D33] space-y-3 text-left"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 pb-3 border-b border-[#EFEFE9] dark:border-[#222A30]">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-medium">
            <MapPin className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
            <span className={`uppercase tracking-wide ${statusColor}`}>
              {statusLabel}
            </span>
            {share.targetPhone && (
              <>
                <span aria-hidden="true" className="text-[#A1A1AA]">·</span>
                <span className="font-mono text-[#52525B] dark:text-[#CBD5E1] tabular-nums">
                  {share.targetPhone}
                </span>
              </>
            )}
          </div>
          <h4 className="text-sm font-semibold text-[#18181B] dark:text-[#F5F4EF] break-words">
            {share.label}
          </h4>
          <p className="text-xs text-[#71717A] dark:text-[#9CA3AF] tabular-nums">
            Expire le {formatDateTimeFr(share.expiresAt)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#18181B] dark:text-[#E5E7EB] bg-[#F6F6F3] dark:bg-[#1C2328] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg hover:bg-[#EFEFE9] dark:hover:bg-[#242D33] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>
          <button
            type="button"
            onClick={() => void handleDelete()}
            disabled={deleting}
            title="Révoquer ce lien"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#B91C1C] dark:text-[#FCA5A5] bg-transparent border border-[#FECACA] dark:border-[#7F1D1D] rounded-lg hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/40 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Révoquer</span>
          </button>
        </div>
      </div>

      {/* Consent link */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <code className="flex-1 min-w-0 px-3 py-2 text-xs font-mono bg-[#FAF9F6] dark:bg-[#0E1113] border border-[#E6E5DF] dark:border-[#252D33] rounded-lg text-[#18181B] dark:text-[#E5E7EB] truncate">
          {absoluteShareUrl}
        </code>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="min-h-[38px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#2DD4BF] dark:text-[#0E1113] dark:hover:bg-[#14B8A6] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5" />
              <span>Copié</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copier le lien</span>
            </>
          )}
        </button>
      </div>

      {/* Shared Coordinates */}
      {coords ? (
        <div className="p-3.5 rounded-lg bg-[#F0FDFA]/70 dark:bg-[#0F766E]/10 border border-[#99F6E4] dark:border-[#0F766E]/40 space-y-2">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <p className="text-[11px] text-[#52525B] dark:text-[#9CA3AF]">Latitude</p>
              <p className="font-mono font-semibold text-[#18181B] dark:text-[#F5F4EF] tabular-nums">
                {coords.lat.toFixed(6)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#52525B] dark:text-[#9CA3AF]">Longitude</p>
              <p className="font-mono font-semibold text-[#18181B] dark:text-[#F5F4EF] tabular-nums">
                {coords.lng.toFixed(6)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#52525B] dark:text-[#9CA3AF]">Précision</p>
              <p className="font-mono font-semibold text-[#18181B] dark:text-[#F5F4EF] tabular-nums">
                ±{coords.accuracyMeters} m
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#52525B] dark:text-[#9CA3AF]">Reçue le</p>
              <p className="font-medium text-[#18181B] dark:text-[#F5F4EF] tabular-nums">
                {formatDateTimeFr(coords.capturedAt)}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
            {osmUrl && (
              <a
                href={osmUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[#0F766E] dark:text-[#2DD4BF] hover:underline"
              >
                <span>Voir sur OpenStreetMap</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            {gmapsUrl && (
              <a
                href={gmapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[#0F766E] dark:text-[#2DD4BF] hover:underline"
              >
                <span>Voir sur Google Maps</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>
      ) : (
        <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
          Envoyez ce lien à la personne concernée (ou ouvrez-le sur votre propre téléphone). Aucune coordonnée n’est envoyée tant qu’elle n’appuie pas volontairement sur « Autoriser et partager ma position actuelle ».
        </p>
      )}

      {actionError && (
        <p role="alert" className="text-xs text-[#B91C1C] dark:text-[#FCA5A5]">
          {actionError}
        </p>
      )}
    </section>
  );
}

