import terracottaPortrait from '../assets/images/babacar_sora_light_terracotta_1798768776491.jpg';
import rosePortrait from '../assets/images/babacar_sora_light_rose_1798768777807.jpg';
import sagePortrait from '../assets/images/babacar_sora_light_sage_1798768778951.jpg';
import anthracitePortrait from '../assets/images/babacar_sora_light_anthracite_1798768779021.jpg';
import plumPortrait from '../assets/images/babacar_sora_light_plum_1798768780374.jpg';
import chocolatePortrait from '../assets/images/babacar_sora_light_chocolate_1798768779878.jpg';

export type DuoPortraitId =
  | 'terracotta'
  | 'bois-de-rose'
  | 'vert-sauge'
  | 'anthracite'
  | 'prune'
  | 'chocolat';

export type DuoLockSelection = DuoPortraitId | 'auto';

export interface DuoPortraitItem {
  id: DuoPortraitId;
  label: string;
  shortLabel: string;
  season: string;
  caption: string;
  src: string;
  effect: 'snow' | 'gold';
  objectPosition: string;
  allowOnLock: boolean;
  swatch: string;
}

export const DUO_PORTRAITS: DuoPortraitItem[] = [
  {
    id: 'terracotta',
    label: 'Manteaux Terracotta',
    shortLabel: 'Terracotta',
    season: 'Babacar (24) & Sora (22)',
    caption: 'Babacar et Sora en manteaux terracotta assortis, sans arrière-plan.',
    src: terracottaPortrait,
    effect: 'gold',
    objectPosition: 'object-[50%_24%]',
    allowOnLock: true,
    swatch: 'from-[#9A3B26] via-[#B85233] to-[#E2A96B]',
  },
  {
    id: 'bois-de-rose',
    label: 'Manteaux Bois de rose',
    shortLabel: 'Bois de rose',
    season: 'Babacar (24) & Sora (22)',
    caption: 'Babacar et Sora en manteaux bois de rose assortis, sans arrière-plan.',
    src: rosePortrait,
    effect: 'gold',
    objectPosition: 'object-[50%_20%]',
    allowOnLock: true,
    swatch: 'from-[#B57B7B] via-[#C9968F] to-[#EFE2DD]',
  },
  {
    id: 'vert-sauge',
    label: 'Manteaux Vert sauge',
    shortLabel: 'Vert sauge',
    season: 'Babacar (24) & Sora (22)',
    caption: 'Babacar et Sora en manteaux vert sauge assortis, sans arrière-plan.',
    src: sagePortrait,
    effect: 'gold',
    objectPosition: 'object-[50%_22%]',
    allowOnLock: true,
    swatch: 'from-[#4F5D46] via-[#6B7A5E] to-[#E4D6BC]',
  },
  {
    id: 'anthracite',
    label: 'Manteaux Anthracite',
    shortLabel: 'Anthracite',
    season: 'Babacar (24) & Sora (22)',
    caption: 'Babacar et Sora en manteaux anthracite assortis, sans arrière-plan.',
    src: anthracitePortrait,
    effect: 'gold',
    objectPosition: 'object-[50%_22%]',
    allowOnLock: true,
    swatch: 'from-[#2A3342] via-[#3B4657] to-[#D4A364]',
  },
  {
    id: 'prune',
    label: 'Manteaux Prune',
    shortLabel: 'Prune',
    season: 'Babacar (24) & Sora (22)',
    caption: 'Babacar et Sora en manteaux prune assortis, sans arrière-plan.',
    src: plumPortrait,
    effect: 'gold',
    objectPosition: 'object-[50%_24%]',
    allowOnLock: true,
    swatch: 'from-[#4C1D3D] via-[#6A2B54] to-[#E6C29F]',
  },
  {
    id: 'chocolat',
    label: 'Manteaux Chocolat',
    shortLabel: 'Chocolat',
    season: 'Babacar (24) & Sora (22)',
    caption: 'Babacar et Sora en manteaux chocolat assortis, sans arrière-plan.',
    src: chocolatePortrait,
    effect: 'gold',
    objectPosition: 'object-[50%_22%]',
    allowOnLock: true,
    swatch: 'from-[#4A2E21] via-[#63402F] to-[#E5B883]',
  },
];

