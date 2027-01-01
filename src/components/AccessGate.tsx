import { FormEvent, useEffect, useState } from 'react';
import {
  Eye,
  EyeOff,
  Moon,
  Pause,
  Play,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import {
  DUO_PORTRAITS,
  loadSelectedDuoPortrait,
} from './DuoPortraitCatalog';

interface AccessGateProps {
  mode: 'loading' | 'setup' | 'login';
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onAuthenticated: (token: string) => void;
  onRefreshStatus: () => Promise<void>;
}

const SLIDE_DURATION_MS = 15000;

function formatClockTime(date: Date): string {
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return '';
  }
}

function formatClockDate(date: Date): string {
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(date);
  } catch {
    return '';
  }
}

export function AccessGate({
  mode,
  theme,
  onToggleTheme,
  onAuthenticated,
  onRefreshStatus,
}: AccessGateProps) {
  const isDark = theme === 'dark';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedIds, setFailedIds] = useState<Record<string, boolean>>({});
  const [now, setNow] = useState<Date>(() => new Date());

  const [activeIndex, setActiveIndex] = useState<number>(() => {
    const saved = loadSelectedDuoPortrait();
    if (saved !== 'auto') {
      const idx = DUO_PORTRAITS.findIndex((p) => p.id === saved);
      if (idx >= 0) return idx;
    }
    return 0;
  });
  const [isPaused, setIsPaused] = useState<boolean>(false);

  // Keep clock fresh
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 20000);
    return () => window.clearInterval(id);
  }, []);

  // Auto-advance clean background-free portrait slideshow every 15 seconds
  useEffect(() => {
    if (isPaused || unlocking) return;
    const timer = window.setTimeout(() => {
      setActiveIndex((prev) => (prev + 1) % DUO_PORTRAITS.length);
    }, SLIDE_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [activeIndex, isPaused, unlocking]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || unlocking || mode === 'loading') return;

    setError(null);

    if (mode === 'setup') {
      if (password.trim().length < 6) {
        setError('Le mot de passe doit contenir au moins 6 caractères.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Les deux mots de passe ne correspondent pas.');
        return;
      }
    } else if (!password) {
      setError('Veuillez saisir le mot de passe.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = mode === 'setup' ? '/api/auth/setup' : '/api/auth/login';
      const payload =
        mode === 'setup' ? { password, confirmPassword } : { password };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        token?: string;
        error?: string;
      };

      if (!res.ok || !data.token) {
        setError(
          data.error ||
            (mode === 'setup'
              ? 'Impossible de créer le mot de passe.'
              : 'Mot de passe incorrect.')
        );
        if (res.status === 403 || res.status === 409) {
          setPassword('');
          setConfirmPassword('');
          await onRefreshStatus();
        }
        return;
      }

      setPassword('');
      setConfirmPassword('');
      setUnlocking(true);
      const token = data.token;
      window.setTimeout(() => {
        onAuthenticated(token);
      }, 420);
    } catch {
      setError('Erreur réseau. Vérifiez votre connexion puis réessayez.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className={`relative min-h-[100dvh] h-[100dvh] w-full overflow-x-hidden overflow-y-auto bg-[#F8F7F4] dark:bg-[#0E1113] text-[#141920] dark:text-[#F1F0EA] flex flex-col transition-colors duration-200 ${
        unlocking ? 'sora-unlocking' : ''
      }`}
    >
      {/* Top controls in normal flow — zero overlap on any viewport width or height */}
      <header className="relative z-20 shrink-0 w-full px-3 sm:px-6 pt-[max(0.75rem,env(safe-area-inset-top))] pb-1 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-pressed={isDark}
          aria-label={
            isDark ? 'Désactiver l’état sombre' : 'Activer l’état sombre'
          }
          title={
            isDark ? 'Passer en mode clair' : 'Passer en mode sombre'
          }
          className="min-h-[38px] px-3 rounded-full bg-black/[0.04] hover:bg-black/[0.09] dark:bg-white/[0.08] dark:hover:bg-white/[0.15] border border-[#141920]/20 dark:border-white/25 text-[#141920] dark:text-[#F5F4EF] inline-flex items-center justify-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isDark ? (
            <Sun className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
          ) : (
            <Moon className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
          )}
          <span className="hidden min-[380px]:inline">
            {isDark ? 'Mode clair' : 'Mode sombre'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setIsPaused((p) => !p)}
          aria-pressed={isPaused}
          aria-label={
            isPaused
              ? 'Reprendre le défilement automatique'
              : 'Mettre le défilement en pause'
          }
          title={
            isPaused
              ? 'Reprendre le défilement (15 s)'
              : 'Pause du défilement (15 s)'
          }
          className="w-[38px] h-[38px] rounded-full bg-black/[0.04] hover:bg-black/[0.09] dark:bg-white/[0.08] dark:hover:bg-white/[0.15] border border-[#141920]/20 dark:border-white/25 text-[#141920] dark:text-[#F5F4EF] inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer"
        >
          {isPaused ? (
            <Play className="w-3.5 h-3.5" />
          ) : (
            <Pause className="w-3.5 h-3.5" />
          )}
        </button>
      </header>

      {/* Adaptive stage: stacked on portrait phones & tall desktops, side-by-side on short landscape phones/tablets */}
      <div className="relative z-10 flex-1 min-h-0 w-full max-w-5xl mx-auto flex flex-col [@media(orientation:landscape)_and_(max-height:600px)]:flex-row [@media(orientation:landscape)_and_(max-height:600px)]:items-center [@media(orientation:landscape)_and_(max-height:600px)]:justify-center [@media(orientation:landscape)_and_(max-height:600px)]:gap-6 [@media(orientation:landscape)_and_(max-height:600px)]:px-6">
        {/* Dedicated Crisp Portrait Stage — exact intrinsic 3:4 aspect ratio preserved */}
        <div className="relative flex-1 min-h-[180px] [@media(orientation:landscape)_and_(max-height:600px)]:min-h-0 [@media(orientation:landscape)_and_(max-height:600px)]:h-full [@media(orientation:landscape)_and_(max-height:600px)]:max-w-[46%] w-full flex items-end [@media(orientation:landscape)_and_(max-height:600px)]:items-center justify-center overflow-hidden px-3 pt-1 pb-2 [@media(orientation:landscape)_and_(max-height:600px)]:pb-4">
          {DUO_PORTRAITS.map((slide, idx) => {
            const isActive = idx === activeIndex;
            if (failedIds[slide.id]) return null;
            return (
              <img
                key={`fg-${slide.id}`}
                src={slide.src}
                alt={isActive ? slide.caption : ''}
                aria-hidden={!isActive}
                referrerPolicy="no-referrer"
                decoding="async"
                onError={() =>
                  setFailedIds((prev) => ({ ...prev, [slide.id]: true }))
                }
                className={`absolute inset-x-0 bottom-0 [@media(orientation:landscape)_and_(max-height:600px)]:inset-y-0 [@media(orientation:landscape)_and_(max-height:600px)]:my-auto mx-auto h-auto w-auto max-h-full max-w-full object-contain object-bottom [@media(orientation:landscape)_and_(max-height:600px)]:object-center transition-opacity duration-[1200ms] ease-out select-none pointer-events-none ${
                  isDark ? 'rounded-2xl border border-white/15' : ''
                } ${isActive ? 'opacity-100' : 'opacity-0'}`}
              />
            );
          })}
        </div>

        {/* Bottom / Side Transparent Lock Form — fluid widths and zero overlap */}
        <main className="relative z-10 shrink-0 w-full max-w-[460px] [@media(orientation:landscape)_and_(max-height:600px)]:w-[50%] [@media(orientation:landscape)_and_(max-height:600px)]:max-w-[400px] mx-auto px-4 sm:px-6 [@media(orientation:landscape)_and_(max-height:600px)]:px-2 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="text-center [@media(orientation:landscape)_and_(max-height:600px)]:text-left">
            {/* Live Time & Date positioned directly above Accès verrouillé */}
            <div className="select-none mb-2">
              <p className="font-display text-[clamp(1.75rem,5vw,2.5rem)] font-semibold tracking-tight text-[#141920] dark:text-[#F5F4EF] tabular-nums leading-none">
                {formatClockTime(now)}
              </p>
              <p className="mt-1 text-xs sm:text-[13px] font-medium capitalize text-[#3F454E] dark:text-[#C5CDD6] leading-none">
                {formatClockDate(now)}
              </p>
            </div>

            {mode === 'loading' ? (
              <h1 className="font-display text-[clamp(1.05rem,2.6vw,1.25rem)] font-semibold tracking-tight text-[#141920] dark:text-[#F5F4EF]">
                Vérification de l’accès...
              </h1>
            ) : mode === 'setup' ? (
              <>
                <h1 className="font-display text-[clamp(1.05rem,2.6vw,1.25rem)] font-semibold tracking-tight text-[#141920] dark:text-[#F5F4EF]">
                  Créez votre mot de passe
                </h1>
                <p className="mt-0.5 text-xs text-[#4B525C] dark:text-[#A4B0BD]">
                  Définition unique pour sécuriser votre espace avec Sora (6 caractères min.).
                </p>
              </>
            ) : (
              <>
                <h1 className="font-display text-[clamp(1.05rem,2.6vw,1.25rem)] font-semibold tracking-tight text-[#141920] dark:text-[#F5F4EF]">
                  {unlocking ? 'Bienvenue Babacar…' : 'Accès verrouillé'}
                </h1>
                <p className="mt-0.5 text-xs text-[#4B525C] dark:text-[#A4B0BD]">
                  {unlocking
                    ? 'Ouverture de votre espace privé avec Sora.'
                    : 'Saisissez le mot de passe de Babacar pour entrer.'}
                </p>
              </>
            )}
          </div>

          {mode !== 'loading' && (
            <form onSubmit={handleSubmit} className="mt-3 space-y-2.5">
              <div
                className={
                  mode === 'setup'
                    ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5'
                    : 'block'
                }
              >
                <div className="relative">
                  <label htmlFor="sora-access-password" className="sr-only">
                    {mode === 'setup'
                      ? 'Nouveau mot de passe'
                      : 'Mot de passe de Babacar'}
                  </label>
                  <input
                    id="sora-access-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={
                      mode === 'setup' ? 'new-password' : 'current-password'
                    }
                    autoFocus
                    required
                    minLength={mode === 'setup' ? 6 : 1}
                    maxLength={128}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      mode === 'setup'
                        ? 'Nouveau mot de passe'
                        : 'Entrez le mot de passe'
                    }
                    className="w-full min-h-[44px] pl-3.5 pr-10 py-2 text-base sm:text-sm rounded-xl bg-white/45 hover:bg-white/65 focus:bg-white/85 dark:bg-white/[0.07] dark:hover:bg-white/[0.11] dark:focus:bg-white/[0.14] border border-[#141920]/25 focus:border-[#0F766E] dark:border-white/25 dark:focus:border-[#2DD4BF] text-[#141920] dark:text-[#F5F4EF] placeholder:text-[#5B626C] dark:placeholder:text-[#9CA7B4] focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword
                        ? 'Masquer le mot de passe'
                        : 'Afficher le mot de passe'
                    }
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#4B525C] hover:text-[#141920] dark:text-[#A4B0BD] dark:hover:text-white cursor-pointer transition-colors"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>

                {mode === 'setup' && (
                  <div className="relative">
                    <label htmlFor="sora-access-confirm" className="sr-only">
                      Confirmer le mot de passe
                    </label>
                    <input
                      id="sora-access-confirm"
                      type={showConfirm ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={6}
                      maxLength={128}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Confirmer le mot de passe"
                      className="w-full min-h-[44px] pl-3.5 pr-10 py-2 text-base sm:text-sm rounded-xl bg-white/45 hover:bg-white/65 focus:bg-white/85 dark:bg-white/[0.07] dark:hover:bg-white/[0.11] dark:focus:bg-white/[0.14] border border-[#141920]/25 focus:border-[#0F766E] dark:border-white/25 dark:focus:border-[#2DD4BF] text-[#141920] dark:text-[#F5F4EF] placeholder:text-[#5B626C] dark:placeholder:text-[#9CA7B4] focus:outline-none transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((prev) => !prev)}
                      aria-label={
                        showConfirm
                          ? 'Masquer la confirmation'
                          : 'Afficher la confirmation'
                      }
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#4B525C] hover:text-[#141920] dark:text-[#A4B0BD] dark:hover:text-white cursor-pointer transition-colors"
                    >
                      {showConfirm ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                )}
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl bg-[#FEF2F2] border border-[#DC2626]/40 text-[#991B1B] dark:bg-[#4A1219]/75 dark:border-[#F87171]/60 dark:text-[#FEE2E2] px-3 py-2 text-xs text-center"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || unlocking}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 text-sm font-semibold rounded-xl bg-[#0F766E] hover:bg-[#115E59] border border-[#0F766E] dark:hover:bg-[#148A81] dark:border-[#2DD4BF]/50 text-white disabled:opacity-60 transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-white shrink-0" />
                <span>
                  {submitting
                    ? 'Vérification...'
                    : unlocking
                    ? 'Ouverture...'
                    : mode === 'setup'
                    ? 'Définir le mot de passe et entrer'
                    : 'Déverrouiller l’espace'}
                </span>
              </button>
            </form>
          )}
        </main>
      </div>
    </div>
  );
}
