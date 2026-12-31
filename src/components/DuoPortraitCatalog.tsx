import winterPortrait from '../assets/images/babacar_sora_dakar_renaissance_1798705024829.jpg';
import traditionalPortrait from '../assets/images/babacar_sora_goree_coat_1798706130548.jpg';
import sunsetPortrait from '../assets/images/babacar_sora_mosquee_coat_1798706138620.jpg';
import studioPortrait from '../assets/images/babacar_sora_theatre_coat_1798706132056.jpg';
import autumnPortrait from '../assets/images/babacar_sora_dakar_independance_1798705029237.jpg';
import atayaWelcomePortrait from '../assets/images/babacar_sora_ngor_coat_1798706131429.jpg';
import phareLaughPortrait from '../assets/images/babacar_sora_kaolack_phare_1798711689038.jpg';
import mcnLaughPortrait from '../assets/images/babacar_sora_kaolack_mcn_1798711690499.jpg';
import lacRoseLaughPortrait from '../assets/images/babacar_sora_kaolack_lacrose_1798711689081.jpg';
import cathedraleLaughPortrait from '../assets/images/babacar_sora_kaolack_cathedrale_1798711690910.jpg';
import souvenirLaughPortrait from '../assets/images/babacar_sora_kaolack_souvenir_1798711691100.jpg';
import almadiesLaughPortrait from '../assets/images/babacar_sora_kaolack_almadies_1798711691011.jpg';

export type DuoPortraitId =
  | 'winter-indigo'
  | 'traditional-indigo'
  | 'dakar-sunset'
  | 'studio-work'
  | 'autumn-gold'
  | 'ataya-welcome'
  | 'phare-mamelles'
  | 'musee-civilisations'
  | 'lac-rose'
  | 'cathedrale-souvenir'
  | 'place-souvenir'
  | 'pointe-almadies';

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
    id: 'winter-indigo',
    label: 'Monument de la Renaissance',
    shortLabel: 'Mamelles',
    season: 'Crépuscule · Mamelles',
    caption: 'Babacar et Sora en manteaux indigo devant le Monument de la Renaissance Africaine.',
    src: winterPortrait,
    effect: 'gold',
    objectPosition: 'object-[50%_14%]',
    allowOnLock: true,
    swatch: 'from-[#173061] via-[#1B4A73] to-[#2DD4BF]',
  },
  {
    id: 'phare-mamelles',
    label: 'Phare des Mamelles',
    shortLabel: 'Phare',
    season: 'Rires · Terracotta',
    caption: 'Éclats de rire et complicité en manteaux terracotta devant le Phare des Mamelles.',
    src: phareLaughPortrait,
    effect: 'gold',
    objectPosition: 'object-[50%_14%]',
    allowOnLock: true,
    swatch: 'from-[#9A3B26] via-[#B85233] to-[#E2A96B]',
  },
  {
    id: 'autumn-gold',
    label: 'Place de l’Indépendance',
    shortLabel: 'Plateau',
    season: 'Lumière dorée · Plateau',
    caption: 'Manteaux camel et écharpes crème sur la Place de l’Indépendance baignée d’or.',
    src: autumnPortrait,
    effect: 'gold',
    objectPosition: 'object-[50%_14%]',
    allowOnLock: true,
    swatch: 'from-[#B47B3D] via-[#D4A364] to-[#E9D7BC]',
  },
  {
    id: 'lac-rose',
    label: 'Lac Rose (Retba)',
    shortLabel: 'Lac Rose',
    season: 'Rires · Bois de rose',
    caption: 'Bonheur partagé en manteaux bois de rose au bord des eaux scintillantes du Lac Rose.',
    src: lacRoseLaughPortrait,
    effect: 'gold',
    objectPosition: 'object-[50%_14%]',
    allowOnLock: true,
    swatch: 'from-[#B57B7B] via-[#C9968F] to-[#EFE2DD]',
  },
  {
    id: 'traditional-indigo',
    label: 'Île de Gorée',
    shortLabel: 'Gorée',
    season: 'Bordeaux · Gorée',
    caption: 'Manteaux bordeaux et écharpes assorties dans une ruelle fleurie de l’île de Gorée.',
    src: traditionalPortrait,
    effect: 'gold',
    objectPosition: 'object-[50%_14%]',
    allowOnLock: true,
    swatch: 'from-[#5B1829] via-[#7A2238] to-[#D4A364]',
  },
  {
    id: 'cathedrale-souvenir',
    label: 'Cathédrale du Souvenir Africain',
    shortLabel: 'Cathédrale',
    season: 'Rires · Vert sauge',
    caption: 'Sourires rayonnants en manteaux vert sauge sous les arches de Dakar Plateau.',
    src: cathedraleLaughPortrait,
    effect: 'gold',
    objectPosition: 'object-[50%_14%]',
    allowOnLock: true,
    swatch: 'from-[#4F5D46] via-[#6B7A5E] to-[#E4D6BC]',
  },
  {
    id: 'dakar-sunset',
    label: 'Mosquée de la Divinité',
    shortLabel: 'Ouakam',
    season: 'Ivoire · Ouakam',
    caption: 'Manteaux ivoire et écharpes crème devant la Mosquée de la Divinité au coucher du soleil.',
    src: sunsetPortrait,
    effect: 'gold',
    objectPosition: 'object-[50%_14%]',
    allowOnLock: true,
    swatch: 'from-[#E2A96B] via-[#EDE6D8] to-[#C8A476]',
  },
  {
    id: 'musee-civilisations',
    label: 'Musée des Civilisations Noires',
    shortLabel: 'MCN',
    season: 'Rires · Anthracite',
    caption: 'Fous rires complices en manteaux anthracite devant le Musée des Civilisations Noires.',
    src: mcnLaughPortrait,
    effect: 'gold',
    objectPosition: 'object-[50%_14%]',
    allowOnLock: true,
    swatch: 'from-[#2A3342] via-[#3B4657] to-[#D4A364]',
  },
  {
    id: 'studio-work',
    label: 'Grand Théâtre National',
    shortLabel: 'Théâtre',
    season: 'Sarcelle · Dakar Plateau',
    caption: 'Manteaux sarcelle et écharpes assorties devant le Grand Théâtre National de Dakar.',
    src: studioPortrait,
    effect: 'gold',
    objectPosition: 'object-[50%_14%]',
    allowOnLock: true,
    swatch: 'from-[#0F4C5C] via-[#166E72] to-[#C8A476]',
  },
  {
    id: 'place-souvenir',
    label: 'Place du Souvenir Africain',
    shortLabel: 'Corniche',
    season: 'Rires · Prune',
    caption: 'Éclats de rire face à l’océan en manteaux prune à la Place du Souvenir Africain.',
    src: souvenirLaughPortrait,
    effect: 'gold',
    objectPosition: 'object-[50%_14%]',
    allowOnLock: true,
    swatch: 'from-[#4C1D3D] via-[#6A2B54] to-[#E6C29F]',
  },
  {
    id: 'ataya-welcome',
    label: 'Baie & Île de Ngor',
    shortLabel: 'Ngor',
    season: 'Émeraude · Ngor',
    caption: 'Manteaux vert émeraude autour du thé ataya face à la baie de Ngor et ses pirogues.',
    src: atayaWelcomePortrait,
    effect: 'gold',
    objectPosition: 'object-[50%_24%]',
    allowOnLock: false,
    swatch: 'from-[#0F4D3F] via-[#1A6B56] to-[#D4A364]',
  },
  {
    id: 'pointe-almadies',
    label: 'Pointe des Almadies',
    shortLabel: 'Almadies',
    season: 'Rires · Chocolat',
    caption: 'Joie complice en manteaux chocolat devant les rochers dorés de la Pointe des Almadies.',
    src: almadiesLaughPortrait,
    effect: 'gold',
    objectPosition: 'object-[50%_14%]',
    allowOnLock: true,
    swatch: 'from-[#4A2E21] via-[#63402F] to-[#E5B883]',
  },
];

