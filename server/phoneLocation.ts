import crypto from 'node:crypto';
import type {
  PhoneLocationCoordinates,
  PhoneLocationShare,
} from '../src/types/sora.ts';

const DEFAULT_TTL_MINUTES = 60;
const MIN_TTL_MINUTES = 5;
const MAX_TTL_MINUTES = 24 * 60;
const MAX_SHARES = 100;

interface StoredLocationRecord {
  id: string;
  slug: string;
  targetPhone?: string;
  label: string;
  createdAt: number;
  expiresAt: number;
  sharedAt?: number;
  coordinates?: PhoneLocationCoordinates;
}

const globalLocationStore = globalThis as typeof globalThis & {
  __soraPhoneLocationShares?: Map<string, StoredLocationRecord>;
};

const shares = (globalLocationStore.__soraPhoneLocationShares ??= new Map());

function cleanupExpired() {
  const now = Date.now();
  for (const [id, rec] of shares.entries()) {
    // Keep expired records for 24h after expiry so owner sees status, then prune
    if (now > rec.expiresAt + 24 * 60 * 60 * 1000) {
      shares.delete(id);
    }
  }
  while (shares.size >= MAX_SHARES) {
    const firstKey = shares.keys().next().value;
    if (!firstKey) break;
    shares.delete(firstKey);
  }
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizePhoneLabel(raw?: string): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim().replace(/[^\d+\s()\-./]/g, '').slice(0, 32);
  return cleaned || undefined;
}

function toPublicView(rec: StoredLocationRecord): PhoneLocationShare {
  const now = Date.now();
  const status: PhoneLocationShare['status'] = rec.coordinates
    ? 'shared'
    : now > rec.expiresAt
    ? 'expired'
    : 'pending';
  return {
    id: rec.id,
    slug: rec.slug,
    shareUrl: `/loc/${rec.slug}`,
    targetPhone: rec.targetPhone,
    label: rec.label,
    status,
    coordinates: rec.coordinates,
    createdAt: rec.createdAt,
    expiresAt: rec.expiresAt,
    sharedAt: rec.sharedAt,
  };
}

export class PhoneLocationError extends Error {
  code: 'not_found' | 'expired' | 'invalid_coordinates' | 'already_shared';
  status: number;

  constructor(
    code: PhoneLocationError['code'],
    message: string,
    status = 400
  ) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export function createPhoneLocationShare(input?: {
  phoneNumber?: string;
  label?: string;
  ttlMinutes?: number;
}): PhoneLocationShare {
  cleanupExpired();
  const now = Date.now();
  const ttlRaw =
    typeof input?.ttlMinutes === 'number' && Number.isFinite(input.ttlMinutes)
      ? Math.round(input.ttlMinutes)
      : DEFAULT_TTL_MINUTES;
  const ttlMinutes = Math.min(MAX_TTL_MINUTES, Math.max(MIN_TTL_MINUTES, ttlRaw));
  const id = `loc-${crypto.randomUUID()}`;
  const slug = crypto.randomBytes(12).toString('base64url');
  const targetPhone = sanitizePhoneLabel(input?.phoneNumber);
  const rawLabel = typeof input?.label === 'string' ? input.label.trim() : '';
  const label = (
    rawLabel ||
    (targetPhone ? `Position partagée · ${targetPhone}` : 'Demande de position avec accord')
  ).slice(0, 120);

  const rec: StoredLocationRecord = {
    id,
    slug,
    targetPhone,
    label,
    createdAt: now,
    expiresAt: now + ttlMinutes * 60 * 1000,
  };
  shares.set(id, rec);
  return toPublicView(rec);
}

export function listPhoneLocationShares(): PhoneLocationShare[] {
  cleanupExpired();
  return Array.from(shares.values())
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 30)
    .map(toPublicView);
}

export function getPhoneLocationShareById(id: string): PhoneLocationShare | null {
  const rec = shares.get(id.trim());
  return rec ? toPublicView(rec) : null;
}

export function getPhoneLocationShareBySlug(
  slug: string
): PhoneLocationShare | null {
  const clean = slug.trim();
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(clean)) return null;
  for (const rec of shares.values()) {
    if (rec.slug === clean) return toPublicView(rec);
  }
  return null;
}

export function deletePhoneLocationShare(id: string): boolean {
  return shares.delete(id.trim());
}

