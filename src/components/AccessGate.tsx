import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  Snowflake,
  Sparkles,
} from 'lucide-react';
import { BabacarAvatar } from './BabacarAvatar';
import {
  DuoAmbientParticles,
  LOCK_SCREEN_PORTRAITS,
  getTimeOfDayMood,
  loadDuoEffectsEnabled,
  loadSelectedDuoPortrait,
  resolveActiveLockPortrait,
  saveDuoEffectsEnabled,
  saveSelectedDuoPortrait,
  type DuoLockSelection,
} from './DuoPortraitCatalog';
import { SoraAvatar } from './SoraAvatar';

interface AccessGateProps {
  mode: 'loading' | 'setup' | 'login';
  onAuthenticated: (token: string) => void;
  onRefreshStatus: () => Promise<void>;
}

/** Delicate geometric brass lattice corner ornament */
function BrassCorner({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      width="32"
      height="32"
      viewBox="0 0 32 32"
      fill="none"
      className={`pointer-events-none text-[#D4A364] ${className}`}
    >
      <path
        d="M4 20 V4 H20"
        stroke="currentColor"
        strokeWidth="1.15"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeOpacity="0.72"
      />
      <path
        d="M10 10 L15 5"
        stroke="currentColor"
        strokeWidth="0.9"
        strokeLinecap="round"
        strokeOpacity="0.45"
      />
      <rect
        x="2.6"
        y="2.6"
        width="3.2"
        height="3.2"
        transform="rotate(45 4.2 4.2)"
        fill="currentColor"
        fillOpacity="0.85"
      />
    </svg>
  );
}

