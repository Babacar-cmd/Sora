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
  kind: 'domain' | 'email' | 'rdap' | 'web' | 'audit' | 'phone';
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

export interface PhonePublicMention {
  title: string;
  url: string;
  source: string;
  publishedAt?: string;
  snippet?: string;
}

export interface PhoneNumberAnalysisResult {
  rawInput: string;
  e164: string;
  internationalFormat: string;
  nationalFormat: string;
  rfc3966Uri: string;
  countryCode?: string;
  countryName?: string;
  callingCode: string;
  numberType: string;
  isValid: boolean;
  isPossible: boolean;
  timezoneHint: string;
  publicMentions: PhonePublicMention[];
  generatedAt: number;
  note: string;
}

export interface PhoneBackupSessionInfo {
  sessionId: string;
  sourceKind: 'backup_file' | 'twilio_voip';
  label: string;
  phoneNumber?: string;
  smsCount: number;
  callCount: number;
  missedCallCount: number;
  connectedAt: number;
}

export interface PhoneSmsEntry {
  id: string;
  direction: 'incoming' | 'outgoing' | 'unknown';
  address: string;
  contactName?: string;
  body: string;
  timestamp: number;
  dateIso: string;
  read?: boolean;
}

export interface PhoneCallEntry {
  id: string;
  callType: 'missed' | 'incoming' | 'outgoing' | 'rejected' | 'voicemail' | 'unknown';
  number: string;
  contactName?: string;
  durationSeconds: number;
  timestamp: number;
  dateIso: string;
}

export interface PhoneContactActivitySummary {
  number: string;
  contactName?: string;
  smsCount: number;
  callCount: number;
  missedCount: number;
  lastActivityAt: number;
}

export interface PhoneActivityReport {
  sessionId: string;
  sourceKind: 'backup_file' | 'twilio_voip';
  sourceLabel: string;
  targetFilter?: string;
  totalSmsCount: number;
  totalCallCount: number;
  missedCallsCount: number;
  incomingCallsCount: number;
  outgoingCallsCount: number;
  rejectedOrVoicemailCount: number;
  topContacts: PhoneContactActivitySummary[];
  recentSms: PhoneSmsEntry[];
  recentCalls: PhoneCallEntry[];
  generatedAt: number;
}

export interface PhoneInspectionPrompt {
  reason: 'no_authorized_log_source';
  phoneNumber?: string;
  message: string;
  publicAnalysis?: PhoneNumberAnalysisResult;
}

export type LinkResourceCategory =
  | 'page'
  | 'document'
  | 'image'
  | 'media'
  | 'stylesheet'
  | 'script'
  | 'archive'
  | 'code'
  | 'link';

export type LinkSourceKind =
  | 'webpage'
  | 'direct_file'
  | 'zip_archive'
  | 'github_repo';

export type PrivateLinkAuthMode =
  | 'none'
  | 'github_oauth'
  | 'bearer_token'
  | 'basic_auth'
  | 'cookie_header'
  | 'custom_header';

export interface PhoneLocationCoordinates {
  lat: number;
  lng: number;
  accuracyMeters: number;
  altitudeMeters?: number | null;
  headingDeg?: number | null;
  speedMps?: number | null;
  capturedAt: number;
}

export interface PhoneLocationShare {
  id: string;
  slug: string;
  shareUrl: string;
  targetPhone?: string;
  label: string;
  status: 'pending' | 'shared' | 'expired';
  coordinates?: PhoneLocationCoordinates;
  createdAt: number;
  expiresAt: number;
  sharedAt?: number;
}

export interface LinkInventoryItem {
  id: string;
  label: string;
  url: string;
  category: LinkResourceCategory;
  mimeType?: string;
  sizeBytes?: number;
  selectedByDefault: boolean;
  note?: string;
}

export interface LinkInventoryResult {
  inventoryId: string;
  url: string;
  finalUrl: string;
  hostname: string;
  sourceKind: LinkSourceKind;
  title: string;
  description?: string;
  language?: string;
  contentType: string;
  contentLengthBytes?: number;
  statusCode: number;
  textWordCount?: number;
  textPreview?: string;
  headings: Array<{ level: number; text: string }>;
  counts: {
    documents: number;
    images: number;
    media: number;
    stylesheets: number;
    scripts: number;
    archives: number;
    codeFiles: number;
    internalLinks: number;
    externalLinks: number;
  };
  items: LinkInventoryItem[];
  internalLinksSample: Array<{ label: string; url: string }>;
  externalLinksSample: Array<{ label: string; url: string }>;
  isPrivateAuthenticated?: boolean;
  authMode?: PrivateLinkAuthMode;
  requiresConfirmationNotice: string;
  createdAt: number;
  expiresAt: number;
}

