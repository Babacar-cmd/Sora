import type {
  AcademicThesisProject,
  PresentationSlide,
  SharedResource,
  ThesisChapter,
  ThesisCitationStyle,
  ThesisDefenseQuestion,
  ThesisLevel,
  ThesisReference,
} from '../src/types/sora.ts';
import { createPresentationShare } from './shareStore.ts';

export interface ThesisChapterInput {
  number?: string;
  title: string;
  objective?: string;
  targetWords?: number;
  sections?: Array<{
    title: string;
    content: string;
    keyPoints?: string[];
  }>;
  methodologicalTip?: string;
}

export interface ThesisReferenceInput {
  authors?: string;
  year?: string;
  title: string;
  source?: string;
  type?: ThesisReference['type'];
  verificationNote?: string;
}

export interface ThesisDefenseQuestionInput {
  category?: ThesisDefenseQuestion['category'];
  question: string;
  suggestedAnswer: string;
}

export interface BuildAcademicThesisInput {
  level?: ThesisLevel | string;
  title: string;
  subtitle?: string;
  discipline?: string;
  topic?: string;
  institution?: string;
  faculty?: string;
  authorName?: string;
  supervisorName?: string;
  academicYear?: string;
  citationStyle?: ThesisCitationStyle | string;
  abstractFr?: string;
  abstractEn?: string;
  keywords?: string[];
  problematic?: string;
  researchQuestions?: string[];
  generalObjective?: string;
  specificObjectives?: string[];
  hypotheses?: string[];
  methodologyApproach?: string;
  methodologyTools?: string[];
  sampleOrCorpus?: string;
  analysisMethod?: string;
  chapters?: ThesisChapterInput[];
  references?: ThesisReferenceInput[];
  defenseQuestions?: ThesisDefenseQuestionInput[];
  generateFiles?: boolean;
}

const VALID_REF_TYPES = new Set<ThesisReference['type']>([
  'ouvrage',
  'article',
  'these',
  'rapport',
  'web',
  'norme',
]);

const VALID_DEFENSE_CATEGORIES = new Set<ThesisDefenseQuestion['category']>([
  'problématique',
  'méthodologie',
  'résultats',
  'limites',
  'perspectives',
]);

