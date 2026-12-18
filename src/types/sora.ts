export type CommunicationMode = 'text' | 'voice' | 'mixed';

export type MemoryCategory =
  | 'preferences'
  | 'projects'
  | 'topics'
  | 'decisions'
  | 'notes';

export interface MemoryItem {
  id: string;
  category: MemoryCategory;
  content: string;
  updatedAt: number;
  source: 'user' | 'sora';
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export type SocialPlatform =
  | 'facebook'
  | 'instagram'
  | 'tiktok'
  | 'snapchat'
  | 'video_web'
  | 'photo_web';

export interface SocialMediaResult {
  id: string;
  platform: SocialPlatform;
  kind: 'video' | 'photo' | 'post' | 'profile';
  title: string;
  url: string;
  embedUrl?: string;
  thumbnailUrl?: string;
  author?: string;
  description?: string;
  durationSeconds?: number;
  aspectRatio?: number;
  verifiedSource?: boolean;
}

export interface OsintFinding {
  id: string;
  target: string;
  kind: 'domain' | 'email' | 'rdap' | 'web' | 'audit';
  summary: string;
  details: Record<string, string | string[] | boolean>;
  timestamp: number;
  sources?: GroundingSource[];
}

export type SharedItemKind =
  | 'image'
  | 'video'
  | 'presentation'
  | 'illustration'
  | 'research'
  | 'document'
  | 'archive';

export type PresentationFormat = 'pdf' | 'docx' | 'pptx';

export interface PresentationSlide {
  title: string;
  bullets: string[];
  highlight?: string;
  speakerNotes?: string;
}

export interface ResearchLinkItem {
  title: string;
  url: string;
  note?: string;
}

export interface SharedResource {
  id: string;
  slug: string;
  kind: SharedItemKind;
  title: string;
  subtitle?: string;
  summary?: string;
  fileExtension?: string;
  entryCount?: number;
  entriesPreview?: string[];
  links?: ResearchLinkItem[];
  linkCount?: number;
  mimeType: string;
  sizeBytes: number;
  publicUrl: string;
  rawUrl: string;
  formats?: PresentationFormat[];
  slideCount?: number;
  isPublic: boolean;
  createdBy: 'user' | 'sora';
  createdAt: number;
  updatedAt: number;
}

export type ManagedAppLinkKind = 'external' | 'route' | 'studio';

export interface ManagedAppLink {
  id: string;
  slug: string;
  label: string;
  targetUrl: string;
  publicUrl: string;
  kind: ManagedAppLinkKind;
  enabled: boolean;
  disabledReason?: string;
  disabledAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface UnifiedAppLinkItem {
  id: string;
  source: 'managed' | 'share' | 'studio';
  slug: string;
  label: string;
  publicUrl: string;
  targetUrl: string;
  enabled: boolean;
  disabledReason?: string;
  kindLabel: string;
  updatedAt: number;
}

export interface ChatAttachment {
  id: string;
  shareId: string;
  slug: string;
  kind: 'image' | 'video' | 'document' | 'archive';
  title: string;
  mimeType: string;
  fileExtension?: string;
  summary?: string;
  publicUrl: string;
  rawUrl: string;
}

export interface PanelistIntervention {
  id: string;
  role: string;
  title: string;
  thesis: string;
  keyPoints: string[];
  debateTension?: string;
}

export interface PanelResourceItem {
  title: string;
  url: string;
  source: string;
  kind: 'article' | 'reference' | 'video' | 'document';
  publishedAt?: string;
  excerpt?: string;
}

export interface PanelBriefing {
  id: string;
  topic: string;
  subtitle?: string;
  problematic: string;
  createdAt: number;
  dateLabel: string;
  contextSummary: string;
  panelists: PanelistIntervention[];
  keyTakeaways: string[];
  debateQuestions: string[];
  resources: PanelResourceItem[];
  dossierShare?: SharedResource;
}

export interface PrototypeScreen {
  id: string;
  title: string;
  subtitle: string;
  screenType:
    | 'desktop-dashboard'
    | 'desktop-landing'
    | 'desktop-workspace'
    | 'mobile-flow'
    | 'architecture-diagram';
  viewportLabel: string;
  annotations: string[];
  svgContent: string;
  fileName: string;
  createdAt: number;
}

export interface CodeProjectFile {
  path: string;
  language: string;
  description?: string;
  content: string;
  sizeBytes: number;
}

export interface GitHubDeploymentInfo {
  owner: string;
  repoName: string;
  repoUrl: string;
  branch: string;
  commitSha: string;
  isPrivate: boolean;
  pagesUrl?: string;
  deployedAt: number;
}

export interface CodeProject {
  id: string;
  name: string;
  slug: string;
  description: string;
  prompt: string;
  primaryLanguage: string;
  languages: string[];
  framework: string;
  architectureSummary: string;
  setupCommands: string[];
  runCommands: string[];
  files: CodeProjectFile[];
  prototypes: PrototypeScreen[];
  totalFiles: number;
  totalBytes: number;
  zipUrl: string;
  githubDeployment?: GitHubDeploymentInfo;
  clonedFrom?: {
    sourceKind:
      | 'github'
      | 'workspace'
      | 'studio'
      | 'share'
      | 'zip-url'
      | 'local-folder';
    sourcePath: string;
    clonedAt: number;
  };
  createdAt: number;
  updatedAt: number;
}

export interface GitHubAccountStatus {
  configured: boolean;
  connected: boolean;
  callbackUrl: string;
  user: {
    login: string;
    name: string | null;
    avatarUrl: string | null;
    htmlUrl: string;
  } | null;
}

export interface GitHubRepoSummary {
  name: string;
  fullName: string;
  description: string | null;
  language: string | null;
  isPrivate: boolean;
  isFork: boolean;
  stars: number;
  defaultBranch: string;
  updatedAt: string | null;
  htmlUrl: string;
}

export type GmailPlatformSignalType =
  | 'Inscription / Vérification'
  | 'Connexion / Sécurité'
  | 'OAuth / Application'
  | 'Facturation / Abonnement'
  | 'Service / Espace';

export interface GmailPlatformEntry {
  serviceName: string;
  domain: string;
  signalType: GmailPlatformSignalType;
  emailCount: number;
  firstSeenAt?: number;
  lastSeenAt?: number;
  sampleSubject?: string;
}

export type EmailProviderKind = 'gmail' | 'imap' | 'microsoft' | 'archive' | 'jmap';

export interface ExternalMailSessionInfo {
  sessionId: string;
  email: string;
  providerLabel: string;
  authMethod?: 'imap' | 'microsoft_oauth' | 'archive' | 'jmap_token';
  imapHost: string;
  imapPort: number;
  connectedAt: number;
  messagesTotal?: number;
  unreadTotal?: number;
}

export interface EmailPublicFootprintSignal {
  source: string;
  label: string;
  url?: string;
  details?: string;
}

export interface EmailPublicFootprintResult {
  email: string;
  domain: string;
  providerLabel: string;
  mxHosts: string[];
  gravatar?: {
    displayName?: string;
    profileUrl?: string;
    accounts: Array<{ shortname: string; url?: string; display?: string }>;
  };
  githubAccounts: Array<{ login: string; htmlUrl: string }>;
  openPgpKeyFound: boolean;
  openPgpLookupUrl?: string;
  signals: EmailPublicFootprintSignal[];
  generatedAt: number;
}

export interface GmailPlatformInventoryResult {
  requestedEmail: string;
  verifiedEmail: string;
  providerKind?: EmailProviderKind;
  providerLabel?: string;
  scannedMessagesCount: number;
  totalMessagesInAccount: number;
  platforms: GmailPlatformEntry[];
  generatedAt: number;
}

export interface GmailInboxMessageSummary {
  id: string;
  threadId: string;
  fromName: string;
  fromEmail: string;
  subject: string;
  snippet: string;
  bodyPreview?: string;
  date: string;
  timestamp: number;
  unread: boolean;
  labels: string[];
  categoryLabel: string;
  hasAttachments: boolean;
  attachmentCount: number;
}

export interface GmailInboxInventoryResult {
  verifiedEmail: string;
  providerKind?: EmailProviderKind;
  providerLabel?: string;
  query?: string;
  totalInboxMessages: number;
  unreadInboxMessages: number;
  scannedCount: number;
  messages: GmailInboxMessageSummary[];
  nextPageToken?: string;
  generatedAt: number;
}

export interface GmailAuthPrompt {
  reason: 'not_signed_in' | 'account_mismatch' | 'token_expired';
  requestedEmail?: string;
  connectedEmail?: string;
  message: string;
  pendingAction: 'platforms' | 'inbox';
  pendingQuery?: string;
  providerKind?: EmailProviderKind;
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
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'sora';
  text: string;
  timestamp: number;
  mode: CommunicationMode;
  sources?: GroundingSource[];
  searchQueries?: string[];
  isSearchingWeb?: boolean;
  socialResults?: SocialMediaResult[];
  osintFindings?: OsintFinding[];
  attachments?: ChatAttachment[];
  sharedResources?: SharedResource[];
  appLinks?: UnifiedAppLinkItem[];
  panelBriefing?: PanelBriefing;
  codeProject?: CodeProject;
  codeProjects?: CodeProject[];
  prototypeScreens?: PrototypeScreen[];
  gmailPlatforms?: GmailPlatformInventoryResult;
  gmailInbox?: GmailInboxInventoryResult;
  gmailAuthPrompt?: GmailAuthPrompt;
  emailPublicFootprint?: EmailPublicFootprintResult;
  isStreaming?: boolean;
  isTranscript?: boolean;
}

export interface MemoryMutationEvent {
  action: 'save' | 'update' | 'delete';
  id?: string;
  category?: MemoryCategory;
  content?: string;
}

export interface VoiceOption {
  id: string;
  label: string;
  description: string;
}

export const MEMORY_CATEGORY_LABELS: Record<MemoryCategory, string> = {
  preferences: 'Préférences de communication',
  projects: 'Projets en cours',
  topics: 'Sujets abordés',
  decisions: 'Décisions prises',
  notes: 'Informations à retrouver',
};

export const CALM_SORA_VOICE_ID = 'fr-fr-csagent-3';

export const CURATED_FEMALE_VOICES: VoiceOption[] = [
  {
    id: 'fr-fr-csagent-3',
    label: 'Sora · Voix humaine apaisée',
    description: 'Voix humaine féminine française, naturelle, calme et apaisée',
  },
];