export interface LinkCloneResult {
  inventoryId: string;
  sourceUrl: string;
  sourceKind: LinkSourceKind;
  title: string;
  clonedCount: number;
  skippedCount: number;
  totalBytes: number;
  clonedFiles: Array<{ path: string; category: LinkResourceCategory; sizeBytes: number }>;
  skippedItems: Array<{ label: string; url: string; reason: string }>;
  share: SharedResource;
  codeProject?: CodeProject;
  completedAt: number;
}

export type DeviceFileCategory =
  | 'document'
  | 'image'
  | 'media'
  | 'code'
  | 'data'
  | 'archive'
  | 'other';

export interface DeviceEnvironmentSummary {
  platformLabel: string;
  browserLabel: string;
  language: string;
  timezone: string;
  screenResolution: string;
  devicePixelRatio: number;
  cpuCores?: number;
  memoryGb?: number;
  online: boolean;
  storageUsageBytes?: number;
  storageQuotaBytes?: number;
  batteryLevelPct?: number;
  batteryCharging?: boolean;
  supportsDirectoryPicker: boolean;
  collectedAt: number;
}

export interface DeviceInventoryEntry {
  id: string;
  name: string;
  relativePath: string;
  folderPath: string;
  extension: string;
  category: DeviceFileCategory;
  mimeType: string;
  sizeBytes: number;
  lastModified: number;
}

export interface DeviceInventorySnapshot {
  id: string;
  rootLabel: string;
  sourceMethod: 'directory_picker' | 'webkitdirectory' | 'file_picker';
  totalFiles: number;
  totalFolders: number;
  totalBytes: number;
  truncatedCount: number;
  categoryCounts: Record<DeviceFileCategory, number>;
  categoryBytes: Record<DeviceFileCategory, number>;
  entries: DeviceInventoryEntry[];
  largestEntries: DeviceInventoryEntry[];
  recentEntries: DeviceInventoryEntry[];
  createdAt: number;
}

export interface DeviceInventoryPrompt {
  purpose?: string;
  suggestedQuery?: string;
  suggestedCategory?: DeviceFileCategory;
  message: string;
}

export type EthicalHackingTrack =
  | 'fundamentals'
  | 'recon_osint'
  | 'web_owasp'
  | 'api_auth'
  | 'network_defense'
  | 'cloud_devsecops'
  | 'crypto_privacy'
  | 'pentest_methodology'
  | 'incident_response';

export type EthicalHackingDifficulty =
  | 'debutant'
  | 'intermediaire'
  | 'avance';

export interface EthicalHackingConcept {
  title: string;
  explanation: string;
  defenseTip: string;
}

export interface EthicalHackingCodeComparison {
  label: string;
  language: string;
  vulnerableCode: string;
  secureCode: string;
  whyItMatters: string;
}

export interface EthicalHackingLabExercise {
  title: string;
  environment: string;
  steps: string[];
  expectedOutcome: string;
  recommendedPlatforms: Array<{ name: string; url: string }>;
}

export interface EthicalHackingQuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface EthicalHackingLesson {
  id: string;
  slug: string;
  title: string;
  track: EthicalHackingTrack;
  trackLabel: string;
  difficulty: EthicalHackingDifficulty;
  difficultyLabel: string;
  durationMinutes: number;
  summary: string;
  learningObjectives: string[];
  legalFramework: string;
  keyConcepts: EthicalHackingConcept[];
  vulnerableVsSecure?: EthicalHackingCodeComparison;
  safeLabExercise: EthicalHackingLabExercise;
  quiz: EthicalHackingQuizQuestion[];
  nextTopicSuggestions: string[];
  createdAt: number;
}

export type SecurityAuditSeverity =
  | 'critique'
  | 'élevée'
  | 'moyenne'
  | 'faible';

export type StrideCategory = 'S' | 'T' | 'R' | 'I' | 'D' | 'E';

export type SecurityAuditType =
  | 'web_passive'
  | 'code_review'
  | 'stride_threat_model'
  | 'active_methodology'
  | 'full_architecture';