export function submitConsentLocation(
  slug: string,
  payload: {
    lat?: unknown;
    lng?: unknown;
    accuracyMeters?: unknown;
    altitudeMeters?: unknown;
    headingDeg?: unknown;
    speedMps?: unknown;
  }
): PhoneLocationShare {
  const clean = slug.trim();
  let targetRec: StoredLocationRecord | null = null;
  for (const rec of shares.values()) {
    if (rec.slug === clean) {
      targetRec = rec;
      break;
    }
  }
  if (!targetRec) {
    throw new PhoneLocationError(
      'not_found',
      'Ce lien de partage de position est introuvable ou a été révoqué.',
      404
    );
  }
  const now = Date.now();
  if (now > targetRec.expiresAt) {
    throw new PhoneLocationError(
      'expired',
      'Ce lien de partage de position a expiré.',
      410
    );
  }
  const lat = typeof payload.lat === 'number' ? payload.lat : Number.NaN;
  const lng = typeof payload.lng === 'number' ? payload.lng : Number.NaN;
  const accuracyMeters =
    typeof payload.accuracyMeters === 'number' ? payload.accuracyMeters : 0;
  if (
    !Number.isFinite(lat) ||
    lat < -90 ||
    lat > 90 ||
    !Number.isFinite(lng) ||
    lng < -180 ||
    lng > 180 ||
    !Number.isFinite(accuracyMeters) ||
    accuracyMeters < 0 ||
    accuracyMeters > 1_000_000
  ) {
    throw new PhoneLocationError(
      'invalid_coordinates',
      'Coordonnées GPS invalides.',
      400
    );
  }
  const altitudeMeters =
    typeof payload.altitudeMeters === 'number' &&
    Number.isFinite(payload.altitudeMeters)
      ? Math.round(payload.altitudeMeters * 10) / 10
      : null;
  const headingDeg =
    typeof payload.headingDeg === 'number' &&
    Number.isFinite(payload.headingDeg)
      ? Math.round(payload.headingDeg * 10) / 10
      : null;
  const speedMps =
    typeof payload.speedMps === 'number' &&
    Number.isFinite(payload.speedMps) &&
    payload.speedMps >= 0
      ? Math.round(payload.speedMps * 10) / 10
      : null;

  targetRec.coordinates = {
    lat: Math.round(lat * 1_000_000) / 1_000_000,
    lng: Math.round(lng * 1_000_000) / 1_000_000,
    accuracyMeters: Math.round(accuracyMeters),
    altitudeMeters,
    headingDeg,
    speedMps,
    capturedAt: now,
  };
  targetRec.sharedAt = now;
  return toPublicView(targetRec);
}

