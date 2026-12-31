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

  // Auto-advance full-bleed Dakar landmark slideshow every 15 seconds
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
      {/* Layer 1: Full-bleed blurred atmospheric slideshow backdrop */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {DUO_PORTRAITS.map((slide, idx) => {
          const isActive = idx === activeIndex;
          if (failedIds[slide.id]) return null;
          return (
            <img
              key={`bg-${slide.id}`}
              src={slide.src}
              alt=""
              referrerPolicy="no-referrer"
              onError={() =>
                setFailedIds((prev) => ({ ...prev, [slide.id]: true }))
              }
              className={`absolute inset-0 w-full h-full object-cover object-center scale-110 blur-2xl transition-opacity duration-[1200ms] ease-out select-none ${
                isActive ? 'opacity-80' : 'opacity-0'
              }`}
            />
          );
        })}
      </div>

      {/* Layer 2: Crisp full portrait directly behind the transparent form */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden flex items-center justify-center">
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
              onError={() =>
                setFailedIds((prev) => ({ ...prev, [slide.id]: true }))
              }
              className={`absolute h-full w-full lg:w-auto lg:max-w-full object-cover lg:object-contain object-[50%_18%] lg:object-center sora-photo-mask-lg transition-opacity duration-[1200ms] ease-out select-none ${
                isActive ? 'opacity-100' : 'opacity-0'
              }`}
            />
          );
        })}
      </div>

      {/* Subtle golden motes drifting softly over the scene */}
      <DuoAmbientParticles effect="gold" enabled={effectsEnabled} />

      {/* Gentle top and bottom scrims strictly for crisp text contrast (no boxes, no shadows) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/55 via-black/22 to-transparent z-[6]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[44vh] min-h-[250px] max-h-[360px] bg-gradient-to-t from-black/82 via-black/48 to-transparent z-[6]"
      />

      {/* Top Bar: Transparent live clock & minimal slideshow controls */}
      <header className="relative z-10 shrink-0 w-full px-5 sm:px-8 pt-[max(1rem,env(safe-area-inset-top))] flex items-start justify-between gap-4">
        <div className="select-none">
          <p className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-white tabular-nums leading-none">
            {formatClockTime(now)}
          </p>
          <p className="mt-1 text-xs sm:text-[13px] font-medium capitalize text-white/85 leading-none">
            {formatClockDate(now)}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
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
            className="w-9 h-9 rounded-full bg-white/[0.08] hover:bg-white/[0.18] border border-white/30 text-white inline-flex items-center justify-center transition-colors cursor-pointer"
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
            className="w-9 h-9 rounded-full bg-white/[0.08] hover:bg-white/[0.18] border border-white/30 text-white inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            <Sparkles
              className={`w-3.5 h-3.5 ${
                effectsEnabled ? 'text-[#F3D59B]' : 'text-white/55'
              }`}
            />
          </button>
        </div>
      </header>

      {/* Open Center Space — 100% clear so Babacar & Sora's faces and landmark shine */}
      <div className="relative z-10 flex-1 min-h-0" aria-hidden="true" />

      {/* Bottom Transparent Lock Form */}
      <main className="relative z-10 shrink-0 w-full max-w-[480px] mx-auto px-5 sm:px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="text-center">

          {mode === 'loading' ? (
            <h1 className="mt-1 font-display text-xl sm:text-[22px] font-semibold tracking-tight text-white">
              Vérification de l’accès...
            </h1>
          ) : mode === 'setup' ? (
            <>
              <h1 className="mt-1 font-display text-xl sm:text-[22px] font-semibold tracking-tight text-white">
                Créez votre mot de passe
              </h1>
              <p className="mt-0.5 text-xs text-white/80">
                Définition unique pour sécuriser votre espace avec Sora (6 caractères min.).
              </p>
            </>
          ) : (
            <>
              <h1 className="mt-1 font-display text-xl sm:text-[22px] font-semibold tracking-tight text-white">
                {unlocking ? 'Bienvenue Babacar…' : 'Accès verrouillé'}
              </h1>
              <p className="mt-0.5 text-xs text-white/80">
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