export const LOCK_SCREEN_PORTRAITS = DUO_PORTRAITS.filter((p) => p.allowOnLock);
export const WELCOME_ATAYA_PORTRAIT = DUO_PORTRAITS[0];

const STORAGE_SELECTED_KEY = 'sora_duo_portrait_v1';
const STORAGE_FAVORITES_KEY = 'sora_duo_favorites_v1';
const STORAGE_EFFECTS_KEY = 'sora_duo_effects_v1';

export function loadSelectedDuoPortrait(): DuoLockSelection {
  if (typeof window === 'undefined') return 'terracotta';
  try {
    const raw = window.localStorage.getItem(STORAGE_SELECTED_KEY);
    if (raw === 'auto') return 'auto';
    if (LOCK_SCREEN_PORTRAITS.some((p) => p.id === raw)) {
      return raw as DuoPortraitId;
    }
  } catch {
    // ignore storage errors
  }
  return 'terracotta';
}

export function saveSelectedDuoPortrait(selection: DuoLockSelection): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_SELECTED_KEY, selection);
  } catch {
    // ignore storage errors
  }
}

export function loadFavoriteDuoPortraits(): DuoPortraitId[] {
  if (typeof window === 'undefined') return ['terracotta', 'bois-de-rose'];
  try {
    const raw = window.localStorage.getItem(STORAGE_FAVORITES_KEY);
    if (!raw) return ['terracotta', 'bois-de-rose'];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const valid = parsed.filter((id): id is DuoPortraitId =>
        DUO_PORTRAITS.some((p) => p.id === id)
      );
      if (valid.length > 0) return valid;
    }
  } catch {
    // ignore storage errors
  }
  return ['terracotta', 'bois-de-rose'];
}

export function saveFavoriteDuoPortraits(ids: DuoPortraitId[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_FAVORITES_KEY, JSON.stringify(ids));
  } catch {
    // ignore storage errors
  }
}

export function loadDuoEffectsEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(STORAGE_EFFECTS_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function saveDuoEffectsEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_EFFECTS_KEY, String(enabled));
  } catch {
    // ignore storage errors
  }
}

export function resolveActiveLockPortrait(
  selection: DuoLockSelection,
  date: Date = new Date()
): DuoPortraitItem {
  if (selection !== 'auto') {
    return (
      LOCK_SCREEN_PORTRAITS.find((p) => p.id === selection) ||
      LOCK_SCREEN_PORTRAITS[0]
    );
  }
  const hour = date.getHours();
  if (hour >= 6 && hour < 12) {
    return LOCK_SCREEN_PORTRAITS.find((p) => p.id === 'vert-sauge')!;
  }
  if (hour >= 12 && hour < 18) {
    return LOCK_SCREEN_PORTRAITS.find((p) => p.id === 'terracotta')!;
  }
  if (hour >= 18 && hour < 22) {
    return LOCK_SCREEN_PORTRAITS.find((p) => p.id === 'prune')!;
  }
  return LOCK_SCREEN_PORTRAITS.find((p) => p.id === 'anthracite')!;
}

export interface TimeOfDayMood {
  greeting: string;
  welcomeHeadline: string;
  momentLabel: string;
  glowClass: string;
}