function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  const cleaned = val.trim().replace(/\s+\n/g, '\n');
  if (!cleaned) return fallback;
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1).trim()}…` : cleaned;
}

function clampStringArray(val: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(val)) return [];
  const out: string[] = [];
  for (const item of val) {
    const s = clampStr(item, maxLen);
    if (s && !out.includes(s)) out.push(s);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function normalizeThesisLevel(raw?: string): ThesisLevel {
  const s = String(raw || '').toLowerCase().trim();
  if (
    s.includes('master') ||
    s.includes('m1') ||
    s.includes('m2') ||
    s.includes('ingenieur') ||
    s.includes('ingénieur') ||
    s.includes('bac+5') ||
    s.includes('bac +5')
  ) {
    return 'master';
  }
  return 'licence';
}

export function normalizeCitationStyle(raw?: string): ThesisCitationStyle {
  const s = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (s.includes('ISO')) return 'ISO690';
  if (s.includes('IEEE')) return 'IEEE';
  if (s.includes('VANCOUVER')) return 'Vancouver';
  return 'APA7';
}

export function formatThesisReference(
  ref: {
    authors: string;
    year: string;
    title: string;
    source: string;
    type: ThesisReference['type'];
  },
  style: ThesisCitationStyle,
  index: number
): string {
  const authors = ref.authors || 'Auteur(s) à préciser';
  const year = ref.year || 's.d.';
  const title = ref.title;
  const source = ref.source || 'Source / éditeur à vérifier';

  if (style === 'ISO690') {
    const cleanAuthors = authors.replace(/\.+$/, '');
    return `${cleanAuthors.toUpperCase()}. ${title}. ${source}, ${year}.`;
  }
  if (style === 'IEEE') {
    return `[${index + 1}] ${authors}, "${title}," ${source}, ${year}.`;
  }
  if (style === 'Vancouver') {
    return `${index + 1}. ${authors}. ${title}. ${source}; ${year}.`;
  }
  // APA 7 default
  return `${authors} (${year}). ${title}. ${source}.`;
}

function buildDefaultChapters(
  level: ThesisLevel,
  title: string,
  discipline: string,
  topic: string
): ThesisChapter[] {
  const isMaster = level === 'master';
  if (isMaster) {
    return [
      {
        id: 'chap-0',
        number: 'Introduction générale',
        title: 'Contextualisation, problématique et architecture de recherche',
        objective:
          'Ancrer scientifiquement le sujet, justifier sa pertinence socio-économique et académique, et annoncer le protocole de recherche.',
        targetWords: 2200,
        sections: [
          {
            title: '1. Contexte général et justification du choix du sujet',
            content: `Présenter les mutations actuelles liées à « ${topic} » dans le champ de ${discipline}, du niveau international jusqu'au contexte local/régional.`,
            keyPoints: [
              'Chiffres récents sourcés et vérifiés',
              'Intérêt personnel, académique et professionnel',
              'Délimitation spatiale, temporelle et conceptuelle',
            ],
          },
          {
            title: '2. Problématique, questions et hypothèses de recherche',
            content: `Formuler la tension centrale autour de « ${title} » en une question principale claire, déclinée en questions secondaires et hypothèses falsifiables.`,
            keyPoints: [
              'Question centrale unique et opérationnelle',
              'Objectif général + 3 à 4 objectifs spécifiques',
              'Hypothèses articulées aux indicateurs d’évaluation',
            ],
          },
          {
            title: '3. Méthodologie globale et annonce du plan',
            content:
              'Esquisser la démarche scientifique adoptée (revue critique, protocole empirique, outils d’analyse) et justifier la logique de progression des trois parties.',
          },
        ],
        methodologicalTip:
          'Rédigez la version définitive de l’introduction générale en dernier afin qu’elle reflète exactement vos résultats.',
      },
      {
        id: 'chap-1',
        number: 'Partie I',
        title: 'Revue critique de la littérature et cadre conceptuel',
        objective:
          'Positionner le mémoire dans les débats scientifiques existants et identifier le verrou ou angle mort traité.',
        targetWords: 7500,
        sections: [
          {
            title: 'Chapitre 1. Clarification conceptuelle et fondements théoriques',
            content: `Définir rigoureusement les concepts clés de « ${topic} » en confrontant plusieurs écoles de pensée et cadres théoriques de référence en ${discipline}.`,
            keyPoints: [
              'Tableau comparatif des définitions et courants théoriques',
              'Cadre réglementaire, normatif ou technologique pertinent',
            ],
          },
          {
            title: 'Chapitre 2. État de l’art et synthèse critique des travaux antérieurs',
            content:
              'Analyser de façon thématique (et non simplement chronologique) les études empiriques récentes, leurs méthodologies, leurs résultats et leurs limites.',
            keyPoints: [
              'Matrice de synthèse (Auteur / Année / Méthode / Résultats / Limites)',
              'Identification explicite du gap de recherche',
            ],
          },
        ],
        methodologicalTip:
          'En Master (M2), chaque paragraphe de revue de littérature doit confronter au moins deux auteurs et déboucher sur une position analytique.',
      },
      {
        id: 'chap-2',
        number: 'Partie II',
        title: 'Cadre méthodologique et protocole empirique',
        objective:
          'Garantir la reproductibilité, la validité interne/externe et la conformité éthique de l’étude.',
        targetWords: 6500,
        sections: [
          {
            title: 'Chapitre 3. Posture épistémologique et design de recherche',
            content:
              'Justifier le positionnement (positiviste, interprétativiste ou pragmatique), l’approche (qualitative, quantitative ou mixte) et la stratégie empirique.',
          },
          {
            title: 'Chapitre 4. Corpus, échantillonnage, collecte et traitement des données',
            content:
              'Décrire précisément la population cible, la méthode d’échantillonnage, les instruments de mesure (questionnaire, guide d’entretien, protocole expérimental), les biais potentiels et les techniques d’analyse.',
            keyPoints: [
              'Opérationnalisation des variables et indicateurs',
              'Critères de validité, fiabilité et consentement éclairé',
              'Protection des données personnelles (ex. Loi n° 2008-12 au Sénégal)',
            ],
          },
        ],
        methodologicalTip:
          'Précisez toujours les limites méthodologiques dès ce chapitre et expliquez comment vous les atténuez.',
      },
      {
        id: 'chap-3',
        number: 'Partie III',
        title: 'Analyse des résultats, discussion critique et apports',
        objective:
          'Présenter objectivement les preuves recueillies, éprouver les hypothèses et dialoguer avec la littérature.',
        targetWords: 8500,
        sections: [
          {
            title: 'Chapitre 5. Présentation structurée des résultats',
            content:
              'Restituer les résultats quantitatifs et/ou qualitatifs à l’aide de tableaux, graphiques ou verbatims numérotés, commentés sans interprétation hâtive.',
          },
          {
            title: 'Chapitre 6. Discussion, validation des hypothèses et recommandations',
            content:
              'Comparer vos résultats aux travaux de la Partie I, statuer clairement sur chaque hypothèse (confirmée / nuancée / infirmée) et formuler des recommandations priorisées et mesurables.',
            keyPoints: [
              'Apports théoriques, méthodologiques et managériaux/techniques',
              'Plan d’action opérationnel (horizon, responsable, KPI, coût/risque)',
              'Limites de l’étude et pistes de recherche future (ex. doctorat)',
            ],
          },
        ],
        methodologicalTip:
          'Un jury de Master distingue nettement la présentation factuelle des données de leur interprétation critique.',
      },
      {
        id: 'chap-4',
        number: 'Conclusion générale',
        title: 'Bilan scientifique, portée des apports et ouverture',
        objective:
          'Répondre directement à la problématique centrale et synthétiser la contribution originale du mémoire.',
        targetWords: 1500,
        sections: [
          {
            title: 'Synthèse et réponse directe à la problématique',
            content:
              'Rappeler la question de départ, la démarche mobilisée et les résultats décisifs en évitant toute répétition mécanique.',
          },
          {
            title: 'Limites et perspectives de recherche',
            content:
              'Exposer avec honnêteté intellectuelle les limites rencontrées (données, durée, périmètre) et ouvrir vers de nouvelles pistes scientifiques ou industrielles.',
          },
        ],
      },
    ];
  }

  // Licence (L3) default structure
  return [
    {
      id: 'chap-0',
      number: 'Introduction générale',
      title: 'Présentation du sujet et démarche de travail',
      objective:
        'Situer clairement le sujet, poser la problématique et annoncer la méthode et le plan du mémoire de Licence.',
      targetWords: 1400,
      sections: [
        {
          title: '1. Contexte et intérêt du sujet',
          content: `Expliquer pourquoi « ${topic} » est un enjeu concret aujourd’hui en ${discipline} et préciser le cadre d’étude (organisation, terrain ou cas pratique).`,
        },
        {
          title: '2. Problématique et objectifs',
          content: `Formuler une question centrale précise autour de « ${title} », accompagnée d’un objectif général et de 2 à 3 objectifs spécifiques.`,
        },
        {
          title: '3. Méthodologie et annonce du plan',
          content:
            'Indiquer brièvement comment les informations et données ont été recueillies (recherche documentaire, stage, entretiens, mini-enquête ou prototype) et présenter les trois parties.',
        },
      ],
      methodologicalTip:
        'En Licence (L3), la clarté de la problématique et la cohérence du plan comptent davantage qu’une accumulation de jargon.',
    },
    {
      id: 'chap-1',
      number: 'Partie I',
      title: 'Cadre théorique et contexte d’étude',
      objective:
        'Maîtriser les définitions essentielles, les concepts fondamentaux et l’environnement étudié.',
      targetWords: 4500,
      sections: [
        {
          title: 'Chapitre 1. Définitions et notions fondamentales',
          content: `Définir clairement les termes clés liés à « ${topic} » à partir d’ouvrages et d’articles de référence vérifiés.`,
        },
        {
          title: 'Chapitre 2. Présentation de l’environnement / cadre pratique',
          content:
            'Décrire l’organisation, le secteur, les acteurs concernés ou le dispositif technique analysé, ainsi que l’existant.',
        },
      ],
    },
    {
      id: 'chap-2',
      number: 'Partie II',
      title: 'Méthodologie et mise en œuvre de l’étude',
      objective:
        'Expliquer simplement et concrètement comment le travail de terrain ou technique a été réalisé.',
      targetWords: 3800,
      sections: [
        {
          title: 'Chapitre 3. Démarche et outils de collecte / réalisation',
          content:
            'Présenter la méthode suivie (étapes chronologiques, outils logiciels, questionnaire, grille d’observation ou architecture de solution).',
        },
        {
          title: 'Chapitre 4. Diagnostic, difficultés rencontrées et solutions',
          content:
            'Exposer le déroulement concret de l’étude, les contraintes rencontrées et la manière dont elles ont été surmontées.',
        },
      ],
      methodologicalTip:
        'Incluez un schéma de votre démarche (étapes 1 → 4) : il aide immédiatement le jury à suivre votre logique.',
    },
    {
      id: 'chap-3',
      number: 'Partie III',
      title: 'Résultats, analyse et recommandations',
      objective:
        'Présenter les résultats obtenus, répondre aux objectifs fixés et proposer des améliorations réalistes.',
      targetWords: 4200,
      sections: [
        {
          title: 'Chapitre 5. Présentation et interprétation des résultats',
          content:
            'Synthétiser les principaux constats (tableaux, graphiques, captures d’écran ou retours d’expérience) et les relier aux objectifs spécifiques.',
        },
        {
          title: 'Chapitre 6. Recommandations pratiques et plan de mise en œuvre',
          content:
            'Proposer 3 à 5 actions concrètes, réalistes et priorisées pour résoudre les problèmes identifiés.',
        },
      ],
    },
    {
      id: 'chap-4',
      number: 'Conclusion générale',
      title: 'Synthèse des acquis et perspectives',
      objective:
        'Répondre à la question de départ et mettre en lumière les apports personnels et professionnels.',
      targetWords: 900,
      sections: [
        {
          title: 'Bilan du travail accompli',
          content:
            'Résumer la réponse apportée à la problématique, les principales limites de l’étude et une ouverture concrète.',
        },
      ],
    },
  ];
}

