import { useState } from 'react';
import { Eye, EyeOff, Lock, Moon, ShieldCheck, Sun } from 'lucide-react';
import { BabacarAvatar } from './BabacarAvatar';
import { SoraAvatar } from './SoraAvatar';

interface BabacarAuthGateProps {
  configured: boolean;
  checking: boolean;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onAuthenticated: (token: string) => void;
}

export function BabacarAuthGate({
  configured,
  checking,
  theme,
  onToggleTheme,
  onAuthenticated,
}: BabacarAuthGateProps) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = password.trim();
    if (!trimmed) {
      setError('Veuillez saisir le mot de passe.');
      return;
    }

    if (!configured) {
      if (trimmed.length < 6) {
        setError('Le mot de passe doit contenir au moins 6 caractères.');
        return;
      }
      if (trimmed !== confirmPassword.trim()) {
        setError('Les deux mots de passe ne correspondent pas.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = configured ? '/api/auth/login' : '/api/auth/setup';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: trimmed }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        error?: string;
      };
      if (!res.ok || !data.token) {
        setError(
          data.error ||
            'Mot de passe incorrect. Cet espace privé est réservé à Babacar.'
        );
        return;
      }
      setPassword('');
      setConfirmPassword('');
      onAuthenticated(data.token);
    } catch {
      setError('Impossible de joindre le serveur pour vérifier l’accès.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full flex flex-col bg-[#F6F6F3] dark:bg-[#0F1316] text-[#18181B] dark:text-[#F1F0EA] transition-colors">
      <header className="w-full px-5 sm:px-8 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-medium text-[#52525B] dark:text-[#9CA3AF]">
          <ShieldCheck className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
          <span>Espace privé · Sora &amp; Babacar</span>
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
          className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl border border-[#E4E2DA] dark:border-[#242C32] bg-white dark:bg-[#151A1E] text-[#52525B] dark:text-[#CBD5E1] hover:text-[#18181B] dark:hover:text-white transition-colors cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#151A1E] border border-[#E4E2DA] dark:border-[#252E35] shadow-[0_18px_50px_rgba(24,24,27,0.06)] dark:shadow-[0_20px_60px_rgba(0,0,0,0.45)] p-6 sm:p-8 space-y-6">
          <div className="flex flex-col items-center text-center">
            <div className="flex items-center justify-center gap-3">
              <BabacarAvatar size="lg" facing="right" />
              <SoraAvatar size="lg" pose="dialogue" facing="left" />
            </div>

            <div className="mt-4 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#0F766E] dark:text-[#2DD4BF]">
              <Lock className="w-3.5 h-3.5" />
              <span>
                {checking
                  ? 'Vérification de l’accès'
                  : configured
                  ? 'Accès réservé à Babacar'
                  : 'Configuration initiale'}
              </span>
            </div>

            <h1 className="mt-2 font-serif text-2xl font-semibold text-[#18181B] dark:text-[#F5F4EF]">
              {configured
                ? 'Bon retour, Babacar'
                : 'Protéger votre espace Sora'}
            </h1>
            <p className="mt-1.5 text-sm text-[#52525B] dark:text-[#9CA3AF] leading-relaxed">
              {configured
                ? 'Saisis ton mot de passe personnel pour retrouver Sora, ta mémoire et tes conversations privées.'
                : 'Définis le mot de passe personnel que seul Babacar utilisera pour déverrouiller cet espace.'}
            </p>
          </div>

          {checking ? (
            <div className="py-6 text-center text-xs text-[#71717A] dark:text-[#9CA3AF]">
              Chargement de la protection...
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="babacar-password"
                  className="block text-xs font-medium text-[#3F3F46] dark:text-[#CBD5E1]"
                >
                  {configured ? 'Mot de passe de Babacar' : 'Choisir le mot de passe'}
                </label>
                <div className="relative">
                  <input
                    id="babacar-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={configured ? 'current-password' : 'new-password'}
                    autoFocus
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Entrez votre mot de passe"
                    className="w-full min-h-[46px] pl-3.5 pr-11 py-2.5 text-sm bg-[#FAF9F6] dark:bg-[#101418] border border-[#DCDCD5] dark:border-[#2C353C] rounded-xl text-[#18181B] dark:text-[#F1F0EA] placeholder:text-[#71717A] dark:placeholder:text-[#7E8790] focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword
                        ? 'Masquer le mot de passe'
                        : 'Afficher le mot de passe'
                    }
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#71717A] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-[#F1F0EA] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {!configured && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="babacar-password-confirm"
                    className="block text-xs font-medium text-[#3F3F46] dark:text-[#CBD5E1]"
                  >
                    Confirmer le mot de passe
                  </label>
                  <input
                    id="babacar-password-confirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Confirmez le mot de passe"
                    className="w-full min-h-[46px] px-3.5 py-2.5 text-sm bg-[#FAF9F6] dark:bg-[#101418] border border-[#DCDCD5] dark:border-[#2C353C] rounded-xl text-[#18181B] dark:text-[#F1F0EA] placeholder:text-[#71717A] dark:placeholder:text-[#7E8790] focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF] transition-colors"
                  />
                </div>
              )}

              {error && (
                <p
                  role="alert"
                  className="text-xs text-[#B91C1C] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#2C1618] border border-[#FECACA] dark:border-[#7F1D1D] rounded-xl px-3.5 py-2.5 leading-relaxed"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting || !password.trim()}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-45 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <Lock className="w-4 h-4 shrink-0" />
                <span>
                  {submitting
                    ? 'Vérification...'
                    : configured
                    ? 'Déverrouiller Sora'
                    : 'Activer la protection'}
                </span>
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