export function getTimeOfDayMood(date: Date = new Date()): TimeOfDayMood {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) {
    return {
      greeting: 'Bonjour Babacar',
      welcomeHeadline: 'Bonjour Babacar, ravie de te retrouver !',
      momentLabel: 'Matin lumineux',
      glowClass:
        'bg-[radial-gradient(ellipse_at_22%_18%,rgba(212,163,100,0.22)_0%,rgba(14,32,52,0.82)_54%,rgba(7,13,22,0.94)_100%)]',
    };
  }
  if (hour >= 12 && hour < 18) {
    return {
      greeting: 'Bon après-midi Babacar',
      welcomeHeadline: 'Bon après-midi Babacar, prête à t’écouter !',
      momentLabel: 'Après-midi serein',
      glowClass:
        'bg-[radial-gradient(ellipse_at_22%_18%,rgba(15,118,110,0.26)_0%,rgba(11,24,38,0.84)_55%,rgba(6,12,20,0.95)_100%)]',
    };
  }
  if (hour >= 18 && hour < 22) {
    return {
      greeting: 'Douce soirée Babacar',
      welcomeHeadline: 'Douce soirée Babacar, ravie de te retrouver !',
      momentLabel: 'Soirée dorée',
      glowClass:
        'bg-[radial-gradient(ellipse_at_22%_18%,rgba(194,139,78,0.26)_0%,rgba(18,30,52,0.86)_56%,rgba(7,11,18,0.96)_100%)]',
    };
  }
  return {
    greeting: 'Douce nuit Babacar',
    welcomeHeadline: 'Bonsoir Babacar, je reste à ton écoute !',
    momentLabel: 'Nuit paisible',
    glowClass:
      'bg-[radial-gradient(ellipse_at_22%_18%,rgba(30,58,95,0.58)_0%,rgba(9,15,24,0.9)_56%,rgba(5,10,16,0.97)_100%)]',
  };
}

const SNOW_PARTICLES = [
  'left-[6%] w-1.5 h-1.5 [animation-duration:13s] [animation-delay:-2s]',
  'left-[14%] w-1 h-1 [animation-duration:17s] [animation-delay:-8s]',
  'left-[23%] w-2 h-2 [animation-duration:15s] [animation-delay:-4s]',
  'left-[32%] w-1 h-1 [animation-duration:19s] [animation-delay:-11s]',
  'left-[41%] w-1.5 h-1.5 [animation-duration:14s] [animation-delay:-6s]',
  'left-[52%] w-1 h-1 [animation-duration:18s] [animation-delay:-1s]',
  'left-[61%] w-2 h-2 [animation-duration:16s] [animation-delay:-9s]',
  'left-[70%] w-1 h-1 [animation-duration:21s] [animation-delay:-5s]',
  'left-[79%] w-1.5 h-1.5 [animation-duration:14.5s] [animation-delay:-12s]',
  'left-[87%] w-1 h-1 [animation-duration:16.5s] [animation-delay:-3s]',
  'left-[94%] w-1.5 h-1.5 [animation-duration:18.5s] [animation-delay:-7s]',
  'left-[48%] w-1.5 h-1.5 [animation-duration:20s] [animation-delay:-14s]',
];

const GOLD_MOTES = [
  'left-[10%] bottom-[8%] w-1.5 h-1.5 [animation-duration:12s] [animation-delay:-1s]',
  'left-[22%] bottom-[16%] w-1 h-1 [animation-duration:15s] [animation-delay:-5s]',
  'left-[36%] bottom-[10%] w-2 h-2 [animation-duration:14s] [animation-delay:-3s]',
  'left-[49%] bottom-[14%] w-1 h-1 [animation-duration:16s] [animation-delay:-8s]',
  'left-[63%] bottom-[9%] w-1.5 h-1.5 [animation-duration:13s] [animation-delay:-2s]',
  'left-[75%] bottom-[18%] w-1 h-1 [animation-duration:17s] [animation-delay:-7s]',
  'left-[86%] bottom-[12%] w-1.5 h-1.5 [animation-duration:14.5s] [animation-delay:-4s]',
  'left-[92%] bottom-[22%] w-1 h-1 [animation-duration:16.5s] [animation-delay:-10s]',
];

export function DuoAmbientParticles({
  effect,
  enabled,
}: {
  effect: 'snow' | 'gold';
  enabled: boolean;
}) {
  if (!enabled) return null;

  if (effect === 'snow') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden z-[5]"
      >
        {SNOW_PARTICLES.map((cls, i) => (
          <span
            key={i}
            className={`absolute top-0 rounded-full bg-white/80 shadow-[0_0_6px_rgba(255,255,255,0.65)] sora-snow-flake ${cls}`}
          />
        ))}
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden z-[5]"
    >
      {GOLD_MOTES.map((cls, i) => (
        <span
          key={i}
          className={`absolute rounded-full bg-[#F3D59B]/75 shadow-[0_0_10px_rgba(212,163,100,0.55)] sora-gold-mote ${cls}`}
        />
      ))}
    </div>
  );
}
