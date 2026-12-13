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
  imageUrl?: string;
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

function toSafeHttpsImageUrl(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const decoded = decodeXmlEntities(raw).trim();
  if (!decoded || !isSafePublicHttpsUrl(decoded)) return undefined;
  try {
    const parsed = new URL(
      decoded.startsWith('http://')
        ? decoded.replace(/^http:\/\//i, 'https://')
        : decoded
    );
    if (parsed.protocol !== 'https:') return undefined;
    // Upgrade Bing News thumbnail resolution cleanly when possible
    if (
      (parsed.hostname === 'www.bing.com' || parsed.hostname === 'th.bing.com') &&
      parsed.pathname === '/th'
    ) {
      if (!parsed.searchParams.has('w')) {
        parsed.searchParams.set('w', '720');
      }
      parsed.searchParams.set('rs', '1');
    }
    return parsed.toString();
  } catch {
    return undefined;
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
      const rawImage =
        block.match(/<News:Image>([\s\S]*?)<\/News:Image>/)?.[1] ?? '';

      const title = decodeXmlEntities(rawTitle);
      const url = extractCanonicalArticleUrl(rawLink);
      if (!title || !url || seenUrls.has(url)) continue;
      seenUrls.add(url);

      const description = decodeXmlEntities(rawDesc);
      const source =
        decodeXmlEntities(rawSource) ||
        new URL(url).hostname.replace(/^www\./, '');
      const imageUrl = toSafeHttpsImageUrl(rawImage);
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
        imageUrl,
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

function normalizeForMatch(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const PHOTO_QUERY_STOPWORDS = new Set([
  'photo',
  'photos',
  'image',
  'images',
  'portrait',
  'portraits',
  'picture',
  'pictures',
  'pic',
  'pics',
  'video',
  'videos',
  'reel',
  'reels',
  'tiktok',
  'tik',
  'tok',
  'instagram',
  'insta',
  'facebook',
  'snapchat',
  'snap',
  'reseaux',
  'sociaux',
  'plateforme',
  'plateformes',
  'officielle',
  'officielles',
  'officiel',
  'officiels',
  'official',
  'verified',
  'verifie',
  'verifiee',
  'recente',
  'recentes',
  'recent',
  'recents',
  'personne',
  'publique',
  'publiques',
  'public',
  'publics',
  'personnalite',
  'profil',
  'profils',
  'profile',
  'profiles',
  'compte',
  'comptes',
  'account',
  'accounts',
  'page',
  'pages',
  'post',
  'posts',
  'publication',
  'publications',
  'story',
  'stories',
  'news',
  'actu',
  'sur',
  'de',
  'du',
  'des',
  'la',
  'le',
  'les',
  'en',
  'et',
  'avec',
  'pour',
  'dans',
  'actualite',
  'actualites',
]);

export function extractCleanPublicFigureQuery(rawQuery: string): string {
  const words = rawQuery
    .trim()
    .split(/\s+/)
    .filter((w) => {
      const norm = normalizeForMatch(w);
      return norm.length > 0 && !PHOTO_QUERY_STOPWORDS.has(norm);
    });
  const cleaned = words.join(' ').trim();
  return cleaned.length >= 2 ? cleaned : rawQuery.trim();
}

function isNonPortraitAssetName(nameOrUrl: string): boolean {
  const lower = nameOrUrl.toLowerCase();
  return (
    lower.endsWith('.svg') ||
    lower.includes('.svg/') ||
    lower.includes('flag_of_') ||
    lower.includes('flag of ') ||
    lower.includes('coat_of_arms') ||
    lower.includes('coat of arms') ||
    lower.includes('blason') ||
    lower.includes('armoiries') ||
    lower.includes('signature') ||
    lower.includes('autograph') ||
    lower.includes('blurred') ||
    lower.includes('logo') ||
    lower.includes('emblem') ||
    lower.includes('map_') ||
    lower.includes('_map') ||
    lower.includes('locator') ||
    lower.includes('grave') ||
    lower.includes('tomb') ||
    lower.includes('diagram') ||
    lower.includes('icon')
  );
}

function matchesSubjectTokens(candidateText: string, subjectTokens: string[]): boolean {
  if (subjectTokens.length === 0) return true;
  const norm = normalizeForMatch(candidateText);
  if (!norm) return false;
  const matched = subjectTokens.filter((tok) => norm.includes(tok));
  if (subjectTokens.length === 1) return matched.length === 1;
  // Require at least 2 tokens (or all tokens if 2 words) to avoid false-positive namesakes
  return matched.length >= Math.min(2, subjectTokens.length);
}

async function fetchWikipediaPortrait(
  lang: 'fr' | 'en',
  cleanQuery: string,
  subjectTokens: string[]
): Promise<{ photo: SocialMediaResult; bio?: string } | null> {
  try {
    const apiUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
      cleanQuery
    )}&gsrlimit=4&prop=pageimages|extracts|info&inprop=url&pithumbsize=960&exintro=1&explaintext=1&exsentences=2&format=json`;
    const res = await fetch(apiUrl, {
      headers: {
        'User-Agent': 'SoraResearchBot/1.0 (public-figure-lookup)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            pageid?: number;
            title?: string;
            index?: number;
            fullurl?: string;
            extract?: string;
            thumbnail?: { source?: string; width?: number; height?: number };
          }
        >;
      };
    };

    const pages = Object.values(data.query?.pages ?? {}).sort(
      (a, b) => (a.index ?? 99) - (b.index ?? 99)
    );

    for (const page of pages) {
      if (!page.title || !page.fullurl || !page.thumbnail?.source) continue;
      if (!matchesSubjectTokens(page.title, subjectTokens)) continue;
      const thumbUrl = toSafeHttpsImageUrl(page.thumbnail.source);
      if (!thumbUrl || isNonPortraitAssetName(thumbUrl)) continue;
      const w = page.thumbnail.width ?? 0;
      const h = page.thumbnail.height ?? 0;
      if (w > 0 && h > 0 && (w < 180 || h < 180)) continue;

      const bio = page.extract?.trim();
      return {
        photo: {
          id: `wp-${lang}-${page.pageid ?? Date.now().toString(36)}`,
          platform: 'photo_web',
          kind: 'photo',
          title: page.title.trim(),
          url: page.fullurl,
          thumbnailUrl: thumbUrl,
          author: lang === 'fr' ? 'Wikipédia (FR)' : 'Wikipedia (EN)',
          description: bio ? bio.slice(0, 220) : undefined,
          aspectRatio: w > 0 && h > 0 ? w / h : undefined,
          verifiedSource: true,
        },
        bio,
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchWikimediaCommonsPhotos(
  cleanQuery: string,
  subjectTokens: string[],
  limit = 4
): Promise<SocialMediaResult[]> {
  try {
    const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
      `${cleanQuery} filetype:bitmap`
    )}&gsrlimit=12&prop=imageinfo&iiprop=url|mime|dimensions|extmetadata&iiurlwidth=960&format=json`;
    const res = await fetch(apiUrl, {
      headers: {
        'User-Agent': 'SoraResearchBot/1.0 (public-figure-lookup)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            pageid?: number;
            title?: string;
            index?: number;
            imageinfo?: Array<{
              url?: string;
              thumburl?: string;
              descriptionurl?: string;
              mime?: string;
              width?: number;
              height?: number;
              extmetadata?: {
                Artist?: { value?: string };
                DateTimeOriginal?: { value?: string };
                ImageDescription?: { value?: string };
              };
            }>;
          }
        >;
      };
    };

    const pages = Object.values(data.query?.pages ?? {}).sort(
      (a, b) => (a.index ?? 99) - (b.index ?? 99)
    );

    const results: SocialMediaResult[] = [];
    const seenStems = new Set<string>();

    for (const page of pages) {
      if (results.length >= limit) break;
      const info = page.imageinfo?.[0];
      if (!page.title || !info) continue;
      const mime = (info.mime ?? '').toLowerCase();
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) continue;
      if (isNonPortraitAssetName(page.title)) continue;

      const w = info.width ?? 0;
      const h = info.height ?? 0;
      if (w < 240 || h < 240) continue;

      const cleanTitle = page.title
        .replace(/^File:/i, '')
        .replace(/\.[a-z0-9]{2,5}$/i, '')
        .replace(/_/g, ' ')
        .trim();

      if (!matchesSubjectTokens(cleanTitle, subjectTokens)) continue;

      // Avoid near-duplicate cropped versions of the exact same photo
      const stem = normalizeForMatch(
        cleanTitle.replace(/\b(cropped|crop|detail|edit|retouched)\b/gi, '')
      );
      if (seenStems.has(stem)) continue;
      seenStems.add(stem);

      const thumbUrl = toSafeHttpsImageUrl(info.thumburl || info.url);
      const pageUrl =
        info.descriptionurl && isSafePublicHttpsUrl(info.descriptionurl)
          ? info.descriptionurl
          : thumbUrl;
      if (!thumbUrl || !pageUrl) continue;

      const rawArtist = info.extmetadata?.Artist?.value
        ? decodeXmlEntities(info.extmetadata.Artist.value).slice(0, 60)
        : '';
      const rawDate = info.extmetadata?.DateTimeOriginal?.value
        ? decodeXmlEntities(info.extmetadata.DateTimeOriginal.value).slice(0, 10)
        : '';
      const rawDesc = info.extmetadata?.ImageDescription?.value
        ? decodeXmlEntities(info.extmetadata.ImageDescription.value).slice(0, 180)
        : undefined;

      const authorParts = ['Wikimedia Commons'];
      if (rawArtist && !rawArtist.toLowerCase().includes('unknown')) {
        authorParts.push(rawArtist);
      }
      if (rawDate && /^\d{4}/.test(rawDate)) {
        authorParts.push(rawDate);
      }

      results.push({
        id: `wmc-${page.pageid ?? results.length}-${Date.now().toString(36)}`,
        platform: 'photo_web',
        kind: 'photo',
        title: cleanTitle,
        url: pageUrl,
        thumbnailUrl: thumbUrl,
        author: authorParts.join(' · '),
        description: rawDesc,
        aspectRatio: w > 0 && h > 0 ? w / h : undefined,
        verifiedSource: true,
      });
    }

    return results;
  } catch {
    return [];
  }
}

export async function fetchPublicFigurePhotos(
  rawQuery: string,
  options?: {
    limit?: number;
    newsArticles?: LiveNewsArticle[];
  }
): Promise<{
  photos: SocialMediaResult[];
  bio?: string;
}> {
  const limit = options?.limit ?? 6;
  const cleanQuery = extractCleanPublicFigureQuery(rawQuery);
  if (!cleanQuery || cleanQuery.length < 2) {
    return { photos: [] };
  }

  const subjectTokens = normalizeForMatch(cleanQuery)
    .split(' ')
    .filter((t) => t.length >= 3);

  const [wpFr, wpEn, commonsPhotos] = await Promise.all([
    fetchWikipediaPortrait('fr', cleanQuery, subjectTokens),
    fetchWikipediaPortrait('en', cleanQuery, subjectTokens),
    fetchWikimediaCommonsPhotos(cleanQuery, subjectTokens, 5),
  ]);

  const photos: SocialMediaResult[] = [];
  const seenImages = new Set<string>();

  const pushPhoto = (item: SocialMediaResult | null | undefined) => {
    if (!item?.thumbnailUrl) return;
    // Deduplicate Wikimedia URLs ignoring thumb/upload host, query strings, or /thumb/ width suffixes
    const imageKey = item.thumbnailUrl
      .split('?')[0]
      .replace(/^https:\/\/thumb\.wikimedia\.org\//i, 'https://upload.wikimedia.org/')
      .replace(/\/thumb\//, '/')
      .replace(/\/\d+px-[^/]+$/, '');
    if (seenImages.has(imageKey)) return;
    seenImages.add(imageKey);
    photos.push(item);
  };

  if (wpFr?.photo) pushPhoto(wpFr.photo);
  if (wpEn?.photo) pushPhoto(wpEn.photo);
  for (const c of commonsPhotos) {
    if (photos.length >= limit) break;
    pushPhoto(c);
  }

  // Supplement with verified press/social-news images (essential for recent appearances & influencers not on Wikimedia)
  const newsArticles = options?.newsArticles ?? [];
  for (const article of newsArticles) {
    if (photos.length >= limit) break;
    if (!article.imageUrl) continue;
    // Check that the article mentions the subject when we have tokens
    if (
      subjectTokens.length > 0 &&
      !matchesSubjectTokens(`${article.title} ${article.description}`, subjectTokens)
    ) {
      continue;
    }
    pushPhoto({
      id: `press-photo-${photos.length}-${Date.now().toString(36)}`,
      platform: 'photo_web',
      kind: 'photo',
      title: article.title,
      url: article.url,
      thumbnailUrl: article.imageUrl,
      author: `${article.source}${article.publishedAt ? ` · ${article.publishedAt}` : ''}`,
      description: article.description ? article.description.slice(0, 180) : undefined,
      verifiedSource: true,
    });
  }

  return {
    photos: photos.slice(0, limit),
    bio: wpFr?.bio || wpEn?.bio,
  };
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
    )}&limit=${Math.min(
      Math.max(limit + 2, 1),
      8
    )}&sort=relevance&flags=no_live&fields=id,title,url,thumbnail_720_url,thumbnail_480_url,embed_url,allow_embed,duration,aspect_ratio,owner.screenname,created_time`;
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
        thumbnail_720_url?: string;
        thumbnail_480_url?: string;
        embed_url?: string;
        allow_embed?: boolean;
        duration?: number;
        aspect_ratio?: number;
        'owner.screenname'?: string;
        created_time?: number;
      }>;
    };

    const items: SocialMediaResult[] = [];
    for (const v of data.list ?? []) {
      if (items.length >= limit) break;
      if (!v.id || !v.title || !v.url) continue;
      if (v.allow_embed === false) continue;
      if (!isSafePublicHttpsUrl(v.url)) continue;

      const embedUrl =
        typeof v.embed_url === 'string' &&
        v.embed_url.startsWith('https://geo.dailymotion.com/')
          ? v.embed_url
          : `https://geo.dailymotion.com/player.html?video=${encodeURIComponent(
              v.id
            )}`;
      const rawThumb = v.thumbnail_720_url || v.thumbnail_480_url;
      const thumb =
        typeof rawThumb === 'string' && rawThumb.startsWith('https://')
          ? rawThumb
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
        durationSeconds:
          typeof v.duration === 'number' && v.duration > 0
            ? Math.round(v.duration)
            : undefined,
        aspectRatio:
          typeof v.aspect_ratio === 'number' && v.aspect_ratio > 0
            ? v.aspect_ratio
            : undefined,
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
  platforms: SocialPlatform[],
  contentType: 'videos' | 'photos' | 'info' | 'all' = 'all'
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

  const isPhotos = contentType === 'photos';
  const cards: SocialMediaResult[] = [];
  for (const platform of platforms) {
    if (platform === 'tiktok') {
      cards.push({
        id: `direct-tiktok-${Date.now().toString(36)}`,
        platform: 'tiktok',
        kind: isPhotos ? 'profile' : 'video',
        title: isPhotos
          ? `Comptes & photos TikTok : « ${q} »`
          : `Explorer les vidéos TikTok : « ${q} »`,
        description: isPhotos
          ? 'Accès direct aux comptes officiels et publications sur TikTok.'
          : 'Accès direct au flux de recherche vidéo officiel sur TikTok.',
        url: isPhotos
          ? `https://www.tiktok.com/search/user?q=${encoded}`
          : `https://www.tiktok.com/search?q=${encoded}`,
        verifiedSource: true,
      });
    } else if (platform === 'instagram') {
      cards.push({
        id: `direct-instagram-${Date.now().toString(36)}`,
        platform: 'instagram',
        kind: isPhotos ? 'profile' : 'video',
        title: isPhotos
          ? `Photos & profils Instagram : « ${q} »`
          : `Explorer les Reels & publications Instagram : « ${q} »`,
        description: isPhotos
          ? 'Accès direct aux photos et comptes publics sur Instagram.'
          : 'Accès direct aux publications et Reels publics sur Instagram.',
        url: tagSlug
          ? `https://www.instagram.com/explore/tags/${tagSlug}/`
          : `https://www.instagram.com/explore/`,
        verifiedSource: true,
      });
    } else if (platform === 'facebook') {
      cards.push({
        id: `direct-facebook-${Date.now().toString(36)}`,
        platform: 'facebook',
        kind: isPhotos ? 'profile' : 'video',
        title: isPhotos
          ? `Photos & pages publiques Facebook : « ${q} »`
          : `Explorer les vidéos publiques Facebook : « ${q} »`,
        description: isPhotos
          ? 'Accès direct aux photos et pages publiques sur Facebook.'
          : 'Accès direct aux vidéos et publications publiques sur Facebook.',
        url: isPhotos
          ? `https://www.facebook.com/search/photos/?q=${encoded}`
          : `https://www.facebook.com/search/videos/?q=${encoded}`,
        verifiedSource: true,
      });
    } else if (platform === 'snapchat') {
      cards.push({
        id: `direct-snapchat-${Date.now().toString(36)}`,
        platform: 'snapchat',
        kind: isPhotos ? 'profile' : 'video',
        title: isPhotos
          ? `Profils publics Snapchat : « ${q} »`
          : `Explorer Snapchat Spotlight : « ${q} »`,
        description: isPhotos
          ? 'Accès direct aux profils publics et contenus Snapchat.'
          : 'Accès direct aux vidéos publiques Spotlight sur Snapchat.',
        url: `https://www.snapchat.com/explore/${encoded}`,
        verifiedSource: true,
      });
    }
  }
  return cards;
}
