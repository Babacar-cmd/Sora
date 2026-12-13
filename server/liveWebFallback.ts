import type {
  GroundingSource,
  SocialMediaResult,
  SocialPlatform,
} from '../src/types/sora.ts';

export interface LiveNewsArticle {
  title: string;
  url: string;
  description: string;
  source: string;
  publishedAt?: string;
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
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
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isSafePublicHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === '::1' ||
      /^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(
        host
      )
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function extractCanonicalArticleUrl(rawLink: string): string | null {
  const decoded = decodeXmlEntities(rawLink);
  try {
    const parsed = new URL(decoded);
    // Bing News wraps the target URL inside the `url` query parameter
    if (
      parsed.hostname.endsWith('bing.com') &&
      parsed.pathname.includes('apiclick')
    ) {
      const target = parsed.searchParams.get('url');
      if (target && isSafePublicHttpsUrl(target)) {
        return target.startsWith('http://')
          ? target.replace(/^http:\/\//i, 'https://')
          : target;
      }
    }
    if (isSafePublicHttpsUrl(decoded)) {
      return decoded.startsWith('http://')
        ? decoded.replace(/^http:\/\//i, 'https://')
        : decoded;
    }
    return null;
  } catch {
    return null;
  }
}

export async function fetchBingNewsRss(
  query: string,
  limit = 7
): Promise<{
  articles: LiveNewsArticle[];
  summary: string;
  sources: GroundingSource[];
}> {
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    return { articles: [], summary: '', sources: [] };
  }

  try {
    const rssUrl = `https://www.bing.com/news/search?q=${encodeURIComponent(
      cleanQuery
    )}&format=rss&mkt=fr-FR`;
    const res = await fetch(rssUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.8',
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return { articles: [], summary: '', sources: [] };

    const xml = await res.text();
    const itemMatches = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)];
    const articles: LiveNewsArticle[] = [];
    const seenUrls = new Set<string>();

    for (const match of itemMatches) {
      if (articles.length >= limit) break;
      const block = match[1];
      const rawTitle = block.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? '';
      const rawLink = block.match(/<link>([\s\S]*?)<\/link>/)?.[1] ?? '';
      const rawDesc =
        block.match(/<description>([\s\S]*?)<\/description>/)?.[1] ?? '';
      const rawDate = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] ?? '';
      const rawSource =
        block.match(/<News:Source>([\s\S]*?)<\/News:Source>/)?.[1] ?? '';

      const title = decodeXmlEntities(rawTitle);
      const url = extractCanonicalArticleUrl(rawLink);
      if (!title || !url || seenUrls.has(url)) continue;
      seenUrls.add(url);

      const description = decodeXmlEntities(rawDesc);
      const source = decodeXmlEntities(rawSource) || new URL(url).hostname.replace(/^www\./, '');
      let publishedAt: string | undefined;
      if (rawDate) {
        const parsedDate = new Date(decodeXmlEntities(rawDate));
        if (!Number.isNaN(parsedDate.getTime())) {
          publishedAt = parsedDate.toISOString().slice(0, 10);
        }
      }

      articles.push({
        title,
        url,
        description,
        source,
        publishedAt,
      });
    }

    const sources: GroundingSource[] = articles.map((a) => ({
      title: `${a.title} (${a.source}${a.publishedAt ? `, ${a.publishedAt}` : ''})`,
      uri: a.url,
    }));

    const summary = articles
      .map(
        (a, idx) =>
          `${idx + 1}. **${a.title}** (${a.source}${
            a.publishedAt ? ` — ${a.publishedAt}` : ''
          })\n   ${a.description}\n   URL : ${a.url}`
      )
      .join('\n\n');

    return { articles, summary, sources };
  } catch {
    return { articles: [], summary: '', sources: [] };
  }
}

