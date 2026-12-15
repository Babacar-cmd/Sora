import { useState } from 'react';
import {
  Eye,
  EyeOff,
  Lock,
  LogIn,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  User,
  UserPlus,
} from 'lucide-react';
import { BabacarAvatar } from './BabacarAvatar';
import { SoraAvatar } from './SoraAvatar';

export interface AccountProfile {
  displayName: string;
  identifier: string;
  createdAt: number;
}

interface BabacarAuthGateProps {
  hasAccount: boolean;
  checking: boolean;
  connectionError: string | null;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onRetryStatus: () => void;
  onAccountExists: () => void;
  onAuthenticated: (token: string, account: AccountProfile) => void;
}

export function BabacarAuthGate({
  hasAccount,
  checking,
  connectionError,
  theme,
  onToggleTheme,
  onRetryStatus,
  onAccountExists,
  onAuthenticated,
}: BabacarAuthGateProps) {
  const [displayName, setDisplayName] = useState('Babacar');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanId = identifier.trim();
    const cleanName = displayName.trim();

    if (!hasAccount) {
      if (cleanName.length < 2) {
        setError('Veuillez indiquer le nom de votre compte (au moins 2 caractères).');
        return;
      }
      if (cleanId.length < 3 || /\s/.test(cleanId)) {
        setError(
          'Veuillez choisir un identifiant ou une adresse e-mail valide (sans espace).'
        );
        return;
      }
      if (password.trim().length < 6) {
        setError('Le mot de passe doit contenir au moins 6 caractères.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Les deux mots de passe ne correspondent pas.');
        return;
      }
    } else {
      if (!cleanId) {
        setError('Veuillez saisir votre identifiant ou votre adresse e-mail.');
        return;
      }
      if (!password) {
        setError('Veuillez saisir votre mot de passe.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = hasAccount ? '/api/auth/login' : '/api/auth/register';
      const payload = hasAccount
        ? { identifier: cleanId, password }
        : { displayName: cleanName, identifier: cleanId, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        account?: AccountProfile;
        error?: string;
      };

      if (res.status === 409 && !hasAccount) {
        onAccountExists();
        setError(
          'Votre compte existe déjà. Connectez-vous avec votre identifiant et votre mot de passe.'
        );
        return;
      }

      if (!res.ok || !data.token || !data.account) {
        setError(
          data.error ||
            (hasAccount
              ? 'Identifiant ou mot de passe incorrect.'
              : 'Impossible de créer le compte pour le moment.')
        );
        return;
      }

      setPassword('');
      setConfirmPassword('');
      onAuthenticated(data.token, data.account);
    } catch {
      setError(
        'Le serveur met peut-être quelques secondes à démarrer. Patientez un instant puis réessayez.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen min-h-[100dvh] w-full flex flex-col bg-[#F6F6F3] dark:bg-[#0F1316] text-[#18181B] dark:text-[#F1F0EA] transition-colors">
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
              {hasAccount ? (
                <Lock className="w-3.5 h-3.5" />
              ) : (
                <UserPlus className="w-3.5 h-3.5" />
              )}
              <span>
                {checking
                  ? 'Connexion au serveur'
                  : hasAccount
                  ? 'Compte personnel de Babacar'
                  : 'Création du compte Babacar'}
              </span>
            </div>

            <h1 className="mt-2 font-serif text-2xl font-semibold text-[#18181B] dark:text-[#F5F4EF]">
              {hasAccount
                ? 'Connectez-vous avant de discuter'
                : 'Créez votre compte Babacar'}
            </h1>
            <p className="mt-1.5 text-sm text-[#52525B] dark:text-[#9CA3AF] leading-relaxed">
              {hasAccount
                ? 'Utilisez votre identifiant et votre mot de passe personnels pour ouvrir votre session avec Sora.'
                : 'Définissez votre identifiant et votre mot de passe personnels. Vous utiliserez ensuite ce compte avant chaque discussion avec Sora.'}
            </p>
          </div>

          {checking ? (
            <div className="py-6 text-center space-y-2">
              <p className="text-xs font-medium text-[#52525B] dark:text-[#CBD5E1]">
                Connexion au serveur Sora...
              </p>
              <p className="text-[11px] text-[#71717A] dark:text-[#9CA3AF]">
                Si le serveur était en veille, le réveil peut prendre 20 à 40 secondes.
              </p>
            </div>
          ) : connectionError ? (
            <div className="py-4 text-center space-y-4">
              <p
                role="alert"
                className="text-xs text-[#B91C1C] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#2C1618] border border-[#FECACA] dark:border-[#7F1D1D] rounded-xl px-3.5 py-3 leading-relaxed"
              >
                {connectionError}
              </p>
              <button
                type="button"
                onClick={onRetryStatus}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <RefreshCw className="w-4 h-4 shrink-0" />
                <span>Réessayer la connexion</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {!hasAccount && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="babacar-display-name"
                    className="block text-xs font-medium text-[#3F3F46] dark:text-[#CBD5E1]"
                  >
                    Nom du compte
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#71717A] dark:text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="babacar-display-name"
                      type="text"
                      autoComplete="name"
                      value={displayName}
                      onChange={(e) => {
                        setDisplayName(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="Ex. Babacar Mbow"
                      className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 text-sm bg-[#FAF9F6] dark:bg-[#101418] border border-[#DCDCD5] dark:border-[#2C353C] rounded-xl text-[#18181B] dark:text-[#F1F0EA] placeholder:text-[#71717A] dark:placeholder:text-[#7E8790] focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF] transition-colors"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="babacar-identifier"
                  className="block text-xs font-medium text-[#3F3F46] dark:text-[#CBD5E1]"
                >
                  Identifiant ou adresse e-mail
                </label>
                <input
                  id="babacar-identifier"
                  type="text"
                  autoComplete="username"
                  autoFocus
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Ex. babacar ou babacar@email.com"
                  className="w-full min-h-[46px] px-3.5 py-2.5 text-sm bg-[#FAF9F6] dark:bg-[#101418] border border-[#DCDCD5] dark:border-[#2C353C] rounded-xl text-[#18181B] dark:text-[#F1F0EA] placeholder:text-[#71717A] dark:placeholder:text-[#7E8790] focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF] transition-colors"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="babacar-password"
                  className="block text-xs font-medium text-[#3F3F46] dark:text-[#CBD5E1]"
                >
                  {hasAccount ? 'Mot de passe' : 'Choisir un mot de passe'}
                </label>
                <div className="relative">
                  <input
                    id="babacar-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={hasAccount ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder={
                      hasAccount
                        ? 'Saisissez votre mot de passe'
                        : 'Minimum 6 caractères'
                    }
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

              {!hasAccount && (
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
                    placeholder="Confirmez votre mot de passe"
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
                disabled={submitting || !identifier.trim() || !password}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-45 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {hasAccount ? (
                  <LogIn className="w-4 h-4 shrink-0" />
                ) : (
                  <UserPlus className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {submitting
                    ? hasAccount
                      ? 'Connexion...'
                      : 'Création du compte...'
                    : hasAccount
                    ? 'Se connecter à Sora'
                    : 'Créer mon compte'}
                </span>
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