/** Subtle geometric diamond emblem joining Babacar & Sora */
function SanctuaryCrest({
  mode,
}: {
  mode: 'loading' | 'setup' | 'login';
}) {
  return (
    <div className="relative flex flex-col items-center justify-center shrink-0 -mt-6">
      <div className="relative flex items-center justify-center">
        <svg
          aria-hidden="true"
          width="58"
          height="58"
          viewBox="0 0 58 58"
          fill="none"
          className="absolute pointer-events-none text-[#D4A364]/45"
        >
          <path
            d="M29 3 L55 29 L29 55 L3 29 Z"
            stroke="currentColor"
            strokeWidth="0.9"
          />
          <circle
            cx="29"
            cy="29"
            r="21"
            stroke="#2DD4BF"
            strokeOpacity="0.28"
            strokeWidth="0.8"
            strokeDasharray="2 3"
          />
        </svg>

        <span
          aria-hidden="true"
          className="relative z-10 w-10 h-10 rounded-full bg-gradient-to-br from-[#0F766E] via-[#135E63] to-[#1A3358] text-[#F5EFE2] flex items-center justify-center ring-2 ring-[#D4A364]/70 shadow-[0_8px_24px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.22)]"
        >
          {mode === 'setup' ? (
            <KeyRound className="w-4 h-4 text-[#F3D59B]" />
          ) : (
            <Lock className="w-4 h-4 text-[#F3D59B]" />
          )}
        </span>
      </div>
    </div>
  );
}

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
  const [artError, setArtError] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());
  const [selection, setSelection] = useState<DuoLockSelection>(() =>
    loadSelectedDuoPortrait()
  );
  const [effectsEnabled, setEffectsEnabled] = useState<boolean>(() =>
    loadDuoEffectsEnabled()
  );

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 20000);
    return () => window.clearInterval(id);
  }, []);

  const activePortrait = useMemo(
    () => resolveActiveLockPortrait(selection, now),
    [selection, now]
  );

  const mood = useMemo(() => getTimeOfDayMood(now), [now]);

  useEffect(() => {
    setArtError(false);
  }, [activePortrait.id]);

  const handleSelectPortrait = (next: DuoLockSelection) => {
    setSelection(next);
    saveSelectedDuoPortrait(next);
  };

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
      className={`relative min-h-[100dvh] w-full overflow-hidden bg-[#090F18] text-[#F5F2EA] flex items-center justify-center p-4 sm:p-6 lg:p-10 ${
        unlocking ? 'sora-unlocking' : ''
      }`}
    >
      {/* Full-bleed atmospheric backdrop matching active portrait */}
      {!artError && (
        <img
          src={activePortrait.src}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          onError={() => setArtError(true)}
          className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center scale-110 opacity-32 blur-xl select-none transition-opacity duration-500"
        />
      )}

      {/* Time-of-day atmospheric lighting veil */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 transition-all duration-700 ${mood.glowClass}`}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_84%_82%,rgba(15,118,110,0.26)_0%,rgba(194,139,78,0.12)_35%,transparent_66%)]"
      />
      {/* Signature woven diamond lattice texture */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 sora-motif-indigo opacity-55"
      />

      {/* Subtle ambient snowflakes (winter) or golden motes (other portraits) */}
      <DuoAmbientParticles
        effect={activePortrait.effect}
        enabled={effectsEnabled}
      />

      {/* Centerpiece Architectural Split Sanctuary Frame */}
      <main className="relative z-10 w-full max-w-[980px] rounded-[28px] overflow-hidden border border-[#D4A364]/28 bg-[#0C141F]/88 backdrop-blur-xl shadow-[0_32px_90px_rgba(0,0,0,0.68),0_0_0_1px_rgba(255,255,255,0.05)_inset] grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Top woven royal accent ribbon */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[3px] z-30 bg-gradient-to-r from-[#3B6CB7] via-[#2DD4BF] to-[#D4A364]"
        />

        {/* Left Portrait Showcase Panel (Desktop) */}
        <section
          aria-label="Portrait de Babacar et Sora"
          className="hidden lg:flex lg:col-span-6 relative min-h-[620px] overflow-hidden bg-gradient-to-br from-[#12223D] via-[#0E2B31] to-[#09121B]"
        >
          {!artError ? (
            <img
              key={activePortrait.id}
              src={activePortrait.src}
              alt={activePortrait.caption}
              referrerPolicy="no-referrer"
              onError={() => setArtError(true)}
              className={`absolute inset-0 w-full h-full object-cover ${activePortrait.objectPosition} sora-msg-enter`}
            />
          ) : (
            <div className="absolute inset-0 sora-motif-indigo opacity-80" />
          )}

          {/* Ambient particles inside portrait frame too */}
          <DuoAmbientParticles
            effect={activePortrait.effect}
            enabled={effectsEnabled}
          />

          {/* Soft bottom vignette strictly below portrait */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-52 bg-gradient-to-t from-[#070D16]/94 via-[#070D16]/58 to-transparent" />
          <div className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-[#0C141F]/55 to-transparent" />

          {/* Discrete effects toggle at top-left of portrait */}
          <button
            type="button"
            onClick={handleToggleEffects}
            aria-pressed={effectsEnabled}
            title={
              effectsEnabled
                ? 'Masquer les flocons / lueurs'
                : 'Afficher les flocons / lueurs'
            }
            className="absolute top-4 left-4 z-20 w-9 h-9 rounded-full bg-black/38 backdrop-blur-md border border-white/15 text-[#F5EFE2] hover:bg-black/58 inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            {activePortrait.effect === 'snow' ? (
              <Snowflake
                className={`w-4 h-4 ${
                  effectsEnabled ? 'text-[#BAE6FD]' : 'text-white/45'
                }`}
              />
            ) : (
              <Sparkles
                className={`w-4 h-4 ${
                  effectsEnabled ? 'text-[#F3D59B]' : 'text-white/45'
                }`}
              />
            )}
          </button>

          {/* Subtle brass corner bottom-left */}
          <BrassCorner className="absolute bottom-4 left-4 -rotate-90 opacity-60 z-10" />

          {/* Bottom caption + One-click portrait switcher */}
          <div className="relative z-10 mt-auto w-full px-7 pb-6">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#7CE8DA] tracking-[0.02em]">
                  {mood.momentLabel} · {activePortrait.label}
                </p>
                <p className="mt-1 text-xs text-[#E6E2D8]/90">
                  Babacar &amp; Sora · Français · Wolof · Anglais
                </p>
              </div>
              <div className="text-right shrink-0">
                <span className="block font-display text-2xl font-semibold tracking-tight text-[#FBF8F1]/95 tabular-nums leading-none">
                  {formatClockTime(now)}
                </span>
                <span className="mt-1 block text-[11px] font-medium capitalize text-[#E6E2D8]/85 leading-none">
                  {formatClockDate(now)}
                </span>
              </div>
            </div>

            <div className="mt-3.5 h-px w-full bg-gradient-to-r from-[#D4A364]/65 via-[#2DD4BF]/35 to-transparent" />

            {/* Compact Thumbnail Switcher */}
            <div
              role="group"
              aria-label="Choisir la photo de l’écran verrouillé"
              className="mt-3.5 flex items-center gap-1.5"
            >
              {LOCK_SCREEN_PORTRAITS.map((item) => {
                const active = selection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectPortrait(item.id)}
                    title={item.label}
                    aria-pressed={active}
                    className={`relative h-11 w-9 rounded-lg overflow-hidden border transition-all cursor-pointer shrink-0 ${
                      active
                        ? 'border-[#D4A364] ring-2 ring-[#D4A364]/45 scale-105'
                        : 'border-white/25 opacity-75 hover:opacity-100 hover:border-white/60'
                    }`}
                  >
                    <img
                      src={item.src}
                      alt={item.shortLabel}
                      referrerPolicy="no-referrer"
                      className={`w-full h-full object-cover ${item.objectPosition}`}
                    />
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => handleSelectPortrait('auto')}
                aria-pressed={selection === 'auto'}
                title="Changer automatiquement selon l’heure"
                className={`ml-auto h-9 px-2.5 rounded-lg inline-flex items-center gap-1 text-[11px] font-medium border backdrop-blur-md transition-colors cursor-pointer shrink-0 ${
                  selection === 'auto'
                    ? 'bg-[#0F766E]/90 border-[#2DD4BF]/70 text-white'
                    : 'bg-black/35 border-white/20 text-[#E6E2D8] hover:bg-black/55'
                }`}
              >
                <Clock className="w-3 h-3" />
                <span>Auto</span>
              </button>
            </div>
          </div>
        </section>

        {/* Right Vault Access Panel */}
        <section className="relative lg:col-span-6 p-6 sm:p-10 lg:p-11 flex flex-col justify-center bg-[radial-gradient(ellipse_at_top_right,rgba(45,212,191,0.08)_0%,rgba(12,20,31,0)_55%),radial-gradient(ellipse_at_bottom_left,rgba(212,163,100,0.08)_0%,rgba(12,20,31,0)_58%)]">
          {/* Subtle brass corners */}
          <BrassCorner className="absolute top-4 right-4 rotate-90 opacity-45" />
          <BrassCorner className="absolute bottom-4 left-4 -rotate-90 opacity-40 lg:hidden" />

          {/* Mobile Lock-Screen Portrait Header with Elegant Clock & Date */}
          {!artError && (
            <div className="lg:hidden relative -mx-6 -mt-6 sm:-mx-10 sm:-mt-10 mb-5 h-[430px] sm:h-[480px] overflow-hidden bg-[#0E1A2D]">
              <img
                key={activePortrait.id}
                src={activePortrait.src}
                alt={activePortrait.caption}
                referrerPolicy="no-referrer"
                onError={() => setArtError(true)}
                className={`w-full h-full object-cover ${activePortrait.objectPosition}`}
              />
              <DuoAmbientParticles
                effect={activePortrait.effect}
                enabled={effectsEnabled}
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-[#0C141F] via-[#0C141F]/68 to-transparent" />

              {/* Mobile Lock Screen Clock & Date centered below faces */}
              <div className="absolute bottom-[62px] sm:bottom-[68px] inset-x-0 z-10 text-center px-4 select-none">
                <p className="font-display text-[42px] sm:text-5xl font-semibold tracking-tight text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.68)] tabular-nums leading-none">
                  {formatClockTime(now)}
                </p>
                <p className="mt-1.5 text-xs font-medium capitalize text-[#F1ECDF] drop-shadow-[0_2px_10px_rgba(0,0,0,0.72)]">
                  {formatClockDate(now)}
                </p>
              </div>

              {/* Mobile Portrait Switcher Row */}
              <div className="absolute bottom-3 inset-x-0 px-4 flex items-center justify-center gap-1.5">
                {LOCK_SCREEN_PORTRAITS.map((item) => {
                  const active = selection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectPortrait(item.id)}
                      aria-label={item.label}
                      aria-pressed={active}
                      className={`h-8 w-7 rounded-md overflow-hidden border transition-all cursor-pointer shrink-0 ${
                        active
                          ? 'border-[#D4A364] ring-2 ring-[#D4A364]/45 scale-105'
                          : 'border-white/30 opacity-80'
                      }`}
                    >
                      <img
                        src={item.src}
                        alt=""
                        referrerPolicy="no-referrer"
                        className={`w-full h-full object-cover ${item.objectPosition}`}
                      />
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => handleSelectPortrait('auto')}
                  aria-pressed={selection === 'auto'}
                  className={`h-8 px-2 rounded-md text-[10.5px] font-medium border backdrop-blur-md cursor-pointer shrink-0 ${
                    selection === 'auto'
                      ? 'bg-[#0F766E]/90 border-[#2DD4BF]/70 text-white'
                      : 'bg-black/45 border-white/25 text-white/90'
                  }`}
                >
                  Auto
                </button>
                <button
                  type="button"
                  onClick={handleToggleEffects}
                  aria-label="Activer ou couper les flocons et lueurs"
                  className="h-8 w-8 rounded-md bg-black/45 border border-white/25 text-white inline-flex items-center justify-center cursor-pointer shrink-0"
                >
                  {activePortrait.effect === 'snow' ? (
                    <Snowflake
                      className={`w-3.5 h-3.5 ${
                        effectsEnabled ? 'text-[#BAE6FD]' : 'text-white/45'
                      }`}
                    />
                  ) : (
                    <Sparkles
                      className={`w-3.5 h-3.5 ${
                        effectsEnabled ? 'text-[#F3D59B]' : 'text-white/45'
                      }`}
                    />
                  )}
                </button>
              </div>
            </div>
          )}

          <div className="relative z-10 flex flex-col items-center text-center">
            {/* Framed Duo Portraits facing each other */}
            <div
              className="relative flex items-center justify-center gap-3.5 sm:gap-5 px-5 py-3.5 rounded-2xl bg-white/[0.03] border border-[#D4A364]/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]"
              aria-label="Portraits de Babacar et Sora"
            >
              <div className="flex flex-col items-center gap-1.5">
                <div className="relative p-[2.5px] rounded-full bg-gradient-to-tr from-[#2B4E8A] via-[#2DD4BF]/70 to-[#D4A364] shadow-[0_10px_24px_rgba(0,0,0,0.4)]">
                  <div className="rounded-full overflow-hidden bg-[#101A28] p-[2px]">
                    <BabacarAvatar size="lg" facing="right" />
                  </div>
                </div>
                <span className="text-xs font-medium tracking-[0.02em] text-[#E6E2D8]">
                  Babacar
                </span>
              </div>

              <SanctuaryCrest mode={mode} />

              <div className="flex flex-col items-center gap-1.5">
                <div className="relative p-[2.5px] rounded-full bg-gradient-to-tr from-[#0F766E] via-[#2DD4BF] to-[#D4A364] shadow-[0_10px_24px_rgba(0,0,0,0.4)]">
                  <div className="rounded-full overflow-hidden bg-[#0E1E21] p-[2px]">
                    <SoraAvatar size="lg" pose="dialogue" facing="left" />
                  </div>
                </div>
                <span className="text-xs font-medium tracking-[0.02em] text-[#E6E2D8]">
                  Sora
                </span>
              </div>
            </div>

            <div className="mt-5 flex items-center gap-2.5 text-[11px] font-medium tracking-[0.06em] text-[#E2C088]">
              <span className="h-px w-6 bg-gradient-to-r from-transparent to-[#D4A364]/70" />
              <span>{mood.greeting}</span>
              <span className="h-px w-6 bg-gradient-to-l from-transparent to-[#D4A364]/70" />
            </div>

            {mode === 'loading' ? (
              <div className="mt-3 space-y-2">
                <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[#FBF8F1]">
                  Vérification de l’accès...
                </h1>
                <p className="text-sm text-[#A9B5C2] leading-relaxed">
                  Un instant, nous préparons votre espace sécurisé.
                </p>
              </div>
            ) : mode === 'setup' ? (
              <>
                <h1 className="mt-2 font-display text-2xl sm:text-[26px] font-semibold tracking-tight text-[#FBF8F1]">
                  Créez votre mot de passe
                </h1>
                <p className="mt-2 text-[13.5px] text-[#B4C0CC] leading-relaxed max-w-sm">
                  Définissez manuellement le mot de passe d’accès à votre espace
                  de discussion avec Sora. Une fois enregistré, personne d’autre
                  ne pourra créer de mot de passe ni entrer sans celui-ci.
                </p>
              </>
            ) : (
              <>
                <h1 className="mt-2 font-display text-2xl sm:text-[26px] font-semibold tracking-tight text-[#FBF8F1]">
                  {unlocking ? 'Bienvenue Babacar…' : 'Accès verrouillé'}
                </h1>
                <p className="mt-2 text-[13.5px] text-[#B4C0CC] leading-relaxed max-w-sm">
                  {unlocking
                    ? 'Ouverture de votre espace privé avec Sora.'
                    : 'Saisissez le mot de passe défini par Babacar pour ouvrir l’espace de discussion avec Sora.'}
                </p>
              </>
            )}
          </div>

          {mode !== 'loading' && (
            <form onSubmit={handleSubmit} className="relative z-10 mt-6 space-y-4">
              <div>
                <label
                  htmlFor="sora-access-password"
                  className="block text-xs font-medium text-[#D9DFDF] mb-1.5"
                >
                  {mode === 'setup'
                    ? 'Nouveau mot de passe (6 caractères min.)'
                    : 'Mot de passe de Babacar'}
                </label>
                <div className="relative">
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
                        ? 'Choisissez un mot de passe solide'
                        : 'Entrez le mot de passe'
                    }
                    className="w-full min-h-[48px] pl-4 pr-11 py-2.5 text-sm rounded-xl bg-[#09101A]/90 border border-[#2A3A4E] text-[#FBF8F1] placeholder:text-[#6E8095] focus:outline-none focus:border-[#D4A364]/80 focus:shadow-[0_0_0_3px_rgba(212,163,100,0.14)] transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword
                        ? 'Masquer le mot de passe'
                        : 'Afficher le mot de passe'
                    }
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#8A9BB0] hover:text-[#F5EFE2] cursor-pointer transition-colors"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {mode === 'setup' && (
                <div>
                  <label
                    htmlFor="sora-access-confirm"
                    className="block text-xs font-medium text-[#D9DFDF] mb-1.5"
                  >
                    Confirmer le mot de passe
                  </label>
                  <div className="relative">
                    <input
                      id="sora-access-confirm"
                      type={showConfirm ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={6}
                      maxLength={128}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Ressaisissez votre mot de passe"
                      className="w-full min-h-[48px] pl-4 pr-11 py-2.5 text-sm rounded-xl bg-[#09101A]/90 border border-[#2A3A4E] text-[#FBF8F1] placeholder:text-[#6E8095] focus:outline-none focus:border-[#D4A364]/80 focus:shadow-[0_0_0_3px_rgba(212,163,100,0.14)] transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((prev) => !prev)}
                      aria-label={
                        showConfirm
                          ? 'Masquer la confirmation'
                          : 'Afficher la confirmation'
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#8A9BB0] hover:text-[#F5EFE2] cursor-pointer transition-colors"
                    >
                      {showConfirm ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="rounded-xl bg-[#3D151B]/80 border border-[#E06C75]/45 px-3.5 py-2.5 text-xs text-[#FFD3D6] leading-relaxed"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || unlocking}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold rounded-xl bg-gradient-to-r from-[#0F766E] via-[#126C72] to-[#1A3B63] text-[#FBF8F1] border border-[#D4A364]/35 hover:border-[#D4A364]/65 hover:brightness-110 disabled:opacity-60 transition-all shadow-[0_10px_28px_rgba(15,118,110,0.32),inset_0_1px_0_rgba(255,255,255,0.18)] cursor-pointer"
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

              <p className="text-[11px] text-center text-[#8B9BAD] leading-relaxed pt-1">
                {mode === 'setup'
                  ? 'Conservez bien ce mot de passe : la création est unique et définitivement verrouillée ensuite.'
                  : 'La création d’un nouveau mot de passe est désactivée : seul le mot de passe de Babacar donne accès.'}
              </p>
            </form>
          )}
        </section>
      </main>
    </div>
  );
}
