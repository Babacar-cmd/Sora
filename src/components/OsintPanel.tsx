import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  FileArchive,
  Inbox,
  KeyRound,
  Layers,
  Loader2,
  LogOut,
  Mail,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import type {
  EmailPublicFootprintResult,
  ExternalMailSessionInfo,
  GmailAuthPrompt,
  GmailInboxInventoryResult,
  GmailPlatformInventoryResult,
  OsintFinding,
} from '../types/sora';
import {
  getAllImapSessions,
  getAuthHeaders,
  getConnectedGmailEmails,
  getGmailAccessToken,
  getGmailUserEmail,
  notifyAuthUnauthorized,
  onGmailSessionChange,
  removeImapSession,
  setGmailSession,
  setImapSession,
} from '../utils/authSession';
import {
  GmailPopupAuthError,
  googleSignInForGmail,
  logoutGmail,
} from '../utils/gmailAuth';
import {
  connectMicrosoftOAuthPopup,
  MicrosoftOAuthConnectError,
} from '../utils/microsoftMailAuth';
import {
  EmailPublicFootprintCard,
  GmailConnectCard,
  GmailInboxCard,
  GmailPlatformsCard,
} from './GmailInventoryCards';
import { GoogleSignInButton } from './GoogleSignInButton';

interface OsintPanelProps {
  findings: OsintFinding[];
  onAddFindings: (items: OsintFinding[]) => void;
  onAskSoraAboutFinding: (finding: OsintFinding) => void;
}

