export type ChatDecorTheme = 'indigo' | 'teranga' | 'lagune' | 'epure';

export const CHAT_DECOR_STORAGE_KEY = 'sora_chat_decor_v1';

export interface ChatDecorOption {
  id: ChatDecorTheme;
  label: string;
  swatch: string;
  description: string;
}

export const CHAT_DECOR_OPTIONS: ChatDecorOption[] = [
  {
    id: 'indigo',
    label: 'Indigo & Or',
    swatch: 'from-[#1B3159] via-[#0F766E] to-[#C28B4E]',
    description: 'Motif tissé inspiré des portraits de Babacar et Sora',
  },
  {
    id: 'teranga',
    label: 'Teranga',
    swatch: 'from-[#B47B3D] via-[#D8B480] to-[#0F766E]',
    description: 'Sable chaud, arches douces et lumière dorée',
  },
  {
    id: 'lagune',
    label: 'Lagune',
    swatch: 'from-[#0F766E] via-[#1D6A8A] to-[#5EEAD4]',
    description: 'Vagues apaisantes et éclats de brise côtière',
  },
  {
    id: 'epure',
    label: 'Épuré',
    swatch: 'from-[#71717A] via-[#A1A1AA] to-[#52525B]',
    description: 'Toile calme et minimaliste sans motif',
  },
];

export function loadSavedChatDecor(): ChatDecorTheme {
  if (typeof window === 'undefined') return 'indigo';
  try {
    const raw = window.localStorage.getItem(CHAT_DECOR_STORAGE_KEY);
    if (
      raw === 'indigo' ||
      raw === 'teranga' ||
      raw === 'lagune' ||
      raw === 'epure'
    ) {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'indigo';
}

export function saveChatDecor(theme: ChatDecorTheme): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CHAT_DECOR_STORAGE_KEY, theme);
  } catch {
    // ignore storage errors
  }
}

interface DecorStyleTokens {
  headerSurface: string;
  welcomeSurface: string;
  ribbonClass: string;
  accentText: string;
  ornamentColor: string;
  userBubble: string;
  soraBubble: string;
  soraHeaderBorder: string;
  composerFocus: string;
  dayDividerLine: string;
  ambientTop: string;
  ambientBottom: string;
  motifClass: string;
}

