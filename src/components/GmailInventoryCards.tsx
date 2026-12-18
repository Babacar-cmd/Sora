import { useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  FileArchive,
  Globe,
  Inbox,
  KeyRound,
  Layers,
  Loader2,
  Mail,
  Paperclip,
  Search,
  ShieldAlert,
  Sparkles,
  Upload,
} from 'lucide-react';
import type {
  EmailPublicFootprintResult,
  ExternalMailSessionInfo,
  GmailAuthPrompt,
  GmailInboxInventoryResult,
  GmailPlatformInventoryResult,
  GmailPlatformSignalType,
} from '../types/sora';
import {
  getAuthHeaders,
  setGmailSession,
  setImapSession,
} from '../utils/authSession';
import {
  GmailPopupAuthError,
  googleSignInForGmail,
  type GmailSignedInInfo,
} from '../utils/gmailAuth';
import {
  connectMicrosoftOAuthPopup,
  MicrosoftOAuthConnectError,
} from '../utils/microsoftMailAuth';
import { GoogleSignInButton } from './GoogleSignInButton';

function formatShortDate(ts?: number): string {
  if (!ts || !Number.isFinite(ts)) return '—';
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(ts));
  } catch {
    return '—';
  }
}

export type EmailConnectSuccessInfo =
  | ({ kind: 'gmail' } & GmailSignedInInfo)
  | { kind: 'imap'; email: string; imapSession: ExternalMailSessionInfo }
  | { kind: 'microsoft'; email: string; imapSession: ExternalMailSessionInfo }
  | { kind: 'archive'; email: string; imapSession: ExternalMailSessionInfo }
  | { kind: 'jmap'; email: string; imapSession: ExternalMailSessionInfo };

interface GmailConnectCardProps {
  prompt: GmailAuthPrompt;
  onConnected?: (
    info: EmailConnectSuccessInfo,
    prompt: GmailAuthPrompt
  ) => Promise<void> | void;
  onPublicFootprint?: (result: EmailPublicFootprintResult) => void;
}