export interface SecurityAuditFindingItem {
  id: string;
  title: string;
  severity: SecurityAuditSeverity;
  cvssScore: number;
  cvssVector: string;
  impactScore: number;
  exploitabilityScore: number;
  owasp?: string;
  stride?: StrideCategory;
  strideLabel?: string;
  affectedComponent: string;
  businessImpact: string;
  rootCause: string;
  remediation: string;
  remediationPriority: 'P0' | 'P1' | 'P2' | 'P3';
  secureCodeFix?: {
    label: string;
    language: string;
    beforePattern?: string;
    afterCode: string;
  };
}

export interface StrideThreatScenario {
  category: StrideCategory;
  categoryLabel: string;
  targetAsset: string;
  threat: string;
  likelihood: 'faible' | 'moyenne' | 'élevée';
  mitigation: string;
}

export interface ActiveScanMethodologyPhase {
  phase: string;
  objective: string;
  authorizedScopeRule: string;
  safeguards: string[];
  expectedArtifacts: string[];
}

export interface SecurityAuditRemediationStep {
  priority: 'P0' | 'P1' | 'P2' | 'P3';
  horizon: string;
  action: string;
  findingRefs: string[];
}

export interface PassivePerimeterPortInfo {
  port: number;
  service: string;
  source: 'passive_index' | 'declared';
  exposureRisk: SecurityAuditSeverity;
  bannerOrNote?: string;
}

export interface PassivePerimeterTelemetry {
  targetType: 'ip' | 'domain';
  resolvedIps: string[];
  reverseHostnames: string[];
  organization?: string;
  country?: string;
  cidr?: string;
  observedPorts: PassivePerimeterPortInfo[];
  cves: string[];
  cpes: string[];
  tags: string[];
  passiveIndexStatus: 'ok' | 'no_data' | 'unavailable';
  webPostureScore?: number;
  webPostureGrade?: string;
  scannedAt: number;
}

export interface SecurityAuditReport {
  id: string;
  title: string;
  target: string;
  auditType: SecurityAuditType;
  auditTypeLabel: string;
  scope: string;
  legalBasis: string;
  executiveSummary: string;
  overallRiskLevel: SecurityAuditSeverity | 'faible';
  summaryBySeverity: Record<SecurityAuditSeverity, number>;
  findings: SecurityAuditFindingItem[];
  strideMatrix: StrideThreatScenario[];
  authorizedScanPlan: ActiveScanMethodologyPhase[];
  remediationRoadmap: SecurityAuditRemediationStep[];
  passiveTelemetry?: PassivePerimeterTelemetry;
  exportShare?: SharedResource;
  createdAt: number;
}

export type AssetNodeKind =
  | 'root'
  | 'subdomain'
  | 'ip'
  | 'hostname'
  | 'asn_org'
  | 'cidr'
  | 'dns_ns'
  | 'dns_mx'
  | 'service'
  | 'cve';

export type AssetNodeSource =
  | 'dns'
  | 'rdns'
  | 'ct_logs'
  | 'rdap'
  | 'passive_index'
  | 'nmap_import'
  | 'declared'
  | 'web_posture';

export interface AssetGraphNode {
  id: string;
  label: string;
  kind: AssetNodeKind;
  detail?: string;
  risk?: SecurityAuditSeverity;
  source: AssetNodeSource;
}

export interface AssetGraphEdge {
  id: string;
  from: string;
  to: string;
  relation: string;
}

export interface ImportedHostRecord {
  ip?: string;
  hostname?: string;
  osHint?: string;
  ports: Array<{
    port: number;
    protocol: 'tcp' | 'udp';
    service: string;
    product?: string;
    version?: string;
    state: 'open' | 'filtered' | 'closed';
  }>;
}

export interface AssetCartographyResult {
  id: string;
  mode: 'passive_public' | 'offline_private_import';
  target: string;
  title: string;
  summary: string;
  legalBasis: string;
  nodes: AssetGraphNode[];
  edges: AssetGraphEdge[];
  subdomains: string[];
  resolvedIps: string[];
  servicesCount: number;
  cves: string[];
  sourcesUsed: string[];
  createdAt: number;
  auditReport?: SecurityAuditReport;
  exportShare?: SharedResource;
}

export type VulnerabilityAssessmentMode =
  | 'nessus_import'
  | 'openvas_import'
  | 'cve_list_or_sbom'
  | 'passive_public';