export const DECOR_TOKENS: Record<ChatDecorTheme, DecorStyleTokens> = {
  indigo: {
    headerSurface:
      'bg-gradient-to-br from-white via-[#F9FAFC] to-[#F1F6F6] dark:from-[#131922] dark:via-[#141A21] dark:to-[#111C1D] border-[#D8DFE8] dark:border-[#24303F]',
    welcomeSurface:
      'bg-gradient-to-br from-white via-[#FBFCFE] to-[#F1F6F6] dark:from-[#131922] dark:via-[#141A21] dark:to-[#101A1B] border-[#D8DFE8] dark:border-[#253140]',
    ribbonClass:
      'bg-gradient-to-r from-[#1E3A5F] via-[#0F766E] to-[#C28B4E] dark:from-[#60A5FA]/80 dark:via-[#2DD4BF] dark:to-[#D4A364]',
    accentText: 'text-[#1E3A5F] dark:text-[#93C5FD]',
    ornamentColor: 'text-[#C28B4E] dark:text-[#D4A364]',
    userBubble:
      'bg-gradient-to-br from-[#1C2F52] via-[#172846] to-[#13213A] dark:from-[#182B47] dark:via-[#14243B] dark:to-[#112030] text-[#F8FAFC] border border-[#243B64] dark:border-[#2B466E] shadow-[0_6px_18px_rgba(19,33,58,0.2)] dark:shadow-[0_6px_20px_rgba(0,0,0,0.35)]',
    soraBubble:
      'bg-white/95 dark:bg-[#131A20]/95 backdrop-blur-sm border border-[#DFE4EA] dark:border-[#24303A] shadow-[0_6px_22px_rgba(24,36,54,0.05)] dark:shadow-[0_8px_26px_rgba(0,0,0,0.32)]',
    soraHeaderBorder: 'border-[#ECEFF3] dark:border-[#212C35]',
    composerFocus:
      'focus-within:border-[#1E3A5F]/65 dark:focus-within:border-[#2DD4BF]/70 focus-within:shadow-[0_10px_32px_rgba(30,58,95,0.12)] dark:focus-within:shadow-[0_10px_32px_rgba(45,212,191,0.12)]',
    dayDividerLine: 'from-transparent via-[#CBD5E1] to-transparent dark:via-[#2D3B4B]',
    ambientTop:
      'bg-[radial-gradient(ellipse_at_top_left,_rgba(30,58,95,0.11)_0%,_transparent_56%)] dark:bg-[radial-gradient(ellipse_at_top_left,_rgba(59,130,246,0.12)_0%,_transparent_56%)]',
    ambientBottom:
      'bg-[radial-gradient(ellipse_at_bottom_right,_rgba(15,118,110,0.11)_0%,_rgba(194,139,78,0.06)_36%,_transparent_68%)] dark:bg-[radial-gradient(ellipse_at_bottom_right,_rgba(45,212,191,0.10)_0%,_rgba(212,163,100,0.05)_36%,_transparent_68%)]',
    motifClass: 'sora-motif-indigo',
  },
  teranga: {
    headerSurface:
      'bg-gradient-to-br from-[#FFFDF9] via-[#FAF6EE] to-[#F3F5F2] dark:from-[#1B1814] dark:via-[#191613] dark:to-[#131A19] border-[#E5DAC6] dark:border-[#332B21]',
    welcomeSurface:
      'bg-gradient-to-br from-[#FFFDF9] via-[#FBF6ED] to-[#F2F5F2] dark:from-[#1C1814] dark:via-[#191612] dark:to-[#121918] border-[#E5DAC6] dark:border-[#342B22]',
    ribbonClass:
      'bg-gradient-to-r from-[#B47B3D] via-[#D4A364] to-[#0F766E] dark:from-[#D4A364] dark:via-[#E8C18A] dark:to-[#2DD4BF]',
    accentText: 'text-[#9A6324] dark:text-[#E2B574]',
    ornamentColor: 'text-[#B47B3D] dark:text-[#D4A364]',
    userBubble:
      'bg-gradient-to-br from-[#3C2F24] via-[#31261D] to-[#261E17] dark:from-[#3D2E1E] dark:via-[#302418] dark:to-[#261D14] text-[#FCF8F1] border border-[#4D3D2E] dark:border-[#5C452C] shadow-[0_6px_18px_rgba(49,38,29,0.2)] dark:shadow-[0_6px_20px_rgba(0,0,0,0.35)]',
    soraBubble:
      'bg-[#FFFDF9]/95 dark:bg-[#181614]/95 backdrop-blur-sm border border-[#E8DEC9] dark:border-[#302820] shadow-[0_6px_22px_rgba(92,69,44,0.06)] dark:shadow-[0_8px_26px_rgba(0,0,0,0.32)]',
    soraHeaderBorder: 'border-[#EFE7D7] dark:border-[#2C251E]',
    composerFocus:
      'focus-within:border-[#B47B3D]/70 dark:focus-within:border-[#D4A364]/70 focus-within:shadow-[0_10px_32px_rgba(180,123,61,0.14)]',
    dayDividerLine: 'from-transparent via-[#DECBA9] to-transparent dark:via-[#3F3325]',
    ambientTop:
      'bg-[radial-gradient(ellipse_at_top_left,_rgba(194,139,78,0.13)_0%,_transparent_56%)] dark:bg-[radial-gradient(ellipse_at_top_left,_rgba(212,163,100,0.12)_0%,_transparent_56%)]',
    ambientBottom:
      'bg-[radial-gradient(ellipse_at_bottom_right,_rgba(15,118,110,0.09)_0%,_transparent_64%)] dark:bg-[radial-gradient(ellipse_at_bottom_right,_rgba(45,212,191,0.09)_0%,_transparent_64%)]',
    motifClass: 'sora-motif-teranga',
  },
  lagune: {
    headerSurface:
      'bg-gradient-to-br from-[#F9FEFD] via-[#F2F9F8] to-[#EEF5FA] dark:from-[#0F1B1D] dark:via-[#111D20] dark:to-[#101922] border-[#CBE1DF] dark:border-[#1E363A]',
    welcomeSurface:
      'bg-gradient-to-br from-[#FAFEFE] via-[#F1F8F7] to-[#EEF4F9] dark:from-[#0E1A1C] dark:via-[#101D20] dark:to-[#0F1922] border-[#CBE1DF] dark:border-[#1E363A]',
    ribbonClass:
      'bg-gradient-to-r from-[#0F766E] via-[#1D6A8A] to-[#5EEAD4] dark:from-[#2DD4BF] dark:via-[#38BDF8] dark:to-[#0F766E]',
    accentText: 'text-[#0F766E] dark:text-[#5EEAD4]',
    ornamentColor: 'text-[#0F766E] dark:text-[#2DD4BF]',
    userBubble:
      'bg-gradient-to-br from-[#0D5B58] via-[#0B4B4D] to-[#0E3F52] dark:from-[#114140] dark:via-[#0F363B] dark:to-[#0E2F3D] text-[#F2FBFA] border border-[#146F6B] dark:border-[#1E5C5E] shadow-[0_6px_18px_rgba(11,75,77,0.22)] dark:shadow-[0_6px_20px_rgba(0,0,0,0.38)]',
    soraBubble:
      'bg-white/94 dark:bg-[#111A1D]/95 backdrop-blur-sm border border-[#D4E6E4] dark:border-[#1F3438] shadow-[0_6px_22px_rgba(15,118,110,0.06)] dark:shadow-[0_8px_26px_rgba(0,0,0,0.35)]',
    soraHeaderBorder: 'border-[#E3EFEE] dark:border-[#1D2F33]',
    composerFocus:
      'focus-within:border-[#0F766E]/70 dark:focus-within:border-[#2DD4BF]/75 focus-within:shadow-[0_10px_32px_rgba(15,118,110,0.16)]',
    dayDividerLine: 'from-transparent via-[#B7D7D4] to-transparent dark:via-[#224246]',
    ambientTop:
      'bg-[radial-gradient(ellipse_at_top_left,_rgba(15,118,110,0.13)_0%,_transparent_56%)] dark:bg-[radial-gradient(ellipse_at_top_left,_rgba(45,212,191,0.12)_0%,_transparent_56%)]',
    ambientBottom:
      'bg-[radial-gradient(ellipse_at_bottom_right,_rgba(29,106,138,0.12)_0%,_transparent_64%)] dark:bg-[radial-gradient(ellipse_at_bottom_right,_rgba(56,189,248,0.09)_0%,_transparent_64%)]',
    motifClass: 'sora-motif-lagune',
  },
  epure: {
    headerSurface:
      'bg-white dark:bg-[#151A1E] border-[#E4E2DA] dark:border-[#262F35]',
    welcomeSurface:
      'bg-white dark:bg-[#151A1E] border-[#E4E2DA] dark:border-[#252D33]',
    ribbonClass: 'bg-transparent',
    accentText: 'text-[#0F766E] dark:text-[#2DD4BF]',
    ornamentColor: 'text-[#A1A1AA] dark:text-[#525E66]',
    userBubble:
      'bg-gradient-to-br from-[#232429] to-[#161619] dark:from-[#173935] dark:to-[#112A27] text-[#FAF9F6] dark:text-[#F2F7F6] dark:border dark:border-[#22534D] shadow-[0_4px_14px_rgba(24,24,27,0.13)] dark:shadow-[0_4px_16px_rgba(0,0,0,0.3)]',
    soraBubble:
      'bg-white dark:bg-[#151A1E] border border-[#E5E3DB] dark:border-[#252D33] shadow-[0_4px_18px_rgba(24,24,27,0.04)] dark:shadow-[0_6px_22px_rgba(0,0,0,0.3)]',
    soraHeaderBorder: 'border-[#F2F0E9] dark:border-[#222A30]',
    composerFocus:
      'focus-within:border-[#0F766E] dark:focus-within:border-[#2DD4BF] focus-within:shadow-[0_10px_32px_rgba(15,118,110,0.12)]',
    dayDividerLine: 'from-transparent via-[#DCDAD1] to-transparent dark:via-[#2A3339]',
    ambientTop: 'bg-transparent',
    ambientBottom: 'bg-transparent',
    motifClass: '',
  },
};

