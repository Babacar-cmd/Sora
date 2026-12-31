import { FormEvent, useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import winterPortrait from '../assets/images/babacar_sora_winter_embrace_1798679100509.jpg';
import { BabacarAvatar } from './BabacarAvatar';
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
        {/* Fine concentric brass/teal arcs */}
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
  const [error, setError] = useState<string | null>(null);
  const [artError, setArtError] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || mode === 'loading') return;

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
        // If another request already defined the password, switch smoothly to login view
        if (res.status === 403 || res.status === 409) {
          setPassword('');
          setConfirmPassword('');
          await onRefreshStatus();
        }
        return;
      }

      setPassword('');
      setConfirmPassword('');
      onAuthenticated(data.token);
    } catch {
      setError('Erreur réseau. Vérifiez votre connexion puis réessayez.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-[100dvh] w-full overflow-hidden bg-[#090F18] text-[#F5F2EA] flex items-center justify-center p-4 sm:p-6 lg:p-10">
      {/* Full-bleed atmospheric backdrop */}
      {!artError && (
        <img
          src={winterPortrait}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          onError={() => setArtError(true)}
          className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center scale-110 opacity-32 blur-xl select-none"
        />
      )}

      {/* Deep indigo / lagoon teal twilight veil over backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_22%_18%,rgba(30,58,95,0.68)_0%,rgba(9,15,24,0.88)_56%,rgba(5,10,16,0.96)_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_84%_82%,rgba(15,118,110,0.28)_0%,rgba(194,139,78,0.12)_35%,transparent_66%)]"
      />
      {/* Signature woven diamond lattice texture */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 sora-motif-indigo opacity-60"
      />

      {/* Centerpiece Architectural Split Sanctuary Frame */}
      <main className="relative z-10 w-full max-w-[960px] rounded-[28px] overflow-hidden border border-[#D4A364]/28 bg-[#0C141F]/88 backdrop-blur-xl shadow-[0_32px_90px_rgba(0,0,0,0.68),0_0_0_1px_rgba(255,255,255,0.05)_inset] grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Top woven royal accent ribbon (indigo -> lagoon teal -> brushed gold) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[3px] z-30 bg-gradient-to-r from-[#3B6CB7] via-[#2DD4BF] to-[#D4A364]"
        />

        {/* Left Portrait Showcase Panel (Desktop) */}
        <section
          aria-label="Portrait de Babacar et Sora"
          className="hidden lg:flex lg:col-span-6 relative min-h-[600px] overflow-hidden bg-gradient-to-br from-[#12223D] via-[#0E2B31] to-[#09121B]"
        >
          {!artError ? (
            <img
              src={winterPortrait}
              alt="Babacar et Sora debout en habits d’hiver indigo assortis, s’enlaçant avec un sourire doux"
              referrerPolicy="no-referrer"
              onError={() => setArtError(true)}
              className="absolute inset-0 w-full h-full object-cover object-[50%_18%]"
            />
          ) : (
            <div className="absolute inset-0 sora-motif-indigo opacity-80" />
          )}

          {/* Soft bottom vignette strictly below the portrait for gentle caption legibility */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#070D16]/90 via-[#070D16]/42 to-transparent" />
          <div className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-[#0C141F]/55 to-transparent" />

          {/* Subtle brass bottom corners only (clean open sky above their heads) */}
          <BrassCorner className="absolute bottom-4 left-4 -rotate-90 opacity-65" />

          <div className="relative z-10 mt-auto w-full px-8 pb-7">
            <div className="flex items-center gap-2 text-xs text-[#E8D5B0]/95 font-medium tracking-[0.02em]">
              <span>Babacar &amp; Sora</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#7CE8DA]">Français</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#7CE8DA]">Wolof</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#7CE8DA]">Anglais</span>
            </div>
            <div className="mt-2 h-px w-20 bg-gradient-to-r from-[#D4A364] via-[#2DD4BF]/70 to-transparent" />
          </div>
        </section>

        {/* Right Vault Access Panel */}
        <section className="relative lg:col-span-6 p-6 sm:p-10 lg:p-11 flex flex-col justify-center bg-[radial-gradient(ellipse_at_top_right,rgba(45,212,191,0.08)_0%,rgba(12,20,31,0)_55%),radial-gradient(ellipse_at_bottom_left,rgba(212,163,100,0.08)_0%,rgba(12,20,31,0)_58%)]">
          {/* Subtle brass corners on right frame */}
          <BrassCorner className="absolute top-4 right-4 rotate-90 opacity-45" />
          <BrassCorner className="absolute bottom-4 left-4 -rotate-90 opacity-40 lg:hidden" />

          {/* Mobile Portrait Header */}
          {!artError && (
            <div className="lg:hidden relative -mx-6 -mt-6 sm:-mx-10 sm:-mt-10 mb-6 h-72 sm:h-80 overflow-hidden bg-[#0E1A2D]">
              <img
                src={winterPortrait}
                alt="Babacar et Sora debout en habits d’hiver indigo assortis, s’enlaçant avec un sourire doux"
                referrerPolicy="no-referrer"
                onError={() => setArtError(true)}
                className="w-full h-full object-cover object-[50%_18%]"
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0C141F] via-[#0C141F]/50 to-transparent" />
            </div>
          )}

          <div className="relative z-10 flex flex-col items-center text-center">
            {/* Framed Duo Portraits facing each other */}
            <div
              className="relative flex items-center justify-center gap-3.5 sm:gap-5 px-5 py-4 rounded-2xl bg-white/[0.03] border border-[#D4A364]/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]"
              aria-label="Portraits de Babacar et Sora"
            >
              <div className="flex flex-col items-center gap-2">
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

              <div className="flex flex-col items-center gap-2">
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

            <div className="mt-6 flex items-center gap-2.5 text-[11px] font-medium tracking-[0.06em] text-[#E2C088]">
              <span className="h-px w-6 bg-gradient-to-r from-transparent to-[#D4A364]/70" />
              <span>Espace privé · Babacar &amp; Sora</span>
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
                <h1 className="mt-2.5 font-display text-2xl sm:text-[26px] font-semibold tracking-tight text-[#FBF8F1]">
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
                <h1 className="mt-2.5 font-display text-2xl sm:text-[26px] font-semibold tracking-tight text-[#FBF8F1]">
                  Accès verrouillé
                </h1>
                <p className="mt-2 text-[13.5px] text-[#B4C0CC] leading-relaxed max-w-sm">
                  Saisissez le mot de passe défini par Babacar pour ouvrir
                  l’espace de discussion avec Sora.
                </p>
              </>
            )}
          </div>

          {mode !== 'loading' && (
            <form onSubmit={handleSubmit} className="relative z-10 mt-7 space-y-4">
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
                disabled={submitting}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold rounded-xl bg-gradient-to-r from-[#0F766E] via-[#126C72] to-[#1A3B63] text-[#FBF8F1] border border-[#D4A364]/35 hover:border-[#D4A364]/65 hover:brightness-110 disabled:opacity-60 transition-all shadow-[0_10px_28px_rgba(15,118,110,0.32),inset_0_1px_0_rgba(255,255,255,0.18)] cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-[#F3D59B] shrink-0" />
                <span>
                  {submitting
                    ? 'Vérification...'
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