export function OsintPanel({
  findings,
  onAddFindings,
  onAskSoraAboutFinding,
}: OsintPanelProps) {
  const [mode, setMode] = useState<'domain' | 'audit' | 'email' | 'gmail'>(
    'domain'
  );
  const [target, setTarget] = useState('');
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Unified Gmail + External IMAP state
  const [gmailConnectedEmail, setGmailConnectedEmail] = useState<string | null>(
    () => getGmailUserEmail()
  );
  const [connectedGmailEmails, setConnectedGmailEmails] = useState<string[]>(
    () => getConnectedGmailEmails()
  );
  const [imapSessions, setImapSessions] = useState<ExternalMailSessionInfo[]>(
    () => getAllImapSessions()
  );
  const [gmailHasToken, setGmailHasToken] = useState<boolean>(() =>
    Boolean(getGmailAccessToken())
  );
  const [gmailTargetEmail, setGmailTargetEmail] = useState<string>(
    () => getGmailUserEmail() || getAllImapSessions()[0]?.email || ''
  );
  const [showExternalImapBox, setShowExternalImapBox] = useState(false);
  const [showTokenBox, setShowTokenBox] = useState(false);
  const [extEmail, setExtEmail] = useState('');
  const [extHost, setExtHost] = useState('');
  const [extPort, setExtPort] = useState(993);
  const [extPassword, setExtPassword] = useState('');
  const [extProviderLabel, setExtProviderLabel] = useState<string | null>(null);
  const [extHint, setExtHint] = useState<string | null>(null);
  const [extConnecting, setExtConnecting] = useState(false);

  // Passwordless methods state
  const archiveInputRef = useRef<HTMLInputElement | null>(null);
  const [msConnecting, setMsConnecting] = useState(false);
  const [msSetupInfo, setMsSetupInfo] = useState<{
    message: string;
    callbackUrl?: string;
    missingVars?: string[];
  } | null>(null);
  const [archiveUploading, setArchiveUploading] = useState(false);
  const [tokenType, setTokenType] = useState<'jmap' | 'microsoft' | 'gmail'>(
    'jmap'
  );
  const [tokenEmail, setTokenEmail] = useState('');
  const [tokenValue, setTokenValue] = useState('');
  const [jmapBaseUrl, setJmapBaseUrl] = useState('');
  const [tokenConnecting, setTokenConnecting] = useState(false);
  const [publicFootprintLoading, setPublicFootprintLoading] = useState(false);
  const [publicFootprint, setPublicFootprint] =
    useState<EmailPublicFootprintResult | null>(null);

  const [gmailSigningIn, setGmailSigningIn] = useState(false);
  const [gmailLoadingPlatforms, setGmailLoadingPlatforms] = useState(false);
  const [gmailLoadingInbox, setGmailLoadingInbox] = useState(false);
  const [gmailLoadingMoreInbox, setGmailLoadingMoreInbox] = useState(false);
  const [gmailExplicitInboxConfirm, setGmailExplicitInboxConfirm] =
    useState(false);
  const [gmailInboxQuery, setGmailInboxQuery] = useState('');
  const [gmailError, setGmailError] = useState<string | null>(null);
  const [domainAuthHelp, setDomainAuthHelp] = useState<{
    kind: 'unauthorized_domain' | 'oauth_test_user';
    copyValue: string;
    copyLabel: string;
    consoleUrl: string;
    consoleLabel: string;
  } | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);
  const [mailAuthPrompt, setMailAuthPrompt] = useState<GmailAuthPrompt | null>(
    null
  );
  const [platformInventory, setPlatformInventory] =
    useState<GmailPlatformInventoryResult | null>(null);
  const [inboxInventory, setInboxInventory] =
    useState<GmailInboxInventoryResult | null>(null);

  useEffect(() => {
    return onGmailSessionChange(() => {
      const nextEmail = getGmailUserEmail();
      const nextHasToken = Boolean(getGmailAccessToken());
      const nextGmailList = getConnectedGmailEmails();
      const nextImaps = getAllImapSessions();
      setGmailConnectedEmail(nextEmail);
      setConnectedGmailEmails(nextGmailList);
      setImapSessions(nextImaps);
      setGmailHasToken(nextHasToken);
      if (nextEmail) {
        setGmailTargetEmail((prev) => prev || nextEmail);
        setMailAuthPrompt(null);
      } else if (nextImaps.length > 0) {
        setGmailTargetEmail((prev) => prev || nextImaps[0].email);
        setMailAuthPrompt(null);
      }
    });
  }, []);

  const hasAnyMailAccount =
    (gmailHasToken && Boolean(gmailConnectedEmail)) || imapSessions.length > 0;

  const needsAuthConfirmation = mode === 'email' || mode === 'audit';

  const handleInspect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'gmail') return;
    setError(null);
    const clean = target.trim();
    if (!clean) return;
    if (needsAuthConfirmation && !authorized) {
      setError(
        mode === 'audit'
          ? 'Veuillez confirmer que ce domaine vous appartient ou que vous êtes dûment autorisé à réaliser cet audit passif.'
          : 'Veuillez confirmer qu’il s’agit de votre adresse e-mail ou que vous êtes autorisé à la vérifier.'
      );
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/osint/inspect', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          type: mode,
          target: clean,
          confirmed: needsAuthConfirmation ? authorized : true,
        }),
      });
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      const data = (await res.json()) as {
        error?: string;
        finding?: OsintFinding;
        findings?: OsintFinding[];
      };
      if (!res.ok) {
        setError(data.error || 'La vérification a échoué.');
        return;
      }
      if (data.findings) {
        onAddFindings(data.findings);
      } else if (data.finding) {
        onAddFindings([data.finding]);
      }
      setTarget('');
    } catch {
      setError('Erreur réseau lors de la vérification.');
    } finally {
      setLoading(false);
    }
  };

  const handleDetectExternalProvider = async (emailVal: string) => {
    const clean = emailVal.trim().toLowerCase();
    if (!clean.includes('@') || !clean.split('@')[1]?.includes('.')) return;
    try {
      const res = await fetch(
        `/api/email/provider?email=${encodeURIComponent(clean)}`,
        { headers: getAuthHeaders() }
      );
      if (!res.ok) return;
      const data = (await res.json()) as {
        provider?: {
          providerLabel?: string;
          suggestedImapHost?: string;
          suggestedImapPort?: number;
          appPasswordHint?: string;
        };
      };
      if (data.provider) {
        setExtProviderLabel(data.provider.providerLabel || null);
        if (data.provider.suggestedImapHost) {
          setExtHost(data.provider.suggestedImapHost);
        }
        if (data.provider.suggestedImapPort) {
          setExtPort(data.provider.suggestedImapPort);
        }
        setExtHint(data.provider.appPasswordHint || null);
      }
    } catch {
      // ignore suggestion lookup failures
    }
  };

  const handleConnectExternalImap = async (e: React.FormEvent) => {
    e.preventDefault();
    setGmailError(null);
    setMailAuthPrompt(null);
    const cleanEmail = extEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setGmailError('Saisissez une adresse e-mail externe valide.');
      return;
    }
    if (!extPassword) {
      setGmailError('Saisissez votre mot de passe ou mot de passe d’application.');
      return;
    }
    setExtConnecting(true);
    try {
      const res = await fetch('/api/email/imap/connect', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          email: cleanEmail,
          password: extPassword,
          imapHost: extHost.trim() || undefined,
          imapPort: extPort,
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
        throw new Error(errData.error || 'Authentification IMAP refusée.');
      }
      const data = (await res.json().catch(() => ({}))) as {
        session?: ExternalMailSessionInfo;
        error?: string;
      };
      if (!res.ok || !data.session) {
        throw new Error(
          data.error || 'Impossible de connecter cette messagerie externe.'
        );
      }
      setImapSession(data.session);
      setExtPassword('');
      setGmailTargetEmail(data.session.email);
      setShowExternalImapBox(false);
    } catch (err) {
      setGmailError(
        err instanceof Error
          ? err.message
          : 'Erreur lors de la connexion IMAP.'
      );
    } finally {
      setExtConnecting(false);
    }
  };

  const handleDisconnectImap = async (session: ExternalMailSessionInfo) => {
    removeImapSession(session.email, session.authMethod);
    const disconnectEndpoint =
      session.authMethod === 'microsoft_oauth'
        ? '/api/email/microsoft/disconnect'
        : session.authMethod === 'archive'
        ? '/api/email/archive/disconnect'
        : session.authMethod === 'jmap_token'
        ? '/api/email/jmap/disconnect'
        : '/api/email/imap/disconnect';
    await fetch(disconnectEndpoint, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ sessionId: session.sessionId }),
    }).catch(() => {});
    if (platformInventory?.verifiedEmail === session.email) {
      setPlatformInventory(null);
    }
    if (inboxInventory?.verifiedEmail === session.email) {
      setInboxInventory(null);
    }
  };

  const handleMicrosoftOAuth = async (loginHint?: string) => {
    setGmailError(null);
    setDomainAuthHelp(null);
    setMailAuthPrompt(null);
    setMsSetupInfo(null);
    setMsConnecting(true);
    try {
      const hint = (loginHint || gmailTargetEmail || extEmail || '').trim();
      const session = await connectMicrosoftOAuthPopup(hint || undefined);
      setGmailTargetEmail(session.email);
    } catch (err) {
      if (
        err instanceof MicrosoftOAuthConnectError &&
        err.code === 'not_configured'
      ) {
        setMsSetupInfo({
          message: err.message,
          callbackUrl: err.callbackUrl,
          missingVars: err.missingVars,
        });
      } else {
        setGmailError(
          err instanceof Error
            ? err.message
            : 'Connexion Microsoft OAuth impossible.'
        );
      }
    } finally {
      setMsConnecting(false);
    }
  };

  const handleArchiveFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setGmailError(null);
    setDomainAuthHelp(null);
    setMsSetupInfo(null);
    setMailAuthPrompt(null);
    setArchiveUploading(true);
    try {
      const formData = new FormData();
      formData.append('archive', file);
      const hint = (gmailTargetEmail || extEmail || '').trim().toLowerCase();
      if (hint && hint.includes('@')) {
        formData.append('email', hint);
      }
      const res = await fetch('/api/email/archive/import', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: formData,
      });
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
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
      setGmailTargetEmail(data.session.email);
    } catch (err) {
      setGmailError(
        err instanceof Error
          ? err.message
          : 'Erreur lors de l’import de l’archive e-mail.'
      );
    } finally {
      setArchiveUploading(false);
      if (archiveInputRef.current) {
        archiveInputRef.current.value = '';
      }
    }
  };

  const handleConnectToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setGmailError(null);
    setDomainAuthHelp(null);
    setMsSetupInfo(null);
    setMailAuthPrompt(null);
    if (!tokenValue.trim()) {
      setGmailError('Collez un jeton API en lecture seule.');
      return;
    }
    setTokenConnecting(true);
    try {
      const candidateEmail = (
        tokenEmail ||
        gmailTargetEmail ||
        extEmail ||
        ''
      )
        .trim()
        .toLowerCase();
      const res = await fetch('/api/email/token/connect', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          tokenType,
          token: tokenValue.trim(),
          email: candidateEmail || undefined,
          jmapBaseUrl:
            tokenType === 'jmap' ? jmapBaseUrl.trim() || undefined : undefined,
        }),
      });
      if (res.status === 401) {
        const errData = (await res.json().catch(() => ({}))) as {
          error?: string;
          reason?: string;
        };
        if (!errData.reason && !errData.error) {
          notifyAuthUnauthorized();
          return;
        }
        throw new Error(errData.error || 'Jeton API lecture seule refusé.');
      }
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
        setGmailConnectedEmail(data.gmailEmail);
        setGmailHasToken(true);
        setGmailTargetEmail(data.gmailEmail);
        setTokenValue('');
        setShowTokenBox(false);
        return;
      }
      if (!data.session) {
        throw new Error('Réponse de session API incomplète.');
      }
      setImapSession(data.session);
      setGmailTargetEmail(data.session.email);
      setTokenValue('');
      setShowTokenBox(false);
    } catch (err) {
      setGmailError(
        err instanceof Error
          ? err.message
          : 'Impossible de valider ce jeton lecture seule.'
      );
    } finally {
      setTokenConnecting(false);
    }
  };

  const handleInspectPublicFootprint = async (overrideEmail?: string) => {
    const email = (
      overrideEmail ||
      gmailTargetEmail ||
      extEmail ||
      gmailConnectedEmail ||
      ''
    )
      .trim()
      .toLowerCase();
    if (!email || !email.includes('@')) {
      setGmailError(
        'Indiquez une adresse e-mail ci-dessus pour inspecter son empreinte publique sans mot de passe.'
      );
      return;
    }
    setGmailError(null);
    setPublicFootprintLoading(true);
    try {
      const res = await fetch('/api/email/public-footprint', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ email }),
      });
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        result?: EmailPublicFootprintResult;
        error?: string;
      };
      if (!res.ok || !data.result) {
        throw new Error(
          data.error || 'Impossible de vérifier l’empreinte publique.'
        );
      }
      setPublicFootprint(data.result);
    } catch (err) {
      setGmailError(
        err instanceof Error
          ? err.message
          : 'Erreur lors de la vérification publique OSINT.'
      );
    } finally {
      setPublicFootprintLoading(false);
    }
  };

  const openGmailImapFallback = () => {
    const candidateEmail = (
      gmailTargetEmail ||
      extEmail ||
      gmailConnectedEmail ||
      ''
    )
      .trim()
      .toLowerCase();
    if (candidateEmail) {
      setExtEmail(candidateEmail);
    }
    setExtHost((prev) => prev || 'imap.gmail.com');
    setExtPort(993);
    setExtProviderLabel('Gmail / Google Workspace');
    setExtHint(
      'Utilisez un mot de passe d’application Google (16 caractères) depuis myaccount.google.com/apppasswords.'
    );
    setShowExternalImapBox(true);
    setGmailError(null);
    setDomainAuthHelp(null);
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

  const handleGoogleSignIn = async (loginHint?: string) => {
    setGmailError(null);
    setDomainAuthHelp(null);
    setMailAuthPrompt(null);
    setGmailSigningIn(true);
    try {
      const info = await googleSignInForGmail(
        loginHint || gmailTargetEmail.trim() || undefined
      );
      setGmailConnectedEmail(info.email);
      setGmailHasToken(true);
      setGmailTargetEmail(info.email);
    } catch (err) {
      if (err instanceof GmailPopupAuthError) {
        setGmailError(err.message);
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
          const targetAddr = (
            loginHint ||
            gmailTargetEmail ||
            extEmail ||
            ''
          )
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
        setGmailError(
          err instanceof Error
            ? err.message
            : 'Impossible de se connecter à Google.'
        );
      }
    } finally {
      setGmailSigningIn(false);
    }
  };

  const handleScanPlatforms = async (overrideEmail?: string) => {
    setGmailError(null);
    setMailAuthPrompt(null);
    setGmailLoadingPlatforms(true);
    const targetEmail =
      overrideEmail?.trim() ||
      gmailTargetEmail.trim() ||
      gmailConnectedEmail ||
      imapSessions[0]?.email ||
      undefined;
    try {
      const res = await fetch('/api/email/platforms', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ email: targetEmail }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        result?: GmailPlatformInventoryResult;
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
          setMailAuthPrompt({
            reason: data.reason,
            requestedEmail: data.requestedEmail ?? targetEmail,
            connectedEmail: data.connectedEmail,
            message:
              data.error ||
              'Connectez ce compte en lecture seule pour lancer l’inventaire.',
            pendingAction: 'platforms',
            providerKind: data.providerKind,
            providerLabel: data.providerLabel,
            suggestedImapHost: data.suggestedImapHost,
            suggestedImapPort: data.suggestedImapPort,
            supportsGoogleOAuth: data.supportsGoogleOAuth,
            supportsMicrosoftOAuth: data.supportsMicrosoftOAuth,
            microsoftOAuthConfigured: data.microsoftOAuthConfigured,
            supportsArchiveImport: data.supportsArchiveImport,
            supportsJmapToken: data.supportsJmapToken,
            supportsImap: data.supportsImap,
            appPasswordHint: data.appPasswordHint,
          });
          return;
        }
        notifyAuthUnauthorized();
        return;
      }
      if (!res.ok || !data.result) {
        setGmailError(
          data.error || 'Impossible d’inventorier les plateformes.'
        );
        return;
      }
      setPlatformInventory(data.result);
    } catch {
      setGmailError('Erreur réseau lors de l’inventaire des plateformes.');
    } finally {
      setGmailLoadingPlatforms(false);
    }
  };

  const handleInventoryInbox = async (
    pageToken?: string,
    overrideEmail?: string
  ) => {
    if (!gmailExplicitInboxConfirm) {
      setGmailError(
        'Cochez la confirmation explicite pour autoriser la récupération des messages de la boîte de réception.'
      );
      return;
    }
    setGmailError(null);
    setMailAuthPrompt(null);
    if (pageToken) {
      setGmailLoadingMoreInbox(true);
    } else {
      setGmailLoadingInbox(true);
    }
    const targetEmail =
      overrideEmail?.trim() ||
      gmailTargetEmail.trim() ||
      gmailConnectedEmail ||
      imapSessions[0]?.email ||
      undefined;
    try {
      const res = await fetch('/api/email/inbox', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          email: targetEmail,
          query: gmailInboxQuery.trim() || undefined,
          maxResults: 50,
          pageToken,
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
          setMailAuthPrompt({
            reason: data.reason,
            requestedEmail: data.requestedEmail ?? targetEmail,
            connectedEmail: data.connectedEmail,
            message:
              data.error ||
              'Connectez ce compte en lecture seule pour récupérer la boîte de réception.',
            pendingAction: 'inbox',
            pendingQuery: gmailInboxQuery.trim() || undefined,
            providerKind: data.providerKind,
            providerLabel: data.providerLabel,
            suggestedImapHost: data.suggestedImapHost,
            suggestedImapPort: data.suggestedImapPort,
            supportsGoogleOAuth: data.supportsGoogleOAuth,
            supportsMicrosoftOAuth: data.supportsMicrosoftOAuth,
            microsoftOAuthConfigured: data.microsoftOAuthConfigured,
            supportsArchiveImport: data.supportsArchiveImport,
            supportsJmapToken: data.supportsJmapToken,
            supportsImap: data.supportsImap,
            appPasswordHint: data.appPasswordHint,
          });
          return;
        }
        notifyAuthUnauthorized();
        return;
      }
      if (!res.ok || !data.result) {
        setGmailError(
          data.error || 'Impossible de récupérer la boîte de réception.'
        );
        return;
      }
      if (pageToken && inboxInventory) {
        setInboxInventory({
          ...data.result,
          messages: [...inboxInventory.messages, ...data.result.messages],
          scannedCount:
            inboxInventory.messages.length + data.result.messages.length,
        });
      } else {
        setInboxInventory(data.result);
      }
    } catch {
      setGmailError('Erreur réseau lors de la lecture de la boîte de réception.');
    } finally {
      setGmailLoadingInbox(false);
      setGmailLoadingMoreInbox(false);
    }
  };

  return (
    <div className="max-w-4xl xl:max-w-5xl mx-auto py-5 sm:py-8 px-3.5 sm:px-6 pb-safe">
      <div className="pb-5 border-b border-[#E6E5DF] dark:border-[#242C32]">
        <h2 className="text-lg sm:text-xl font-semibold text-[#18181B] dark:text-[#F5F4EF]">
          Audit de sécurité &amp; vérifications responsables
        </h2>
        <p className="mt-1 text-sm text-[#52525B] dark:text-[#A1A8B0] max-w-2xl">
          Inspectez un domaine (DNS, SPF, DMARC, RDAP), réalisez un audit passif autorisé, vérifiez une adresse e-mail ou inventoriez les plateformes authentifiées et la boîte de réception d’un compte Gmail ou externe autorisé.
        </p>
      </div>

      <div className="mt-6">
        <div className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto max-w-full p-1 bg-[#EFEFE9] dark:bg-[#161B1F] rounded-lg gap-1">
          <button
            type="button"
            onClick={() => {
              setMode('domain');
              setError(null);
            }}
            className={`min-h-[42px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'domain'
                ? 'bg-white dark:bg-[#232B31] text-[#18181B] dark:text-white shadow-xs'
                : 'text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-white'
            }`}
          >
            Domaine (DNS &amp; RDAP)
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('audit');
              setAuthorized(false);
              setError(null);
            }}
            className={`min-h-[42px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'audit'
                ? 'bg-white dark:bg-[#232B31] text-[#18181B] dark:text-white shadow-xs'
                : 'text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-white'
            }`}
          >
            Audit Sécurité Passif
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('email');
              setAuthorized(false);
              setError(null);
            }}
            className={`min-h-[42px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'email'
                ? 'bg-white dark:bg-[#232B31] text-[#18181B] dark:text-white shadow-xs'
                : 'text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-white'
            }`}
          >
            Adresse e-mail
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('gmail');
              setError(null);
              setGmailError(null);
            }}
            className={`min-h-[42px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'gmail'
                ? 'bg-white dark:bg-[#232B31] text-[#18181B] dark:text-white shadow-xs'
                : 'text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-white'
            }`}
          >
            <Mail className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
            <span>Messagerie &amp; E-mails</span>
          </button>
        </div>
      </div>

      {mode === 'gmail' ? (
        <div className="mt-6 space-y-6">
          <input
            ref={archiveInputRef}
            type="file"
            accept=".mbox,.eml,.zip"
            className="hidden"
            onChange={(e) => void handleArchiveFileSelected(e.target.files?.[0])}
          />

          {!hasAnyMailAccount ? (
            <div className="p-5 sm:p-6 bg-white dark:bg-[#151A1E] border border-[#E6E5DF] dark:border-[#252D33] rounded-2xl space-y-5">
              <div className="space-y-1.5">
                <h3 className="text-base font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                  Connecter ou analyser une adresse e-mail (sans mot de passe en priorité)
                </h3>
                <p className="text-sm text-[#52525B] dark:text-[#A1A8B0] max-w-2xl">
                  Choisissez une méthode sans mot de passe (Google OAuth, Outlook/Microsoft 365 OAuth, archive .mbox/.eml/.zip, jeton API JMAP/Graph/Gmail ou empreinte publique OSINT), ou utilisez la connexion IMAP lecture seule en repli.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
                <input
                  type="email"
                  value={gmailTargetEmail}
                  onChange={(e) => setGmailTargetEmail(e.target.value)}
                  placeholder="Adresse e-mail cible (ex. prenom@outlook.com, nom@gmail.com, pro@entreprise.sn)"
                  className="flex-1 min-h-[44px] sm:min-h-0 px-3.5 py-2 text-sm bg-[#FAF9F6] dark:bg-[#161B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] placeholder:text-[#71717A] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30"
                />
                <GoogleSignInButton
                  loading={gmailSigningIn}
                  onClick={() => void handleGoogleSignIn()}
                />
              </div>

              <div className="pt-3 border-t border-[#EFEFE9] dark:border-[#222A30] space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wide text-[#0F766E] dark:text-[#2DD4BF]">
                  Méthodes sans mot de passe (aucun mot de passe du compte demandé)
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={msConnecting}
                    onClick={() => void handleMicrosoftOAuth()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {msConnecting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Mail className="w-3.5 h-3.5" />
                    )}
                    <span>Outlook / 365 (OAuth sans mot de passe)</span>
                  </button>

                  <button
                    type="button"
                    disabled={archiveUploading}
                    onClick={() => archiveInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#FAF9F6] dark:bg-[#1C2328] text-[#18181B] dark:text-[#F1F0EA] border border-[#DCDCD5] dark:border-[#2C353C] hover:border-[#0F766E]/60 transition-colors cursor-pointer"
                  >
                    {archiveUploading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F766E]" />
                    ) : (
                      <Upload className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                    )}
                    <span>Importer une archive (.mbox / .eml / .zip)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowTokenBox((v) => !v);
                      setShowExternalImapBox(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#FAF9F6] dark:bg-[#1C2328] text-[#18181B] dark:text-[#F1F0EA] border border-[#DCDCD5] dark:border-[#2C353C] hover:border-[#0F766E]/60 transition-colors cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                    <span>Jeton API lecture seule (JMAP / Graph / Gmail)</span>
                  </button>

                  <button
                    type="button"
                    disabled={publicFootprintLoading}
                    onClick={() => void handleInspectPublicFootprint()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#FAF9F6] dark:bg-[#1C2328] text-[#18181B] dark:text-[#F1F0EA] border border-[#DCDCD5] dark:border-[#2C353C] hover:border-[#0F766E]/60 transition-colors cursor-pointer"
                  >
                    {publicFootprintLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F766E]" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                    )}
                    <span>Empreinte publique sans connexion</span>
                  </button>
                </div>

                {showTokenBox && (
                  <form
                    onSubmit={(e) => void handleConnectToken(e)}
                    className="p-3.5 rounded-xl bg-[#FAF9F6] dark:bg-[#192025] border border-[#E2E0D8] dark:border-[#2A343B] space-y-2.5"
                  >
                    <div className="text-xs font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                      Connexion par jeton API révocable en lecture seule (0 mot de passe)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        value={tokenType}
                        onChange={(e) =>
                          setTokenType(
                            e.target.value as 'jmap' | 'microsoft' | 'gmail'
                          )
                        }
                        aria-label="Protocole du jeton"
                        className="px-3 py-2 text-xs bg-white dark:bg-[#151B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA]"
                      >
                        <option value="jmap">JMAP (Fastmail / Stalwart)</option>
                        <option value="microsoft">Jeton Microsoft Graph</option>
                        <option value="gmail">Jeton Gmail Bearer</option>
                      </select>
                      <input
                        type="email"
                        value={tokenEmail}
                        onChange={(e) => setTokenEmail(e.target.value)}
                        placeholder={
                          gmailTargetEmail || 'Adresse e-mail (optionnel)'
                        }
                        className="sm:col-span-2 px-3 py-2 text-xs bg-white dark:bg-[#151B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA]"
                      />
                    </div>
                    <input
                      type="password"
                      required
                      value={tokenValue}
                      onChange={(e) => setTokenValue(e.target.value)}
                      placeholder="Collez le jeton API lecture seule (révocable à tout moment)"
                      className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-[#151B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA]"
                    />
                    {tokenType === 'jmap' && (
                      <input
                        type="url"
                        value={jmapBaseUrl}
                        onChange={(e) => setJmapBaseUrl(e.target.value)}
                        placeholder="URL session JMAP (optionnel pour Fastmail, ex. https://api.fastmail.com/jmap/session)"
                        className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-[#151B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA]"
                      />
                    )}
                    <button
                      type="submit"
                      disabled={tokenConnecting}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-60 cursor-pointer"
                    >
                      {tokenConnecting && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      )}
                      <span>
                        {tokenConnecting
                          ? 'Vérification du jeton...'
                          : 'Valider le jeton lecture seule'}
                      </span>
                    </button>
                  </form>
                )}

                {msSetupInfo && (
                  <div
                    role="status"
                    className="p-3.5 rounded-xl bg-[#FEFCE8] dark:bg-[#262313] border border-[#FDE047]/60 dark:border-[#713F12] space-y-2 text-xs text-[#713F12] dark:text-[#FDE68A]"
                  >
                    <p className="font-medium">{msSetupInfo.message}</p>
                    {msSetupInfo.callbackUrl && (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] break-all">
                          URL de redirection : {msSetupInfo.callbackUrl}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyValue(msSetupInfo.callbackUrl!)
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded bg-white dark:bg-[#151B1F] text-[#18181B] dark:text-[#F1F0EA] border border-[#DCDCD5] dark:border-[#374151] cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>{copiedDomain ? 'Copié' : 'Copier URL'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-[#EFEFE9] dark:border-[#222A30] space-y-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowExternalImapBox((v) => !v);
                    setShowTokenBox(false);
                  }}
                  className="text-xs font-semibold text-[#18181B] dark:text-[#F5F4EF] hover:text-[#0F766E] dark:hover:text-[#2DD4BF] transition-colors cursor-pointer"
                >
                  {showExternalImapBox
                    ? '▾ Repli IMAP (avec mot de passe ou mot de passe d’application)'
                    : '▸ Repli IMAP externe (Outlook, Yahoo, iCloud, OVH, domaine pro)'}
                </button>

                {showExternalImapBox && (
                  <form
                    onSubmit={(e) => void handleConnectExternalImap(e)}
                    className="space-y-2.5"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="email"
                        required
                        value={extEmail}
                        onChange={(e) => setExtEmail(e.target.value)}
                        onBlur={(e) =>
                          void handleDetectExternalProvider(e.target.value)
                        }
                        placeholder="Ex. nom@outlook.com ou contact@entreprise.sn"
                        className="w-full px-3.5 py-2 text-sm bg-[#FAF9F6] dark:bg-[#161B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30"
                      />
                      <input
                        type="password"
                        required
                        autoComplete="current-password"
                        value={extPassword}
                        onChange={(e) => setExtPassword(e.target.value)}
                        placeholder="Mot de passe ou mot de passe d’application"
                        className="w-full px-3.5 py-2 text-sm bg-[#FAF9F6] dark:bg-[#161B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        value={extHost}
                        onChange={(e) => setExtHost(e.target.value)}
                        placeholder="Serveur IMAP (auto-détecté ou ex. outlook.office365.com)"
                        className="sm:col-span-2 w-full px-3.5 py-2 text-xs font-mono bg-[#FAF9F6] dark:bg-[#161B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30"
                      />
                      <select
                        value={extPort}
                        onChange={(e) => setExtPort(Number(e.target.value))}
                        aria-label="Port IMAP sécurisé"
                        className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F6] dark:bg-[#161B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30"
                      >
                        <option value={993}>Port 993 (TLS)</option>
                        <option value={143}>Port 143 (STARTTLS)</option>
                      </select>
                    </div>
                    {(extProviderLabel || extHint) && (
                      <p className="text-xs text-[#52525B] dark:text-[#A1A8B0]">
                        {extProviderLabel && (
                          <strong className="text-[#0F766E] dark:text-[#2DD4BF]">
                            {extProviderLabel}
                            {extHint ? ' · ' : ''}
                          </strong>
                        )}
                        {extHint}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={extConnecting}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      {extConnecting
                        ? 'Vérification IMAP en cours...'
                        : 'Connecter cette messagerie externe (lecture seule)'}
                    </button>
                  </form>
                )}
              </div>

              {gmailError && !domainAuthHelp && (
                <p
                  className="text-xs text-[#B91C1C] dark:text-[#FCA5A5]"
                  role="alert"
                >
                  {gmailError}
                </p>
              )}

              {domainAuthHelp && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-[#FEF2F2] dark:bg-[#2A1618] border border-[#FECACA] dark:border-[#7F1D1D] space-y-2.5 text-xs"
                >
                  <div className="flex items-start gap-2 text-[#991B1B] dark:text-[#FCA5A5]">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    <p className="leading-relaxed">{gmailError}</p>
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
                      onClick={openGmailImapFallback}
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

              {publicFootprint && (
                <EmailPublicFootprintCard data={publicFootprint} />
              )}
            </div>
          ) : (
            <div className="space-y-5">
              <div className="p-4 sm:p-5 bg-white dark:bg-[#151A1E] border border-[#E6E5DF] dark:border-[#252D33] rounded-2xl space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-[#EFEFE9] dark:border-[#222A30]">
                  <div className="min-w-0 space-y-1.5">
                    <div className="text-xs text-[#0F766E] dark:text-[#2DD4BF] font-medium">
                      Messageries et archives autorisées (lecture seule)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {connectedGmailEmails.map((em) => (
                        <button
                          key={`g-${em}`}
                          type="button"
                          onClick={() => setGmailTargetEmail(em)}
                          className={`px-2.5 py-1 text-xs font-mono rounded-md border transition-colors cursor-pointer ${
                            gmailTargetEmail.toLowerCase() === em.toLowerCase()
                              ? 'bg-[#0F766E] text-white border-[#0F766E]'
                              : 'bg-[#FAF9F6] dark:bg-[#1C2328] text-[#18181B] dark:text-[#F1F0EA] border-[#DCDCD5] dark:border-[#2C353C]'
                          }`}
                        >
                          {em} · Google
                        </button>
                      ))}
                      {imapSessions.map((sess) => (
                        <span
                          key={`sess-${sess.authMethod || 'imap'}-${sess.sessionId}`}
                          className="inline-flex items-center gap-1"
                        >
                          <button
                            type="button"
                            onClick={() => setGmailTargetEmail(sess.email)}
                            className={`px-2.5 py-1 text-xs font-mono rounded-md border transition-colors cursor-pointer ${
                              gmailTargetEmail.toLowerCase() ===
                              sess.email.toLowerCase()
                                ? 'bg-[#0F766E] text-white border-[#0F766E]'
                                : 'bg-[#FAF9F6] dark:bg-[#1C2328] text-[#18181B] dark:text-[#F1F0EA] border-[#DCDCD5] dark:border-[#2C353C]'
                            }`}
                          >
                            {sess.email} · {sess.providerLabel}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDisconnectImap(sess)}
                            title={`Déconnecter ${sess.email}`}
                            className="p-1 text-xs text-[#B91C1C] dark:text-[#FCA5A5] hover:underline cursor-pointer"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={gmailSigningIn}
                      onClick={() => void handleGoogleSignIn(gmailTargetEmail)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#FAF9F6] dark:bg-[#1C2328] text-[#18181B] dark:text-[#F1F0EA] border border-[#DCDCD5] dark:border-[#2C353C] hover:bg-[#EFEFE9] dark:hover:bg-[#242D33] transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>+ Gmail</span>
                    </button>
                    <button
                      type="button"
                      disabled={msConnecting}
                      onClick={() => void handleMicrosoftOAuth()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#FAF9F6] dark:bg-[#1C2328] text-[#18181B] dark:text-[#F1F0EA] border border-[#DCDCD5] dark:border-[#2C353C] hover:bg-[#EFEFE9] dark:hover:bg-[#242D33] transition-colors cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                      <span>+ Outlook OAuth</span>
                    </button>
                    <button
                      type="button"
                      disabled={archiveUploading}
                      onClick={() => archiveInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#FAF9F6] dark:bg-[#1C2328] text-[#18181B] dark:text-[#F1F0EA] border border-[#DCDCD5] dark:border-[#2C353C] hover:bg-[#EFEFE9] dark:hover:bg-[#242D33] transition-colors cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                      <span>+ Archive</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowTokenBox((v) => !v);
                        setShowExternalImapBox(false);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#FAF9F6] dark:bg-[#1C2328] text-[#18181B] dark:text-[#F1F0EA] border border-[#DCDCD5] dark:border-[#2C353C] hover:bg-[#EFEFE9] dark:hover:bg-[#242D33] transition-colors cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                      <span>+ Jeton API</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowExternalImapBox((v) => !v);
                        setShowTokenBox(false);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#FAF9F6] dark:bg-[#1C2328] text-[#18181B] dark:text-[#F1F0EA] border border-[#DCDCD5] dark:border-[#2C353C] hover:bg-[#EFEFE9] dark:hover:bg-[#242D33] transition-colors cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>+ IMAP</span>
                    </button>
                    {gmailHasToken && (
                      <button
                        type="button"
                        onClick={() => {
                          void logoutGmail();
                          setPlatformInventory(null);
                          setInboxInventory(null);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg text-[#B91C1C] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#2C1618] border border-[#FECACA] dark:border-[#7F1D1D] transition-colors cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Déconnecter Google</span>
                      </button>
                    )}
                  </div>
                </div>

                {msSetupInfo && (
                  <div
                    role="status"
                    className="p-3.5 rounded-xl bg-[#FEFCE8] dark:bg-[#262313] border border-[#FDE047]/60 dark:border-[#713F12] space-y-2 text-xs text-[#713F12] dark:text-[#FDE68A]"
                  >
                    <p className="font-medium">{msSetupInfo.message}</p>
                    {msSetupInfo.callbackUrl && (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] break-all">
                          URL de redirection : {msSetupInfo.callbackUrl}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyValue(msSetupInfo.callbackUrl!)
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded bg-white dark:bg-[#151B1F] text-[#18181B] dark:text-[#F1F0EA] border border-[#DCDCD5] dark:border-[#374151] cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>{copiedDomain ? 'Copié' : 'Copier URL'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {showTokenBox && (
                  <form
                    onSubmit={(e) => void handleConnectToken(e)}
                    className="p-3.5 rounded-xl bg-[#FAF9F6] dark:bg-[#192025] border border-[#E2E0D8] dark:border-[#2A343B] space-y-2.5"
                  >
                    <div className="text-xs font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                      Ajouter via jeton API révocable (JMAP / Microsoft Graph / Gmail)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        value={tokenType}
                        onChange={(e) =>
                          setTokenType(
                            e.target.value as 'jmap' | 'microsoft' | 'gmail'
                          )
                        }
                        aria-label="Type de jeton"
                        className="px-3 py-2 text-xs bg-white dark:bg-[#151B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA]"
                      >
                        <option value="jmap">JMAP (Fastmail / Stalwart)</option>
                        <option value="microsoft">Jeton Microsoft Graph</option>
                        <option value="gmail">Jeton Gmail Bearer</option>
                      </select>
                      <input
                        type="email"
                        value={tokenEmail}
                        onChange={(e) => setTokenEmail(e.target.value)}
                        placeholder={
                          gmailTargetEmail || 'Adresse e-mail (optionnel)'
                        }
                        className="sm:col-span-2 px-3 py-2 text-xs bg-white dark:bg-[#151B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA]"
                      />
                    </div>
                    <input
                      type="password"
                      required
                      value={tokenValue}
                      onChange={(e) => setTokenValue(e.target.value)}
                      placeholder="Collez le jeton API lecture seule"
                      className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-[#151B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA]"
                    />
                    {tokenType === 'jmap' && (
                      <input
                        type="url"
                        value={jmapBaseUrl}
                        onChange={(e) => setJmapBaseUrl(e.target.value)}
                        placeholder="URL session JMAP (optionnel pour Fastmail)"
                        className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-[#151B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA]"
                      />
                    )}
                    <button
                      type="submit"
                      disabled={tokenConnecting}
                      className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-60 cursor-pointer"
                    >
                      {tokenConnecting
                        ? 'Vérification...'
                        : 'Valider le jeton lecture seule'}
                    </button>
                  </form>
                )}

                {showExternalImapBox && (
                  <form
                    onSubmit={(e) => void handleConnectExternalImap(e)}
                    className="p-3.5 rounded-xl bg-[#FAF9F6] dark:bg-[#192025] border border-[#E2E0D8] dark:border-[#2A343B] space-y-2.5"
                  >
                    <div className="text-xs font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                      Ajouter une adresse e-mail externe (IMAP lecture seule)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="email"
                        required
                        value={extEmail}
                        onChange={(e) => setExtEmail(e.target.value)}
                        onBlur={(e) =>
                          void handleDetectExternalProvider(e.target.value)
                        }
                        placeholder="Ex. nom@outlook.com ou contact@entreprise.sn"
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-[#151B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA]"
                      />
                      <input
                        type="password"
                        required
                        autoComplete="current-password"
                        value={extPassword}
                        onChange={(e) => setExtPassword(e.target.value)}
                        placeholder="Mot de passe / mot de passe d’application"
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-[#151B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA]"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={extHost}
                        onChange={(e) => setExtHost(e.target.value)}
                        placeholder="Serveur IMAP (ex. outlook.office365.com)"
                        className="sm:col-span-2 w-full px-3 py-2 text-xs font-mono bg-white dark:bg-[#151B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA]"
                      />
                      <select
                        value={extPort}
                        onChange={(e) => setExtPort(Number(e.target.value))}
                        aria-label="Port IMAP"
                        className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-[#151B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA]"
                      >
                        <option value={993}>Port 993 (TLS)</option>
                        <option value={143}>Port 143 (STARTTLS)</option>
                      </select>
                    </div>
                    {(extProviderLabel || extHint) && (
                      <p className="text-[11px] text-[#52525B] dark:text-[#A1A8B0]">
                        {extProviderLabel ? `${extProviderLabel} · ` : ''}
                        {extHint}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={extConnecting}
                      className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-60 cursor-pointer"
                    >
                      {extConnecting
                        ? 'Connexion IMAP...'
                        : 'Valider l’accès lecture seule'}
                    </button>
                  </form>
                )}

                {mailAuthPrompt && (
                  <GmailConnectCard
                    prompt={mailAuthPrompt}
                    onPublicFootprint={(fp) => setPublicFootprint(fp)}
                    onConnected={async (info, prompt) => {
                      setMailAuthPrompt(null);
                      if (prompt.pendingAction === 'inbox') {
                        await handleInventoryInbox(undefined, info.email);
                      } else {
                        await handleScanPlatforms(info.email);
                      }
                    }}
                  />
                )}

                <div className="space-y-3">
                  <label className="block text-xs font-medium text-[#52525B] dark:text-[#A1A8B0]">
                    Adresse e-mail à vérifier (Gmail ou externe)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="email"
                      value={gmailTargetEmail}
                      onChange={(e) => setGmailTargetEmail(e.target.value)}
                      placeholder={
                        gmailConnectedEmail ||
                        imapSessions[0]?.email ||
                        'adresse@exemple.com'
                      }
                      className="flex-1 px-3.5 py-2 text-sm bg-[#FAF9F6] dark:bg-[#161B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30"
                    />
                    <button
                      type="button"
                      disabled={gmailLoadingPlatforms}
                      onClick={() => void handleScanPlatforms()}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Layers className="w-4 h-4" />
                      <span>
                        {gmailLoadingPlatforms
                          ? 'Inventaire en cours...'
                          : 'Inventorier les plateformes'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={publicFootprintLoading}
                      onClick={() => void handleInspectPublicFootprint()}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#FAF9F6] dark:bg-[#1C2328] text-[#18181B] dark:text-[#F1F0EA] border border-[#DCDCD5] dark:border-[#2C353C] hover:border-[#0F766E]/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {publicFootprintLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F766E]" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                      )}
                      <span>Empreinte publique</span>
                    </button>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#EFEFE9] dark:border-[#222A30] space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                    <Inbox className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
                    <span>
                      Boîte de réception (exécuté uniquement sur demande explicite)
                    </span>
                  </div>

                  <label className="flex items-start gap-2.5 text-xs sm:text-sm text-[#3F3F46] dark:text-[#CBD5E1] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={gmailExplicitInboxConfirm}
                      onChange={(e) =>
                        setGmailExplicitInboxConfirm(e.target.checked)
                      }
                      className="mt-1 rounded border-[#D4D4CE] dark:border-[#3A444C] text-[#0F766E] focus:ring-[#0F766E]"
                    />
                    <span>
                      Je demande explicitement à Sora de récupérer et inventorier les messages de la boîte de réception de l’adresse sélectionnée.
                    </span>
                  </label>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={gmailInboxQuery}
                      onChange={(e) => setGmailInboxQuery(e.target.value)}
                      placeholder="Filtre optionnel (ex. from:github.com, facture, is:unread)..."
                      className="flex-1 px-3.5 py-2 text-sm bg-[#FAF9F6] dark:bg-[#161B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30"
                    />
                    <button
                      type="button"
                      disabled={gmailLoadingInbox || !gmailExplicitInboxConfirm}
                      onClick={() => void handleInventoryInbox()}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg bg-[#18181B] dark:bg-[#232B31] text-white hover:bg-[#27272A] dark:hover:bg-[#2D373F] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Mail className="w-4 h-4" />
                      <span>
                        {gmailLoadingInbox
                          ? 'Récupération...'
                          : 'Inventorier la boîte de réception'}
                      </span>
                    </button>
                  </div>
                </div>

                {gmailError && !domainAuthHelp && (
                  <p
                    className="text-xs text-[#B91C1C] dark:text-[#FCA5A5]"
                    role="alert"
                  >
                    {gmailError}
                  </p>
                )}

                {domainAuthHelp && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-xl bg-[#FEF2F2] dark:bg-[#2A1618] border border-[#FECACA] dark:border-[#7F1D1D] space-y-2.5 text-xs"
                  >
                    <div className="flex items-start gap-2 text-[#991B1B] dark:text-[#FCA5A5]">
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                      <p className="leading-relaxed">{gmailError}</p>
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
                        onClick={openGmailImapFallback}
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
              </div>

              {(gmailLoadingPlatforms || gmailLoadingInbox) && (
                <div
                  aria-busy="true"
                  className="p-5 rounded-2xl bg-white dark:bg-[#151A1E] border border-[#E6E5DF] dark:border-[#252D33] space-y-3 animate-pulse"
                >
                  <div className="h-4 w-56 rounded bg-[#E7E6DF] dark:bg-[#252E35]" />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="h-16 rounded-xl bg-[#F0EFE9] dark:bg-[#1D2429]" />
                    <div className="h-16 rounded-xl bg-[#F0EFE9] dark:bg-[#1D2429]" />
                  </div>
                </div>
              )}

              {publicFootprint && (
                <EmailPublicFootprintCard data={publicFootprint} />
              )}

              {platformInventory && (
                <GmailPlatformsCard data={platformInventory} />
              )}

              {inboxInventory && (
                <GmailInboxCard
                  data={inboxInventory}
                  loadingMore={gmailLoadingMoreInbox}
                  onLoadMore={(nextToken) => handleInventoryInbox(nextToken)}
                />
              )}
            </div>
          )}
        </div>
      ) : (
        <>
          <form onSubmit={handleInspect} className="mt-6 space-y-4">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                placeholder={
                  mode === 'email'
                    ? 'Ex. prenom.nom@exemple.fr'
                    : mode === 'audit'
                    ? 'Domaine autorisé à auditer (ex. mon-application.com)'
                    : 'Ex. lemonde.fr ou example.org'
                }
                className="min-h-[46px] sm:min-h-0 flex-1 px-3.5 py-2.5 text-base sm:text-sm bg-white dark:bg-[#161B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] placeholder:text-[#71717A] dark:placeholder:text-[#7E8790] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 dark:focus:ring-[#2DD4BF]/30"
              />
              <button
                type="submit"
                disabled={loading}
                className="min-h-[46px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Search className="w-4 h-4" />
                <span>
                  {loading
                    ? 'Analyse...'
                    : mode === 'audit'
                    ? 'Lancer l’audit passif'
                    : 'Analyser'}
                </span>
              </button>
            </div>

            {needsAuthConfirmation && (
              <label className="flex items-start gap-2.5 text-sm text-[#3F3F46] dark:text-[#CBD5E1] cursor-pointer">
                <input
                  type="checkbox"
                  checked={authorized}
                  onChange={(e) => setAuthorized(e.target.checked)}
                  className="mt-1 rounded border-[#D4D4CE] dark:border-[#3A444C] text-[#0F766E] focus:ring-[#0F766E]"
                />
                <span>
                  {mode === 'audit'
                    ? 'Je confirme être propriétaire de ce domaine ou disposer d’une autorisation explicite pour effectuer cet audit passif de posture sécurité.'
                    : 'Je confirme qu’il s’agit de mon adresse e-mail ou que je suis dûment autorisé à effectuer cette vérification.'}
                </span>
              </label>
            )}

            {error && (
              <p
                className="text-sm text-[#B91C1C] dark:text-[#FCA5A5]"
                role="alert"
              >
                {error}
              </p>
            )}
          </form>

          <div className="mt-8 space-y-6">
            {findings.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-sm text-[#71717A] dark:text-[#9CA3AF]">
                Aucune analyse enregistrée pour le moment. Posez une question d’investigation à Sora ou lancez une vérification ci-dessus.
              </div>
            ) : (
              findings.map((finding) => (
                <article
                  key={finding.id}
                  className="bg-white dark:bg-[#151A1E] border border-[#E6E5DF] dark:border-[#252D33] rounded-xl p-4 sm:p-5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-[#EFEFE9] dark:border-[#222A30]">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#71717A] dark:text-[#9CA3AF]">
                        <ShieldCheck className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                        <span className="font-medium text-[#0F766E] dark:text-[#2DD4BF] uppercase tracking-wide">
                          {finding.kind}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {new Intl.DateTimeFormat('fr-FR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          }).format(new Date(finding.timestamp))}
                        </span>
                      </div>
                      <h3 className="mt-1 text-base font-semibold text-[#18181B] dark:text-[#F5F4EF] break-words">
                        {finding.summary}
                      </h3>
                    </div>

                    <button
                      type="button"
                      onClick={() => onAskSoraAboutFinding(finding)}
                      className="w-full sm:w-auto min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-1.5 text-xs font-medium text-[#18181B] dark:text-[#F1F0EA] bg-[#F6F6F3] dark:bg-[#1C2328] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg hover:bg-[#EFEFE9] dark:hover:bg-[#242D33] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                      <span>Analyser avec Sora</span>
                    </button>
                  </div>

                  <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
                    {Object.entries(finding.details).map(([key, value]) => (
                      <div key={key} className="min-w-0">
                        <dt className="text-xs text-[#71717A] dark:text-[#9CA3AF]">
                          {key.replace(/_/g, ' ')}
                        </dt>
                        <dd className="mt-0.5 font-mono text-xs text-[#18181B] dark:text-[#E5E7EB] break-all tabular-nums">
                          {typeof value === 'boolean'
                            ? value
                              ? 'Présent'
                              : 'Absent'
                            : Array.isArray(value)
                            ? value.join(', ')
                            : value}
                        </dd>
                      </div>
                    ))}
                  </dl>

                  {finding.sources && finding.sources.length > 0 && (
                    <div className="mt-4 pt-3 border-t border-[#EFEFE9] dark:border-[#222A30] flex flex-wrap gap-3 text-xs">
                      {finding.sources.map((src) => (
                        <a
                          key={src.uri}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#0F766E] dark:text-[#2DD4BF] hover:underline"
                        >
                          <span>{src.title}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ))}
                    </div>
                  )}
                </article>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}
