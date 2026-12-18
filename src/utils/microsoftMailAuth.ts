import type { ExternalMailSessionInfo } from '../types/sora';
import { getAuthHeaders, setImapSession } from './authSession';

export class MicrosoftOAuthConnectError extends Error {
  readonly code: 'not_configured' | 'popup_blocked' | 'cancelled' | 'failed';
  readonly callbackUrl?: string;
  readonly missingVars?: string[];

  constructor(
    message: string,
    code: MicrosoftOAuthConnectError['code'],
    extra?: { callbackUrl?: string; missingVars?: string[] }
  ) {
    super(message);
    this.name = 'MicrosoftOAuthConnectError';
    this.code = code;
    this.callbackUrl = extra?.callbackUrl;
    this.missingVars = extra?.missingVars;
  }
}

export async function connectMicrosoftOAuthPopup(
  requestedEmail?: string
): Promise<ExternalMailSessionInfo> {
  const qs = requestedEmail?.trim()
    ? `?email=${encodeURIComponent(requestedEmail.trim().toLowerCase())}`
    : '';
  const urlRes = await fetch(`/api/email/microsoft/auth/url${qs}`, {
    headers: getAuthHeaders(),
  });
  const urlData = (await urlRes.json().catch(() => ({}))) as {
    url?: string;
    configured?: boolean;
    callbackUrl?: string;
    missingVars?: string[];
    error?: string;
  };

  if (!urlRes.ok || !urlData.url) {
    throw new MicrosoftOAuthConnectError(
      urlData.error ||
        'Connexion Microsoft OAuth non disponible sur ce serveur.',
      urlData.configured === false ? 'not_configured' : 'failed',
      {
        callbackUrl: urlData.callbackUrl,
        missingVars: urlData.missingVars,
      }
    );
  }

  const width = 520;
  const height = 650;
  const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
  const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
  const popup = window.open(
    urlData.url,
    'sora_microsoft_oauth',
    `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
  );

  if (!popup) {
    throw new MicrosoftOAuthConnectError(
      'La fenêtre de connexion Microsoft a été bloquée par votre navigateur. Autorisez les fenêtres pop-up pour ce site.',
      'popup_blocked'
    );
  }

  return new Promise<ExternalMailSessionInfo>((resolve, reject) => {
    let settled = false;
    let pollTimer: number | null = null;
    let timeoutTimer: number | null = null;

    const cleanup = () => {
      window.removeEventListener('message', handleMessage);
      if (pollTimer !== null) window.clearInterval(pollTimer);
      if (timeoutTimer !== null) window.clearTimeout(timeoutTimer);
    };

    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.source !== popup) return;
      const data = event.data as {
        type?: string;
        provider?: string;
        error?: string;
        session?: ExternalMailSessionInfo;
      } | null;
      if (!data || data.provider !== 'microsoft') return;

      if (data.type === 'OAUTH_AUTH_SUCCESS' && data.session) {
        settled = true;
        cleanup();
        try {
          popup.close();
        } catch {
          // ignore
        }
        setImapSession(data.session);
        resolve(data.session);
      } else if (data.type === 'OAUTH_AUTH_ERROR') {
        settled = true;
        cleanup();
        try {
          popup.close();
        } catch {
          // ignore
        }
        reject(
          new MicrosoftOAuthConnectError(
            data.error || 'Connexion Microsoft annulée ou refusée.',
            'cancelled'
          )
        );
      }
    };

    window.addEventListener('message', handleMessage);

    pollTimer = window.setInterval(() => {
      if (settled) return;
      if (popup.closed) {
        settled = true;
        cleanup();
        reject(
          new MicrosoftOAuthConnectError(
            'Fenêtre de connexion Microsoft fermée avant la fin.',
            'cancelled'
          )
        );
      }
    }, 400);

    timeoutTimer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      try {
        popup.close();
      } catch {
        // ignore
      }
      reject(
        new MicrosoftOAuthConnectError(
          'Délai de connexion Microsoft dépassé. Réessayez.',
          'cancelled'
        )
      );
    }, 180000);
  });
}
