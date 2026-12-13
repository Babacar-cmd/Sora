import type { GoogleGenAI } from '@google/genai';
import type {
  GroundingSource,
  SocialMediaResult,
  SocialPlatform,
} from '../src/types/sora.ts';
import {
  buildDirectPlatformSearchCards,
  extractCleanPublicFigureQuery,
  fetchBingNewsRss,
  fetchDailymotionVideos,
  fetchPublicFigurePhotos,
} from './liveWebFallback.ts';

export type NativeSocialPlatform = Exclude<
  SocialPlatform,
  'video_web' | 'photo_web'
>;
export type SocialContentType = 'videos' | 'photos' | 'info' | 'all';

const ALL_PLATFORMS: NativeSocialPlatform[] = [
  'tiktok',
  'instagram',
  'facebook',
  'snapchat',
];

const PLATFORM_LABELS: Record<NativeSocialPlatform, string> = {
  tiktok: 'TikTok',
  instagram: 'Instagram',
  facebook: 'Facebook',
  snapchat: 'Snapchat',
};

const PLATFORM_DOMAINS: Record<NativeSocialPlatform, string[]> = {
  tiktok: ['tiktok.com', 'www.tiktok.com', 'm.tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com'],
  instagram: ['instagram.com', 'www.instagram.com', 'm.instagram.com'],
  facebook: ['facebook.com', 'www.facebook.com', 'm.facebook.com', 'web.facebook.com', 'fb.watch'],
  snapchat: ['snapchat.com', 'www.snapchat.com', 'story.snapchat.com', 'spotlight.snapchat.com', 't.snapchat.com'],
};

const ALL_ALLOWED_SOCIAL_HOSTS = new Set<string>(
  Object.values(PLATFORM_DOMAINS).flat()
);

const ALLOWED_REDIRECT_RESOLVE_HOSTS = new Set<string>([
  'vertexaisearch.cloud.google.com',
  'www.google.com',
  'google.com',
  ...ALL_ALLOWED_SOCIAL_HOSTS,
]);

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().trim();
  if (
    !lower ||
    lower === 'localhost' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower === '::1' ||
    lower === '[::1]'
  ) {
    return true;
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(lower)) {
    const parts = lower.split('.').map(Number);
    if (parts[0] === 127 || parts[0] === 10 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
  }
  return false;
}

function parseSafeHttpsUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:') return null;
    if (isPrivateOrBlockedHost(parsed.hostname)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function detectSocialPlatform(rawUrl: string): NativeSocialPlatform | null {
  const parsed = parseSafeHttpsUrl(rawUrl);
  if (!parsed) return null;
  const host = parsed.hostname.toLowerCase();
  for (const platform of ALL_PLATFORMS) {
    const domains = PLATFORM_DOMAINS[platform];
    if (
      domains.includes(host) ||
      domains.some((d) => host.endsWith(`.${d}`))
    ) {
      return platform;
    }
  }
  return null;
}

function isAllowedSocialHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  for (const allowed of ALL_ALLOWED_SOCIAL_HOSTS) {
    if (lower === allowed || lower.endsWith(`.${allowed}`)) {
      return true;
    }
  }
  return false;
}

function isAllowedRedirectResolveHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (isPrivateOrBlockedHost(lower)) return false;
  for (const allowed of ALLOWED_REDIRECT_RESOLVE_HOSTS) {
    if (lower === allowed || lower.endsWith(`.${allowed}`)) {
      return true;
    }
  }
  return false;
}