export function renderConsentLocationPageHtml(
  share: PhoneLocationShare | null
): string {
  if (!share) {
    return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Lien introuvable · Sora</title>
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;background:#F6F6F3;color:#18181B;margin:0;padding:24px;display:flex;min-height:100vh;align-items:center;justify-content:center;box-sizing:border-box}
    .card{max-width:440px;width:100%;background:#fff;border:1px solid #E6E5DF;border-radius:16px;padding:28px;text-align:center}
    h1{font-size:20px;margin:0 0 8px}
    p{font-size:14px;color:#52525B;line-height:1.5;margin:0}
  </style>
</head>
<body>
  <main class="card">
    <h1>Lien introuvable ou révoqué</h1>
    <p>Cette demande de partage de position n’est plus disponible. Aucune donnée de localisation n’a été collectée.</p>
  </main>
</body>
</html>`;
  }

  const safeTitle = escapeHtml(share.label);
  const safePhone = share.targetPhone ? escapeHtml(share.targetPhone) : '';
  const safeSlug = escapeHtml(share.slug);
  const isExpired = share.status === 'expired';
  const alreadyShared = share.status === 'shared';
  const expiresLabel = escapeHtml(
    new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(share.expiresAt))
  );

  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Partage de position avec accord · Sora</title>
  <style>
    body{font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#F6F6F3;color:#18181B;margin:0;padding:20px;display:flex;min-height:100vh;align-items:center;justify-content:center;box-sizing:border-box}
    .card{max-width:460px;width:100%;background:#fff;border:1px solid #E6E5DF;border-radius:16px;padding:28px}
    .kicker{font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.06em;color:#0F766E;margin-bottom:8px}
    h1{font-size:20px;line-height:1.3;margin:0 0 8px}
    p{font-size:14px;color:#52525B;line-height:1.55;margin:0 0 14px}
    .meta{font-size:12px;color:#71717A;padding:12px;background:#FAF9F6;border:1px solid #EFEFE9;border-radius:10px;margin-bottom:18px;font-variant-numeric:tabular-nums}
    .actions{display:flex;flex-direction:column;gap:10px}
    button{width:100%;padding:12px 16px;border-radius:10px;font-size:14px;font-weight:600;cursor:pointer;border:1px solid transparent}
    .primary{background:#0F766E;color:#fff}
    .primary:hover{background:#0D625B}
    .primary:disabled{opacity:.55;cursor:not-allowed}
    .secondary{background:#F6F6F3;color:#18181B;border-color:#DCDCD5}
    .status{margin-top:16px;font-size:13px;line-height:1.5;padding:12px;border-radius:10px;display:none}
    .ok{display:block;background:#F0FDFA;color:#115E59;border:1px solid #99F6E4}
    .err{display:block;background:#FEF2F2;color:#991B1B;border:1px solid #FECACA}
    .mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px}
  </style>
</head>
<body>
  <main class="card">
    <div class="kicker">Consentement explicite requis</div>
    <h1>${safeTitle}</h1>
    <p>Vous pouvez choisir de partager <strong>volontairement</strong> votre position GPS actuelle une seule fois avec le propriétaire de cet espace Sora. Rien n’est envoyé tant que vous n’appuyez pas sur le bouton ci-dessous et que votre navigateur n’obtient pas votre autorisation.</p>
    <div class="meta">
      ${safePhone ? `<div>Numéro indiqué : <span class="mono">${safePhone}</span></div>` : ''}
      <div>Expiration du lien : ${expiresLabel}</div>
      <div>Statut : <strong id="st">${isExpired ? 'Expiré' : alreadyShared ? 'Position déjà transmise (vous pouvez la mettre à jour)' : 'En attente de votre accord'}</strong></div>
    </div>
    ${
      isExpired
        ? '<p>Ce lien a expiré. Aucune position ne peut plus être envoyée.</p>'
        : `<div class="actions">
      <button id="shareBtn" class="primary" type="button">Autoriser et partager ma position actuelle</button>
      <button id="declineBtn" class="secondary" type="button">Refuser / Ne pas partager</button>
    </div>`
    }
    <div id="statusBox" class="status" role="status"></div>
  </main>
  <script>
    (function(){
      var shareBtn = document.getElementById('shareBtn');
      var declineBtn = document.getElementById('declineBtn');
      var statusBox = document.getElementById('statusBox');
      var st = document.getElementById('st');
      var slug = ${JSON.stringify(safeSlug)};
      function show(msg, isErr){
        statusBox.textContent = msg;
        statusBox.className = 'status ' + (isErr ? 'err' : 'ok');
      }
      if (declineBtn) {
        declineBtn.addEventListener('click', function(){
          if (shareBtn) shareBtn.disabled = true;
          show('Vous avez refusé le partage. Aucune position n’a été envoyée. Vous pouvez fermer cette page.', false);
          if (st) st.textContent = 'Refusé par vous';
        });
      }
      if (shareBtn) {
        shareBtn.addEventListener('click', function(){
          if (!navigator.geolocation) {
            show('Votre navigateur ne prend pas en charge la géolocalisation.', true);
            return;
          }
          shareBtn.disabled = true;
          shareBtn.textContent = 'Acquisition GPS en cours…';
          navigator.geolocation.getCurrentPosition(function(pos){
            var c = pos.coords;
            fetch('/api/phone/location-consent/' + encodeURIComponent(slug), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                lat: c.latitude,
                lng: c.longitude,
                accuracyMeters: c.accuracy,
                altitudeMeters: c.altitude,
                headingDeg: c.heading,
                speedMps: c.speed
              })
            }).then(function(r){
              return r.json().then(function(d){ return { ok: r.ok, d: d }; });
            }).then(function(res){
              if (!res.ok) {
                shareBtn.disabled = false;
                shareBtn.textContent = 'Réessayer';
                show((res.d && res.d.error) || 'Envoi impossible.', true);
                return;
              }
              shareBtn.textContent = 'Position partagée';
              if (st) st.textContent = 'Position partagée avec votre accord';
              show('Merci. Position transmise : ' + c.latitude.toFixed(6) + ', ' + c.longitude.toFixed(6) + ' (précision ~' + Math.round(c.accuracy) + ' m). Vous pouvez fermer cette page.', false);
            }).catch(function(){
              shareBtn.disabled = false;
              shareBtn.textContent = 'Réessayer';
              show('Erreur réseau lors de l’envoi de votre position.', true);
            });
          }, function(err){
            shareBtn.disabled = false;
            shareBtn.textContent = 'Autoriser et partager ma position actuelle';
            var msg = err && err.code === 1
              ? 'Autorisation GPS refusée dans le navigateur. Aucune position n’a été envoyée.'
              : 'Impossible d’obtenir la position GPS pour le moment. Vérifiez que la localisation est activée.';
            show(msg, true);
          }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
        });
      }
    })();
  </script>
</body>
</html>`;
}
