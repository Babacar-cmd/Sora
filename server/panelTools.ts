import type {
  GroundingSource,
  PanelBriefing,
  PanelistIntervention,
  PanelResourceItem,
  PresentationSlide,
  SharedResource,
  SocialMediaResult,
} from '../src/types/sora.ts';
import {
  fetchBingNewsRss,
  fetchDailymotionVideos,
} from './liveWebFallback.ts';
import { createPresentationShare } from './shareStore.ts';

function isSafeHttpsUrl(raw?: string): boolean {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:') return false;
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

function cleanText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function cleanStringArray(raw: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    if (out.length >= maxItems) break;
    const txt = cleanText(item, maxLen);
    if (txt) out.push(txt);
  }
  return out;
}

async function fetchWikipediaReference(
  lang: 'fr' | 'en',
  topic: string
): Promise<PanelResourceItem[]> {
  try {
    const apiUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
      topic
    )}&gsrlimit=2&prop=extracts|info&inprop=url&exintro=1&explaintext=1&exsentences=2&format=json`;
    const res = await fetch(apiUrl, {
      headers: {
        'User-Agent': 'SoraResearchBot/1.0 (panel-reference)',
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
            title?: string;
            index?: number;
            fullurl?: string;
            extract?: string;
          }
        >;
      };
    };

    const pages = Object.values(data.query?.pages ?? {}).sort(
      (a, b) => (a.index ?? 99) - (b.index ?? 99)
    );

    const refs: PanelResourceItem[] = [];
    for (const p of pages) {
      if (!p.title || !p.fullurl || !isSafeHttpsUrl(p.fullurl)) continue;
      refs.push({
        title: p.title.trim(),
        url: p.fullurl,
        source: lang === 'fr' ? 'Wikipédia (FR)' : 'Wikipedia (EN)',
        kind: 'reference',
        excerpt: p.extract ? cleanText(p.extract, 220) : undefined,
      });
    }
    return refs;
  } catch {
    return [];
  }
}

function normalizePanelists(raw: unknown, topic: string): PanelistIntervention[] {
  const list: PanelistIntervention[] = [];
  if (Array.isArray(raw)) {
    for (let i = 0; i < raw.length && list.length < 5; i++) {
      const item = raw[i];
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const role = cleanText(obj.role, 80) || `Panéliste ${i + 1}`;
      const title = cleanText(obj.title, 120) || `Angle d’analyse ${i + 1}`;
      const thesis = cleanText(obj.thesis, 320);
      const keyPoints = cleanStringArray(obj.keyPoints, 5, 240);
      const debateTension = cleanText(obj.debateTension, 220) || undefined;
      if (!thesis && keyPoints.length === 0) continue;
      list.push({
        id: `pan-${i + 1}`,
        role,
        title,
        thesis: thesis || keyPoints[0] || `Éclairage expert sur ${topic}.`,
        keyPoints:
          keyPoints.length > 0
            ? keyPoints
            : [thesis || `Point d’analyse majeur sur ${topic}.`],
        debateTension,
      });
    }
  }

  if (list.length === 0) {
    return [
      {
        id: 'pan-1',
        role: 'Angle Stratégique & Gouvernance',
        title: `Enjeux structurels de « ${topic} »`,
        thesis: `Clarifier le cadre décisionnel et les priorités concrètes autour de ${topic}.`,
        keyPoints: [
          'Identifier les acteurs clés, responsabilités et arbitrages prioritaires.',
          'Évaluer les risques opérationnels et les leviers de gouvernance.',
        ],
      },
      {
        id: 'pan-2',
        role: 'Angle Terrain & Mise en œuvre',
        title: 'Réalités opérationnelles et ressources mobilisables',
        thesis: `Passer de la vision théorique à une exécution mesurable et durable.`,
        keyPoints: [
          'S’appuyer sur des indicateurs concrets et des retours d’expérience vérifiés.',
          'Anticiper les freins d’adoption et les besoins en compétences.',
        ],
      },
    ];
  }

  return list;
}

export interface CreatePanelInput {
  topic: string;
  subtitle?: string;
  problematic?: string;
  contextSummary?: string;
  panelists?: unknown;
  keyTakeaways?: unknown;
  debateQuestions?: unknown;
  existingSources?: GroundingSource[];
}

export async function buildExpertPanelWithTangibleResources(
  input: CreatePanelInput
): Promise<{
  panel: PanelBriefing;
  sources: GroundingSource[];
  videos: SocialMediaResult[];
  dossierShare: SharedResource;
}> {
  const topic = cleanText(input.topic, 140) || 'Panel thématique';
  const subtitle = cleanText(input.subtitle, 180) || undefined;
  const problematic =
    cleanText(input.problematic, 280) ||
    `Quels sont les enjeux concrets, les arbitrages et les pistes d’action fiables autour de « ${topic} » ?`;
  const contextSummary =
    cleanText(input.contextSummary, 600) ||
    `Panel thématique structuré préparé pour Babacar sur « ${topic} », appuyé par des sources publiques vérifiées, des contenus multimédias et un dossier téléchargeable multi-formats.`;

  const panelists = normalizePanelists(input.panelists, topic);
  const keyTakeaways = cleanStringArray(input.keyTakeaways, 6, 220);
  const debateQuestions = cleanStringArray(input.debateQuestions, 4, 200);

  // Gather real, tangible resources in parallel (live news articles, reference briefs, playable videos)
  const [newsRes, wpFr, wpEn, videoItems] = await Promise.all([
    fetchBingNewsRss(topic, 7),
    fetchWikipediaReference('fr', topic),
    fetchWikipediaReference('en', topic),
    fetchDailymotionVideos(topic, 3),
  ]);

  const resources: PanelResourceItem[] = [];
  const seenUrls = new Set<string>();

  const pushResource = (item: PanelResourceItem) => {
    if (!isSafeHttpsUrl(item.url) || seenUrls.has(item.url)) return;
    seenUrls.add(item.url);
    resources.push(item);
  };

  for (const article of newsRes.articles) {
    pushResource({
      title: article.title,
      url: article.url,
      source: article.source,
      kind: 'article',
      publishedAt: article.publishedAt,
      excerpt: article.description ? cleanText(article.description, 200) : undefined,
    });
  }

  for (const ref of [...wpFr.slice(0, 2), ...wpEn.slice(0, 1)]) {
    pushResource(ref);
  }

  for (const vid of videoItems) {
    pushResource({
      title: vid.title,
      url: vid.url,
      source: vid.author || 'Vidéo / Reportage public',
      kind: 'video',
    });
  }

  for (const src of input.existingSources ?? []) {
    if (!isSafeHttpsUrl(src.uri)) continue;
    let host = 'Source web';
    try {
      host = new URL(src.uri).hostname.replace(/^www\./, '');
    } catch {
      // keep default
    }
    pushResource({
      title: cleanText(src.title, 140) || host,
      url: src.uri,
      source: host,
      kind: 'article',
    });
  }

  const finalResources = resources.slice(0, 10);

  // Build tangible multi-format Panel Dossier (PDF + Word + PowerPoint + public share page)
  const slides: PresentationSlide[] = [
    {
      title: `Cadrage & Problématique : ${topic}`,
      bullets: [
        `Problématique directrice : ${problematic}`,
        contextSummary,
        `Nombre d’angles d’expertise mobilisés : ${panelists.length} interventions complémentaires`,
        `Ressources palpables vérifiées incluses : ${finalResources.length} sources & médias`,
      ],
      highlight: problematic,
    },
    ...panelists.map((p, idx) => ({
      title: `Panel ${idx + 1} · ${p.role} — ${p.title}`,
      bullets: [
        `Thèse centrale : ${p.thesis}`,
        ...p.keyPoints,
      ].slice(0, 6),
      highlight: p.debateTension
        ? `Point de débat : ${p.debateTension}`
        : p.thesis,
    })),
    {
      title: 'Synthèse, Recommandations & Questions de débat',
      bullets: [
        ...(keyTakeaways.length > 0
          ? keyTakeaways
          : ['Croiser les points de vue institutionnels, techniques et terrain avant toute décision.']),
        ...(debateQuestions.length > 0
          ? [`Question d’ouverture du débat : ${debateQuestions[0]}`]
          : []),
      ].slice(0, 6),
      highlight:
        keyTakeaways[0] ||
        'Synthèse actionnable prête pour la discussion et la prise de décision.',
    },
    {
      title: 'Ressources palpables & Sources vérifiées',
      bullets:
        finalResources.length > 0
          ? finalResources.slice(0, 6).map(
              (r) =>
                `${r.title} (${r.source}${
                  r.publishedAt ? `, ${r.publishedAt}` : ''
                }) — ${r.url}`
            )
          : ['Dossier de panel établi par Sora pour Babacar.'],
      highlight: `${finalResources.length} ressource(s) vérifiée(s) et consultable(s) directement.`,
    },
  ];

  const { resource: dossierShare } = await createPresentationShare({
    title: `Panel · ${topic}`,
    subtitle: subtitle || problematic.slice(0, 180),
    slides,
  });

  const now = Date.now();
  const dateLabel = new Date(now).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const panel: PanelBriefing = {
    id: `pnl-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    topic,
    subtitle,
    problematic,
    createdAt: now,
    dateLabel,
    contextSummary,
    panelists,
    keyTakeaways:
      keyTakeaways.length > 0
        ? keyTakeaways
        : panelists.map((p) => `${p.role} : ${p.thesis}`).slice(0, 4),
    debateQuestions:
      debateQuestions.length > 0
        ? debateQuestions
        : [
            `Quel angle de ce panel sur « ${topic} » souhaites-tu approfondir en priorité ?`,
            'Quels arbitrages concrets te semblent les plus urgents sur le terrain ?',
          ],
    resources: finalResources,
    dossierShare,
  };

  const sources: GroundingSource[] = finalResources.map((r) => ({
    title: `${r.title} (${r.source}${r.publishedAt ? `, ${r.publishedAt}` : ''})`,
    uri: r.url,
  }));

  return {
    panel,
    sources,
    videos: videoItems,
    dossierShare,
  };
}