export async function fetchDailymotionVideos(
  query: string,
  limit = 4
): Promise<SocialMediaResult[]> {
  const cleanQuery = query.trim();
  if (!cleanQuery) return [];

  try {
    const apiUrl = `https://api.dailymotion.com/videos?search=${encodeURIComponent(
      cleanQuery
    )}&limit=${Math.min(Math.max(limit, 1), 6)}&sort=relevance&fields=id,title,url,thumbnail_480_url,embed_url,owner.screenname,created_time`;
    const res = await fetch(apiUrl, {
      headers: {
        'User-Agent': 'SoraResearchBot/1.0',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return [];

    const data = (await res.json()) as {
      list?: Array<{
        id?: string;
        title?: string;
        url?: string;
        thumbnail_480_url?: string;
        embed_url?: string;
        'owner.screenname'?: string;
        created_time?: number;
      }>;
    };

    const items: SocialMediaResult[] = [];
    for (const v of data.list ?? []) {
      if (!v.id || !v.title || !v.url) continue;
      if (!isSafePublicHttpsUrl(v.url)) continue;

      const embedUrl =
        typeof v.embed_url === 'string' &&
        v.embed_url.startsWith('https://geo.dailymotion.com/')
          ? v.embed_url
          : `https://geo.dailymotion.com/player.html?video=${encodeURIComponent(
              v.id
            )}`;
      const thumb =
        typeof v.thumbnail_480_url === 'string' &&
        v.thumbnail_480_url.startsWith('https://')
          ? v.thumbnail_480_url
          : undefined;
      const dateStr =
        typeof v.created_time === 'number' && v.created_time > 0
          ? new Date(v.created_time * 1000).toISOString().slice(0, 10)
          : undefined;

      items.push({
        id: `dm-${v.id}`,
        platform: 'video_web',
        kind: 'video',
        title: v.title.trim(),
        url: v.url,
        embedUrl,
        thumbnailUrl: thumb,
        author: v['owner.screenname']
          ? `${v['owner.screenname']}${dateStr ? ` · ${dateStr}` : ''}`
          : dateStr,
        verifiedSource: true,
      });
    }
    return items;
  } catch {
    return [];
  }
}

export function buildDirectPlatformSearchCards(
  query: string,
  platforms: SocialPlatform[]
): SocialMediaResult[] {
  const q = query.trim();
  if (!q) return [];
  const encoded = encodeURIComponent(q);
  const tagSlug = q
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '')
    .toLowerCase()
    .slice(0, 32);

  const cards: SocialMediaResult[] = [];
  for (const platform of platforms) {
    if (platform === 'tiktok') {
      cards.push({
        id: `direct-tiktok-${Date.now().toString(36)}`,
        platform: 'tiktok',
        kind: 'video',
        title: `Explorer les vidéos TikTok : « ${q} »`,
        description:
          'Accès direct au flux de recherche vidéo officiel sur TikTok.',
        url: `https://www.tiktok.com/search?q=${encoded}`,
        verifiedSource: true,
      });
    } else if (platform === 'instagram') {
      cards.push({
        id: `direct-instagram-${Date.now().toString(36)}`,
        platform: 'instagram',
        kind: 'video',
        title: `Explorer les Reels & publications Instagram : « ${q} »`,
        description:
          'Accès direct aux publications et Reels publics sur Instagram.',
        url: tagSlug
          ? `https://www.instagram.com/explore/tags/${tagSlug}/`
          : `https://www.instagram.com/explore/`,
        verifiedSource: true,
      });
    } else if (platform === 'facebook') {
      cards.push({
        id: `direct-facebook-${Date.now().toString(36)}`,
        platform: 'facebook',
        kind: 'video',
        title: `Explorer les vidéos publiques Facebook : « ${q} »`,
        description:
          'Accès direct aux vidéos et publications publiques sur Facebook.',
        url: `https://www.facebook.com/search/videos/?q=${encoded}`,
        verifiedSource: true,
      });
    } else if (platform === 'snapchat') {
      cards.push({
        id: `direct-snapchat-${Date.now().toString(36)}`,
        platform: 'snapchat',
        kind: 'video',
        title: `Explorer Snapchat Spotlight : « ${q} »`,
        description:
          'Accès direct aux vidéos publiques Spotlight sur Snapchat.',
        url: `https://www.snapchat.com/explore/${encoded}`,
        verifiedSource: true,
      });
    }
  }
  return cards;
}