function buildDefaultDefenseQuestions(
  level: ThesisLevel,
  title: string,
  topic: string
): ThesisDefenseQuestion[] {
  const base: ThesisDefenseQuestion[] = [
    {
      id: 'q-1',
      category: 'problématique',
      question: `Pourquoi avoir choisi de travailler précisément sur « ${topic} » et quelle est la valeur ajoutée de votre problématique ?`,
      suggestedAnswer:
        'Rappeler en 30 secondes le constat de départ (chiffre ou fait réel), la lacune constatée sur le terrain/dans la littérature, et l’objectif concret que votre mémoire vient combler.',
    },
    {
      id: 'q-2',
      category: 'méthodologie',
      question:
        'Pourquoi avez-vous retenu cette méthodologie plutôt qu’une autre approche, et quels sont ses principaux biais ?',
      suggestedAnswer:
        'Justifier l’adéquation entre votre question de recherche, les ressources disponibles et le terrain. Reconnaître un biais précis (ex. taille d’échantillon) et préciser la précaution prise pour le limiter.',
    },
    {
      id: 'q-3',
      category: 'résultats',
      question: `Quel est le résultat le plus marquant de « ${title} » et en quoi répond-il à vos objectifs ?`,
      suggestedAnswer:
        'Citer directement 1 résultat chiffré ou factuel clé, le relier à votre hypothèse/objectif principal, puis expliquer sa portée pratique pour les parties prenantes.',
    },
    {
      id: 'q-4',
      category: 'limites',
      question:
        'Quelles limites reconnaissez-vous à votre étude et que changeriez-vous si vous deviez la refaire ?',
      suggestedAnswer:
        'Répondre avec transparence (périmètre temporel, accès aux données, généralisation limitée) et montrer votre esprit critique en indiquant une amélioration méthodologique précise.',
    },
  ];

  if (level === 'master') {
    base.push({
      id: 'q-5',
      category: 'perspectives',
      question:
        'Comment votre travail pourrait-il être prolongé en recherche (doctorat) ou industrialisé à plus grande échelle ?',
      suggestedAnswer:
        'Présenter deux pistes concrètes : l’extension empirique (échantillon multi-sites ou longitudinal) et la validation opérationnelle des recommandations avec indicateurs de suivi.',
    });
  } else {
    base.push({
      id: 'q-5',
      category: 'perspectives',
      question:
        'Quelle est la toute première recommandation que vous mettriez en œuvre dès demain sur le terrain ?',
      suggestedAnswer:
        'Choisir l’action ayant le meilleur rapport impact/coût, préciser qui la porte, l’échéance (court terme) et l’indicateur simple qui prouvera son succès.',
    });
  }

  return base;
}

