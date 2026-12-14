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
  kind: 'domain' | 'email' | 'rdap' | 'web';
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
  | 'research';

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

export interface ChatAttachment {
  id: string;
  shareId: string;
  slug: string;
  kind: 'image' | 'video';
  title: string;
  mimeType: string;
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
  panelBriefing?: PanelBriefing;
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

export const CURATED_FEMALE_VOICES: VoiceOption[] = [
  {
    id: 'Aoede',
    label: 'Aoede',
    description: 'Posée, chaleureuse, digne et expressive',
  },
  {
    id: 'Leda',
    label: 'Leda',
    description: 'Calme, distinguée, cultivée et sereine',
  },
  {
    id: 'Kore',
    label: 'Kore',
    description: 'Claire, douce, mesurée et naturelle',
  },
  {
    id: 'Zephyr',
    label: 'Zephyr',
    description: 'Fluide, lumineuse et bienveillante',
  },
];