async function resolveGroundingRedirectUrl(rawUrl: string): Promise<string> {
  const parsed = parseSafeHttpsUrl(rawUrl);
  if (!parsed) return rawUrl;

  if (!isAllowedRedirectResolveHost(parsed.hostname)) {
    return rawUrl;
  }

  // Only resolve grounding redirects or short social links (vm.tiktok.com, fb.watch, t.snapchat.com)
  const shouldResolve =
    parsed.hostname === 'vertexaisearch.cloud.google.com' ||
    parsed.hostname === 'vm.tiktok.com' ||
    parsed.hostname === 'vt.tiktok.com' ||
    parsed.hostname === 'fb.watch' ||
    parsed.hostname === 't.snapchat.com';

  if (!shouldResolve) {
    return parsed.toString();
  }

  let current = parsed.toString();
  for (let hop = 0; hop < 3; hop++) {
    const currentParsed = parseSafeHttpsUrl(current);
    if (!currentParsed || !isAllowedRedirectResolveHost(currentParsed.hostname)) {
      break;
    }
    try {
      const res = await fetch(current, {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; SoraResearch/1.0)',
          Accept: 'text/html,application/xhtml+xml',
        },
        signal: AbortSignal.timeout(3500),
      });
      const loc = res.headers.get('location');
      if (!loc) break;
      const nextUrl = new URL(loc, current);
      if (nextUrl.protocol !== 'https:' || isPrivateOrBlockedHost(nextUrl.hostname)) {
        break;
      }
      current = nextUrl.toString();
      if (detectSocialPlatform(current) && !['vm.tiktok.com', 'vt.tiktok.com', 'fb.watch', 't.snapchat.com'].includes(nextUrl.hostname)) {
        break;
      }
    } catch {
      break;
    }
  }

  return current;
}