export function GmailConnectCard({
  prompt,
  onConnected,
  onPublicFootprint,
}: GmailConnectCardProps) {
  const [activePanel, setActivePanel] = useState<'none' | 'token' | 'imap'>('none');
  const [imapEmail, setImapEmail] = useState(prompt.requestedEmail || '');
  const [imapHost, setImapHost] = useState(prompt.suggestedImapHost || '');
  const [imapPort, setImapPort] = useState<number>(
    prompt.suggestedImapPort || 993
  );
  const [imapPassword, setImapPassword] = useState('');

  // Passwordless read-only token state
  const [tokenType, setTokenType] = useState<'jmap' | 'microsoft' | 'gmail'>(
    prompt.providerKind === 'microsoft'
      ? 'microsoft'
      : prompt.providerKind === 'gmail'
      ? 'gmail'
      : 'jmap'
  );
  const [tokenEmail, setTokenEmail] = useState(prompt.requestedEmail || '');
  const [tokenValue, setTokenValue] = useState('');
  const [jmapBaseUrl, setJmapBaseUrl] = useState('');

  const archiveInputRef = useRef<HTMLInputElement | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [uploadingArchive, setUploadingArchive] = useState(false);
  const [connectingToken, setConnectingToken] = useState(false);
  const [scanningPublic, setScanningPublic] = useState(false);
  const [localFootprint, setLocalFootprint] =
    useState<EmailPublicFootprintResult | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [msSetupInfo, setMsSetupInfo] = useState<{
    message: string;
    callbackUrl?: string;
    missingVars?: string[];
  } | null>(null);
  const [domainAuthHelp, setDomainAuthHelp] = useState<{
    kind: 'unauthorized_domain' | 'oauth_test_user';
    copyValue: string;
    copyLabel: string;
    consoleUrl: string;
    consoleLabel: string;
  } | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);

  const openImapFallbackForm = () => {
    const emailVal = (imapEmail || prompt.requestedEmail || '').trim().toLowerCase();
    const isGoogleAddr =
      emailVal.endsWith('@gmail.com') ||
      emailVal.endsWith('@googlemail.com') ||
      prompt.providerKind === 'gmail';
    if (!imapHost.trim()) {
      setImapHost(
        prompt.suggestedImapHost || (isGoogleAddr ? 'imap.gmail.com' : '')
      );
    }
    if (!imapPort) {
      setImapPort(prompt.suggestedImapPort || 993);
    }
    setError(null);
    setDomainAuthHelp(null);
    setMsSetupInfo(null);
    setActivePanel('imap');
  };

  const handleCopyValue = async (val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedDomain(true);
      setTimeout(() => setCopiedDomain(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setDomainAuthHelp(null);
    setMsSetupInfo(null);
    setSigningIn(true);
    try {
      const info = await googleSignInForGmail(prompt.requestedEmail);
      await onConnected?.({ kind: 'gmail', ...info }, prompt);
    } catch (err) {
      if (err instanceof GmailPopupAuthError) {
        setError(err.message);
        if (err.code === 'auth/unauthorized-domain') {
          setDomainAuthHelp({
            kind: 'unauthorized_domain',
            copyValue: err.hostname,
            copyLabel: `Copier ${err.hostname}`,
            consoleUrl: err.authorizedDomainsUrl,
            consoleLabel: 'Firebase → Domaines autorisés',
          });
        } else if (
          err.code === 'auth/access-denied' ||
          err.code === 'auth/popup-closed-by-user' ||
          err.code === 'auth/cancelled-popup-request' ||
          err.code === 'auth/unknown'
        ) {
          const targetAddr = (prompt.requestedEmail || imapEmail || '')
            .trim()
            .toLowerCase();
          setDomainAuthHelp({
            kind: 'oauth_test_user',
            copyValue: targetAddr || err.firebaseProjectId,
            copyLabel: targetAddr ? `Copier ${targetAddr}` : 'Copier ID projet',
            consoleUrl: err.oauthTestUsersUrl,
            consoleLabel: 'Google Cloud → Utilisateurs tests',
          });
        }
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Impossible de finaliser la connexion Google.'
        );
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleMicrosoftOAuth = async () => {
    setError(null);
    setDomainAuthHelp(null);
    setMsSetupInfo(null);
    setSigningIn(true);
    try {
      const session = await connectMicrosoftOAuthPopup(prompt.requestedEmail);
      await onConnected?.(
        {
          kind: 'microsoft',
          email: session.email,
          imapSession: session,
        },
        prompt
      );
    } catch (err) {
      if (err instanceof MicrosoftOAuthConnectError && err.code === 'not_configured') {
        setMsSetupInfo({
          message: err.message,
          callbackUrl: err.callbackUrl,
          missingVars: err.missingVars,
        });
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Connexion Microsoft OAuth impossible.'
        );
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleArchiveSelected = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setDomainAuthHelp(null);
    setMsSetupInfo(null);
    setUploadingArchive(true);
    try {
      const formData = new FormData();
      formData.append('archive', file);
      if (prompt.requestedEmail) {
        formData.append('email', prompt.requestedEmail);
      }
      const res = await fetch('/api/email/archive/import', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: formData,
      });
      const data = (await res.json().catch(() => ({}))) as {
        session?: ExternalMailSessionInfo;
        error?: string;
      };
      if (!res.ok || !data.session) {
        throw new Error(
          data.error || 'Impossible d’analyser cette archive e-mail.'
        );
      }
      setImapSession(data.session);
      await onConnected?.(
        {
          kind: 'archive',
          email: data.session.email,
          imapSession: data.session,
        },
        { ...prompt, requestedEmail: data.session.email }
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erreur lors de l’import de l’archive.'
      );
    } finally {
      setUploadingArchive(false);
      if (archiveInputRef.current) {
        archiveInputRef.current.value = '';
      }
    }
  };

  const handleTokenConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setDomainAuthHelp(null);
    if (!tokenValue.trim()) {
      setError('Collez un jeton API lecture seule.');
      return;
    }
    setConnectingToken(true);
    try {
      const res = await fetch('/api/email/token/connect', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          tokenType,
          token: tokenValue.trim(),
          email: tokenEmail.trim() || prompt.requestedEmail || undefined,
          jmapBaseUrl:
            tokenType === 'jmap' ? jmapBaseUrl.trim() || undefined : undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        tokenType?: 'jmap' | 'microsoft' | 'gmail';
        session?: ExternalMailSessionInfo;
        gmailEmail?: string;
        gmailAccessToken?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Jeton API lecture seule refusé.');
      }

      if (
        data.tokenType === 'gmail' &&
        data.gmailAccessToken &&
        data.gmailEmail
      ) {
        setGmailSession(data.gmailAccessToken, data.gmailEmail);
        setTokenValue('');
        await onConnected?.(
          {
            kind: 'gmail',
            email: data.gmailEmail,
            displayName: null,
            photoUrl: null,
            accessToken: data.gmailAccessToken,
          },
          prompt
        );
        return;
      }

      if (!data.session) {
        throw new Error('Réponse de session API incomplète.');
      }
      setImapSession(data.session);
      setTokenValue('');
      await onConnected?.(
        {
          kind: data.tokenType === 'microsoft' ? 'microsoft' : 'jmap',
          email: data.session.email,
          imapSession: data.session,
        },
        prompt
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de valider ce jeton lecture seule.'
      );
    } finally {
      setConnectingToken(false);
    }
  };

  const handleScanPublicFootprint = async () => {
    const email = (prompt.requestedEmail || imapEmail || tokenEmail || '')
      .trim()
      .toLowerCase();
    if (!email || !email.includes('@')) {
      setError('Adresse e-mail requise pour vérifier l’empreinte publique.');
      return;
    }
    setError(null);
    setScanningPublic(true);
    try {
      const res = await fetch('/api/email/public-footprint', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ email }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        result?: EmailPublicFootprintResult;
        error?: string;
      };
      if (!res.ok || !data.result) {
        throw new Error(
          data.error || 'Impossible de vérifier l’empreinte publique.'
        );
      }
      setLocalFootprint(data.result);
      onPublicFootprint?.(data.result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erreur lors de la vérification publique OSINT.'
      );
    } finally {
      setScanningPublic(false);
    }
  };

  const handleImapConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanEmail = imapEmail.trim().toLowerCase();
    const cleanHost = imapHost.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Adresse e-mail invalide.');
      return;
    }
    if (!imapPassword) {
      setError('Saisissez votre mot de passe ou mot de passe d’application.');
      return;
    }
    setSigningIn(true);
    try {
      const res = await fetch('/api/email/imap/connect', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          email: cleanEmail,
          password: imapPassword,
          imapHost: cleanHost || undefined,
          imapPort,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        session?: ExternalMailSessionInfo;
        error?: string;
      };
      if (!res.ok || !data.session) {
        throw new Error(
          data.error || 'Connexion à la messagerie externe refusée.'
        );
      }
      setImapSession(data.session);
      setImapPassword('');
      await onConnected?.(
        {
          kind: 'imap',
          email: data.session.email,
          imapSession: data.session,
        },
        prompt
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de connecter cette messagerie externe.'
      );
    } finally {
      setSigningIn(false);
    }
  };

  const canShowGoogleButton =
    prompt.supportsGoogleOAuth !== false && prompt.providerKind === 'gmail';
  const canShowMicrosoftButton =
    prompt.supportsMicrosoftOAuth === true || prompt.providerKind === 'microsoft';

  return (
    <div className="mt-4 p-4 sm:p-5 rounded-2xl bg-[#FAF9F6] dark:bg-[#192025] border border-[#E2E0D8] dark:border-[#2A343B] space-y-3.5">
      <div className="flex items-start gap-3">
        <span className="w-9 h-9 rounded-xl bg-[#EEF7F6] dark:bg-[#132624] text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
          <KeyRound className="w-4 h-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h4 className="text-sm font-semibold text-[#18181B] dark:text-[#F5F4EF]">
            {prompt.reason === 'account_mismatch'
              ? 'Autre compte e-mail requis'
              : prompt.reason === 'token_expired'
              ? 'Reconnecter la messagerie (lecture seule)'
              : 'Options d’analyse sans mot de passe & lecture seule'}
          </h4>
          <p className="mt-1 text-xs sm:text-[13px] text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
            {prompt.message}
          </p>
          {(prompt.requestedEmail || prompt.connectedEmail || prompt.providerLabel) && (
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#52525B] dark:text-[#9CA3AF]">
              {prompt.requestedEmail && (
                <span>
                  Adresse ciblée :{' '}
                  <strong className="font-mono text-[#18181B] dark:text-[#F1F0EA]">
                    {prompt.requestedEmail}
                  </strong>
                </span>
              )}
              {prompt.providerLabel && (
                <span>
                  · Fournisseur :{' '}
                  <strong className="text-[#18181B] dark:text-[#F1F0EA]">
                    {prompt.providerLabel}
                  </strong>
                </span>
              )}
              {prompt.connectedEmail && (
                <span>
                  · Connecté :{' '}
                  <strong className="font-mono text-[#B91C1C] dark:text-[#FCA5A5]">
                    {prompt.connectedEmail}
                  </strong>
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Passwordless Methods Section */}
      <div className="space-y-2.5 pt-1">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-[#0F766E] dark:text-[#2DD4BF]">
          Méthodes sans mot de passe (lecture seule)
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canShowGoogleButton && (
            <GoogleSignInButton
              loading={signingIn}
              label={
                prompt.requestedEmail
                  ? `Google OAuth · ${prompt.requestedEmail}`
                  : 'Se connecter avec Google'
              }
              onClick={() => void handleGoogleSignIn()}
            />
          )}

          {canShowMicrosoftButton && (
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void handleMicrosoftOAuth()}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              {signingIn ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Mail className="w-3.5 h-3.5" />
              )}
              <span>
                Outlook / 365 (OAuth sans mot de passe)
              </span>
            </button>
          )}

          {/* Archive import (.mbox / .eml / .zip) — universal passwordless */}
          <input
            ref={archiveInputRef}
            type="file"
            accept=".mbox,.eml,.zip"
            className="hidden"
            onChange={(e) => void handleArchiveSelected(e.target.files?.[0])}
          />
          <button
            type="button"
            disabled={uploadingArchive}
            onClick={() => archiveInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-white dark:bg-[#151B1F] text-[#18181B] dark:text-[#F1F0EA] border border-[#DCDCD5] dark:border-[#2C353C] hover:border-[#0F766E]/60 transition-colors cursor-pointer whitespace-nowrap"
          >
            {uploadingArchive ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F766E]" />
            ) : (
              <Upload className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
            )}
            <span>Importer une archive (.mbox / .eml / .zip)</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setActivePanel((p) => (p === 'token' ? 'none' : 'token'))
            }
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
              activePanel === 'token'
                ? 'bg-[#0F766E] text-white border-[#0F766E]'
                : 'bg-white dark:bg-[#151B1F] text-[#18181B] dark:text-[#F1F0EA] border-[#DCDCD5] dark:border-[#2C353C] hover:border-[#0F766E]/60'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Jeton API lecture seule (JMAP / Graph)</span>
          </button>

          {prompt.requestedEmail && (
            <button
              type="button"
              disabled={scanningPublic}
              onClick={() => void handleScanPublicFootprint()}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-white dark:bg-[#151B1F] text-[#18181B] dark:text-[#F1F0EA] border border-[#DCDCD5] dark:border-[#2C353C] hover:border-[#0F766E]/60 transition-colors cursor-pointer whitespace-nowrap"
            >
              {scanningPublic ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F766E]" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
              )}
              <span>Empreinte publique sans connexion</span>
            </button>
          )}
        </div>

        <p className="text-[11px] text-[#71717A] dark:text-[#9CA3AF] leading-relaxed">
          0 mot de passe requis pour ces options : importez un export Takeout/Thunderbird/Apple Mail/Proton (<code>.mbox</code>, <code>.eml</code>, <code>.zip</code>), connectez un compte OAuth, ou utilisez un jeton API révocable.
        </p>

        {prompt.supportsImap !== false && (
          <button
            type="button"
            onClick={() =>
              activePanel === 'imap'
                ? setActivePanel('none')
                : openImapFallbackForm()
            }
            className="text-[11px] font-medium text-[#52525B] dark:text-[#9CA3AF] hover:text-[#0F766E] dark:hover:text-[#2DD4BF] hover:underline cursor-pointer"
          >
            {activePanel === 'imap'
              ? 'Masquer la connexion IMAP manuelle'
              : 'Ou utiliser une connexion IMAP (mot de passe d’application)'}
          </button>
        )}
      </div>

      {/* Microsoft OAuth missing server config info */}
      {msSetupInfo && (
        <div
          role="status"
          className="p-3 rounded-xl bg-[#FFFBEB] dark:bg-[#2B2111] border border-[#FDE68A] dark:border-[#78350F] text-xs text-[#92400E] dark:text-[#FDE68A] space-y-1.5"
        >
          <p>{msSetupInfo.message}</p>
          {msSetupInfo.callbackUrl && (
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span>URL de redirection à autoriser dans Entra ID :</span>
              <code className="px-1.5 py-0.5 rounded bg-white/80 dark:bg-black/30 font-mono">
                {msSetupInfo.callbackUrl}
              </code>
            </div>
          )}
          <p className="text-[11px] opacity-90">
            En attendant, vous pouvez importer une archive <code>.mbox/.eml/.zip</code> ci-dessus sans aucun mot de passe.
          </p>
        </div>
      )}

      {/* Read-only API Token Form (JMAP / Graph / Gmail) */}
      {activePanel === 'token' && (
        <form
          onSubmit={(e) => void handleTokenConnect(e)}
          className="p-3.5 rounded-xl bg-white dark:bg-[#151B1F] border border-[#E2E0D8] dark:border-[#2A343B] space-y-2.5"
        >
          <div className="text-xs font-semibold text-[#18181B] dark:text-[#F5F4EF]">
            Jeton API lecture seule (sans mot de passe principal)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              value={tokenType}
              onChange={(e) =>
                setTokenType(e.target.value as 'jmap' | 'microsoft' | 'gmail')
              }
              aria-label="Type de jeton API"
              className="w-full px-3 py-2 text-xs bg-[#FAF9F6] dark:bg-[#161B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA]"
            >
              <option value="jmap">JMAP (Fastmail, Stalwart...)</option>
              <option value="microsoft">Microsoft Graph Bearer (Mail.Read)</option>
              <option value="gmail">Gmail API Bearer (gmail.readonly)</option>
            </select>
            <input
              type="email"
              value={tokenEmail}
              onChange={(e) => setTokenEmail(e.target.value)}
              placeholder={
                tokenType === 'jmap'
                  ? 'Adresse e-mail (requise pour JMAP)'
                  : 'Adresse e-mail (vérifiée automatiquement)'
              }
              required={tokenType === 'jmap'}
              className="w-full px-3 py-2 text-xs bg-[#FAF9F6] dark:bg-[#161B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA]"
            />
          </div>
          {tokenType === 'jmap' && (
            <input
              type="url"
              value={jmapBaseUrl}
              onChange={(e) => setJmapBaseUrl(e.target.value)}
              placeholder="URL JMAP optionnelle (auto pour Fastmail, ou ex. https://mail.domaine.fr)"
              className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F6] dark:bg-[#161B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA]"
            />
          )}
          <input
            type="password"
            required
            value={tokenValue}
            onChange={(e) => setTokenValue(e.target.value)}
            placeholder="Collez votre jeton API lecture seule (révocable à tout moment)"
            className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F6] dark:bg-[#161B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA]"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="submit"
              disabled={connectingToken}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-60 cursor-pointer"
            >
              {connectingToken && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {connectingToken ? 'Validation...' : 'Valider le jeton lecture seule'}
              </span>
            </button>
            <span className="text-[11px] text-[#71717A] dark:text-[#9CA3AF]">
              Stocké uniquement en mémoire · Aucun mot de passe
            </span>
          </div>
        </form>
      )}

      {/* Optional IMAP Form (fallback) */}
      {activePanel === 'imap' && (
        <form
          onSubmit={(e) => void handleImapConnect(e)}
          className="p-3.5 rounded-xl bg-white dark:bg-[#151B1F] border border-[#E2E0D8] dark:border-[#2A343B] space-y-2.5"
        >
          {(prompt.appPasswordHint || imapHost.includes('imap.gmail.com')) && (
            <p className="text-[11px] text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
              {imapHost.includes('imap.gmail.com') ||
              imapEmail.trim().toLowerCase().endsWith('@gmail.com') ? (
                <>
                  Saisissez un mot de passe d’application Google (16 caractères) sans modifier votre mot de passe principal.{' '}
                  <a
                    href="https://myaccount.google.com/apppasswords"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[#0F766E] dark:text-[#2DD4BF] hover:underline"
                  >
                    <span>Créer un mot de passe d’application Google</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </>
              ) : (
                prompt.appPasswordHint
              )}
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="email"
              required
              value={imapEmail}
              onChange={(e) => setImapEmail(e.target.value)}
              placeholder="Adresse e-mail externe"
              className="w-full px-3 py-2 text-xs bg-[#FAF9F6] dark:bg-[#161B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25"
            />
            <input
              type="password"
              required
              autoComplete="current-password"
              value={imapPassword}
              onChange={(e) => setImapPassword(e.target.value)}
              placeholder="Mot de passe ou mot de passe d’application"
              className="w-full px-3 py-2 text-xs bg-[#FAF9F6] dark:bg-[#161B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={imapHost}
              onChange={(e) => setImapHost(e.target.value)}
              placeholder="Serveur IMAP (ex. outlook.office365.com)"
              className="sm:col-span-2 w-full px-3 py-2 text-xs font-mono bg-[#FAF9F6] dark:bg-[#161B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25"
            />
            <select
              value={imapPort}
              onChange={(e) => setImapPort(Number(e.target.value))}
              aria-label="Port IMAP sécurisé"
              className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F6] dark:bg-[#161B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25"
            >
              <option value={993}>Port 993 (TLS)</option>
              <option value={143}>Port 143 (STARTTLS)</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="submit"
              disabled={signingIn}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {signingIn && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {signingIn
                  ? 'Vérification en cours...'
                  : 'Autoriser en lecture seule (IMAP)'}
              </span>
            </button>
            <span className="text-[11px] text-[#71717A] dark:text-[#9CA3AF]">
              Session en mémoire uniquement · Lecture seule
            </span>
          </div>
        </form>
      )}

      {error && !domainAuthHelp && (
        <p className="text-xs text-[#B91C1C] dark:text-[#FCA5A5]" role="alert">
          {error}
        </p>
      )}

      {domainAuthHelp && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-[#FEF2F2] dark:bg-[#2A1618] border border-[#FECACA] dark:border-[#7F1D1D] space-y-2.5 text-xs"
        >
          <div className="flex items-start gap-2 text-[#991B1B] dark:text-[#FCA5A5]">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <p className="leading-relaxed">{error}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => archiveInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] transition-colors cursor-pointer"
            >
              <FileArchive className="w-3.5 h-3.5" />
              <span>Importer Takeout (.mbox/.zip) sans mot de passe</span>
            </button>
            <button
              type="button"
              onClick={openImapFallbackForm}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white dark:bg-[#151B1F] text-[#18181B] dark:text-[#F1F0EA] border border-[#E4E3DC] dark:border-[#374151] hover:border-[#0F766E]/50 cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Repli IMAP</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyValue(domainAuthHelp.copyValue)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-mono rounded-lg bg-white dark:bg-[#151B1F] text-[#18181B] dark:text-[#F1F0EA] border border-[#E4E3DC] dark:border-[#374151] hover:border-[#0F766E]/50 cursor-pointer"
            >
              {copiedDomain ? (
                <Check className="w-3 h-3 text-[#0F766E] dark:text-[#2DD4BF]" />
              ) : (
                <Copy className="w-3 h-3" />
              )}
              <span>
                {copiedDomain ? 'Copié' : domainAuthHelp.copyLabel}
              </span>
            </button>
            <a
              href={domainAuthHelp.consoleUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-lg bg-white dark:bg-[#151B1F] text-[#0F766E] dark:text-[#2DD4BF] border border-[#E4E3DC] dark:border-[#374151] hover:underline"
            >
              <span>{domainAuthHelp.consoleLabel}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      )}

      {!onPublicFootprint && localFootprint && (
        <EmailPublicFootprintCard data={localFootprint} />
      )}
    </div>
  );
}

export function EmailPublicFootprintCard({
  data,
}: {
  data: EmailPublicFootprintResult;
}) {
  return (
    <section
      aria-label="Empreinte publique sans mot de passe"
      className="mt-4 p-4 sm:p-5 rounded-2xl bg-[#FAF9F6] dark:bg-[#192025] border border-[#E2E0D8] dark:border-[#2A343B] space-y-3"
    >
      <div className="flex flex-wrap items-center gap-2 text-xs text-[#0F766E] dark:text-[#2DD4BF] font-medium pb-2.5 border-b border-[#EAE9E2] dark:border-[#262F35]">
        <Sparkles className="w-3.5 h-3.5 shrink-0" />
        <span>Empreinte publique OSINT (0 mot de passe, 0 connexion)</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono">{data.email}</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {data.signals.map((sig, idx) => (
          <div
            key={`${sig.source}-${idx}`}
            className="p-3 rounded-xl bg-white dark:bg-[#151B1F] border border-[#E6E5DF] dark:border-[#252D33] space-y-1 min-w-0"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#0F766E] dark:text-[#2DD4BF] truncate">
                {sig.source}
              </span>
              {sig.url && (
                <a
                  href={sig.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] text-[#0F766E] dark:text-[#2DD4BF] hover:underline inline-flex items-center gap-1 shrink-0"
                >
                  <span>Ouvrir</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
            <div className="text-xs font-medium text-[#18181B] dark:text-[#F5F4EF] break-words">
              {sig.label}
            </div>
            {sig.details && (
              <div className="text-[11px] text-[#71717A] dark:text-[#9CA3AF] break-words">
                {sig.details}
              </div>
            )}
          </div>
        ))}
      </div>

      <p className="text-[11px] text-[#71717A] dark:text-[#9CA3AF] leading-relaxed">
        Ces résultats proviennent uniquement de registres et profils publics ouverts. Pour l’inventaire complet des plateformes privées et des messages sans saisir de mot de passe, utilisez Google/Microsoft OAuth, un jeton API ou l’import d’archive (.mbox / .eml / .zip).
      </p>
    </section>
  );
}

interface GmailPlatformsCardProps {
  data: GmailPlatformInventoryResult;
  onRequestInboxInventory?: (email: string) => void;
}

const SIGNAL_FILTERS: Array<'Toutes' | GmailPlatformSignalType> = [
  'Toutes',
  'Connexion / Sécurité',
  'Inscription / Vérification',
  'OAuth / Application',
  'Facturation / Abonnement',
  'Service / Espace',
];

export function GmailPlatformsCard({
  data,
  onRequestInboxInventory,
}: GmailPlatformsCardProps) {
  const [search, setSearch] = useState('');
  const [signalFilter, setSignalFilter] =
    useState<'Toutes' | GmailPlatformSignalType>('Toutes');

  const filteredPlatforms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.platforms.filter((p) => {
      if (signalFilter !== 'Toutes' && p.signalType !== signalFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.serviceName.toLowerCase().includes(q) ||
        p.domain.toLowerCase().includes(q) ||
        (p.sampleSubject || '').toLowerCase().includes(q)
      );
    });
  }, [data.platforms, search, signalFilter]);

  return (
    <section
      aria-label="Inventaire des plateformes authentifiées"
      className="mt-4 p-4 sm:p-5 rounded-2xl bg-[#FAF9F6] dark:bg-[#192025] border border-[#E2E0D8] dark:border-[#2A343B] space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-[#EAE9E2] dark:border-[#262F35]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#0F766E] dark:text-[#2DD4BF] font-medium">
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span>Plateformes &amp; espaces détectés</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{data.verifiedEmail}</span>
            {data.providerLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#52525B] dark:text-[#9CA3AF]">
                  {data.providerLabel}
                </span>
              </>
            )}
          </div>
          <p className="mt-1 text-xs text-[#52525B] dark:text-[#A1A8B0]">
            {data.platforms.length} plateforme
            {data.platforms.length > 1 ? 's' : ''} identifiée
            {data.platforms.length > 1 ? 's' : ''} via en-têtes d’authentification (
            {data.scannedMessagesCount} métadonnées analysées · boîte de réception
            non lue)
          </p>
        </div>

        {onRequestInboxInventory && (
          <button
            type="button"
            onClick={() => onRequestInboxInventory(data.verifiedEmail)}
            className="min-h-[38px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white dark:bg-[#151B1F] text-[#18181B] dark:text-[#F1F0EA] border border-[#DCDAD1] dark:border-[#2C353C] hover:border-[#0F766E]/50 dark:hover:border-[#2DD4BF]/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Inbox className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
            <span>Inventorier la boîte de réception</span>
          </button>
        )}
      </div>

      {data.platforms.length > 0 && (
        <div className="space-y-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrer par nom de service ou domaine (ex. github, stripe)..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-white dark:bg-[#151B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] placeholder:text-[#71717A] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {SIGNAL_FILTERS.map((sig) => (
              <button
                key={sig}
                type="button"
                onClick={() => setSignalFilter(sig)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors cursor-pointer ${
                  signalFilter === sig
                    ? 'bg-[#0F766E] text-white border-[#0F766E]'
                    : 'bg-white dark:bg-[#151B1F] text-[#52525B] dark:text-[#9CA3AF] border-[#E4E3DC] dark:border-[#2A3339] hover:text-[#18181B] dark:hover:text-white'
                }`}
              >
                {sig}
              </button>
            ))}
          </div>
        </div>
      )}

      {filteredPlatforms.length === 0 ? (
        <div className="py-6 text-center text-xs text-[#71717A] dark:text-[#9CA3AF] border border-dashed border-[#DCDCD5] dark:border-[#2A3339] rounded-xl">
          {data.platforms.length === 0
            ? 'Aucune plateforme externe identifiée dans les métadonnées récentes de ce compte.'
            : 'Aucune plateforme ne correspond à ce filtre.'}
        </div>
      ) : (
        <div className="max-h-[340px] overflow-y-auto sora-scroll pr-1 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {filteredPlatforms.map((plat) => (
            <div
              key={plat.domain}
              className="p-3 rounded-xl bg-white dark:bg-[#151B1F] border border-[#E6E5DF] dark:border-[#252D33] flex flex-col justify-between gap-2 min-w-0"
            >
              <div className="flex items-start justify-between gap-2 min-w-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#18181B] dark:text-[#F5F4EF] truncate">
                    <Globe className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                    <span className="truncate">{plat.serviceName}</span>
                  </div>
                  <div className="mt-0.5 text-[11px] font-mono text-[#71717A] dark:text-[#9CA3AF] truncate">
                    {plat.domain}
                  </div>
                </div>
                <span className="text-[11px] tabular-nums font-medium text-[#52525B] dark:text-[#CBD5E1] shrink-0">
                  {plat.emailCount} msg
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#52525B] dark:text-[#9CA3AF] pt-1 border-t border-[#F2F1EC] dark:border-[#20272D]">
                <span className="inline-flex items-center gap-1 text-[#0F766E] dark:text-[#2DD4BF] font-medium truncate">
                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                  <span className="truncate">{plat.signalType}</span>
                </span>
                <span className="tabular-nums shrink-0">
                  {formatShortDate(plat.lastSeenAt)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

interface GmailInboxCardProps {
  data: GmailInboxInventoryResult;
  loadingMore?: boolean;
  onLoadMore?: (nextPageToken: string) => Promise<void> | void;
}

export function GmailInboxCard({
  data,
  loadingMore = false,
  onLoadMore,
}: GmailInboxCardProps) {
  const [filterText, setFilterText] = useState('');
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const visibleMessages = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return data.messages.filter((msg) => {
      if (onlyUnread && !msg.unread) return false;
      if (!q) return true;
      return (
        msg.subject.toLowerCase().includes(q) ||
        msg.fromName.toLowerCase().includes(q) ||
        msg.fromEmail.toLowerCase().includes(q) ||
        msg.snippet.toLowerCase().includes(q)
      );
    });
  }, [data.messages, filterText, onlyUnread]);

  return (
    <section
      aria-label="Inventaire des messages de la boîte de réception"
      className="mt-4 p-4 sm:p-5 rounded-2xl bg-[#FAF9F6] dark:bg-[#192025] border border-[#E2E0D8] dark:border-[#2A343B] space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#EAE9E2] dark:border-[#262F35]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF]">
            <Mail className="w-3.5 h-3.5 shrink-0" />
            <span>
              Boîte de réception {data.providerLabel || 'Gmail'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{data.verifiedEmail}</span>
          </div>
          <p className="mt-1 text-xs text-[#52525B] dark:text-[#A1A8B0] tabular-nums">
            {data.scannedCount} message{data.scannedCount > 1 ? 's' : ''} récupéré
            {data.scannedCount > 1 ? 's' : ''} sur {data.totalInboxMessages} en
            boîte de réception ({data.unreadInboxMessages} non lu
            {data.unreadInboxMessages > 1 ? 's' : ''})
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Rechercher par expéditeur, objet ou contenu..."
            className="w-full pl-8 pr-3 py-2 text-xs bg-white dark:bg-[#151B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] placeholder:text-[#71717A] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25"
          />
        </div>
        <button
          type="button"
          onClick={() => setOnlyUnread((v) => !v)}
          className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
            onlyUnread
              ? 'bg-[#0F766E] text-white border-[#0F766E]'
              : 'bg-white dark:bg-[#151B1F] text-[#52525B] dark:text-[#CBD5E1] border-[#DCDCD5] dark:border-[#2A3339]'
          }`}
        >
          Non lus uniquement
        </button>
      </div>

      {visibleMessages.length === 0 ? (
        <div className="py-6 text-center text-xs text-[#71717A] dark:text-[#9CA3AF] border border-dashed border-[#DCDCD5] dark:border-[#2A3339] rounded-xl">
          Aucun message ne correspond à votre filtre.
        </div>
      ) : (
        <div className="max-h-[420px] overflow-y-auto sora-scroll pr-1 space-y-2.5">
          {visibleMessages.map((msg) => {
            const isExpanded = expandedId === msg.id;
            return (
              <article
                key={msg.id}
                className={`p-3 sm:p-3.5 rounded-xl bg-white dark:bg-[#151B1F] border transition-colors ${
                  msg.unread
                    ? 'border-[#0F766E]/45 dark:border-[#2DD4BF]/45'
                    : 'border-[#E6E5DF] dark:border-[#252D33]'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    setExpandedId((prev) => (prev === msg.id ? null : msg.id))
                  }
                  className="w-full text-left flex items-start justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {msg.unread && (
                        <span
                          className="w-2 h-2 rounded-full bg-[#0F766E] dark:bg-[#2DD4BF] shrink-0"
                          title="Non lu"
                        />
                      )}
                      <span className="font-semibold text-[#18181B] dark:text-[#F5F4EF] truncate max-w-[210px]">
                        {msg.fromName}
                      </span>
                      {msg.fromEmail && (
                        <span className="text-[11px] font-mono text-[#71717A] dark:text-[#9CA3AF] truncate max-w-[200px]">
                          &lt;{msg.fromEmail}&gt;
                        </span>
                      )}
                      <span className="text-[11px] text-[#71717A] dark:text-[#8A9199]">
                        · {msg.categoryLabel}
                      </span>
                    </div>

                    <h5 className="mt-1 text-[13px] font-semibold text-[#18181B] dark:text-[#F1F0EA] break-words">
                      {msg.subject}
                    </h5>
                    <p className="mt-0.5 text-xs text-[#52525B] dark:text-[#A1A8B0] line-clamp-2 break-words">
                      {msg.snippet || '(Aucun aperçu texte)'}
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 shrink-0 text-[11px] text-[#71717A] dark:text-[#9CA3AF]">
                    <span className="tabular-nums whitespace-nowrap">
                      {formatShortDate(msg.timestamp)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {msg.hasAttachments && (
                        <span
                          className="inline-flex items-center gap-0.5 text-[#0F766E] dark:text-[#2DD4BF]"
                          title={`${msg.attachmentCount} pièce(s) jointe(s)`}
                        >
                          <Paperclip className="w-3 h-3" />
                          <span>{msg.attachmentCount}</span>
                        </span>
                      )}
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </div>
                  </div>
                </button>

                {isExpanded && msg.bodyPreview && (
                  <div className="mt-2.5 pt-2.5 border-t border-[#EFEFE9] dark:border-[#222A30] text-xs text-[#3F3F46] dark:text-[#CBD5E1] leading-relaxed whitespace-pre-wrap break-words">
                    {msg.bodyPreview}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {data.nextPageToken && onLoadMore && (
        <div className="pt-1 flex justify-center">
          <button
            type="button"
            disabled={loadingMore}
            onClick={() => void onLoadMore(data.nextPageToken!)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-white dark:bg-[#151B1F] text-[#18181B] dark:text-[#F1F0EA] border border-[#DCDCD5] dark:border-[#2C353C] hover:border-[#0F766E]/50 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>
              {loadingMore
                ? 'Chargement des messages suivants...'
                : 'Charger plus de messages'}
            </span>
          </button>
        </div>
      )}

      {!data.nextPageToken && data.messages.length > 0 && (
        <p className="text-center text-[11px] text-[#71717A] dark:text-[#9CA3AF]">
          Fin des messages récupérés dans ce périmètre.
        </p>
      )}
    </section>
  );
}

export function GmailMissingTokenBanner({
  message,
  onReconnect,
  loading,
}: {
  message: string;
  onReconnect: () => void;
  loading?: boolean;
}) {
  return (
    <div className="p-3.5 rounded-xl bg-[#FEF2F2] dark:bg-[#2A1618] border border-[#FECACA] dark:border-[#7F1D1D] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-start gap-2.5 text-xs text-[#991B1B] dark:text-[#FCA5A5]">
        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
        <span>{message}</span>
      </div>
      <GoogleSignInButton
        loading={loading}
        label="Reconnecter Google"
        onClick={onReconnect}
      />
    </div>
  );
}