export function ChatBackdrop({
  decorTheme,
}: {
  decorTheme: ChatDecorTheme;
  isDark?: boolean;
}) {
  const tokens = DECOR_TOKENS[decorTheme];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden z-0"
    >
      {/* Subtle soft ambient glow fields */}
      <div
        className={`absolute inset-0 transition-opacity duration-500 ${tokens.ambientTop}`}
      />
      <div
        className={`absolute inset-0 transition-opacity duration-500 ${tokens.ambientBottom}`}
      />

      {/* Signature woven geometric motif wallpaper */}
      {tokens.motifClass && (
        <div
          className={`absolute inset-0 opacity-100 transition-opacity duration-500 ${tokens.motifClass} [mask-image:radial-gradient(ellipse_at_center,rgba(0,0,0,0.92)_0%,rgba(0,0,0,0.42)_78%,rgba(0,0,0,0.18)_100%)]`}
        />
      )}
    </div>
  );
}

/** Delicate geometric diamond bridge connecting Babacar & Sora avatars face-to-face */
export function DuoBridgeOrnament({
  decorTheme,
}: {
  decorTheme: ChatDecorTheme;
}) {
  const tokens = DECOR_TOKENS[decorTheme];
  return (
    <svg
      aria-hidden="true"
      width="22"
      height="14"
      viewBox="0 0 22 14"
      fill="none"
      className={`shrink-0 ${tokens.ornamentColor} opacity-80`}
    >
      <path
        d="M1 7 H6.5 M15.5 7 H21"
        stroke="currentColor"
        strokeWidth="1"
        strokeLinecap="round"
        strokeOpacity="0.6"
      />
      <path
        d="M11 2.2 L15.2 7 L11 11.8 L6.8 7 Z"
        stroke="currentColor"
        strokeWidth="1.15"
      />
      <circle cx="11" cy="7" r="1.4" fill="currentColor" />
    </svg>
  );
}