function classifySocialContent(
  platform: NativeSocialPlatform,
  urlStr: string
): {
  kind: 'video' | 'photo' | 'post' | 'profile';
  embedUrl?: string;
  authorFromUrl?: string;
} {
  const parsed = parseSafeHttpsUrl(urlStr);
  if (!parsed) return { kind: 'post' };
  const p = parsed.pathname;

  if (platform === 'tiktok') {
    const authorMatch = p.match(/^\/@([^/?#]+)/i);
    const mediaMatch = p.match(/\/(?:video|photo)\/(\d{6,25})/i);
    if (mediaMatch && p.toLowerCase().includes('/video/')) {
      return {
        kind: 'video',
        embedUrl: `https://www.tiktok.com/embed/v2/${mediaMatch[1]}`,
        authorFromUrl: authorMatch ? `@${authorMatch[1]}` : undefined,
      };
    }
    if (mediaMatch && p.toLowerCase().includes('/photo/')) {
      return {
        kind: 'photo',
        authorFromUrl: authorMatch ? `@${authorMatch[1]}` : undefined,
      };
    }
    if (authorMatch && (p === `/@${authorMatch[1]}` || p === `/@${authorMatch[1]}/`)) {
      return { kind: 'profile', authorFromUrl: `@${authorMatch[1]}` };
    }
    return {
      kind: p.toLowerCase().includes('video') ? 'video' : 'post',
      authorFromUrl: authorMatch ? `@${authorMatch[1]}` : undefined,
    };
  }

  if (platform === 'instagram') {
    const reelMatch = p.match(/^\/(?:reel|reels)\/([A-Za-z0-9_-]{5,32})/i);
    if (reelMatch) {
      return {
        kind: 'video',
        embedUrl: `https://www.instagram.com/reel/${reelMatch[1]}/embed`,
      };
    }
    const postMatch = p.match(/^\/(?:p|tv)\/([A-Za-z0-9_-]{5,32})/i);
    if (postMatch) {
      return {
        kind: p.toLowerCase().startsWith('/tv/') ? 'video' : 'photo',
        embedUrl: p.toLowerCase().startsWith('/tv/')
          ? `https://www.instagram.com/p/${postMatch[1]}/embed`
          : undefined,
      };
    }
    const profileMatch = p.match(/^\/([A-Za-z0-9._]{2,40})\/?$/);
    if (profileMatch && !['explore', 'accounts', 'stories', 'reels'].includes(profileMatch[1].toLowerCase())) {
      return { kind: 'profile', authorFromUrl: `@${profileMatch[1]}` };
    }
    return { kind: 'post' };
  }

  if (platform === 'facebook') {
    const isVideo =
      /\/(?:videos|reel|watch)\b/i.test(p) ||
      parsed.hostname === 'fb.watch' ||
      parsed.searchParams.has('v');
    if (isVideo) {
      return {
        kind: 'video',
        embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(
          parsed.toString()
        )}&show_text=false&width=500`,
      };
    }
    if (/\/(?:photo|photos)\b/i.test(p) || parsed.searchParams.has('fbid')) {
      return { kind: 'photo' };
    }
    return { kind: 'post' };
  }

  // Snapchat
  if (
    /\/(?:spotlight|p|t)\//i.test(p) ||
    parsed.hostname.startsWith('spotlight.') ||
    parsed.hostname.startsWith('story.')
  ) {
    return { kind: 'video' };
  }
  const snapAdd = p.match(/^\/add\/([A-Za-z0-9._-]{2,40})/i);
  if (snapAdd) {
    return { kind: 'profile', authorFromUrl: `@${snapAdd[1]}` };
  }
  return { kind: 'post' };
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .trim();
}

function extractMetaTag(html: string, key: string): string | undefined {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const r1 = new RegExp(
    `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']{2,400})["']`,
    'i'
  );
  const m1 = html.match(r1);
  if (m1?.[1]) return decodeHtmlEntities(m1[1]);
  const r2 = new RegExp(
    `<meta[^>]+content=["']([^"']{2,400})["'][^>]+(?:property|name)=["']${escaped}["']`,
    'i'
  );
  const m2 = html.match(r2);
  if (m2?.[1]) return decodeHtmlEntities(m2[1]);
  return undefined;
}

async function fetchTikTokOembed(urlStr: string): Promise<{
  title?: string;
  author?: string;
  thumbnailUrl?: string;
} | null> {
  const parsed = parseSafeHttpsUrl(urlStr);
  if (!parsed || detectSocialPlatform(urlStr) !== 'tiktok') return null;

  try {
    const oembedUrl = `https://www.tiktok.com/oembed?url=${encodeURIComponent(
      parsed.toString()
    )}`;
    const res = await fetch(oembedUrl, {
      headers: { 'User-Agent': 'SoraResearchBot/1.0' },
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      title?: string;
      author_name?: string;
      author_unique_id?: string;
      thumbnail_url?: string;
    };
    const safeThumb =
      typeof data.thumbnail_url === 'string' && parseSafeHttpsUrl(data.thumbnail_url)
        ? data.thumbnail_url
        : undefined;
    return {
      title: typeof data.title === 'string' ? data.title.trim() : undefined,
      author:
        typeof data.author_unique_id === 'string' && data.author_unique_id.trim()
          ? `@${data.author_unique_id.trim()}`
          : typeof data.author_name === 'string' && data.author_name.trim()
          ? data.author_name.trim()
          : undefined,
      thumbnailUrl: safeThumb,
    };
  } catch {
    return null;
  }
}

async function fetchPublicSocialOpenGraph(urlStr: string): Promise<{
  title?: string;
  description?: string;
  thumbnailUrl?: string;
} | null> {
  const parsed = parseSafeHttpsUrl(urlStr);
  if (!parsed || !isAllowedSocialHost(parsed.hostname)) return null;

  try {
    const res = await fetch(parsed.toString(), {
      method: 'GET',
      redirect: 'manual',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; SoraResearch/1.0)',
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || '';
    if (!ct.toLowerCase().includes('text/html')) return null;

    // Only read first 64KB to parse <head> metadata safely
    const reader = res.body?.getReader();
    if (!reader) return null;
    const decoder = new TextDecoder();
    let html = '';
    while (html.length < 65536) {
      const { done, value } = await reader.read();
      if (done) break;
      html += decoder.decode(value, { stream: true });
      if (html.includes('</head>')) break;
    }
    try {
      await reader.cancel();
    } catch {
      // ignore cancel errors
    }

    const title = extractMetaTag(html, 'og:title') || extractMetaTag(html, 'twitter:title');
    const description =
      extractMetaTag(html, 'og:description') ||
      extractMetaTag(html, 'description');
    const rawImg =
      extractMetaTag(html, 'og:image') || extractMetaTag(html, 'twitter:image');
    const thumbnailUrl =
      rawImg && parseSafeHttpsUrl(rawImg) ? rawImg : undefined;

    if (!title && !description && !thumbnailUrl) return null;
    return { title, description, thumbnailUrl };
  } catch {
    return null;
  }
}

export function normalizePlatforms(raw: unknown): NativeSocialPlatform[] {
  if (!Array.isArray(raw) || raw.length === 0) return [...ALL_PLATFORMS];
  const valid = new Set<NativeSocialPlatform>();
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const v = item.toLowerCase().trim();
    if (v === 'tiktok' || v === 'tik tok' || v === 'tik-tok') valid.add('tiktok');
    else if (v === 'instagram' || v === 'insta' || v === 'ig') valid.add('instagram');
    else if (v === 'facebook' || v === 'fb') valid.add('facebook');
    else if (v === 'snapchat' || v === 'snap') valid.add('snapchat');
  }
  return valid.size > 0 ? Array.from(valid) : [...ALL_PLATFORMS];
}

function buildPlatformSiteFilter(
  platforms: NativeSocialPlatform[],
  contentType: SocialContentType
): string {
  const videosOnly = contentType === 'videos';
  const photosOnly = contentType === 'photos';
  const parts: string[] = [];
  for (const p of platforms) {
    if (p === 'tiktok') {
      parts.push(
        videosOnly
          ? 'site:tiktok.com/*/video'
          : photosOnly
          ? '(site:tiktok.com/*/photo OR site:tiktok.com/@)'
          : 'site:tiktok.com'
      );
    } else if (p === 'instagram') {
      parts.push(
        videosOnly
          ? '(site:instagram.com/reel OR site:instagram.com/p)'
          : photosOnly
          ? '(site:instagram.com/p OR site:instagram.com)'
          : 'site:instagram.com'
      );
    } else if (p === 'facebook') {
      parts.push(
        videosOnly
          ? '(site:facebook.com/watch OR site:facebook.com/reel OR site:facebook.com/*/videos OR site:fb.watch)'
          : photosOnly
          ? '(site:facebook.com/photo OR site:facebook.com/*/photos OR site:facebook.com)'
          : '(site:facebook.com OR site:fb.watch)'
      );
    } else if (p === 'snapchat') {
      parts.push(
        videosOnly
          ? '(site:snapchat.com/spotlight OR site:snapchat.com/p)'
          : 'site:snapchat.com'
      );
    }
  }
  return parts.join(' OR ');
}

export interface SocialSearchResponse {
  query: string;
  platforms: NativeSocialPlatform[];
  answeredAt: string;
  summary: string;
  results: SocialMediaResult[];
  corroboratingSources: GroundingSource[];
  searchQueries: string[];
  note?: string;
}

function isQuotaError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('exceeded your current quota')
  );
}

async function runLiveSocialFallback(options: {
  query: string;
  platforms: NativeSocialPlatform[];
  contentType: SocialContentType;
  todayIso: string;
}): Promise<SocialSearchResponse> {
  const { query, platforms, contentType, todayIso } = options;
  const platformNames = platforms.map((p) => PLATFORM_LABELS[p]);
  const cleanPersonQuery = extractCleanPublicFigureQuery(query);
  const queryLower = query.toLowerCase();
  const hasPlatformInQuery = platformNames.some((n) =>
    queryLower.includes(n.toLowerCase())
  );

  const wantsPhotos = contentType === 'photos' || contentType === 'all';
  const wantsVideos = contentType === 'videos' || contentType === 'all';

  const newsQuery =
    contentType === 'photos'
      ? cleanPersonQuery
      : hasPlatformInQuery
      ? query
      : `${query} ${platformNames.slice(0, 2).join(' ')}`;

  const [newsRes, videoItems] = await Promise.all([
    fetchBingNewsRss(newsQuery, 7),
    wantsVideos
      ? fetchDailymotionVideos(
          contentType === 'all' ? cleanPersonQuery || newsQuery : newsQuery,
          4
        )
      : Promise.resolve<SocialMediaResult[]>([]),
  ]);

  // If the combined query had few news results, also query the core topic/person directly
  let finalNews = newsRes;
  if (finalNews.articles.length < 2 && newsQuery !== cleanPersonQuery) {
    const broadNews = await fetchBingNewsRss(cleanPersonQuery, 6);
    if (broadNews.articles.length > finalNews.articles.length) {
      finalNews = broadNews;
    }
  }

  const photoBundle = wantsPhotos
    ? await fetchPublicFigurePhotos(cleanPersonQuery, {
        limit: contentType === 'photos' ? 6 : 4,
        newsArticles: finalNews.articles,
      })
    : { photos: [], bio: undefined };

  const directCards = buildDirectPlatformSearchCards(
    cleanPersonQuery || query,
    platforms,
    contentType
  );

  const results: SocialMediaResult[] =
    contentType === 'photos'
      ? [...photoBundle.photos, ...directCards].slice(0, 10)
      : [...photoBundle.photos, ...videoItems.slice(0, 4), ...directCards].slice(
          0,
          12
        );

  const summaryParts: string[] = [];
  if (photoBundle.bio) {
    summaryParts.push(`Repère biographique vérifié : ${photoBundle.bio}`);
  }
  if (photoBundle.photos.length > 0) {
    summaryParts.push(
      `Photos publiques vérifiées trouvées (${photoBundle.photos.length}) :\n` +
        photoBundle.photos
          .map(
            (p, i) =>
              `${i + 1}. ${p.title} (${p.author || 'Source publique'}) — ${p.url}`
          )
          .join('\n')
    );
  }
  if (finalNews.summary) {
    summaryParts.push(
      `Actualités et informations récentes vérifiées (${todayIso}) :\n\n${finalNews.summary}`
    );
  }
  if (videoItems.length > 0) {
    summaryParts.push(
      `Vidéos d’actualité et reportages associés trouvés (${videoItems.length}) :\n` +
        videoItems
          .map(
            (v, i) =>
              `${i + 1}. ${v.title} (${v.author || 'Vidéo publique'}) — ${v.url}`
          )
          .join('\n')
    );
  }

  return {
    query,
    platforms,
    answeredAt: todayIso,
    summary:
      summaryParts.join('\n\n') ||
      `Accès direct aux flux publics sur ${platformNames.join(', ')} pour « ${query} ».`,
    results,
    corroboratingSources: finalNews.sources.slice(0, 6),
    searchQueries: [newsQuery],
    note:
      contentType === 'photos'
        ? 'Photos publiques vérifiées rassemblées à partir de sources encyclopédiques, médias d’actualité et accès directs vers les plateformes sociales demandées.'
        : 'Synthèse établie en direct à partir de photos publiques vérifiées, d’actualités récentes recoupées, de vidéos d’information et des liens officiels vers les plateformes demandées.',
  };
}

export async function runSocialPlatformsSearch(options: {
  ai: GoogleGenAI;
  query: string;
  platforms: NativeSocialPlatform[];
  contentType: SocialContentType;
  skipGoogleSearch?: boolean;
  onGoogleSearchQuotaExceeded?: () => void;
  isTransientOverloadError: (err: unknown) => boolean;
  waitMs: (ms: number) => Promise<void>;
}): Promise<SocialSearchResponse> {
  const {
    ai,
    query,
    platforms,
    contentType,
    skipGoogleSearch = false,
    onGoogleSearchQuotaExceeded,
    isTransientOverloadError,
    waitMs,
  } = options;
  const todayIso = new Date().toISOString().slice(0, 10);

  if (skipGoogleSearch) {
    return runLiveSocialFallback({ query, platforms, contentType, todayIso });
  }

  const platformNames = platforms.map((p) => PLATFORM_LABELS[p]).join(', ');
  const siteFilter = buildPlatformSiteFilter(platforms, contentType);

  const searchPrompt = `Recherche publique sur les plateformes sociales (${platformNames}) pour : "${query}".
Filtres prioritaires : ${siteFilter}
${
  contentType === 'videos'
    ? 'Objectif principal : trouver des vidéos publiques réelles, Reels, TikToks, Facebook Watch/Reels ou Snapchat Spotlight pertinents et fiables sur ce sujet.'
    : contentType === 'photos'
    ? 'Objectif principal : trouver des photos publiques réelles, portraits officiels et comptes publics vérifiés de cette personnalité publique sur ces plateformes.'
    : 'Objectif : trouver des photos et vidéos publiques réelles (TikTok, Instagram, Facebook, Snapchat) ET des informations publiques fiables et recoupées sur ce sujet.'
}
Donne une synthèse claire, datée et structurée en précisant :
1. Les informations fiables et vérifiées (en distinguant les comptes officiels/médias crédibles des simples rumeurs virales).
2. Les photos, vidéos ou publications publiques pertinentes trouvées par plateforme (titre/sujet, créateur/compte si connu).
3. Toute limite éventuelle si une plateforme ou un compte privé n'est pas indexé publiquement.`;

  const systemInstruction = `Tu es le module de recherche sociale et de vérification factuelle de Sora. Date du jour : ${todayIso}.
Effectue des recherches web en direct ciblant les publications et vidéos publiques sur ${platformNames} (${siteFilter}), ainsi que des sources de recoupement fiables si nécessaire pour vérifier la véracité d'une information virale.
Règles strictes :
- Ne fabrique JAMAIS une URL, un compte, une vidéo ou un chiffre.
- Privilégie les comptes officiels, créateurs identifiés, médias reconnus et contenus publics réels.
- Signale explicitement les rumeurs non confirmées ou les divergences entre réseaux sociaux et sources vérifiées.`;

  const callSearch = async (model: string) =>
    ai.models.generateContent({
      model,
      contents: searchPrompt,
      config: {
        systemInstruction,
        tools: [{ googleSearch: {} }],
      },
    });

  let searchRes;
  try {
    try {
      searchRes = await callSearch('gemini-4-hydrogen');
    } catch (err) {
      if (isQuotaError(err)) {
        onGoogleSearchQuotaExceeded?.();
        return runLiveSocialFallback({ query, platforms, contentType, todayIso });
      }
      if (!isTransientOverloadError(err)) throw err;
      await waitMs(500);
      searchRes = await callSearch('gemini-3.5-flash-lite');
    }
  } catch (err) {
    if (isQuotaError(err)) {
      onGoogleSearchQuotaExceeded?.();
    }
    console.warn('Google social search unavailable, using live fallback:', err);
    return runLiveSocialFallback({ query, platforms, contentType, todayIso });
  }

  const groundingMeta = searchRes.candidates?.[0]?.groundingMetadata;
  const rawChunks = groundingMeta?.groundingChunks ?? [];
  const searchQueries = Array.isArray(groundingMeta?.webSearchQueries)
    ? groundingMeta.webSearchQueries
    : [];

  // Resolve grounding chunk URLs in parallel (capped to 14 candidates for latency)
  const rawCandidates: Array<{ uri: string; title: string }> = [];
  const seenRaw = new Set<string>();
  for (const chunk of rawChunks) {
    const uri = chunk.web?.uri;
    if (!uri || seenRaw.has(uri)) continue;
    seenRaw.add(uri);
    rawCandidates.push({
      uri,
      title: chunk.web?.title || uri,
    });
    if (rawCandidates.length >= 14) break;
  }

  const resolvedCandidates = await Promise.all(
    rawCandidates.map(async (c) => {
      const resolvedUrl = await resolveGroundingRedirectUrl(c.uri);
      return {
        originalUri: c.uri,
        resolvedUrl,
        title: c.title,
      };
    })
  );

  const socialItems: SocialMediaResult[] = [];
  const corroboratingSources: GroundingSource[] = [];
  const seenResolved = new Set<string>();

  for (const item of resolvedCandidates) {
    const urlToUse = parseSafeHttpsUrl(item.resolvedUrl)
      ? item.resolvedUrl
      : item.originalUri;
    if (!parseSafeHttpsUrl(urlToUse) || seenResolved.has(urlToUse)) continue;
    seenResolved.add(urlToUse);

    const platform = detectSocialPlatform(urlToUse);
    if (platform && platforms.includes(platform)) {
      const classified = classifySocialContent(platform, urlToUse);
      socialItems.push({
        id: `soc-${platform}-${socialItems.length}-${Date.now().toString(36)}`,
        platform,
        kind: classified.kind,
        title: item.title,
        url: urlToUse,
        embedUrl: classified.embedUrl,
        author: classified.authorFromUrl,
        verifiedSource: true,
      });
    } else {
      corroboratingSources.push({
        title: item.title,
        uri: urlToUse,
      });
    }
  }

  // Enrich up to 6 social results with official TikTok oEmbed or public OpenGraph metadata
  const toEnrich = socialItems.slice(0, 6);
  await Promise.all(
    toEnrich.map(async (entry) => {
      if (entry.platform === 'tiktok') {
        const oembed = await fetchTikTokOembed(entry.url);
        if (oembed) {
          if (oembed.title) entry.title = oembed.title;
          if (oembed.author) entry.author = oembed.author;
          if (oembed.thumbnailUrl) entry.thumbnailUrl = oembed.thumbnailUrl;
          return;
        }
      }
      const og = await fetchPublicSocialOpenGraph(entry.url);
      if (og) {
        if (og.title && og.title.length > 4) entry.title = og.title;
        if (og.description) entry.description = og.description.slice(0, 220);
        if (og.thumbnailUrl) entry.thumbnailUrl = og.thumbnailUrl;
      }
    })
  );

  // Enrich with verified public figure photos whenever photos are requested or social items lack thumbnails
  const cleanPersonQuery = extractCleanPublicFigureQuery(query);
  const existingPhotoCount = socialItems.filter(
    (s) => s.kind === 'photo' && Boolean(s.thumbnailUrl)
  ).length;
  if (
    contentType === 'photos' ||
    (contentType === 'all' && existingPhotoCount < 2)
  ) {
    const [photoRes, newsForPhotos] = await Promise.all([
      fetchPublicFigurePhotos(cleanPersonQuery, {
        limit: contentType === 'photos' ? 6 : 3,
      }),
      contentType === 'photos'
        ? fetchBingNewsRss(cleanPersonQuery, 5)
        : Promise.resolve(null),
    ]);
    const supplemented =
      photoRes.photos.length < 4 && newsForPhotos?.articles.length
        ? await fetchPublicFigurePhotos(cleanPersonQuery, {
            limit: contentType === 'photos' ? 6 : 3,
            newsArticles: newsForPhotos.articles,
          })
        : photoRes;

    for (const p of supplemented.photos) {
      if (!socialItems.some((s) => s.url === p.url || s.thumbnailUrl === p.thumbnailUrl)) {
        socialItems.push(p);
      }
    }
  }

  // Prioritize requested media type first
  socialItems.sort((a, b) => {
    const score = (item: SocialMediaResult) => {
      if (contentType === 'photos') {
        return (
          (item.kind === 'photo' && item.thumbnailUrl ? 6 : 0) +
          (item.thumbnailUrl ? 2 : 0) +
          (item.kind === 'profile' ? 1 : 0)
        );
      }
      return (
        (item.kind === 'video' ? 4 : item.kind === 'photo' ? 3 : item.kind === 'post' ? 2 : 1) +
        (item.embedUrl ? 2 : 0) +
        (item.thumbnailUrl ? 1 : 0)
      );
    };
    return score(b) - score(a);
  });

  const finalResults = socialItems.slice(0, 10);

  return {
    query,
    platforms,
    answeredAt: todayIso,
    summary:
      searchRes.text?.trim() ||
      'Recherche effectuée sur les plateformes sociales demandées.',
    results: finalResults,
    corroboratingSources: corroboratingSources.slice(0, 6),
    searchQueries,
    note:
      finalResults.length === 0
        ? 'Aucun lien photo, vidéo ou publication publique directe n’a été indexé pour cette requête précise (certains comptes privés ou contenus Snapchat/Instagram nécessitent une connexion). Présente la synthèse vérifiée sans inventer de lien.'
        : undefined,
  };
}
