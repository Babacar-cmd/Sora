import { FormEvent, useEffect, useState } from 'react';
import {
  Eye,
  EyeOff,
  Pause,
  Play,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  DUO_PORTRAITS,
  DuoAmbientParticles,
  loadDuoEffectsEnabled,
  loadSelectedDuoPortrait,
  saveDuoEffectsEnabled,
} from './DuoPortraitCatalog';

interface AccessGateProps {
  mode: 'loading' | 'setup' | 'login';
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
  onAuthenticated,
  onRefreshStatus,
}: AccessGateProps) {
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
  const [effectsEnabled, setEffectsEnabled] = useState<boolean>(() =>
    loadDuoEffectsEnabled()
  );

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

  const handleToggleEffects = () => {
    setEffectsEnabled((prev) => {
      const next = !prev;
      saveDuoEffectsEnabled(next);
      return next;
    });
  };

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
      className={`relative h-[100dvh] w-full overflow-hidden bg-[#080E16] text-white flex flex-col justify-between ${
        unlocking ? 'sora-unlocking' : ''
      }`}
    >
      {/* Subtle ambient warmth centered strictly behind the heart frame */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_38%,rgba(212,163,100,0.16)_0%,rgba(232,154,156,0.08)_28%,transparent_62%)]"
      />

      {/* Subtle golden motes drifting softly over the scene */}
      <DuoAmbientParticles effect="gold" enabled={effectsEnabled} />

      {/* Top Bar: Minimal slideshow controls aligned cleanly top-right */}
      <header className="relative z-10 shrink-0 w-full px-5 sm:px-8 pt-[max(0.85rem,env(safe-area-inset-top))] flex items-center justify-end gap-2">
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
          className="w-9 h-9 rounded-full bg-white/[0.1] hover:bg-white/[0.2] border border-white/30 text-white inline-flex items-center justify-center transition-colors cursor-pointer"
        >
          {isPaused ? (
            <Play className="w-3.5 h-3.5" />
          ) : (
            <Pause className="w-3.5 h-3.5" />
          )}
        </button>

        <button
          type="button"
          onClick={handleToggleEffects}
          aria-pressed={effectsEnabled}
          aria-label={
            effectsEnabled ? 'Masquer les lueurs' : 'Afficher les lueurs'
          }
          title={
            effectsEnabled ? 'Masquer les lueurs' : 'Afficher les lueurs'
          }
          className="w-9 h-9 rounded-full bg-white/[0.1] hover:bg-white/[0.2] border border-white/30 text-white inline-flex items-center justify-center transition-colors cursor-pointer"
        >
          <Sparkles
            className={`w-3.5 h-3.5 ${
              effectsEnabled ? 'text-[#F3D59B]' : 'text-white/55'
            }`}
          />
        </button>
      </header>

      {/* Center Stage: Splendid Jewelry-Grade Heart Framing the Crisp Portraits */}
      <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center px-3 sm:px-6 py-1 sm:py-2">
        <div className="relative h-full max-h-[54dvh] sm:max-h-[58dvh] lg:max-h-[62dvh] max-w-[94vw] aspect-[1000/920] flex items-center justify-center">
          {/* Soft breathing warm aura strictly around the SVG heart silhouette */}
          <svg
            aria-hidden="true"
            viewBox="0 0 1000 920"
            className="pointer-events-none absolute inset-0 w-full h-full overflow-visible sora-heart-breathe"
          >
            <defs>
              <linearGradient id="sora-heart-aura-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#F5D799" stopOpacity="0.55" />
                <stop offset="50%" stopColor="#E69A9C" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#D4A364" stopOpacity="0.55" />
              </linearGradient>
              <filter id="sora-heart-aura-blur" x="-18%" y="-18%" width="136%" height="136%">
                <feGaussianBlur stdDeviation="20" />
              </filter>
            </defs>
            <path
              d="M 500 885 C 465 855, 60 585, 60 305 C 60 135, 195 35, 345 35 C 425 35, 478 78, 500 138 C 522 78, 575 35, 655 35 C 805 35, 940 135, 940 305 C 940 585, 535 855, 500 885 Z"
              fill="none"
              stroke="url(#sora-heart-aura-grad)"
              strokeWidth="22"
              filter="url(#sora-heart-aura-blur)"
            />
          </svg>

          {/* Clipped luminous portrait + ornate multi-layered gold & rose-gold heart frame */}
          <svg
            viewBox="0 0 1000 920"
            role="img"
            aria-label={DUO_PORTRAITS[activeIndex]?.caption || 'Portrait de Babacar et Sora'}
            className="relative w-full h-full overflow-visible"
          >
            <defs>
              <clipPath id="sora-lock-heart-clip">
                <path d="M 500 878 C 467 848, 72 582, 72 308 C 72 145, 202 48, 348 48 C 426 48, 478 90, 500 148 C 522 90, 574 48, 652 48 C 798 48, 928 145, 928 308 C 928 582, 533 848, 500 878 Z" />
              </clipPath>

              <linearGradient id="sora-heart-gold-main" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFF0C8" />
                <stop offset="28%" stopColor="#D8A763" />
                <stop offset="52%" stopColor="#EFA8A8" />
                <stop offset="76%" stopColor="#F5D799" />
                <stop offset="100%" stopColor="#B87A40" />
              </linearGradient>

              <linearGradient id="sora-heart-bevel" x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#F8E2B0" stopOpacity="0.4" />
                <stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.92" />
                <stop offset="100%" stopColor="#F4CA86" stopOpacity="0.55" />
              </linearGradient>

              <linearGradient id="sora-heart-filigree" x1="100%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#FCE7B8" stopOpacity="0.85" />
                <stop offset="50%" stopColor="#E79E9F" stopOpacity="0.6" />
                <stop offset="100%" stopColor="#F3D59B" stopOpacity="0.85" />
              </linearGradient>

              <filter id="sora-heart-bright">
                <feComponentTransfer>
                  <feFuncR type="linear" slope="1.11" />
                  <feFuncG type="linear" slope="1.1" />
                  <feFuncB type="linear" slope="1.09" />
                </feComponentTransfer>
              </filter>
            </defs>

            {/* Clipped portrait stack with smooth 15s cross-fade */}
            <g clipPath="url(#sora-lock-heart-clip)">
              <rect x="0" y="0" width="1000" height="920" fill="#080E16" />
              {DUO_PORTRAITS.map((slide, idx) => {
                const isActive = idx === activeIndex;
                if (failedIds[slide.id]) return null;
                const yOffsetMap: Record<string, number> = {
                  terracotta: -225,
                  'bois-de-rose': -45,
                  'vert-sauge': -95,
                  anthracite: -140,
                  prune: -140,
                  chocolat: -130,
                };
                const imgY = yOffsetMap[slide.id] ?? -130;
                return (
                  <image
                    key={`heart-img-${slide.id}`}
                    href={slide.src}
                    x="20"
                    y={imgY}
                    width="960"
                    height="1280"
                    preserveAspectRatio="xMidYMin slice"
                    filter="url(#sora-heart-bright)"
                    onError={() =>
                      setFailedIds((prev) => ({ ...prev, [slide.id]: true }))
                    }
                    className={`transition-opacity duration-[1200ms] ease-out ${
                      isActive ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                );
              })}
            </g>

            {/* Outer delicate filigree dotted lace halo */}
            <path
              d="M 500 906 C 458 872, 34 592, 34 300 C 34 118, 182 14, 342 14 C 426 14, 480 60, 500 120 C 520 60, 574 14, 658 14 C 818 14, 966 118, 966 300 C 966 592, 542 872, 500 906 Z"
              fill="none"
              stroke="url(#sora-heart-filigree)"
              strokeWidth="2.8"
              strokeDasharray="3 16"
              strokeLinecap="round"
            />

            {/* Outer slender solid gold contour */}
            <path
              d="M 500 894 C 462 862, 48 588, 48 303 C 48 128, 190 26, 344 26 C 426 26, 479 70, 500 130 C 521 70, 574 26, 656 26 C 810 26, 952 128, 952 303 C 952 588, 538 862, 500 894 Z"
              fill="none"
              stroke="url(#sora-heart-gold-main)"
              strokeWidth="2.6"
              strokeOpacity="0.65"
            />

            {/* Primary sculpted metallic gold & rose-gold rim */}
            <path
              d="M 500 878 C 467 848, 72 582, 72 308 C 72 145, 202 48, 348 48 C 426 48, 478 90, 500 148 C 522 90, 574 48, 652 48 C 798 48, 928 145, 928 308 C 928 582, 533 848, 500 878 Z"
              fill="none"
              stroke="url(#sora-heart-gold-main)"
              strokeWidth="12"
              strokeLinejoin="round"
            />

            {/* Luminous specular ivory-gold bevel highlight */}
            <path
              d="M 500 878 C 467 848, 72 582, 72 308 C 72 145, 202 48, 348 48 C 426 48, 478 90, 500 148 C 522 90, 574 48, 652 48 C 798 48, 928 145, 928 308 C 928 582, 533 848, 500 878 Z"
              fill="none"
              stroke="url(#sora-heart-bevel)"
              strokeWidth="3.2"
              strokeLinejoin="round"
            />

            {/* Inner delicate hairline rim framing Babacar & Sora */}
            <path
              d="M 500 858 C 470 830, 88 574, 88 310 C 88 158, 210 64, 349 64 C 424 64, 476 106, 500 162 C 524 106, 576 64, 651 64 C 790 64, 912 158, 912 310 C 912 574, 530 830, 500 858 Z"
              fill="none"
              stroke="#F7DFAC"
              strokeWidth="1.6"
              strokeOpacity="0.52"
            />

            {/* Delicate jewel stars perched around the heart */}
            <g aria-hidden="true">
              {/* Top cleft star */}
              <path
                d="M500 100 L506 124 L530 130 L506 136 L500 160 L494 136 L470 130 L494 124 Z"
                fill="#FFF4D8"
                className="sora-heart-twinkle"
              />
              {/* Bottom tip star */}
              <path
                d="M500 858 L504.5 876 L522 880.5 L504.5 885 L500 903 L495.5 885 L478 880.5 L495.5 876 Z"
                fill="#FFE9BC"
                className="sora-heart-twinkle"
                style={{ animationDelay: '1.1s' }}
              />
              {/* Left upper curve jewel */}
              <path
                d="M150 112 L153.5 125 L166.5 128.5 L153.5 132 L150 145 L146.5 132 L133.5 128.5 L146.5 125 Z"
                fill="#F7D59C"
                className="sora-heart-twinkle"
                style={{ animationDelay: '0.5s' }}
              />
              {/* Right upper curve jewel */}
              <path
                d="M850 112 L853.5 125 L866.5 128.5 L853.5 132 L850 145 L846.5 132 L833.5 128.5 L846.5 125 Z"
                fill="#F4A8AA"
                className="sora-heart-twinkle"
                style={{ animationDelay: '1.8s' }}
              />
              {/* Lower left glint dot */}
              <circle
                cx="188"
                cy="622"
                r="4.5"
                fill="#FFF0C8"
                className="sora-heart-twinkle"
                style={{ animationDelay: '0.9s' }}
              />
              {/* Lower right glint dot */}
              <circle
                cx="812"
                cy="622"
                r="4.5"
                fill="#F7B7B8"
                className="sora-heart-twinkle"
                style={{ animationDelay: '2.2s' }}
              />
            </g>
          </svg>
        </div>
      </div>

      {/* Bottom Transparent Lock Form with live time & date right above Accès verrouillé */}
      <main className="relative z-10 shrink-0 w-full max-w-[460px] mx-auto px-5 sm:px-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="text-center [text-shadow:0_1px_12px_rgba(0,0,0,0.72)]">
          {/* Live Time & Date positioned directly above Accès verrouillé */}
          <div className="select-none mb-2.5">
            <p className="font-display text-4xl sm:text-[46px] font-semibold tracking-tight text-white tabular-nums leading-none">
              {formatClockTime(now)}
            </p>
            <p className="mt-1 text-xs sm:text-[13px] font-medium capitalize text-white/90 leading-none">
              {formatClockDate(now)}
            </p>
          </div>

          {mode === 'loading' ? (
            <h1 className="font-display text-lg sm:text-xl font-semibold tracking-tight text-white">
              Vérification de l’accès...
            </h1>
          ) : mode === 'setup' ? (
            <>
              <h1 className="font-display text-lg sm:text-xl font-semibold tracking-tight text-white">
                Créez votre mot de passe
              </h1>
              <p className="mt-0.5 text-xs text-white/85">
                Définition unique pour sécuriser votre espace avec Sora (6 caractères min.).
              </p>
            </>
          ) : (
            <>
              <h1 className="font-display text-lg sm:text-xl font-semibold tracking-tight text-white">
                {unlocking ? 'Bienvenue Babacar…' : 'Accès verrouillé'}
              </h1>
              <p className="mt-0.5 text-xs text-white/85">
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
                  className="w-full min-h-[44px] pl-3.5 pr-10 py-2 text-sm rounded-xl bg-white/[0.06] hover:bg-white/[0.1] focus:bg-white/[0.12] border border-white/40 focus:border-[#F3D59B] text-white placeholder:text-white/65 backdrop-blur-[3px] focus:outline-none transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword
                      ? 'Masquer le mot de passe'
                      : 'Afficher le mot de passe'
                  }
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center rounded-lg text-white/75 hover:text-white cursor-pointer transition-colors"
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
                    className="w-full min-h-[44px] pl-3.5 pr-10 py-2 text-sm rounded-xl bg-white/[0.06] hover:bg-white/[0.1] focus:bg-white/[0.12] border border-white/40 focus:border-[#F3D59B] text-white placeholder:text-white/65 backdrop-blur-[3px] focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((prev) => !prev)}
                    aria-label={
                      showConfirm
                        ? 'Masquer la confirmation'
                        : 'Afficher la confirmation'
                    }
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center rounded-lg text-white/75 hover:text-white cursor-pointer transition-colors"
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
                className="rounded-xl bg-[#4A1219]/75 border border-[#F87171]/60 px-3 py-2 text-xs text-white text-center backdrop-blur-[3px]"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || unlocking}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl bg-white/[0.14] hover:bg-white/[0.24] border border-[#F3D59B]/80 text-white backdrop-blur-[4px] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-[#F3D59B] shrink-0" />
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
  );
}