function buildDefenseSlides(project: AcademicThesisProject): PresentationSlide[] {
  const slides: PresentationSlide[] = [
    {
      title: project.title,
      bullets: [
        `${project.levelLabel} · ${project.discipline}`,
        project.institution
          ? `Établissement : ${project.institution}${project.faculty ? ` (${project.faculty})` : ''}`
          : 'Cadre académique LMD (soutenance)',
        project.authorName
          ? `Présenté par : ${project.authorName}`
          : 'Auteur : à compléter',
        project.supervisorName
          ? `Sous la direction de : ${project.supervisorName}`
          : 'Encadrant : à compléter',
        project.academicYear
          ? `Année académique : ${project.academicYear}`
          : `Norme bibliographique : ${project.citationStyle}`,
      ],
      highlight: `${project.targetPagesRange} · ${project.targetWordsRange}`,
      speakerNotes:
        'Saluer le président et les membres du jury. Annoncer le titre exact et remercier votre encadrant en 20 secondes maximum.',
    },
    {
      title: '1. Contexte & Problématique',
      bullets: [
        `Sujet : ${project.topic}`,
        `Problématique : ${project.problematic}`,
        ...project.researchQuestions.slice(0, 3).map((q, i) => `Q${i + 1} : ${q}`),
      ],
      highlight: project.problematic.slice(0, 140),
      speakerNotes:
        'Aller droit à la tension centrale du sujet. Montrer en quoi la question mérite une étude rigoureuse.',
    },
    {
      title: '2. Objectifs & Hypothèses',
      bullets: [
        `Objectif général : ${project.objectives.general}`,
        ...project.objectives.specific.slice(0, 3).map((o, i) => `OS${i + 1} : ${o}`),
        ...project.hypotheses.slice(0, 2).map((h, i) => `H${i + 1} : ${h}`),
      ],
      speakerNotes:
        'Souligner la cohérence directe entre les objectifs spécifiques et les hypothèses testées.',
    },
    {
      title: '3. Méthodologie de recherche',
      bullets: [
        `Approche : ${project.methodology.approach}`,
        `Corpus / Échantillon : ${project.methodology.sampleOrCorpus}`,
        `Outils mobilisés : ${project.methodology.tools.slice(0, 4).join(', ')}`,
        `Analyse : ${project.methodology.analysisMethod}`,
      ],
      speakerNotes:
        'Justifier pourquoi cette méthode est la plus adaptée et mentionner la conformité éthique / protection des données.',
    },
    {
      title: '4. Architecture du mémoire',
      bullets: project.chapters.slice(0, 5).map(
        (c) => `${c.number} — ${c.title} (~${c.targetWords} mots)`
      ),
      speakerNotes:
        'Présenter la progression logique en insistant sur la transition entre revue théorique, méthode et résultats.',
    },
    {
      title: '5. Résultats clés & Recommandations',
      bullets: [
        'Structurer la restitution autour des objectifs spécifiques (tableaux / graphiques lisibles).',
        'Statuer explicitement sur chaque hypothèse (confirmée, nuancée ou infirmée).',
        'Prioriser des recommandations réalistes avec échéances et indicateurs de suivi.',
        'Assumer les limites de l’étude avec rigueur scientifique.',
      ],
      speakerNotes:
        'Ne jamais lire vos tableaux mot à mot : commenter uniquement les écarts, tendances et enseignements décisifs.',
    },
    {
      title: '6. Références & Préparation aux questions',
      bullets: [
        `Norme appliquée : ${project.citationStyle} (${project.references.length} référence(s) structurée(s))`,
        ...project.defenseQuestions.slice(0, 3).map((q) => `Question jury : ${q.question}`),
      ],
      highlight: 'Intégrité académique : vérifier chaque DOI, auteur, date et pagination avant dépôt.',
      speakerNotes:
        'Conclure sobrement : « Je vous remercie pour votre attention et reste à votre écoute pour vos questions et observations. »',
    },
  ];

  // Add compact chapter slides when rich content is supplied
  for (const chap of project.chapters.slice(0, 4)) {
    const sectionBullets = chap.sections.slice(0, 4).map((s) => `${s.title} — ${s.content.slice(0, 120)}`);
    if (sectionBullets.length > 0) {
      slides.push({
        title: `${chap.number} : ${chap.title}`,
        bullets: sectionBullets,
        highlight: chap.objective.slice(0, 140),
        speakerNotes: chap.methodologicalTip,
      });
    }
  }

  return slides;
}