export interface VulnerabilityFinding {
  id: string;
  pluginOrOid?: string;
  title: string;
  source: 'nessus' | 'openvas' | 'nvd_epss' | 'passive_index' | 'sbom' | 'web_posture';
  severity: SecurityAuditSeverity;
  priority: 'P0' | 'P1' | 'P2' | 'P3';
  slaLabel: string;
  riskScore: number;
  cvssScore: number;
  cvssVector: string;
  epssScore?: number;
  epssPercentile?: number;
  cisaKev: boolean;
  kevDueDate?: string;
  cves: string[];
  cwe?: string;
  owasp?: string;
  cisControl?: string;
  isoControl?: string;
  affectedAssets: string[];
  synopsis: string;
  solution: string;
  evidenceSnippet?: string;
}

export interface VulnerabilityComplianceSummary {
  framework: string;
  status: 'critique' | 'à_renforcer' | 'conforme';
  relatedCount: number;
  note: string;
}

export interface VulnerabilityAssessmentResult {
  id: string;
  mode: VulnerabilityAssessmentMode;
  target: string;
  title: string;
  summary: string;
  legalBasis: string;
  overallRiskLevel: SecurityAuditSeverity;
  globalExposureIndex: number;
  countsBySeverity: Record<SecurityAuditSeverity, number>;
  countsByPriority: Record<'P0' | 'P1' | 'P2' | 'P3', number>;
  kevCount: number;
  highEpssCount: number;
  uniqueCvesCount: number;
  affectedHostsCount: number;
  sourcesUsed: string[];
  findings: VulnerabilityFinding[];
  compliance: VulnerabilityComplianceSummary[];
  auditReport?: SecurityAuditReport;
  exportShare?: SharedResource;
  createdAt: number;
}

export type ThesisLevel = 'licence' | 'master';

export type ThesisCitationStyle = 'APA7' | 'ISO690' | 'IEEE' | 'Vancouver';

export interface ThesisChapter {
  id: string;
  number: string;
  title: string;
  objective: string;
  targetWords: number;
  sections: Array<{
    title: string;
    content: string;
    keyPoints?: string[];
  }>;
  methodologicalTip?: string;
}

export interface ThesisReference {
  id: string;
  authors: string;
  year: string;
  title: string;
  source: string;
  type: 'ouvrage' | 'article' | 'these' | 'rapport' | 'web' | 'norme';
  formatted: string;
  verificationNote?: string;
}

export interface ThesisDefenseQuestion {
  id: string;
  category: 'problématique' | 'méthodologie' | 'résultats' | 'limites' | 'perspectives';
  question: string;
  suggestedAnswer: string;
}

export interface AcademicThesisProject {
  id: string;
  level: ThesisLevel;
  levelLabel: string;
  title: string;
  subtitle?: string;
  discipline: string;
  topic: string;
  institution?: string;
  faculty?: string;
  authorName?: string;
  supervisorName?: string;
  academicYear?: string;
  citationStyle: ThesisCitationStyle;
  targetPagesRange: string;
  targetWordsRange: string;
  abstractFr: string;
  abstractEn?: string;
  keywords: string[];
  problematic: string;
  researchQuestions: string[];
  objectives: {
    general: string;
    specific: string[];
  };
  hypotheses: string[];
  methodology: {
    approach: string;
    tools: string[];
    sampleOrCorpus: string;
    analysisMethod: string;
  };
  chapters: ThesisChapter[];
  references: ThesisReference[];
  defenseQuestions: ThesisDefenseQuestion[];
  integrityNotice: string;
  estimatedWords: number;
  exportShare?: SharedResource;
  createdAt: number;
}

export type MusicStyle =
  | 'ballade'
  | 'soul'
  | 'rnb'
  | 'pop'
  | 'chanson_fr'
  | 'afrobeats'
  | 'mbalax'
  | 'jazz'
  | 'gospel'
  | 'acoustique'
  | 'reggae'
  | 'classique';

export interface MusicNoteEvent {
  note: string; // e.g. "C4", "F#4", "Bb4"
  midi: number;
  frequencyHz: number;
  startBeat: number;
  durationBeats: number;
  lyricCue?: string;
  dynamic?: 'pp' | 'p' | 'mp' | 'mf' | 'f';
  vibrato?: boolean;
}