/** Hairline architectural corner flourishes for the welcome showcase */
export function AtelierCorners({
  decorTheme,
}: {
  decorTheme: ChatDecorTheme;
}) {
  if (decorTheme === 'epure') return null;
  const tokens = DECOR_TOKENS[decorTheme];

  return (
    <>
      <svg
        aria-hidden="true"
        width="34"
        height="34"
        viewBox="0 0 34 34"
        fill="none"
        className={`pointer-events-none absolute top-3.5 right-3.5 opacity-45 ${tokens.ornamentColor}`}
      >
        <path
          d="M10 4 H30 V24"
          stroke="currentColor"
          strokeWidth="1.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M21 13 L25.5 8.5 M27 10 L30 7"
          stroke="currentColor"
          strokeWidth="0.9"
          strokeLinecap="round"
          strokeOpacity="0.65"
        />
        <rect
          x="26.2"
          y="4.2"
          width="3.6"
          height="3.6"
          transform="rotate(45 28 6)"
          fill="currentColor"
        />
      </svg>
      <svg
        aria-hidden="true"
        width="34"
        height="34"
        viewBox="0 0 34 34"
        fill="none"
        className={`pointer-events-none absolute bottom-3.5 left-3.5 opacity-40 rotate-180 ${tokens.ornamentColor}`}
      >
        <path
          d="M10 4 H30 V24"
          stroke="currentColor"
          strokeWidth="1.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect
          x="26.2"
          y="4.2"
          width="3.6"
          height="3.6"
          transform="rotate(45 28 6)"
          fill="currentColor"
        />
      </svg>
    </>
  );
}

export function DaySeparator({
  label,
  decorTheme,
}: {
  label: string;
  decorTheme: ChatDecorTheme;
}) {
  const tokens = DECOR_TOKENS[decorTheme];
  return (
    <div
      role="separator"
      aria-label={label}
      className="flex items-center gap-3 py-1.5 select-none"
    >
      <span
        aria-hidden="true"
        className={`h-px flex-1 bg-gradient-to-r ${tokens.dayDividerLine}`}
      />
      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium tracking-[0.02em] text-[#6E7278] dark:text-[#969FA8] whitespace-nowrap">
        <span
          aria-hidden="true"
          className={`w-1.5 h-1.5 rotate-45 border border-current opacity-65 ${tokens.ornamentColor}`}
        />
        <span>{label}</span>
        <span
          aria-hidden="true"
          className={`w-1.5 h-1.5 rotate-45 border border-current opacity-65 ${tokens.ornamentColor}`}
        />
      </span>
      <span
        aria-hidden="true"
        className={`h-px flex-1 bg-gradient-to-r ${tokens.dayDividerLine}`}
      />
    </div>
  );
}

export function formatConversationDayLabel(timestamp: number): string {
  try {
    const target = new Date(timestamp);
    const now = new Date();
    const startOfTarget = new Date(
      target.getFullYear(),
      target.getMonth(),
      target.getDate()
    ).getTime();
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime();
    const diffDays = Math.round((startOfToday - startOfTarget) / 86400000);
    if (diffDays === 0) return 'Aujourd’hui';
    if (diffDays === 1) return 'Hier';
    return new Intl.DateTimeFormat('fr-FR', {
      weekday: 'short',
      day: 'numeric',
      month: 'long',
    }).format(target);
  } catch {
    return '';
  }
}

export function ChatDecorSwitcher({
  value,
  onChange,
  compact = false,
}: {
  value: ChatDecorTheme;
  onChange: (next: ChatDecorTheme) => void;
  compact?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label="Ambiance décorative de la discussion"
      className={`inline-flex items-center gap-0.5 rounded-xl bg-[#F2F1EC]/90 dark:bg-[#101518]/85 border border-[#E2DFD6] dark:border-[#242E35] p-0.5 ${
        compact ? 'max-w-full overflow-x-auto no-scrollbar' : ''
      }`}
    >
      {CHAT_DECOR_OPTIONS.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            title={opt.description}
            aria-pressed={active}
            onClick={() => onChange(opt.id)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              active
                ? 'bg-white dark:bg-[#1E272E] text-[#18181B] dark:text-[#F4F4F0] shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                : 'text-[#666970] dark:text-[#8E98A2] hover:text-[#18181B] dark:hover:text-[#F1F0EA]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`w-2.5 h-2.5 rounded-full bg-gradient-to-br ${opt.swatch} shrink-0 ring-1 ring-black/10 dark:ring-white/15`}
            />
            <span className={compact ? 'hidden sm:inline' : ''}>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