export async function buildAcademicThesis(
  input: BuildAcademicThesisInput
): Promise<{ thesis: AcademicThesisProject; share?: SharedResource }> {
  const title = clampStr(input.title, 220);
  if (!title) {
    throw new Error('Le titre du mémoire est requis.');
  }

  const level = normalizeThesisLevel(input.level);
  const isMaster = level === 'master';
  const citationStyle = normalizeCitationStyle(input.citationStyle);
  const discipline = clampStr(input.discipline, 120, 'Sciences, Technologies & Gestion');
  const topic = clampStr(input.topic, 220, title);

  const rawChapters = Array.isArray(input.chapters) && input.chapters.length > 0
    ? input.chapters.slice(0, 8)
    : [];

  const chapters: ThesisChapter[] =
    rawChapters.length > 0
      ? rawChapters.map((c, idx) => ({
          id: `chap-${idx}`,
          number: clampStr(c.number, 60, idx === 0 ? 'Introduction générale' : `Chapitre ${idx}`),
          title: clampStr(c.title, 180, `Section ${idx + 1}`),
          objective: clampStr(
            c.objective,
            400,
            'Développer l’argumentation scientifique et répondre aux objectifs associés.'
          ),
          targetWords:
            typeof c.targetWords === 'number' && Number.isFinite(c.targetWords) && c.targetWords >= 200
              ? Math.round(Math.min(20000, c.targetWords))
              : isMaster
                ? 4500
                : 2500,
          sections:
            Array.isArray(c.sections) && c.sections.length > 0
              ? c.sections.slice(0, 8).map((s, sIdx) => ({
                  title: clampStr(s.title, 160, `${idx + 1}.${sIdx + 1} Sous-section`),
                  content: clampStr(s.content, 2400, 'Contenu à développer avec sources vérifiées.'),
                  keyPoints: clampStringArray(s.keyPoints, 6, 200),
                }))
              : [
                  {
                    title: `${idx + 1}.1 Axe principal`,
                    content: clampStr(c.objective, 1200, 'Contenu à rédiger et argumenter.'),
                  },
                ],
          methodologicalTip: clampStr(c.methodologicalTip, 350) || undefined,
        }))
      : buildDefaultChapters(level, title, discipline, topic);

  const rawRefs = Array.isArray(input.references) ? input.references.slice(0, 30) : [];
  const references: ThesisReference[] =
    rawRefs.length > 0
      ? rawRefs.map((r, idx) => {
          const refType: ThesisReference['type'] =
            r.type && VALID_REF_TYPES.has(r.type) ? r.type : 'article';
          const normalized = {
            authors: clampStr(r.authors, 180, 'Auteur(s) à compléter'),
            year: clampStr(r.year, 20, 'à vérifier'),
            title: clampStr(r.title, 260, 'Référence à préciser'),
            source: clampStr(r.source, 220, 'Revue / Éditeur / URL officielle à vérifier'),
            type: refType,
          };
          return {
            id: `ref-${idx + 1}`,
            ...normalized,
            formatted: formatThesisReference(normalized, citationStyle, idx),
            verificationNote:
              clampStr(r.verificationNote, 200) ||
              'À vérifier avant dépôt (auteur exact, année, édition/DOI et pagination).',
          };
        })
      : [
          {
            id: 'ref-1',
            authors: 'Eco, U.',
            year: 'à vérifier',
            title: 'Comment écrire sa thèse',
            source: 'Ouvrage de méthodologie académique (édition à préciser)',
            type: 'ouvrage',
            formatted: formatThesisReference(
              {
                authors: 'Eco, U.',
                year: 'édition à vérifier',
                title: 'Comment écrire sa thèse',
                source: 'Édition française à préciser selon votre bibliothèque',
                type: 'ouvrage',
              },
              citationStyle,
              0
            ),
            verificationNote: 'Vérifier l’année de l’édition consultée et l’éditeur exact.',
          },
          {
            id: 'ref-2',
            authors: 'Quivy, R., & Van Campenhoudt, L.',
            year: 'à vérifier',
            title: 'Manuel de recherche en sciences sociales',
            source: 'Dunod (édition à préciser)',
            type: 'ouvrage',
            formatted: formatThesisReference(
              {
                authors: 'Quivy, R., & Van Campenhoudt, L.',
                year: 'édition à vérifier',
                title: 'Manuel de recherche en sciences sociales',
                source: 'Dunod (édition à préciser)',
                type: 'ouvrage',
              },
              citationStyle,
              1
            ),
            verificationNote: 'Vérifier l’édition exacte utilisée (ex. 4e ou 5e éd.).',
          },
        ];

  const rawDefense = Array.isArray(input.defenseQuestions)
    ? input.defenseQuestions.slice(0, 12)
    : [];
  const defenseQuestions: ThesisDefenseQuestion[] =
    rawDefense.length > 0
      ? rawDefense.map((q, idx) => ({
          id: `q-${idx + 1}`,
          category:
            q.category && VALID_DEFENSE_CATEGORIES.has(q.category)
              ? q.category
              : 'problématique',
          question: clampStr(q.question, 320),
          suggestedAnswer: clampStr(q.suggestedAnswer, 900),
        }))
      : buildDefaultDefenseQuestions(level, title, topic);

  const researchQuestions = clampStringArray(input.researchQuestions, 5, 280);
  const specificObjectives = clampStringArray(input.specificObjectives, 6, 260);
  const hypotheses = clampStringArray(input.hypotheses, 5, 280);
  const keywords = clampStringArray(input.keywords, 8, 50);
  const methodologyTools = clampStringArray(input.methodologyTools, 10, 100);

  const estimatedWords = chapters.reduce((sum, c) => sum + c.targetWords, 0);

  const thesis: AcademicThesisProject = {
    id: `memoire-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    level,
    levelLabel: isMaster ? 'Mémoire de Master (M2)' : 'Mémoire de Licence (L3)',
    title,
    subtitle: clampStr(input.subtitle, 220) || undefined,
    discipline,
    topic,
    institution: clampStr(input.institution, 160) || undefined,
    faculty: clampStr(input.faculty, 160) || undefined,
    authorName: clampStr(input.authorName, 120) || undefined,
    supervisorName: clampStr(input.supervisorName, 120) || undefined,
    academicYear: clampStr(input.academicYear, 30) || undefined,
    citationStyle,
    targetPagesRange: isMaster ? '70–110 pages' : '40–60 pages',
    targetWordsRange: isMaster ? '22 000–35 000 mots' : '12 000–18 000 mots',
    abstractFr: clampStr(
      input.abstractFr,
      1400,
      `Ce ${isMaster ? 'mémoire de Master' : 'mémoire de Licence'} en ${discipline} étudie « ${topic} ». Il propose un cadre conceptuel rigoureux, une démarche méthodologique structurée et des recommandations opérationnelles répondant à la problématique centrale.`
    ),
    abstractEn: clampStr(input.abstractEn, 1400) || undefined,
    keywords:
      keywords.length > 0
        ? keywords
        : [discipline, isMaster ? 'Master' : 'Licence', 'Méthodologie LMD'],
    problematic: clampStr(
      input.problematic,
      600,
      `Dans quelle mesure l’analyse de « ${topic} » permet-elle d’identifier les leviers déterminants et de proposer une réponse adaptée aux enjeux actuels en ${discipline} ?`
    ),
    researchQuestions:
      researchQuestions.length > 0
        ? researchQuestions
        : [
            `Quels sont les fondements théoriques et contextuels qui éclairent « ${topic} » ?`,
            'Quels facteurs expliquent les performances, écarts ou vulnérabilités observés sur le terrain ?',
            'Quelles recommandations mesurables peuvent améliorer durablement la situation étudiée ?',
          ],
    objectives: {
      general: clampStr(
        input.generalObjective,
        400,
        `Analyser de manière rigoureuse « ${topic} » afin de formuler des réponses scientifiques et opérationnelles fondées sur des preuves.`
      ),
      specific:
        specificObjectives.length > 0
          ? specificObjectives
          : [
              'Établir un état de l’art structuré et définir les concepts clés.',
              'Déployer un protocole de collecte et d’analyse des données reproductible.',
              'Proposer et prioriser des recommandations adaptées au contexte étudié.',
            ],
    },
    hypotheses:
      hypotheses.length > 0
        ? hypotheses
        : isMaster
          ? [
              `H1 : Les facteurs structurels liés à « ${topic} » influencent significativement les résultats observés.`,
              'H2 : Une approche méthodique et contextualisée améliore de façon mesurable la performance ou la résilience.',
            ]
          : [
              `H1 : Une meilleure maîtrise des notions et outils autour de « ${topic} » permet de répondre efficacement au besoin identifié.`,
            ],
    methodology: {
      approach: clampStr(
        input.methodologyApproach,
        300,
        isMaster
          ? 'Approche mixte (revue critique + étude empirique qualitative et/ou quantitative)'
          : 'Démarche appliquée (recherche documentaire + étude de cas / diagnostic terrain)'
      ),
      tools:
        methodologyTools.length > 0
          ? methodologyTools
          : isMaster
            ? ['Grille de revue systématique', 'Guide d’entretien semi-directif', 'Questionnaire structuré', 'Analyse statistique / thématique']
            : ['Recherche documentaire', 'Grille d’observation', 'Questionnaire / Entretiens courts'],
      sampleOrCorpus: clampStr(
        input.sampleOrCorpus,
        300,
        isMaster
          ? 'Échantillon raisonné ou probabiliste à justifier statistiquement (taille, critères d’inclusion, période)'
          : 'Terrain ou cas d’étude délimité (organisation, période et nombre de répondants à préciser)'
      ),
      analysisMethod: clampStr(
        input.analysisMethod,
        300,
        isMaster
          ? 'Triangulation des données quantitatives (statistiques descriptives/inférentielles) et qualitatives (analyse de contenu thématique)'
          : 'Synthèse descriptive, tableaux/graphiques commentés et confrontation aux objectifs'
      ),
    },
    chapters,
    references,
    defenseQuestions,
    integrityNotice:
      'Intégrité académique : Sora structure, co-rédige, reformule et prépare la soutenance. Aucun DOI, auteur, date ou numéro de page n’est fabriqué — vérifiez chaque source réelle et citez-la fidèlement pour éviter tout plagiat.',
    estimatedWords,
    createdAt: Date.now(),
  };

  let share: SharedResource | undefined;
  if (input.generateFiles !== false) {
    const slides = buildDefenseSlides(thesis);
    const created = await createPresentationShare({
      title: `${thesis.levelLabel} — ${thesis.title}`,
      subtitle: `${thesis.discipline} · Norme ${thesis.citationStyle} · ${thesis.targetPagesRange}`,
      slides,
      customSlug: `memoire-${thesis.level}-${thesis.title.slice(0, 40)}`,
    });
    share = created.resource;
    thesis.exportShare = created.resource;
  }

  return { thesis, share };
}