export interface MusicChordMeasure {
  symbol: string; // e.g. "Am7", "Fmaj7", "G7"
  roman: string; // e.g. "vi7", "IVmaj7", "V7"
  notes: string[]; // e.g. ["A3", "C4", "E4", "G4"]
  midis: number[];
  bassMidi: number;
  durationBeats: number;
}

export interface MusicSection {
  id: string;
  name: string; // e.g. "Intro", "Couplet 1", "Refrain"
  mood: string;
  dynamic: 'pp' | 'p' | 'mp' | 'mf' | 'f';
  vocalLine: string; // original inspired line(s) for vocal interpretation
  chords: MusicChordMeasure[];
  melody: MusicNoteEvent[];
  expressionCue?: string;
}

export interface VocalTechniqueGuide {
  recommendedRange: string; // e.g. "Mezzo-soprano · La3 – Fa5"
  breathingTip: string;
  resonanceTip: string;
  phrasingTip: string;
  warmupExercises: string[];
}

export interface MusicPerformance {
  id: string;
  requestedTitle: string;
  requestedArtist: string;
  interpretationTitle: string;
  style: MusicStyle;
  styleLabel: string;
  key: string; // e.g. "C", "Am", "F#", "Bb"
  scale: string; // e.g. "mineur naturel", "majeur", "dorien"
  bpm: number;
  timeSignature: '4/4' | '3/4' | '6/8';
  mood: string;
  language: string;
  grooveDescription: string;
  harmonicAnalysis: string;
  structureSummary: string;
  totalBeats: number;
  estimatedDurationSec: number;
  sections: MusicSection[];
  vocalGuide: VocalTechniqueGuide;
  spokenLyricsScript: string;
  integrityNotice: string;
  createdAt: number;
}

export interface MeetAttendee {
  email: string;
  displayName?: string;
  responseStatus?: 'needsAction' | 'declined' | 'tentative' | 'accepted';
  organizer?: boolean;
  optional?: boolean;
}

export type MeetAccessType = 'OPEN' | 'TRUSTED' | 'RESTRICTED';

export interface MeetSpaceResult {
  name: string;
  meetingUri: string;
  meetingCode: string;
  accessType: MeetAccessType;
  participantMode: 'duet' | 'group';
  title: string;
  createdAt: number;
}

export interface MeetScheduledEvent {
  id: string;
  summary: string;
  description?: string;
  startIso: string;
  endIso: string;
  timeZone?: string;
  htmlLink?: string;
  meetingUri?: string;
  meetingCode?: string;
  organizerEmail?: string;
  attendees: MeetAttendee[];
  participantMode: 'duet' | 'group';
  status?: string;
}

export interface MeetScheduleDraft {
  summary: string;
  description?: string;
  startIso: string;
  endIso: string;
  timeZone: string;
  attendees: string[];
  participantMode: 'duet' | 'group';
}

export interface MeetAuthPrompt {
  reason: 'not_signed_in' | 'missing_scopes' | 'token_expired';
  message: string;
  pendingAction: 'create_instant_space' | 'schedule_meeting' | 'list_upcoming';
  pendingDraft?: MeetScheduleDraft;
  pendingTitle?: string;
  pendingParticipantMode?: 'duet' | 'group';
}

export interface MeetChatCardPayload {
  kind: 'space' | 'event' | 'events_list' | 'schedule_draft' | 'auth_prompt';
  space?: MeetSpaceResult;
  event?: MeetScheduledEvent;
  events?: MeetScheduledEvent[];
  draft?: MeetScheduleDraft;
  authPrompt?: MeetAuthPrompt;
  note?: string;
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
  phoneAnalysis?: PhoneNumberAnalysisResult;
  phoneActivity?: PhoneActivityReport;
  phoneAuthPrompt?: PhoneInspectionPrompt;
  phoneLocationShare?: PhoneLocationShare;
  deviceInventoryPrompt?: DeviceInventoryPrompt;
  linkInventory?: LinkInventoryResult;
  linkClone?: LinkCloneResult;
  ethicalHackingLesson?: EthicalHackingLesson;
  securityAuditReport?: SecurityAuditReport;
  assetCartography?: AssetCartographyResult;
  vulnerabilityAssessment?: VulnerabilityAssessmentResult;
  academicThesis?: AcademicThesisProject;
  musicPerformance?: MusicPerformance;
  meetCard?: MeetChatCardPayload;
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