export const LOCK_SCREEN_PORTRAITS = DUO_PORTRAITS.filter((p) => p.allowOnLock);
export const WELCOME_ATAYA_PORTRAIT = DUO_PORTRAITS.find(
  (p) => p.id === 'ataya-welcome'
)!;

const STORAGE_SELECTED_KEY = 'sora_duo_portrait_v1';
const STORAGE_FAVORITES_KEY = 'sora_duo_favorites_v1';
const STORAGE_EFFECTS_KEY = 'sora_duo_effects_v1';

export function loadSelectedDuoPortrait(): DuoLockSelection {
  if (typeof window === 'undefined') return 'winter-indigo';
  try {
    const raw = window.localStorage.getItem(STORAGE_SELECTED_KEY);
    if (raw === 'auto') return 'auto';
    if (LOCK_SCREEN_PORTRAITS.some((p) => p.id === raw)) {
      return raw as DuoPortraitId;
    }
  } catch {
    // ignore storage errors
  }
  return 'winter-indigo';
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
  if (typeof window === 'undefined') return ['winter-indigo', 'traditional-indigo'];
  try {
    const raw = window.localStorage.getItem(STORAGE_FAVORITES_KEY);
    if (!raw) return ['winter-indigo', 'traditional-indigo'];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((id): id is DuoPortraitId =>
        DUO_PORTRAITS.some((p) => p.id === id)
      );
    }
  } catch {
    // ignore storage errors
  }
  return ['winter-indigo', 'traditional-indigo'];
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
    return LOCK_SCREEN_PORTRAITS.find((p) => p.id === 'studio-work')!;
  }
  if (hour >= 12 && hour < 18) {
    return LOCK_SCREEN_PORTRAITS.find((p) => p.id === 'dakar-sunset')!;
  }
  if (hour >= 18 && hour < 22) {
    return LOCK_SCREEN_PORTRAITS.find((p) => p.id === 'traditional-indigo')!;
  }
  return LOCK_SCREEN_PORTRAITS.find((p) => p.id === 'winter-indigo')!;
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
