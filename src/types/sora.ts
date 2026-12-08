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

export interface OsintFinding {
  id: string;
  target: string;
  kind: 'domain' | 'email' | 'rdap' | 'web';
  summary: string;
  details: Record<string, string | string[] | boolean>;
  timestamp: number;
  sources?: GroundingSource[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'sora';
  text: string;
  timestamp: number;
  mode: CommunicationMode;
  sources?: GroundingSource[];
  osintFindings?: OsintFinding[];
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
    description: 'Chaleureuse, posée et expressive',
  },
  {
    id: 'Kore',
    label: 'Kore',
    description: 'Claire, douce et naturelle',
  },
  {
    id: 'Zephyr',
    label: 'Zephyr',
    description: 'Fluide, lumineuse et spontanée',
  },
  {
    id: 'Leda',
    label: 'Leda',
    description: 'Posée, cultivée et attentive',
  },
];
