import { FormEvent, useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { BabacarAvatar } from './BabacarAvatar';
import { SoraAvatar } from './SoraAvatar';

interface AccessGateProps {
  mode: 'loading' | 'setup' | 'login';
  onAuthenticated: (token: string) => void;
  onRefreshStatus: () => Promise<void>;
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
    <div className="min-h-[100dvh] w-full bg-[#F6F6F3] dark:bg-[#0E1113] text-[#18181B] dark:text-[#F1F0EA] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-[430px] rounded-3xl bg-white dark:bg-[#151B1F] border border-[#E5E3DB] dark:border-[#242D33] shadow-[0_18px_50px_rgba(24,24,27,0.08)] dark:shadow-[0_22px_60px_rgba(0,0,0,0.45)] p-6 sm:p-8">
        <div className="flex flex-col items-center text-center">
          <div
            className="flex items-center justify-center gap-3 sm:gap-4"
            aria-label="Portraits de Babacar et Sora"
          >
            <div className="flex flex-col items-center gap-1.5">
              <BabacarAvatar size="lg" facing="right" />
              <span className="text-xs font-medium text-[#52525B] dark:text-[#A1A8B0]">
                Babacar
              </span>
            </div>

            <span
              aria-hidden="true"
              className="-mt-5 w-8 h-8 rounded-full bg-[#0F766E] text-white flex items-center justify-center ring-4 ring-white dark:ring-[#151B1F] shadow-sm shrink-0"
            >
              {mode === 'setup' ? (
                <KeyRound className="w-4 h-4" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
            </span>

            <div className="flex flex-col items-center gap-1.5">
              <SoraAvatar size="lg" pose="dialogue" facing="left" />
              <span className="text-xs font-medium text-[#52525B] dark:text-[#A1A8B0]">
                Sora
              </span>
            </div>
          </div>

          <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.09em] text-[#0F766E] dark:text-[#2DD4BF]">
            Espace privé · Babacar &amp; Sora
          </p>

          {mode === 'loading' ? (
            <div className="mt-3 space-y-2">
              <h1 className="text-xl font-semibold tracking-tight text-[#18181B] dark:text-[#F5F4EF]">
                Vérification de l’accès...
              </h1>
              <p className="text-sm text-[#6B6B73] dark:text-[#9CA3AF]">
                Un instant, nous préparons votre espace sécurisé.
              </p>
            </div>
          ) : mode === 'setup' ? (
            <>
              <h1 className="mt-2 text-xl sm:text-2xl font-semibold tracking-tight text-[#18181B] dark:text-[#F5F4EF]">
                Créez votre mot de passe
              </h1>
              <p className="mt-2 text-sm text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
                Définissez manuellement le mot de passe d’accès à votre espace de
                discussion avec Sora. Une fois enregistré, personne d’autre ne
                pourra créer de mot de passe ni entrer sans celui-ci.
              </p>
            </>
          ) : (
            <>
              <h1 className="mt-2 text-xl sm:text-2xl font-semibold tracking-tight text-[#18181B] dark:text-[#F5F4EF]">
                Accès verrouillé
              </h1>
              <p className="mt-2 text-sm text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
                Saisissez le mot de passe défini par Babacar pour ouvrir
                l’espace de discussion avec Sora.
              </p>
            </>
          )}
        </div>

        {mode !== 'loading' && (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="sora-access-password"
                className="block text-xs font-semibold text-[#3F3F46] dark:text-[#D4D4D8] mb-1.5"
              >
                {mode === 'setup'
                  ? 'Nouveau mot de passe (6 caractères min.)'
                  : 'Mot de passe de Babacar'}
              </label>
              <div className="relative">
                <input
                  id="sora-access-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'setup' ? 'new-password' : 'current-password'}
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
                  className="w-full min-h-[46px] pl-3.5 pr-11 py-2.5 text-sm rounded-xl bg-[#FAF9F6] dark:bg-[#101518] border border-[#DCDAD1] dark:border-[#2C353C] text-[#18181B] dark:text-[#F5F4EF] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF] transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword
                      ? 'Masquer le mot de passe'
                      : 'Afficher le mot de passe'
                  }
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#71717A] hover:text-[#18181B] dark:hover:text-[#F1F0EA] cursor-pointer"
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
                  className="block text-xs font-semibold text-[#3F3F46] dark:text-[#D4D4D8] mb-1.5"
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
                    className="w-full min-h-[46px] pl-3.5 pr-11 py-2.5 text-sm rounded-xl bg-[#FAF9F6] dark:bg-[#101518] border border-[#DCDAD1] dark:border-[#2C353C] text-[#18181B] dark:text-[#F5F4EF] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((prev) => !prev)}
                    aria-label={
                      showConfirm
                        ? 'Masquer la confirmation'
                        : 'Afficher la confirmation'
                    }
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#71717A] hover:text-[#18181B] dark:hover:text-[#F1F0EA] cursor-pointer"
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
                className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 leading-relaxed"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl bg-gradient-to-b from-[#117E75] to-[#0D665F] text-white hover:from-[#0F766E] hover:to-[#0B554F] disabled:opacity-60 transition-all shadow-[0_6px_18px_rgba(15,118,110,0.24)] cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                {submitting
                  ? 'Vérification...'
                  : mode === 'setup'
                  ? 'Définir le mot de passe et entrer'
                  : 'Déverrouiller l’espace'}
              </span>
            </button>

            <p className="text-[11px] text-center text-[#71717A] dark:text-[#8A9199] leading-relaxed pt-1">
              {mode === 'setup'
                ? 'Conservez bien ce mot de passe : la création est unique et définitivement verrouillée ensuite.'
                : 'La création d’un nouveau mot de passe est désactivée : seul le mot de passe de Babacar donne accès.'}
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
