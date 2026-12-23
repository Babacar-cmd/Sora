import { useState } from 'react';
import { AlertCircle, Check, Copy, ExternalLink } from 'lucide-react';
import type { GmailPopupAuthError } from '../utils/gmailAuth';

interface GoogleAuthErrorHelpProps {
  message: string;
  popupError?: GmailPopupAuthError | null;
}

export function GoogleAuthErrorHelp({
  message,
  popupError,
}: GoogleAuthErrorHelpProps) {
  const [copied, setCopied] = useState(false);

  const isUnauthorizedDomain = popupError?.code === 'auth/unauthorized-domain';
  const isTestUserBlock =
    popupError?.code === 'auth/access-denied' ||
    popupError?.code === 'auth/popup-closed-by-user' ||
    popupError?.code === 'auth/cancelled-popup-request';

  const copyTarget = isUnauthorizedDomain
    ? popupError.hostname
    : popupError?.firebaseProjectId || '';

  const handleCopy = async () => {
    if (!copyTarget) return;
    try {
      await navigator.clipboard.writeText(copyTarget);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard fallback ignored
    }
  };

  if (!isUnauthorizedDomain && !isTestUserBlock) {
    return (
      <p className="text-xs text-[#B91C1C] dark:text-[#FCA5A5] max-w-lg flex items-start gap-2 text-left rounded-xl border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2C1618] px-3.5 py-2.5">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
        <span>{message}</span>
      </p>
    );
  }

  return (
    <div className="w-full max-w-xl rounded-2xl border border-[#F5C2C7] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#221416] p-4 sm:p-5 text-left space-y-3">
      <div className="flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 text-[#B91C1C] dark:text-[#FCA5A5] shrink-0 mt-0.5" />
        <div className="min-w-0 flex-1">
          <h3 className="text-xs sm:text-sm font-semibold text-[#991B1B] dark:text-[#FECACA]">
            {isUnauthorizedDomain
              ? 'Domaine à autoriser dans Firebase pour activer Google Meet'
              : 'Autorisation du compte Google requise'}
          </h3>
          <p className="mt-1 text-xs text-[#7F1D1D] dark:text-[#FCA5A5] leading-relaxed">
            {message}
          </p>
        </div>
      </div>

      {isUnauthorizedDomain && popupError && (
        <div className="rounded-xl border border-[#F5C2C7]/80 dark:border-[#5E2226] bg-white/80 dark:bg-[#171113] p-3 space-y-2.5">
          <ol className="text-xs text-[#3F3F46] dark:text-[#D4D4D8] space-y-1 list-decimal list-inside">
            <li>
              Copie le domaine :{' '}
              <code className="font-mono font-semibold text-[#18181B] dark:text-[#F5F4EF] break-all">
                {popupError.hostname}
              </code>
            </li>
            <li>
              Ouvre <strong>Firebase → Authentication → Settings → Domaines autorisés</strong> et ajoute-le.
            </li>
            <li>Reviens ici et clique sur <strong>Se connecter avec Google</strong>.</li>
          </ol>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DCDAD1] dark:border-[#3A434A] bg-white dark:bg-[#1D2429] text-[#18181B] dark:text-[#F5F4EF] hover:bg-[#F5F4F0] dark:hover:bg-[#263038] cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                  <span>Domaine copié</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copier le domaine</span>
                </>
              )}
            </button>
            <a
              href={popupError.authorizedDomainsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Ouvrir Firebase → Domaines autorisés</span>
            </a>
          </div>
          <p className="text-[11px] text-[#71717A] dark:text-[#9CA3AF]">
            Note : IMAP concerne uniquement la messagerie e-mail et ne fonctionne pas pour Google Meet ni Google Calendar.
          </p>
        </div>
      )}

      {isTestUserBlock && popupError && (
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={popupError.oauthTestUsersUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Ouvrir Google Cloud → Utilisateurs testeurs</span>
          </a>
          <a
            href={popupError.authorizedDomainsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DCDAD1] dark:border-[#3A434A] bg-white dark:bg-[#1D2429] text-[#18181B] dark:text-[#F5F4EF] hover:bg-[#F5F4F0] dark:hover:bg-[#263038]"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Domaines autorisés Firebase</span>
          </a>
        </div>
      )}
    </div>
  );
}
