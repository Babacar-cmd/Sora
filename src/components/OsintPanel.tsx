import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  FileArchive,
  GraduationCap,
  HardDrive,
  Inbox,
  KeyRound,
  Layers,
  Link2,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MapPin,
  MessageSquare,
  Network,
  Phone,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import type {
  AssetCartographyResult,
  CodeProject,
  DeviceInventorySnapshot,
  EmailPublicFootprintResult,
  ExternalMailSessionInfo,
  GmailAuthPrompt,
  GmailInboxInventoryResult,
  GmailPlatformInventoryResult,
  LinkCloneResult,
  LinkInventoryResult,
  OsintFinding,
  PhoneActivityReport,
  PhoneBackupSessionInfo,
  PhoneLocationShare,
  PhoneNumberAnalysisResult,
  PrivateLinkAuthMode,
  SecurityAuditReport,
  SharedResource,
  VulnerabilityAssessmentMode,
  VulnerabilityAssessmentResult,
} from '../types/sora';
import {
  getAllImapSessions,
  getAllPhoneSessions,
  getAuthHeaders,
  getConnectedGmailEmails,
  getGmailAccessToken,
  getGmailUserEmail,
  notifyAuthUnauthorized,
  onGmailSessionChange,
  removeImapSession,
  removePhoneSession,
  setGmailSession,
  setImapSession,
  setPhoneSession,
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
import {
  PhoneActivityCard,
  PhoneAnalysisCard,
  PhoneLocationShareCard,
} from './PhoneInventoryCards';
import {
  LinkCloneResultCard,
  LinkInventoryCard,
} from './LinkCloneCards';
import { DeviceInventoryPanel } from './DeviceInventoryPanel';
import { EthicalHackingAcademyPanel } from './EthicalHackingCards';
import { SecurityAuditReportCard } from './SecurityAuditReportCard';
import { AssetCartographyCard } from './AssetCartographyCard';
import { VulnerabilityAssessmentCard } from './VulnerabilityAssessmentCard';
import { GoogleSignInButton } from './GoogleSignInButton';

interface OsintPanelProps {
  findings: OsintFinding[];
  onAddFindings: (items: OsintFinding[]) => void;
  onAskSoraAboutFinding: (finding: OsintFinding) => void;
  onShareCreated?: (share: SharedResource) => void;
  onCodeProjectCreated?: (project: CodeProject) => void;
  onOpenInStudio?: (project: CodeProject) => void;
  deviceInventory?: DeviceInventorySnapshot | null;
  onDeviceInventoryChange?: (next: DeviceInventorySnapshot | null) => void;
  onSendDeviceFilesToSora?: (
    files: File[],
    promptHint?: string
  ) => Promise<void> | void;
  onStartAcademyLesson?: (prompt: string) => void;
}

export function OsintPanel({
  findings,
  onAddFindings,
  onAskSoraAboutFinding,
  onShareCreated,
  onCodeProjectCreated,
  onOpenInStudio,
  deviceInventory,
  onDeviceInventoryChange,
  onSendDeviceFilesToSora,
  onStartAcademyLesson,
}: OsintPanelProps) {
  const [mode, setMode] = useState<
    | 'domain'
    | 'audit'
    | 'email'
    | 'gmail'
    | 'phone'
    | 'link'
    | 'device'
    | 'academy'
  >('domain');
  const [target, setTarget] = useState('');
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Passive perimeter scan (IP, domain, open port, service -> PDF/Word/PPT)
  const [passiveTarget, setPassiveTarget] = useState('');
  const [passivePortsInput, setPassivePortsInput] = useState('');
  const [passiveAuthorized, setPassiveAuthorized] = useState(false);
  const [passiveLoading, setPassiveLoading] = useState(false);
  const [passiveError, setPassiveError] = useState<string | null>(null);
  const [passiveReport, setPassiveReport] =
    useState<SecurityAuditReport | null>(null);

  // Asset cartography (passive public graph + offline Nmap/private import)
  const cartoFileInputRef = useRef<HTMLInputElement | null>(null);
  const [cartoMode, setCartoMode] = useState<'passive_public' | 'offline_private_import'>(
    'passive_public'
  );
  const [cartoTarget, setCartoTarget] = useState('');
  const [cartoRawImport, setCartoRawImport] = useState('');
  const [cartoAuthorized, setCartoAuthorized] = useState(false);
  const [cartoLoading, setCartoLoading] = useState(false);
  const [cartoError, setCartoError] = useState<string | null>(null);
  const [cartoResult, setCartoResult] = useState<AssetCartographyResult | null>(null);

  // Advanced vulnerability assessment (Nessus / OpenVAS offline import + NVD/EPSS/KEV)
  const vulnFileInputRef = useRef<HTMLInputElement | null>(null);
  const [vulnMode, setVulnMode] =
    useState<VulnerabilityAssessmentMode>('nessus_import');
  const [vulnTarget, setVulnTarget] = useState('');
  const [vulnRawImport, setVulnRawImport] = useState('');
  const [vulnAuthorized, setVulnAuthorized] = useState(false);
  const [vulnLoading, setVulnLoading] = useState(false);
  const [vulnError, setVulnError] = useState<string | null>(null);
  const [vulnResult, setVulnResult] =
    useState<VulnerabilityAssessmentResult | null>(null);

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

  // International phone analysis & authorized own-line SMS/calls state
  const phoneBackupInputRef = useRef<HTMLInputElement | null>(null);
  const [phoneInput, setPhoneInput] = useState('');
  const [phoneAnalyzing, setPhoneAnalyzing] = useState(false);
  const [phoneAnalysis, setPhoneAnalysis] =
    useState<PhoneNumberAnalysisResult | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [phoneSessions, setPhoneSessions] = useState<PhoneBackupSessionInfo[]>(
    () => getAllPhoneSessions()
  );
  const [selectedPhoneSessionId, setSelectedPhoneSessionId] = useState<string>(
    () => getAllPhoneSessions()[0]?.sessionId || ''
  );
  const [phoneOwnerNumber, setPhoneOwnerNumber] = useState('');
  const [phoneBackupUploading, setPhoneBackupUploading] = useState(false);
  const [phoneShowTwilio, setPhoneShowTwilio] = useState(false);
  const [phoneTwilioSid, setPhoneTwilioSid] = useState('');
  const [phoneTwilioToken, setPhoneTwilioToken] = useState('');
  const [phoneTwilioConnecting, setPhoneTwilioConnecting] = useState(false);
  const [phoneExplicitConfirm, setPhoneExplicitConfirm] = useState(false);
  const [phoneCategory, setPhoneCategory] = useState<
    'all' | 'missed' | 'calls' | 'sms'
  >('all');
  const [phoneFilterNumber, setPhoneFilterNumber] = useState('');
  const [phoneLoadingActivity, setPhoneLoadingActivity] = useState(false);
  const [phoneActivity, setPhoneActivity] =
    useState<PhoneActivityReport | null>(null);

  // Two-step public link inventory -> explicit clone state
  const [linkUrlInput, setLinkUrlInput] = useState('');
  const [linkInventoryLoading, setLinkInventoryLoading] = useState(false);
  const [linkInventoryError, setLinkInventoryError] = useState<string | null>(
    null
  );
  const [linkInventoryResult, setLinkInventoryResult] =
    useState<LinkInventoryResult | null>(null);
  const [linkCloning, setLinkCloning] = useState(false);
  const [linkCloneError, setLinkCloneError] = useState<string | null>(null);
  const [localDeviceInventory, setLocalDeviceInventory] =
    useState<DeviceInventorySnapshot | null>(null);
  const activeDeviceInventory =
    onDeviceInventoryChange !== undefined
      ? (deviceInventory ?? null)
      : localDeviceInventory;
  const handleDeviceInventoryChange =
    onDeviceInventoryChange ?? setLocalDeviceInventory;
  const [linkCloneResult, setLinkCloneResult] =
    useState<LinkCloneResult | null>(null);
  const [showPrivateLinkAuth, setShowPrivateLinkAuth] = useState(false);
  const [privateAuthMode, setPrivateAuthMode] =
    useState<PrivateLinkAuthMode>('none');
  const [privateAuthToken, setPrivateAuthToken] = useState('');
  const [privateAuthUser, setPrivateAuthUser] = useState('');
  const [privateAuthPass, setPrivateAuthPass] = useState('');
  const [privateAuthCookie, setPrivateAuthCookie] = useState('');
  const [privateAuthHeaderName, setPrivateAuthHeaderName] = useState('');
  const [privateAuthHeaderValue, setPrivateAuthHeaderValue] = useState('');

  // Consent-based phone location sharing state
  const [locPhoneInput, setLocPhoneInput] = useState('');
  const [locLabelInput, setLocLabelInput] = useState('');
  const [locTtlMinutes, setLocTtlMinutes] = useState(60);
  const [locCreating, setLocCreating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [locationShares, setLocationShares] = useState<PhoneLocationShare[]>(
    []
  );

  useEffect(() => {
    return onGmailSessionChange(() => {
      const nextEmail = getGmailUserEmail();
      const nextHasToken = Boolean(getGmailAccessToken());
      const nextGmailList = getConnectedGmailEmails();
      const nextImaps = getAllImapSessions();
      const nextPhones = getAllPhoneSessions();
      setGmailConnectedEmail(nextEmail);
      setConnectedGmailEmails(nextGmailList);
      setImapSessions(nextImaps);
      setPhoneSessions(nextPhones);
      setGmailHasToken(nextHasToken);
      if (nextPhones.length > 0) {
        setSelectedPhoneSessionId((prev) =>
          nextPhones.some((s) => s.sessionId === prev)
            ? prev
            : nextPhones[0].sessionId
        );
      } else {
        setSelectedPhoneSessionId('');
      }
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

  const handleAnalyzePhone = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneError(null);
    const clean = phoneInput.trim();
    if (!clean) {
      setPhoneError(
        'Saisissez un numéro de téléphone avec son indicatif international (ex. +221 77 000 00 00).'
      );
      return;
    }
    setPhoneAnalyzing(true);
    try {
      const res = await fetch('/api/phone/analyze', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ phoneNumber: clean }),
      });
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        analysis?: PhoneNumberAnalysisResult;
        finding?: OsintFinding;
        error?: string;
      };
      if (!res.ok || !data.analysis) {
        setPhoneError(data.error || 'Numéro invalide ou non reconnu.');
        return;
      }
      setPhoneAnalysis(data.analysis);
      if (data.finding) {
        onAddFindings([data.finding]);
      }
    } catch {
      setPhoneError('Erreur réseau lors de l’analyse du numéro.');
    } finally {
      setPhoneAnalyzing(false);
    }
  };

  const handlePhoneBackupSelected = async (file: File | undefined) => {
    if (!file) return;
    setPhoneError(null);
    setPhoneBackupUploading(true);
    try {
      const formData = new FormData();
      formData.append('backup', file);
      if (phoneOwnerNumber.trim()) {
        formData.append('phoneNumber', phoneOwnerNumber.trim());
      }
      const res = await fetch('/api/phone/backup/import', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: formData,
      });
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        session?: PhoneBackupSessionInfo;
        error?: string;
      };
      if (!res.ok || !data.session) {
        throw new Error(
          data.error || 'Impossible d’importer cette sauvegarde téléphonique.'
        );
      }
      setPhoneSession(data.session);
      setSelectedPhoneSessionId(data.session.sessionId);
    } catch (err) {
      setPhoneError(
        err instanceof Error
          ? err.message
          : 'Erreur lors de l’import du fichier de sauvegarde.'
      );
    } finally {
      setPhoneBackupUploading(false);
      if (phoneBackupInputRef.current) {
        phoneBackupInputRef.current.value = '';
      }
    }
  };

  const handleConnectTwilio = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneError(null);
    const sid = phoneTwilioSid.trim();
    const tok = phoneTwilioToken.trim();
    if (!/^AC[a-fA-F0-9]{32}$/.test(sid)) {
      setPhoneError(
        'Identifiant Twilio invalide (format attendu : AC suivi de 32 caractères hexadécimaux).'
      );
      return;
    }
    if (!tok) {
      setPhoneError('Saisissez votre Auth Token Twilio.');
      return;
    }
    setPhoneTwilioConnecting(true);
    try {
      const res = await fetch('/api/phone/twilio/connect', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          accountSid: sid,
          authToken: tok,
          phoneNumber: phoneOwnerNumber.trim() || undefined,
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
          data.error || 'Connexion au compte VoIP Twilio impossible.'
        );
      }
      setPhoneSession(data.session);
      setSelectedPhoneSessionId(data.session.sessionId);
      setPhoneTwilioSid('');
      setPhoneTwilioToken('');
      setPhoneShowTwilio(false);
    } catch (err) {
      setPhoneError(
        err instanceof Error
          ? err.message
          : 'Erreur lors de la connexion au compte VoIP Twilio.'
      );
    } finally {
      setPhoneTwilioConnecting(false);
    }
  };

  const handleDisconnectPhoneSession = async (sessionId: string) => {
    removePhoneSession(sessionId);
    await fetch('/api/phone/session/disconnect', {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ sessionId }),
    }).catch(() => {});
    if (phoneActivity?.sessionId === sessionId) {
      setPhoneActivity(null);
    }
  };

  const handleFetchPhoneActivity = async () => {
    if (!phoneExplicitConfirm) {
      setPhoneError(
        'Cochez la confirmation explicite pour consulter vos journaux SMS et appels.'
      );
      return;
    }
    const activeSid = selectedPhoneSessionId || phoneSessions[0]?.sessionId;
    if (!activeSid) {
      setPhoneError(
        'Importez d’abord une sauvegarde personnelle (.xml, .csv, .json, .txt) ou connectez votre compte VoIP Twilio.'
      );
      return;
    }
    setPhoneError(null);
    setPhoneLoadingActivity(true);
    try {
      const res = await fetch('/api/phone/activity', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          sessionId: activeSid,
          filterNumber: phoneFilterNumber.trim() || undefined,
          category: phoneCategory,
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
        throw new Error(errData.error || 'Source autorisée introuvable ou expirée.');
      }
      const data = (await res.json().catch(() => ({}))) as {
        report?: PhoneActivityReport;
        error?: string;
      };
      if (!res.ok || !data.report) {
        throw new Error(
          data.error || 'Impossible de charger vos journaux téléphoniques.'
        );
      }
      setPhoneActivity(data.report);
    } catch (err) {
      setPhoneError(
        err instanceof Error
          ? err.message
          : 'Erreur lors de la lecture des journaux téléphoniques.'
      );
    } finally {
      setPhoneLoadingActivity(false);
    }
  };

  useEffect(() => {
    if (mode !== 'phone') return;
    let active = true;
    fetch('/api/phone/location-shares', {
      headers: getAuthHeaders(),
      credentials: 'include',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { shares?: PhoneLocationShare[] } | null) => {
        if (active && d?.shares) setLocationShares(d.shares);
      })
      .catch(() => {
        // ignore silent load error
      });
    return () => {
      active = false;
    };
  }, [mode]);

  const handleCreateLocationShare = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocError(null);
    setLocCreating(true);
    try {
      const res = await fetch('/api/phone/location-shares', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          phoneNumber:
            locPhoneInput.trim() || phoneAnalysis?.e164 || phoneInput.trim() || undefined,
          label: locLabelInput.trim() || undefined,
          ttlMinutes: locTtlMinutes,
        }),
      });
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        share?: PhoneLocationShare;
        error?: string;
      };
      if (!res.ok || !data.share) {
        setLocError(
          data.error || 'Impossible de créer le lien de partage de position.'
        );
        return;
      }
      setLocationShares((prev) => [data.share!, ...prev]);
      setLocLabelInput('');
    } catch {
      setLocError('Erreur réseau lors de la création du lien.');
    } finally {
      setLocCreating(false);
    }
  };

  const handleInventoryLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setLinkInventoryError(null);
    setLinkCloneError(null);
    setLinkCloneResult(null);
    const clean = linkUrlInput.trim();
    if (!clean) {
      setLinkInventoryError(
        'Saisissez une URL http:// ou https:// à inventorier.'
      );
      return;
    }
    const authPayload =
      privateAuthMode !== 'none'
        ? {
            mode: privateAuthMode,
            token:
              privateAuthMode === 'bearer_token'
                ? privateAuthToken.trim()
                : undefined,
            username:
              privateAuthMode === 'basic_auth'
                ? privateAuthUser.trim()
                : undefined,
            password:
              privateAuthMode === 'basic_auth' ? privateAuthPass : undefined,
            cookie:
              privateAuthMode === 'cookie_header'
                ? privateAuthCookie.trim()
                : undefined,
            headerName:
              privateAuthMode === 'custom_header'
                ? privateAuthHeaderName.trim()
                : undefined,
            headerValue:
              privateAuthMode === 'custom_header'
                ? privateAuthHeaderValue.trim()
                : undefined,
          }
        : undefined;
    setLinkInventoryLoading(true);
    try {
      const res = await fetch('/api/link/inventory', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          url: clean,
          ...(authPayload ? { auth: authPayload } : {}),
        }),
      });
      if (res.status === 401 && !authPayload) {
        notifyAuthUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        inventory?: LinkInventoryResult;
        error?: string;
      };
      if (!res.ok || !data.inventory) {
        setLinkInventoryError(
          data.error || 'Impossible d’inventorier ce lien.'
        );
        return;
      }
      setLinkInventoryResult(data.inventory);
      // Clear secret credential inputs from browser memory immediately after inventory succeeds
      setPrivateAuthToken('');
      setPrivateAuthPass('');
      setPrivateAuthCookie('');
      setPrivateAuthHeaderValue('');
    } catch (err) {
      setLinkInventoryError(
        err instanceof Error
          ? err.message
          : 'Erreur réseau lors de l’inventaire du lien.'
      );
    } finally {
      setLinkInventoryLoading(false);
    }
  };

  const handleCloneLinkFromInventory = async (options: {
    inventoryId: string;
    selectedItemIds: string[];
    customName?: string;
  }) => {
    setLinkCloneError(null);
    setLinkCloning(true);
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
        setLinkCloneError(
          data.error || 'Impossible de cloner le contenu sélectionné.'
        );
        return;
      }
      setLinkCloneResult(data.result);
      if (data.result.share) onShareCreated?.(data.result.share);
      if (data.result.codeProject) {
        onCodeProjectCreated?.(data.result.codeProject);
      }
    } catch (err) {
      setLinkCloneError(
        err instanceof Error
          ? err.message
          : 'Erreur réseau lors du clonage du lien.'
      );
    } finally {
      setLinkCloning(false);
    }
  };

  const handleInspect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      mode === 'gmail' ||
      mode === 'phone' ||
      mode === 'link' ||
      mode === 'device' ||
      mode === 'academy'
    )
      return;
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

  const handlePassivePerimeterScan = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassiveError(null);
    const cleanTarget = passiveTarget.trim();
    if (!cleanTarget) {
      setPassiveError(
        'Saisissez une adresse IP publique ou un nom de domaine (ex. 93.184.216.34 ou mon-domaine.com).'
      );
      return;
    }
    if (!passiveAuthorized) {
      setPassiveError(
        'Veuillez confirmer que cette adresse IP ou ce domaine vous appartient ou que vous disposez d’une autorisation explicite (Loi n° 2008-11).'
      );
      return;
    }

    const declaredPorts: Array<{ port: number; service?: string }> = [];
    if (passivePortsInput.trim()) {
      for (const token of passivePortsInput.split(/[,;]+/)) {
        const trimmed = token.trim();
        if (!trimmed) continue;
        const match = /^(\d{1,5})(?:\s*[:/ ]\s*(.+))?$/.exec(trimmed);
        if (!match) continue;
        const port = Number(match[1]);
        if (!Number.isInteger(port) || port < 1 || port > 65535) continue;
        const service = match[2]?.trim();
        declaredPorts.push(service ? { port, service } : { port });
      }
    }

    setPassiveLoading(true);
    try {
      const res = await fetch('/api/security/passive-scan', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          target: cleanTarget,
          confirmed: true,
          ...(declaredPorts.length > 0 ? { declaredPorts } : {}),
        }),
      });
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        report?: SecurityAuditReport;
        finding?: OsintFinding;
        share?: SharedResource;
        error?: string;
      };
      if (!res.ok || !data.report) {
        setPassiveError(
          data.error || 'Impossible de réaliser le scan passif sur cette cible.'
        );
        return;
      }
      setPassiveReport(data.report);
      if (data.finding) {
        onAddFindings([data.finding]);
      }
      if (data.share) {
        onShareCreated?.(data.share);
      }
    } catch {
      setPassiveError('Erreur réseau lors du scan passif.');
    } finally {
      setPassiveLoading(false);
    }
  };

  const handleCartoFileSelected = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 2_000_000) {
      setCartoError('Fichier trop volumineux (maximum 2 Mo).');
      return;
    }
    try {
      const text = await file.text();
      setCartoRawImport(text);
      if (!cartoTarget.trim()) {
        setCartoTarget(file.name.replace(/\.[^.]+$/, ''));
      }
      setCartoError(null);
    } catch {
      setCartoError('Impossible de lire ce fichier local.');
    } finally {
      if (cartoFileInputRef.current) cartoFileInputRef.current.value = '';
    }
  };

  const handleRunCartography = async (e: React.FormEvent) => {
    e.preventDefault();
    setCartoError(null);
    if (!cartoAuthorized) {
      setCartoError(
        'Veuillez confirmer être propriétaire de ce périmètre ou disposer d’une autorisation écrite explicite (Loi n° 2008-11).'
      );
      return;
    }
    if (cartoMode === 'passive_public' && !cartoTarget.trim()) {
      setCartoError('Saisissez un domaine public ou une adresse IP publique.');
      return;
    }
    if (cartoMode === 'offline_private_import' && !cartoRawImport.trim()) {
      setCartoError(
        'Importez un fichier ou collez un export Nmap XML (-oX), grepable (-oG), JSON ou une liste ip:port:service.'
      );
      return;
    }
    setCartoLoading(true);
    try {
      const res = await fetch('/api/security/cartography', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          mode: cartoMode,
          target: cartoTarget.trim() || undefined,
          rawImport:
            cartoMode === 'offline_private_import'
              ? cartoRawImport
              : undefined,
          confirmed: true,
        }),
      });
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        cartography?: AssetCartographyResult;
        finding?: OsintFinding;
        share?: SharedResource;
        error?: string;
      };
      if (!res.ok || !data.cartography) {
        setCartoError(
          data.error || 'Impossible de générer la cartographie.'
        );
        return;
      }
      setCartoResult(data.cartography);
      if (data.finding) onAddFindings([data.finding]);
      if (data.share) onShareCreated?.(data.share);
    } catch {
      setCartoError('Erreur réseau lors de la cartographie.');
    } finally {
      setCartoLoading(false);
    }
  };

  const handleVulnFileSelected = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 4_000_000) {
      setVulnError('Fichier trop volumineux (maximum 4 Mo).');
      return;
    }
    try {
      const text = await file.text();
      setVulnRawImport(text);
      if (text.includes('<NessusClientData') || file.name.endsWith('.nessus')) {
        setVulnMode('nessus_import');
      } else if (text.includes('<result') && text.includes('<nvt')) {
        setVulnMode('openvas_import');
      } else {
        setVulnMode('cve_list_or_sbom');
      }
      if (!vulnTarget.trim()) {
        setVulnTarget(file.name.replace(/\.[^.]+$/, ''));
      }
      setVulnError(null);
    } catch {
      setVulnError('Impossible de lire ce fichier local.');
    } finally {
      if (vulnFileInputRef.current) vulnFileInputRef.current.value = '';
    }
  };

  const handleRunVulnAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    setVulnError(null);
    if (!vulnAuthorized) {
      setVulnError(
        'Veuillez confirmer être propriétaire de ce périmètre ou disposer d’une autorisation écrite explicite (Loi n° 2008-11).'
      );
      return;
    }
    if (vulnMode === 'passive_public' && !vulnTarget.trim()) {
      setVulnError('Saisissez un domaine public ou une adresse IP publique.');
      return;
    }
    if (vulnMode !== 'passive_public' && !vulnRawImport.trim()) {
      setVulnError(
        'Importez un fichier .nessus / XML OpenVAS ou collez des CVE, un package.json ou une liste ip:port:service.'
      );
      return;
    }
    setVulnLoading(true);
    try {
      const res = await fetch('/api/security/vuln-assessment', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          mode: vulnMode,
          target: vulnTarget.trim() || undefined,
          rawImport: vulnMode !== 'passive_public' ? vulnRawImport : undefined,
          confirmed: true,
        }),
      });
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        assessment?: VulnerabilityAssessmentResult;
        finding?: OsintFinding;
        share?: SharedResource;
        error?: string;
      };
      if (!res.ok || !data.assessment) {
        setVulnError(
          data.error || 'Impossible d’exécuter l’analyse de vulnérabilités.'
        );
        return;
      }
      setVulnResult(data.assessment);
      if (data.finding) onAddFindings([data.finding]);
      if (data.share) onShareCreated?.(data.share);
    } catch {
      setVulnError('Erreur réseau lors de l’analyse de vulnérabilités.');
    } finally {
      setVulnLoading(false);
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
          Inspectez un domaine (DNS, SPF, DMARC, RDAP), réalisez un audit passif autorisé, vérifiez une adresse e-mail, inventoriez une messagerie autorisée ou analysez un numéro international et vos propres journaux SMS/appels.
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
          <button
            type="button"
            onClick={() => {
              setMode('phone');
              setError(null);
              setPhoneError(null);
            }}
            className={`min-h-[42px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'phone'
                ? 'bg-white dark:bg-[#232B31] text-[#18181B] dark:text-white shadow-xs'
                : 'text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-white'
            }`}
          >
            <Phone className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
            <span>Téléphone &amp; Journaux</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('link');
              setError(null);
              setLinkInventoryError(null);
              setLinkCloneError(null);
            }}
            className={`min-h-[42px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'link'
                ? 'bg-white dark:bg-[#232B31] text-[#18181B] dark:text-white shadow-xs'
                : 'text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-white'
            }`}
          >
            <Link2 className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
            <span>Inventaire &amp; Clone</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('device');
              setError(null);
            }}
            className={`min-h-[42px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'device'
                ? 'bg-white dark:bg-[#232B31] text-[#18181B] dark:text-white shadow-xs'
                : 'text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-white'
            }`}
          >
            <HardDrive className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
            <span>Appareil &amp; Fichiers</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('academy');
              setError(null);
            }}
            className={`min-h-[42px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'academy'
                ? 'bg-white dark:bg-[#232B31] text-[#18181B] dark:text-white shadow-xs'
                : 'text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-white'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
            <span>Académie Éthique</span>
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
      ) : mode === 'phone' ? (
        <div className="mt-6 space-y-6">
          <input
            ref={phoneBackupInputRef}
            type="file"
            accept=".xml,.csv,.json,.txt"
            className="hidden"
            onChange={(e) => void handlePhoneBackupSelected(e.target.files?.[0])}
          />

          {/* Section 1: International Number Analyzer (All Calling Codes) */}
          <div className="p-5 sm:p-6 bg-white dark:bg-[#151A1E] border border-[#E6E5DF] dark:border-[#252D33] rounded-2xl space-y-4">
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                Analyse technique &amp; mentions publiques d’un numéro international
              </h3>
              <p className="text-sm text-[#52525B] dark:text-[#A1A8B0] max-w-2xl">
                Fonctionne avec tous les indicatifs internationaux (+221, +33, +1, +44, +212, etc.) : validation ITU/E.164, pays, type de ligne, fuseau horaire indicatif et mentions web indexées.
              </p>
            </div>

            <form
              onSubmit={(e) => void handleAnalyzePhone(e)}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <input
                type="tel"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="Ex. +221 77 000 00 00, +33 6 00 00 00 00, +1 415 555 0100"
                className="min-h-[44px] sm:min-h-0 flex-1 px-3.5 py-2 text-sm font-mono bg-[#FAF9F6] dark:bg-[#161B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] placeholder:text-[#71717A] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30"
              />
              <button
                type="submit"
                disabled={phoneAnalyzing}
                className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-5 py-2 text-sm font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {phoneAnalyzing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Search className="w-4 h-4" />
                )}
                <span>
                  {phoneAnalyzing ? 'Analyse...' : 'Analyser le numéro'}
                </span>
              </button>
            </form>

            {phoneAnalyzing && (
              <div
                aria-busy="true"
                className="p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#192025] border border-[#E2E0D8] dark:border-[#2A343B] space-y-2.5 animate-pulse"
              >
                <div className="h-4 w-52 rounded bg-[#E7E6DF] dark:bg-[#252E35]" />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="h-12 rounded-lg bg-[#EFEFE9] dark:bg-[#1D2429]" />
                  <div className="h-12 rounded-lg bg-[#EFEFE9] dark:bg-[#1D2429]" />
                  <div className="h-12 rounded-lg bg-[#EFEFE9] dark:bg-[#1D2429]" />
                </div>
              </div>
            )}

            {phoneAnalysis && (
              <PhoneAnalysisCard
                data={phoneAnalysis}
                onFilterLogs={(e164) => setPhoneFilterNumber(e164)}
              />
            )}
          </div>

          {/* Section 2: Authorized Own-Line SMS, Missed Calls & Recent Calls */}
          <div className="p-5 sm:p-6 bg-white dark:bg-[#151A1E] border border-[#E6E5DF] dark:border-[#252D33] rounded-2xl space-y-5">
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                Vos propres SMS, appels manqués &amp; appels récents (source autorisée)
              </h3>
              <p className="text-sm text-[#52525B] dark:text-[#A1A8B0] max-w-2xl">
                Importez votre propre sauvegarde mobile (SMS Backup &amp; Restore <code>.xml</code>, <code>.csv</code>, <code>.json</code>, <code>.txt</code>) ou connectez votre compte VoIP Twilio en lecture seule. Aucun accès aux journaux d’un tiers.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={phoneBackupUploading}
                onClick={() => phoneBackupInputRef.current?.click()}
                className="min-h-[42px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {phoneBackupUploading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4" />
                )}
                <span>
                  {phoneBackupUploading
                    ? 'Import en cours...'
                    : 'Importer une sauvegarde (.xml / .csv / .json / .txt)'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPhoneShowTwilio((v) => !v);
                  setPhoneError(null);
                }}
                className="min-h-[42px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg bg-[#FAF9F6] dark:bg-[#1C2328] text-[#18181B] dark:text-[#F1F0EA] border border-[#DCDCD5] dark:border-[#2C353C] hover:border-[#0F766E]/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <KeyRound className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
                <span>
                  {phoneShowTwilio
                    ? 'Masquer Twilio VoIP'
                    : 'Connecter mon compte VoIP Twilio'}
                </span>
              </button>
            </div>

            {phoneShowTwilio && (
              <form
                onSubmit={(e) => void handleConnectTwilio(e)}
                className="p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#192025] border border-[#E2E0D8] dark:border-[#2A343B] space-y-3"
              >
                <div className="text-xs font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                  Connexion lecture seule à votre compte VoIP Twilio (mémoire serveur · 2 h max)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    value={phoneTwilioSid}
                    onChange={(e) => setPhoneTwilioSid(e.target.value)}
                    placeholder="Account SID (ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx)"
                    className="w-full px-3.5 py-2 text-xs font-mono bg-white dark:bg-[#151B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA]"
                  />
                  <input
                    type="password"
                    required
                    value={phoneTwilioToken}
                    onChange={(e) => setPhoneTwilioToken(e.target.value)}
                    placeholder="Auth Token Twilio"
                    className="w-full px-3.5 py-2 text-xs font-mono bg-white dark:bg-[#151B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA]"
                  />
                </div>
                <input
                  type="tel"
                  value={phoneOwnerNumber}
                  onChange={(e) => setPhoneOwnerNumber(e.target.value)}
                  placeholder="Votre numéro E.164 optionnel (ex. +221 77 000 00 00)"
                  className="w-full px-3.5 py-2 text-xs font-mono bg-white dark:bg-[#151B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA]"
                />
                <button
                  type="submit"
                  disabled={phoneTwilioConnecting}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {phoneTwilioConnecting && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>
                    {phoneTwilioConnecting
                      ? 'Connexion...'
                      : 'Autoriser ce compte Twilio'}
                  </span>
                </button>
              </form>
            )}

            {/* Active Phone Sources */}
            {phoneSessions.length > 0 && (
              <div className="space-y-2.5 pt-2 border-t border-[#EFEFE9] dark:border-[#222A30]">
                <div className="text-xs font-medium text-[#18181B] dark:text-[#F5F4EF]">
                  Sources téléphoniques chargées en mémoire
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {phoneSessions.map((sess) => {
                    const isSelected =
                      (selectedPhoneSessionId || phoneSessions[0]?.sessionId) ===
                      sess.sessionId;
                    return (
                      <div
                        key={sess.sessionId}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
                          isSelected
                            ? 'bg-[#EEF7F6]/60 dark:bg-[#132624]/60 border-[#0F766E]/60 dark:border-[#2DD4BF]/50'
                            : 'bg-[#FAF9F6] dark:bg-[#192025] border-[#E2E0D8] dark:border-[#2A343B]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedPhoneSessionId(sess.sessionId)}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="text-xs font-semibold text-[#18181B] dark:text-[#F5F4EF] truncate">
                            {sess.label}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#52525B] dark:text-[#9CA3AF] tabular-nums">
                            {sess.smsCount} SMS · {sess.callCount} appels ·{' '}
                            {sess.missedCallCount} manqués
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleDisconnectPhoneSession(sess.sessionId)
                          }
                          title="Supprimer de la mémoire"
                          aria-label={`Fermer la source ${sess.label}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-lg bg-white dark:bg-[#151B1F] text-[#52525B] dark:text-[#CBD5E1] border border-[#DCDCD5] dark:border-[#2C353C] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5] shrink-0 cursor-pointer"
                        >
                          <LogOut className="w-3 h-3" />
                          <span>Fermer</span>
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Query Controls */}
                <div className="pt-2 space-y-3">
                  <label className="flex items-start gap-2.5 text-xs sm:text-sm text-[#3F3F46] dark:text-[#CBD5E1] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={phoneExplicitConfirm}
                      onChange={(e) => setPhoneExplicitConfirm(e.target.checked)}
                      className="mt-1 rounded border-[#D4D4CE] dark:border-[#3A444C] text-[#0F766E] focus:ring-[#0F766E]"
                    />
                    <span>
                      Je confirme être titulaire de cette sauvegarde ou ligne et j’autorise Sora à en lire les SMS, appels manqués et appels récents en lecture seule.
                    </span>
                  </label>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <select
                      value={phoneCategory}
                      onChange={(e) =>
                        setPhoneCategory(
                          e.target.value as 'all' | 'missed' | 'calls' | 'sms'
                        )
                      }
                      aria-label="Catégorie d’activité téléphonique"
                      className="px-3.5 py-2 text-xs sm:text-sm bg-[#FAF9F6] dark:bg-[#161B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA]"
                    >
                      <option value="all">Tout (SMS + Appels)</option>
                      <option value="missed">Appels manqués uniquement</option>
                      <option value="calls">Appels récents</option>
                      <option value="sms">SMS uniquement</option>
                    </select>
                    <input
                      type="text"
                      value={phoneFilterNumber}
                      onChange={(e) => setPhoneFilterNumber(e.target.value)}
                      placeholder="Filtrer sur un numéro ou indicatif (optionnel, ex. +221...)"
                      className="flex-1 px-3.5 py-2 text-xs sm:text-sm bg-[#FAF9F6] dark:bg-[#161B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30"
                    />
                    <button
                      type="button"
                      disabled={phoneLoadingActivity || !phoneExplicitConfirm}
                      onClick={() => void handleFetchPhoneActivity()}
                      className="min-h-[42px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg bg-[#18181B] dark:bg-[#232B31] text-white hover:bg-[#27272A] dark:hover:bg-[#2D373F] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {phoneLoadingActivity ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Phone className="w-4 h-4" />
                      )}
                      <span>
                        {phoneLoadingActivity
                          ? 'Chargement...'
                          : 'Consulter mes journaux'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {phoneError && (
              <p
                className="text-xs text-[#B91C1C] dark:text-[#FCA5A5]"
                role="alert"
              >
                {phoneError}
              </p>
            )}
          </div>

          {phoneLoadingActivity && (
            <div
              aria-busy="true"
              className="p-5 rounded-2xl bg-white dark:bg-[#151A1E] border border-[#E6E5DF] dark:border-[#252D33] space-y-3 animate-pulse"
            >
              <div className="h-4 w-56 rounded bg-[#E7E6DF] dark:bg-[#252E35]" />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="h-14 rounded-xl bg-[#F0EFE9] dark:bg-[#1D2429]" />
                <div className="h-14 rounded-xl bg-[#F0EFE9] dark:bg-[#1D2429]" />
                <div className="h-14 rounded-xl bg-[#F0EFE9] dark:bg-[#1D2429]" />
                <div className="h-14 rounded-xl bg-[#F0EFE9] dark:bg-[#1D2429]" />
              </div>
            </div>
          )}

          {phoneActivity && <PhoneActivityCard report={phoneActivity} />}

          {/* Section 3: Consent-Based Live Location Sharing */}
          <div className="p-5 sm:p-6 bg-white dark:bg-[#151A1E] border border-[#E6E5DF] dark:border-[#252D33] rounded-2xl space-y-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-[#0F766E] dark:text-[#2DD4BF]">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span>Partage de position avec consentement explicite</span>
              </div>
              <h3 className="text-base font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                Demander la position GPS exacte avec l’accord du propriétaire
              </h3>
              <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                Aucune application ne peut géolocaliser un numéro arbitraire à distance sans accord. Créez plutôt un lien temporaire sécurisé : rien n’est transmis tant que la personne ne l’ouvre pas et n’accepte pas explicitement le partage GPS sur son appareil.
              </p>
            </div>

            <form
              onSubmit={handleCreateLocationShare}
              className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
            >
              <input
                type="text"
                value={locPhoneInput}
                onChange={(e) => setLocPhoneInput(e.target.value)}
                placeholder="Numéro indicatif (optionnel)"
                className="px-3.5 py-2 text-sm bg-[#FAF9F6] dark:bg-[#0E1113] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg text-[#18181B] dark:text-[#F5F4EF] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
              />
              <input
                type="text"
                value={locLabelInput}
                onChange={(e) => setLocLabelInput(e.target.value)}
                placeholder="Libellé (ex. Mon téléphone)"
                className="px-3.5 py-2 text-sm bg-[#FAF9F6] dark:bg-[#0E1113] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg text-[#18181B] dark:text-[#F5F4EF] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
              />
              <div className="flex gap-2">
                <select
                  value={locTtlMinutes}
                  onChange={(e) => setLocTtlMinutes(Number(e.target.value))}
                  aria-label="Durée de validité du lien"
                  className="px-2.5 py-2 text-xs bg-[#FAF9F6] dark:bg-[#0E1113] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg text-[#18181B] dark:text-[#F5F4EF] focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
                >
                  <option value={15}>15 min</option>
                  <option value={60}>1 h</option>
                  <option value={240}>4 h</option>
                  <option value={1440}>24 h</option>
                </select>
                <button
                  type="submit"
                  disabled={locCreating}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#2DD4BF] dark:text-[#0E1113] dark:hover:bg-[#14B8A6] rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  {locCreating ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <MapPin className="w-3.5 h-3.5" />
                  )}
                  <span>Créer le lien</span>
                </button>
              </div>
            </form>

            {locError && (
              <p role="alert" className="text-xs text-[#B91C1C] dark:text-[#FCA5A5]">
                {locError}
              </p>
            )}

            {locationShares.length > 0 && (
              <div className="space-y-2 pt-2">
                {locationShares.map((s) => (
                  <PhoneLocationShareCard
                    key={s.id}
                    share={s}
                    onUpdated={(updated) =>
                      setLocationShares((prev) =>
                        prev.map((item) => (item.id === updated.id ? updated : item))
                      )
                    }
                    onDeleted={(deletedId) =>
                      setLocationShares((prev) =>
                        prev.filter((item) => item.id !== deletedId)
                      )
                    }
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      ) : mode === 'link' ? (
        <div className="mt-6 space-y-6">
          <div className="p-5 sm:p-6 bg-white dark:bg-[#151A1E] border border-[#E6E5DF] dark:border-[#252D33] rounded-2xl space-y-4">
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                Inventaire préalable puis clonage contrôlé d’un lien (public ou privé autorisé)
              </h3>
              <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                Étape 1 : Sora inspecte le contenu du lien (page web, dépôt GitHub, archive ZIP ou fichier direct) sans rien cloner. Étape 2 : vous choisissez les éléments à récupérer dans une archive ZIP téléchargeable.
              </p>
            </div>

            <form onSubmit={handleInventoryLink} className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="url"
                  value={linkUrlInput}
                  onChange={(e) => setLinkUrlInput(e.target.value)}
                  placeholder="https://exemple.com/page, https://github.com/owner/repo, PDF ou ZIP…"
                  className="flex-1 min-w-0 px-3.5 py-2.5 text-sm bg-[#FAF9F6] dark:bg-[#0E1113] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg text-[#18181B] dark:text-[#F5F4EF] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
                  required
                />
                <button
                  type="submit"
                  disabled={linkInventoryLoading}
                  className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#2DD4BF] dark:text-[#0E1113] dark:hover:bg-[#14B8A6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  {linkInventoryLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Inventaire en cours…</span>
                    </>
                  ) : (
                    <>
                      <Search className="w-4 h-4" />
                      <span>Inventorier le lien</span>
                    </>
                  )}
                </button>
              </div>

              {/* Collapsible Authorized Private-Link Credentials */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowPrivateLinkAuth((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF] hover:underline cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {showPrivateLinkAuth
                      ? 'Masquer les options de lien privé autorisé'
                      : 'Lien privé avec accès autorisé (token, Basic Auth, cookie, GitHub…)'}
                  </span>
                </button>

                {showPrivateLinkAuth && (
                  <div className="mt-3 p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#0E1113] border border-[#E6E5DF] dark:border-[#252D33] space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <label className="text-xs font-medium text-[#18181B] dark:text-[#F5F4EF]">
                        Méthode d’authentification autorisée
                      </label>
                      <select
                        value={privateAuthMode}
                        onChange={(e) =>
                          setPrivateAuthMode(e.target.value as PrivateLinkAuthMode)
                        }
                        className="px-3 py-1.5 text-xs bg-white dark:bg-[#151A1E] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg text-[#18181B] dark:text-[#F5F4EF]"
                      >
                        <option value="none">Aucune (lien public ou signé)</option>
                        <option value="github_oauth">Compte GitHub connecté (OAuth)</option>
                        <option value="bearer_token">Jeton Bearer / API Token / PAT GitHub</option>
                        <option value="basic_auth">Identifiant &amp; mot de passe (Basic Auth)</option>
                        <option value="cookie_header">Cookie de session autorisé</option>
                        <option value="custom_header">En-tête personnalisé (ex. X-API-Key)</option>
                      </select>
                    </div>

                    {privateAuthMode === 'bearer_token' && (
                      <input
                        type="password"
                        autoComplete="off"
                        value={privateAuthToken}
                        onChange={(e) => setPrivateAuthToken(e.target.value)}
                        placeholder="Jeton Bearer ou Personal Access Token"
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-[#151A1E] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg text-[#18181B] dark:text-[#F5F4EF] placeholder:text-[#9CA3AF]"
                      />
                    )}

                    {privateAuthMode === 'basic_auth' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          autoComplete="off"
                          value={privateAuthUser}
                          onChange={(e) => setPrivateAuthUser(e.target.value)}
                          placeholder="Nom d’utilisateur"
                          className="px-3 py-2 text-xs bg-white dark:bg-[#151A1E] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg text-[#18181B] dark:text-[#F5F4EF] placeholder:text-[#9CA3AF]"
                        />
                        <input
                          type="password"
                          autoComplete="off"
                          value={privateAuthPass}
                          onChange={(e) => setPrivateAuthPass(e.target.value)}
                          placeholder="Mot de passe"
                          className="px-3 py-2 text-xs bg-white dark:bg-[#151A1E] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg text-[#18181B] dark:text-[#F5F4EF] placeholder:text-[#9CA3AF]"
                        />
                      </div>
                    )}

                    {privateAuthMode === 'cookie_header' && (
                      <input
                        type="password"
                        autoComplete="off"
                        value={privateAuthCookie}
                        onChange={(e) => setPrivateAuthCookie(e.target.value)}
                        placeholder="session=abc123; autres=valeurs"
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-[#151A1E] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg text-[#18181B] dark:text-[#F5F4EF] placeholder:text-[#9CA3AF]"
                      />
                    )}

                    {privateAuthMode === 'custom_header' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          autoComplete="off"
                          value={privateAuthHeaderName}
                          onChange={(e) => setPrivateAuthHeaderName(e.target.value)}
                          placeholder="Nom (ex. X-API-Key)"
                          className="px-3 py-2 text-xs bg-white dark:bg-[#151A1E] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg text-[#18181B] dark:text-[#F5F4EF] placeholder:text-[#9CA3AF]"
                        />
                        <input
                          type="password"
                          autoComplete="off"
                          value={privateAuthHeaderValue}
                          onChange={(e) => setPrivateAuthHeaderValue(e.target.value)}
                          placeholder="Valeur secrète"
                          className="px-3 py-2 text-xs bg-white dark:bg-[#151A1E] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg text-[#18181B] dark:text-[#F5F4EF] placeholder:text-[#9CA3AF]"
                        />
                      </div>
                    )}

                    <p className="text-[11px] text-[#71717A] dark:text-[#9CA3AF] leading-relaxed">
                      Vos identifiants ne sont utilisés que pour ce lien exact (jamais transmis à un autre domaine ni enregistrés dans les journaux), effacés de ce formulaire après l’inventaire et oubliés côté serveur au bout d’une heure.
                    </p>
                  </div>
                )}
              </div>
            </form>

            {linkInventoryError && (
              <p
                role="alert"
                className="text-sm text-[#B91C1C] dark:text-[#FCA5A5]"
              >
                {linkInventoryError}
              </p>
            )}
          </div>

          {linkInventoryLoading && (
            <div className="p-5 bg-white dark:bg-[#151A1E] border border-[#E6E5DF] dark:border-[#252D33] rounded-xl space-y-3 animate-pulse">
              <div className="h-4 w-48 rounded bg-[#EAE9E2] dark:bg-[#232B31]" />
              <div className="h-6 w-2/3 rounded bg-[#EAE9E2] dark:bg-[#232B31]" />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                <div className="h-14 rounded-lg bg-[#F0EFE9] dark:bg-[#1D2429]" />
                <div className="h-14 rounded-lg bg-[#F0EFE9] dark:bg-[#1D2429]" />
                <div className="h-14 rounded-lg bg-[#F0EFE9] dark:bg-[#1D2429]" />
                <div className="h-14 rounded-lg bg-[#F0EFE9] dark:bg-[#1D2429]" />
              </div>
            </div>
          )}

          {!linkInventoryLoading && linkInventoryResult && (
            <LinkInventoryCard
              data={linkInventoryResult}
              cloning={linkCloning}
              cloneError={linkCloneError}
              clonedResult={linkCloneResult}
              onClone={handleCloneLinkFromInventory}
            />
          )}

          {linkCloneResult && (
            <LinkCloneResultCard
              data={linkCloneResult}
              onOpenInStudio={onOpenInStudio}
            />
          )}

          {!linkInventoryLoading && !linkInventoryResult && !linkInventoryError && (
            <div className="py-12 text-center border border-dashed border-[#DCDCD5] dark:border-[#2A3339] rounded-xl text-sm text-[#71717A] dark:text-[#9CA3AF]">
              Collez un lien public ci-dessus pour obtenir d’abord son inventaire complet, ou demandez directement à Sora dans la discussion.
            </div>
          )}
        </div>
      ) : mode === 'device' ? (
        <div className="mt-6">
          <DeviceInventoryPanel
            snapshot={activeDeviceInventory}
            onSnapshotChange={handleDeviceInventoryChange}
            onSendFilesToSora={onSendDeviceFilesToSora}
          />
        </div>
      ) : mode === 'academy' ? (
        <div className="mt-6">
          <EthicalHackingAcademyPanel onStartLesson={onStartAcademyLesson} />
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

          {mode === 'audit' && (
            <section className="mt-7 p-4 sm:p-5 rounded-xl border border-[#E6E5DF] dark:border-[#252D33] bg-white dark:bg-[#151A1E] space-y-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
                  <Server className="w-3.5 h-3.5 shrink-0" />
                  <span>Scan passif — IP, domaine, ports &amp; services</span>
                </div>
                <p className="text-xs sm:text-sm text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
                  Collecte 100&nbsp;% passive (DNS, DNS inverse, RDAP, index public d’exposition et posture web — zéro sonde intrusive) pour identifier les failles de votre enceinte et générer un rapport téléchargeable en <strong>PDF</strong>, <strong>Word (.docx)</strong> et <strong>PowerPoint (.pptx)</strong>.
                </p>
              </div>

              <form onSubmit={handlePassivePerimeterScan} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={passiveTarget}
                    onChange={(e) => setPassiveTarget(e.target.value)}
                    placeholder="IP publique ou domaine (ex. 93.184.216.34)"
                    className="min-h-[44px] sm:min-h-0 px-3.5 py-2 text-sm bg-[#FAF9F6] dark:bg-[#111519] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] placeholder:text-[#71717A] dark:placeholder:text-[#7E8790] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 dark:focus:ring-[#2DD4BF]/30"
                  />
                  <input
                    type="text"
                    value={passivePortsInput}
                    onChange={(e) => setPassivePortsInput(e.target.value)}
                    placeholder="Ports/services déclarés (ex. 22:SSH, 443:HTTPS)"
                    className="min-h-[44px] sm:min-h-0 px-3.5 py-2 text-sm bg-[#FAF9F6] dark:bg-[#111519] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] placeholder:text-[#71717A] dark:placeholder:text-[#7E8790] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 dark:focus:ring-[#2DD4BF]/30"
                  />
                </div>

                <label className="flex items-start gap-2.5 text-xs sm:text-sm text-[#3F3F46] dark:text-[#CBD5E1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={passiveAuthorized}
                    onChange={(e) => setPassiveAuthorized(e.target.checked)}
                    className="mt-1 rounded border-[#D4D4CE] dark:border-[#3A444C] text-[#0F766E] focus:ring-[#0F766E]"
                  />
                  <span>
                    Je confirme être propriétaire de cette enceinte (IP / domaine) ou disposer d’une autorisation écrite explicite (Loi n° 2008-11 au Sénégal).
                  </span>
                </label>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={passiveLoading}
                    className="min-h-[44px] sm:min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {passiveLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="w-4 h-4" />
                    )}
                    <span>
                      {passiveLoading
                        ? 'Collecte passive & génération...'
                        : 'Scanner & générer PDF / Word'}
                    </span>
                  </button>
                  <span className="text-[11px] text-[#71717A] dark:text-[#9CA3AF]">
                    Aucun paquet actif envoyé · Adresses publiques uniquement
                  </span>
                </div>

                {passiveError && (
                  <p
                    className="text-sm text-[#B91C1C] dark:text-[#FCA5A5]"
                    role="alert"
                  >
                    {passiveError}
                  </p>
                )}
              </form>

              {passiveReport && (
                <SecurityAuditReportCard report={passiveReport} />
              )}
            </section>
          )}

          {mode === 'audit' && (
            <section className="mt-7 p-4 sm:p-5 rounded-xl border border-[#E6E5DF] dark:border-[#252D33] bg-white dark:bg-[#151A1E] space-y-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
                  <Network className="w-3.5 h-3.5 shrink-0" />
                  <span>Cartographie d’actifs &amp; graphe relationnel</span>
                </div>
                <p className="text-xs sm:text-sm text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
                  Cartographiez passivement un <strong>domaine ou une IP publique</strong> (DNS, logs CT, PTR, RDAP, index public d’exposition et posture web) ou importez <strong>hors-ligne</strong> un export Nmap XML / grepable / JSON / CSV de votre <strong>réseau ou domaine privé</strong> — zéro sonde active émise depuis le serveur.
                </p>
              </div>

              <div className="inline-flex p-1 bg-[#EFEFE9] dark:bg-[#111519] rounded-lg gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setCartoMode('passive_public');
                    setCartoError(null);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    cartoMode === 'passive_public'
                      ? 'bg-white dark:bg-[#232B31] text-[#18181B] dark:text-white shadow-xs'
                      : 'text-[#52525B] dark:text-[#9CA3AF]'
                  }`}
                >
                  Domaine / IP publique (passif)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCartoMode('offline_private_import');
                    setCartoError(null);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    cartoMode === 'offline_private_import'
                      ? 'bg-white dark:bg-[#232B31] text-[#18181B] dark:text-white shadow-xs'
                      : 'text-[#52525B] dark:text-[#9CA3AF]'
                  }`}
                >
                  Périmètre privé (import hors-ligne)
                </button>
              </div>

              <form onSubmit={handleRunCartography} className="space-y-3">
                <input
                  type="text"
                  value={cartoTarget}
                  onChange={(e) => setCartoTarget(e.target.value)}
                  placeholder={
                    cartoMode === 'passive_public'
                      ? 'Domaine ou IP publique (ex. example.org ou 93.184.216.34)'
                      : 'Libellé du périmètre privé (ex. LAN bureau / domaine.local)'
                  }
                  className="w-full min-h-[44px] sm:min-h-0 px-3.5 py-2 text-sm bg-[#FAF9F6] dark:bg-[#111519] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] placeholder:text-[#71717A] dark:placeholder:text-[#7E8790] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 dark:focus:ring-[#2DD4BF]/30"
                />

                {cartoMode === 'offline_private_import' && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-[#52525B] dark:text-[#A1A8B0]">
                        Collez votre export Nmap XML (<code>-oX</code>), grepable (<code>-oG</code>), JSON ou des lignes <code>ip:port:service</code> :
                      </span>
                      <input
                        ref={cartoFileInputRef}
                        type="file"
                        accept=".xml,.gnmap,.nmap,.json,.csv,.txt"
                        className="hidden"
                        onChange={(e) =>
                          void handleCartoFileSelected(e.target.files?.[0])
                        }
                      />
                      <button
                        type="button"
                        onClick={() => cartoFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DCDCD5] dark:border-[#2A3339] bg-[#FAF9F6] dark:bg-[#111519] text-[#18181B] dark:text-[#F1F0EA] hover:border-[#0F766E] cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                        <span>Importer un fichier</span>
                      </button>
                    </div>
                    <textarea
                      value={cartoRawImport}
                      onChange={(e) => setCartoRawImport(e.target.value)}
                      rows={5}
                      placeholder={
                        'Exemples :\n192.168.1.10:22:ssh\n192.168.1.10:445:smb\n10.0.0.5:5432:postgresql\n(ou collez directement un fichier XML Nmap complet)'
                      }
                      className="w-full px-3.5 py-2.5 text-xs font-mono bg-[#FAF9F6] dark:bg-[#111519] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] placeholder:text-[#71717A] dark:placeholder:text-[#7E8790] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 dark:focus:ring-[#2DD4BF]/30"
                    />
                  </div>
                )}

                <label className="flex items-start gap-2.5 text-xs sm:text-sm text-[#3F3F46] dark:text-[#CBD5E1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cartoAuthorized}
                    onChange={(e) => setCartoAuthorized(e.target.checked)}
                    className="mt-1 rounded border-[#D4D4CE] dark:border-[#3A444C] text-[#0F766E] focus:ring-[#0F766E]"
                  />
                  <span>
                    Je confirme être propriétaire de ce périmètre ou disposer d’une autorisation écrite explicite (Loi n° 2008-11 au Sénégal).
                  </span>
                </label>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={cartoLoading}
                    className="min-h-[44px] sm:min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {cartoLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Network className="w-4 h-4" />
                    )}
                    <span>
                      {cartoLoading
                        ? 'Cartographie en cours...'
                        : cartoMode === 'offline_private_import'
                        ? 'Analyser hors-ligne & cartographier'
                        : 'Cartographier passivement'}
                    </span>
                  </button>
                  <span className="text-[11px] text-[#71717A] dark:text-[#9CA3AF]">
                    {cartoMode === 'offline_private_import'
                      ? 'Analyse 100 % locale · Aucun paquet envoyé vers le réseau privé'
                      : 'Sources publiques passives uniquement · Exports PDF/Word/PPT/JSON'}
                  </span>
                </div>

                {cartoError && (
                  <p
                    className="text-sm text-[#B91C1C] dark:text-[#FCA5A5]"
                    role="alert"
                  >
                    {cartoError}
                  </p>
                )}
              </form>

              {cartoResult && <AssetCartographyCard data={cartoResult} />}
            </section>
          )}

          {mode === 'audit' && (
            <section className="mt-7 p-4 sm:p-5 rounded-xl border border-[#E6E5DF] dark:border-[#252D33] bg-white dark:bg-[#151A1E] space-y-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                  <span>Analyse de vulnérabilités (Nessus / OpenVAS / NVD / EPSS / KEV)</span>
                </div>
                <p className="text-xs sm:text-sm text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
                  Importez <strong>hors-ligne</strong> un rapport <strong>.nessus</strong>, <strong>OpenVAS / GVM (.xml)</strong>, une liste de <strong>CVE</strong> ou un <code>package.json</code> (ou évaluez passivement un domaine public). Corrélation automatique avec <strong>NIST NVD 2.0</strong>, <strong>FIRST EPSS</strong> et <strong>CISA KEV</strong>, priorisation <strong>P0–P3</strong> et exports <strong>PDF, Word, PPTX, CSV et JSON</strong> — zéro sonde active.
                </p>
              </div>

              <div className="flex flex-wrap p-1 bg-[#EFEFE9] dark:bg-[#111519] rounded-lg gap-1 w-fit">
                {[
                  { id: 'nessus_import' as const, label: 'Nessus (.nessus)' },
                  { id: 'openvas_import' as const, label: 'OpenVAS (.xml)' },
                  { id: 'cve_list_or_sbom' as const, label: 'CVE / SBOM' },
                  { id: 'passive_public' as const, label: 'Passif public' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setVulnMode(opt.id);
                      setVulnError(null);
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      vulnMode === opt.id
                        ? 'bg-white dark:bg-[#232B31] text-[#18181B] dark:text-white shadow-xs'
                        : 'text-[#52525B] dark:text-[#9CA3AF]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleRunVulnAssessment} className="space-y-3">
                <input
                  type="text"
                  value={vulnTarget}
                  onChange={(e) => setVulnTarget(e.target.value)}
                  placeholder={
                    vulnMode === 'passive_public'
                      ? 'Domaine ou IP publique (ex. example.org)'
                      : 'Libellé du périmètre (ex. Audit trimestriel Serveurs LAN)'
                  }
                  className="w-full min-h-[44px] sm:min-h-0 px-3.5 py-2 text-sm bg-[#FAF9F6] dark:bg-[#111519] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] placeholder:text-[#71717A] dark:placeholder:text-[#7E8790] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 dark:focus:ring-[#2DD4BF]/30"
                />

                {vulnMode !== 'passive_public' && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-[#52525B] dark:text-[#A1A8B0]">
                        {vulnMode === 'nessus_import'
                          ? 'Importez ou collez votre export .nessus XML :'
                          : vulnMode === 'openvas_import'
                          ? 'Importez ou collez votre rapport OpenVAS / GVM XML :'
                          : 'Collez des CVE (ex. CVE-2024-3094), un package.json ou des lignes ip:port:service :'}
                      </span>
                      <input
                        ref={vulnFileInputRef}
                        type="file"
                        accept=".nessus,.xml,.json,.csv,.txt"
                        className="hidden"
                        onChange={(e) =>
                          void handleVulnFileSelected(e.target.files?.[0])
                        }
                      />
                      <button
                        type="button"
                        onClick={() => vulnFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DCDCD5] dark:border-[#2A3339] bg-[#FAF9F6] dark:bg-[#111519] text-[#18181B] dark:text-[#F1F0EA] hover:border-[#0F766E] cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                        <span>Importer un rapport</span>
                      </button>
                    </div>
                    <textarea
                      value={vulnRawImport}
                      onChange={(e) => setVulnRawImport(e.target.value)}
                      rows={5}
                      placeholder={
                        vulnMode === 'cve_list_or_sbom'
                          ? 'Ex. :\nCVE-2024-3094\nCVE-2021-44228\n(ou collez votre package.json)'
                          : 'Collez ici le contenu XML exporté depuis Nessus ou OpenVAS/GVM...'
                      }
                      className="w-full px-3.5 py-2.5 text-xs font-mono bg-[#FAF9F6] dark:bg-[#111519] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] placeholder:text-[#71717A] dark:placeholder:text-[#7E8790] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 dark:focus:ring-[#2DD4BF]/30"
                    />
                  </div>
                )}

                <label className="flex items-start gap-2.5 text-xs sm:text-sm text-[#3F3F46] dark:text-[#CBD5E1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={vulnAuthorized}
                    onChange={(e) => setVulnAuthorized(e.target.checked)}
                    className="mt-1 rounded border-[#D4D4CE] dark:border-[#3A444C] text-[#0F766E] focus:ring-[#0F766E]"
                  />
                  <span>
                    Je confirme être propriétaire de ce périmètre ou disposer d’une autorisation écrite explicite (Loi n° 2008-11 au Sénégal).
                  </span>
                </label>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={vulnLoading}
                    className="min-h-[44px] sm:min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {vulnLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ShieldAlert className="w-4 h-4" />
                    )}
                    <span>
                      {vulnLoading
                        ? 'Corrélation NVD / EPSS / KEV...'
                        : 'Analyser & prioriser (P0–P3)'}
                    </span>
                  </button>
                  <span className="text-[11px] text-[#71717A] dark:text-[#9CA3AF]">
                    Enrichissement défensif · Aucun plugin actif exécuté
                  </span>
                </div>

                {vulnError && (
                  <p
                    className="text-sm text-[#B91C1C] dark:text-[#FCA5A5]"
                    role="alert"
                  >
                    {vulnError}
                  </p>
                )}
              </form>

              {vulnResult && <VulnerabilityAssessmentCard data={vulnResult} />}
            </section>
          )}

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
