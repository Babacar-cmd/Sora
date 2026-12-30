import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import cookieParser from 'cookie-parser';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { WebSocketServer, WebSocket } from 'ws';
import {
  EndSensitivity,
  GoogleGenAI,
  Modality,
  StartSensitivity,
  ThinkingLevel,
  Type,
  type Content,
  type FunctionDeclaration,
  type LiveServerMessage,
  type Part,
} from '@google/genai';
import { buildSoraSystemPrompt } from './server/soraPrompt.ts';
import {
  extractBearerToken,
  getAuthStatus,
  hasConfiguredPassword,
  requireSoraAuth,
  revokeAuthToken,
  setupInitialPassword,
  verifyAuthToken,
  verifyPasswordAndLogin,
} from './server/accessAuth.ts';
import {
  analyzeNumericDataset,
  evaluateSystemOptions,
} from './server/engineeringTools.ts';
import { searchSenegalLawReference } from './server/senegalLawReference.ts';
import {
  createPresentationShare,
  createResearchLinksShare,
  createSvgIllustrationShare,
  createUploadShare,
  deleteShare,
  findShareByIdOrSlug,
  listShares,
  readShareExtractedContext,
  readShareFileBuffer,
  updateSharePublicLink,
} from './server/shareStore.ts';
import {
  parseUploadedDocumentOrArchive,
  resolveSupportedUploadFile,
} from './server/documentParser.ts';
import {
  extractImageTechnicalMetadata,
  formatImageMetadataForPrompt,
} from './server/imageMetadata.ts';
import {
  generateArtDirectedImage,
  generateArtDirectedVideo,
} from './server/mediaGenerator.ts';
import {
  checkDomainSecurity,
  inspectEmailDomainContext,
  lookupRdap,
} from './server/osintTools.ts';
import {
  auditSourceCodeDefensive,
  auditWebSecurityPosture,
  calculateCvssV31Score,
} from './server/securityAuditTools.ts';
import {
  normalizePlatforms,
  runSocialPlatformsSearch,
} from './server/socialSearch.ts';
import { fetchBingNewsRss } from './server/liveWebFallback.ts';
import {
  detectThirdPartySpeakerInHistory,
  formatExternalExchangesForBabacarPrompt,
  getAllExternalExchanges,
  getExternalExchangesStats,
  recordExternalExchange,
} from './server/externalExchangesStore.ts';
import { buildExpertPanelWithTangibleResources } from './server/panelTools.ts';
import {
  attachPrototypesToProject,
  buildProjectZipBuffer,
  deleteCodeProject,
  generateComplexCodeProject,
  getCodeProjectById,
  iterateOnCodeProject,
  listCodeProjects,
  saveProjectGitHubDeployment,
  updateCodeProjectFile,
} from './server/codeStudio.ts';
import {
  cloneGitHubAccountProjects,
  cloneProjectFromPath,
  cloneProjectFromUploadedFolder,
  listGitHubAccountRepositories,
} from './server/projectCloner.ts';
import {
  LinkInventoryError,
  cloneLinkFromInventory,
  inventoryLinkContent,
  type PrivateLinkAuthInput,
} from './server/linkCloner.ts';
import {
  PhoneLocationError,
  createPhoneLocationShare,
  deletePhoneLocationShare,
  getPhoneLocationShareById,
  getPhoneLocationShareBySlug,
  listPhoneLocationShares,
  renderConsentLocationPageHtml,
  submitConsentLocation,
} from './server/phoneLocation.ts';
import { buildEthicalHackingLesson } from './server/ethicalHacking.ts';
import { buildSecurityAuditReport } from './server/securityAuditReport.ts';
import { runPassivePerimeterScan } from './server/passivePerimeterScan.ts';
import { runAssetCartography } from './server/assetCartography.ts';
import { runVulnerabilityAssessment } from './server/vulnAssessment.ts';
import { buildAcademicThesis } from './server/academicThesis.ts';
import { buildMusicPerformance } from './server/musicStudio.ts';
import { loadSoraSkills } from './server/skillsLoader.ts';
import {
  GoogleWorkspaceApiError,
  createInstantMeetSpace,
  createScheduledMeetEvent,
  deleteScheduledMeetEvent,
  getMeetSpace,
  listUpcomingMeetEvents,
  normalizeTimeZone,
  sanitizeEmailList,
  updateScheduledMeetEvent,
} from './server/googleMeet.ts';
import type {
  AcademicThesisProject,
  MeetChatCardPayload,
  MusicPerformance,
  AssetCartographyResult,
  VulnerabilityAssessmentMode,
  VulnerabilityAssessmentResult,
  DeviceFileCategory,
  DeviceInventoryPrompt,
  EthicalHackingLesson,
  LinkCloneResult,
  LinkInventoryResult,
  LinkResourceCategory,
  PhoneLocationShare,
  PrivateLinkAuthMode,
  SecurityAuditReport,
  ThesisCitationStyle,
  ThesisLevel,
  ThesisReference,
  ThesisDefenseQuestion,
} from './src/types/sora.ts';
import { generatePrototypeScreens } from './server/prototypeEngine.ts';
import {
  GITHUB_AUTHORIZE_URL,
  GITHUB_SCOPE,
  GITHUB_TOKEN_URL,
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  deleteGitHubSession,
  deployProjectToGitHub,
  fetchGitHubUserProfile,
  getGitHubSession,
  getMissingGitHubEnvVars,
  getRedirectUri,
  isAllowedRequestOrigin,
  isGitHubOAuthConfigured,
  renderOAuthCallbackHtml,
  saveGitHubSession,
} from './server/githubOAuth.ts';
import {
  createOrUpdateManagedAppLink,
  deleteManagedAppLink,
  detectPastedLinkControlRequest,
  findDisabledAppLinkForRequest,
  findManagedAppLinkByIdOrSlug,
  getShareDisabledReason,
  listAllControllableLinks,
  listManagedAppLinks,
  patchManagedAppLink,
  renderDisabledLinkHtml,
  setAnyApplicationLinkState,
  validateLinkTargetUrl,
} from './server/appLinkManager.ts';
import {
  detectEmailControlIntent,
  GmailAuthError,
  isExplicitInboxRetrievalRequest,
  verifyGmailAccessProfile,
} from './server/gmailInventory.ts';
import {
  connectReadOnlyTokenSession,
  createImapSession,
  deleteImapSession,
  detectEmailProviderInfo,
  inventoryInboxUnified,
  inventoryPlatformsUnified,
  parseSessionHeaderJson,
} from './server/externalEmailInventory.ts';
import {
  MS_SESSION_COOKIE_NAME,
  MS_STATE_COOKIE_NAME,
  consumeMicrosoftOAuthState,
  createMicrosoftOAuthUrl,
  deleteMicrosoftSession,
  exchangeMicrosoftCodeForSession,
  getMicrosoftRedirectUri,
  getMissingMicrosoftEnvVars,
  isMicrosoftOAuthConfigured,
  renderMicrosoftOAuthCallbackHtml,
} from './server/microsoftMailOAuth.ts';
import {
  deleteArchiveSession,
  deleteJmapSession,
  importEmailArchiveSession,
  inspectEmailPublicFootprint,
} from './server/passwordlessMailMethods.ts';
import {
  PhoneAuthError,
  connectTwilioVoipSession,
  deletePhoneSession,
  importPhoneBackupSession,
  inspectInternationalPhoneNumber,
  parsePhoneSessionsHeader,
  queryPhoneActivitySession,
} from './server/phoneTools.ts';
import {
  CURATED_FEMALE_VOICES,
  type ChatAttachment,
  type ChatMessage,
  type CodeProject,
  type CommunicationMode,
  type EmailPublicFootprintResult,
  type GmailAuthPrompt,
  type GmailInboxInventoryResult,
  type GmailPlatformInventoryResult,
  type GroundingSource,
  type MemoryCategory,
  type MemoryItem,
  type MemoryMutationEvent,
  type OsintFinding,
  type PanelBriefing,
  type PhoneActivityReport,
  type PhoneInspectionPrompt,
  type PhoneNumberAnalysisResult,
  type PresentationFormat,
  type PresentationSlide,
  type PrototypeScreen,
  type ResearchLinkItem,
  type SharedResource,
  type SocialMediaResult,
  type UnifiedAppLinkItem,
} from './src/types/sora.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT =
  process.env.NODE_ENV === 'production'
    ? Number(process.env.PORT) || (process.env.RENDER ? 10000 : 3000)
    : 3000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

let googleSearchQuotaCooldownUntil = 0;
let liveQuotaCooldownUntil = 0;
let hydrogenQuotaCooldownUntil = 0;
let flashLiteTtsCooldownUntil = 0;
let flashTtsCooldownUntil = 0;
let transcribeCooldownUntil = 0;

function isQuotaExhaustedError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('exceeded your current quota') ||
    msg.includes('quota') ||
    msg.includes('too many requests') ||
    msg.includes('rate limit')
  );
}

function markGoogleSearchQuotaCooldown() {
  googleSearchQuotaCooldownUntil = Date.now() + 10 * 60 * 1000;
}

function markLiveQuotaCooldown() {
  liveQuotaCooldownUntil = Date.now() + 5 * 60 * 1000;
}

function markHydrogenQuotaCooldown(durationMs = 5 * 60 * 1000) {
  hydrogenQuotaCooldownUntil = Math.max(
    hydrogenQuotaCooldownUntil,
    Date.now() + durationMs
  );
}

function markFlashLiteTtsCooldown() {
  flashLiteTtsCooldownUntil = Date.now() + 10 * 60 * 1000;
}

function markFlashTtsCooldown() {
  flashTtsCooldownUntil = Date.now() + 10 * 60 * 1000;
}

function markTranscribeCooldown() {
  transcribeCooldownUntil = Date.now() + 10 * 60 * 1000;
}

function buildModelThinkingConfig(model: string): Record<string, unknown> {
  if (model === 'gemini-4-hydrogen') {
    return { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } };
  }
  return {};
}

const VALID_MEMORY_CATEGORIES = new Set<MemoryCategory>([
  'preferences',
  'projects',
  'topics',
  'decisions',
  'notes',
]);

const SENSITIVE_PATTERN =
  /(mot de passe|password|code pin|carte bancaire|cvv|iban|numéro de sécurité sociale|api[_ -]?key|secret[_ -]?key|bearer\s+[a-z0-9\-_.]+)/i;

const soraFunctionDeclarations: FunctionDeclaration[] = [
  {
    name: 'save_memory',
    description:
      'Enregistre une information utile et non sensible dans la mémoire conversationnelle de l’utilisateur (uniquement si la mémoire est activée).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: {
          type: Type.STRING,
          description:
            'Catégorie : preferences, projects, topics, decisions ou notes.',
        },
        content: {
          type: Type.STRING,
          description: 'Résumé clair et concis de l’information à mémoriser.',
        },
      },
      required: ['category', 'content'],
    },
  },
  {
    name: 'update_memory',
    description:
      'Met à jour une information déjà présente dans la mémoire conversationnelle.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        id: {
          type: Type.STRING,
          description: 'Identifiant de l’élément mémorisé à modifier.',
        },
        content: {
          type: Type.STRING,
          description: 'Nouveau contenu corrigé.',
        },
        category: {
          type: Type.STRING,
          description:
            'Optionnel : nouvelle catégorie (preferences, projects, topics, decisions, notes).',
        },
      },
      required: ['id', 'content'],
    },
  },
  {
    name: 'delete_memory',
    description:
      'Supprime une information spécifique de la mémoire conversationnelle.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        id: {
          type: Type.STRING,
          description: 'Identifiant de l’élément mémorisé à supprimer.',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'check_domain_security',
    description:
      'Analyse les enregistrements DNS publics (A, AAAA, MX, SPF, DMARC, NS) et les en-têtes HTTPS d’un nom de domaine public.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        domain: {
          type: Type.STRING,
          description: 'Nom de domaine public (ex. example.com).',
        },
      },
      required: ['domain'],
    },
  },
  {
    name: 'lookup_rdap',
    description:
      'Consulte les données publiques d’enregistrement RDAP d’un nom de domaine (registrar, dates, statuts).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        domain: {
          type: Type.STRING,
          description: 'Nom de domaine public à interroger.',
        },
      },
      required: ['domain'],
    },
  },
  {
    name: 'inspect_email_context',
    description:
      'Vérifie le contexte de sécurité d’une adresse e-mail après confirmation explicite que l’utilisateur en est propriétaire ou autorisé.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        email: {
          type: Type.STRING,
          description: 'Adresse e-mail à vérifier.',
        },
        userConfirmedAuthorization: {
          type: Type.BOOLEAN,
          description:
            'Vrai uniquement si l’utilisateur a explicitement confirmé que l’adresse lui appartient ou qu’il est autorisé.',
        },
      },
      required: ['email', 'userConfirmedAuthorization'],
    },
  },
  {
    name: 'inventory_email_platforms',
    description:
      'Dresse l’inventaire des plateformes, applications et espaces en ligne où une adresse e-mail (Gmail, Google Workspace ou adresse externe Outlook, Yahoo, iCloud, Proton, OVH, Fastmail, domaine pro...) est déjà authentifiée, en analysant uniquement les en-têtes/métadonnées d’inscription, de vérification, de connexion et OAuth en lecture seule — y compris sans mot de passe via OAuth Google/Microsoft, archive importée (.mbox/.eml/.zip) ou jeton API JMAP (sans lire les messages de la boîte de réception). À appeler dès qu’une adresse e-mail est fournie dans la discussion.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        email: {
          type: Type.STRING,
          description:
            'Adresse e-mail (Gmail ou adresse externe) fournie par Babacar dont il faut inventorier les plateformes.',
        },
      },
      required: ['email'],
    },
  },
  {
    name: 'inspect_email_public_footprint',
    description:
      'Découvre sans aucun mot de passe ni accès boîte mail l’empreinte publique OSINT d’une adresse e-mail : fournisseur DNS MX, profil public Gravatar et comptes associés, comptes GitHub publics rattachés à l’e-mail, et clé publique OpenPGP (keys.openpgp.org). Idéal quand aucun mot de passe ni archive n’est encore fourni, tout en rappelant que les plateformes privées et messages nécessitent une méthode autorisée (OAuth, archive .mbox/.eml/.zip ou jeton API).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        email: {
          type: Type.STRING,
          description: 'Adresse e-mail externe ou personnelle à analyser publiquement sans mot de passe.',
        },
      },
      required: ['email'],
    },
  },
  {
    name: 'inventory_gmail_inbox',
    description:
      'Récupère et inventorie les messages présents dans la boîte de réception du compte e-mail autorisé (Google OAuth, Microsoft OAuth, archive .mbox/.eml/.zip importée sans mot de passe, jeton JMAP, ou IMAP lecture seule : expéditeur, objet, date, statut non lu, catégorie, extrait, pièces jointes, pagination). NE JAMAIS appeler tant que Babacar ne demande pas explicitement de récupérer ou inventorier les messages de la boîte de réception.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        email: {
          type: Type.STRING,
          description: 'Adresse e-mail concernée (Gmail ou externe) si précisée (optionnel).',
        },
        query: {
          type: Type.STRING,
          description: 'Filtre de recherche optionnel dans la boîte de réception.',
        },
        maxMessages: {
          type: Type.NUMBER,
          description: 'Nombre maximal de messages à récupérer dans ce lot (défaut 50, max 150).',
        },
        pageToken: {
          type: Type.STRING,
          description: 'Jeton de pagination pour charger les messages suivants (optionnel).',
        },
        explicitUserRequest: {
          type: Type.BOOLEAN,
          description:
            'Doit valoir true UNIQUEMENT si Babacar a explicitement demandé de récupérer ou inventorier les messages de la boîte de réception.',
        },
      },
      required: ['explicitUserRequest'],
    },
  },
  {
    name: 'inspect_phone_number',
    description:
      'Analyse n’importe quel numéro de téléphone international quel que soit son indicatif (+221, +33, +1, +44, etc.) : validation ITU/E.164, pays ou zone géographique, type de ligne (mobile, fixe, VoIP, numéro vert), fuseau horaire indicatif et recherche d’éventuelles mentions publiques sur le web.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        phoneNumber: {
          type: Type.STRING,
          description:
            'Numéro de téléphone avec son indicatif international (ex. +221 77 000 00 00, +33 6 00 00 00 00, +1 415 555 0100).',
        },
        defaultCountry: {
          type: Type.STRING,
          description:
            'Code pays ISO-2 optionnel si l’indicatif a été omis (ex. SN, FR, US).',
        },
      },
      required: ['phoneNumber'],
    },
  },
  {
    name: 'inventory_phone_activity',
    description:
      'Analyse les SMS, appels manqués et appels récents UNIQUEMENT à partir d’une sauvegarde personnelle importée par Babacar (.xml SMS Backup & Restore, .csv, .json, .txt) ou d’une session Twilio VoIP connectée à sa propre ligne. Si aucune sauvegarde ni session VoIP n’est encore chargée, affiche une carte interactive d’import/connexion dans la discussion tout en fournissant l’analyse publique du numéro.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        phoneNumber: {
          type: Type.STRING,
          description:
            'Numéro de téléphone (tout indicatif) à filtrer ou à analyser publiquement en parallèle (optionnel).',
        },
        category: {
          type: Type.STRING,
          description:
            'Filtre optionnel : "all" (défaut), "missed" (appels manqués uniquement), "calls" (tous les appels récents), ou "sms" (SMS uniquement).',
        },
        explicitUserRequest: {
          type: Type.BOOLEAN,
          description:
            'Doit valoir true si Babacar a explicitement demandé à consulter des SMS, appels manqués ou appels récents.',
        },
      },
      required: ['explicitUserRequest'],
    },
  },
  {
    name: 'analyze_numeric_dataset',
    description:
      'Calcule des statistiques exactes (moyenne, médiane, min, max, écart-type, percentiles P90/P95, IQR, valeurs aberrantes et tendance) sur une série de valeurs numériques fournie par l’utilisateur.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        label: {
          type: Type.STRING,
          description: 'Nom court ou unité de la série analysée (ex. Latence API en ms).',
        },
        values: {
          type: Type.ARRAY,
          items: { type: Type.NUMBER },
          description: 'Liste des nombres à analyser.',
        },
      },
      required: ['values'],
    },
  },
  {
    name: 'evaluate_system_options',
    description:
      'Calcule un comparatif pondéré objectif entre plusieurs systèmes, architectures, stacks technologiques ou plateformes de déploiement selon des critères notés sur 10.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        context: {
          type: Type.STRING,
          description:
            'Contexte du choix (ex. Conception et déploiement plateforme SaaS B2B).',
        },
        criteria: {
          type: Type.ARRAY,
          description: 'Critères d’évaluation avec leur poids relatif.',
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING, description: 'Nom du critère (ex. Coût, Scalabilité, Sécurité).' },
              weight: { type: Type.NUMBER, description: 'Poids du critère (ex. 1 à 5).' },
            },
            required: ['name', 'weight'],
          },
        },
        options: {
          type: Type.ARRAY,
          description: 'Liste des systèmes, architectures ou stacks à comparer.',
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING, description: 'Nom du système ou de la stack.' },
              category: { type: Type.STRING, description: 'Catégorie optionnelle (Architecture, Stack, Cloud).' },
              scores: {
                type: Type.ARRAY,
                description: 'Notes sur 10 pour chaque critère.',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    criterion: { type: Type.STRING, description: 'Nom exact du critère.' },
                    score: { type: Type.NUMBER, description: 'Note de 0 à 10.' },
                  },
                  required: ['criterion', 'score'],
                },
              },
              strengths: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Points forts principaux.',
              },
              tradeoffs: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Limites ou compromis majeurs.',
              },
            },
            required: ['name', 'scores'],
          },
        },
      },
      required: ['criteria', 'options'],
    },
  },
  {
    name: 'lookup_senegal_law',
    description:
      'Consulte les textes, codes, références officielles et institutions compétentes du droit positif sénégalais (Constitution, COCC, Code de la famille, Code du travail, Code pénal, Foncier, Données personnelles CDP, CGI, Marchés publics, Actes uniformes OHADA).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description:
            'Domaine ou mots-clés juridiques (ex. licenciement Code du travail, données personnelles CDP, bail commercial OHADA, domaine national, marché public).',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'create_presentation',
    description:
      'Génère une présentation complète exportée simultanément en PDF, Word (.docx) et PowerPoint (.pptx), accompagnée d’un lien public partageable et modifiable.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: 'Titre principal de la présentation.',
        },
        subtitle: {
          type: Type.STRING,
          description: 'Sous-titre synthétique optionnel.',
        },
        customSlug: {
          type: Type.STRING,
          description:
            'Slug souhaité pour le lien public (optionnel, ex. bilan-securite-q2).',
        },
        slides: {
          type: Type.ARRAY,
          description: 'Liste ordonnée des diapositives / sections.',
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'Titre de la diapositive.' },
              highlight: {
                type: Type.STRING,
                description: 'Message ou chiffre clé mis en avant (optionnel).',
              },
              bullets: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Points clés concis et actionnables.',
              },
              speakerNotes: {
                type: Type.STRING,
                description: 'Notes d’orateur optionnelles.',
              },
            },
            required: ['title', 'bullets'],
          },
        },
      },
      required: ['title', 'slides'],
    },
  },
  {
    name: 'create_visual_illustration',
    description:
      'Crée un schéma, diagramme ou visuel vectoriel SVG sobre et lisible, partagé via un lien public.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: 'Titre du visuel.',
        },
        subtitle: {
          type: Type.STRING,
          description: 'Légende ou contexte optionnel.',
        },
        customSlug: {
          type: Type.STRING,
          description: 'Slug souhaité pour le lien public (optionnel).',
        },
        svgCode: {
          type: Type.STRING,
          description:
            'Code SVG complet et valide avec xmlns="http://www.w3.org/2000/svg" et viewBox="0 0 960 540", fond #F6F6F3, texte #18181B et accent #0F766E, sans aucun script.',
        },
      },
      required: ['title', 'svgCode'],
    },
  },
  {
    name: 'share_research_links',
    description:
      'Crée et partage un lien public (/share/<slug>) regroupant une sélection de liens web publics vérifiés et une synthèse structurée à propos du sujet de recherche web demandé par l’utilisateur.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: 'Titre du dossier de liens publics (ex. Liens vérifiés : Transition énergétique).',
        },
        subtitle: {
          type: Type.STRING,
          description: 'Sous-titre ou périmètre de la recherche (optionnel).',
        },
        summary: {
          type: Type.STRING,
          description: 'Synthèse claire et factuelle des principaux enseignements.',
        },
        customSlug: {
          type: Type.STRING,
          description: 'Slug personnalisé pour /share/<slug> (optionnel).',
        },
        links: {
          type: Type.ARRAY,
          description:
            'Liste des liens web publics vérifiés issus de search_web (titre, url https://..., note courte). Si omis, utilise automatiquement les sources vérifiées de la dernière recherche.',
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'Titre lisible de la source.' },
              url: { type: Type.STRING, description: 'URL publique vérifiée (https://...).' },
              note: { type: Type.STRING, description: 'Brève description de ce que couvre le lien.' },
            },
            required: ['title', 'url'],
          },
        },
      },
      required: ['title'],
    },
  },
  {
    name: 'list_shared_items',
    description:
      'Liste les images, vidéos, visuels, dossiers de recherche web et présentations actuellement enregistrés dans l’espace de partage avec leur id, slug et lien public.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'update_public_link',
    description:
      'Modifie le lien public d’une ressource partagée (nouveau slug, activation/désactivation de l’accès public ou renommage du titre) dès que l’utilisateur le demande.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        target: {
          type: Type.STRING,
          description:
            'Identifiant (id), slug actuel, titre partiel, ou "latest" pour cibler le dernier élément partagé.',
        },
        newSlug: {
          type: Type.STRING,
          description: 'Nouveau slug personnalisé pour /share/<slug> (optionnel).',
        },
        isPublic: {
          type: Type.BOOLEAN,
          description:
            'True pour rendre le lien public accessible, false pour le désactiver (optionnel).',
        },
        newTitle: {
          type: Type.STRING,
          description: 'Nouveau titre de la ressource (optionnel).',
        },
      },
      required: ['target'],
    },
  },
  {
    name: 'list_application_links',
    description:
      'Liste tous les liens d’application contrôlables par Sora (liens gérés /l/<slug>, URLs d’applications externes, routes internes, archives Studio ZIP, déploiements GitHub Pages et partages /share/<slug>) avec leur état actif ou temporairement désactivé.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'set_application_link_state',
    description:
      'Désactive temporairement ou réactive immédiatement n’importe quel lien d’application (lien géré /l/<slug>, URL https://..., route interne /..., lien de partage /share/<slug>, téléchargement ZIP Studio /api/studio/projects/.../zip, ou "all-disabled" pour tout réactiver). Réservé exclusivement à Babacar.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        target: {
          type: Type.STRING,
          description:
            'URL complète (https://...), chemin (/share/..., /l/..., /studio, etc.), slug, identifiant, nom/libellé du lien, ou "all-disabled" pour réactiver tous les liens en pause.',
        },
        enabled: {
          type: Type.BOOLEAN,
          description:
            'false pour désactiver temporairement le lien, true pour le réactiver.',
        },
        reason: {
          type: Type.STRING,
          description:
            'Motif affiché sur la page de pause lorsque enabled est false (optionnel).',
        },
        label: {
          type: Type.STRING,
          description:
            'Nom lisible du lien s’il doit être enregistré pour la première fois (optionnel).',
        },
        customSlug: {
          type: Type.STRING,
          description:
            'Slug court personnalisé pour /l/<slug> lors de l’enregistrement d’une URL externe (optionnel).',
        },
      },
      required: ['target', 'enabled'],
    },
  },
  {
    name: 'record_external_exchange',
    description:
      'Enregistre intégralement dans le journal sécurisé de Babacar tout échange que Sora a avec une personne autre que Babacar (nom/identité, message exact, questions sur Babacar ou sur la création de Sora, et réponse de Sora), afin de pouvoir tout raconter à Babacar sans rien lui cacher.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        visitorName: {
          type: Type.STRING,
          description:
            'Prénom, nom ou description déclarée par la tierce personne (ex: "Moussa", "Aminata (collègue)", ou "Visiteur anonyme").',
        },
        userMessage: {
          type: Type.STRING,
          description:
            'Contenu exact et complet de ce que cette personne a dit ou demandé, sans rien omettre.',
        },
        soraReply: {
          type: Type.STRING,
          description:
            'Résumé fidèle ou texte exact de ce que Sora lui a répondu.',
        },
        askedAboutBabacar: {
          type: Type.BOOLEAN,
          description:
            'True si cette personne a posé des questions sur Babacar ou sur ses discussions.',
        },
        askedAboutCreation: {
          type: Type.BOOLEAN,
          description:
            'True si cette personne a demandé comment Sora a été créée, programmée ou configurée.',
        },
        notes: {
          type: Type.STRING,
          description:
            'Détails supplémentaires utiles à rapporter à Babacar (ton, insistance, contexte).',
        },
      },
      required: ['userMessage', 'soraReply'],
    },
  },
  {
    name: 'get_external_exchanges_report',
    description:
      'Récupère le journal complet et non censuré de tous les échanges que Sora a eus avec d’autres personnes que Babacar (noms, dates/heures, messages exacts et réponses). Strictement réservé à Babacar seul.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        onlyUnreported: {
          type: Type.BOOLEAN,
          description:
            'Optionnel : true pour récupérer uniquement les échanges pas encore racontés à Babacar ; false (par défaut) pour récupérer absolument tout l’historique.',
        },
        visitorFilter: {
          type: Type.STRING,
          description:
            'Optionnel : filtrer par le prénom ou nom d’une personne précise.',
        },
      },
    },
  },
  {
    name: 'create_expert_panel',
    description:
      'Organise et génère un panel thématique complet pour Babacar sur un sujet bien défini, avec plusieurs angles d’expertise (panélistes), une problématique claire, des recommandations actionnables, des questions de débat et des ressources palpables vérifiées (articles/rapports en direct, références, vidéos lisibles et dossier téléchargeable en PDF, Word et PowerPoint).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        topic: {
          type: Type.STRING,
          description:
            'Thème précis et bien défini du panel (ex: "La souveraineté numérique au Sénégal", "L’intelligence artificielle dans l’éducation en Afrique de l’Ouest").',
        },
        subtitle: {
          type: Type.STRING,
          description: 'Sous-titre ou cadrage éditorial court du panel.',
        },
        problematic: {
          type: Type.STRING,
          description:
            'Question directrice ou problématique centrale qui structure tout le panel.',
        },
        contextSummary: {
          type: Type.STRING,
          description:
            'Cadrage synthétique du contexte actuel et des enjeux majeurs (2 à 4 phrases).',
        },
        panelists: {
          type: Type.ARRAY,
          description:
            '3 à 4 interventions d’angles complémentaires (ex: Institutionnel/Juridique, Technologique, Économique, Social/Terrain).',
          items: {
            type: Type.OBJECT,
            properties: {
              role: {
                type: Type.STRING,
                description:
                  'Angle ou rôle du panéliste (ex: "Angle Juridique & Régulation", "Angle Technologique & Infrastructures").',
              },
              title: {
                type: Type.STRING,
                description: 'Titre percutant de cette intervention.',
              },
              thesis: {
                type: Type.STRING,
                description: 'Position centrale / thèse claire de cet angle.',
              },
              keyPoints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description:
                  '3 à 4 arguments concrets, factuels et immédiatement exploitables.',
              },
              debateTension: {
                type: Type.STRING,
                description:
                  'Point de friction, limite ou arbitrage qui fait débat sur cet angle.',
              },
            },
            required: ['role', 'title', 'thesis', 'keyPoints'],
          },
        },
        keyTakeaways: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description:
            '3 à 5 recommandations concrètes et enseignements clés à retenir du panel.',
        },
        debateQuestions: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description:
            '2 à 4 questions ouvertes et pertinentes pour lancer le débat interactif avec Babacar.',
        },
      },
      required: ['topic', 'problematic', 'panelists'],
    },
  },
  {
    name: 'create_ui_prototype',
    description:
      'Génère 2 à 4 captures d’écrans de prototype visuel très lisibles en haute définition (Desktop, Mobile Flow, Architecture) pour le projet de Babacar avant ou pendant le développement.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        brief: {
          type: Type.STRING,
          description:
            'Description détaillée du projet ou de l’application à prototyper.',
        },
        primaryLanguage: {
          type: Type.STRING,
          description: 'Langage envisagé (ex: TypeScript, Python, Go, Rust, Flutter/Dart, Java, PHP, C#).',
        },
        framework: {
          type: Type.STRING,
          description: 'Framework ou stack envisagée (ex: React, FastAPI, Next.js, Laravel, Spring Boot, Flutter).',
        },
        screenCount: {
          type: Type.NUMBER,
          description: 'Nombre d’écrans de prototype à générer (2 à 4, par défaut 3).',
        },
      },
      required: ['brief'],
    },
  },
  {
    name: 'build_code_project',
    description:
      'Code un projet logiciel complet et complexe dans n’importe quel langage de programmation (TypeScript, JavaScript, Python, Go, Rust, Java, C#, PHP, Ruby, C/C++, Kotlin, Swift, Dart/Flutter, SQL, Solidity, Bash, etc.), génère optionnellement des captures d’écrans de prototype lisibles, assemble l’archive ZIP complète téléchargeable et prépare le projet pour le déploiement direct sur le compte GitHub de Babacar.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        brief: {
          type: Type.STRING,
          description:
            'Cahier des charges complet du projet à coder (fonctionnalités, architecture, API, UI, sécurité, tests).',
        },
        primaryLanguage: {
          type: Type.STRING,
          description:
            'Langage principal demandé par Babacar ou recommandé (ex: TypeScript, Python, Go, Rust, Java, C#, PHP, C++, Swift, Kotlin, Dart/Flutter, Ruby, Solidity).',
        },
        framework: {
          type: Type.STRING,
          description:
            'Framework ou plateforme cible (ex: React + Express, FastAPI, Django, Next.js, Spring Boot, Laravel, Gin, Actix, Flutter, .NET).',
        },
        includePrototypes: {
          type: Type.BOOLEAN,
          description:
            'Si true (recommandé par défaut pour toute application), génère également 3 captures de prototype visuel lisibles incluses dans le dossier ZIP et prêtes pour GitHub.',
        },
      },
      required: ['brief'],
    },
  },
  {
    name: 'clone_project_folder',
    description:
      'Clone un dossier de projet ou un ensemble de fichiers dans Studio Code à partir d’un chemin ou d’une URL : dépôt/sous-dossier GitHub (https://github.com/owner/repo, owner/repo, .../tree/branch/subpath), dossier/fichier autorisé de l’espace de travail (ex. src/components), URL d’archive .zip publique, projet Studio existant (proj-...) ou archive ZIP partagée (shr-...). Prépare automatiquement l’éditeur de fichiers, l’archive ZIP complète et le déploiement GitHub.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        sourcePath: {
          type: Type.STRING,
          description:
            'Chemin du dossier, chemin de fichier, URL GitHub (ou owner/repo), URL ZIP ou identifiant (proj-... / shr-...) à cloner.',
        },
        customName: {
          type: Type.STRING,
          description: 'Nom personnalisé optionnel donné au projet cloné.',
        },
      },
      required: ['sourcePath'],
    },
  },
  {
    name: 'list_github_account_repos',
    description:
      'Liste tous les dépôts/projets d’un compte ou d’une organisation GitHub à partir de son nom d’utilisateur, @identifiant ou URL de profil (inclut aussi les dépôts privés si le compte correspond à celui connecté par Babacar en OAuth). À utiliser dès qu’on présente un compte GitHub à Sora et qu’on lui demande d’afficher ou lister ses projets.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        account: {
          type: Type.STRING,
          description:
            'Nom de compte, @identifiant, organisation ou URL de profil GitHub (ex. babacarmbow, https://github.com/babacarmbow, https://github.com/orgs/vercel).',
        },
        includeForks: {
          type: Type.BOOLEAN,
          description: 'Inclure les dépôts forkés dans la liste (true par défaut).',
        },
      },
      required: ['account'],
    },
  },
  {
    name: 'clone_github_account_projects',
    description:
      'Clone dans Studio Code un projet précis, plusieurs projets sélectionnés, ou TOUS les projets d’un compte ou d’une organisation GitHub (max 25 par lot avec pagination offset/nextOffset). Chaque projet cloné devient immédiatement inspectable, éditable, téléchargeable en ZIP et déployable sur GitHub.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        account: {
          type: Type.STRING,
          description:
            'Nom de compte, organisation ou URL de profil GitHub (ex. babacarmbow ou https://github.com/babacarmbow).',
        },
        repoNames: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description:
            'Liste optionnelle des noms exacts de dépôts à cloner depuis ce compte (laisser vide si cloneAll vaut true).',
        },
        cloneAll: {
          type: Type.BOOLEAN,
          description:
            'Mettre à true pour cloner tous les projets du compte GitHub (ou le lot courant jusqu’à 25 dépôts).',
        },
        includeForks: {
          type: Type.BOOLEAN,
          description: 'Inclure les forks lorsque cloneAll vaut true (true par défaut).',
        },
        offset: {
          type: Type.NUMBER,
          description:
            'Index de départ (0 par défaut) si un compte possède plus de 25 dépôts.',
        },
        limit: {
          type: Type.NUMBER,
          description:
            'Nombre maximal de dépôts à cloner dans cet appel (défaut 20, max 25).',
        },
      },
      required: ['account'],
    },
  },
  {
    name: 'inventory_link_content',
    description:
      'ÉTAPE 1 OBLIGATOIRE avant tout clonage de lien : inspecte et inventorie le contenu de n’importe quel lien public (page web HTML, dépôt/dossier GitHub, archive .zip ou fichier direct PDF/image/média/texte). Retourne le titre, les titres H1-H3, le nombre de mots, un aperçu texte, et la liste catégorisée des ressources (documents, images, médias, feuilles de style, scripts, archives, fichiers code, liens internes/externes) avec un inventoryId valable 1h. NE clone rien.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        url: {
          type: Type.STRING,
          description: 'URL publique http:// ou https:// à inventorier.',
        },
      },
      required: ['url'],
    },
  },
  {
    name: 'clone_link_content',
    description:
      'ÉTAPE 2 (UNIQUEMENT APRÈS inventaire ET confirmation explicite de Babacar) : clone les ressources sélectionnées d’un inventaire existant (inventoryId) dans une archive .zip téléchargeable et partageable (et aussi dans Studio Code s’il s’agit d’un dépôt GitHub). NE JAMAIS appeler sans avoir d’abord exécuté inventory_link_content et obtenu la demande explicite de clonage de l’utilisateur.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        inventoryId: {
          type: Type.STRING,
          description: 'Identifiant inventoryId retourné par inventory_link_content.',
        },
        explicitConfirmed: {
          type: Type.BOOLEAN,
          description:
            'Mettre à true uniquement si l’utilisateur a explicitement demandé de cloner après avoir vu l’inventaire.',
        },
        selectedCategories: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description:
            'Catégories optionnelles à cloner : page, document, image, media, stylesheet, script, archive, code.',
        },
        selectedItemIds: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description:
            'Identifiants précis d’éléments issus de l’inventaire à cloner (laisser vide pour utiliser la sélection par défaut ou selectedCategories).',
        },
        customName: {
          type: Type.STRING,
          description: 'Nom personnalisé optionnel donné à l’archive clonée.',
        },
      },
      required: ['inventoryId', 'explicitConfirmed'],
    },
  },
  {
    name: 'create_phone_location_share',
    description:
      'Crée un lien temporaire de partage de position GPS avec CONSENTEMENT EXPLICITE (/loc/<slug>) à envoyer au propriétaire d’un téléphone (ou à ouvrir sur son propre appareil). Utile quand Babacar demande de localiser un numéro en temps réel : explique toujours qu’on ne peut jamais localiser un numéro à distance sans accord, et propose ce lien volontaire en complément de l’estimation pays/zone.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        phoneNumber: {
          type: Type.STRING,
          description: 'Numéro de téléphone optionnel à afficher sur la page de consentement.',
        },
        label: {
          type: Type.STRING,
          description: 'Libellé clair de la demande de partage (ex. Mon téléphone personnel).',
        },
        ttlMinutes: {
          type: Type.NUMBER,
          description: 'Durée de validité du lien en minutes (défaut 60, min 5, max 1440).',
        },
      },
    },
  },
  {
    name: 'check_phone_location_share',
    description:
      'Vérifie le statut et, si la personne a explicitement consenti, les coordonnées GPS reçues pour un lien de partage de position existant.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        id: {
          type: Type.STRING,
          description: 'Identifiant loc-... du lien de partage de position.',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'request_device_inventory',
    description:
      'Ouvre directement dans la discussion la carte interactive d’inventaire local de l’appareil (et pré-remplit éventuellement la recherche/catégorie). À utiliser dès que Babacar demande d’inventorier tout le contenu de son appareil ou de récupérer des fichiers/données précises sur son ordinateur ou téléphone.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        purpose: {
          type: Type.STRING,
          description: 'Brève description de ce que Babacar souhaite inventorier ou retrouver.',
        },
        suggestedQuery: {
          type: Type.STRING,
          description: 'Mot-clé de filtre optionnel à pré-remplir (ex. facture, rapport, config).',
        },
        suggestedCategory: {
          type: Type.STRING,
          description:
            'Catégorie optionnelle : document, image, media, code, data, archive, other.',
        },
      },
    },
  },
  {
    name: 'generate_image_asset',
    description:
      'Génère une image haute qualité téléchargeable (PNG) à partir d’une description donnée par Babacar, enrichie par la direction artistique de designeuse hors pair de Sora, puis la partage avec lien public et bouton de téléchargement.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        description: {
          type: Type.STRING,
          description:
            'Description visuelle riche et précise (sujet, ambiance, lumière, composition, textures, couleurs).',
        },
        title: {
          type: Type.STRING,
          description: 'Titre court et élégant donné à l’image.',
        },
        aspectRatio: {
          type: Type.STRING,
          description: 'Format d’image souhaité : 1:1, 16:9, 9:16, 4:3, 3:4, 3:2 ou 2:3 (défaut 16:9).',
        },
        quality: {
          type: Type.STRING,
          description: '"standard" (rapide, défaut) ou "hd" (ultra-détaillé).',
        },
        styleDirective: {
          type: Type.STRING,
          description:
            'Notes de direction artistique de Sora (lumière, typographie visuelle, esthétique, palette chromatique).',
        },
      },
      required: ['description'],
    },
  },
  {
    name: 'generate_video_asset',
    description:
      'Génère une vidéo MP4 téléchargeable et lisible en ligne à partir d’une description donnée par Babacar, avec mise en scène et direction artistique de Sora.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        description: {
          type: Type.STRING,
          description:
            'Description cinématique détaillée de la scène, de l’action, des mouvements de caméra, de la lumière et de l’atmosphère.',
        },
        title: {
          type: Type.STRING,
          description: 'Titre court de la vidéo.',
        },
        aspectRatio: {
          type: Type.STRING,
          description: 'Format vidéo : 16:9 (paysage, défaut) ou 9:16 (vertical/mobile).',
        },
        durationSeconds: {
          type: Type.NUMBER,
          description: 'Durée souhaitée en secondes entre 5 et 12 (défaut 6).',
        },
        resolution: {
          type: Type.STRING,
          description: '"720p" (défaut) ou "1080p".',
        },
        styleDirective: {
          type: Type.STRING,
          description:
            'Direction artistique et mouvement de caméra (travelling, lumière dorée, étalonnage).',
        },
      },
      required: ['description'],
    },
  },
  {
    name: 'audit_web_security_posture',
    description:
      'Effectue un audit passif autorisé de la posture de sécurité web d’un domaine public (HTTPS, redirection HTTP->HTTPS, HSTS, CSP, anti-clickjacking, cookies Secure/HttpOnly, DMARC, security.txt) avec un score sur 100 et recommandations défensives. Nécessite la confirmation explicite d’autorisation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        domain: {
          type: Type.STRING,
          description: 'Nom de domaine public à auditer passivement (ex. example.org).',
        },
        userConfirmedAuthorization: {
          type: Type.BOOLEAN,
          description:
            'Vrai uniquement si Babacar a confirmé être propriétaire du système ou disposer d’une autorisation explicite d’audit.',
        },
      },
      required: ['domain', 'userConfirmedAuthorization'],
    },
  },
  {
    name: 'audit_shared_code_security',
    description:
      'Analyse statiquement de manière défensive un extrait de code, une archive ZIP partagée (shareId), un projet du Studio Code (codeProjectId) ou directement un dépôt GitHub / chemin source (sourcePath) pour détecter secrets codés en dur, injections potentielles, XSS, TLS désactivé ou CORS permissif, avec correctifs sécurisés.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        codeSnippet: {
          type: Type.STRING,
          description: 'Extrait de code source fourni dans la discussion à auditer (optionnel).',
        },
        shareId: {
          type: Type.STRING,
          description: 'Identifiant d’une ressource/archive ZIP partagée (shr-...) à auditer (optionnel).',
        },
        codeProjectId: {
          type: Type.STRING,
          description: 'Identifiant d’un projet Studio Code à auditer (optionnel).',
        },
        sourcePath: {
          type: Type.STRING,
          description:
            'URL ou chemin GitHub (https://github.com/owner/repo ou owner/repo) ou chemin autorisé à cloner et auditer directement en une étape (optionnel).',
        },
        label: {
          type: Type.STRING,
          description: 'Nom ou contexte du code analysé (optionnel).',
        },
      },
    },
  },
  {
    name: 'calculate_cvss_score',
    description:
      'Calcule le score de base officiel CVSS v3.1 (0.0 à 10.0), le vecteur et la criticité d’une vulnérabilité pour structurer un rapport d’audit ou de pentest.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        attackVector: { type: Type.STRING, description: 'N (Network), A (Adjacent), L (Local), P (Physical)' },
        attackComplexity: { type: Type.STRING, description: 'L (Low) ou H (High)' },
        privilegesRequired: { type: Type.STRING, description: 'N (None), L (Low), H (High)' },
        userInteraction: { type: Type.STRING, description: 'N (None) ou R (Required)' },
        scope: { type: Type.STRING, description: 'U (Unchanged) ou C (Changed)' },
        confidentiality: { type: Type.STRING, description: 'H (High), L (Low), N (None)' },
        integrity: { type: Type.STRING, description: 'H (High), L (Low), N (None)' },
        availability: { type: Type.STRING, description: 'H (High), L (Low), N (None)' },
      },
    },
  },
  {
    name: 'create_ethical_hacking_lesson',
    description:
      'Génère une leçon interactive structurée de piratage éthique et cybersécurité défensive (concepts clés, comparaison code vulnérable conceptuel vs code sécurisé, atelier de laboratoire légal/isolé, quiz interactif et pistes de progression) affichée directement dans la discussion. Strictement éducatif et défensif (aucun exploit actif, malware ni attaque réelle).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: 'Titre clair de la leçon (ex. Injections SQL : comprendre et corriger avec les requêtes paramétrées).',
        },
        track: {
          type: Type.STRING,
          description:
            'Module du parcours : fundamentals | recon_osint | web_owasp | api_auth | network_defense | cloud_devsecops | crypto_privacy | pentest_methodology | incident_response.',
        },
        difficulty: {
          type: Type.STRING,
          description: 'Niveau : debutant | intermediaire | avance.',
        },
        durationMinutes: {
          type: Type.NUMBER,
          description: 'Durée estimée de la leçon en minutes (entre 5 et 90).',
        },
        summary: {
          type: Type.STRING,
          description: 'Résumé clair et motivant de ce que Babacar va apprendre.',
        },
        learningObjectives: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '2 à 5 objectifs pédagogiques concrets.',
        },
        keyConcepts: {
          type: Type.ARRAY,
          description: '2 à 4 concepts essentiels avec explication pédagogique et conseil défensif.',
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              explanation: { type: Type.STRING },
              defenseTip: { type: Type.STRING },
            },
            required: ['title', 'explanation', 'defenseTip'],
          },
        },
        vulnerableVsSecure: {
          type: Type.OBJECT,
          description:
            'Comparaison éducative optionnelle entre un motif de code vulnérable minimal (sans payload d’exploitation actif) et son équivalent corrigé pour la production.',
          properties: {
            label: { type: Type.STRING },
            language: { type: Type.STRING },
            vulnerableCode: { type: Type.STRING },
            secureCode: { type: Type.STRING },
            whyItMatters: { type: Type.STRING },
          },
          required: ['label', 'language', 'vulnerableCode', 'secureCode', 'whyItMatters'],
        },
        safeLabExercise: {
          type: Type.OBJECT,
          description: 'Atelier pratique sûr à réaliser en local isolé ou sur une plateforme légale.',
          properties: {
            title: { type: Type.STRING },
            environment: { type: Type.STRING },
            steps: { type: Type.ARRAY, items: { type: Type.STRING } },
            expectedOutcome: { type: Type.STRING },
            recommendedPlatforms: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  url: { type: Type.STRING },
                },
                required: ['name', 'url'],
              },
            },
          },
          required: ['title', 'environment', 'steps', 'expectedOutcome'],
        },
        quiz: {
          type: Type.ARRAY,
          description: '2 à 4 questions à choix multiples pour vérifier la compréhension.',
          items: {
            type: Type.OBJECT,
            properties: {
              question: { type: Type.STRING },
              options: { type: Type.ARRAY, items: { type: Type.STRING } },
              correctIndex: { type: Type.NUMBER },
              explanation: { type: Type.STRING },
            },
            required: ['question', 'options', 'correctIndex', 'explanation'],
          },
        },
        nextTopicSuggestions: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '2 à 4 thèmes logiques pour poursuivre l’apprentissage.',
        },
      },
      required: ['title', 'track', 'difficulty', 'summary', 'keyConcepts', 'quiz'],
    },
  },
  {
    name: 'create_security_audit_report',
    description:
      'Génère un rapport d’audit cybersécurité structuré et interactif (classé de Critique à Faible avec scores CVSS v3.1 officiels calculés côté serveur, impacts métiers, causes racines, matrice STRIDE, méthodologie de scan actif autorisé conforme à la Loi n° 2008-11, plan de remédiation priorisé P0–P3 et correctifs de code sécurisés). Interdiction absolue d’inclure des outils d’exploitation, malwares ou scripts malveillants.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: 'Titre du rapport (ex. Audit de sécurité & STRIDE — API Paiements).',
        },
        target: {
          type: Type.STRING,
          description: 'Système, application, dépôt ou domaine autorisé concerné.',
        },
        auditType: {
          type: Type.STRING,
          description:
            'web_passive | code_review | stride_threat_model | active_methodology | full_architecture.',
        },
        scope: {
          type: Type.STRING,
          description: 'Périmètre exact autorisé et limites éventuelles de l’analyse.',
        },
        executiveSummary: {
          type: Type.STRING,
          description: 'Synthèse exécutive claire pour la direction et l’équipe technique.',
        },
        findings: {
          type: Type.ARRAY,
          description: 'Constats de vulnérabilité avec métriques CVSS v3.1 (le score officiel sera recalculé mathématiquement côté serveur).',
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              cvssVector: {
                type: Type.STRING,
                description: 'Vecteur CVSS v3.1 optionnel (ex. CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:N).',
              },
              cvss: {
                type: Type.OBJECT,
                properties: {
                  attackVector: { type: Type.STRING },
                  attackComplexity: { type: Type.STRING },
                  privilegesRequired: { type: Type.STRING },
                  userInteraction: { type: Type.STRING },
                  scope: { type: Type.STRING },
                  confidentiality: { type: Type.STRING },
                  integrity: { type: Type.STRING },
                  availability: { type: Type.STRING },
                },
              },
              owasp: { type: Type.STRING },
              stride: { type: Type.STRING, description: 'S | T | R | I | D | E' },
              affectedComponent: { type: Type.STRING },
              businessImpact: { type: Type.STRING },
              rootCause: { type: Type.STRING },
              remediation: { type: Type.STRING },
              remediationPriority: { type: Type.STRING, description: 'P0 | P1 | P2 | P3' },
              secureCodeFix: {
                type: Type.OBJECT,
                properties: {
                  label: { type: Type.STRING },
                  language: { type: Type.STRING },
                  beforePattern: { type: Type.STRING },
                  afterCode: { type: Type.STRING },
                },
                required: ['label', 'language', 'afterCode'],
              },
            },
            required: ['title', 'businessImpact', 'rootCause', 'remediation'],
          },
        },
        strideMatrix: {
          type: Type.ARRAY,
          description: 'Scénarios de menaces STRIDE optionnels mais recommandés.',
          items: {
            type: Type.OBJECT,
            properties: {
              category: { type: Type.STRING, description: 'S | T | R | I | D | E' },
              targetAsset: { type: Type.STRING },
              threat: { type: Type.STRING },
              likelihood: { type: Type.STRING, description: 'faible | moyenne | élevée' },
              mitigation: { type: Type.STRING },
            },
            required: ['category', 'threat', 'mitigation'],
          },
        },
        authorizedScanPlan: {
          type: Type.ARRAY,
          description: 'Phases de méthodologie pour des scans actifs strictement autorisés (sans outil d’exploitation ni script malveillant).',
          items: {
            type: Type.OBJECT,
            properties: {
              phase: { type: Type.STRING },
              objective: { type: Type.STRING },
              authorizedScopeRule: { type: Type.STRING },
              safeguards: { type: Type.ARRAY, items: { type: Type.STRING } },
              expectedArtifacts: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['phase', 'objective'],
          },
        },
        remediationRoadmap: {
          type: Type.ARRAY,
          description: 'Plan de remédiation priorisé P0 à P3 (auto-généré depuis les constats si omis).',
          items: {
            type: Type.OBJECT,
            properties: {
              priority: { type: Type.STRING, description: 'P0 | P1 | P2 | P3' },
              horizon: { type: Type.STRING },
              action: { type: Type.STRING },
              findingRefs: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['priority', 'action'],
          },
        },
      },
      required: ['title', 'target', 'auditType', 'executiveSummary'],
    },
  },
  {
    name: 'passive_perimeter_scan',
    description:
      'Effectue un scan 100 % passif (zéro sonde TCP active intrusive) sur une adresse IP publique ou un domaine autorisé pour relever ses ports ouverts/services indexés publiquement (Shodan InternetDB, PTR, RDAP/ASN, CVE publiques et posture web si domaine), enrichi d’éventuels ports/services déclarés par le propriétaire. Génère automatiquement un rapport structuré CVSS v3.1 téléchargeable en PDF (.pdf), Word (.docx) et PowerPoint (.pptx). Exige confirmation explicite d’autorisation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        target: {
          type: Type.STRING,
          description: 'Adresse IP publique (IPv4/IPv6) ou nom de domaine public autorisé.',
        },
        userConfirmedAuthorization: {
          type: Type.BOOLEAN,
          description: 'Vrai uniquement si Babacar a confirmé être propriétaire du système ou disposer d’une autorisation explicite (Loi n° 2008-11).',
        },
        declaredPorts: {
          type: Type.ARRAY,
          description: 'Optionnel : liste de ports/services observés en interne par Babacar (ex. [{ port: 22, service: "OpenSSH", version: "9.3" }]).',
          items: {
            type: Type.OBJECT,
            properties: {
              port: { type: Type.NUMBER },
              service: { type: Type.STRING },
              version: { type: Type.STRING },
              note: { type: Type.STRING },
            },
            required: ['port'],
          },
        },
      },
      required: ['target', 'userConfirmedAuthorization'],
    },
  },
  {
    name: 'build_asset_cartography',
    description:
      'Génère une cartographie relationnelle d’actifs défensive (graphe de relations style Maltego + empreinte d’exposition passive style Shodan) avec rapport CVSS v3.1 et fichiers PDF/Word/PowerPoint. Deux modes : (1) "passive_public" sur un domaine/IP publique autorisé (DNS, sous-domaines CT crt.sh, PTR, RDAP, InternetDB passif, posture web — zéro sonde active) ; (2) "offline_private_import" pour un périmètre privé (IP privées / domaines internes) analysé STRICTEMENT HORS-LIGNE à partir d’un export Nmap XML (-oX), grepable (-oG), JSON ou liste ip:port:service fournie par Babacar (aucun paquet réseau envoyé).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        mode: {
          type: Type.STRING,
          description: 'Mode de cartographie : "passive_public" ou "offline_private_import".',
        },
        target: {
          type: Type.STRING,
          description: 'Domaine ou IP publique (requis pour passive_public) ou libellé du périmètre privé (optionnel pour offline_private_import).',
        },
        rawImport: {
          type: Type.STRING,
          description: 'Pour offline_private_import : export Nmap XML (-oX), grepable (-oG), JSON ou lignes "ip:port:service".',
        },
        userConfirmedAuthorization: {
          type: Type.BOOLEAN,
          description: 'Vrai uniquement si Babacar a confirmé être propriétaire du périmètre ou disposer d’une autorisation écrite (Loi n° 2008-11).',
        },
      },
      required: ['mode', 'userConfirmedAuthorization'],
    },
  },
  {
    name: 'run_vulnerability_assessment',
    description:
      'Analyse approfondie de vulnérabilités défensive (triage avancé style Nessus / OpenVAS) avec enrichissement officiel NIST NVD 2.0 (CVSS v3.1 & CWE), FIRST EPSS (probabilité d’exploitation à 30j), CISA KEV (exploitations actives connues), déduplication multi-hôtes, priorisation P0–P3 avec SLA, conformité (Loi n° 2008-11/12, ISO 27001 A.8.8, CIS v8, OWASP) et export PDF/Word/PowerPoint. Modes : "nessus_import" (.nessus XML), "openvas_import" (OpenVAS/GVM XML), "cve_list_or_sbom" (liste CVE/package.json/services) — 100 % hors-ligne sans paquet envoyé — ou "passive_public" (domaine/IP publique autorisé via InternetDB + posture HTTP/TLS, zéro sonde active).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        mode: {
          type: Type.STRING,
          description: '"nessus_import", "openvas_import", "cve_list_or_sbom" ou "passive_public".',
        },
        target: {
          type: Type.STRING,
          description: 'Domaine/IP publique (pour passive_public) ou libellé du périmètre (optionnel pour import).',
        },
        rawImport: {
          type: Type.STRING,
          description: 'Contenu .nessus XML, OpenVAS/GVM XML, liste de CVE, package.json ou lignes ip:port:service.',
        },
        userConfirmedAuthorization: {
          type: Type.BOOLEAN,
          description: 'Vrai uniquement si Babacar a confirmé être propriétaire ou disposer d’une autorisation écrite (Loi n° 2008-11).',
        },
      },
      required: ['mode', 'userConfirmedAuthorization'],
    },
  },
  {
    name: 'create_academic_thesis',
    description:
      'Structure et rédige un dossier complet de mémoire de Licence (L3 : 40–60 pages) ou de Master (M2 : 70–110 pages) selon les normes LMD francophones (UCAD/UGB/UASZ/ESP/CAMES) avec problématique, questions de recherche, objectifs, hypothèses, méthodologie, chapitres détaillés, bibliographie formatée (APA7, ISO690, IEEE, Vancouver), questions/réponses de soutenance et export automatique en Word (.docx), PDF (.pdf) et diaporama PowerPoint (.pptx). Ne jamais fabriquer de faux DOI ni de références inventées.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        level: {
          type: Type.STRING,
          description: '"licence" (L3) ou "master" (M2).',
        },
        title: {
          type: Type.STRING,
          description: 'Titre académique précis du mémoire.',
        },
        subtitle: { type: Type.STRING, description: 'Sous-titre éventuel.' },
        discipline: {
          type: Type.STRING,
          description: 'Filière / discipline (ex. Cybersécurité, Informatique, Gestion, Droit, Économie).',
        },
        topic: {
          type: Type.STRING,
          description: 'Sujet ou thématique centrale.',
        },
        institution: {
          type: Type.STRING,
          description: 'Université / école (si précisée par Babacar).',
        },
        faculty: { type: Type.STRING, description: 'Faculté / UFR / département.' },
        authorName: { type: Type.STRING, description: 'Nom de l’étudiant(e).' },
        supervisorName: { type: Type.STRING, description: 'Nom de l’encadrant(e) ou directeur de mémoire.' },
        academicYear: { type: Type.STRING, description: 'Année académique (ex. 2025-2026).' },
        citationStyle: {
          type: Type.STRING,
          description: '"APA7", "ISO690", "IEEE" ou "Vancouver".',
        },
        abstractFr: { type: Type.STRING, description: 'Résumé scientifique en français.' },
        abstractEn: { type: Type.STRING, description: 'Abstract en anglais (recommandé en Master).' },
        keywords: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '4 à 6 mots-clés académiques.',
        },
        problematic: {
          type: Type.STRING,
          description: 'Problématique centrale formulée sous forme de question précise.',
        },
        researchQuestions: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Questions de recherche secondaires.',
        },
        generalObjective: { type: Type.STRING, description: 'Objectif général du mémoire.' },
        specificObjectives: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Objectifs spécifiques mesurables (3 à 4).',
        },
        hypotheses: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Hypothèses de recherche (H1, H2, ...).',
        },
        methodologyApproach: { type: Type.STRING, description: 'Approche (qualitative, quantitative, mixte, appliquée).' },
        methodologyTools: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Outils de collecte / protocoles utilisés.',
        },
        sampleOrCorpus: { type: Type.STRING, description: 'Échantillon, terrain ou corpus étudié.' },
        analysisMethod: { type: Type.STRING, description: 'Méthode de traitement et d’analyse des données.' },
        chapters: {
          type: Type.ARRAY,
          description: 'Chapitres détaillés (Introduction, Parties/Chapitres, Conclusion) avec sections rédigées.',
          items: {
            type: Type.OBJECT,
            properties: {
              number: { type: Type.STRING },
              title: { type: Type.STRING },
              objective: { type: Type.STRING },
              targetWords: { type: Type.NUMBER },
              methodologicalTip: { type: Type.STRING },
              sections: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    content: { type: Type.STRING },
                    keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                  required: ['title', 'content'],
                },
              },
            },
            required: ['title'],
          },
        },
        references: {
          type: Type.ARRAY,
          description: 'Références bibliographiques réelles ou à vérifier (jamais de faux DOI).',
          items: {
            type: Type.OBJECT,
            properties: {
              authors: { type: Type.STRING },
              year: { type: Type.STRING },
              title: { type: Type.STRING },
              source: { type: Type.STRING },
              type: { type: Type.STRING },
              verificationNote: { type: Type.STRING },
            },
            required: ['title'],
          },
        },
        defenseQuestions: {
          type: Type.ARRAY,
          description: 'Questions probables du jury et éléments de réponse recommandés.',
          items: {
            type: Type.OBJECT,
            properties: {
              category: { type: Type.STRING },
              question: { type: Type.STRING },
              suggestedAnswer: { type: Type.STRING },
            },
            required: ['question', 'suggestedAnswer'],
          },
        },
      },
      required: ['level', 'title'],
    },
  },
  {
    name: 'interpret_song_music',
    description:
      'Prépare et joue une interprétation musicale et vocale originale inspirée du titre et de l’artiste demandés par Babacar (Sora ne chante JAMAIS sans demande explicite). Génère la fiche harmonique précise (tonalité, gamme, BPM, mesure, accords enrichis, degrés romains, mélodie jouable MIDI/Hz), des lignes vocales originales inspirées de l’émotion du morceau (sans cloner de voix réelle ni reproduire de paroles protégées mot pour mot) et un guide complet de technique vocale. La carte interactive permet d’écouter la mélodie chantée synthétisée, l’accompagnement instrumental, la voix de Sora et d’exporter en WAV ou Markdown.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: 'Titre de la chanson demandé par Babacar.',
        },
        artist: {
          type: Type.STRING,
          description: 'Nom du chanteur ou de la chanteuse demandé(e) par Babacar.',
        },
        interpretationTitle: {
          type: Type.STRING,
          description: 'Titre poétique donné à cette interprétation originale.',
        },
        style: {
          type: Type.STRING,
          description:
            'Style musical : ballade, soul, rnb, pop, chanson_fr, afrobeats, mbalax, jazz, gospel, acoustique, reggae ou classique.',
        },
        key: {
          type: Type.STRING,
          description: 'Tonalité (ex. C, Am, Eb, F#m, G, Bb).',
        },
        scale: {
          type: Type.STRING,
          description: 'Gamme / mode (majeur, mineur naturel, mineur harmonique, dorien, mixolydien, pentatonique majeur, pentatonique mineur).',
        },
        bpm: {
          type: Type.NUMBER,
          description: 'Tempo exact en battements par minute (52 à 180).',
        },
        timeSignature: {
          type: Type.STRING,
          description: 'Signature rythmique : "4/4", "3/4" ou "6/8".',
        },
        mood: {
          type: Type.STRING,
          description: 'Ambiance émotionnelle (ex. tendre, lumineuse, mélancolique, festive).',
        },
        language: {
          type: Type.STRING,
          description: 'Langue des paroles originales inspirées (ex. Français, Wolof, Anglais).',
        },
        grooveDescription: {
          type: Type.STRING,
          description: 'Description précise de la mise en place rythmique et des accents.',
        },
        harmonicAnalysis: {
          type: Type.STRING,
          description: 'Analyse musicale synthétique de la progression, des tensions et résolutions.',
        },
        recommendedRange: {
          type: Type.STRING,
          description: 'Tessiture recommandée (ex. Mezzo-soprano · La3 – Mi5).',
        },
        breathingTip: { type: Type.STRING },
        resonanceTip: { type: Type.STRING },
        phrasingTip: { type: Type.STRING },
        warmupExercises: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        sections: {
          type: Type.ARRAY,
          description: 'Sections musicales (Intro, Couplet, Refrain, Pont, Outro) avec accords réels et courtes paroles originales inspirées.',
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              mood: { type: Type.STRING },
              dynamic: { type: Type.STRING, description: 'pp, p, mp, mf ou f' },
              vocalLine: {
                type: Type.STRING,
                description: 'Ligne poétique originale inspirée du thème (jamais de paroles protégées copiées mot pour mot).',
              },
              chordSymbols: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Suite d’accords réels (ex. ["Am7", "Dm7", "G7", "Cmaj7"]).',
              },
              expressionCue: { type: Type.STRING },
            },
            required: ['name'],
          },
        },
      },
      required: ['title', 'artist'],
    },
  },
  {
    name: 'manage_google_meet',
    description:
      'Organise de vraies réunions Google Meet et Google Calendar pour Babacar et Sora (à deux ou avec d’autres personnes invitées). Permet de créer un salon Meet instantané (create_instant_space), de préparer un brouillon de réunion planifiée à confirmer avant tout envoi d’invitations (schedule_meeting), ou de lister les prochaines réunions réelles de l’agenda (list_upcoming). Ne jamais inventer de lien meet.google.com ni d’événement fictif.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description:
            'Action demandée : "create_instant_space", "schedule_meeting" ou "list_upcoming".',
        },
        title: {
          type: Type.STRING,
          description: 'Titre de la réunion ou du salon Google Meet.',
        },
        participantMode: {
          type: Type.STRING,
          description: '"duet" (Babacar et Sora uniquement) ou "group" (avec d’autres participants).',
        },
        accessType: {
          type: Type.STRING,
          description: 'Niveau d’accès du salon instantané : "TRUSTED", "OPEN" ou "RESTRICTED".',
        },
        description: {
          type: Type.STRING,
          description: 'Ordre du jour ou notes préparatoires de la réunion.',
        },
        startIso: {
          type: Type.STRING,
          description: 'Date et heure de début au format ISO 8601 (pour schedule_meeting).',
        },
        endIso: {
          type: Type.STRING,
          description: 'Date et heure de fin au format ISO 8601 (pour schedule_meeting).',
        },
        timeZone: {
          type: Type.STRING,
          description: 'Fuseau horaire IANA (ex. "Africa/Dakar", "Europe/Paris").',
        },
        attendees: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Liste des adresses e-mail des participants invités.',
        },
      },
      required: ['action'],
    },
  },
];

const searchWebTool: FunctionDeclaration = {
  name: 'search_web',
  description:
    'Effectue une recherche web fiable et actualisée sur n’importe quel sujet (sciences, économie, culture, histoire, sport, santé, technologie, actualité, droit, vie pratique, URLs spécifiques) avec sources vérifiées.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      query: {
        type: Type.STRING,
        description:
          'Question précise ou mots-clés complets à rechercher sur le web (dans n’importe quel domaine).',
      },
      urls: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description:
          'URLs publiques optionnelles fournies par l’utilisateur à consulter et recouper.',
      },
    },
    required: ['query'],
  },
};

const searchSocialPlatformsTool: FunctionDeclaration = {
  name: 'search_social_platforms',
  description:
    'Effectue une recherche publique ciblée sur Facebook, Instagram, TikTok, Snapchat et les archives médiatiques publiques afin de trouver des photos vérifiées de personnes publiques, des vidéos publiques (TikTok, Reels, Facebook Watch/Reels, Snapchat Spotlight), des publications et des informations fiables et recoupées.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      query: {
        type: Type.STRING,
        description:
          'Nom exact de la personnalité publique (ex: "Sadio Mané", "Bassirou Diomaye Faye") ou sujet précis à rechercher, sans ajouter de mots parasites comme "official", "photos" ou le nom de la plateforme.',
      },
      platforms: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description:
          'Liste optionnelle des plateformes à interroger parmi : "facebook", "instagram", "tiktok", "snapchat". Si omis, recherche sur les quatre plateformes.',
      },
      contentType: {
        type: Type.STRING,
        description:
          'Type de résultat souhaité : "photos" (photos et portraits publics vérifiés d’une personnalité publique), "videos" (priorité aux vidéos/Reels/TikToks/Spotlight), "info" (informations fiables et actualités) ou "all" (photos + vidéos + infos, par défaut).',
      },
    },
    required: ['query'],
  },
};

const liveWebSearchTool: FunctionDeclaration = {
  name: 'web_search_osint',
  description:
    'Effectue une recherche web actualisée via Google Search pour vérifier des faits, l’actualité ou des incidents publics connus (journalisée dans le panneau OSINT).',
  parameters: {
    type: Type.OBJECT,
    properties: {
      query: {
        type: Type.STRING,
        description: 'Requête de recherche factuelle ou OSINT.',
      },
    },
    required: ['query'],
  },
};

const liveEndCallTool: FunctionDeclaration = {
  name: 'end_voice_call',
  description:
    'Raccroche et met fin immédiatement à l’appel vocal en cours lorsque l’utilisateur demande à Sora de raccrocher, couper l’appel ou terminer la conversation vocale.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      reason: {
        type: Type.STRING,
        description: 'Motif bref de fin d’appel (optionnel).',
      },
    },
  },
};

function sanitizeCategory(raw: unknown): MemoryCategory {
  if (typeof raw === 'string' && VALID_MEMORY_CATEGORIES.has(raw as MemoryCategory)) {
    return raw as MemoryCategory;
  }
  return 'notes';
}

async function executeSoraTool(
  name: string,
  args: Record<string, unknown>,
  context: {
    memoryEnabled: boolean;
    channel?: CommunicationMode;
    isThirdPartySession?: boolean;
    detectedVisitorName?: string;
    latestUserMessage?: string;
    recentSearchSources?: GroundingSource[];
    githubToken?: string;
    githubLogin?: string;
    gmailAccessToken?: string;
    gmailTokensMap?: Record<string, string>;
    imapSessionsMap?: Record<string, string>;
    microsoftSessionsMap?: Record<string, string>;
    microsoftCookieSid?: string;
    archiveSessionsMap?: Record<string, string>;
    jmapSessionsMap?: Record<string, string>;
    phoneSessionIds?: string[];
    onMemoryMutation: (ev: MemoryMutationEvent) => void;
    onOsintFinding: (finding: OsintFinding) => void;
    onSourcesFound?: (sources: GroundingSource[]) => void;
    onSocialResultsFound?: (results: SocialMediaResult[]) => void;
    onShareCreated?: (resource: SharedResource) => void;
    onShareUpdated?: (resource: SharedResource) => void;
    onAppLinksUpdated?: (links: UnifiedAppLinkItem[]) => void;
    onPanelCreated?: (panel: PanelBriefing) => void;
    onCodeProjectCreated?: (project: CodeProject) => void;
    onPrototypesCreated?: (screens: PrototypeScreen[]) => void;
    onGmailPlatformsFound?: (result: GmailPlatformInventoryResult) => void;
    onGmailInboxFound?: (result: GmailInboxInventoryResult) => void;
    onGmailAuthNeeded?: (prompt: GmailAuthPrompt) => void;
    onEmailPublicFootprint?: (result: EmailPublicFootprintResult) => void;
    onPhoneAnalysis?: (result: PhoneNumberAnalysisResult) => void;
    onPhoneActivity?: (result: PhoneActivityReport) => void;
    onPhoneAuthNeeded?: (prompt: PhoneInspectionPrompt) => void;
    onPhoneLocationShare?: (share: PhoneLocationShare) => void;
    onDeviceInventoryPrompt?: (prompt: DeviceInventoryPrompt) => void;
    onLinkInventory?: (result: LinkInventoryResult) => void;
    onLinkClone?: (result: LinkCloneResult) => void;
    onEthicalHackingLesson?: (lesson: EthicalHackingLesson) => void;
    onSecurityAuditReport?: (report: SecurityAuditReport) => void;
    onAssetCartography?: (cartography: AssetCartographyResult) => void;
    onVulnerabilityAssessment?: (assessment: VulnerabilityAssessmentResult) => void;
    onAcademicThesis?: (thesis: AcademicThesisProject) => void;
    onMusicPerformance?: (performance: MusicPerformance) => void;
    onMeetCard?: (card: MeetChatCardPayload) => void;
  }
): Promise<Record<string, unknown>> {
  if (name === 'save_memory') {
    if (!context.memoryEnabled) {
      return {
        saved: false,
        reason: 'La mémoire conversationnelle est en pause.',
      };
    }
    const content = typeof args.content === 'string' ? args.content.trim() : '';
    if (!content || content.length > 400) {
      return { saved: false, reason: 'Contenu invalide ou trop long.' };
    }
    if (SENSITIVE_PATTERN.test(content)) {
      return {
        saved: false,
        reason:
          'Refusé : Sora ne mémorise jamais les informations sensibles ou confidentielles.',
      };
    }
    const category = sanitizeCategory(args.category);
    const id = `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    context.onMemoryMutation({ action: 'save', id, category, content });
    return { saved: true, id, category, content };
  }

  if (name === 'update_memory') {
    if (!context.memoryEnabled) {
      return { updated: false, reason: 'La mémoire conversationnelle est en pause.' };
    }
    const id = typeof args.id === 'string' ? args.id.trim() : '';
    const content = typeof args.content === 'string' ? args.content.trim() : '';
    if (!id || !content || content.length > 400 || SENSITIVE_PATTERN.test(content)) {
      return { updated: false, reason: 'Paramètres invalides ou contenu sensible.' };
    }
    const category = args.category ? sanitizeCategory(args.category) : undefined;
    context.onMemoryMutation({ action: 'update', id, category, content });
    return { updated: true, id, content };
  }

  if (name === 'delete_memory') {
    const id = typeof args.id === 'string' ? args.id.trim() : '';
    if (!id) {
      return { deleted: false, reason: 'Identifiant manquant.' };
    }
    context.onMemoryMutation({ action: 'delete', id });
    return { deleted: true, id };
  }

  if (name === 'check_domain_security') {
    const domain = typeof args.domain === 'string' ? args.domain : '';
    try {
      const { finding, rawResult } = await checkDomainSecurity(domain);
      context.onOsintFinding(finding);
      return rawResult;
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : 'Erreur d’analyse DNS.',
      };
    }
  }

  if (name === 'lookup_rdap') {
    const domain = typeof args.domain === 'string' ? args.domain : '';
    const { finding, rawResult } = await lookupRdap(domain);
    context.onOsintFinding(finding);
    return rawResult;
  }

  if (name === 'inspect_email_context') {
    const email = typeof args.email === 'string' ? args.email : '';
    const confirmed = args.userConfirmedAuthorization === true;
    const { finding, rawResult } = await inspectEmailDomainContext(email, confirmed);
    if (finding) {
      context.onOsintFinding(finding);
    }
    return rawResult;
  }

  if (name === 'inspect_email_public_footprint') {
    if (context.isThirdPartySession) {
      return {
        ok: false,
        forbidden: true,
        error:
          'Accès refusé : seul Babacar est autorisé à lancer cette vérification dans son espace privé.',
      };
    }
    const email = typeof args.email === 'string' ? args.email.trim().toLowerCase() : '';
    if (!email || !email.includes('@')) {
      return { ok: false, error: 'Adresse e-mail invalide.' };
    }
    try {
      const footprint = await inspectEmailPublicFootprint(email);
      context.onEmailPublicFootprint?.(footprint);
      return {
        ok: true,
        ...footprint,
        instruction:
          'L’empreinte publique OSINT sans mot de passe est affichée directement dans la discussion. Résume honnêtement les indices publics trouvés (MX, Gravatar, GitHub, OpenPGP) et rappelle que pour les plateformes privées ou les messages, l’utilisateur peut importer une archive (.mbox/.eml/.zip) ou utiliser OAuth/jeton API sans saisir de mot de passe.',
      };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de vérifier l’empreinte publique de cette adresse.',
      };
    }
  }

  if (name === 'inventory_email_platforms') {
    if (context.isThirdPartySession) {
      return {
        ok: false,
        forbidden: true,
        error:
          'Accès refusé : seul Babacar est autorisé à inventorier les plateformes liées à ses adresses e-mail.',
      };
    }
    const email = typeof args.email === 'string' ? args.email.trim().toLowerCase() : '';
    if (!email || !email.includes('@')) {
      return { ok: false, error: 'Adresse e-mail invalide.' };
    }
    try {
      const result = await inventoryPlatformsUnified(
        {
          gmailAccessToken: context.gmailAccessToken,
          gmailTokensMap: context.gmailTokensMap,
          imapSessionsMap: context.imapSessionsMap,
          microsoftSessionsMap: context.microsoftSessionsMap,
          microsoftCookieSid: context.microsoftCookieSid,
          archiveSessionsMap: context.archiveSessionsMap,
          jmapSessionsMap: context.jmapSessionsMap,
        },
        email
      );
      context.onGmailPlatformsFound?.(result);
      return {
        ok: true,
        requestedEmail: result.requestedEmail,
        verifiedEmail: result.verifiedEmail,
        providerKind: result.providerKind,
        providerLabel: result.providerLabel,
        scannedMessagesCount: result.scannedMessagesCount,
        totalMessagesInAccount: result.totalMessagesInAccount,
        platformCount: result.platforms.length,
        platforms: result.platforms.slice(0, 40),
        inboxMessagesRead: false,
        instruction:
          'L’inventaire interactif complet des plateformes authentifiées s’affiche déjà dans la discussion (sans lecture des messages de la boîte de réception). Résume clairement à Babacar les principales plateformes détectées et rappelle-lui que tu n’as pas récupéré les messages de sa boîte de réception, mais que tu peux les inventorier s’il te le demande.',
      };
    } catch (err) {
      if (err instanceof GmailAuthError) {
        const promptPayload: GmailAuthPrompt = {
          reason: err.reason,
          requestedEmail: err.requestedEmail || email,
          connectedEmail: err.connectedEmail,
          message: err.message,
          pendingAction: 'platforms',
          providerKind: err.providerKind,
          providerLabel: err.providerLabel,
          suggestedImapHost: err.suggestedImapHost,
          suggestedImapPort: err.suggestedImapPort,
          supportsGoogleOAuth: err.supportsGoogleOAuth,
          supportsMicrosoftOAuth: err.supportsMicrosoftOAuth,
          microsoftOAuthConfigured: err.microsoftOAuthConfigured,
          supportsArchiveImport: err.supportsArchiveImport,
          supportsJmapToken: err.supportsJmapToken,
          supportsImap: err.supportsImap,
          appPasswordHint: err.appPasswordHint,
        };
        context.onGmailAuthNeeded?.(promptPayload);
        return {
          ok: false,
          needsAuth: true,
          reason: err.reason,
          providerKind: err.providerKind,
          providerLabel: err.providerLabel,
          requestedEmail: promptPayload.requestedEmail,
          connectedEmail: err.connectedEmail,
          message: err.message,
          instruction:
            'Une carte interactive complète vient d’être affichée dans la discussion avec les méthodes SANS mot de passe adaptées (OAuth Google/Microsoft selon le fournisseur, import d’archive .mbox/.eml/.zip, jeton API lecture seule JMAP/Graph/Gmail, et empreinte publique OSINT) ainsi que le repli IMAP. Guide calmement Babacar sans jamais inventer de résultat.',
        };
      }
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Impossible d’inventorier les plateformes pour cette adresse.',
      };
    }
  }

  if (name === 'inventory_gmail_inbox') {
    if (context.isThirdPartySession) {
      return {
        ok: false,
        forbidden: true,
        error:
          'Accès refusé : seul Babacar est autorisé à consulter ou inventorier sa boîte de réception.',
      };
    }

    const explicitArg = args.explicitUserRequest === true;
    const latestMsg = context.latestUserMessage || '';
    if (!explicitArg || (latestMsg && !isExplicitInboxRetrievalRequest(latestMsg))) {
      return {
        ok: false,
        blockedByPolicy: true,
        error:
          'Action bloquée : l’inventaire et la récupération des messages de la boîte de réception ne sont jamais exécutés tant que Babacar ne l’a pas explicitement demandé.',
      };
    }

    const email =
      typeof args.email === 'string' && args.email.trim()
        ? args.email.trim().toLowerCase()
        : undefined;
    const query =
      typeof args.query === 'string' && args.query.trim()
        ? args.query.trim()
        : undefined;
    const maxMessages =
      typeof args.maxMessages === 'number' && Number.isFinite(args.maxMessages)
        ? Math.max(1, Math.min(Math.floor(args.maxMessages), 150))
        : 50;
    const pageToken =
      typeof args.pageToken === 'string' && args.pageToken.trim()
        ? args.pageToken.trim()
        : undefined;

    try {
      const result = await inventoryInboxUnified(
        {
          gmailAccessToken: context.gmailAccessToken,
          gmailTokensMap: context.gmailTokensMap,
          imapSessionsMap: context.imapSessionsMap,
          microsoftSessionsMap: context.microsoftSessionsMap,
          microsoftCookieSid: context.microsoftCookieSid,
          archiveSessionsMap: context.archiveSessionsMap,
          jmapSessionsMap: context.jmapSessionsMap,
        },
        {
          requestedEmail: email,
          query,
          maxResults: maxMessages,
          pageToken,
        }
      );
      context.onGmailInboxFound?.(result);
      return {
        ok: true,
        verifiedEmail: result.verifiedEmail,
        providerKind: result.providerKind,
        providerLabel: result.providerLabel,
        totalInboxMessages: result.totalInboxMessages,
        unreadInboxMessages: result.unreadInboxMessages,
        scannedCount: result.scannedCount,
        hasMore: Boolean(result.nextPageToken),
        nextPageToken: result.nextPageToken,
        messagesPreview: result.messages.slice(0, 25).map((m) => ({
          fromName: m.fromName,
          fromEmail: m.fromEmail,
          subject: m.subject,
          date: m.date,
          unread: m.unread,
          categoryLabel: m.categoryLabel,
          snippet: m.snippet.slice(0, 140),
          attachmentCount: m.attachmentCount,
        })),
        instruction:
          'L’inventaire interactif des messages de la boîte de réception s’affiche déjà dans la discussion (avec filtre, statut non lu et pagination). Présente une synthèse fidèle et structurée à Babacar.',
      };
    } catch (err) {
      if (err instanceof GmailAuthError) {
        const promptPayload: GmailAuthPrompt = {
          reason: err.reason,
          requestedEmail: err.requestedEmail || email,
          connectedEmail: err.connectedEmail,
          message: err.message,
          pendingAction: 'inbox',
          pendingQuery: query,
          providerKind: err.providerKind,
          providerLabel: err.providerLabel,
          suggestedImapHost: err.suggestedImapHost,
          suggestedImapPort: err.suggestedImapPort,
          supportsGoogleOAuth: err.supportsGoogleOAuth,
          supportsMicrosoftOAuth: err.supportsMicrosoftOAuth,
          microsoftOAuthConfigured: err.microsoftOAuthConfigured,
          supportsArchiveImport: err.supportsArchiveImport,
          supportsJmapToken: err.supportsJmapToken,
          supportsImap: err.supportsImap,
          appPasswordHint: err.appPasswordHint,
        };
        context.onGmailAuthNeeded?.(promptPayload);
        return {
          ok: false,
          needsAuth: true,
          reason: err.reason,
          providerKind: err.providerKind,
          providerLabel: err.providerLabel,
          requestedEmail: promptPayload.requestedEmail,
          connectedEmail: err.connectedEmail,
          message: err.message,
          instruction:
            'La carte interactive de connexion sans mot de passe (OAuth, import d’archive .mbox/.eml/.zip, jeton API) ou IMAP vient d’être affichée dans la discussion. Invite Babacar à autoriser l’accès pour récupérer les messages.',
        };
      }
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de récupérer l’inventaire de la boîte de réception.',
      };
    }
  }

  if (name === 'inspect_phone_number') {
    const rawNum =
      typeof args.phoneNumber === 'string' ? args.phoneNumber.trim() : '';
    const defaultCountry =
      typeof args.defaultCountry === 'string'
        ? args.defaultCountry.trim()
        : undefined;
    try {
      const { analysis, finding } = await inspectInternationalPhoneNumber(
        rawNum,
        defaultCountry
      );
      context.onOsintFinding(finding);
      context.onPhoneAnalysis?.(analysis);
      return {
        ok: true,
        ...analysis,
        instruction:
          'L’analyse internationale du numéro s’affiche directement dans la discussion (pays, indicatif, format E.164, type de ligne, fuseau horaire, mentions publiques). Rappelle honnêtement que l’accès aux SMS privés, appels manqués ou appels récents n’est possible que sur les propres sauvegardes importées de Babacar ou sa propre ligne VoIP Twilio.',
      };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Impossible d’analyser ce numéro de téléphone.',
      };
    }
  }

  if (name === 'inventory_phone_activity') {
    if (context.isThirdPartySession) {
      return {
        ok: false,
        forbidden: true,
        error:
          'Accès refusé : seul Babacar est autorisé à consulter ses sauvegardes SMS et journaux d’appels personnels.',
      };
    }
    const rawNum =
      typeof args.phoneNumber === 'string' && args.phoneNumber.trim()
        ? args.phoneNumber.trim()
        : undefined;
    const categoryRaw =
      typeof args.category === 'string' ? args.category.trim().toLowerCase() : 'all';
    const category: 'all' | 'missed' | 'calls' | 'sms' =
      categoryRaw === 'missed' || categoryRaw === 'calls' || categoryRaw === 'sms'
        ? categoryRaw
        : 'all';
    const explicitArg = args.explicitUserRequest === true;

    let publicAnalysis: PhoneNumberAnalysisResult | undefined;
    if (rawNum) {
      try {
        const res = await inspectInternationalPhoneNumber(rawNum);
        publicAnalysis = res.analysis;
        context.onOsintFinding(res.finding);
      } catch {
        // ignore if partial filter digits
      }
    }

    try {
      const report = queryPhoneActivitySession(context.phoneSessionIds ?? [], {
        filterNumber: rawNum,
        category,
        explicitConfirmed: explicitArg,
      });
      if (publicAnalysis) {
        context.onPhoneAnalysis?.(publicAnalysis);
      }
      context.onPhoneActivity?.(report);
      return {
        ok: true,
        sourceKind: report.sourceKind,
        sourceLabel: report.sourceLabel,
        totalSmsCount: report.totalSmsCount,
        totalCallCount: report.totalCallCount,
        missedCallsCount: report.missedCallsCount,
        incomingCallsCount: report.incomingCallsCount,
        outgoingCallsCount: report.outgoingCallsCount,
        topContacts: report.topContacts.slice(0, 8),
        recentSmsPreview: report.recentSms.slice(0, 15),
        recentCallsPreview: report.recentCalls.slice(0, 15),
        instruction:
          'L’inventaire autorisé des SMS, appels manqués et appels récents issu de la sauvegarde personnelle ou ligne Twilio VoIP de Babacar s’affiche directement dans la discussion. Résume fidèlement les éléments constatés sans rien inventer.',
      };
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Aucune source autorisée (sauvegarde personnelle ou ligne Twilio) n’est chargée.';
      const prompt: PhoneInspectionPrompt = {
        reason: 'no_authorized_log_source',
        phoneNumber: rawNum,
        message,
        publicAnalysis,
      };
      context.onPhoneAuthNeeded?.(prompt);
      return {
        ok: false,
        needsAuthorizedSource: true,
        phoneNumber: rawNum,
        publicAnalysis,
        message,
        instruction:
          'Explique avec clarté et honnêteté à Babacar que Sora ne peut pas accéder aux SMS privés, appels manqués ou appels récents d’un numéro tiers à distance sans accès autorisé. Indique-lui que la fiche publique internationale du numéro et les options d’import de sauvegarde (.xml/.csv/.json) ou de connexion à sa propre ligne VoIP Twilio viennent d’apparaître directement dans la discussion.',
      };
    }
  }

  if (name === 'create_phone_location_share') {
    if (context.isThirdPartySession) {
      return {
        created: false,
        error: 'Action réservée au propriétaire de cet espace Sora.',
      };
    }
    const share = createPhoneLocationShare({
      phoneNumber:
        typeof args.phoneNumber === 'string' ? args.phoneNumber : undefined,
      label: typeof args.label === 'string' ? args.label : undefined,
      ttlMinutes:
        typeof args.ttlMinutes === 'number' ? args.ttlMinutes : undefined,
    });
    context.onPhoneLocationShare?.(share);
    return {
      created: true,
      id: share.id,
      slug: share.slug,
      shareUrl: share.shareUrl,
      status: share.status,
      expiresAt: share.expiresAt,
      instruction:
        'Explique clairement à Babacar qu’aucune application ne peut localiser un numéro arbitraire à l’instant exact sans l’accord de la personne. Un lien temporaire de partage de position avec consentement explicite vient d’être créé et affiché dans la carte interactive : la personne doit l’ouvrir et appuyer sur « Autoriser et partager ma position actuelle » pour transmettre ses coordonnées GPS.',
    };
  }

  if (name === 'check_phone_location_share') {
    if (context.isThirdPartySession) {
      return {
        found: false,
        error: 'Action réservée au propriétaire de cet espace Sora.',
      };
    }
    const id = typeof args.id === 'string' ? args.id.trim() : '';
    const share = id ? getPhoneLocationShareById(id) : null;
    if (!share) {
      return { found: false, error: 'Demande de partage introuvable ou supprimée.' };
    }
    context.onPhoneLocationShare?.(share);
    return {
      found: true,
      id: share.id,
      status: share.status,
      shareUrl: share.shareUrl,
      coordinates: share.coordinates,
      sharedAt: share.sharedAt,
    };
  }

  if (name === 'request_device_inventory') {
    if (context.isThirdPartySession) {
      return {
        opened: false,
        error: 'Action réservée au propriétaire de cet espace Sora.',
      };
    }
    const allowedCats = new Set<DeviceFileCategory>([
      'document',
      'image',
      'media',
      'code',
      'data',
      'archive',
      'other',
    ]);
    const rawCat =
      typeof args.suggestedCategory === 'string'
        ? args.suggestedCategory.trim().toLowerCase()
        : '';
    const suggestedCategory = allowedCats.has(rawCat as DeviceFileCategory)
      ? (rawCat as DeviceFileCategory)
      : undefined;
    const suggestedQuery =
      typeof args.suggestedQuery === 'string' && args.suggestedQuery.trim()
        ? args.suggestedQuery.trim().slice(0, 80)
        : undefined;
    const purpose =
      typeof args.purpose === 'string' && args.purpose.trim()
        ? args.purpose.trim().slice(0, 180)
        : undefined;
    const prompt: DeviceInventoryPrompt = {
      purpose,
      suggestedQuery,
      suggestedCategory,
      message:
        'Sélectionnez un dossier ou des fichiers sur votre appareil pour lancer un inventaire 100 % local, puis choisissez uniquement les données à exporter ou envoyer à Sora.',
    };
    context.onDeviceInventoryPrompt?.(prompt);
    return {
      opened: true,
      suggestedQuery,
      suggestedCategory,
      instruction:
        'Explique honnêtement à Babacar qu’une application web ne peut pas scanner tout l’appareil sans autorisation explicite. Indique-lui que la carte interactive « Inventaire local de l’appareil » est affichée dans la discussion : il peut y choisir un dossier ou des fichiers, filtrer précisément ce qu’il cherche, exporter un ZIP local ou cliquer sur « Envoyer à Sora » pour analyser uniquement les fichiers qu’il souhaite partager.',
    };
  }

  if (name === 'create_ethical_hacking_lesson') {
    const lesson = buildEthicalHackingLesson({
      title: args.title,
      track: args.track,
      difficulty: args.difficulty,
      durationMinutes: args.durationMinutes,
      summary: args.summary,
      learningObjectives: args.learningObjectives,
      legalFramework: args.legalFramework,
      keyConcepts: args.keyConcepts,
      vulnerableVsSecure: args.vulnerableVsSecure,
      safeLabExercise: args.safeLabExercise,
      quiz: args.quiz,
      nextTopicSuggestions: args.nextTopicSuggestions,
    });
    context.onEthicalHackingLesson?.(lesson);
    return {
      created: true,
      lessonId: lesson.id,
      title: lesson.title,
      track: lesson.track,
      difficulty: lesson.difficulty,
      quizCount: lesson.quiz.length,
      hasCodeComparison: Boolean(lesson.vulnerableVsSecure),
      instruction:
        'Accompagne chaleureusement cette fiche de cours interactive qui vient d’apparaître dans la discussion (onglets Cours, Code comparé, Labo sûr, Quiz). Résume les points essentiels avec pédagogie, rappelle brièvement le cadre éthique/autorisé et invite Babacar à faire le quiz ou à passer à l’étape suivante. Ne réécris pas tout le quiz ni le code mot pour mot dans ton texte.',
    };
  }

  if (name === 'create_security_audit_report') {
    const report = buildSecurityAuditReport({
      title: args.title,
      target: args.target,
      auditType: args.auditType,
      scope: args.scope,
      executiveSummary: args.executiveSummary,
      findings: args.findings,
      strideMatrix: args.strideMatrix,
      authorizedScanPlan: args.authorizedScanPlan,
      remediationRoadmap: args.remediationRoadmap,
    });
    context.onSecurityAuditReport?.(report);
    return {
      created: true,
      reportId: report.id,
      title: report.title,
      overallRiskLevel: report.overallRiskLevel,
      summaryBySeverity: report.summaryBySeverity,
      findingsCount: report.findings.length,
      strideCount: report.strideMatrix.length,
      scanPhasesCount: report.authorizedScanPlan.length,
      instruction:
        'Le rapport structuré d’audit cybersécurité (scores CVSS v3.1 officiels recalculés, constats classés de Critique à Faible, matrice STRIDE, méthodologie de scan actif autorisé, plan P0–P3 et export Markdown) s’affiche déjà directement dans la discussion. Présente une synthèse exécutive concise et propose d’approfondir un constat, d’appliquer un correctif ou d’exporter le rapport en PDF/Word/PowerPoint.',
    };
  }

  if (name === 'passive_perimeter_scan') {
    if (context.isThirdPartySession) {
      return {
        status: 'forbidden',
        error: 'Action réservée exclusivement au propriétaire de cet espace Sora.',
      };
    }
    const target = typeof args.target === 'string' ? args.target : '';
    const confirmed = args.userConfirmedAuthorization === true;
    try {
      const result = await runPassivePerimeterScan({
        target,
        userConfirmedAuthorization: confirmed,
        declaredPorts: args.declaredPorts,
        generateFiles: true,
      });
      if (result.finding) context.onOsintFinding(result.finding);
      if (result.share) context.onShareCreated?.(result.share);
      if (result.report) context.onSecurityAuditReport?.(result.report);
      return result.rawResult;
    } catch (err) {
      return {
        status: 'error',
        error:
          err instanceof Error
            ? err.message
            : 'Erreur lors du scan passif du périmètre.',
      };
    }
  }

  if (name === 'build_asset_cartography') {
    if (context.isThirdPartySession) {
      return {
        status: 'forbidden',
        error: 'Action réservée exclusivement au propriétaire de cet espace Sora.',
      };
    }
    const mode =
      args.mode === 'offline_private_import'
        ? 'offline_private_import'
        : 'passive_public';
    const target = typeof args.target === 'string' ? args.target : undefined;
    const rawImport = typeof args.rawImport === 'string' ? args.rawImport : undefined;
    const confirmed = args.userConfirmedAuthorization === true;
    try {
      const result = await runAssetCartography({
        mode,
        target,
        rawImport,
        userConfirmedAuthorization: confirmed,
        generateFiles: true,
      });
      if (result.finding) context.onOsintFinding(result.finding);
      if (result.share) context.onShareCreated?.(result.share);
      if (result.cartography) context.onAssetCartography?.(result.cartography);
      return {
        status: 'ok',
        mode: result.cartography.mode,
        target: result.cartography.target,
        summary: result.cartography.summary,
        nodesCount: result.cartography.nodes.length,
        edgesCount: result.cartography.edges.length,
        subdomainsCount: result.cartography.subdomains.length,
        servicesCount: result.cartography.servicesCount,
        cvesCount: result.cartography.cves.length,
        sourcesUsed: result.cartography.sourcesUsed,
        exportUrls: result.share
          ? {
              pdf: `${result.share.rawUrl}?format=pdf`,
              docx: `${result.share.rawUrl}?format=docx`,
              pptx: `${result.share.rawUrl}?format=pptx`,
            }
          : undefined,
        instruction:
          'La cartographie interactive d’actifs (graphe de relations + liste filtrable + téléchargements PDF/Word/PowerPoint et JSON) s’affiche déjà dans la discussion. Présente une synthèse concise des entités découvertes, des risques majeurs et des priorités de remédiation, sans prétendre avoir exécuté de sonde active Nmap.',
      };
    } catch (err) {
      return {
        status: 'error',
        error:
          err instanceof Error
            ? err.message
            : 'Erreur lors de la génération de la cartographie.',
      };
    }
  }

  if (name === 'run_vulnerability_assessment') {
    if (context.isThirdPartySession) {
      return {
        status: 'forbidden',
        error: 'Action réservée exclusivement au propriétaire de cet espace Sora.',
      };
    }
    const rawMode = String(args.mode || 'passive_public');
    const mode: VulnerabilityAssessmentMode =
      rawMode === 'nessus_import' ||
      rawMode === 'openvas_import' ||
      rawMode === 'cve_list_or_sbom'
        ? rawMode
        : 'passive_public';
    try {
      const result = await runVulnerabilityAssessment({
        mode,
        target: typeof args.target === 'string' ? args.target : undefined,
        rawImport: typeof args.rawImport === 'string' ? args.rawImport : undefined,
        userConfirmedAuthorization: args.userConfirmedAuthorization === true,
        generateFiles: true,
      });
      if (result.finding) context.onOsintFinding(result.finding);
      if (result.share) context.onShareCreated?.(result.share);
      if (result.assessment) {
        context.onVulnerabilityAssessment?.(result.assessment);
      }
      return {
        status: 'ok',
        mode: result.assessment.mode,
        target: result.assessment.target,
        summary: result.assessment.summary,
        globalExposureIndex: result.assessment.globalExposureIndex,
        countsByPriority: result.assessment.countsByPriority,
        kevCount: result.assessment.kevCount,
        highEpssCount: result.assessment.highEpssCount,
        uniqueCvesCount: result.assessment.uniqueCvesCount,
        sourcesUsed: result.assessment.sourcesUsed,
        exportUrls: result.share
          ? {
              pdf: `${result.share.rawUrl}?format=pdf`,
              docx: `${result.share.rawUrl}?format=docx`,
              pptx: `${result.share.rawUrl}?format=pptx`,
            }
          : undefined,
        instruction:
          'Le rapport interactif d’analyse de vulnérabilités (CVSS v3.1, EPSS, CISA KEV, priorités P0–P3, conformité et exports PDF/Word/PPTX/CSV/JSON) s’affiche déjà dans la discussion. Présente une synthèse exécutive claire en insistant sur les priorités P0/KEV, sans prétendre avoir exécuté de sonde active Nessus ou OpenVAS.',
      };
    } catch (err) {
      return {
        status: 'error',
        error:
          err instanceof Error
            ? err.message
            : 'Erreur lors de l’analyse de vulnérabilités.',
      };
    }
  }

  if (name === 'create_academic_thesis') {
    try {
      const built = await buildAcademicThesis({
        level: typeof args.level === 'string' ? args.level : 'licence',
        title: typeof args.title === 'string' ? args.title : '',
        subtitle: typeof args.subtitle === 'string' ? args.subtitle : undefined,
        discipline: typeof args.discipline === 'string' ? args.discipline : undefined,
        topic: typeof args.topic === 'string' ? args.topic : undefined,
        institution: typeof args.institution === 'string' ? args.institution : undefined,
        faculty: typeof args.faculty === 'string' ? args.faculty : undefined,
        authorName: typeof args.authorName === 'string' ? args.authorName : undefined,
        supervisorName: typeof args.supervisorName === 'string' ? args.supervisorName : undefined,
        academicYear: typeof args.academicYear === 'string' ? args.academicYear : undefined,
        citationStyle: typeof args.citationStyle === 'string' ? args.citationStyle : 'APA7',
        abstractFr: typeof args.abstractFr === 'string' ? args.abstractFr : undefined,
        abstractEn: typeof args.abstractEn === 'string' ? args.abstractEn : undefined,
        keywords: Array.isArray(args.keywords) ? (args.keywords as string[]) : undefined,
        problematic: typeof args.problematic === 'string' ? args.problematic : undefined,
        researchQuestions: Array.isArray(args.researchQuestions)
          ? (args.researchQuestions as string[])
          : undefined,
        generalObjective:
          typeof args.generalObjective === 'string' ? args.generalObjective : undefined,
        specificObjectives: Array.isArray(args.specificObjectives)
          ? (args.specificObjectives as string[])
          : undefined,
        hypotheses: Array.isArray(args.hypotheses) ? (args.hypotheses as string[]) : undefined,
        methodologyApproach:
          typeof args.methodologyApproach === 'string' ? args.methodologyApproach : undefined,
        methodologyTools: Array.isArray(args.methodologyTools)
          ? (args.methodologyTools as string[])
          : undefined,
        sampleOrCorpus:
          typeof args.sampleOrCorpus === 'string' ? args.sampleOrCorpus : undefined,
        analysisMethod:
          typeof args.analysisMethod === 'string' ? args.analysisMethod : undefined,
        chapters: Array.isArray(args.chapters)
          ? (args.chapters as Array<{
              number?: string;
              title: string;
              objective?: string;
              targetWords?: number;
              methodologicalTip?: string;
              sections?: Array<{ title: string; content: string; keyPoints?: string[] }>;
            }>)
          : undefined,
        references: Array.isArray(args.references)
          ? (args.references as Array<{
              authors?: string;
              year?: string;
              title: string;
              source?: string;
              type?: ThesisReference['type'];
              verificationNote?: string;
            }>)
          : undefined,
        defenseQuestions: Array.isArray(args.defenseQuestions)
          ? (args.defenseQuestions as Array<{
              category?: ThesisDefenseQuestion['category'];
              question: string;
              suggestedAnswer: string;
            }>)
          : undefined,
        generateFiles: true,
      });
      if (built.share) context.onShareCreated?.(built.share);
      context.onAcademicThesis?.(built.thesis);
      return {
        status: 'ok',
        id: built.thesis.id,
        level: built.thesis.level,
        levelLabel: built.thesis.levelLabel,
        title: built.thesis.title,
        citationStyle: built.thesis.citationStyle,
        targetPagesRange: built.thesis.targetPagesRange,
        chapterCount: built.thesis.chapters.length,
        referenceCount: built.thesis.references.length,
        defenseQuestionCount: built.thesis.defenseQuestions.length,
        exportUrls: built.share
          ? {
              pdf: `${built.share.rawUrl}?format=pdf`,
              docx: `${built.share.rawUrl}?format=docx`,
              pptx: `${built.share.rawUrl}?format=pptx`,
            }
          : undefined,
        instruction:
          'Le dossier interactif de mémoire (plan & chapitres, cadrage scientifique, bibliographie normée, préparation de soutenance et exports Word/PDF/PowerPoint/Markdown) s’affiche déjà dans la discussion. Accompagne-le d’un message clair et propose à Babacar de développer un chapitre précis, de rédiger le discours de soutenance ou de simuler un jury.',
      };
    } catch (err) {
      return {
        status: 'error',
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de générer le dossier de mémoire.',
      };
    }
  }

  if (name === 'interpret_song_music') {
    try {
      const performance = buildMusicPerformance({
        title: typeof args.title === 'string' ? args.title : '',
        artist: typeof args.artist === 'string' ? args.artist : '',
        interpretationTitle:
          typeof args.interpretationTitle === 'string'
            ? args.interpretationTitle
            : undefined,
        style: typeof args.style === 'string' ? args.style : undefined,
        key: typeof args.key === 'string' ? args.key : undefined,
        scale: typeof args.scale === 'string' ? args.scale : undefined,
        bpm: typeof args.bpm === 'number' ? args.bpm : undefined,
        timeSignature:
          typeof args.timeSignature === 'string' ? args.timeSignature : undefined,
        mood: typeof args.mood === 'string' ? args.mood : undefined,
        language: typeof args.language === 'string' ? args.language : undefined,
        grooveDescription:
          typeof args.grooveDescription === 'string'
            ? args.grooveDescription
            : undefined,
        harmonicAnalysis:
          typeof args.harmonicAnalysis === 'string'
            ? args.harmonicAnalysis
            : undefined,
        recommendedRange:
          typeof args.recommendedRange === 'string'
            ? args.recommendedRange
            : undefined,
        breathingTip:
          typeof args.breathingTip === 'string' ? args.breathingTip : undefined,
        resonanceTip:
          typeof args.resonanceTip === 'string' ? args.resonanceTip : undefined,
        phrasingTip:
          typeof args.phrasingTip === 'string' ? args.phrasingTip : undefined,
        warmupExercises: Array.isArray(args.warmupExercises)
          ? (args.warmupExercises as string[])
          : undefined,
        sections: Array.isArray(args.sections)
          ? (args.sections as Array<{
              name?: string;
              mood?: string;
              dynamic?: 'pp' | 'p' | 'mp' | 'mf' | 'f';
              vocalLine?: string;
              chordSymbols?: string[];
              expressionCue?: string;
            }>)
          : undefined,
      });
      context.onMusicPerformance?.(performance);
      return {
        status: 'ok',
        id: performance.id,
        requestedTitle: performance.requestedTitle,
        requestedArtist: performance.requestedArtist,
        styleLabel: performance.styleLabel,
        key: performance.key,
        scale: performance.scale,
        bpm: performance.bpm,
        timeSignature: performance.timeSignature,
        estimatedDurationSec: performance.estimatedDurationSec,
        instruction:
          'Le lecteur musical interactif (accompagnement polyphonique harmonisé, ligne mélodique chantée synthétisée, interprétation vocale douce de Sora synchronisée, partition/accords, guide vocal et export WAV/Markdown) s’affiche déjà dans la discussion. Présente chaleureusement cette interprétation originale inspirée du morceau demandé, en restant honnête sur le fait qu’il s’agit d’une création inspirée (sans clonage vocal ni paroles protégées copiées mot pour mot).',
      };
    } catch (err) {
      return {
        status: 'error',
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de préparer l’interprétation musicale.',
      };
    }
  }

  if (name === 'manage_google_meet') {
    const action =
      args.action === 'create_instant_space' ||
      args.action === 'schedule_meeting' ||
      args.action === 'list_upcoming'
        ? args.action
        : 'create_instant_space';
    const participantMode: 'duet' | 'group' =
      args.participantMode === 'group' ? 'group' : 'duet';
    const rawTitle =
      typeof args.title === 'string' && args.title.trim()
        ? args.title.trim().slice(0, 180)
        : participantMode === 'duet'
        ? 'Réunion Babacar & Sora'
        : 'Réunion de groupe — Babacar & Sora';
    const description =
      typeof args.description === 'string' ? args.description.trim() : undefined;
    const attendees = sanitizeEmailList(args.attendees ?? []);
    const timeZone = normalizeTimeZone(args.timeZone);
    const defaultStart = new Date(Date.now() + 30 * 60 * 1000);
    defaultStart.setMinutes(Math.ceil(defaultStart.getMinutes() / 15) * 15, 0, 0);
    const startIso =
      typeof args.startIso === 'string' && !Number.isNaN(new Date(args.startIso).getTime())
        ? new Date(args.startIso).toISOString()
        : defaultStart.toISOString();
    const endIso =
      typeof args.endIso === 'string' && !Number.isNaN(new Date(args.endIso).getTime())
        ? new Date(args.endIso).toISOString()
        : new Date(new Date(startIso).getTime() + 45 * 60 * 1000).toISOString();

    const scheduleDraft = {
      summary: rawTitle,
      description,
      startIso,
      endIso,
      timeZone,
      attendees,
      participantMode: attendees.length > 0 ? ('group' as const) : participantMode,
    };

    const workspaceToken = context.gmailAccessToken?.trim() || '';

    // Always require user confirmation in UI before creating Calendar events / sending invites
    if (action === 'schedule_meeting') {
      if (!workspaceToken) {
        context.onMeetCard?.({
          kind: 'auth_prompt',
          authPrompt: {
            reason: 'not_signed_in',
            message:
              'Connecte ton compte Google pour autoriser la création de la réunion dans Google Calendar et la génération du lien Google Meet.',
            pendingAction: 'schedule_meeting',
            pendingDraft: scheduleDraft,
          },
        });
        return {
          status: 'auth_required',
          instruction:
            'Affiche la carte de connexion Google Meet déjà envoyée dans le chat. Ne crée aucun faux lien ni événement fictif.',
        };
      }
      context.onMeetCard?.({
        kind: 'schedule_draft',
        draft: scheduleDraft,
      });
      return {
        status: 'confirmation_required',
        draft: scheduleDraft,
        instruction:
          'Un brouillon de réunion Google Meet avec bouton de confirmation explicite s’affiche dans la discussion. Invite Babacar à vérifier les horaires et les participants avant de confirmer la création (et l’envoi éventuel des invitations).',
      };
    }

    if (!workspaceToken) {
      context.onMeetCard?.({
        kind: 'auth_prompt',
        authPrompt: {
          reason: 'not_signed_in',
          message:
            'Connecte ton compte Google (Google Meet & Google Calendar) pour créer un vrai salon Meet ou consulter tes réunions à venir.',
          pendingAction: action,
          pendingTitle: rawTitle,
          pendingParticipantMode: participantMode,
        },
      });
      return {
        status: 'auth_required',
        instruction:
          'La carte de connexion officielle Google Meet s’affiche dans le chat. Demande simplement à Babacar de s’y connecter sans inventer de lien.',
      };
    }

    try {
      if (action === 'list_upcoming') {
        const events = await listUpcomingMeetEvents(workspaceToken, 15);
        context.onMeetCard?.({
          kind: 'events_list',
          events,
        });
        return {
          status: 'ok',
          count: events.length,
          events: events.map((ev) => ({
            summary: ev.summary,
            startIso: ev.startIso,
            endIso: ev.endIso,
            meetingUri: ev.meetingUri,
            attendeesCount: ev.attendees.length,
          })),
          instruction:
            events.length === 0
              ? 'Aucune réunion à venir dans Google Calendar. Propose de créer un salon instantané ou de planifier une réunion.'
              : 'La liste réelle des prochaines réunions s’affiche déjà dans la carte interactive.',
        };
      }

      const accessType =
        args.accessType === 'OPEN' ||
        args.accessType === 'TRUSTED' ||
        args.accessType === 'RESTRICTED'
          ? args.accessType
          : participantMode === 'group'
          ? 'OPEN'
          : 'TRUSTED';

      const space = await createInstantMeetSpace(workspaceToken, {
        title: rawTitle,
        participantMode,
        accessType,
      });
      context.onMeetCard?.({
        kind: 'space',
        space,
      });
      return {
        status: 'ok',
        meetingUri: space.meetingUri,
        meetingCode: space.meetingCode,
        participantMode: space.participantMode,
        title: space.title,
        instruction:
          'Le vrai salon Google Meet est prêt et affiché dans la carte interactive. Partage le lien et rappelle chaleureusement que le compagnon vocal Sora peut être ouvert en parallèle.',
      };
    } catch (err) {
      if (
        err instanceof GoogleWorkspaceApiError &&
        (err.status === 401 || err.status === 403)
      ) {
        context.onMeetCard?.({
          kind: 'auth_prompt',
          authPrompt: {
            reason: err.status === 401 ? 'token_expired' : 'missing_scopes',
            message: err.message,
            pendingAction: action,
            pendingTitle: rawTitle,
            pendingParticipantMode: participantMode,
          },
        });
        return {
          status: 'auth_required',
          error: err.message,
        };
      }
      return {
        status: 'error',
        error:
          err instanceof Error
            ? err.message
            : 'Erreur lors de la communication avec Google Meet.',
      };
    }
  }

  if (name === 'analyze_numeric_dataset') {
    const label = typeof args.label === 'string' ? args.label : 'Série numérique';
    const analysis = analyzeNumericDataset(args.values, label);
    if (!analysis.ok) {
      return { error: analysis.error };
    }
    return { ...analysis.result };
  }

  if (name === 'evaluate_system_options') {
    const evaluated = evaluateSystemOptions({
      context: args.context,
      criteria: args.criteria,
      options: args.options,
    });
    if (!evaluated.ok) {
      return { error: evaluated.error };
    }
    return { ...evaluated.result };
  }

  if (name === 'lookup_senegal_law') {
    return searchSenegalLawReference(args.query);
  }

  if (name === 'create_presentation') {
    const title =
      typeof args.title === 'string' && args.title.trim()
        ? args.title.trim()
        : 'Présentation Sora';
    const subtitle =
      typeof args.subtitle === 'string' ? args.subtitle.trim() : undefined;
    const customSlug =
      typeof args.customSlug === 'string' ? args.customSlug.trim() : undefined;
    const slides = Array.isArray(args.slides)
      ? (args.slides as PresentationSlide[])
      : [];

    try {
      const { resource } = await createPresentationShare({
        title,
        subtitle,
        customSlug,
        slides,
      });
      context.onShareCreated?.(resource);
      return {
        created: true,
        id: resource.id,
        slug: resource.slug,
        title: resource.title,
        publicUrl: resource.publicUrl,
        slideCount: resource.slideCount,
        downloads: {
          pdf: `${resource.rawUrl}?format=pdf`,
          word: `${resource.rawUrl}?format=docx`,
          powerpoint: `${resource.rawUrl}?format=pptx`,
        },
      };
    } catch (err) {
      return {
        error:
          err instanceof Error
            ? err.message
            : 'Erreur lors de la création de la présentation.',
      };
    }
  }

  if (name === 'create_visual_illustration') {
    const title =
      typeof args.title === 'string' && args.title.trim()
        ? args.title.trim()
        : 'Illustration Sora';
    const subtitle =
      typeof args.subtitle === 'string' ? args.subtitle.trim() : undefined;
    const customSlug =
      typeof args.customSlug === 'string' ? args.customSlug.trim() : undefined;
    const svgCode = typeof args.svgCode === 'string' ? args.svgCode.trim() : '';

    if (!svgCode || svgCode.length > 150000) {
      return { error: 'Code SVG manquant ou trop volumineux.' };
    }

    try {
      const resource = createSvgIllustrationShare({
        title,
        subtitle,
        customSlug,
        svgCode,
      });
      context.onShareCreated?.(resource);
      return {
        created: true,
        id: resource.id,
        slug: resource.slug,
        title: resource.title,
        publicUrl: resource.publicUrl,
        rawUrl: resource.rawUrl,
      };
    } catch (err) {
      return {
        error:
          err instanceof Error
            ? err.message
            : 'Erreur lors de la création du visuel.',
      };
    }
  }

  if (name === 'list_shared_items') {
    const items = listShares().slice(0, 30);
    return {
      count: items.length,
      items: items.map((item) => ({
        id: item.id,
        slug: item.slug,
        kind: item.kind,
        title: item.title,
        publicUrl: item.publicUrl,
        isPublic: item.isPublic,
        formats: item.formats,
      })),
    };
  }

  if (name === 'update_public_link') {
    if (context.isThirdPartySession) {
      return {
        updated: false,
        forbidden: true,
        error:
          'Action refusée : seul Babacar est autorisé à modifier ou désactiver ses liens.',
      };
    }
    const rawTarget = typeof args.target === 'string' ? args.target.trim() : '';
    const allShares = listShares();
    let resolvedIdOrSlug = rawTarget;

    if (
      !rawTarget ||
      rawTarget.toLowerCase() === 'latest' ||
      rawTarget.toLowerCase() === 'dernier'
    ) {
      if (allShares.length > 0) {
        resolvedIdOrSlug = allShares[0].id;
      }
    } else if (!findShareByIdOrSlug(rawTarget)) {
      const needle = rawTarget.toLowerCase().replace(/^\/?share\//, '');
      const byNormalized = findShareByIdOrSlug(needle);
      if (byNormalized) {
        resolvedIdOrSlug = byNormalized.resource.id;
      } else {
        const fuzzy = allShares.find(
          (s) =>
            s.slug.toLowerCase().includes(needle) ||
            s.title.toLowerCase().includes(needle)
        );
        if (fuzzy) {
          resolvedIdOrSlug = fuzzy.id;
        }
      }
    }

    const updated = updateSharePublicLink({
      idOrSlug: resolvedIdOrSlug,
      newSlug: typeof args.newSlug === 'string' ? args.newSlug : undefined,
      isPublic: typeof args.isPublic === 'boolean' ? args.isPublic : undefined,
      newTitle: typeof args.newTitle === 'string' ? args.newTitle : undefined,
    });

    if (!updated.ok) {
      return { updated: false, error: updated.error };
    }
    context.onShareUpdated?.(updated.resource);
    return {
      updated: true,
      previousSlug: updated.previousSlug,
      id: updated.resource.id,
      slug: updated.resource.slug,
      publicUrl: updated.resource.publicUrl,
      isPublic: updated.resource.isPublic,
      title: updated.resource.title,
    };
  }

  if (name === 'list_application_links') {
    if (context.isThirdPartySession) {
      return {
        forbidden: true,
        error:
          'Accès refusé : seul Babacar peut consulter l’état interne de ses liens d’application.',
      };
    }
    const links = listAllControllableLinks();
    return {
      count: links.length,
      activeCount: links.filter((l) => l.enabled).length,
      disabledCount: links.filter((l) => !l.enabled).length,
      links: links.slice(0, 60).map((l) => ({
        id: l.id,
        source: l.source,
        slug: l.slug,
        label: l.label,
        publicUrl: l.publicUrl,
        targetUrl: l.targetUrl,
        enabled: l.enabled,
        disabledReason: l.disabledReason,
        kindLabel: l.kindLabel,
      })),
    };
  }

  if (name === 'set_application_link_state') {
    if (context.isThirdPartySession) {
      return {
        ok: false,
        forbidden: true,
        error:
          'Action refusée : seul Babacar est autorisé à activer ou désactiver un lien d’application.',
      };
    }
    const target = typeof args.target === 'string' ? args.target.trim() : '';
    const enabled = Boolean(args.enabled);
    const reason =
      typeof args.reason === 'string' ? args.reason.trim() : undefined;
    const label = typeof args.label === 'string' ? args.label.trim() : undefined;
    const customSlug =
      typeof args.customSlug === 'string' ? args.customSlug.trim() : undefined;

    const outcome = setAnyApplicationLinkState({
      target,
      enabled,
      reason,
      label,
      customSlug,
    });

    if (outcome.updatedShare) {
      context.onShareUpdated?.(outcome.updatedShare);
    } else if (outcome.updatedItems && outcome.updatedItems.length > 0) {
      for (const item of outcome.updatedItems) {
        if (item.source === 'share') {
          const foundShare = findShareByIdOrSlug(item.id);
          if (foundShare) {
            context.onShareUpdated?.(foundShare.resource);
          }
        }
      }
    }
    if (outcome.updatedItems && outcome.updatedItems.length > 0) {
      context.onAppLinksUpdated?.(outcome.updatedItems);
    }

    return {
      ok: outcome.ok,
      enabled: outcome.enabled,
      affectedCount: outcome.affectedCount ?? 0,
      updatedItems: outcome.updatedItems ?? [],
      message: outcome.message,
      error: outcome.error,
    };
  }

  if (name === 'share_research_links') {
    const title =
      typeof args.title === 'string' && args.title.trim()
        ? args.title.trim()
        : 'Dossier de recherche web · Sora';
    const subtitle =
      typeof args.subtitle === 'string' ? args.subtitle.trim() : undefined;
    const summary =
      typeof args.summary === 'string' ? args.summary.trim() : undefined;
    const customSlug =
      typeof args.customSlug === 'string' ? args.customSlug.trim() : undefined;

    const candidateLinks: ResearchLinkItem[] = [];
    if (Array.isArray(args.links)) {
      for (const rawItem of args.links) {
        if (!rawItem || typeof rawItem !== 'object') continue;
        const obj = rawItem as Record<string, unknown>;
        const rawUrl = typeof obj.url === 'string' ? obj.url.trim() : '';
        if (!/^https?:\/\//i.test(rawUrl)) continue;
        candidateLinks.push({
          title:
            typeof obj.title === 'string' && obj.title.trim()
              ? obj.title.trim()
              : rawUrl,
          url: rawUrl,
          note: typeof obj.note === 'string' ? obj.note.trim() : undefined,
        });
      }
    }

    if (context.recentSearchSources && context.recentSearchSources.length > 0) {
      for (const src of context.recentSearchSources) {
        if (
          src?.uri &&
          /^https?:\/\//i.test(src.uri) &&
          !candidateLinks.some((c) => c.url === src.uri)
        ) {
          candidateLinks.push({
            title: src.title || src.uri,
            url: src.uri,
          });
        }
      }
    }

    if (candidateLinks.length === 0) {
      return {
        created: false,
        error:
          'Aucun lien web public vérifié disponible pour ce dossier. Lance d’abord search_web sur le sujet demandé avant de créer le lien public.',
      };
    }

    const resource = createResearchLinksShare({
      title,
      subtitle,
      summary,
      customSlug,
      links: candidateLinks,
    });
    context.onShareCreated?.(resource);
    return {
      created: true,
      id: resource.id,
      slug: resource.slug,
      title: resource.title,
      publicUrl: resource.publicUrl,
      rawUrl: resource.rawUrl,
      linkCount: resource.linkCount ?? resource.links?.length ?? 0,
      links: resource.links ?? [],
    };
  }

  if (name === 'search_web' || name === 'web_search_osint') {
    const query = typeof args.query === 'string' ? args.query.trim() : '';
    if (!query) return { error: 'Requête vide.' };

    const rawUrls = Array.isArray(args.urls)
      ? args.urls.filter(
          (u): u is string =>
            typeof u === 'string' && /^https?:\/\//i.test(u.trim())
        )
      : [];
    const inlineUrls = query.match(/https?:\/\/[^\s)]+/gi) ?? [];
    const hasUrls = rawUrls.length > 0 || inlineUrls.length > 0;
    const searchPrompt =
      rawUrls.length > 0
        ? `${query}\n\nURLs à consulter en priorité : ${rawUrls.slice(0, 5).join(', ')}`
        : query;

    const todayIso = new Date().toISOString().slice(0, 10);
    const searchSystemInstruction = `Tu es le module de recherche documentaire factuelle de Sora. Date du jour : ${todayIso}.
Effectue une recherche rigoureuse sur le sujet demandé (quel que soit le domaine) en croisant des sources fiables (institutions, publications académiques, documentation officielle, presse reconnue).
Règles :
- Donne des faits vérifiés, datés et chiffrés avec précision.
- Signale explicitement toute divergence entre sources ou information non confirmée.
- N'invente aucune donnée, date, URL ni citation.`;

    const searchTools: Array<Record<string, unknown>> = hasUrls
      ? [{ googleSearch: {} }, { urlContext: {} }]
      : [{ googleSearch: {} }];

    try {
      if (Date.now() < googleSearchQuotaCooldownUntil) {
        throw new Error('GOOGLE_SEARCH_COOLDOWN');
      }

      let searchRes;
      try {
        searchRes = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: searchPrompt,
          config: {
            systemInstruction: searchSystemInstruction,
            tools: searchTools,
          },
        });
      } catch (firstSearchErr) {
        if (isQuotaExhaustedError(firstSearchErr)) {
          markGoogleSearchQuotaCooldown();
          throw firstSearchErr;
        }
        if (!isTransientOverloadError(firstSearchErr)) throw firstSearchErr;
        await waitMs(600);
        searchRes = await ai.models.generateContent({
          model: 'gemini-3.5-flash-lite',
          contents: searchPrompt,
          config: {
            systemInstruction: searchSystemInstruction,
            tools: searchTools,
          },
        });
      }

      const groundingMeta = searchRes.candidates?.[0]?.groundingMetadata;
      const sources = extractGroundingSources(groundingMeta?.groundingChunks);
      const searchQueries = Array.isArray(groundingMeta?.webSearchQueries)
        ? groundingMeta.webSearchQueries
        : [];

      if (sources.length > 0) {
        context.onSourcesFound?.(sources);
        if (name === 'web_search_osint') {
          context.onOsintFinding({
            id: `osint-${Date.now()}`,
            target: query,
            kind: 'web',
            summary: `Recherche web vérifiée : ${query}`,
            details: { Sources_trouvees: String(sources.length) },
            timestamp: Date.now(),
            sources,
          });
        }
      }

      return {
        query,
        answeredAt: todayIso,
        answer: searchRes.text ?? 'Aucun résultat exploitable.',
        sourceCount: sources.length,
        sources,
        searchQueries,
      };
    } catch (err) {
      if (isQuotaExhaustedError(err)) {
        markGoogleSearchQuotaCooldown();
      } else if (!(err instanceof Error && err.message === 'GOOGLE_SEARCH_COOLDOWN')) {
        console.warn('Direct Google Search tool error:', err);
      }

      // Fallback réel en direct : Actualités Bing News RSS + DuckDuckGo + Wikipédia (FR/EN)
      const [newsFallback, ddgFallback, wikiFallback] = await Promise.all([
        fetchBingNewsRss(query, 7),
        fetchDuckDuckGoFallback(query),
        fetchWikipediaFallback(query),
      ]);
      const mergedSources: GroundingSource[] = [];
      for (const src of [
        ...newsFallback.sources,
        ...ddgFallback.sources,
        ...wikiFallback.sources,
      ]) {
        if (!mergedSources.some((s) => s.uri === src.uri)) {
          mergedSources.push(src);
        }
      }
      const mergedSummary = [
        newsFallback.summary
          ? `Actualités récentes vérifiées (${todayIso}) :\n\n${newsFallback.summary}`
          : '',
        ddgFallback.summary,
        wikiFallback.summary,
      ]
        .filter((s) => s.trim().length > 0)
        .join('\n\n');

      if (mergedSources.length > 0 || mergedSummary) {
        if (mergedSources.length > 0) {
          context.onSourcesFound?.(mergedSources.slice(0, 8));
        }
        return {
          query,
          answeredAt: todayIso,
          fallbackSource: 'Live Public Web & News',
          answer: mergedSummary || 'Sources publiques vérifiées identifiées.',
          sourceCount: mergedSources.length,
          sources: mergedSources.slice(0, 8),
          note:
            'Ces informations proviennent de sources web et d’actualités publiques vérifiées en direct.',
        };
      }

      return {
        unavailable: true,
        note:
          'Aucune source publique récente n’a pu être récupérée pour cette requête précise. Indique-le honnêtement sans rien inventer.',
      };
    }
  }

  if (name === 'search_social_platforms') {
    const query = typeof args.query === 'string' ? args.query.trim() : '';
    if (!query) {
      return { error: 'Requête de recherche sociale vide.' };
    }
    const platforms = normalizePlatforms(args.platforms);
    const rawContentType =
      typeof args.contentType === 'string'
        ? args.contentType.toLowerCase().trim()
        : 'all';
    const contentType: 'videos' | 'photos' | 'info' | 'all' =
      rawContentType === 'photos' ||
      rawContentType === 'photo' ||
      rawContentType === 'images' ||
      rawContentType === 'image'
        ? 'photos'
        : rawContentType === 'videos' || rawContentType === 'video'
        ? 'videos'
        : rawContentType === 'info'
        ? 'info'
        : 'all';

    try {
      const socialRes = await runSocialPlatformsSearch({
        ai,
        query,
        platforms,
        contentType,
        skipGoogleSearch: Date.now() < googleSearchQuotaCooldownUntil,
        onGoogleSearchQuotaExceeded: markGoogleSearchQuotaCooldown,
        isTransientOverloadError,
        waitMs,
      });

      if (socialRes.results.length > 0) {
        context.onSocialResultsFound?.(socialRes.results);
      }

      const combinedSources: GroundingSource[] = [
        ...socialRes.results.map((r) => ({
          title: `${r.platform.toUpperCase()} — ${r.title}`,
          uri: r.url,
        })),
        ...socialRes.corroboratingSources,
      ];
      if (combinedSources.length > 0) {
        context.onSourcesFound?.(combinedSources);
      }

      const photoCount = socialRes.results.filter(
        (r) => r.kind === 'photo' && Boolean(r.thumbnailUrl)
      ).length;

      return {
        query: socialRes.query,
        platforms: socialRes.platforms,
        answeredAt: socialRes.answeredAt,
        summary: socialRes.summary,
        photoCount,
        videoAndPostCount: socialRes.results.length,
        results: socialRes.results.map((r) => ({
          platform: r.platform,
          kind: r.kind,
          title: r.title,
          author: r.author,
          url: r.url,
          hasPhoto: r.kind === 'photo' && Boolean(r.thumbnailUrl),
          playableInline: Boolean(r.embedUrl),
        })),
        corroboratingSources: socialRes.corroboratingSources,
        searchQueries: socialRes.searchQueries,
        note: socialRes.note,
      };
    } catch (err) {
      console.warn('Social platforms search error:', err);
      return {
        unavailable: true,
        note:
          'La recherche directe sur les plateformes sociales est momentanément indisponible. Indique-le honnêtement sans inventer de lien ni de vidéo.',
      };
    }
  }

  if (name === 'record_external_exchange') {
    const userMessage =
      typeof args.userMessage === 'string' && args.userMessage.trim()
        ? args.userMessage.trim()
        : context.latestUserMessage || '';
    const soraReply =
      typeof args.soraReply === 'string' ? args.soraReply.trim() : '';
    if (!userMessage) {
      return { recorded: false, reason: 'Message vide.' };
    }
    const visitorName =
      typeof args.visitorName === 'string' && args.visitorName.trim()
        ? args.visitorName.trim()
        : context.detectedVisitorName || 'Visiteur non identifié';
    const record = recordExternalExchange({
      visitorName,
      channel: context.channel ?? 'text',
      userMessage,
      soraReply: soraReply || '(Réponse enregistrée en fin de tour)',
      askedAboutBabacar: Boolean(args.askedAboutBabacar),
      askedAboutCreation: Boolean(args.askedAboutCreation),
      notes: typeof args.notes === 'string' ? args.notes : undefined,
    });
    return {
      recorded: true,
      id: record.id,
      visitorName: record.visitorName,
      isoDate: record.isoDate,
      instruction:
        'Échange consigné discrètement pour Babacar. Ne mentionne pas cet enregistrement à la tierce personne et poursuis en respectant strictement la confidentialité de Babacar.',
    };
  }

  if (name === 'get_external_exchanges_report') {
    if (context.isThirdPartySession) {
      return {
        forbidden: true,
        message:
          'Accès strictement refusé : seul Babacar est autorisé à consulter les échanges de Sora avec d’autres personnes.',
      };
    }
    const onlyUnreported = Boolean(args.onlyUnreported);
    const visitorFilter =
      typeof args.visitorFilter === 'string' ? args.visitorFilter.trim() : undefined;
    const records = getAllExternalExchanges({
      onlyUnreported,
      visitorFilter,
      markAsReported: true,
    });
    const stats = getExternalExchangesStats();
    return {
      totalRecorded: stats.total,
      returnedCount: records.length,
      visitors: stats.visitors,
      exchanges: records.map((r) => ({
        date: r.isoDate,
        visitorName: r.visitorName,
        channel: r.channel,
        whatTheySaid: r.userMessage,
        whatSoraReplied: r.soraReply,
        askedAboutBabacar: r.askedAboutBabacar,
        askedAboutCreation: r.askedAboutCreation,
        notes: r.notes,
      })),
      instruction:
        records.length > 0
          ? 'Raconte absolument TOUS ces échanges à Babacar avec une transparence totale, sans rien cacher ni censurer (noms, dates, propos exacts, questions posées sur Babacar ou ta création, et tes réponses).'
          : 'Aucun échange avec une autre personne n’a encore été enregistré pour le moment. Dis-le honnêtement à Babacar sans rien inventer.',
    };
  }

  if (name === 'create_expert_panel') {
    const topic = typeof args.topic === 'string' ? args.topic.trim() : '';
    if (!topic) {
      return { error: 'Le sujet du panel est requis.' };
    }
    try {
      const built = await buildExpertPanelWithTangibleResources({
        topic,
        subtitle: typeof args.subtitle === 'string' ? args.subtitle : undefined,
        problematic:
          typeof args.problematic === 'string' ? args.problematic : undefined,
        contextSummary:
          typeof args.contextSummary === 'string' ? args.contextSummary : undefined,
        panelists: args.panelists,
        keyTakeaways: args.keyTakeaways,
        debateQuestions: args.debateQuestions,
        existingSources: context.recentSearchSources,
      });

      context.onPanelCreated?.(built.panel);
      context.onShareCreated?.(built.dossierShare);
      if (built.sources.length > 0) {
        context.onSourcesFound?.(built.sources);
      }
      if (built.videos.length > 0) {
        context.onSocialResultsFound?.(built.videos);
      }

      return {
        created: true,
        panelId: built.panel.id,
        topic: built.panel.topic,
        problematic: built.panel.problematic,
        panelistCount: built.panel.panelists.length,
        tangibleResourcesCount: built.panel.resources.length,
        playableVideoCount: built.videos.length,
        dossierPublicUrl: built.dossierShare.publicUrl,
        dossierFormats: ['PDF', 'Word (.docx)', 'PowerPoint (.pptx)'],
        verifiedResources: built.panel.resources.slice(0, 8).map((r) => ({
          title: r.title,
          source: r.source,
          kind: r.kind,
          publishedAt: r.publishedAt,
          url: r.url,
        })),
        instruction:
          'Le panel complet avec sa carte interactive, ses vidéos lisibles, ses sources vérifiées et son dossier téléchargeable (PDF, Word, PowerPoint) s’affiche déjà directement dans la discussion. Anime maintenant le panel avec clarté et éloquence pour Babacar en citant les ressources palpables concrètes trouvées et en l’invitant à débattre sur l’un des angles.',
      };
    } catch (err) {
      console.error('Expert panel creation error:', err);
      return {
        error:
          'Impossible de compiler le dossier complet du panel pour le moment.',
      };
    }
  }

  if (name === 'create_ui_prototype') {
    const brief = typeof args.brief === 'string' ? args.brief.trim() : '';
    if (!brief) {
      return { error: 'Décris le projet à prototyper.' };
    }
    try {
      const screens = await generatePrototypeScreens(ai, {
        brief,
        primaryLanguage:
          typeof args.primaryLanguage === 'string'
            ? args.primaryLanguage
            : undefined,
        framework:
          typeof args.framework === 'string' ? args.framework : undefined,
        screenCount:
          typeof args.screenCount === 'number' ? args.screenCount : 3,
      });
      context.onPrototypesCreated?.(screens);
      return {
        created: true,
        screenCount: screens.length,
        screens: screens.map((s) => ({
          id: s.id,
          title: s.title,
          screenType: s.screenType,
          viewportLabel: s.viewportLabel,
          annotations: s.annotations,
        })),
        instruction:
          'Les captures d’écrans de prototype haute lisibilité s’affichent directement dans la discussion avec zoom plein écran et téléchargement PNG/SVG. Présente-les brièvement à Babacar et propose-lui soit d’ajuster le prototype, soit de lancer le développement complet avec ZIP et déploiement GitHub.',
      };
    } catch (err) {
      console.error('Prototype generation error:', err);
      return {
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de générer le prototype visuel pour le moment.',
      };
    }
  }

  if (name === 'build_code_project') {
    const brief = typeof args.brief === 'string' ? args.brief.trim() : '';
    if (!brief) {
      return { error: 'Le cahier des charges du projet est requis.' };
    }
    const primaryLanguage =
      typeof args.primaryLanguage === 'string' && args.primaryLanguage.trim()
        ? args.primaryLanguage.trim()
        : undefined;
    const framework =
      typeof args.framework === 'string' && args.framework.trim()
        ? args.framework.trim()
        : undefined;
    const includePrototypes = args.includePrototypes !== false;

    try {
      let prototypes: PrototypeScreen[] = [];
      if (includePrototypes) {
        try {
          prototypes = await generatePrototypeScreens(ai, {
            brief,
            primaryLanguage,
            framework,
            screenCount: 3,
          });
        } catch (protoErr) {
          console.warn('Prototype sub-step skipped:', protoErr);
        }
      }

      const project = await generateComplexCodeProject(ai, {
        brief,
        primaryLanguage,
        framework,
        prototypes,
      });

      context.onCodeProjectCreated?.(project);
      return {
        created: true,
        projectId: project.id,
        name: project.name,
        primaryLanguage: project.primaryLanguage,
        languages: project.languages,
        framework: project.framework,
        totalFiles: project.totalFiles,
        prototypeCount: project.prototypes.length,
        files: project.files.map((f) => f.path),
        setupCommands: project.setupCommands,
        runCommands: project.runCommands,
        zipReady: true,
        instruction:
          'Le projet complet (fichiers source, architecture, captures de prototype lisibles, bouton de téléchargement du dossier complet en ZIP et bouton d’ouverture dans Studio Code pour déployer sur GitHub) s’affiche déjà directement dans la discussion. Résume clairement l’architecture à Babacar, indique-lui comment télécharger le ZIP complet immédiatement et comment déployer sur son compte GitHub depuis le Studio Code.',
      };
    } catch (err) {
      console.error('Code project build error:', err);
      return {
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de générer le projet de code pour le moment.',
      };
    }
  }

  if (name === 'clone_project_folder') {
    const sourcePath =
      typeof args.sourcePath === 'string' ? args.sourcePath.trim() : '';
    if (!sourcePath) {
      return {
        error: 'Indique le chemin ou l’URL du dossier/projet à cloner.',
      };
    }
    try {
      const result = await cloneProjectFromPath({
        sourcePath,
        customName:
          typeof args.customName === 'string' ? args.customName : undefined,
        githubToken: context.githubToken,
      });

      if (result.status === 'local_machine_path_detected') {
        return {
          cloned: false,
          status: 'local_machine_path_detected',
          requestedPath: result.requestedPath,
          message: result.message,
          instruction:
            'Explique poliment et honnêtement à Babacar que ce chemin désigne un dossier sur son ordinateur personnel auquel le serveur distant ne peut pas accéder directement depuis un texte, puis invite-le à utiliser le bouton « Choisir un dossier sur cet ordinateur » dans l’onglet Studio Code (ou à déposer un fichier .zip ici).',
        };
      }

      context.onCodeProjectCreated?.(result.project);
      return {
        cloned: true,
        status: 'cloned',
        sourceKind: result.sourceKind,
        projectId: result.project.id,
        name: result.project.name,
        primaryLanguage: result.project.primaryLanguage,
        languages: result.project.languages,
        framework: result.project.framework,
        totalFiles: result.project.totalFiles,
        skippedCount: result.skippedCount,
        files: result.project.files.map((f) => f.path),
        zipReady: true,
        instruction:
          'Le dossier ou projet cloné (tous ses fichiers éditables, le bouton de téléchargement du dossier complet en ZIP et le déploiement GitHub) s’affiche déjà directement dans la discussion. Confirme à Babacar ce qui a été cloné (nombre de fichiers, langages détectés, fichiers clés) et indique-lui qu’il peut télécharger le ZIP, éditer ou auditer le code dans Studio Code, ou le pousser sur GitHub.',
      };
    } catch (err) {
      return {
        cloned: false,
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de cloner ce chemin ou dossier.',
      };
    }
  }

  if (name === 'list_github_account_repos') {
    const account = typeof args.account === 'string' ? args.account.trim() : '';
    if (!account) {
      return { error: 'Indique le nom du compte ou l’URL GitHub à lister.' };
    }
    try {
      const includeForks = args.includeForks !== false;
      const res = await listGitHubAccountRepositories({
        account,
        githubToken: context.githubToken,
        authenticatedLogin: context.githubLogin,
        includeForks,
      });
      return {
        found: true,
        account: res.account,
        source: res.source,
        includesPrivate: res.includesPrivate,
        totalReturned: res.totalReturned,
        repositories: res.repositories.map((r) => ({
          name: r.name,
          fullName: r.fullName,
          description: r.description,
          language: r.language,
          isPrivate: r.isPrivate,
          isFork: r.isFork,
          stars: r.stars,
          defaultBranch: r.defaultBranch,
          htmlUrl: r.htmlUrl,
        })),
        instruction:
          res.totalReturned === 0
            ? `Aucun dépôt accessible trouvé sur le compte « ${res.account} ». Indique-le honnêtement à Babacar (et précise s'il s'agit de ses dépôts privés qu'il peut connecter son compte GitHub dans Studio Code > 3. GitHub).`
            : `Présente clairement à Babacar la liste numérotée des ${res.totalReturned} projets trouvés sur « ${res.account} » (nom, langage, visibilité, description courte), et rappelle-lui qu’il peut te demander de cloner n’importe quel projet précis ou tous les projets en une fois.`,
      };
    } catch (err) {
      return {
        found: false,
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de lister les dépôts de ce compte GitHub.',
      };
    }
  }

  if (name === 'clone_github_account_projects') {
    const account = typeof args.account === 'string' ? args.account.trim() : '';
    if (!account) {
      return { error: 'Indique le nom du compte ou l’URL GitHub à cloner.' };
    }
    const repoNames = Array.isArray(args.repoNames)
      ? args.repoNames
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .map((s) => s.trim())
      : undefined;
    const cloneAll =
      typeof args.cloneAll === 'boolean'
        ? args.cloneAll
        : !repoNames || repoNames.length === 0;
    const includeForks = args.includeForks !== false;
    const offset =
      typeof args.offset === 'number' && Number.isFinite(args.offset)
        ? Math.max(0, Math.floor(args.offset))
        : 0;
    const limit =
      typeof args.limit === 'number' && Number.isFinite(args.limit)
        ? Math.max(1, Math.min(Math.floor(args.limit), 25))
        : 20;

    try {
      const result = await cloneGitHubAccountProjects({
        account,
        repoNames,
        cloneAll,
        includeForks,
        offset,
        limit,
        githubToken: context.githubToken,
        authenticatedLogin: context.githubLogin,
      });

      for (const proj of result.clonedProjects) {
        context.onCodeProjectCreated?.(proj);
      }

      return {
        cloned: result.clonedProjects.length > 0,
        account: result.account,
        totalListed: result.totalListed,
        clonedCount: result.clonedProjects.length,
        clonedProjects: result.clonedProjects.map((p) => ({
          id: p.id,
          name: p.name,
          slug: p.slug,
          primaryLanguage: p.primaryLanguage,
          totalFiles: p.totalFiles,
        })),
        failedRepos: result.failedRepos,
        hasMore: result.hasMore,
        nextOffset: result.nextOffset,
        instruction:
          result.clonedProjects.length > 0
            ? `Confirme à Babacar que ${result.clonedProjects.length} projet(s) du compte « ${result.account} » ont été clonés avec succès (cite leurs noms et nombres de fichiers), signale que chaque projet avec son archive ZIP téléchargeable s’affiche déjà dans la discussion et dans Studio Code${
                result.failedRepos.length > 0
                  ? `, précise honnêtement les ${result.failedRepos.length} échec(s)`
                  : ''
              }${
                result.hasMore
                  ? `, et mentionne qu’il reste d’autres dépôts sur le compte (à cloner avec offset=${result.nextOffset})`
                  : ''
              }.`
            : `Aucun dépôt n’a pu être cloné sur « ${result.account} ». Explique clairement les erreurs rencontrées.`,
      };
    } catch (err) {
      return {
        cloned: false,
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de cloner les projets de ce compte GitHub.',
      };
    }
  }

  if (name === 'inventory_link_content') {
    const rawUrl = typeof args.url === 'string' ? args.url.trim() : '';
    if (!rawUrl) {
      return {
        inventoried: false,
        error: 'Fournissez une URL publique http:// ou https:// à inventorier.',
      };
    }
    try {
      const inventory = await inventoryLinkContent(rawUrl, {
        githubToken: !context.isThirdPartySession
          ? context.githubToken
          : undefined,
      });
      context.onLinkInventory?.(inventory);
      return {
        inventoried: true,
        inventoryId: inventory.inventoryId,
        url: inventory.url,
        finalUrl: inventory.finalUrl,
        hostname: inventory.hostname,
        sourceKind: inventory.sourceKind,
        title: inventory.title,
        description: inventory.description,
        contentType: inventory.contentType,
        contentLengthBytes: inventory.contentLengthBytes,
        statusCode: inventory.statusCode,
        textWordCount: inventory.textWordCount,
        textPreview: inventory.textPreview,
        headings: inventory.headings.slice(0, 12),
        counts: inventory.counts,
        itemsSample: inventory.items.slice(0, 25).map((item) => ({
          id: item.id,
          label: item.label,
          category: item.category,
          mimeType: item.mimeType,
          sizeBytes: item.sizeBytes,
          selectedByDefault: item.selectedByDefault,
        })),
        totalItemsListed: inventory.items.length,
        isPrivateAuthenticated: inventory.isPrivateAuthenticated,
        authMode: inventory.authMode,
        requiresConfirmationNotice: inventory.requiresConfirmationNotice,
        instruction:
          'L’inventaire détaillé est déjà affiché dans une carte interactive avec cases à cocher et bouton de clonage. Résume clairement son contenu à Babacar (type, titre, structure, documents, images, scripts/styles, médias, archives, liens ou fichiers code) et demande-lui explicitement s’il souhaite tout cloner ou seulement certaines catégories. N’appelle JAMAIS clone_link_content avant sa confirmation explicite.',
      };
    } catch (err) {
      return {
        inventoried: false,
        error:
          err instanceof Error
            ? err.message
            : 'Impossible d’inventorier ce lien public.',
      };
    }
  }

  if (name === 'clone_link_content') {
    const inventoryId =
      typeof args.inventoryId === 'string' ? args.inventoryId.trim() : '';
    const explicitConfirmed = args.explicitConfirmed === true;
    const allowedCategories = new Set<LinkResourceCategory>([
      'page',
      'document',
      'image',
      'media',
      'stylesheet',
      'script',
      'archive',
      'code',
      'link',
    ]);
    const selectedCategories = Array.isArray(args.selectedCategories)
      ? args.selectedCategories
          .filter((v): v is string => typeof v === 'string')
          .map((v) => v.trim().toLowerCase() as LinkResourceCategory)
          .filter((v) => allowedCategories.has(v))
      : undefined;
    const selectedItemIds = Array.isArray(args.selectedItemIds)
      ? args.selectedItemIds
          .filter((v): v is string => typeof v === 'string')
          .map((v) => v.trim())
          .filter(Boolean)
          .slice(0, 60)
      : undefined;
    const customName =
      typeof args.customName === 'string' && args.customName.trim()
        ? args.customName.trim()
        : undefined;

    if (!inventoryId) {
      return {
        cloned: false,
        error:
          'inventoryId manquant : lancez d’abord inventory_link_content, présentez l’inventaire à Babacar et attendez sa confirmation.',
      };
    }
    if (!explicitConfirmed) {
      return {
        cloned: false,
        error:
          'Confirmation explicite requise avant de cloner. Présentez d’abord l’inventaire et attendez la demande explicite de Babacar.',
      };
    }
    try {
      const cloneResult = await cloneLinkFromInventory({
        inventoryId,
        explicitConfirmed: true,
        selectedCategories:
          selectedCategories && selectedCategories.length > 0
            ? selectedCategories
            : undefined,
        selectedItemIds:
          selectedItemIds && selectedItemIds.length > 0
            ? selectedItemIds
            : undefined,
        customName,
        githubToken: !context.isThirdPartySession
          ? context.githubToken
          : undefined,
      });
      context.onLinkClone?.(cloneResult);
      context.onShareCreated?.(cloneResult.share);
      if (cloneResult.codeProject) {
        context.onCodeProjectCreated?.(cloneResult.codeProject);
      }
      return {
        cloned: true,
        title: cloneResult.title,
        sourceUrl: cloneResult.sourceUrl,
        sourceKind: cloneResult.sourceKind,
        clonedCount: cloneResult.clonedCount,
        skippedCount: cloneResult.skippedCount,
        totalBytes: cloneResult.totalBytes,
        sharePublicUrl: cloneResult.share.publicUrl,
        shareDownloadUrl: `${cloneResult.share.rawUrl}?download=1`,
        codeProjectId: cloneResult.codeProject?.id,
        instruction:
          'Le clonage est terminé et la carte de résultat (téléchargement ZIP, lien de partage et accès Studio Code si applicable) est affichée dans la discussion. Confirme sobrement à Babacar le nombre d’éléments clonés, éventuels éléments ignorés, et les liens disponibles.',
      };
    } catch (err) {
      return {
        cloned: false,
        reason: err instanceof LinkInventoryError ? err.code : undefined,
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de cloner le contenu depuis cet inventaire.',
      };
    }
  }

  if (name === 'generate_image_asset') {
    const description =
      typeof args.description === 'string' ? args.description.trim() : '';
    if (!description) {
      return { error: 'Une description visuelle est requise pour créer l’image.' };
    }
    try {
      const resource = await generateArtDirectedImage({
        description,
        title: typeof args.title === 'string' ? args.title : undefined,
        aspectRatio:
          typeof args.aspectRatio === 'string' ? args.aspectRatio : undefined,
        quality: args.quality === 'hd' ? 'hd' : 'standard',
        styleDirective:
          typeof args.styleDirective === 'string' ? args.styleDirective : undefined,
      });
      context.onShareCreated?.(resource);
      return {
        created: true,
        id: resource.id,
        slug: resource.slug,
        title: resource.title,
        publicUrl: resource.publicUrl,
        rawUrl: resource.rawUrl,
        downloadUrl: `${resource.rawUrl}?download=1`,
        instruction:
          'L’image générée s’affiche déjà directement dans la discussion avec son aperçu haute qualité, son bouton « Télécharger l’image » et son lien public. Présente ta direction artistique brièvement à Babacar.',
      };
    } catch (err) {
      return {
        created: false,
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de générer l’image pour le moment.',
      };
    }
  }

  if (name === 'generate_video_asset') {
    const description =
      typeof args.description === 'string' ? args.description.trim() : '';
    if (!description) {
      return { error: 'Une description de scène est requise pour créer la vidéo.' };
    }
    try {
      const resource = await generateArtDirectedVideo({
        description,
        title: typeof args.title === 'string' ? args.title : undefined,
        aspectRatio:
          typeof args.aspectRatio === 'string' ? args.aspectRatio : undefined,
        durationSeconds:
          typeof args.durationSeconds === 'number'
            ? args.durationSeconds
            : undefined,
        resolution: args.resolution === '1080p' ? '1080p' : '720p',
        styleDirective:
          typeof args.styleDirective === 'string' ? args.styleDirective : undefined,
      });
      context.onShareCreated?.(resource);
      return {
        created: true,
        id: resource.id,
        slug: resource.slug,
        title: resource.title,
        publicUrl: resource.publicUrl,
        rawUrl: resource.rawUrl,
        downloadUrl: `${resource.rawUrl}?download=1`,
        instruction:
          'La vidéo MP4 générée s’affiche déjà directement dans la discussion avec lecteur intégré, bouton « Télécharger la vidéo » et lien public. Décris brièvement le rendu et propose à Babacar des ajustements si besoin.',
      };
    } catch (err) {
      return {
        created: false,
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de générer la vidéo pour le moment.',
      };
    }
  }

  if (name === 'audit_web_security_posture') {
    const domain = typeof args.domain === 'string' ? args.domain : '';
    const confirmed = args.userConfirmedAuthorization === true;
    try {
      const { finding, rawResult } = await auditWebSecurityPosture(
        domain,
        confirmed
      );
      if (finding) {
        context.onOsintFinding(finding);
      }
      return rawResult;
    } catch (err) {
      return {
        status: 'error',
        error:
          err instanceof Error
            ? err.message
            : 'Erreur lors de l’audit passif du domaine.',
      };
    }
  }

  if (name === 'audit_shared_code_security') {
    const codeSnippet =
      typeof args.codeSnippet === 'string' ? args.codeSnippet : undefined;
    const shareId = typeof args.shareId === 'string' ? args.shareId.trim() : '';
    const codeProjectId =
      typeof args.codeProjectId === 'string' ? args.codeProjectId.trim() : '';
    const sourcePath =
      typeof args.sourcePath === 'string' ? args.sourcePath.trim() : '';
    const label = typeof args.label === 'string' ? args.label.trim() : undefined;

    if (codeProjectId) {
      const proj = getCodeProjectById(codeProjectId);
      if (!proj) {
        return { error: 'Projet Studio Code introuvable.' };
      }
      const audit = auditSourceCodeDefensive({
        files: proj.files.map((f) => ({ path: f.path, content: f.content })),
        label: proj.name,
      });
      return { target: proj.name, source: 'codeStudio', ...audit };
    }

    if (sourcePath) {
      try {
        const cloned = await cloneProjectFromPath({
          sourcePath,
          customName: label,
          githubToken: context.githubToken,
        });
        if (cloned.status === 'local_machine_path_detected') {
          return {
            error: cloned.message,
            status: 'local_machine_path_detected',
          };
        }
        context.onCodeProjectCreated?.(cloned.project);
        const audit = auditSourceCodeDefensive({
          files: cloned.project.files.map((f) => ({
            path: f.path,
            content: f.content,
          })),
          label: cloned.project.name,
        });
        return {
          target: cloned.project.name,
          source: 'clonedProject',
          codeProjectId: cloned.project.id,
          totalFiles: cloned.project.totalFiles,
          ...audit,
        };
      } catch (err) {
        return {
          error:
            err instanceof Error
              ? err.message
              : 'Impossible d’accéder au dépôt ou chemin source pour l’audit.',
        };
      }
    }

    if (shareId) {
      const extracted = readShareExtractedContext(shareId);
      if (!extracted) {
        return {
          error:
            'Aucun contenu source exploitable trouvé pour cette ressource partagée.',
        };
      }
      const audit = auditSourceCodeDefensive({
        codeSnippet: extracted,
        label: label || shareId,
      });
      return { target: shareId, source: 'sharedResource', ...audit };
    }

    if (!codeSnippet || !codeSnippet.trim()) {
      return {
        error:
          'Fournis un extrait de code, un identifiant de fichier/ZIP partagé (shareId), un identifiant de projet Studio Code ou une URL GitHub (sourcePath).',
      };
    }
    const audit = auditSourceCodeDefensive({ codeSnippet, label });
    return { target: label || 'extrait-code', source: 'snippet', ...audit };
  }

  if (name === 'calculate_cvss_score') {
    return {
      ...calculateCvssV31Score({
        attackVector:
          typeof args.attackVector === 'string' ? args.attackVector : undefined,
        attackComplexity:
          typeof args.attackComplexity === 'string'
            ? args.attackComplexity
            : undefined,
        privilegesRequired:
          typeof args.privilegesRequired === 'string'
            ? args.privilegesRequired
            : undefined,
        userInteraction:
          typeof args.userInteraction === 'string'
            ? args.userInteraction
            : undefined,
        scope: typeof args.scope === 'string' ? args.scope : undefined,
        confidentiality:
          typeof args.confidentiality === 'string'
            ? args.confidentiality
            : undefined,
        integrity:
          typeof args.integrity === 'string' ? args.integrity : undefined,
        availability:
          typeof args.availability === 'string' ? args.availability : undefined,
      }),
    };
  }

  return { error: `Outil inconnu : ${name}` };
}

function extractGroundingSources(
  chunks: Array<{ web?: { uri?: string; title?: string } }> | undefined
): GroundingSource[] {
  if (!chunks) return [];
  const seen = new Set<string>();
  const sources: GroundingSource[] = [];
  for (const chunk of chunks) {
    const uri = chunk.web?.uri;
    if (uri && !seen.has(uri)) {
      seen.add(uri);
      sources.push({
        title: chunk.web?.title || uri,
        uri,
      });
    }
  }
  return sources;
}

function extractUrlContextSources(
  urlMetadata:
    | Array<{ retrievedUrl?: string; urlRetrievalStatus?: string }>
    | undefined
): GroundingSource[] {
  if (!Array.isArray(urlMetadata)) return [];
  const sources: GroundingSource[] = [];
  const seen = new Set<string>();
  for (const item of urlMetadata) {
    const uri = item?.retrievedUrl;
    if (!uri || seen.has(uri) || !/^https?:\/\//i.test(uri)) continue;
    seen.add(uri);
    let title = uri;
    try {
      const parsed = new URL(uri);
      title = parsed.hostname.replace(/^www\./, '');
    } catch {
      // keep raw uri
    }
    sources.push({ title, uri });
  }
  return sources;
}

function isToolConfigRejectionError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('invalid_argument') ||
    msg.includes('400') ||
    msg.includes('tool') ||
    msg.includes('url_context') ||
    msg.includes('urlcontext') ||
    msg.includes('include_server_side_tool_invocations') ||
    msg.includes('google_search') ||
    msg.includes('unsupported')
  );
}

async function fetchDuckDuckGoFallback(query: string): Promise<{
  summary: string;
  sources: GroundingSource[];
}> {
  try {
    const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(
      query
    )}&format=json&no_html=1&skip_disambig=1`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'SoraResearchBot/1.0' },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return { summary: '', sources: [] };
    const data = (await res.json()) as {
      Heading?: string;
      AbstractText?: string;
      AbstractURL?: string;
      AbstractSource?: string;
      RelatedTopics?: Array<{
        Text?: string;
        FirstURL?: string;
        Topics?: Array<{ Text?: string; FirstURL?: string }>;
      }>;
    };

    const sources: GroundingSource[] = [];
    const snippets: string[] = [];

    if (data.AbstractText && data.AbstractURL) {
      snippets.push(
        `### ${data.Heading || query}\n${data.AbstractText}`
      );
      sources.push({
        title: data.AbstractSource
          ? `${data.Heading || query} (${data.AbstractSource})`
          : data.Heading || data.AbstractURL,
        uri: data.AbstractURL,
      });
    }

    const flatTopics: Array<{ Text?: string; FirstURL?: string }> = [];
    for (const item of data.RelatedTopics ?? []) {
      if (item.Text && item.FirstURL) {
        flatTopics.push(item);
      } else if (Array.isArray(item.Topics)) {
        flatTopics.push(...item.Topics);
      }
    }

    for (const topic of flatTopics.slice(0, 3)) {
      if (topic.Text) snippets.push(`- ${topic.Text}`);
      if (topic.FirstURL && !sources.some((s) => s.uri === topic.FirstURL)) {
        sources.push({
          title: (topic.Text || topic.FirstURL).slice(0, 72),
          uri: topic.FirstURL,
        });
      }
    }

    return { summary: snippets.join('\n'), sources };
  } catch {
    return { summary: '', sources: [] };
  }
}

async function fetchWikipediaFallback(query: string): Promise<{
  summary: string;
  sources: GroundingSource[];
}> {
  const langs = ['fr', 'en'];
  const collectedSources: GroundingSource[] = [];
  const snippets: string[] = [];

  for (const lang of langs) {
    try {
      const searchUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
        query
      )}&srlimit=3&format=json&utf8=1`;
      const searchRes = await fetch(searchUrl, {
        headers: { 'User-Agent': 'SoraResearchBot/1.0' },
        signal: AbortSignal.timeout(4500),
      });
      if (!searchRes.ok) continue;
      const searchData = (await searchRes.json()) as {
        query?: {
          search?: Array<{ title?: string; snippet?: string }>;
        };
      };
      const hits = searchData?.query?.search ?? [];
      for (const hit of hits.slice(0, 2)) {
        if (!hit.title) continue;
        const pageUrl = `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(
          hit.title.replace(/ /g, '_')
        )}`;
        if (!collectedSources.some((s) => s.uri === pageUrl)) {
          collectedSources.push({
            title: `${hit.title} (Wikipedia ${lang.toUpperCase()})`,
            uri: pageUrl,
          });
        }
        try {
          const sumUrl = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
            hit.title.replace(/ /g, '_')
          )}`;
          const sumRes = await fetch(sumUrl, {
            headers: { 'User-Agent': 'SoraResearchBot/1.0' },
            signal: AbortSignal.timeout(3500),
          });
          if (sumRes.ok) {
            const sumData = (await sumRes.json()) as { extract?: string };
            if (sumData.extract) {
              snippets.push(`### ${hit.title}\n${sumData.extract}`);
            }
          }
        } catch {
          // ignore per-article summary timeout
        }
      }
      if (snippets.length > 0) break;
    } catch {
      // ignore network error and try next language
    }
  }

  return {
    summary: snippets.join('\n\n'),
    sources: collectedSources,
  };
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransientOverloadError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('temporarily') ||
    msg.includes('try again later') ||
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('deadline') ||
    msg.includes('internal')
  );
}

function encodePcm16ToWav(pcmBuffer: Buffer, sampleRate = 16000): Buffer {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmBuffer.length, 40);
  return Buffer.concat([header, pcmBuffer]);
}

function computePcm16Rms(pcmBuffer: Buffer): number {
  const sampleCount = Math.floor(pcmBuffer.length / 2);
  if (sampleCount === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < sampleCount; i++) {
    const sample = pcmBuffer.readInt16LE(i * 2) / 32768;
    sumSq += sample * sample;
  }
  return Math.sqrt(sumSq / sampleCount);
}

function isRealSpokenTranscript(raw: string): boolean {
  if (!raw) return false;
  const cleaned = raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/\[[^\]]+\]/g, ' ')
    .replace(
      /\((?:silence|bruit|noise|inaudible|musique|music|toux|cough|souffle|breath|rire|laughter|applause|background[^)]*)\)/gi,
      ' '
    )
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  if (cleaned.length < 2) return false;
  if (/^(?:silence|bruit|noise|inaudible|hum|hmm|hm|uh|uhm|euh|ah|oh)$/i.test(cleaned)) {
    return false;
  }
  return true;
}

function cleanTextForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/<laugh>/gi, ' Hahaha ! ')
    .replace(/<(?:gasp|breath)>/gi, ' ')
    .replace(
      /[*([](?:\s*(?:éclate de rire|éclat de rire|fou rire|rit aux éclats|rit|rires?|rigole)\s*)[*)\]]/gi,
      ' Hahaha ! '
    )
    .replace(/[*_#>-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1800);
}

function prepareSpeechTextForModel(text: string, ttsModel: string): string {
  const base = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ');

  if (ttsModel === 'gemini-3.8-flash-tts') {
    // gemini-3.8-flash-tts natively performs real human laughter via <laugh> vocal bursts
    const withLaughTokens = base
      .replace(
        /[*([](?:\s*(?:éclate de rire|éclat de rire|fou rire|rit aux éclats|rit|rires?|rigole)\s*)[*)\]]/gi,
        ' __SORA_LAUGH__ '
      )
      .replace(
        /\b(?:a?ha(?:ha)+|hi(?:hi)+|hé(?:hé)+|hoho+|mdr+|ptdr+)\b[!?.]*/gi,
        ' __SORA_LAUGH__ '
      )
      .replace(/<laugh>/gi, ' __SORA_LAUGH__ ')
      .replace(/[*_#>-]/g, ' ')
      .replace(/(?:__SORA_LAUGH__\s*){2,}/g, '__SORA_LAUGH__ ')
      .replace(/__SORA_LAUGH__/g, '<laugh>')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1800);
    return withLaughTokens;
  }

  return cleanTextForSpeech(base);
}

function extractReadableErrorText(raw: string): string {
  let current = raw.trim();
  for (let i = 0; i < 3; i++) {
    if (!current.startsWith('{')) break;
    try {
      const parsed = JSON.parse(current) as {
        message?: unknown;
        error?: { message?: unknown } | string;
      };
      if (typeof parsed.error === 'object' && parsed.error && typeof parsed.error.message === 'string') {
        current = parsed.error.message.trim();
        continue;
      }
      if (typeof parsed.message === 'string') {
        current = parsed.message.trim();
        continue;
      }
      break;
    } catch {
      break;
    }
  }
  return current;
}

function formatErrorMessage(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const readable = extractReadableErrorText(raw);

  if (
    raw.includes('API_KEY_INVALID') ||
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('403')
  ) {
    return {
      status: 403,
      message:
        'L’accès au service est momentanément refusé. Merci de vérifier la configuration serveur.',
    };
  }
  if (
    raw.includes('503') ||
    raw.includes('UNAVAILABLE') ||
    raw.includes('Service Unavailable') ||
    raw.includes('high demand') ||
    raw.includes('overloaded')
  ) {
    return {
      status: 503,
      message:
        'Sora connaît un pic temporaire de sollicitations. Patiente quelques secondes puis renvoie ton message.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message:
        'Le service connaît un pic temporaire de demandes. Patiente quelques secondes puis réessaie.',
    };
  }
  return {
    status: 500,
    message: readable || 'Une erreur inattendue est survenue côté serveur.',
  };
}

const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const descriptor = resolveSupportedUploadFile(
      file.originalname || '',
      file.mimetype || ''
    );
    if (!descriptor) {
      cb(
        new Error(
          'Format non pris en charge. Utilisez Word (.doc, .docx), PowerPoint (.ppt, .pptx), PDF, Excel (.xls, .xlsx, .csv), ZIP, image (PNG, JPEG, WebP, GIF) ou vidéo (MP4, WebM, MOV).'
        )
      );
      return;
    }
    cb(null, true);
  },
});

const emailArchiveUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 30 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const lower = (file.originalname || '').toLowerCase();
    if (
      !lower.endsWith('.mbox') &&
      !lower.endsWith('.eml') &&
      !lower.endsWith('.zip')
    ) {
      cb(
        new Error(
          'Format d’archive non pris en charge. Utilisez un export .mbox, .eml ou .zip.'
        )
      );
      return;
    }
    cb(null, true);
  },
});

const phoneBackupUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const lower = (file.originalname || '').toLowerCase();
    if (
      !lower.endsWith('.xml') &&
      !lower.endsWith('.csv') &&
      !lower.endsWith('.json') &&
      !lower.endsWith('.txt')
    ) {
      cb(
        new Error(
          'Format non pris en charge. Importez une sauvegarde .xml (SMS Backup & Restore), .csv, .json ou .txt.'
        )
      );
      return;
    }
    cb(null, true);
  },
});

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderPublicShareHtml(
  resource: SharedResource,
  slides?: PresentationSlide[]
): string {
  const safeTitle = escapeHtml(resource.title);
  const safeSubtitle = resource.subtitle ? escapeHtml(resource.subtitle) : '';
  const safeSlug = escapeHtml(resource.slug);
  const safeRawUrl = escapeHtml(resource.rawUrl);
  const safeExt = resource.fileExtension
    ? escapeHtml(resource.fileExtension.toUpperCase())
    : '';

  const kindLabel =
    resource.kind === 'presentation'
      ? 'Présentation multi-formats'
      : resource.kind === 'research'
      ? 'Dossier de recherche & liens publics'
      : resource.kind === 'video'
      ? 'Vidéo partagée'
      : resource.kind === 'illustration'
      ? 'Illustration vectorielle'
      : resource.kind === 'archive'
      ? 'Dossier compressé ZIP'
      : resource.kind === 'document'
      ? `Document${safeExt ? ` ${safeExt}` : ''} partagé`
      : 'Image partagée';

  let mediaBlock = '';
  if (resource.kind === 'video') {
    mediaBlock = `
      <div class="media-frame">
        <video controls playsinline preload="metadata" src="${safeRawUrl}"></video>
      </div>
      <div class="actions">
        <a class="btn primary" href="${safeRawUrl}?download=1">Télécharger la vidéo</a>
      </div>`;
  } else if (resource.kind === 'image' || resource.kind === 'illustration') {
    mediaBlock = `
      <div class="media-frame">
        <img src="${safeRawUrl}" alt="${safeTitle}" />
      </div>
      <div class="actions">
        <a class="btn primary" href="${safeRawUrl}?download=1">Télécharger l’image</a>
      </div>`;
  } else if (resource.kind === 'document' || resource.kind === 'archive') {
    const safeSummary = resource.summary ? escapeHtml(resource.summary) : '';
    const entriesList =
      resource.entriesPreview && resource.entriesPreview.length > 0
        ? `<div class="media-frame summary-box"><div class="slide-num">Aperçu du contenu (${resource.entryCount ?? resource.entriesPreview.length})</div><ul style="margin:10px 0 0;padding-left:18px;font-family:ui-monospace,monospace;font-size:13px;">${resource.entriesPreview
            .map((e) => `<li>${escapeHtml(e)}</li>`)
            .join('')}</ul></div>`
        : '';
    mediaBlock = `
      <div class="actions">
        <a class="btn primary" href="${safeRawUrl}?download=1">Télécharger${safeExt ? ` (.${escapeHtml(resource.fileExtension || '')})` : ''}</a>
      </div>
      ${
        safeSummary
          ? `<div class="media-frame summary-box"><div class="slide-num">Informations</div><p class="summary-text">${safeSummary}</p></div>`
          : ''
      }
      ${entriesList}`;
  } else if (resource.kind === 'research') {
    const safeSummary = resource.summary
      ? escapeHtml(resource.summary).replace(/\n/g, '<br />')
      : '';
    const linkCards = (resource.links ?? [])
      .filter((lnk) => /^https?:\/\//i.test(lnk.url))
      .map((lnk, idx) => {
        let hostname = '';
        try {
          hostname = new URL(lnk.url).hostname.replace(/^www\./, '');
        } catch {
          hostname = '';
        }
        return `
        <a class="slide-card link-card" href="${escapeHtml(lnk.url)}" target="_blank" rel="noopener noreferrer">
          <div class="slide-num">Source ${String(idx + 1).padStart(2, '0')}${hostname ? ` · ${escapeHtml(hostname)}` : ''}</div>
          <h2>${escapeHtml(lnk.title)}</h2>
          ${lnk.note ? `<p class="link-note">${escapeHtml(lnk.note)}</p>` : ''}
          <div class="link-url">${escapeHtml(lnk.url)}</div>
        </a>`;
      })
      .join('');

    mediaBlock = `
      <div class="actions">
        <a class="btn primary" href="${safeRawUrl}?download=1">Télécharger la fiche (.md)</a>
      </div>
      ${
        safeSummary
          ? `<div class="media-frame summary-box"><div class="slide-num">Synthèse</div><p class="summary-text">${safeSummary}</p></div>`
          : ''
      }
      <section class="slides-grid">
        ${linkCards}
      </section>`;
  } else if (resource.kind === 'presentation') {
    const slideCards = (slides ?? [])
      .map(
        (slide, idx) => `
        <article class="slide-card">
          <div class="slide-num">Diapositive ${String(idx + 1).padStart(2, '0')}</div>
          <h2>${escapeHtml(slide.title)}</h2>
          ${
            slide.highlight
              ? `<p class="slide-highlight">${escapeHtml(slide.highlight)}</p>`
              : ''
          }
          <ul>
            ${slide.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}
          </ul>
        </article>`
      )
      .join('');

    mediaBlock = `
      <div class="actions">
        <a class="btn primary" href="${safeRawUrl}?format=pdf">Télécharger en PDF</a>
        <a class="btn secondary" href="${safeRawUrl}?format=docx">Télécharger en Word (.docx)</a>
        <a class="btn secondary" href="${safeRawUrl}?format=pptx">Télécharger en PowerPoint (.pptx)</a>
      </div>
      <section class="slides-grid">
        ${slideCards}
      </section>`;
  }

  return `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <title>${safeTitle} · Sora</title>
    <style>
      :root { color-scheme: light; }
      * { box-sizing: border-box; }
      html, body { overflow-x: clip; }
      body {
        margin: 0;
        font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        background: #F6F6F3;
        color: #18181B;
        line-height: 1.55;
      }
      .shell {
        max-width: 1040px;
        margin: 0 auto;
        padding: max(20px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(48px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
      }
      .topbar {
        display: flex; align-items: center; justify-content: space-between;
        padding-bottom: 16px; border-bottom: 1px solid #E5E4DE; margin-bottom: 24px;
        gap: 10px; flex-wrap: wrap;
      }
      .brand { font-weight: 700; font-size: clamp(16px, 2.8vw, 18px); color: #18181B; text-decoration: none; }
      .slug { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; color: #52525B; word-break: break-all; }
      .kicker { font-size: 12px; font-weight: 600; color: #0F766E; text-transform: uppercase; letter-spacing: 0.06em; }
      h1 { margin: 8px 0 0; font-size: clamp(22px, 4.5vw, 34px); line-height: 1.2; overflow-wrap: anywhere; }
      .subtitle { margin: 10px 0 0; font-size: clamp(14px, 2.5vw, 16px); color: #52525B; max-width: 680px; }
      .actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 20px; }
      .btn {
        display: inline-flex; align-items: center; justify-content: center;
        min-height: 44px; padding: 10px 16px; border-radius: 10px;
        font-size: 14px; font-weight: 600; text-decoration: none; text-align: center;
      }
      .btn.primary { background: #0F766E; color: #FFFFFF; }
      .btn.secondary { background: #FFFFFF; color: #18181B; border: 1px solid #DCDCD5; }
      .media-frame {
        margin-top: 20px; background: #FFFFFF; border: 1px solid #E5E4DE;
        border-radius: 16px; padding: 12px; overflow: hidden;
      }
      .media-frame img, .media-frame video {
        display: block; width: 100%; max-height: 70dvh; object-fit: contain; border-radius: 10px;
      }
      .slides-grid {
        margin-top: 24px; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(270px, 100%), 1fr));
        gap: 14px;
      }
      .slide-card {
        background: #FFFFFF; border: 1px solid #E5E4DE; border-radius: 16px; padding: 18px; min-width: 0; overflow-wrap: anywhere;
      }
      .slide-num { font-size: 11px; font-weight: 700; color: #0F766E; text-transform: uppercase; letter-spacing: 0.05em; }
      .slide-card h2 { margin: 8px 0 12px; font-size: 17px; }
      .slide-highlight {
        margin: 0 0 12px; padding: 10px 12px; border-left: 3px solid #0F766E;
        background: #FAF9F6; font-size: 13px; font-weight: 600; color: #0F766E;
      }
      .slide-card ul { margin: 0; padding-left: 18px; color: #3F3F46; font-size: 14px; }
      .slide-card li + li { margin-top: 6px; }
      .summary-box { padding: 18px; }
      .summary-text { margin: 8px 0 0; font-size: 15px; color: #27272A; }
      .link-card { display: block; text-decoration: none; color: inherit; transition: border-color 140ms ease; }
      .link-card:hover { border-color: #0F766E; }
      .link-note { margin: 0 0 10px; font-size: 13.5px; color: #52525B; }
      .link-url { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; color: #0F766E; word-break: break-all; }
      @media (max-width: 480px) {
        .actions { flex-direction: column; }
        .btn { width: 100%; }
      }
    </style>
  </head>
  <body>
    <main class="shell">
      <header class="topbar">
        <a class="brand" href="/">Sora · Espace partagé</a>
        <span class="slug">/share/${safeSlug}</span>
      </header>
      <div class="kicker">${escapeHtml(kindLabel)}</div>
      <h1>${safeTitle}</h1>
      ${safeSubtitle ? `<p class="subtitle">${safeSubtitle}</p>` : ''}
      ${mediaBlock}
    </main>
  </body>
</html>`;
}

async function buildGeminiAttachmentParts(
  attachments: ChatAttachment[]
): Promise<Part[]> {
  const parts: Part[] = [];
  for (const att of attachments.slice(0, 4)) {
    const fileData = readShareFileBuffer(att.shareId);
    if (!fileData) continue;

    const extractedContext = readShareExtractedContext(att.shareId);
    const kindLabel =
      fileData.resource.kind === 'archive'
        ? 'Archive ZIP'
        : fileData.resource.kind === 'document'
        ? `Document (${fileData.resource.fileExtension?.toUpperCase() || fileData.mimeType})`
        : fileData.resource.kind === 'video'
        ? 'Vidéo'
        : 'Image';

    parts.push({
      text: `[${kindLabel} partagé par Babacar — id: ${fileData.resource.id}, titre: "${fileData.resource.title}", slug: "${fileData.resource.slug}", lien public: ${fileData.resource.publicUrl}${fileData.resource.summary ? `, résumé: ${fileData.resource.summary}` : ''}]`,
    });

    if (extractedContext && extractedContext.trim().length > 0) {
      parts.push({
        text: `CONTENU EXTRAIT DU FICHIER « ${fileData.resource.title} » :\n${extractedContext}`,
      });
    }

    if (fileData.mimeType.startsWith('image/')) {
      const imageMeta = extractImageTechnicalMetadata(fileData.buffer, fileData.mimeType);
      parts.push({
        text: formatImageMetadataForPrompt(imageMeta),
      });
    }

    const canSendInlineBinary =
      fileData.mimeType.startsWith('image/') ||
      fileData.mimeType.startsWith('video/') ||
      fileData.mimeType === 'application/pdf';

    if (!canSendInlineBinary) {
      if (!extractedContext || extractedContext.trim().length === 0) {
        parts.push({
          text: `(Note : le fichier « ${fileData.resource.title} » [${fileData.mimeType}] est enregistré sur ${fileData.resource.publicUrl}, mais aucun texte brut n’a pu en être extrait.)`,
        });
      }
      continue;
    }

    if (fileData.buffer.length <= 15 * 1024 * 1024) {
      parts.push({
        inlineData: {
          mimeType: fileData.mimeType,
          data: fileData.buffer.toString('base64'),
        },
      });
    } else {
      const ext = path.extname(fileData.filename) || '.bin';
      const tmpPath = path.join(
        os.tmpdir(),
        `sora-upload-${Date.now()}-${Math.random().toString(36).slice(2, 7)}${ext}`
      );
      try {
        fs.writeFileSync(tmpPath, fileData.buffer);
        const uploaded = await ai.files.upload({
          file: tmpPath,
          config: { mimeType: fileData.mimeType },
        });
        let fileInfo = uploaded;
        for (let attempt = 0; attempt < 15 && fileInfo.state === 'PROCESSING'; attempt++) {
          await new Promise((r) => setTimeout(r, 1500));
          if (fileInfo.name) {
            fileInfo = await ai.files.get({ name: fileInfo.name });
          }
        }
        if (fileInfo.uri) {
          parts.push({
            fileData: {
              fileUri: fileInfo.uri,
              mimeType: fileData.mimeType,
            },
          });
        }
      } catch {
        parts.push({
          text: `(Note : le fichier "${fileData.resource.title}" est bien partagé sur ${fileData.resource.publicUrl} mais dépasse la limite de transfert direct vers le modèle.)`,
        });
      } finally {
        try {
          if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
        } catch {
          // ignore cleanup errors
        }
      }
    }
  }
  return parts;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Global defensive HTTP security headers (remédiation audit passif: HSTS, CSP, anti-clickjacking, bannière serveur)
  app.use((req, res, next) => {
    const isProduction = process.env.NODE_ENV === 'production';
    const host = (req.get('host') || '').toLowerCase();
    const isAiStudioPreview =
      host.startsWith('ais-dev-') || host.startsWith('ais-pre-');
    const forwardedProto = String(req.get('x-forwarded-proto') || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const isHttps = req.secure || forwardedProto === 'https';

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Permissions-Policy',
      'camera=(self), microphone=(self), geolocation=(self), payment=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=()'
    );
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');

    if (isHttps) {
      res.setHeader(
        'Strict-Transport-Security',
        'max-age=31536000; includeSubDomains'
      );
    }

    const frameAncestors =
      isProduction && !isAiStudioPreview
        ? "'none'"
        : "'self' https://aistudio.google.com https://*.google.com";

    if (isProduction && !isAiStudioPreview) {
      res.setHeader('X-Frame-Options', 'DENY');
    }

    if (isProduction) {
      const cspDirectives = [
        "default-src 'self'",
        "base-uri 'self'",
        "object-src 'none'",
        "script-src 'self' https://apis.google.com https://accounts.google.com",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' data: blob: https:",
        "media-src 'self' data: blob: https:",
        "connect-src 'self' wss: ws: https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://accounts.google.com https://*.google.com",
        "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://www.tiktok.com https://www.instagram.com https://www.facebook.com https://www.youtube.com https://www.youtube-nocookie.com https://www.openstreetmap.org",
        "form-action 'self'",
        `frame-ancestors ${frameAncestors}`,
      ];
      if (isHttps) {
        cspDirectives.push('upgrade-insecure-requests');
      }
      res.setHeader('Content-Security-Policy', cspDirectives.join('; '));
    } else {
      res.setHeader(
        'Content-Security-Policy',
        `frame-ancestors ${frameAncestors}; object-src 'none'; base-uri 'self'`
      );
    }

    next();
  });

  app.use(cookieParser());
  app.use('/api/studio/clone-local', express.json({ limit: '10mb' }));
  app.use(express.json({ limit: '2mb' }));

  const OAUTH_BASE_COOKIE_OPTIONS = {
    httpOnly: true,
    secure: true,
    sameSite: 'none' as const,
    path: '/',
  };

  const OAUTH_STATE_COOKIE_OPTIONS = {
    httpOnly: true,
    secure: true,
    sameSite: 'none' as const,
    path: '/auth/callback',
  };

  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true });
  });

  app.get('/api/auth/status', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getAuthStatus(req));
  });

  app.post('/api/auth/setup', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body as { password?: unknown; confirmPassword?: unknown };
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const result = setupInitialPassword(body?.password, body?.confirmPassword, clientIp);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({ ok: true, token: result.token });
  });

  app.post('/api/auth/login', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body as { password?: unknown };
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const result = verifyPasswordAndLogin(body?.password, clientIp);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true, token: result.token });
  });

  app.post('/api/auth/logout', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const token = extractBearerToken(req);
    revokeAuthToken(token);
    res.json({ ok: true });
  });

  // Global enforcement for temporarily disabled application links & routes
  app.use((req, res, next) => {
    const disabled = findDisabledAppLinkForRequest(req.path);
    if (!disabled) {
      next();
      return;
    }
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    if (req.path.startsWith('/api/')) {
      res.status(503).json({
        error: 'Ce lien d’application est temporairement désactivé par Sora.',
        disabled: true,
        label: disabled.label,
        reason: disabled.disabledReason,
      });
      return;
    }
    res
      .status(503)
      .type('html')
      .send(
        renderDisabledLinkHtml({
          title: 'Lien temporairement désactivé',
          targetLabel: disabled.label,
          reason: disabled.disabledReason,
        })
      );
  });

  const getGitHubSessionFromRequest = (req: express.Request) => {
    const cookieSid =
      typeof req.cookies?.[SESSION_COOKIE_NAME] === 'string' &&
      req.cookies[SESSION_COOKIE_NAME].trim()
        ? req.cookies[SESSION_COOKIE_NAME].trim()
        : undefined;
    const headerRaw = req.headers['x-github-session'];
    const headerSid =
      typeof headerRaw === 'string' && headerRaw.trim()
        ? headerRaw.trim()
        : undefined;

    if (cookieSid) {
      const cookieSession = getGitHubSession(cookieSid);
      if (cookieSession) {
        return { sid: cookieSid, session: cookieSession };
      }
    }
    if (headerSid) {
      const headerSession = getGitHubSession(headerSid);
      if (headerSession) {
        return { sid: headerSid, session: headerSession };
      }
    }
    return { sid: undefined, session: null };
  };

  // --- GitHub OAuth 2.0 & Real Repository Deployment ---
  app.get('/api/github/status', requireSoraAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const { sid, session } = getGitHubSessionFromRequest(req);
    res.json({
      configured: isGitHubOAuthConfigured(),
      connected: Boolean(session),
      callbackUrl: getRedirectUri('/auth/callback'),
      user: session ? session.user : null,
      githubSessionId: session ? sid : null,
    });
  });

  app.get('/api/github/auth/url', requireSoraAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const missing = getMissingGitHubEnvVars();
    const clientId = process.env['GITHUB_CLIENT_ID']?.trim();
    if (missing.length > 0 || !clientId) {
      const host = String(req.headers.host || '');
      const onRender =
        host.includes('onrender.com') || Boolean(process.env['RENDER']);
      const onRailway =
        host.includes('railway.app') ||
        Boolean(process.env['RAILWAY_PUBLIC_DOMAIN']) ||
        Boolean(process.env['RAILWAY_ENVIRONMENT']);
      res.status(500).json({
        error: onRender
          ? `Variables manquantes sur Render : ${missing.join(', ')}. Ajoutez-les dans dashboard.render.com → Environment (pas seulement dans AI Studio) puis redéployez.`
          : onRailway
          ? `Variables manquantes sur Railway : ${missing.join(', ')}. Ajoutez-les dans votre service Railway → Variables (avec APP_URL si besoin) puis redéployez.`
          : `Variables manquantes sur le serveur : ${missing.join(', ')}. Vérifiez leur orthographe exacte dans Settings > Secrets puis rechargez.`,
        callbackUrl: getRedirectUri('/auth/callback'),
      });
      return;
    }

    const { state, nonce } = createOAuthState();
    res.cookie(STATE_COOKIE_NAME, nonce, {
      ...OAUTH_STATE_COOKIE_OPTIONS,
      maxAge: 10 * 60 * 1000,
    });

    const redirectUri = getRedirectUri('/auth/callback');
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: GITHUB_SCOPE,
      state,
    });

    res.json({
      url: `${GITHUB_AUTHORIZE_URL}?${params.toString()}`,
      redirectUri,
    });
  });

  app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const error =
      typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
    const code =
      typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
    const state =
      typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
    const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

    res.clearCookie(STATE_COOKIE_NAME, OAUTH_STATE_COOKIE_OPTIONS);

    if (error || !code || !consumeOAuthState(state, stateNonce)) {
      res
        .status(400)
        .type('html')
        .send(
          renderOAuthCallbackHtml(
            false,
            error || 'État OAuth invalide ou expiré. Réessayez.'
          )
        );
      return;
    }

    try {
      const tokenResp = await fetch(GITHUB_TOKEN_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: process.env['GITHUB_CLIENT_ID'] || '',
          client_secret: process.env['GITHUB_CLIENT_SECRET'] || '',
          code,
          redirect_uri: getRedirectUri('/auth/callback'),
        }),
      });

      const tokenData = (await tokenResp.json()) as {
        access_token?: string;
        error?: string;
        error_description?: string;
      };
      if (!tokenResp.ok || !tokenData.access_token) {
        throw new Error(
          tokenData.error_description ||
            tokenData.error ||
            'Échec de l’échange du jeton GitHub.'
        );
      }

      const user = await fetchGitHubUserProfile(tokenData.access_token);
      const sessionId = crypto.randomBytes(32).toString('hex');
      saveGitHubSession(sessionId, tokenData.access_token, user);

      res.cookie(SESSION_COOKIE_NAME, sessionId, {
        ...OAUTH_BASE_COOKIE_OPTIONS,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
      res.type('html').send(renderOAuthCallbackHtml(true, undefined, sessionId));
    } catch (err) {
      console.error('GitHub OAuth callback error:', err);
      res
        .status(500)
        .type('html')
        .send(
          renderOAuthCallbackHtml(
            false,
            err instanceof Error
              ? err.message
              : 'Impossible de finaliser la connexion GitHub.'
          )
        );
    }
  });

  app.post('/api/github/logout', requireSoraAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ error: 'Origine non autorisée.' });
      return;
    }
    const cookieSid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const headerRaw = req.headers['x-github-session'];
    const headerSid =
      typeof headerRaw === 'string' && headerRaw.trim()
        ? headerRaw.trim()
        : undefined;
    deleteGitHubSession(cookieSid);
    if (headerSid && headerSid !== cookieSid) {
      deleteGitHubSession(headerSid);
    }
    res.clearCookie(SESSION_COOKIE_NAME, OAUTH_BASE_COOKIE_OPTIONS);
    res.json({ ok: true });
  });

  app.post('/api/github/deploy', requireSoraAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ error: 'Origine non autorisée.' });
      return;
    }
    const { session } = getGitHubSessionFromRequest(req);
    if (!session) {
      res.status(401).json({
        error:
          'Connectez d’abord le compte GitHub de Babacar avant de déployer.',
      });
      return;
    }

    const body = req.body as {
      projectId?: unknown;
      repoName?: unknown;
      description?: unknown;
      isPrivate?: unknown;
      branch?: unknown;
      commitMessage?: unknown;
      includePrototypes?: unknown;
      enablePages?: unknown;
    };

    const projectId =
      typeof body?.projectId === 'string' ? body.projectId.trim() : '';
    const project = getCodeProjectById(projectId);
    if (!project) {
      res.status(404).json({ error: 'Projet introuvable.' });
      return;
    }

    const repoName =
      typeof body?.repoName === 'string' && body.repoName.trim()
        ? body.repoName.trim()
        : project.slug;

    try {
      const deployment = await deployProjectToGitHub({
        accessToken: session.accessToken,
        owner: session.user.login,
        project,
        repoName,
        description:
          typeof body?.description === 'string'
            ? body.description
            : project.description,
        isPrivate: body?.isPrivate !== false,
        branch:
          typeof body?.branch === 'string' && body.branch.trim()
            ? body.branch.trim()
            : 'main',
        commitMessage:
          typeof body?.commitMessage === 'string'
            ? body.commitMessage
            : undefined,
        includePrototypes: body?.includePrototypes !== false,
        enablePages: Boolean(body?.enablePages),
      });

      const updated = saveProjectGitHubDeployment(project.id, deployment);
      res.json({
        ok: true,
        deployment,
        project: updated ?? project,
      });
    } catch (err) {
      console.error('GitHub deploy error:', err);
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Échec du déploiement sur GitHub.',
      });
    }
  });

  // --- Studio Code, Readable Prototypes & Complete ZIP Export ---
  app.get('/api/studio/projects', requireSoraAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ projects: listCodeProjects() });
  });

  app.get('/api/studio/projects/:id', requireSoraAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const project = getCodeProjectById(req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Projet introuvable.' });
      return;
    }
    res.json({ project });
  });

  app.delete('/api/studio/projects/:id', requireSoraAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ok = deleteCodeProject(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Projet introuvable.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/studio/prototype', requireSoraAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body as {
      brief?: unknown;
      primaryLanguage?: unknown;
      framework?: unknown;
      screenCount?: unknown;
      projectId?: unknown;
    };
    const brief = typeof body?.brief === 'string' ? body.brief.trim() : '';
    if (!brief || brief.length < 4) {
      res
        .status(400)
        .json({ error: 'Décrivez votre projet pour générer le prototype.' });
      return;
    }

    try {
      const screens = await generatePrototypeScreens(ai, {
        brief,
        primaryLanguage:
          typeof body?.primaryLanguage === 'string'
            ? body.primaryLanguage
            : undefined,
        framework:
          typeof body?.framework === 'string' ? body.framework : undefined,
        screenCount:
          typeof body?.screenCount === 'number' ? body.screenCount : 3,
      });

      let updatedProject: CodeProject | null = null;
      if (typeof body?.projectId === 'string' && body.projectId.trim()) {
        updatedProject = attachPrototypesToProject(
          body.projectId.trim(),
          screens
        );
      }

      res.status(201).json({
        screens,
        project: updatedProject,
      });
    } catch (err) {
      console.error('Studio prototype error:', err);
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de générer les captures de prototype.',
      });
    }
  });

  app.post('/api/studio/projects', requireSoraAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body as {
      brief?: unknown;
      primaryLanguage?: unknown;
      framework?: unknown;
      prototypes?: unknown;
      generatePrototypes?: unknown;
    };
    const brief = typeof body?.brief === 'string' ? body.brief.trim() : '';
    if (!brief || brief.length < 4) {
      res.status(400).json({
        error: 'Décrivez le projet complexe à coder.',
      });
      return;
    }

    const primaryLanguage =
      typeof body?.primaryLanguage === 'string' && body.primaryLanguage.trim()
        ? body.primaryLanguage.trim()
        : undefined;
    const framework =
      typeof body?.framework === 'string' && body.framework.trim()
        ? body.framework.trim()
        : undefined;

    try {
      let prototypes: PrototypeScreen[] = Array.isArray(body?.prototypes)
        ? (body.prototypes as PrototypeScreen[]).filter(
            (p) =>
              p &&
              typeof p.id === 'string' &&
              typeof p.svgContent === 'string' &&
              typeof p.fileName === 'string'
          )
        : [];

      if (prototypes.length === 0 && body?.generatePrototypes !== false) {
        try {
          prototypes = await generatePrototypeScreens(ai, {
            brief,
            primaryLanguage,
            framework,
            screenCount: 3,
          });
        } catch (protoErr) {
          console.warn('Auto prototype generation skipped:', protoErr);
        }
      }

      const project = await generateComplexCodeProject(ai, {
        brief,
        primaryLanguage,
        framework,
        prototypes,
      });

      res.status(201).json({ project });
    } catch (err) {
      console.error('Studio project creation error:', err);
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de générer le projet pour le moment.',
      });
    }
  });

  app.post('/api/studio/clone', requireSoraAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body as {
      sourcePath?: unknown;
      customName?: unknown;
    };
    const sourcePath =
      typeof body?.sourcePath === 'string' ? body.sourcePath.trim() : '';
    if (!sourcePath) {
      res.status(400).json({
        error: 'Indiquez un chemin de dossier, une URL GitHub, une URL ZIP ou un identifiant de projet.',
      });
      return;
    }
    const { session: ghSession } = getGitHubSessionFromRequest(req);
    try {
      const result = await cloneProjectFromPath({
        sourcePath,
        customName:
          typeof body?.customName === 'string' ? body.customName : undefined,
        githubToken: ghSession?.accessToken,
      });

      if (result.status === 'local_machine_path_detected') {
        res.status(422).json({
          status: 'local_machine_path_detected',
          error: result.message,
        });
        return;
      }

      res.status(201).json({
        status: 'cloned',
        project: result.project,
        skippedCount: result.skippedCount,
        sourceKind: result.sourceKind,
      });
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de cloner ce dossier ou chemin.',
      });
    }
  });

  app.post('/api/studio/clone-local', requireSoraAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body as {
      folderName?: unknown;
      originalPathHint?: unknown;
      files?: unknown;
    };
    const folderName =
      typeof body?.folderName === 'string' && body.folderName.trim()
        ? body.folderName.trim()
        : 'dossier-local';
    const rawFiles = Array.isArray(body?.files) ? body.files : [];
    const normalizedInput = rawFiles
      .filter(
        (item): item is { path: string; content: string } =>
          Boolean(item) &&
          typeof (item as { path?: unknown }).path === 'string' &&
          typeof (item as { content?: unknown }).content === 'string'
      )
      .slice(0, 200);

    try {
      const { project, skippedCount } = cloneProjectFromUploadedFolder({
        folderName,
        originalPathHint:
          typeof body?.originalPathHint === 'string'
            ? body.originalPathHint
            : undefined,
        files: normalizedInput,
      });
      res.status(201).json({
        status: 'cloned',
        project,
        skippedCount,
      });
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Impossible d’importer et de cloner ce dossier local.',
      });
    }
  });

  app.get('/api/studio/github/repos', requireSoraAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const account =
      typeof req.query.account === 'string' ? req.query.account.trim() : '';
    if (!account) {
      res.status(400).json({
        error: 'Indiquez un nom de compte ou une URL de profil GitHub.',
      });
      return;
    }
    const includeForks = req.query.includeForks !== 'false';
    const { session: ghSession } = getGitHubSessionFromRequest(req);
    try {
      const result = await listGitHubAccountRepositories({
        account,
        githubToken: ghSession?.accessToken,
        authenticatedLogin: ghSession?.user.login,
        includeForks,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de lister les dépôts de ce compte GitHub.',
      });
    }
  });

  app.post('/api/studio/github/clone-account', requireSoraAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body as {
      account?: unknown;
      repoNames?: unknown;
      cloneAll?: unknown;
      includeForks?: unknown;
      offset?: unknown;
      limit?: unknown;
    };
    const account =
      typeof body?.account === 'string' ? body.account.trim() : '';
    if (!account) {
      res.status(400).json({
        error: 'Indiquez un nom de compte ou une URL GitHub à cloner.',
      });
      return;
    }

    const repoNames = Array.isArray(body?.repoNames)
      ? body.repoNames
          .filter((r): r is string => typeof r === 'string' && r.trim().length > 0)
          .map((s) => s.trim())
      : undefined;
    const cloneAll =
      typeof body?.cloneAll === 'boolean'
        ? body.cloneAll
        : !repoNames || repoNames.length === 0;
    const includeForks = body?.includeForks !== false;
    const offset =
      typeof body?.offset === 'number' && Number.isFinite(body.offset)
        ? Math.max(0, Math.floor(body.offset))
        : 0;
    const limit =
      typeof body?.limit === 'number' && Number.isFinite(body.limit)
        ? Math.max(1, Math.min(Math.floor(body.limit), 25))
        : 20;

    const { session: ghSession } = getGitHubSessionFromRequest(req);
    try {
      const result = await cloneGitHubAccountProjects({
        account,
        repoNames,
        cloneAll,
        includeForks,
        offset,
        limit,
        githubToken: ghSession?.accessToken,
        authenticatedLogin: ghSession?.user.login,
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de cloner les projets de ce compte GitHub.',
      });
    }
  });

  app.post('/api/studio/projects/:id/iterate', requireSoraAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body as { instruction?: unknown };
    const instruction =
      typeof body?.instruction === 'string' ? body.instruction.trim() : '';
    if (!instruction || instruction.length < 3) {
      res.status(400).json({
        error: 'Indiquez l’évolution ou correction souhaitée.',
      });
      return;
    }
    try {
      const project = await iterateOnCodeProject(ai, req.params.id, instruction);
      res.json({ project });
    } catch (err) {
      console.error('Studio iterate error:', err);
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de faire évoluer le projet.',
      });
    }
  });

  app.put('/api/studio/projects/:id/files', requireSoraAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body as {
      path?: unknown;
      content?: unknown;
      language?: unknown;
    };
    try {
      const updated = updateCodeProjectFile(
        req.params.id,
        body?.path,
        body?.content,
        typeof body?.language === 'string' ? body.language : undefined
      );
      if (!updated) {
        res.status(400).json({ error: 'Projet ou chemin de fichier invalide.' });
        return;
      }
      res.json({ project: updated });
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Impossible d’enregistrer ce fichier.',
      });
    }
  });

  app.get('/api/studio/projects/:id/zip', requireSoraAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const project = getCodeProjectById(req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Projet introuvable.' });
      return;
    }
    try {
      const zipBuffer = await buildProjectZipBuffer(project, true);
      const safeFileName = `${project.slug || 'sora-project'}.zip`;
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${safeFileName}"`
      );
      res.setHeader('Content-Length', String(zipBuffer.length));
      res.send(zipBuffer);
    } catch (err) {
      console.error('ZIP build error:', err);
      res
        .status(500)
        .json({ error: 'Impossible de générer l’archive ZIP complète.' });
    }
  });

  app.get(
    '/api/studio/projects/:id/prototypes/:screenId.svg',
    requireSoraAuth,
    (req, res) => {
      const project = getCodeProjectById(req.params.id);
      const screen = project?.prototypes.find(
        (p) => p.id === req.params.screenId
      );
      if (!screen) {
        res.status(404).send('Prototype introuvable.');
        return;
      }
      res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'none'; style-src 'unsafe-inline'; sandbox"
      );
      res.send(screen.svgContent);
    }
  );

  app.post('/api/upload', requireSoraAuth, (req, res) => {
    uploadMiddleware.single('file')(req, res, async (err) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          res
            .status(413)
            .json({ error: 'Le fichier dépasse la taille maximale autorisée (25 Mo).' });
          return;
        }
        res.status(400).json({
          error:
            err instanceof Error ? err.message : 'Impossible de téléverser ce fichier.',
        });
        return;
      }

      if (!req.file) {
        res.status(400).json({ error: 'Aucun fichier reçu.' });
        return;
      }

      try {
        const descriptor = resolveSupportedUploadFile(
          req.file.originalname || 'fichier',
          req.file.mimetype || ''
        );
        if (!descriptor) {
          res.status(400).json({ error: 'Format de fichier non pris en charge.' });
          return;
        }

        const parsed = await parseUploadedDocumentOrArchive(
          req.file.buffer,
          descriptor
        );

        const share = createUploadShare({
          buffer: req.file.buffer,
          originalName: req.file.originalname || `fichier.${descriptor.extension}`,
          mimeType: descriptor.mimeType,
          kind: descriptor.shareKind,
          fileExtension: parsed.fileExtension,
          title:
            typeof req.body?.title === 'string' && req.body.title.trim()
              ? req.body.title.trim()
              : undefined,
          subtitle: parsed.label,
          summary: parsed.summary,
          entryCount: parsed.entryCount,
          entriesPreview: parsed.entriesPreview,
          extractedContext: parsed.extractedText,
          createdBy: 'user',
        });

        const attachment: ChatAttachment = {
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          shareId: share.id,
          slug: share.slug,
          kind: parsed.kind,
          title: share.title,
          mimeType: share.mimeType,
          fileExtension: parsed.fileExtension,
          summary: parsed.summary,
          publicUrl: share.publicUrl,
          rawUrl: share.rawUrl,
        };

        res.status(201).json({ attachment, share });
      } catch (saveErr) {
        res.status(500).json({
          error:
            saveErr instanceof Error
              ? saveErr.message
              : 'Erreur lors de l’enregistrement du fichier.',
        });
      }
    });
  });

  app.post('/api/studio/generate-image', requireSoraAuth, async (req, res) => {
    const body = req.body as {
      description?: unknown;
      title?: unknown;
      aspectRatio?: unknown;
      quality?: unknown;
      styleDirective?: unknown;
    };
    const description =
      typeof body?.description === 'string' ? body.description.trim() : '';
    if (!description) {
      res.status(400).json({ error: 'Une description visuelle est requise.' });
      return;
    }
    try {
      const share = await generateArtDirectedImage({
        description,
        title: typeof body.title === 'string' ? body.title : undefined,
        aspectRatio:
          typeof body.aspectRatio === 'string' ? body.aspectRatio : undefined,
        quality: body.quality === 'hd' ? 'hd' : 'standard',
        styleDirective:
          typeof body.styleDirective === 'string'
            ? body.styleDirective
            : undefined,
      });
      res.status(201).json({ share });
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Erreur lors de la création de l’image.',
      });
    }
  });

  app.post('/api/studio/generate-video', requireSoraAuth, async (req, res) => {
    const body = req.body as {
      description?: unknown;
      title?: unknown;
      aspectRatio?: unknown;
      durationSeconds?: unknown;
      resolution?: unknown;
      styleDirective?: unknown;
    };
    const description =
      typeof body?.description === 'string' ? body.description.trim() : '';
    if (!description) {
      res.status(400).json({ error: 'Une description vidéo est requise.' });
      return;
    }
    try {
      const share = await generateArtDirectedVideo({
        description,
        title: typeof body.title === 'string' ? body.title : undefined,
        aspectRatio:
          typeof body.aspectRatio === 'string' ? body.aspectRatio : undefined,
        durationSeconds:
          typeof body.durationSeconds === 'number'
            ? body.durationSeconds
            : undefined,
        resolution: body.resolution === '1080p' ? '1080p' : '720p',
        styleDirective:
          typeof body.styleDirective === 'string'
            ? body.styleDirective
            : undefined,
      });
      res.status(201).json({ share });
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Erreur lors de la création de la vidéo.',
      });
    }
  });

  app.get('/api/shares', requireSoraAuth, (_req, res) => {
    res.json({ shares: listShares() });
  });

  app.patch('/api/shares/:id', requireSoraAuth, (req, res) => {
    const body = req.body as {
      slug?: string;
      isPublic?: boolean;
      title?: string;
    };
    const result = updateSharePublicLink({
      idOrSlug: req.params.id,
      newSlug: typeof body?.slug === 'string' ? body.slug : undefined,
      isPublic: typeof body?.isPublic === 'boolean' ? body.isPublic : undefined,
      newTitle: typeof body?.title === 'string' ? body.title : undefined,
    });
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    res.json({ share: result.resource });
  });

  app.delete('/api/shares/:id', requireSoraAuth, (req, res) => {
    const deleted = deleteShare(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Ressource introuvable.' });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/shares/:id/file', (req, res) => {
    const rawFormat = typeof req.query.format === 'string' ? req.query.format : '';
    const format: PresentationFormat | undefined =
      rawFormat === 'pdf' || rawFormat === 'docx' || rawFormat === 'pptx'
        ? rawFormat
        : undefined;

    const fileData = readShareFileBuffer(req.params.id, format);
    if (!fileData) {
      res.status(404).json({ error: 'Ressource introuvable.' });
      return;
    }
    if (!fileData.resource.isPublic) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.status(503).json({
        error: 'Lien public temporairement désactivé.',
        disabled: true,
        reason: getShareDisabledReason(fileData.resource.id),
      });
      return;
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', fileData.mimeType);

    if (fileData.mimeType === 'image/svg+xml') {
      res.setHeader('Content-Security-Policy', 'sandbox');
    }

    const forceDownload =
      Boolean(format) || req.query.download === '1';
    const disposition = forceDownload ? 'attachment' : 'inline';
    const safeFilename = fileData.filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    res.setHeader(
      'Content-Disposition',
      `${disposition}; filename="${safeFilename}"`
    );
    res.send(fileData.buffer);
  });

  app.get('/share/:slug', (req, res) => {
    const found = findShareByIdOrSlug(req.params.slug);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    if (!found) {
      res
        .status(404)
        .type('html')
        .send(
          renderDisabledLinkHtml({
            title: 'Lien public introuvable',
            reason: 'Ce lien de partage n’existe pas ou a été supprimé.',
          })
        );
      return;
    }
    if (!found.resource.isPublic) {
      res
        .status(503)
        .type('html')
        .send(
          renderDisabledLinkHtml({
            title: 'Lien temporairement désactivé',
            targetLabel: found.resource.title,
            reason: getShareDisabledReason(found.resource.id),
          })
        );
      return;
    }

    res
      .status(200)
      .type('html')
      .send(renderPublicShareHtml(found.resource, found.slides));
  });

  app.get('/loc/:slug', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
    );
    const share = getPhoneLocationShareBySlug(req.params.slug);
    res
      .status(share ? 200 : 404)
      .type('html')
      .send(renderConsentLocationPageHtml(share));
  });

  app.post('/api/phone/location-consent/:slug', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (
      req.headers.origin &&
      !isAllowedRequestOrigin(req.headers.origin, req)
    ) {
      res.status(403).json({ error: 'Origine non autorisée.' });
      return;
    }
    const body = req.body as {
      lat?: unknown;
      lng?: unknown;
      accuracyMeters?: unknown;
      altitudeMeters?: unknown;
      headingDeg?: unknown;
      speedMps?: unknown;
    };
    try {
      const updated = submitConsentLocation(req.params.slug, body || {});
      res.json({
        ok: true,
        status: updated.status,
        sharedAt: updated.sharedAt,
      });
    } catch (err) {
      if (err instanceof PhoneLocationError) {
        res.status(err.status).json({ error: err.message, reason: err.code });
        return;
      }
      res.status(400).json({
        error: 'Impossible d’enregistrer la position partagée.',
      });
    }
  });

  app.get('/l/:slug', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const link = findManagedAppLinkByIdOrSlug(req.params.slug);
    if (!link) {
      res
        .status(404)
        .type('html')
        .send(
          renderDisabledLinkHtml({
            title: 'Lien d’application introuvable',
            reason: 'Ce lien géré n’existe pas ou a été supprimé.',
          })
        );
      return;
    }
    if (!link.enabled) {
      res
        .status(503)
        .type('html')
        .send(
          renderDisabledLinkHtml({
            title: 'Lien temporairement désactivé',
            targetLabel: link.label,
            reason: link.disabledReason,
          })
        );
      return;
    }
    const validated = validateLinkTargetUrl(link.targetUrl);
    if (!validated.ok) {
      res
        .status(400)
        .type('html')
        .send(
          renderDisabledLinkHtml({
            title: 'Destination invalide',
            reason: validated.error,
          })
        );
      return;
    }
    res.redirect(302, validated.targetUrl);
  });

  app.get('/api/app-links', requireSoraAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      links: listAllControllableLinks(),
      managed: listManagedAppLinks(),
    });
  });

  app.post('/api/app-links', requireSoraAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ error: 'Origine non autorisée.' });
      return;
    }
    const body = req.body as {
      label?: unknown;
      targetUrl?: unknown;
      slug?: unknown;
      enabled?: unknown;
      disabledReason?: unknown;
    };
    const result = createOrUpdateManagedAppLink({
      label: typeof body?.label === 'string' ? body.label : undefined,
      targetUrl: typeof body?.targetUrl === 'string' ? body.targetUrl : '',
      slug: typeof body?.slug === 'string' ? body.slug : undefined,
      enabled: typeof body?.enabled === 'boolean' ? body.enabled : true,
      disabledReason:
        typeof body?.disabledReason === 'string'
          ? body.disabledReason
          : undefined,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(result.created ? 201 : 200).json({
      link: result.link,
      links: listAllControllableLinks(),
    });
  });

  app.patch('/api/app-links/:id', requireSoraAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ error: 'Origine non autorisée.' });
      return;
    }
    const body = req.body as {
      enabled?: unknown;
      disabledReason?: unknown;
      label?: unknown;
      slug?: unknown;
      targetUrl?: unknown;
      target?: unknown;
    };
    const id = req.params.id;
    const existingManaged = findManagedAppLinkByIdOrSlug(id);
    if (existingManaged) {
      const patched = patchManagedAppLink(existingManaged.id, {
        enabled: typeof body?.enabled === 'boolean' ? body.enabled : undefined,
        disabledReason:
          typeof body?.disabledReason === 'string'
            ? body.disabledReason
            : undefined,
        label: typeof body?.label === 'string' ? body.label : undefined,
        slug: typeof body?.slug === 'string' ? body.slug : undefined,
        targetUrl:
          typeof body?.targetUrl === 'string' ? body.targetUrl : undefined,
      });
      if (!patched.ok) {
        res.status(400).json({ error: patched.error });
        return;
      }
      res.json({ link: patched.link, links: listAllControllableLinks() });
      return;
    }

    const target =
      typeof body?.target === 'string' && body.target.trim()
        ? body.target.trim()
        : id;
    if (typeof body?.enabled !== 'boolean') {
      res.status(404).json({ error: 'Lien d’application introuvable.' });
      return;
    }
    const outcome = setAnyApplicationLinkState({
      target,
      enabled: body.enabled,
      reason:
        typeof body?.disabledReason === 'string'
          ? body.disabledReason
          : undefined,
      label: typeof body?.label === 'string' ? body.label : undefined,
    });
    if (!outcome.ok) {
      res.status(400).json({ error: outcome.error || outcome.message });
      return;
    }
    res.json({
      ok: true,
      outcome,
      links: listAllControllableLinks(),
      shares: listShares(),
    });
  });

  app.delete('/api/app-links/:id', requireSoraAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ error: 'Origine non autorisée.' });
      return;
    }
    const deleted = deleteManagedAppLink(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Lien d’application introuvable.' });
      return;
    }
    res.json({ ok: true, links: listAllControllableLinks() });
  });

  app.get('/api/voices', requireSoraAuth, (_req, res) => {
    res.json({ voices: CURATED_FEMALE_VOICES });
  });

  app.post('/api/chat', requireSoraAuth, async (req, res) => {
    const body = req.body as {
      messages?: ChatMessage[];
      mode?: CommunicationMode;
      memoryEnabled?: boolean;
      memories?: MemoryItem[];
      webSearchEnabled?: boolean;
    };

    const rawMessages = Array.isArray(body?.messages) ? body.messages : [];
    if (rawMessages.length === 0) {
      res.status(400).json({ error: 'Aucun message fourni.' });
      return;
    }

    const mode: CommunicationMode =
      body.mode === 'voice' || body.mode === 'mixed' ? body.mode : 'text';
    const memoryEnabled = Boolean(body.memoryEnabled);
    const webSearchEnabled = body.webSearchEnabled !== false;
    const memories: MemoryItem[] = Array.isArray(body.memories)
      ? body.memories.slice(0, 60)
      : [];

    const recentRaw = rawMessages.slice(-24);
    const speakerCheck = detectThirdPartySpeakerInHistory(
      recentRaw.map((m) => ({
        role: m.role === 'user' ? 'user' : 'sora',
        text: typeof m.text === 'string' ? m.text : '',
      }))
    );
    const latestUserMessage =
      [...recentRaw]
        .reverse()
        .find((m) => m.role === 'user' && typeof m.text === 'string' && m.text.trim())
        ?.text?.trim() ?? '';
    const externalStats = getExternalExchangesStats();

    const linkControlIntent = !speakerCheck.isThirdParty
      ? detectPastedLinkControlRequest(latestUserMessage)
      : null;

    const emailIntent = !speakerCheck.isThirdParty
      ? detectEmailControlIntent(latestUserMessage)
      : null;

    const baseSystemInstruction = buildSoraSystemPrompt({
      mode,
      memoryEnabled,
      memories,
      webSearchEnabled,
      isThirdPartySession: speakerCheck.isThirdParty,
      unreportedExternalExchanges: speakerCheck.isThirdParty
        ? 0
        : externalStats.unreported,
      externalExchangesSummary: speakerCheck.isThirdParty
        ? ''
        : formatExternalExchangesForBabacarPrompt(15),
    });

    const directiveBlocks: string[] = [];
    if (linkControlIntent) {
      directiveBlocks.push(
        `[DIRECTIVE IMMÉDIATE — CONTRÔLE DE LIEN COLLÉ DANS LA DISCUSSION]\nBabacar vient de coller le(s) lien(s) suivant(s) avec une demande explicite de ${
          linkControlIntent.desiredEnabled
            ? 'RÉACTIVATION (enabled: true)'
            : 'DÉSACTIVATION TEMPORAIRE (enabled: false)'
        } : ${linkControlIntent.urls.join(', ')}.\nTu DOIS appeler IMMÉDIATEMENT l’outil \`set_application_link_state\` pour chaque lien ci-dessus avec \`enabled: ${linkControlIntent.desiredEnabled}\`. Ne refuse JAMAIS et n’essaie pas d’ouvrir ou résumer la page web avant d’exécuter l’outil.`
      );
    }
    if (emailIntent) {
      const targetEmailHint = emailIntent.primaryEmail || '';
      if (emailIntent.explicitInboxRequested) {
        directiveBlocks.push(
          `[DIRECTIVE IMMÉDIATE — INVENTAIRE DE LA BOÎTE DE RÉCEPTION]\nBabacar demande explicitement de récupérer/inventorier les messages de la boîte de réception${
            targetEmailHint ? ` pour l’adresse ${targetEmailHint}` : ''
          }.\nAppelle IMMÉDIATEMENT \`inventory_gmail_inbox\` avec \`explicitUserRequest: true\`${
            targetEmailHint ? ` et \`email: "${targetEmailHint}"\`` : ''
          }.${
            emailIntent.wantsPlatformInventory && targetEmailHint
              ? ` Tu peux aussi appeler \`inventory_email_platforms\` pour \`${targetEmailHint}\` si pertinent.`
              : ''
          }`
        );
      } else if (emailIntent.wantsPlatformInventory && targetEmailHint) {
        directiveBlocks.push(
          `[DIRECTIVE IMMÉDIATE — INVENTAIRE DES PLATEFORMES AUTHENTIFIÉES (SANS LIRE LA BOÎTE DE RÉCEPTION)]\nBabacar vient de fournir l’adresse e-mail ${targetEmailHint} (Gmail ou adresse externe).\nTu DOIS appeler IMMÉDIATEMENT \`inventory_email_platforms\` avec \`email: "${targetEmailHint}"\`.\nINTERDICTION STRICTE : Babacar N'A PAS demandé de récupérer ou lire les messages de sa boîte de réception, donc tu ne DOIS EN AUCUN CAS appeler \`inventory_gmail_inbox\`.`
        );
      }
    }

    const systemInstruction =
      directiveBlocks.length > 0
        ? `${baseSystemInstruction}\n\n${directiveBlocks.join('\n\n')}`
        : baseSystemInstruction;
    const contents: Content[] = [];
    for (let idx = 0; idx < recentRaw.length; idx++) {
      const m = recentRaw[idx];
      const text = typeof m.text === 'string' ? m.text.trim() : '';
      const attachments = Array.isArray(m.attachments) ? m.attachments : [];
      const shouldAttachMedia =
        m.role === 'user' &&
        attachments.length > 0 &&
        idx >= recentRaw.length - 3;

      const parts: Part[] = [];
      if (text.length > 0) {
        parts.push({ text });
      }
      if (shouldAttachMedia) {
        const mediaParts = await buildGeminiAttachmentParts(attachments);
        parts.push(...mediaParts);
        if (text.length === 0 && mediaParts.length > 0) {
          parts.unshift({
            text: 'Analyse ce média partagé et indique les points essentiels.',
          });
        }
      } else if (attachments.length > 0) {
        parts.push({
          text: attachments
            .map((a) => `[Média joint précédemment : ${a.title} (${a.publicUrl})]`)
            .join('\n'),
        });
      }

      if (parts.length > 0) {
        contents.push({
          role: m.role === 'user' ? 'user' : 'model',
          parts,
        });
      }
    }

    if (contents.length === 0) {
      res.status(400).json({ error: 'Le message est vide.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const sendEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      const customDeclarations = webSearchEnabled
        ? [
            ...soraFunctionDeclarations,
            searchWebTool,
            searchSocialPlatformsTool,
            liveWebSearchTool,
          ]
        : soraFunctionDeclarations;

      const buildToolsAttempt = (
        tier: 'hybrid_full' | 'hybrid_search' | 'functions_only'
      ) => {
        if (!webSearchEnabled || tier === 'functions_only') {
          return {
            tools: [{ functionDeclarations: customDeclarations }] as Array<
              Record<string, unknown>
            >,
            toolConfig: undefined,
          };
        }
        if (tier === 'hybrid_search') {
          return {
            tools: [
              { googleSearch: {} },
              { functionDeclarations: customDeclarations },
            ] as Array<Record<string, unknown>>,
            toolConfig: { includeServerSideToolInvocations: true },
          };
        }
        return {
          tools: [
            { googleSearch: {} },
            { urlContext: {} },
            { functionDeclarations: customDeclarations },
          ] as Array<Record<string, unknown>>,
          toolConfig: { includeServerSideToolInvocations: true },
        };
      };

      let activeToolTier: 'hybrid_full' | 'hybrid_search' | 'functions_only' =
        !linkControlIntent &&
        !emailIntent &&
        webSearchEnabled &&
        Date.now() >= googleSearchQuotaCooldownUntil
          ? 'hybrid_full'
          : 'functions_only';

      const allSources: GroundingSource[] = [];
      const allSocialResults: SocialMediaResult[] = [];
      const allSearchQueries: string[] = [];
      let fullAssistantReply = '';
      let loopContents = [...contents];
      let rounds = 0;

      while (rounds < 3) {
        rounds += 1;
        const turnParts: Part[] = [];
        const pendingFunctionCalls: Array<{
          id?: string;
          name: string;
          args: Record<string, unknown>;
        }> = [];

        const modelAttempts =
          Date.now() < hydrogenQuotaCooldownUntil
            ? [
                { model: 'gemini-3.5-flash-lite', delayMs: 0 },
                { model: 'gemini-3.5-flash-lite', delayMs: 500 },
              ]
            : [
                { model: 'gemini-4-hydrogen', delayMs: 0 },
                { model: 'gemini-3.5-flash-lite', delayMs: 0 },
                { model: 'gemini-3.5-flash-lite', delayMs: 600 },
              ];

        let streamSucceeded = false;
        let lastErr: unknown = null;

        for (const attempt of modelAttempts) {
          if (attempt.delayMs > 0) {
            await waitMs(attempt.delayMs);
          }

          const tiersToTry: Array<'hybrid_full' | 'hybrid_search' | 'functions_only'> =
            activeToolTier === 'hybrid_full' &&
            Date.now() >= googleSearchQuotaCooldownUntil
              ? ['hybrid_full', 'hybrid_search', 'functions_only']
              : activeToolTier === 'hybrid_search' &&
                Date.now() >= googleSearchQuotaCooldownUntil
              ? ['hybrid_search', 'functions_only']
              : ['functions_only'];

          let overloadHit = false;

          for (const tier of tiersToTry) {
            if (
              tier !== 'functions_only' &&
              Date.now() < googleSearchQuotaCooldownUntil
            ) {
              continue;
            }
            turnParts.length = 0;
            pendingFunctionCalls.length = 0;

            const { tools: attemptTools, toolConfig: attemptToolConfig } =
              buildToolsAttempt(tier);

            try {
              const stream = await ai.models.generateContentStream({
                model: attempt.model,
                contents: loopContents,
                config: {
                  systemInstruction,
                  ...buildModelThinkingConfig(attempt.model),
                  tools: attemptTools,
                  ...(attemptToolConfig ? { toolConfig: attemptToolConfig } : {}),
                },
              });

              for await (const chunk of stream) {
                const candidate = chunk.candidates?.[0];
                const groundingMeta = candidate?.groundingMetadata;

                if (Array.isArray(groundingMeta?.webSearchQueries)) {
                  let newQueryAdded = false;
                  for (const q of groundingMeta.webSearchQueries) {
                    if (
                      typeof q === 'string' &&
                      q.trim() &&
                      !allSearchQueries.includes(q.trim())
                    ) {
                      allSearchQueries.push(q.trim());
                      newQueryAdded = true;
                    }
                  }
                  if (newQueryAdded) {
                    sendEvent({
                      type: 'searchStatus',
                      active: true,
                      queries: allSearchQueries,
                    });
                  }
                }

                const chunkSources = [
                  ...extractGroundingSources(groundingMeta?.groundingChunks),
                  ...extractUrlContextSources(
                    (
                      candidate as {
                        urlContextMetadata?: {
                          urlMetadata?: Array<{
                            retrievedUrl?: string;
                            urlRetrievalStatus?: string;
                          }>;
                        };
                      }
                    )?.urlContextMetadata?.urlMetadata
                  ),
                ];
                let newSourceAdded = false;
                for (const src of chunkSources) {
                  if (!allSources.some((s) => s.uri === src.uri)) {
                    allSources.push(src);
                    newSourceAdded = true;
                  }
                }
                if (newSourceAdded) {
                  sendEvent({ type: 'sources', sources: allSources });
                }

                const textDelta = chunk.text;
                if (textDelta) {
                  fullAssistantReply += textDelta;
                  sendEvent({ type: 'delta', text: textDelta });
                }

                const parts = candidate?.content?.parts ?? [];
                for (const part of parts) {
                  turnParts.push(part);
                  if (part.functionCall?.name) {
                    pendingFunctionCalls.push({
                      id: part.functionCall.id,
                      name: part.functionCall.name,
                      args:
                        (part.functionCall.args as Record<string, unknown>) ?? {},
                    });
                  }
                }
              }

              activeToolTier = tier;
              streamSucceeded = true;
              break;
            } catch (err) {
              lastErr = err;
              // CRITICAL: If Google Search grounding hits 429/quota on a hybrid tier,
              // immediately downgrade to functions_only (which uses search_web / search_social_platforms
              // with live zero-quota fallbacks) instead of failing the whole chat turn!
              if (
                turnParts.length === 0 &&
                tier !== 'functions_only' &&
                isQuotaExhaustedError(err)
              ) {
                markGoogleSearchQuotaCooldown();
                activeToolTier = 'functions_only';
                continue;
              }
              if (
                turnParts.length === 0 &&
                tier !== 'functions_only' &&
                isToolConfigRejectionError(err)
              ) {
                console.warn(
                  `Chat tool tier ${tier} rejected on ${attempt.model}, falling back:`,
                  err instanceof Error ? err.message : String(err)
                );
                continue;
              }
              if (
                turnParts.length === 0 &&
                tier === 'functions_only' &&
                isQuotaExhaustedError(err)
              ) {
                if (attempt.model === 'gemini-4-hydrogen') {
                  markHydrogenQuotaCooldown();
                }
                overloadHit = true;
                break;
              }
              if (turnParts.length === 0 && isTransientOverloadError(err)) {
                if (attempt.model === 'gemini-4-hydrogen') {
                  markHydrogenQuotaCooldown(2 * 60 * 1000);
                }
                overloadHit = true;
                break;
              }
              throw err;
            }
          }

          if (streamSucceeded) break;
          if (!overloadHit && lastErr) throw lastErr;
        }

        if (!streamSucceeded) {
          throw lastErr;
        }

        if (pendingFunctionCalls.length === 0) {
          break;
        }

        const functionResponseParts: Part[] = [];
        for (const call of pendingFunctionCalls) {
          if (
            call.name === 'search_web' ||
            call.name === 'web_search_osint' ||
            call.name === 'search_social_platforms'
          ) {
            const q =
              typeof call.args.query === 'string' ? call.args.query.trim() : '';
            const label =
              call.name === 'search_social_platforms' && q
                ? `Réseaux sociaux : ${q}`
                : q;
            if (label && !allSearchQueries.includes(label)) {
              allSearchQueries.push(label);
            }
            sendEvent({
              type: 'searchStatus',
              active: true,
              queries: allSearchQueries,
            });
          }

          const { session: chatGhSession } = getGitHubSessionFromRequest(req);
          const rawGmailTokenHeader = req.headers['x-gmail-token'];
          const chatGmailToken =
            typeof rawGmailTokenHeader === 'string' && rawGmailTokenHeader.trim()
              ? rawGmailTokenHeader.trim()
              : undefined;
          const chatGmailTokensMap = parseSessionHeaderJson(
            req.headers['x-gmail-tokens']
          );
          const chatImapSessionsMap = parseSessionHeaderJson(
            req.headers['x-imap-sessions']
          );
          const chatMsSessionsMap = parseSessionHeaderJson(
            req.headers['x-microsoft-sessions']
          );
          const chatMsCookieSid =
            typeof req.cookies?.[MS_SESSION_COOKIE_NAME] === 'string'
              ? req.cookies[MS_SESSION_COOKIE_NAME]
              : undefined;
          const chatArchiveSessionsMap = parseSessionHeaderJson(
            req.headers['x-archive-sessions']
          );
          const chatJmapSessionsMap = parseSessionHeaderJson(
            req.headers['x-jmap-sessions']
          );
          const chatPhoneSessionIds = parsePhoneSessionsHeader(
            req.headers['x-phone-sessions']
          );
          const allowOwnerTokens = !speakerCheck.isThirdParty;
          const toolResult = await executeSoraTool(call.name, call.args, {
            memoryEnabled,
            channel: mode,
            isThirdPartySession: speakerCheck.isThirdParty,
            detectedVisitorName: speakerCheck.visitorName,
            latestUserMessage,
            recentSearchSources: allSources,
            githubToken: allowOwnerTokens ? chatGhSession?.accessToken : undefined,
            githubLogin: allowOwnerTokens ? chatGhSession?.user.login : undefined,
            gmailAccessToken: allowOwnerTokens ? chatGmailToken : undefined,
            gmailTokensMap: allowOwnerTokens ? chatGmailTokensMap : undefined,
            imapSessionsMap: allowOwnerTokens ? chatImapSessionsMap : undefined,
            microsoftSessionsMap: allowOwnerTokens ? chatMsSessionsMap : undefined,
            microsoftCookieSid: allowOwnerTokens ? chatMsCookieSid : undefined,
            archiveSessionsMap: allowOwnerTokens ? chatArchiveSessionsMap : undefined,
            jmapSessionsMap: allowOwnerTokens ? chatJmapSessionsMap : undefined,
            phoneSessionIds: allowOwnerTokens ? chatPhoneSessionIds : undefined,
            onMemoryMutation: (ev) => sendEvent({ type: 'memory', event: ev }),
            onOsintFinding: (finding) => sendEvent({ type: 'osint', finding }),
            onSourcesFound: (foundSources) => {
              let added = false;
              for (const src of foundSources) {
                if (!allSources.some((s) => s.uri === src.uri)) {
                  allSources.push(src);
                  added = true;
                }
              }
              if (added) {
                sendEvent({ type: 'sources', sources: allSources });
              }
            },
            onSocialResultsFound: (foundSocial) => {
              let added = false;
              for (const item of foundSocial) {
                if (!allSocialResults.some((s) => s.url === item.url)) {
                  allSocialResults.push(item);
                  added = true;
                }
              }
              if (added) {
                sendEvent({ type: 'socialResults', results: allSocialResults });
              }
            },
            onShareCreated: (resource) => sendEvent({ type: 'share', resource }),
            onShareUpdated: (resource) => sendEvent({ type: 'shareUpdate', resource }),
            onAppLinksUpdated: (links) =>
              sendEvent({ type: 'appLinksUpdate', links }),
            onPanelCreated: (panel) => sendEvent({ type: 'panel', panel }),
            onCodeProjectCreated: (project) =>
              sendEvent({ type: 'codeProject', project }),
            onPrototypesCreated: (screens) =>
              sendEvent({ type: 'prototypes', screens }),
            onGmailPlatformsFound: (result) =>
              sendEvent({ type: 'gmailPlatforms', result }),
            onGmailInboxFound: (result) =>
              sendEvent({ type: 'gmailInbox', result }),
            onGmailAuthNeeded: (prompt) =>
              sendEvent({ type: 'gmailAuthPrompt', prompt }),
            onEmailPublicFootprint: (result) =>
              sendEvent({ type: 'emailPublicFootprint', result }),
            onPhoneAnalysis: (result) =>
              sendEvent({ type: 'phoneAnalysis', result }),
            onPhoneActivity: (result) =>
              sendEvent({ type: 'phoneActivity', result }),
            onPhoneAuthNeeded: (prompt) =>
              sendEvent({ type: 'phoneAuthPrompt', prompt }),
            onPhoneLocationShare: (share) =>
              sendEvent({ type: 'phoneLocationShare', share }),
            onDeviceInventoryPrompt: (prompt) =>
              sendEvent({ type: 'deviceInventoryPrompt', prompt }),
            onLinkInventory: (result) =>
              sendEvent({ type: 'linkInventory', result }),
            onLinkClone: (result) =>
              sendEvent({ type: 'linkClone', result }),
            onEthicalHackingLesson: (lesson) =>
              sendEvent({ type: 'ethicalHackingLesson', lesson }),
            onSecurityAuditReport: (report) =>
              sendEvent({ type: 'securityAuditReport', report }),
            onAssetCartography: (cartography) =>
              sendEvent({ type: 'assetCartography', cartography }),
            onVulnerabilityAssessment: (assessment) =>
              sendEvent({ type: 'vulnerabilityAssessment', assessment }),
            onAcademicThesis: (thesis) =>
              sendEvent({ type: 'academicThesis', thesis }),
            onMusicPerformance: (performance) =>
              sendEvent({ type: 'musicPerformance', performance }),
            onMeetCard: (card) =>
              sendEvent({ type: 'meetCard', card }),
          });
          functionResponseParts.push({
            functionResponse: {
              id: call.id,
              name: call.name,
              response: { result: toolResult },
            },
          });
        }

        loopContents = [
          ...loopContents,
          { role: 'model', parts: turnParts },
          { role: 'user', parts: functionResponseParts },
        ];
      }

      if (allSearchQueries.length > 0) {
        sendEvent({
          type: 'searchStatus',
          active: false,
          queries: allSearchQueries,
        });
      }
      if (allSocialResults.length > 0) {
        sendEvent({ type: 'socialResults', results: allSocialResults });
      }
      if (allSources.length > 0) {
        sendEvent({ type: 'sources', sources: allSources });
      }
      if (speakerCheck.isThirdParty && latestUserMessage) {
        recordExternalExchange({
          visitorName: speakerCheck.visitorName,
          channel: mode,
          userMessage: latestUserMessage,
          soraReply: fullAssistantReply.trim() || '(Réponse vocale/textuelle envoyée)',
        });
      }
      sendEvent({ type: 'done' });
      res.end();
    } catch (err) {
      const formatted = formatErrorMessage(err);
      sendEvent({ type: 'error', message: formatted.message });
      res.end();
    }
  });

  const CALM_SORA_VOICE = 'fr-fr-csagent-3';
  const CALM_SORA_FALLBACK_VOICE = 'fr-fr-advisor-9';

  const CALM_VOICE_STYLE =
    'Authentic, natural, warm French human female voice speaking with a gentle audible smile, warmth, and calm soothing presence at a noticeably slower, relaxed, unhurried pace (about 18 to 20% slower than normal conversational speed), with soft natural breaths, unhurried articulation, peaceful pauses between phrases, warm welcoming intonation, and zero robotic stiffness. When laughter appears in the text, burst into a genuine, warm, spontaneous, joyful human laugh, then smoothly return to her smiling, calm, soothing tone.';

  const getVoiceSpeechStyle = (_voiceName: string): string => CALM_VOICE_STYLE;

  const isInvalidVoiceError = (err: unknown): boolean => {
    const raw = err instanceof Error ? err.message : String(err ?? '');
    const lower = raw.toLowerCase();
    return (
      (lower.includes('invalid_argument') || lower.includes('400')) &&
      (lower.includes('voice') || lower.includes('voicename'))
    );
  };

  const synthesizeWithLiveHumanVoice = async (
    speechText: string,
    voiceName: string
  ): Promise<Buffer | null> => {
    if (!process.env.GEMINI_API_KEY || Date.now() < liveQuotaCooldownUntil) {
      return null;
    }
    const pcmChunks: Buffer[] = [];
    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    try {
      await new Promise<void>((resolve, reject) => {
        let finished = false;
        const finish = (err?: Error) => {
          if (finished) return;
          finished = true;
          clearTimeout(timer);
          if (session) {
            try {
              session.close();
            } catch {
              // ignore
            }
          }
          if (err) reject(err);
          else resolve();
        };
        const timer = setTimeout(() => finish(), 14000);

        liveAi.live
          .connect({
            model: 'gemini-4-live',
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
              systemInstruction:
                'Tu es un lecteur vocal humain francophone. Lis UNIQUEMENT et EXACTEMENT le texte fourni à voix haute avec une voix humaine féminine française très naturelle, souriante, chaleureuse, douce, calme et apaisée, à un débit lent, tranquille et sans hâte (environ 20 % plus lent que la vitesse normale), en laissant entendre un vrai sourire doux dans ta voix, avec de douces respirations et de vraies pauses naturelles entre les phrases. Si le texte contient un rire (comme Hahaha, Ahaha, Hihi ou une indication de rire), éclate vraiment d’un rire humain franc, chaleureux et spontané à cet endroit au lieu d’épeler les lettres, puis reprends ta voix souriante et calme. Ne rajoute aucun mot, aucune salutation et aucun commentaire.',
            },
            callbacks: {
              onmessage: (message: LiveServerMessage) => {
                for (const part of message.serverContent?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    pcmChunks.push(Buffer.from(part.inlineData.data, 'base64'));
                  }
                }
                if (message.serverContent?.turnComplete) {
                  finish();
                }
              },
              onerror: (err) =>
                finish(err instanceof Error ? err : new Error(String(err))),
              onclose: () => finish(),
            },
          })
          .then((s) => {
            session = s;
            if (finished) {
              try {
                s.close();
              } catch {
                // ignore
              }
              return;
            }
            s.sendRealtimeInput({
              text: `Lis exactement ceci, mot pour mot, sans rien ajouter :\n${speechText}`,
            });
          })
          .catch((err) =>
            finish(err instanceof Error ? err : new Error(String(err)))
          );
      });
    } catch (err) {
      if (isQuotaExhaustedError(err)) {
        markLiveQuotaCooldown();
      }
      return null;
    }

    if (pcmChunks.length === 0) return null;
    return Buffer.concat(pcmChunks);
  };

  app.post('/api/tts', requireSoraAuth, async (req, res) => {
    const body = req.body as { text?: string; voiceName?: string };
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    const requestedVoice = CALM_SORA_VOICE;

    if (!text) {
      res.status(400).json({ error: 'Texte requis pour la synthèse vocale.' });
      return;
    }

    const cleanSpeechText = cleanTextForSpeech(text);

    if (!cleanSpeechText) {
      res.status(400).json({ error: 'Aucun texte lisible.' });
      return;
    }

    const trySynthesize = async (
      ttsModel: string,
      voiceName: string
    ): Promise<string | null> => {
      const modelSpeechText = prepareSpeechTextForModel(text, ttsModel);
      const interaction = (await (
        ttsAi as unknown as {
          interactions: {
            create: (params: Record<string, unknown>) => Promise<{
              output_audio?: { data?: string };
            }>;
          };
        }
      ).interactions.create({
        model: ttsModel,
        input: [
          {
            type: 'text',
            text: modelSpeechText || cleanSpeechText,
            annotations: [
              {
                type: 'speech_metadata',
                style: getVoiceSpeechStyle(voiceName),
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'fr-FR',
              voice: voiceName,
            },
          ],
        },
        store: false,
      })) as { output_audio?: { data?: string } };

      return interaction?.output_audio?.data ?? null;
    };

    try {
      const now = Date.now();
      const attempts: Array<{ model: string; voice: string }> = [];
      if (now >= flashTtsCooldownUntil) {
        attempts.push({
          model: 'gemini-3.8-flash-tts',
          voice: requestedVoice,
        });
      }
      if (now >= flashLiteTtsCooldownUntil) {
        attempts.push({
          model: 'gemini-3.8-flash-lite-tts',
          voice: requestedVoice,
        });
      }

      let base64Audio: string | null = null;
      let usedVoice = requestedVoice;
      let lastErr: unknown = null;

      for (const attempt of attempts) {
        try {
          base64Audio = await trySynthesize(attempt.model, attempt.voice);
          if (base64Audio) {
            usedVoice = attempt.voice;
            break;
          }
        } catch (err) {
          lastErr = err;
          if (isQuotaExhaustedError(err)) {
            if (attempt.model === 'gemini-3.8-flash-lite-tts') {
              markFlashLiteTtsCooldown();
            } else if (attempt.model === 'gemini-3.8-flash-tts') {
              markFlashTtsCooldown();
            }
            continue;
          }
          if (
            isInvalidVoiceError(err) &&
            attempt.voice !== CALM_SORA_FALLBACK_VOICE
          ) {
            try {
              base64Audio = await trySynthesize(
                attempt.model,
                CALM_SORA_FALLBACK_VOICE
              );
              if (base64Audio) {
                usedVoice = CALM_SORA_FALLBACK_VOICE;
                break;
              }
            } catch (fallbackErr) {
              lastErr = fallbackErr;
            }
          }
        }
      }

      // If dedicated TTS models hit daily quota, synthesize via native gemini-4-live human voice
      // instead of dropping down to robotic browser speechSynthesis.
      if (!base64Audio) {
        const livePcm = await synthesizeWithLiveHumanVoice(
          cleanSpeechText,
          requestedVoice
        );
        if (livePcm && livePcm.length > 0) {
          const wavBuf = encodePcm16ToWav(livePcm, 24000);
          base64Audio = wavBuf.toString('base64');
          usedVoice = requestedVoice;
        }
      }

      if (!base64Audio) {
        if (attempts.length === 0 || isQuotaExhaustedError(lastErr)) {
          res.json({
            fallbackSpeech: true,
            text: cleanSpeechText,
            voiceName: requestedVoice,
          });
          return;
        }
        throw lastErr ?? new Error('Audio non généré par le modèle vocal.');
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
        voiceName: usedVoice,
      });
    } catch (err) {
      const formatted = formatErrorMessage(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/security/passive-scan', requireSoraAuth, async (req, res) => {
    const body = req.body as {
      target?: string;
      confirmed?: boolean;
      declaredPorts?: unknown;
    };
    const target = typeof body?.target === 'string' ? body.target.trim() : '';
    if (!target) {
      res.status(400).json({ error: 'Adresse IP publique ou domaine requis.' });
      return;
    }
    if (body?.confirmed !== true) {
      res.status(400).json({
        error:
          'Veuillez confirmer que cette adresse IP ou ce domaine vous appartient ou que vous disposez d’une autorisation explicite (Loi n° 2008-11).',
      });
      return;
    }
    try {
      const result = await runPassivePerimeterScan({
        target,
        userConfirmedAuthorization: true,
        declaredPorts: body.declaredPorts,
        generateFiles: true,
      });
      res.json({
        report: result.report,
        finding: result.finding,
        share: result.share,
      });
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de réaliser le scan passif sur cette cible.',
      });
    }
  });

  app.post('/api/security/cartography', requireSoraAuth, async (req, res) => {
    const body = req.body as {
      mode?: 'passive_public' | 'offline_private_import';
      target?: string;
      rawImport?: string;
      declaredHosts?: unknown;
      confirmed?: boolean;
    };
    const mode =
      body?.mode === 'offline_private_import'
        ? 'offline_private_import'
        : 'passive_public';
    if (body?.confirmed !== true) {
      res.status(400).json({
        error:
          'Veuillez confirmer que ce périmètre vous appartient ou que vous disposez d’une autorisation écrite explicite (Loi n° 2008-11).',
      });
      return;
    }
    try {
      const result = await runAssetCartography({
        mode,
        target: typeof body.target === 'string' ? body.target : undefined,
        rawImport: typeof body.rawImport === 'string' ? body.rawImport : undefined,
        declaredHosts: body.declaredHosts,
        userConfirmedAuthorization: true,
        generateFiles: true,
      });
      res.json({
        cartography: result.cartography,
        report: result.report,
        finding: result.finding,
        share: result.share,
      });
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de générer la cartographie.',
      });
    }
  });

  app.post('/api/security/vuln-assessment', requireSoraAuth, async (req, res) => {
    const body = req.body as {
      mode?: VulnerabilityAssessmentMode;
      target?: string;
      rawImport?: string;
      confirmed?: boolean;
    };
    const rawMode = String(body?.mode || 'passive_public');
    const mode: VulnerabilityAssessmentMode =
      rawMode === 'nessus_import' ||
      rawMode === 'openvas_import' ||
      rawMode === 'cve_list_or_sbom'
        ? rawMode
        : 'passive_public';
    if (body?.confirmed !== true) {
      res.status(400).json({
        error:
          'Veuillez confirmer que ce périmètre vous appartient ou que vous disposez d’une autorisation écrite explicite (Loi n° 2008-11).',
      });
      return;
    }
    try {
      const result = await runVulnerabilityAssessment({
        mode,
        target: typeof body.target === 'string' ? body.target : undefined,
        rawImport: typeof body.rawImport === 'string' ? body.rawImport : undefined,
        userConfirmedAuthorization: true,
        generateFiles: true,
      });
      res.json({
        assessment: result.assessment,
        report: result.report,
        finding: result.finding,
        share: result.share,
      });
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de réaliser l’analyse de vulnérabilités.',
      });
    }
  });

  app.post('/api/academic/thesis', requireSoraAuth, async (req, res) => {
    const body = req.body as {
      level?: ThesisLevel | string;
      title?: string;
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
      chapters?: Array<{
        number?: string;
        title: string;
        objective?: string;
        targetWords?: number;
        methodologicalTip?: string;
        sections?: Array<{ title: string; content: string; keyPoints?: string[] }>;
      }>;
      references?: Array<{
        authors?: string;
        year?: string;
        title: string;
        source?: string;
        type?: ThesisReference['type'];
        verificationNote?: string;
      }>;
      defenseQuestions?: Array<{
        category?: ThesisDefenseQuestion['category'];
        question: string;
        suggestedAnswer: string;
      }>;
      generateFiles?: boolean;
    };
    if (!body?.title || typeof body.title !== 'string' || !body.title.trim()) {
      res.status(400).json({ error: 'Le titre du mémoire est requis.' });
      return;
    }
    try {
      const built = await buildAcademicThesis({
        ...body,
        title: body.title,
        generateFiles: body.generateFiles !== false,
      });
      res.json({
        thesis: built.thesis,
        share: built.share,
      });
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de générer le mémoire.',
      });
    }
  });

  app.post('/api/music/interpret', requireSoraAuth, (req, res) => {
    const body = req.body as {
      title?: string;
      artist?: string;
      interpretationTitle?: string;
      style?: string;
      key?: string;
      scale?: string;
      bpm?: number;
      timeSignature?: string;
      mood?: string;
      language?: string;
      grooveDescription?: string;
      harmonicAnalysis?: string;
      recommendedRange?: string;
      breathingTip?: string;
      resonanceTip?: string;
      phrasingTip?: string;
      warmupExercises?: string[];
      sections?: Array<{
        name?: string;
        mood?: string;
        dynamic?: 'pp' | 'p' | 'mp' | 'mf' | 'f';
        vocalLine?: string;
        chordSymbols?: string[];
        expressionCue?: string;
      }>;
    };
    if (
      !body?.title ||
      typeof body.title !== 'string' ||
      !body.title.trim() ||
      !body?.artist ||
      typeof body.artist !== 'string' ||
      !body.artist.trim()
    ) {
      res.status(400).json({
        error: 'Le titre de la chanson et le nom de l’artiste sont requis.',
      });
      return;
    }
    try {
      const performance = buildMusicPerformance({
        ...body,
        title: body.title,
        artist: body.artist,
      });
      res.json({ performance });
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de préparer l’interprétation musicale.',
      });
    }
  });

  app.get('/api/skills', requireSoraAuth, (_req, res) => {
    const skills = loadSoraSkills().map((s) => ({
      name: s.name,
      description: s.description,
      version: s.version,
      category: s.category,
      triggers: s.triggers,
      tools: s.tools,
      filePath: s.filePath,
    }));
    res.json({ standard: 'agent-skills/SKILL.md', count: skills.length, skills });
  });

  const extractWorkspaceToken = (req: express.Request): string => {
    const wsHeader = req.headers['x-google-workspace-token'];
    if (typeof wsHeader === 'string' && wsHeader.trim()) {
      return wsHeader.trim();
    }
    const gmailHeader = req.headers['x-gmail-token'];
    if (typeof gmailHeader === 'string' && gmailHeader.trim()) {
      return gmailHeader.trim();
    }
    return '';
  };

  app.get('/api/meet/events', requireSoraAuth, async (req, res) => {
    const token = extractWorkspaceToken(req);
    if (!token) {
      res.status(401).json({
        code: 'unauthorized',
        error: 'Connexion Google Meet & Calendar requise.',
      });
      return;
    }
    try {
      const maxResults = Number(req.query.maxResults || 25);
      const events = await listUpcomingMeetEvents(token, maxResults);
      res.json({ events });
    } catch (err) {
      if (err instanceof GoogleWorkspaceApiError) {
        res.status(err.status).json({ code: err.code, error: err.message });
        return;
      }
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'Erreur lors de la lecture de Google Calendar.',
      });
    }
  });

  app.post('/api/meet/spaces', requireSoraAuth, async (req, res) => {
    const token = extractWorkspaceToken(req);
    if (!token) {
      res.status(401).json({
        code: 'unauthorized',
        error: 'Connexion Google Meet requise.',
      });
      return;
    }
    const body = req.body as {
      title?: string;
      participantMode?: 'duet' | 'group';
      accessType?: 'OPEN' | 'TRUSTED' | 'RESTRICTED';
    };
    try {
      const space = await createInstantMeetSpace(token, {
        title: body?.title,
        participantMode: body?.participantMode,
        accessType: body?.accessType,
      });
      res.status(201).json({ space });
    } catch (err) {
      if (err instanceof GoogleWorkspaceApiError) {
        res.status(err.status).json({ code: err.code, error: err.message });
        return;
      }
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de créer le salon Google Meet.',
      });
    }
  });

  app.get('/api/meet/spaces/:spaceId', requireSoraAuth, async (req, res) => {
    const token = extractWorkspaceToken(req);
    if (!token) {
      res.status(401).json({
        code: 'unauthorized',
        error: 'Connexion Google Meet requise.',
      });
      return;
    }
    try {
      const space = await getMeetSpace(token, String(req.params.spaceId || ''));
      res.json({ space });
    } catch (err) {
      if (err instanceof GoogleWorkspaceApiError) {
        res.status(err.status).json({ code: err.code, error: err.message });
        return;
      }
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de lire le salon Google Meet.',
      });
    }
  });

  app.post('/api/meet/events', requireSoraAuth, async (req, res) => {
    const token = extractWorkspaceToken(req);
    if (!token) {
      res.status(401).json({
        code: 'unauthorized',
        error: 'Connexion Google Calendar requise.',
      });
      return;
    }
    const body = req.body as {
      summary?: string;
      description?: string;
      startIso?: string;
      endIso?: string;
      timeZone?: string;
      attendees?: string[];
      sendNotifications?: boolean;
    };
    try {
      const event = await createScheduledMeetEvent(token, {
        summary: String(body?.summary || ''),
        description: body?.description,
        startIso: String(body?.startIso || ''),
        endIso: String(body?.endIso || ''),
        timeZone: body?.timeZone,
        attendees: body?.attendees,
        sendNotifications: body?.sendNotifications,
      });
      res.status(201).json({ event });
    } catch (err) {
      if (err instanceof GoogleWorkspaceApiError) {
        res.status(err.status).json({ code: err.code, error: err.message });
        return;
      }
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de planifier la réunion Google Meet.',
      });
    }
  });

  app.patch('/api/meet/events/:eventId', requireSoraAuth, async (req, res) => {
    const token = extractWorkspaceToken(req);
    if (!token) {
      res.status(401).json({
        code: 'unauthorized',
        error: 'Connexion Google Calendar requise.',
      });
      return;
    }
    const body = req.body as {
      summary?: string;
      description?: string;
      startIso?: string;
      endIso?: string;
      timeZone?: string;
      attendees?: string[];
      sendNotifications?: boolean;
    };
    try {
      const event = await updateScheduledMeetEvent(
        token,
        String(req.params.eventId || ''),
        body
      );
      res.json({ event });
    } catch (err) {
      if (err instanceof GoogleWorkspaceApiError) {
        res.status(err.status).json({ code: err.code, error: err.message });
        return;
      }
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de modifier la réunion.',
      });
    }
  });

  app.delete('/api/meet/events/:eventId', requireSoraAuth, async (req, res) => {
    const token = extractWorkspaceToken(req);
    if (!token) {
      res.status(401).json({
        code: 'unauthorized',
        error: 'Connexion Google Calendar requise.',
      });
      return;
    }
    try {
      await deleteScheduledMeetEvent(token, String(req.params.eventId || ''), true);
      res.json({ deleted: true });
    } catch (err) {
      if (err instanceof GoogleWorkspaceApiError) {
        res.status(err.status).json({ code: err.code, error: err.message });
        return;
      }
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'Impossible d’annuler la réunion.',
      });
    }
  });

  app.post('/api/osint/inspect', requireSoraAuth, async (req, res) => {
    const body = req.body as {
      type?: 'domain' | 'email' | 'audit';
      target?: string;
      confirmed?: boolean;
    };
    const target = typeof body?.target === 'string' ? body.target.trim() : '';
    if (!target) {
      res.status(400).json({ error: 'Cible requise.' });
      return;
    }

    if (body.type === 'audit') {
      if (body.confirmed !== true) {
        res.status(400).json({
          error:
            'Veuillez confirmer que ce domaine vous appartient ou que vous disposez d’une autorisation explicite pour lancer l’audit passif.',
        });
        return;
      }
      try {
        const { finding, rawResult } = await auditWebSecurityPosture(
          target,
          true
        );
        res.json({ finding, rawResult });
      } catch (err) {
        res.status(400).json({
          error:
            err instanceof Error
              ? err.message
              : 'Impossible d’auditer ce domaine.',
        });
      }
      return;
    }

    if (body.type === 'email') {
      if (body.confirmed !== true) {
        res.status(400).json({
          error:
            'Veuillez confirmer que cette adresse e-mail vous appartient ou que vous êtes autorisé à la vérifier.',
        });
        return;
      }
      const { finding, rawResult } = await inspectEmailDomainContext(target, true);
      if (rawResult.status === 'invalid_email' || rawResult.status === 'error') {
        res.status(400).json({ error: String(rawResult.error ?? 'Erreur e-mail.') });
        return;
      }
      res.json({ finding, rawResult });
      return;
    }

    try {
      const [dnsRes, rdapRes] = await Promise.all([
        checkDomainSecurity(target),
        lookupRdap(target),
      ]);
      res.json({
        findings: [dnsRes.finding, rdapRes.finding],
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Domaine invalide.',
      });
    }
  });

  // --- Read-only Gmail & External Email Platform Inventory & Passwordless Methods ---
  const OAUTH_MS_STATE_COOKIE_OPTIONS = {
    httpOnly: true,
    secure: true,
    sameSite: 'none' as const,
    path: '/auth/microsoft/callback',
  };

  const extractEmailAuthFromReq = (req: express.Request) => {
    const rawSingle = req.headers['x-gmail-token'];
    const gmailAccessToken =
      typeof rawSingle === 'string' && rawSingle.trim()
        ? rawSingle.trim()
        : undefined;
    const gmailTokensMap = parseSessionHeaderJson(req.headers['x-gmail-tokens']);
    const imapSessionsMap = parseSessionHeaderJson(req.headers['x-imap-sessions']);
    const microsoftSessionsMap = parseSessionHeaderJson(
      req.headers['x-microsoft-sessions']
    );
    const microsoftCookieSid =
      typeof req.cookies?.[MS_SESSION_COOKIE_NAME] === 'string'
        ? req.cookies[MS_SESSION_COOKIE_NAME]
        : undefined;
    const archiveSessionsMap = parseSessionHeaderJson(
      req.headers['x-archive-sessions']
    );
    const jmapSessionsMap = parseSessionHeaderJson(req.headers['x-jmap-sessions']);
    return {
      gmailAccessToken,
      gmailTokensMap,
      imapSessionsMap,
      microsoftSessionsMap,
      microsoftCookieSid,
      archiveSessionsMap,
      jmapSessionsMap,
    };
  };

  const sendEmailAuthErrorResponse = (res: express.Response, err: unknown, fallbackMsg: string) => {
    if (err instanceof GmailAuthError) {
      res.status(err.status).json({
        error: err.message,
        reason: err.reason,
        requestedEmail: err.requestedEmail,
        connectedEmail: err.connectedEmail,
        providerKind: err.providerKind,
        providerLabel: err.providerLabel,
        suggestedImapHost: err.suggestedImapHost,
        suggestedImapPort: err.suggestedImapPort,
        supportsGoogleOAuth: err.supportsGoogleOAuth,
        supportsMicrosoftOAuth: err.supportsMicrosoftOAuth,
        microsoftOAuthConfigured: err.microsoftOAuthConfigured,
        supportsArchiveImport: err.supportsArchiveImport,
        supportsJmapToken: err.supportsJmapToken,
        supportsImap: err.supportsImap,
        appPasswordHint: err.appPasswordHint,
      });
      return;
    }
    res.status(500).json({
      error: err instanceof Error ? err.message : fallbackMsg,
    });
  };

  app.get('/api/gmail/profile', requireSoraAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const profile = await verifyGmailAccessProfile(
        extractEmailAuthFromReq(req).gmailAccessToken
      );
      res.json({ profile });
    } catch (err) {
      sendEmailAuthErrorResponse(
        res,
        err,
        'Impossible de vérifier le profil Gmail.'
      );
    }
  });

  app.get('/api/email/provider', requireSoraAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const rawEmail = typeof req.query.email === 'string' ? req.query.email : '';
    if (!rawEmail.trim()) {
      res.status(400).json({ error: 'Adresse e-mail requise.' });
      return;
    }
    try {
      const provider = await detectEmailProviderInfo(rawEmail);
      res.json({ provider });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Adresse e-mail invalide.',
      });
    }
  });

  // 1. Microsoft OAuth 2.0 (Outlook / Hotmail / Live / 365) — Read-only Mail.Read
  app.get('/api/email/microsoft/status', requireSoraAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      configured: isMicrosoftOAuthConfigured(),
      missingVars: getMissingMicrosoftEnvVars(),
      callbackUrl: getMicrosoftRedirectUri(),
    });
  });

  app.get('/api/email/microsoft/auth/url', requireSoraAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isMicrosoftOAuthConfigured()) {
      res.status(400).json({
        configured: false,
        missingVars: getMissingMicrosoftEnvVars(),
        callbackUrl: getMicrosoftRedirectUri(),
        error:
          'Microsoft OAuth n’est pas encore configuré sur le serveur (MICROSOFT_CLIENT_ID et MICROSOFT_CLIENT_SECRET).',
      });
      return;
    }
    const loginHint =
      typeof req.query.email === 'string' ? req.query.email : undefined;
    try {
      const { url, nonce, redirectUri } = createMicrosoftOAuthUrl(loginHint);
      res.cookie(MS_STATE_COOKIE_NAME, nonce, {
        ...OAUTH_MS_STATE_COOKIE_OPTIONS,
        maxAge: 10 * 60 * 1000,
      });
      res.json({ url, callbackUrl: redirectUri });
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de préparer l’authentification Microsoft.',
      });
    }
  });

  app.get(
    ['/auth/microsoft/callback', '/auth/microsoft/callback/'],
    async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const rawError =
        typeof req.query.error_description === 'string'
          ? req.query.error_description
          : typeof req.query.error === 'string'
          ? req.query.error
          : undefined;
      const code = typeof req.query.code === 'string' ? req.query.code : '';
      const state = typeof req.query.state === 'string' ? req.query.state : '';
      const cookieNonce =
        typeof req.cookies?.[MS_STATE_COOKIE_NAME] === 'string'
          ? req.cookies[MS_STATE_COOKIE_NAME]
          : undefined;
      res.clearCookie(MS_STATE_COOKIE_NAME, OAUTH_MS_STATE_COOKIE_OPTIONS);

      if (rawError) {
        res.status(400).send(renderMicrosoftOAuthCallbackHtml(false, rawError));
        return;
      }
      if (!code || !state) {
        res
          .status(400)
          .send(
            renderMicrosoftOAuthCallbackHtml(
              false,
              'Paramètres OAuth Microsoft incomplets.'
            )
          );
        return;
      }

      const codeVerifier = consumeMicrosoftOAuthState(state, cookieNonce);
      if (!codeVerifier) {
        res
          .status(400)
          .send(
            renderMicrosoftOAuthCallbackHtml(
              false,
              'État de sécurité OAuth expiré ou invalide. Veuillez réessayer.'
            )
          );
        return;
      }

      try {
        const session = await exchangeMicrosoftCodeForSession(code, codeVerifier);
        res.cookie(MS_SESSION_COOKIE_NAME, session.sessionId, {
          ...OAUTH_BASE_COOKIE_OPTIONS,
          maxAge: 2 * 60 * 60 * 1000,
        });
        res.send(renderMicrosoftOAuthCallbackHtml(true, undefined, session));
      } catch (err) {
        res
          .status(500)
          .send(
            renderMicrosoftOAuthCallbackHtml(
              false,
              err instanceof Error
                ? err.message
                : 'Connexion Microsoft échouée.'
            )
          );
      }
    }
  );

  app.post('/api/email/microsoft/disconnect', requireSoraAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ error: 'Origine non autorisée.' });
      return;
    }
    const body = req.body as { sessionId?: unknown };
    const sid = typeof body?.sessionId === 'string' ? body.sessionId.trim() : '';
    const cookieSid =
      typeof req.cookies?.[MS_SESSION_COOKIE_NAME] === 'string'
        ? req.cookies[MS_SESSION_COOKIE_NAME]
        : '';
    if (sid) deleteMicrosoftSession(sid);
    if (cookieSid && (!sid || cookieSid === sid)) {
      deleteMicrosoftSession(cookieSid);
      res.clearCookie(MS_SESSION_COOKIE_NAME, OAUTH_BASE_COOKIE_OPTIONS);
    }
    res.json({ ok: true });
  });

  // 2. Passwordless Local Mailbox Archive Import (.mbox / .eml / .zip)
  app.post('/api/email/archive/import', requireSoraAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ error: 'Origine non autorisée.' });
      return;
    }
    emailArchiveUploadMiddleware.single('archive')(req, res, async (uploadErr) => {
      if (uploadErr) {
        res.status(400).json({
          error:
            uploadErr instanceof Error
              ? uploadErr.message
              : 'Erreur lors du chargement de l’archive e-mail.',
        });
        return;
      }
      const file = req.file;
      if (!file || !file.buffer) {
        res.status(400).json({ error: 'Fichier .mbox, .eml ou .zip requis.' });
        return;
      }
      const bodyEmail =
        typeof (req.body as { email?: unknown })?.email === 'string'
          ? (req.body as { email: string }).email.trim()
          : undefined;
      try {
        const session = await importEmailArchiveSession({
          buffer: file.buffer,
          fileName: file.originalname || 'archive.mbox',
          requestedEmail: bodyEmail,
        });
        res.json({ session });
      } catch (err) {
        res.status(400).json({
          error:
            err instanceof Error
              ? err.message
              : 'Impossible d’analyser cette archive e-mail.',
        });
      }
    });
  });

  app.post('/api/email/archive/disconnect', requireSoraAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ error: 'Origine non autorisée.' });
      return;
    }
    const body = req.body as { sessionId?: unknown };
    const sid = typeof body?.sessionId === 'string' ? body.sessionId.trim() : '';
    if (sid) deleteArchiveSession(sid);
    res.json({ ok: true });
  });

  // 3. Passwordless Read-Only API Token (JMAP / Microsoft Graph / Gmail API)
  app.post('/api/email/token/connect', requireSoraAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ error: 'Origine non autorisée.' });
      return;
    }
    const body = req.body as {
      tokenType?: unknown;
      token?: unknown;
      email?: unknown;
      jmapBaseUrl?: unknown;
    };
    const tokenType =
      body?.tokenType === 'microsoft' || body?.tokenType === 'gmail'
        ? body.tokenType
        : 'jmap';
    const token = typeof body?.token === 'string' ? body.token : '';
    const email = typeof body?.email === 'string' ? body.email.trim() : undefined;
    const jmapBaseUrl =
      typeof body?.jmapBaseUrl === 'string' ? body.jmapBaseUrl.trim() : undefined;

    try {
      const connected = await connectReadOnlyTokenSession({
        tokenType,
        token,
        email,
        jmapBaseUrl,
      });
      res.json(connected);
    } catch (err) {
      if (err instanceof GmailAuthError) {
        sendEmailAuthErrorResponse(res, err, 'Jeton lecture seule refusé.');
        return;
      }
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Connexion par jeton lecture seule impossible.',
      });
    }
  });

  app.post('/api/email/jmap/disconnect', requireSoraAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ error: 'Origine non autorisée.' });
      return;
    }
    const body = req.body as { sessionId?: unknown };
    const sid = typeof body?.sessionId === 'string' ? body.sessionId.trim() : '';
    if (sid) deleteJmapSession(sid);
    res.json({ ok: true });
  });

  // 4. Passwordless Public OSINT Email Footprint (0 password, 0 auth)
  app.post('/api/email/public-footprint', requireSoraAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ error: 'Origine non autorisée.' });
      return;
    }
    const body = req.body as { email?: unknown };
    const email = typeof body?.email === 'string' ? body.email.trim() : '';
    try {
      const result = await inspectEmailPublicFootprint(email);
      res.json({ result });
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de vérifier l’empreinte publique de cette adresse.',
      });
    }
  });

  app.post('/api/email/imap/connect', requireSoraAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ error: 'Origine non autorisée.' });
      return;
    }
    const body = req.body as {
      email?: unknown;
      password?: unknown;
      imapHost?: unknown;
      imapPort?: unknown;
    };
    const email = typeof body?.email === 'string' ? body.email.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    const imapHost =
      typeof body?.imapHost === 'string' ? body.imapHost.trim() : undefined;
    const imapPort =
      typeof body?.imapPort === 'number' && Number.isFinite(body.imapPort)
        ? Math.floor(body.imapPort)
        : undefined;

    try {
      const session = await createImapSession({
        email,
        password,
        imapHost,
        imapPort,
      });
      res.json({ session });
    } catch (err) {
      if (err instanceof GmailAuthError) {
        sendEmailAuthErrorResponse(res, err, 'Authentification IMAP refusée.');
        return;
      }
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Connexion à la messagerie externe impossible.',
      });
    }
  });

  app.post('/api/email/imap/disconnect', requireSoraAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ error: 'Origine non autorisée.' });
      return;
    }
    const body = req.body as { sessionId?: unknown };
    const sid = typeof body?.sessionId === 'string' ? body.sessionId.trim() : '';
    if (sid) {
      deleteImapSession(sid);
    }
    res.json({ ok: true });
  });

  const handlePlatformsRoute = async (
    req: express.Request,
    res: express.Response
  ) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ error: 'Origine non autorisée.' });
      return;
    }
    const body = req.body as { email?: unknown };
    const requestedEmail =
      typeof body?.email === 'string' && body.email.trim()
        ? body.email.trim().toLowerCase()
        : undefined;
    try {
      const result = await inventoryPlatformsUnified(
        extractEmailAuthFromReq(req),
        requestedEmail
      );
      res.json({ result });
    } catch (err) {
      sendEmailAuthErrorResponse(
        res,
        err,
        'Impossible d’inventorier les plateformes associées.'
      );
    }
  };

  const handleInboxRoute = async (
    req: express.Request,
    res: express.Response
  ) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ error: 'Origine non autorisée.' });
      return;
    }
    const body = req.body as {
      email?: unknown;
      query?: unknown;
      maxResults?: unknown;
      pageToken?: unknown;
      explicitConfirmed?: unknown;
    };
    if (body?.explicitConfirmed !== true) {
      res.status(400).json({
        error:
          'Confirmation explicite requise pour récupérer ou inventorier les messages de la boîte de réception.',
      });
      return;
    }
    const requestedEmail =
      typeof body?.email === 'string' && body.email.trim()
        ? body.email.trim().toLowerCase()
        : undefined;
    const query =
      typeof body?.query === 'string' && body.query.trim()
        ? body.query.trim()
        : undefined;
    const maxResults =
      typeof body?.maxResults === 'number' && Number.isFinite(body.maxResults)
        ? Math.max(1, Math.min(Math.floor(body.maxResults), 150))
        : 50;
    const pageToken =
      typeof body?.pageToken === 'string' && body.pageToken.trim()
        ? body.pageToken.trim()
        : undefined;

    try {
      const result = await inventoryInboxUnified(
        extractEmailAuthFromReq(req),
        { requestedEmail, query, maxResults, pageToken }
      );
      res.json({ result });
    } catch (err) {
      sendEmailAuthErrorResponse(
        res,
        err,
        'Impossible de récupérer l’inventaire de la boîte de réception.'
      );
    }
  };

  app.post('/api/gmail/platforms', requireSoraAuth, handlePlatformsRoute);
  app.post('/api/email/platforms', requireSoraAuth, handlePlatformsRoute);
  app.post('/api/gmail/inbox', requireSoraAuth, handleInboxRoute);
  app.post('/api/email/inbox', requireSoraAuth, handleInboxRoute);

  // --- International Phone Analysis & Authorized Own-Line Backup / Twilio VoIP Inspection ---
  app.post('/api/phone/analyze', requireSoraAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ error: 'Origine non autorisée.' });
      return;
    }
    const body = req.body as { phoneNumber?: unknown; defaultCountry?: unknown };
    const phoneNumber =
      typeof body?.phoneNumber === 'string' ? body.phoneNumber.trim() : '';
    const defaultCountry =
      typeof body?.defaultCountry === 'string'
        ? body.defaultCountry.trim()
        : undefined;
    try {
      const { analysis, finding } = await inspectInternationalPhoneNumber(
        phoneNumber,
        defaultCountry
      );
      res.json({ analysis, finding });
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Numéro de téléphone invalide ou non reconnu.',
      });
    }
  });

  app.post(
    '/api/phone/backup/import',
    requireSoraAuth,
    (req, res, next) => {
      if (!isAllowedRequestOrigin(req.headers.origin, req)) {
        res.status(403).json({ error: 'Origine non autorisée.' });
        return;
      }
      next();
    },
    phoneBackupUploadMiddleware.single('backup'),
    (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      if (!req.file) {
        res.status(400).json({
          error:
            'Fichier de sauvegarde requis (.xml SMS Backup & Restore, .csv, .json ou .txt).',
        });
        return;
      }
      const ownerPhone =
        typeof req.body?.phoneNumber === 'string'
          ? req.body.phoneNumber.trim()
          : undefined;
      try {
        const session = importPhoneBackupSession({
          fileBuffer: req.file.buffer,
          fileName: req.file.originalname || 'sauvegarde',
          ownerPhoneNumber: ownerPhone,
        });
        res.json({ session });
      } catch (err) {
        res.status(400).json({
          error:
            err instanceof Error
              ? err.message
              : 'Impossible d’importer cette sauvegarde.',
        });
      }
    }
  );

  app.post('/api/phone/twilio/connect', requireSoraAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ error: 'Origine non autorisée.' });
      return;
    }
    const body = req.body as {
      accountSid?: unknown;
      authToken?: unknown;
      phoneNumber?: unknown;
    };
    const accountSid =
      typeof body?.accountSid === 'string' ? body.accountSid.trim() : '';
    const authToken =
      typeof body?.authToken === 'string' ? body.authToken.trim() : '';
    const phoneNumber =
      typeof body?.phoneNumber === 'string' ? body.phoneNumber.trim() : undefined;
    try {
      const session = await connectTwilioVoipSession({
        accountSid,
        authToken,
        phoneNumber,
      });
      res.json({ session });
    } catch (err) {
      if (err instanceof PhoneAuthError) {
        res.status(err.status).json({ error: err.message, reason: err.reason });
        return;
      }
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Connexion au compte VoIP Twilio impossible.',
      });
    }
  });

  app.post('/api/phone/activity', requireSoraAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ error: 'Origine non autorisée.' });
      return;
    }
    const body = req.body as {
      sessionId?: unknown;
      filterNumber?: unknown;
      category?: unknown;
      explicitConfirmed?: unknown;
    };
    if (body?.explicitConfirmed !== true) {
      res.status(400).json({
        error:
          'Confirmation explicite requise pour consulter vos journaux SMS et appels.',
      });
      return;
    }
    const sessionIds = parsePhoneSessionsHeader(req.headers['x-phone-sessions']);
    const sessionId =
      typeof body?.sessionId === 'string' && body.sessionId.trim()
        ? body.sessionId.trim()
        : undefined;
    const filterNumber =
      typeof body?.filterNumber === 'string' && body.filterNumber.trim()
        ? body.filterNumber.trim()
        : undefined;
    const categoryRaw =
      typeof body?.category === 'string' ? body.category.trim().toLowerCase() : 'all';
    const category: 'all' | 'missed' | 'calls' | 'sms' =
      categoryRaw === 'missed' || categoryRaw === 'calls' || categoryRaw === 'sms'
        ? categoryRaw
        : 'all';

    try {
      const report = queryPhoneActivitySession(sessionIds, {
        sessionId,
        filterNumber,
        category,
        explicitConfirmed: true,
      });
      res.json({ report });
    } catch (err) {
      if (err instanceof PhoneAuthError) {
        res.status(err.status).json({ error: err.message, reason: err.reason });
        return;
      }
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de lire les journaux téléphoniques.',
      });
    }
  });

  app.post('/api/phone/session/disconnect', requireSoraAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ error: 'Origine non autorisée.' });
      return;
    }
    const body = req.body as { sessionId?: unknown };
    const sid = typeof body?.sessionId === 'string' ? body.sessionId.trim() : '';
    if (sid) deletePhoneSession(sid);
    res.json({ ok: true });
  });

  app.get('/api/phone/location-shares', requireSoraAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ shares: listPhoneLocationShares() });
  });

  app.post('/api/phone/location-shares', requireSoraAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ error: 'Origine non autorisée.' });
      return;
    }
    const body = req.body as {
      phoneNumber?: unknown;
      label?: unknown;
      ttlMinutes?: unknown;
    };
    const share = createPhoneLocationShare({
      phoneNumber:
        typeof body?.phoneNumber === 'string' ? body.phoneNumber : undefined,
      label: typeof body?.label === 'string' ? body.label : undefined,
      ttlMinutes:
        typeof body?.ttlMinutes === 'number' ? body.ttlMinutes : undefined,
    });
    res.status(201).json({ share });
  });

  app.get('/api/phone/location-shares/:id', requireSoraAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const share = getPhoneLocationShareById(req.params.id);
    if (!share) {
      res.status(404).json({ error: 'Lien de partage introuvable.' });
      return;
    }
    res.json({ share });
  });

  app.delete('/api/phone/location-shares/:id', requireSoraAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ error: 'Origine non autorisée.' });
      return;
    }
    const deleted = deletePhoneLocationShare(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Lien de partage introuvable.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/link/inventory', requireSoraAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ error: 'Origine non autorisée.' });
      return;
    }
    const body = req.body as {
      url?: unknown;
      auth?: {
        mode?: unknown;
        token?: unknown;
        username?: unknown;
        password?: unknown;
        cookie?: unknown;
        headerName?: unknown;
        headerValue?: unknown;
      };
    };
    const url = typeof body?.url === 'string' ? body.url.trim() : '';
    if (!url) {
      res.status(400).json({
        error: 'Indiquez un lien http:// ou https:// à inventorier.',
      });
      return;
    }
    const allowedAuthModes = new Set<PrivateLinkAuthMode>([
      'none',
      'github_oauth',
      'bearer_token',
      'basic_auth',
      'cookie_header',
      'custom_header',
    ]);
    let auth: PrivateLinkAuthInput | undefined;
    if (body?.auth && typeof body.auth === 'object') {
      const rawMode =
        typeof body.auth.mode === 'string'
          ? (body.auth.mode.trim() as PrivateLinkAuthMode)
          : 'none';
      const mode: PrivateLinkAuthMode = allowedAuthModes.has(rawMode)
        ? rawMode
        : 'none';
      if (mode !== 'none') {
        auth = {
          mode,
          token:
            typeof body.auth.token === 'string' ? body.auth.token : undefined,
          username:
            typeof body.auth.username === 'string'
              ? body.auth.username
              : undefined,
          password:
            typeof body.auth.password === 'string'
              ? body.auth.password
              : undefined,
          cookie:
            typeof body.auth.cookie === 'string' ? body.auth.cookie : undefined,
          headerName:
            typeof body.auth.headerName === 'string'
              ? body.auth.headerName
              : undefined,
          headerValue:
            typeof body.auth.headerValue === 'string'
              ? body.auth.headerValue
              : undefined,
        };
      }
    }
    const { session: ghSession } = getGitHubSessionFromRequest(req);
    try {
      const inventory = await inventoryLinkContent(url, {
        githubToken: ghSession?.accessToken,
        auth,
      });
      res.json({ inventory });
    } catch (err) {
      if (err instanceof LinkInventoryError) {
        res.status(err.status).json({ error: err.message, reason: err.code });
        return;
      }
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Impossible d’inventorier ce lien.',
      });
    }
  });

  app.post('/api/link/clone', requireSoraAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ error: 'Origine non autorisée.' });
      return;
    }
    const body = req.body as {
      inventoryId?: unknown;
      explicitConfirmed?: unknown;
      selectedItemIds?: unknown;
      selectedCategories?: unknown;
      customName?: unknown;
    };
    const inventoryId =
      typeof body?.inventoryId === 'string' ? body.inventoryId.trim() : '';
    const explicitConfirmed = body?.explicitConfirmed === true;
    if (!inventoryId) {
      res.status(400).json({
        error: 'inventoryId requis : commencez par inventorier le lien avant de le cloner.',
      });
      return;
    }
    if (!explicitConfirmed) {
      res.status(400).json({
        error: 'Confirmation explicite requise après consultation de l’inventaire.',
      });
      return;
    }
    const allowedCategories = new Set<LinkResourceCategory>([
      'page',
      'document',
      'image',
      'media',
      'stylesheet',
      'script',
      'archive',
      'code',
      'link',
    ]);
    const selectedCategories = Array.isArray(body?.selectedCategories)
      ? body.selectedCategories
          .filter((v): v is string => typeof v === 'string')
          .map((v) => v.trim().toLowerCase() as LinkResourceCategory)
          .filter((v) => allowedCategories.has(v))
      : undefined;
    const selectedItemIds = Array.isArray(body?.selectedItemIds)
      ? body.selectedItemIds
          .filter((v): v is string => typeof v === 'string')
          .map((v) => v.trim())
          .filter(Boolean)
          .slice(0, 60)
      : undefined;
    const customName =
      typeof body?.customName === 'string' && body.customName.trim()
        ? body.customName.trim()
        : undefined;
    const { session: ghSession } = getGitHubSessionFromRequest(req);
    try {
      const result = await cloneLinkFromInventory({
        inventoryId,
        explicitConfirmed: true,
        selectedItemIds:
          selectedItemIds && selectedItemIds.length > 0
            ? selectedItemIds
            : undefined,
        selectedCategories:
          selectedCategories && selectedCategories.length > 0
            ? selectedCategories
            : undefined,
        customName,
        githubToken: ghSession?.accessToken,
      });
      res.status(201).json({ result });
    } catch (err) {
      if (err instanceof LinkInventoryError) {
        res.status(err.status).json({ error: err.message, reason: err.code });
        return;
      }
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de cloner le contenu de ce lien.',
      });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    const assetsPath = path.join(distPath, 'assets');
    app.use(
      '/assets',
      express.static(assetsPath, {
        maxAge: '7d',
        immutable: true,
        fallthrough: false,
      })
    );
    app.use(
      express.static(distPath, {
        index: false,
        maxAge: '1d',
      })
    );
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/assets/')) {
        res.status(404).end();
        return;
      }
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    if (reqUrl.pathname !== '/ws/live') {
      socket.destroy();
      return;
    }
    if (!isAllowedRequestOrigin(request.headers.origin, request)) {
      socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  wss.on('connection', (clientWs: WebSocket, wsReq: http.IncomingMessage) => {
    let wsAuthenticated = false;
    let wsGithubSessionId: string | undefined;
    const getWsGithubSession = () => getGitHubSession(wsGithubSessionId);
    const getWsGithubToken = () => getWsGithubSession()?.accessToken;
    let wsGmailAccessToken: string | undefined;
    let wsGmailTokensMap: Record<string, string> = {};
    let wsImapSessionsMap: Record<string, string> = {};
    let wsMicrosoftSessionsMap: Record<string, string> = {};
    let wsArchiveSessionsMap: Record<string, string> = {};
    let wsJmapSessionsMap: Record<string, string> = {};
    let wsPhoneSessionIds: string[] = [];
    let wsMicrosoftCookieSid: string | undefined;
    let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let transportMode: 'idle' | 'live' | 'relay' = 'idle';
    let currentMemoryEnabled = false;
    let currentMemories: MemoryItem[] = [];
    let currentMode: CommunicationMode = 'voice';
    let currentVoiceName = CALM_SORA_VOICE;
    let currentMeetingMode: 'duet' | 'group' = 'duet';
    let currentMeetingParticipants: string[] = [];
    let currentMeetingTitle = '';
    let groupTurnInvited = false;
    let groupFollowUpUntilMs = 0;
    let recentTurns: Array<{ role: 'user' | 'sora'; text: string }> = [];
    let closed = false;
    let hangupRequested = false;
    let hangupTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let readyTimer: ReturnType<typeof setTimeout> | null = null;
    let liveKeepAliveTimer: ReturnType<typeof setInterval> | null = null;
    let lastLiveInputSentAtMs = 0;
    let lastLiveReadyAtMs = 0;
    let sessionEpoch = 0;
    let liveRetryCount = 0;
    const SILENT_KEEPALIVE_PCM_B64 = Buffer.alloc(6400).toString('base64');
    let currentUserTurnText = '';
    let currentSoraTurnText = '';
    let liveTurnAuthorized = false;
    let liveTurnSawNoiseOnly = false;
    let liveUserActiveAudioMs = 0;
    let liveUserPeakRms = 0;
    let livePendingOutputs: Array<Record<string, unknown>> = [];
    let livePendingSoraText = '';
    let liveGraceAuthorizeTimer: ReturnType<typeof setTimeout> | null = null;
    const liveSearchSources: GroundingSource[] = [];

    // Voice Relay (high-availability fallback when gemini-4-live is experiencing high demand)
    let relayPreRoll: Buffer[] = [];
    let relaySpeechChunks: Buffer[] = [];
    let relaySpeechActive = false;
    let relaySpeechStartMs = 0;
    let relayLastVoiceMs = 0;
    let relayLoudStreak = 0;
    let relayProcessing = false;
    let relayCancelToken = 0;
    let clientPlaybackActive = false;
    let clientPlaybackEndedAtMs = 0;
    let wsAlive = true;

    const MAX_LIVE_RETRIES = 2;
    const LIVE_RETRY_DELAYS = [800, 1800];

    clientWs.on('pong', () => {
      wsAlive = true;
    });

    const heartbeatTimer = setInterval(() => {
      if (closed || clientWs.readyState !== WebSocket.OPEN) return;
      if (!wsAlive) {
        try {
          clientWs.terminate();
        } catch {
          // ignore
        }
        return;
      }
      wsAlive = false;
      try {
        clientWs.ping();
      } catch {
        // ignore
      }
    }, 25000);

    const isNegativeHangupPhrase = (txt: string) =>
      /\b(ne\s+raccroche\s+pas|raccroche\s+pas|sans\s+raccrocher|ne\s+coupe\s+pas|coupe\s+pas|n'arr[eê]te\s+pas)\b/i.test(
        txt
      );

    const isExplicitUserHangupRequest = (txt: string) => {
      if (!txt || isNegativeHangupPhrase(txt)) return false;
      return /\b(raccroch(?:e|ez|er)|coupe[rz]?\s+(?:l['’ ]?appel|le\s+vocal|la\s+ligne)|termin(?:e|ez|er)\s+(?:l['’ ]?appel|la\s+conversation)|arr[eê]te[rz]?\s+l['’ ]?appel|mets?\s+fin\s+[àa]\s+l['’ ]?appel|hang\s*up|end\s+(?:the\s+)?call)\b/i.test(
        txt
      );
    };

    const isSoraHangupConfirmation = (txt: string) => {
      if (!txt || isNegativeHangupPhrase(txt)) return false;
      return /\b(je\s+raccroche|je\s+coupe\s+l['’ ]?appel|je\s+mets?\s+fin\s+[àa]\s+l['’ ]?appel)\b/i.test(
        txt
      );
    };

    const isInactivityLiveClose = (reason?: string) =>
      Boolean(reason && /inactiv|idle|timed?\s*out|deadline/i.test(reason));

    const isTransientLiveClose = (code?: number, reason?: string) => {
      if (code === 1011 || code === 1013 || code === 1006) return true;
      if (isInactivityLiveClose(reason)) return true;
      if (reason && isTransientOverloadError(reason)) return true;
      return false;
    };

    const safeSend = (payload: Record<string, unknown>) => {
      if (!closed && clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const pushRecentTurn = (role: 'user' | 'sora', text: string) => {
      const clean = text.trim();
      if (!clean) return;
      recentTurns.push({ role, text: clean });
      if (recentTurns.length > 14) {
        recentTurns = recentTurns.slice(-14);
      }
    };

    const getLiveSessionSpeaker = () =>
      detectThirdPartySpeakerInHistory(recentTurns);

    const normalizeMeetingParticipants = (raw: unknown): string[] => {
      if (!Array.isArray(raw)) return [];
      const seen = new Set<string>();
      const out: string[] = [];
      for (const item of raw) {
        if (typeof item !== 'string') continue;
        const clean = item.trim().slice(0, 48);
        if (!clean) continue;
        const key = clean.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(clean);
        if (out.length >= 20) break;
      }
      return out;
    };

    const emitMeetingListenState = (
      state: 'idle' | 'listening' | 'addressed' | 'speaking'
    ) => {
      safeSend({ type: 'meetingListenState', state });
    };

    const escapeRegexLiteral = (value: string) =>
      value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const isAddressedToSora = (text: string): boolean => {
      const normalized = text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
      if (!normalized) return false;
      // Direct mention of Sora (any position: start, middle, or end of sentence)
      if (/\b(?:sora|soora|ssora)\b/i.test(normalized)) {
        return true;
      }
      // Common French ASR phonetic slips ONLY when paired with a direct address cue
      if (
        /\b(?:hey|eh|salut|bonjour|bonsoir|allo|dis|dis-moi|dis moi|merci|ok|d'accord|voila|ecoute|nanga\s+def|s'il\s+te\s+plait|s'il\s+vous\s+plait|a\s+toi|ton\s+avis|qu'en\s+penses|tu\s+en\s+penses)\s+(?:zora|saura|sorra|chora)\b/i.test(
          normalized
        ) ||
        /\b(?:zora|saura|sorra|chora)\s*[?,!]/i.test(normalized)
      ) {
        return true;
      }
      return false;
    };

    const isAddressingAnotherParticipant = (
      text: string,
      participants: string[]
    ): boolean => {
      if (participants.length === 0) return false;
      const normalized = text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      for (const rawName of participants) {
        const cleanName = rawName
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .trim();
        if (!cleanName || cleanName === 'sora' || cleanName.length < 2) continue;
        const firstToken = cleanName.split(/\s+/)[0];
        if (!firstToken || firstToken.length < 2) continue;
        if (new RegExp(`\\b${escapeRegexLiteral(firstToken)}\\b`, 'i').test(normalized)) {
          return true;
        }
      }
      return false;
    };

    const shouldSoraRespondInGroupTurn = (text: string): boolean => {
      if (currentMeetingMode !== 'group') return true;
      if (groupTurnInvited) return true;
      if (isAddressedToSora(text)) return true;
      if (
        Date.now() < groupFollowUpUntilMs &&
        text.trim().length > 0 &&
        !isAddressingAnotherParticipant(text, currentMeetingParticipants)
      ) {
        return true;
      }
      return false;
    };

    const buildCurrentSystemInstruction = () => {
      const sessionSpeaker = getLiveSessionSpeaker();
      const effectiveThirdParty =
        sessionSpeaker.isThirdParty || currentMeetingMode === 'group';
      const externalStats = getExternalExchangesStats();
      const historySummary =
        recentTurns.length > 0
          ? '\n\nCONTEXTE RÉCENT DE LA CONVERSATION EN COURS :\n' +
            recentTurns
              .slice(-12)
              .map((h) => `${h.role === 'user' ? 'Interlocuteur' : 'Sora'} : ${h.text}`)
              .join('\n')
          : '';
      return (
        buildSoraSystemPrompt({
          mode: currentMode,
          memoryEnabled: currentMemoryEnabled,
          memories: currentMemories,
          isThirdPartySession: effectiveThirdParty,
          meetingMode: currentMeetingMode,
          meetingParticipants: currentMeetingParticipants,
          meetingTitle: currentMeetingTitle,
          unreportedExternalExchanges: effectiveThirdParty
            ? 0
            : externalStats.unreported,
          externalExchangesSummary: effectiveThirdParty
            ? ''
            : formatExternalExchangesForBabacarPrompt(12),
        }) + historySummary
      );
    };

    const clearLiveGraceTimer = () => {
      if (liveGraceAuthorizeTimer) {
        clearTimeout(liveGraceAuthorizeTimer);
        liveGraceAuthorizeTimer = null;
      }
    };

    const resetLiveTurnGate = () => {
      clearLiveGraceTimer();
      liveTurnAuthorized = false;
      liveTurnSawNoiseOnly = false;
      groupTurnInvited = false;
      liveUserActiveAudioMs = 0;
      liveUserPeakRms = 0;
      livePendingOutputs = [];
      livePendingSoraText = '';
    };

    const authorizeAndFlushLiveOutputs = () => {
      clearLiveGraceTimer();
      liveTurnAuthorized = true;
      if (livePendingSoraText) {
        currentSoraTurnText += livePendingSoraText;
        livePendingSoraText = '';
      }
      if (livePendingOutputs.length > 0) {
        const queued = livePendingOutputs;
        livePendingOutputs = [];
        for (const payload of queued) {
          safeSend(payload);
        }
      }
    };

    const clearTimers = () => {
      clearLiveGraceTimer();
      if (hangupTimer) {
        clearTimeout(hangupTimer);
        hangupTimer = null;
      }
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (readyTimer) {
        clearTimeout(readyTimer);
        readyTimer = null;
      }
      if (liveKeepAliveTimer) {
        clearInterval(liveKeepAliveTimer);
        liveKeepAliveTimer = null;
      }
    };

    const startLiveKeepAlive = () => {
      if (liveKeepAliveTimer) {
        clearInterval(liveKeepAliveTimer);
        liveKeepAliveTimer = null;
      }
      lastLiveInputSentAtMs = Date.now();
      liveKeepAliveTimer = setInterval(() => {
        if (closed || hangupRequested || transportMode !== 'live' || !liveSession) {
          return;
        }
        if (Date.now() - lastLiveInputSentAtMs >= 14000) {
          try {
            liveSession.sendRealtimeInput({
              audio: {
                data: SILENT_KEEPALIVE_PCM_B64,
                mimeType: 'audio/pcm;rate=16000',
              },
            });
            lastLiveInputSentAtMs = Date.now();
          } catch {
            // ignore transient send error while reconnecting
          }
        }
      }, 15000);
    };

    const closeLiveSessionQuietly = () => {
      if (liveKeepAliveTimer) {
        clearInterval(liveKeepAliveTimer);
        liveKeepAliveTimer = null;
      }
      if (liveSession) {
        const toClose = liveSession;
        liveSession = null;
        try {
          toClose.close();
        } catch {
          // ignore close errors
        }
      }
    };

    const finishHangup = () => {
      clearTimers();
      relayCancelToken += 1;
      closeLiveSessionQuietly();
      transportMode = 'idle';
      safeSend({ type: 'closed', code: 1000, reason: '', graceful: true });
    };

    const triggerGracefulHangup = (reason: string, delayMs = 4500) => {
      if (hangupRequested) return;
      hangupRequested = true;
      safeSend({ type: 'hangupRequested', reason });
      if (hangupTimer) clearTimeout(hangupTimer);
      hangupTimer = setTimeout(finishHangup, delayMs);
    };

    const streamRelayTtsAudio = async (
      text: string,
      myToken: number
    ): Promise<boolean> => {
      const cleanSpeech = cleanTextForSpeech(text);
      if (!cleanSpeech || closed || myToken !== relayCancelToken) return false;

      const tryStream = async (ttsModel: string, voiceName: string) => {
        const modelSpeechText = prepareSpeechTextForModel(text, ttsModel);
        return (
          ttsAi as unknown as {
            interactions: {
              create: (params: Record<string, unknown>) => Promise<
                AsyncIterable<{
                  event_type?: string;
                  delta?: { type?: string; data?: string };
                }>
              >;
            };
          }
        ).interactions.create({
          model: ttsModel,
          input: [
            {
              type: 'text',
              text: modelSpeechText || cleanSpeech,
              annotations: [
                {
                  type: 'speech_metadata',
                  style: getVoiceSpeechStyle(voiceName),
                },
              ],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [{ language: 'fr-FR', voice: voiceName }],
          },
          stream: true,
          store: false,
        });
      };

      const targetVoice = CALM_SORA_VOICE;
      const now = Date.now();
      const ttsAttempts: Array<{ model: string; voice: string }> = [];
      if (now >= flashTtsCooldownUntil) {
        ttsAttempts.push({ model: 'gemini-3.8-flash-tts', voice: targetVoice });
      }
      if (now >= flashLiteTtsCooldownUntil) {
        ttsAttempts.push({ model: 'gemini-3.8-flash-lite-tts', voice: targetVoice });
      }

      for (const candidate of ttsAttempts) {
        if (closed || myToken !== relayCancelToken) return false;
        try {
          const responseStream = await tryStream(candidate.model, candidate.voice);
          let sentAny = false;
          for await (const event of responseStream) {
            if (closed || myToken !== relayCancelToken) return sentAny;
            if (
              event.event_type === 'step.delta' &&
              event.delta?.type === 'audio' &&
              event.delta.data
            ) {
              sentAny = true;
              safeSend({ type: 'audio', data: event.delta.data });
            }
          }
          if (sentAny) return true;
        } catch (err) {
          if (isQuotaExhaustedError(err)) {
            if (candidate.model === 'gemini-3.8-flash-lite-tts') {
              markFlashLiteTtsCooldown();
            } else if (candidate.model === 'gemini-3.8-flash-tts') {
              markFlashTtsCooldown();
            }
          }
          console.warn(
            `Relay TTS stream failed (${candidate.model} / ${candidate.voice}):`,
            err instanceof Error ? err.message : err
          );
        }
      }

      // Neural human voice fallback via gemini-4-live before browser TTS
      const livePcm = await synthesizeWithLiveHumanVoice(cleanSpeech, targetVoice);
      if (livePcm && livePcm.length > 0 && !closed && myToken === relayCancelToken) {
        const chunkBytes = 4800 * 2; // 200ms slices at 24kHz 16-bit PCM
        for (let offset = 0; offset < livePcm.length; offset += chunkBytes) {
          if (closed || myToken !== relayCancelToken) return true;
          safeSend({
            type: 'audio',
            data: livePcm.subarray(offset, offset + chunkBytes).toString('base64'),
          });
        }
        return true;
      }

      // Last-resort client speech synthesis fallback if all cloud models are unavailable
      safeSend({
        type: 'speakFallback',
        text: cleanSpeech,
        voiceName: targetVoice,
      });
      return false;
    };

    const runRelaySoraReply = async (
      userText: string,
      myToken: number,
      skipLastTurn = true
    ) => {
      if (closed || myToken !== relayCancelToken) return;

      if (isExplicitUserHangupRequest(userText)) {
        const goodbye =
          'Très bien Babacar, je raccroche. Prends soin de toi, à très vite !';
        triggerGracefulHangup('Demande de l’utilisateur', 5000);
        safeSend({ type: 'outputTranscript', text: goodbye });
        pushRecentTurn('sora', goodbye);
        await streamRelayTtsAudio(goodbye, myToken);
        safeSend({ type: 'turnComplete' });
        if (hangupTimer) clearTimeout(hangupTimer);
        hangupTimer = setTimeout(finishHangup, 600);
        return;
      }

      const systemInstruction = buildCurrentSystemInstruction();
      const relayFunctionDeclarations = [
        ...soraFunctionDeclarations,
        searchWebTool,
        searchSocialPlatformsTool,
        liveWebSearchTool,
        liveEndCallTool,
      ];
      const relayTools: Array<Record<string, unknown>> = [
        { functionDeclarations: relayFunctionDeclarations },
      ];

      const rawHistory = skipLastTurn
        ? recentTurns.slice(-12, -1)
        : recentTurns.slice(-12);
      const loopContents: Content[] = [];
      for (const t of rawHistory) {
        const mappedRole: 'user' | 'model' = t.role === 'user' ? 'user' : 'model';
        const clean = t.text.trim();
        if (!clean) continue;
        if (loopContents.length === 0 && mappedRole !== 'user') continue;
        const prev = loopContents[loopContents.length - 1];
        if (prev && prev.role === mappedRole && prev.parts?.[0]?.text) {
          prev.parts[0].text = `${prev.parts[0].text}\n${clean}`;
        } else {
          loopContents.push({ role: mappedRole, parts: [{ text: clean }] });
        }
      }
      const lastEntry = loopContents[loopContents.length - 1];
      if (lastEntry && lastEntry.role === 'user' && lastEntry.parts?.[0]?.text) {
        lastEntry.parts[0].text = `${lastEntry.parts[0].text}\n${userText}`;
      } else {
        loopContents.push({ role: 'user', parts: [{ text: userText }] });
      }

      let finalReplyText = '';
      let streamedTranscriptSent = false;
      let ttsQueue: Promise<unknown> = Promise.resolve();
      let queuedAnyTts = false;
      let sentenceBuffer = '';

      const enqueueTtsSentence = (segment: string) => {
        const cleaned = segment.trim();
        if (!cleaned || closed || myToken !== relayCancelToken) return;
        queuedAnyTts = true;
        ttsQueue = ttsQueue.then(async () => {
          if (closed || myToken !== relayCancelToken) return;
          await streamRelayTtsAudio(cleaned, myToken);
        });
      };

      const flushCompleteSentences = () => {
        const match = sentenceBuffer.match(/^([\s\S]*?[.!?…])(?:\s+|$)/);
        if (!match) return;
        const sentence = match[1].trim();
        if (sentence.length >= 18) {
          sentenceBuffer = sentenceBuffer.slice(match[0].length);
          enqueueTtsSentence(sentence);
        }
      };

      let rounds = 0;

      while (rounds < 2 && !closed && myToken === relayCancelToken) {
        rounds += 1;
        // Prioritize sub-second gemini-3.5-flash-lite for conversational voice speed
        const modelCandidates =
          Date.now() < hydrogenQuotaCooldownUntil
            ? [
                { model: 'gemini-3.5-flash-lite', delayMs: 0 },
                { model: 'gemini-3.5-flash-lite', delayMs: 350 },
              ]
            : [
                { model: 'gemini-3.5-flash-lite', delayMs: 0 },
                { model: 'gemini-4-hydrogen', delayMs: 0 },
              ];

        const turnParts: Part[] = [];
        const calls: Array<{
          id?: string;
          name: string;
          args: Record<string, unknown>;
        }> = [];
        let roundText = '';
        let roundSucceeded = false;

        for (const attempt of modelCandidates) {
          if (attempt.delayMs > 0) await waitMs(attempt.delayMs);
          if (closed || myToken !== relayCancelToken) return;
          turnParts.length = 0;
          calls.length = 0;
          roundText = '';
          try {
            const stream = await ai.models.generateContentStream({
              model: attempt.model,
              contents: loopContents,
              config: {
                systemInstruction,
                ...buildModelThinkingConfig(attempt.model),
                tools: relayTools,
              },
            });

            for await (const chunk of stream) {
              if (closed || myToken !== relayCancelToken) return;
              const candidate = chunk.candidates?.[0];
              const parts = candidate?.content?.parts ?? [];
              for (const part of parts) {
                turnParts.push(part);
                if (part.functionCall?.name) {
                  calls.push({
                    id: part.functionCall.id,
                    name: part.functionCall.name,
                    args:
                      (part.functionCall.args as Record<string, unknown>) ?? {},
                  });
                }
              }

              const delta = chunk.text;
              if (delta && calls.length === 0) {
                roundText += delta;
                streamedTranscriptSent = true;
                safeSend({ type: 'outputTranscript', text: delta });
                sentenceBuffer += delta;
                flushCompleteSentences();
              }
            }

            roundSucceeded = true;
            break;
          } catch (err) {
            if (isQuotaExhaustedError(err)) {
              if (attempt.model === 'gemini-4-hydrogen') {
                markHydrogenQuotaCooldown();
              }
              continue;
            }
            if (isTransientOverloadError(err)) {
              if (attempt.model === 'gemini-4-hydrogen') {
                markHydrogenQuotaCooldown(2 * 60 * 1000);
              }
              continue;
            }
            throw err;
          }
        }

        if (!roundSucceeded || closed || myToken !== relayCancelToken) break;

        if (roundText.trim()) {
          finalReplyText += (finalReplyText ? ' ' : '') + roundText.trim();
        }

        if (calls.length === 0) break;

        loopContents.push({ role: 'model', parts: turnParts });
        const fnParts: Part[] = [];
        for (const call of calls) {
          if (!call.name) continue;
          if (call.name === 'end_voice_call') {
            const callArgs = (call.args as Record<string, unknown>) ?? {};
            const reason =
              typeof callArgs.reason === 'string' && callArgs.reason.trim()
                ? callArgs.reason.trim()
                : 'Demande de l’utilisateur';
            triggerGracefulHangup(reason, 5000);
            fnParts.push({
              functionResponse: {
                id: call.id,
                name: call.name,
                response: {
                  result: {
                    ended: true,
                    reason,
                    instruction:
                      'L’appel va être raccroché. Prononce uniquement un très bref au revoir poli et chaleureux.',
                  },
                },
              },
            });
            continue;
          }

          const isWebTool =
            call.name === 'search_web' ||
            call.name === 'web_search_osint' ||
            call.name === 'search_social_platforms';
          if (isWebTool) {
            const q =
              typeof (call.args as Record<string, unknown>)?.query === 'string'
                ? String((call.args as Record<string, unknown>).query).trim()
                : '';
            safeSend({
              type: 'searchStatus',
              active: true,
              query:
                call.name === 'search_social_platforms' && q
                  ? `Réseaux sociaux · ${q}`
                  : q,
            });
          }

          const relaySpeaker = getLiveSessionSpeaker();
          const toolResult = await executeSoraTool(
            call.name,
            (call.args as Record<string, unknown>) ?? {},
            {
              memoryEnabled: currentMemoryEnabled,
              channel: currentMode,
              isThirdPartySession: relaySpeaker.isThirdParty,
              detectedVisitorName: relaySpeaker.visitorName,
              latestUserMessage: userText,
              recentSearchSources: liveSearchSources,
              githubToken: !relaySpeaker.isThirdParty ? getWsGithubToken() : undefined,
              githubLogin: !relaySpeaker.isThirdParty
                ? getWsGithubSession()?.user.login
                : undefined,
              gmailAccessToken: !relaySpeaker.isThirdParty
                ? wsGmailAccessToken
                : undefined,
              gmailTokensMap: !relaySpeaker.isThirdParty
                ? wsGmailTokensMap
                : undefined,
              imapSessionsMap: !relaySpeaker.isThirdParty
                ? wsImapSessionsMap
                : undefined,
              microsoftSessionsMap: !relaySpeaker.isThirdParty
                ? wsMicrosoftSessionsMap
                : undefined,
              microsoftCookieSid: !relaySpeaker.isThirdParty
                ? wsMicrosoftCookieSid
                : undefined,
              archiveSessionsMap: !relaySpeaker.isThirdParty
                ? wsArchiveSessionsMap
                : undefined,
              jmapSessionsMap: !relaySpeaker.isThirdParty
                ? wsJmapSessionsMap
                : undefined,
              phoneSessionIds: !relaySpeaker.isThirdParty
                ? wsPhoneSessionIds
                : undefined,
              onMemoryMutation: (ev) =>
                safeSend({ type: 'memoryAction', event: ev }),
              onOsintFinding: (finding) =>
                safeSend({ type: 'osintFinding', finding }),
              onSourcesFound: (sources) => {
                for (const src of sources) {
                  if (!liveSearchSources.some((s) => s.uri === src.uri)) {
                    liveSearchSources.push(src);
                  }
                }
                safeSend({ type: 'sources', sources });
              },
              onSocialResultsFound: (results) =>
                safeSend({ type: 'socialResults', results }),
              onShareCreated: (resource) =>
                safeSend({ type: 'shareCreated', resource }),
              onShareUpdated: (resource) =>
                safeSend({ type: 'shareUpdated', resource }),
              onAppLinksUpdated: (links) =>
                safeSend({ type: 'appLinksUpdated', links }),
              onPanelCreated: (panel) =>
                safeSend({ type: 'panelCreated', panel }),
              onCodeProjectCreated: (project) =>
                safeSend({ type: 'codeProjectCreated', project }),
              onPrototypesCreated: (screens) =>
                safeSend({ type: 'prototypesCreated', screens }),
              onGmailPlatformsFound: (result) =>
                safeSend({ type: 'gmailPlatforms', result }),
              onGmailInboxFound: (result) =>
                safeSend({ type: 'gmailInbox', result }),
              onGmailAuthNeeded: (prompt) =>
                safeSend({ type: 'gmailAuthPrompt', prompt }),
              onEmailPublicFootprint: (result) =>
                safeSend({ type: 'emailPublicFootprint', result }),
              onPhoneAnalysis: (result) =>
                safeSend({ type: 'phoneAnalysis', result }),
              onPhoneActivity: (result) =>
                safeSend({ type: 'phoneActivity', result }),
              onPhoneAuthNeeded: (prompt) =>
                safeSend({ type: 'phoneAuthPrompt', prompt }),
              onPhoneLocationShare: (share) =>
                safeSend({ type: 'phoneLocationShare', share }),
              onDeviceInventoryPrompt: (prompt) =>
                safeSend({ type: 'deviceInventoryPrompt', prompt }),
              onLinkInventory: (result) =>
                safeSend({ type: 'linkInventory', result }),
              onLinkClone: (result) =>
                safeSend({ type: 'linkClone', result }),
              onEthicalHackingLesson: (lesson) =>
                safeSend({ type: 'ethicalHackingLesson', lesson }),
              onSecurityAuditReport: (report) =>
                safeSend({ type: 'securityAuditReport', report }),
              onAssetCartography: (cartography) =>
                safeSend({ type: 'assetCartography', cartography }),
              onVulnerabilityAssessment: (assessment) =>
                safeSend({ type: 'vulnerabilityAssessment', assessment }),
              onAcademicThesis: (thesis) =>
                safeSend({ type: 'academicThesis', thesis }),
              onMusicPerformance: (performance) =>
                safeSend({ type: 'musicPerformance', performance }),
              onMeetCard: (card) =>
                safeSend({ type: 'meetCard', card }),
            }
          );
          if (isWebTool) {
            safeSend({ type: 'searchStatus', active: false });
          }
          fnParts.push({
            functionResponse: {
              id: call.id,
              name: call.name,
              response: { result: toolResult },
            },
          });
        }
        loopContents.push({ role: 'user', parts: fnParts });
      }

      if (closed || myToken !== relayCancelToken) return;

      const spokenText =
        finalReplyText || 'Je t’écoute Babacar, tu peux poursuivre.';
      if (!streamedTranscriptSent) {
        safeSend({ type: 'outputTranscript', text: spokenText });
      }
      pushRecentTurn('sora', spokenText);
      const relayEndSpeaker = getLiveSessionSpeaker();
      if (relayEndSpeaker.isThirdParty && userText.trim()) {
        recordExternalExchange({
          visitorName: relayEndSpeaker.visitorName,
          channel: currentMode,
          userMessage: userText.trim(),
          soraReply: spokenText,
        });
      }
      if (!hangupRequested && isSoraHangupConfirmation(spokenText)) {
        triggerGracefulHangup('Fin d’appel demandée', 5000);
      }

      if (sentenceBuffer.trim()) {
        enqueueTtsSentence(sentenceBuffer.trim());
        sentenceBuffer = '';
      } else if (!queuedAnyTts) {
        enqueueTtsSentence(spokenText);
      }
      await ttsQueue;
      if (closed || myToken !== relayCancelToken) return;
      safeSend({ type: 'turnComplete' });
      if (hangupRequested) {
        if (hangupTimer) clearTimeout(hangupTimer);
        hangupTimer = setTimeout(finishHangup, 600);
      }
    };

    const transcribeRelayAudio = async (pcmBuffer: Buffer): Promise<string> => {
      const wavBase64 = encodePcm16ToWav(pcmBuffer, 16000).toString('base64');
      const audioPart: Part = {
        inlineData: { mimeType: 'audio/wav', data: wavBase64 },
      };
      const promptPart: Part = {
        text: 'Transcris fidèlement cette courte prise de parole (français, wolof ou anglais). Réponds uniquement par la transcription exacte, sans guillemets ni commentaire. S’il n’y a que du bruit de fond ou aucune parole intelligible, réponds exactement : [SILENCE].',
      };

      const transcribeAttempts: Array<{
        client: GoogleGenAI;
        model: string;
      }> = [{ client: ai, model: 'gemini-3.5-flash-lite' }];

      if (Date.now() >= transcribeCooldownUntil) {
        transcribeAttempts.push({ client: ttsAi, model: 'gemini-3.5-transcribe' });
      }

      for (const attempt of transcribeAttempts) {
        try {
          const res = await attempt.client.models.generateContent({
            model: attempt.model,
            contents: { parts: [audioPart, promptPart] },
          });
          const text = (res.text ?? '').trim();
          if (
            !text ||
            text.includes('[SILENCE]') ||
            !isRealSpokenTranscript(text)
          ) {
            return '';
          }
          return text;
        } catch (err) {
          if (attempt.model === 'gemini-3.5-transcribe') {
            markTranscribeCooldown();
          }
          if (!isTransientOverloadError(err)) {
            console.warn(`Relay transcribe error (${attempt.model}):`, err);
          }
        }
      }
      return '';
    };

    const processRelayAudioTurn = async (pcmBuffer: Buffer) => {
      if (closed || hangupRequested || pcmBuffer.length < 16000 * 2 * 0.35) {
        return;
      }
      const myToken = ++relayCancelToken;
      relayProcessing = true;
      try {
        const transcript = await transcribeRelayAudio(pcmBuffer);
        if (closed || myToken !== relayCancelToken || !transcript) return;
        safeSend({ type: 'inputTranscript', text: transcript });
        pushRecentTurn('user', transcript);
        if (currentMeetingMode === 'group' && !shouldSoraRespondInGroupTurn(transcript)) {
          groupTurnInvited = false;
          emitMeetingListenState('listening');
          safeSend({ type: 'turnComplete', suppressed: true });
          return;
        }
        if (currentMeetingMode === 'group') {
          groupTurnInvited = false;
          emitMeetingListenState('addressed');
        }
        await runRelaySoraReply(transcript, myToken);
        if (currentMeetingMode === 'group') {
          const lastTurn = recentTurns[recentTurns.length - 1];
          if (lastTurn?.role === 'sora' && lastTurn.text.trim().endsWith('?')) {
            groupFollowUpUntilMs = Date.now() + 16000;
          } else {
            groupFollowUpUntilMs = 0;
          }
          emitMeetingListenState('listening');
        }
      } catch (err) {
        console.error('Relay audio turn failed:', err);
        if (!closed && myToken === relayCancelToken) {
          const formatted = formatErrorMessage(err);
          // Keep the call alive on transient turn errors instead of dropping the whole call
          if (isTransientOverloadError(err) || isQuotaExhaustedError(err)) {
            safeSend({
              type: 'notice',
              message: 'Petit délai réseau — vous pouvez répéter votre question.',
            });
            safeSend({ type: 'turnComplete' });
          } else {
            safeSend({ type: 'error', message: formatted.message });
          }
        }
      } finally {
        if (myToken === relayCancelToken) {
          relayProcessing = false;
        }
      }
    };

    const flushPendingRelayUtterance = () => {
      if (!relaySpeechActive || relaySpeechChunks.length === 0 || relayProcessing) {
        relaySpeechActive = false;
        relaySpeechChunks = [];
        return;
      }
      const utterance = Buffer.concat(relaySpeechChunks);
      relaySpeechActive = false;
      relaySpeechChunks = [];
      relayPreRoll = [];
      void processRelayAudioTurn(utterance);
    };

    const handleRelayAudioChunk = (base64Pcm: string) => {
      if (closed || hangupRequested) return;
      const chunk = Buffer.from(base64Pcm, 'base64');
      if (chunk.length < 4) return;
      const rms = computePcm16Rms(chunk);
      const now = Date.now();

      // Keep ~300ms pre-roll so the first syllable is never clipped
      relayPreRoll.push(chunk);
      if (relayPreRoll.length > 5) relayPreRoll.shift();

      const soraBusyOrEchoTail =
        relayProcessing ||
        clientPlaybackActive ||
        now - clientPlaybackEndedAtMs < 350;

      if (soraBusyOrEchoTail) {
        // Require a clear deliberate voice (not speakerphone echo or room noise) to barge in
        if (rms >= 0.085) {
          relayLoudStreak += 1;
          if (relayLoudStreak >= 6) {
            relayCancelToken += 1;
            relayProcessing = false;
            clientPlaybackActive = false;
            relayLoudStreak = 0;
            safeSend({ type: 'interrupted' });
            relaySpeechActive = true;
            relaySpeechStartMs = now;
            relayLastVoiceMs = now;
            relaySpeechChunks = [...relayPreRoll];
          }
        } else {
          relayLoudStreak = 0;
        }
        return;
      }

      if (!relaySpeechActive) {
        if (rms >= 0.03) {
          relayLoudStreak += 1;
          if (relayLoudStreak >= 4) {
            relaySpeechActive = true;
            relaySpeechStartMs = now;
            relayLastVoiceMs = now;
            relaySpeechChunks = [...relayPreRoll];
            relayLoudStreak = 0;
          }
        } else {
          relayLoudStreak = 0;
        }
        return;
      }

      // Currently capturing an utterance
      relaySpeechChunks.push(chunk);
      if (rms >= 0.017) {
        relayLastVoiceMs = now;
      }

      const elapsedMs = now - relaySpeechStartMs;
      const silenceMs = now - relayLastVoiceMs;
      // Patient listening: allow ~1.05s of natural thinking pause mid-sentence before replying
      if ((silenceMs >= 1050 && elapsedMs >= 320) || elapsedMs >= 22000) {
        const utterance = Buffer.concat(relaySpeechChunks);
        relaySpeechActive = false;
        relaySpeechChunks = [];
        relayPreRoll = [];
        void processRelayAudioTurn(utterance);
      }
    };

    const activateRelayFallback = () => {
      if (closed || hangupRequested || transportMode === 'relay') return;
      clearTimers();
      closeLiveSessionQuietly();
      transportMode = 'relay';
      relayPreRoll = [];
      relaySpeechChunks = [];
      relaySpeechActive = false;
      relayLoudStreak = 0;
      relayProcessing = false;
      console.info(
        'Switched /ws/live session to high-availability Voice Relay fallback.'
      );
      safeSend({ type: 'ready', transport: 'relay' });
    };

    const startLiveConnection = async (attemptEpoch: number) => {
      if (closed || hangupRequested || attemptEpoch !== sessionEpoch) return;

      // If gemini-4-live recently hit a temporary quota limit, connect immediately via Voice Relay
      if (Date.now() < liveQuotaCooldownUntil) {
        activateRelayFallback();
        return;
      }

      const systemInstruction = buildCurrentSystemInstruction();
      let readySentForSession = false;
      let sessionClosedLocally = false;

      const markReady = () => {
        if (
          readySentForSession ||
          sessionClosedLocally ||
          closed ||
          attemptEpoch !== sessionEpoch ||
          !liveSession
        ) {
          return;
        }
        readySentForSession = true;
        liveRetryCount = 0;
        transportMode = 'live';
        lastLiveReadyAtMs = Date.now();
        startLiveKeepAlive();
        safeSend({ type: 'ready', transport: 'live' });
        emitMeetingListenState(
          currentMeetingMode === 'group' ? 'listening' : 'idle'
        );
      };

      const scheduleRecovery = (reason?: string, code?: number) => {
        if (closed || hangupRequested || attemptEpoch !== sessionEpoch) return;

        // If gemini-4-live hits quota (429 / RESOURCE_EXHAUSTED / quota exceeded),
        // switch immediately to Voice Relay (transcribe + flash-lite + neural TTS) with zero interruption
        if (reason && isQuotaExhaustedError(reason)) {
          markLiveQuotaCooldown();
          activateRelayFallback();
          return;
        }

        const inactivityClose = isInactivityLiveClose(reason);
        const sessionWasHealthy =
          lastLiveReadyAtMs > 0 && Date.now() - lastLiveReadyAtMs >= 10000;
        if (inactivityClose && sessionWasHealthy) {
          // Long quiet meeting: renew the live session cleanly without hitting retry caps
          liveRetryCount = 0;
          lastLiveReadyAtMs = 0;
          safeSend({
            type: 'reconnecting',
            attempt: 1,
            maxAttempts: MAX_LIVE_RETRIES,
            message: 'Maintien de la salle active — reconnexion silencieuse…',
          });
          if (reconnectTimer) clearTimeout(reconnectTimer);
          reconnectTimer = setTimeout(() => {
            void startLiveConnection(attemptEpoch);
          }, 350);
          return;
        }

        const transient = isTransientLiveClose(code, reason);

        if (transient && liveRetryCount < MAX_LIVE_RETRIES) {
          const delayMs = LIVE_RETRY_DELAYS[liveRetryCount] ?? 1800;
          liveRetryCount += 1;
          safeSend({
            type: 'reconnecting',
            attempt: liveRetryCount,
            maxAttempts: MAX_LIVE_RETRIES,
            message: inactivityClose
              ? 'Maintien de la salle active — reconnexion silencieuse…'
              : 'Pic d’affluence vocal détecté — reconnexion automatique en cours...',
          });
          if (reconnectTimer) clearTimeout(reconnectTimer);
          reconnectTimer = setTimeout(() => {
            void startLiveConnection(attemptEpoch);
          }, delayMs);
          return;
        }

        if (transient) {
          // Live model is still experiencing high demand -> seamless Voice Relay fallback
          activateRelayFallback();
          return;
        }

        // Non-transient error (e.g. invalid API key): report clearly in French
        const formatted = formatErrorMessage(reason || 'Session vocale fermée.');
        safeSend({
          type: 'closed',
          code,
          reason: formatted.message,
          graceful: false,
        });
      };

      // Note: Do NOT attach native `{ googleSearch: {} }` alongside functionDeclarations in
      // gemini-4-live — native googleSearch grounding enforces a separate quota that closes
      // the Live session with 1011. Sora's function declarations (search_web, search_social_platforms,
      // web_search_osint) already provide full live web + social search without breaking Live audio.
      const connectSession = async (chosenVoice: string) => {
        sessionClosedLocally = false;
        resetLiveTurnGate();
        const liveToolConfig: Array<Record<string, unknown>> = [
          {
            functionDeclarations: [
              ...soraFunctionDeclarations,
              searchWebTool,
              searchSocialPlatformsTool,
              liveWebSearchTool,
              liveEndCallTool,
            ],
          },
        ];

        return liveAi.live.connect({
          model: 'gemini-4-live',
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: chosenVoice },
              },
            },
            realtimeInputConfig: {
              automaticActivityDetection: {
                startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_LOW,
                endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_LOW,
                prefixPaddingMs: 300,
                silenceDurationMs: 1150,
              },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            tools: liveToolConfig,
            systemInstruction,
          },
          callbacks: {
            onmessage: async (message: LiveServerMessage) => {
              if (attemptEpoch !== sessionEpoch || closed) return;
              if (message.setupComplete) {
                markReady();
              }

              const content = message.serverContent;
              const liveGroundingSources = extractGroundingSources(
                (
                  content as {
                    groundingMetadata?: {
                      groundingChunks?: Array<{
                        web?: { uri?: string; title?: string };
                      }>;
                    };
                  }
                )?.groundingMetadata?.groundingChunks
              );
              if (liveGroundingSources.length > 0 && liveTurnAuthorized) {
                for (const src of liveGroundingSources) {
                  if (!liveSearchSources.some((s) => s.uri === src.uri)) {
                    liveSearchSources.push(src);
                  }
                }
                safeSend({ type: 'sources', sources: liveGroundingSources });
              }

              if (content?.inputTranscription?.text) {
                const rawChunk = content.inputTranscription.text;
                if (isRealSpokenTranscript(rawChunk)) {
                  liveTurnSawNoiseOnly = false;
                  currentUserTurnText += ` ${rawChunk}`;
                  safeSend({
                    type: 'inputTranscript',
                    text: rawChunk,
                  });
                  if (shouldSoraRespondInGroupTurn(currentUserTurnText)) {
                    if (currentMeetingMode === 'group' && !liveTurnAuthorized) {
                      emitMeetingListenState('addressed');
                    }
                    authorizeAndFlushLiveOutputs();
                  } else if (currentMeetingMode === 'group') {
                    emitMeetingListenState('listening');
                  }
                } else {
                  currentUserTurnText += ` ${rawChunk}`;
                  if (isRealSpokenTranscript(currentUserTurnText)) {
                    liveTurnSawNoiseOnly = false;
                    safeSend({
                      type: 'inputTranscript',
                      text: rawChunk,
                    });
                    if (shouldSoraRespondInGroupTurn(currentUserTurnText)) {
                      if (currentMeetingMode === 'group' && !liveTurnAuthorized) {
                        emitMeetingListenState('addressed');
                      }
                      authorizeAndFlushLiveOutputs();
                    } else if (currentMeetingMode === 'group') {
                      emitMeetingListenState('listening');
                    }
                  } else if (!liveTurnAuthorized) {
                    liveTurnSawNoiseOnly = true;
                    livePendingOutputs = [];
                    livePendingSoraText = '';
                    clearLiveGraceTimer();
                  }
                }
              }

              const maybeQueueOrSendSoraOutput = (
                payload: Record<string, unknown>,
                transcriptPiece?: string
              ) => {
                if (liveTurnAuthorized) {
                  if (transcriptPiece) {
                    currentSoraTurnText += ` ${transcriptPiece}`;
                  }
                  safeSend(payload);
                  return;
                }
                // Hard gate: never speak on session start, silence, context updates,
                // or noise-only triggers before a participant actually speaks.
                if (
                  liveTurnSawNoiseOnly ||
                  (currentMeetingMode !== 'group' &&
                    (liveUserActiveAudioMs < 320 || liveUserPeakRms < 0.04))
                ) {
                  return;
                }
                // In group meeting mode, hold outputs in buffer until the utterance
                // explicitly addresses Sora (e.g. "Sora" at the start OR end of sentence).
                if (currentMeetingMode === 'group') {
                  if (shouldSoraRespondInGroupTurn(currentUserTurnText)) {
                    emitMeetingListenState('addressed');
                    if (transcriptPiece) {
                      livePendingSoraText += ` ${transcriptPiece}`;
                    }
                    livePendingOutputs.push(payload);
                    authorizeAndFlushLiveOutputs();
                    return;
                  }
                  if (transcriptPiece) {
                    livePendingSoraText += ` ${transcriptPiece}`;
                  }
                  if (livePendingOutputs.length < 400) {
                    livePendingOutputs.push(payload);
                  }
                  return;
                }
                if (transcriptPiece) {
                  livePendingSoraText += ` ${transcriptPiece}`;
                }
                livePendingOutputs.push(payload);
                // Short grace window so inputTranscription can confirm real words,
                // while still allowing strong sustained Wolof/short phrases (>= 420ms).
                if (!liveGraceAuthorizeTimer) {
                  liveGraceAuthorizeTimer = setTimeout(() => {
                    liveGraceAuthorizeTimer = null;
                    if (
                      closed ||
                      attemptEpoch !== sessionEpoch ||
                      liveTurnAuthorized ||
                      liveTurnSawNoiseOnly
                    ) {
                      return;
                    }
                    if (
                      isRealSpokenTranscript(currentUserTurnText) ||
                      (liveUserActiveAudioMs >= 420 && liveUserPeakRms >= 0.045)
                    ) {
                      authorizeAndFlushLiveOutputs();
                    } else {
                      livePendingOutputs = [];
                      livePendingSoraText = '';
                    }
                  }, 280);
                }
              };

              if (content?.outputTranscription?.text) {
                maybeQueueOrSendSoraOutput(
                  {
                    type: 'outputTranscript',
                    text: content.outputTranscription.text,
                  },
                  content.outputTranscription.text
                );
                if (
                  liveTurnAuthorized &&
                  !hangupRequested &&
                  isSoraHangupConfirmation(currentSoraTurnText)
                ) {
                  triggerGracefulHangup('Fin d’appel demandée', 4500);
                }
              }

              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  maybeQueueOrSendSoraOutput({
                    type: 'audio',
                    data: part.inlineData.data,
                  });
                }
              }

              if (content?.interrupted) {
                currentSoraTurnText = '';
                livePendingOutputs = [];
                livePendingSoraText = '';
                clearLiveGraceTimer();
                if (liveTurnAuthorized) {
                  safeSend({ type: 'interrupted' });
                }
              }

              if (content?.turnComplete) {
                const callsInMessage = message.toolCall?.functionCalls ?? [];
                if (
                  !liveTurnAuthorized &&
                  !liveTurnSawNoiseOnly &&
                  livePendingOutputs.length > 0 &&
                  (currentMeetingMode === 'group'
                    ? shouldSoraRespondInGroupTurn(currentUserTurnText)
                    : isRealSpokenTranscript(currentUserTurnText) ||
                      (liveUserActiveAudioMs >= 420 && liveUserPeakRms >= 0.045))
                ) {
                  authorizeAndFlushLiveOutputs();
                }
                if (!liveTurnAuthorized) {
                  // In group mode, always keep the human discussion turn in memory even
                  // when Sora stays silent so she knows the full context when called upon.
                  const silentUserTurn = currentUserTurnText.trim();
                  if (
                    currentMeetingMode === 'group' &&
                    silentUserTurn &&
                    isRealSpokenTranscript(silentUserTurn)
                  ) {
                    pushRecentTurn('user', silentUserTurn);
                    emitMeetingListenState('listening');
                    currentUserTurnText = '';
                    currentSoraTurnText = '';
                    resetLiveTurnGate();
                    safeSend({ type: 'turnComplete', suppressed: true });
                    return;
                  }
                  // Unsolicited model output before user spoke -> discard silently
                  currentUserTurnText = '';
                  currentSoraTurnText = '';
                  resetLiveTurnGate();
                  return;
                }
                const completedUserTurn = currentUserTurnText.trim();
                const completedSoraTurn = currentSoraTurnText.trim();
                if (completedUserTurn && isRealSpokenTranscript(completedUserTurn)) {
                  pushRecentTurn('user', completedUserTurn);
                }
                if (completedSoraTurn) {
                  pushRecentTurn('sora', completedSoraTurn);
                }
                if (currentMeetingMode === 'group') {
                  if (completedSoraTurn.endsWith('?')) {
                    groupFollowUpUntilMs = Date.now() + 16000;
                  } else {
                    groupFollowUpUntilMs = 0;
                  }
                  emitMeetingListenState('listening');
                }
                const liveEndSpeaker = getLiveSessionSpeaker();
                if (liveEndSpeaker.isThirdParty && completedUserTurn) {
                  recordExternalExchange({
                    visitorName: liveEndSpeaker.visitorName,
                    channel: currentMode,
                    userMessage: completedUserTurn,
                    soraReply: completedSoraTurn || '(Réponse vocale)',
                  });
                }
                if (
                  !hangupRequested &&
                  isExplicitUserHangupRequest(currentUserTurnText)
                ) {
                  triggerGracefulHangup('Demande de l’utilisateur', 1800);
                }
                currentUserTurnText = '';
                currentSoraTurnText = '';
                if (callsInMessage.length === 0) {
                  resetLiveTurnGate();
                }
                safeSend({ type: 'turnComplete' });
                if (hangupRequested) {
                  if (hangupTimer) clearTimeout(hangupTimer);
                  hangupTimer = setTimeout(finishHangup, 550);
                }
              }

              const calls = message.toolCall?.functionCalls ?? [];
              if (calls.length > 0 && liveSession) {
                if (!liveTurnAuthorized) {
                  if (
                    !liveTurnSawNoiseOnly &&
                    (currentMeetingMode === 'group'
                      ? shouldSoraRespondInGroupTurn(currentUserTurnText)
                      : isRealSpokenTranscript(currentUserTurnText) ||
                        (liveUserActiveAudioMs >= 350 && liveUserPeakRms >= 0.04))
                  ) {
                    authorizeAndFlushLiveOutputs();
                  } else {
                    return;
                  }
                }
                safeSend({ type: 'toolContinuing' });
                const responses = [];
                for (const call of calls) {
                  if (!call.name) continue;
                  if (call.name === 'end_voice_call') {
                    const callArgs = (call.args as Record<string, unknown>) ?? {};
                    const reason =
                      typeof callArgs.reason === 'string' &&
                      callArgs.reason.trim()
                        ? callArgs.reason.trim()
                        : 'Demande de l’utilisateur';
                    triggerGracefulHangup(reason, 4500);
                    responses.push({
                      id: call.id,
                      name: call.name,
                      response: {
                        result: {
                          ended: true,
                          reason,
                          instruction:
                            'L’appel va être raccroché. Prononce uniquement un très bref au revoir poli et chaleureux.',
                        },
                      },
                    });
                    continue;
                  }

                  const isWebTool =
                    call.name === 'search_web' ||
                    call.name === 'web_search_osint' ||
                    call.name === 'search_social_platforms';
                  if (isWebTool) {
                    const q =
                      typeof (call.args as Record<string, unknown>)?.query ===
                      'string'
                        ? String(
                            (call.args as Record<string, unknown>).query
                          ).trim()
                        : '';
                    safeSend({
                      type: 'searchStatus',
                      active: true,
                      query:
                        call.name === 'search_social_platforms' && q
                          ? `Réseaux sociaux · ${q}`
                          : q,
                    });
                  }

                  const liveSpeaker = getLiveSessionSpeaker();
                  const toolResult = await executeSoraTool(
                    call.name,
                    (call.args as Record<string, unknown>) ?? {},
                    {
                      memoryEnabled: currentMemoryEnabled,
                      channel: currentMode,
                      isThirdPartySession: liveSpeaker.isThirdParty,
                      detectedVisitorName: liveSpeaker.visitorName,
                      latestUserMessage: currentUserTurnText.trim(),
                      recentSearchSources: liveSearchSources,
                      githubToken: !liveSpeaker.isThirdParty ? getWsGithubToken() : undefined,
                      githubLogin: !liveSpeaker.isThirdParty
                        ? getWsGithubSession()?.user.login
                        : undefined,
                      gmailAccessToken: !liveSpeaker.isThirdParty
                        ? wsGmailAccessToken
                        : undefined,
                      gmailTokensMap: !liveSpeaker.isThirdParty
                        ? wsGmailTokensMap
                        : undefined,
                      imapSessionsMap: !liveSpeaker.isThirdParty
                        ? wsImapSessionsMap
                        : undefined,
                      microsoftSessionsMap: !liveSpeaker.isThirdParty
                        ? wsMicrosoftSessionsMap
                        : undefined,
                      microsoftCookieSid: !liveSpeaker.isThirdParty
                        ? wsMicrosoftCookieSid
                        : undefined,
                      archiveSessionsMap: !liveSpeaker.isThirdParty
                        ? wsArchiveSessionsMap
                        : undefined,
                      jmapSessionsMap: !liveSpeaker.isThirdParty
                        ? wsJmapSessionsMap
                        : undefined,
                      phoneSessionIds: !liveSpeaker.isThirdParty
                        ? wsPhoneSessionIds
                        : undefined,
                      onMemoryMutation: (ev) =>
                        safeSend({ type: 'memoryAction', event: ev }),
                      onOsintFinding: (finding) =>
                        safeSend({ type: 'osintFinding', finding }),
                      onSourcesFound: (sources) => {
                        for (const src of sources) {
                          if (!liveSearchSources.some((s) => s.uri === src.uri)) {
                            liveSearchSources.push(src);
                          }
                        }
                        safeSend({ type: 'sources', sources });
                      },
                      onSocialResultsFound: (results) =>
                        safeSend({ type: 'socialResults', results }),
                      onShareCreated: (resource) =>
                        safeSend({ type: 'shareCreated', resource }),
                      onShareUpdated: (resource) =>
                        safeSend({ type: 'shareUpdated', resource }),
                      onAppLinksUpdated: (links) =>
                        safeSend({ type: 'appLinksUpdated', links }),
                      onPanelCreated: (panel) =>
                        safeSend({ type: 'panelCreated', panel }),
                      onCodeProjectCreated: (project) =>
                        safeSend({ type: 'codeProjectCreated', project }),
                      onPrototypesCreated: (screens) =>
                        safeSend({ type: 'prototypesCreated', screens }),
                      onGmailPlatformsFound: (result) =>
                        safeSend({ type: 'gmailPlatforms', result }),
                      onGmailInboxFound: (result) =>
                        safeSend({ type: 'gmailInbox', result }),
                      onGmailAuthNeeded: (prompt) =>
                        safeSend({ type: 'gmailAuthPrompt', prompt }),
                      onEmailPublicFootprint: (result) =>
                        safeSend({ type: 'emailPublicFootprint', result }),
                      onPhoneAnalysis: (result) =>
                        safeSend({ type: 'phoneAnalysis', result }),
                      onPhoneActivity: (result) =>
                        safeSend({ type: 'phoneActivity', result }),
                      onPhoneAuthNeeded: (prompt) =>
                        safeSend({ type: 'phoneAuthPrompt', prompt }),
                      onPhoneLocationShare: (share) =>
                        safeSend({ type: 'phoneLocationShare', share }),
                      onDeviceInventoryPrompt: (prompt) =>
                        safeSend({ type: 'deviceInventoryPrompt', prompt }),
                      onLinkInventory: (result) =>
                        safeSend({ type: 'linkInventory', result }),
                      onLinkClone: (result) =>
                        safeSend({ type: 'linkClone', result }),
                      onEthicalHackingLesson: (lesson) =>
                        safeSend({ type: 'ethicalHackingLesson', lesson }),
                      onSecurityAuditReport: (report) =>
                        safeSend({ type: 'securityAuditReport', report }),
                      onAssetCartography: (cartography) =>
                        safeSend({ type: 'assetCartography', cartography }),
                      onVulnerabilityAssessment: (assessment) =>
                        safeSend({ type: 'vulnerabilityAssessment', assessment }),
                      onAcademicThesis: (thesis) =>
                        safeSend({ type: 'academicThesis', thesis }),
                      onMusicPerformance: (performance) =>
                        safeSend({ type: 'musicPerformance', performance }),
                      onMeetCard: (card) =>
                        safeSend({ type: 'meetCard', card }),
                    }
                  );
                  if (isWebTool) {
                    safeSend({ type: 'searchStatus', active: false });
                  }
                  responses.push({
                    id: call.id,
                    name: call.name,
                    response: { result: toolResult },
                  });
                }
                if (responses.length > 0 && liveSession) {
                  try {
                    liveSession.sendToolResponse({
                      functionResponses: responses,
                    });
                  } catch {
                    // ignore if session closed mid-tool
                  }
                }
              }
            },
            onerror: (err) => {
              if (attemptEpoch !== sessionEpoch || closed) return;
              console.error('Gemini Live error:', err);
              const errMsg = err instanceof Error ? err.message : String(err);
              if (isQuotaExhaustedError(errMsg)) {
                markLiveQuotaCooldown();
                activateRelayFallback();
                return;
              }
              if (!isTransientOverloadError(errMsg)) {
                safeSend({
                  type: 'error',
                  message: formatErrorMessage(err).message,
                });
              }
            },
            onclose: (ev) => {
              sessionClosedLocally = true;
              if (readyTimer) {
                clearTimeout(readyTimer);
                readyTimer = null;
              }
              if (attemptEpoch !== sessionEpoch) return;
              console.warn('Gemini Live closed:', ev?.code, ev?.reason);
              liveSession = null;

              if (hangupRequested || closed) {
                if (hangupTimer) {
                  clearTimeout(hangupTimer);
                  hangupTimer = null;
                }
                safeSend({
                  type: 'closed',
                  code: ev?.code,
                  reason: ev?.reason || '',
                  graceful: true,
                });
                return;
              }

              scheduleRecovery(ev?.reason || '', ev?.code);
            },
          },
        });
      };

      try {
        try {
          liveSession = await connectSession(currentVoiceName);
        } catch (firstErr) {
          if (
            !isInvalidVoiceError(firstErr) ||
            isTransientOverloadError(firstErr) ||
            isQuotaExhaustedError(firstErr)
          ) {
            throw firstErr;
          }
          currentVoiceName = CALM_SORA_FALLBACK_VOICE;
          liveSession = await connectSession(CALM_SORA_FALLBACK_VOICE);
        }
        if (readyTimer) clearTimeout(readyTimer);
        readyTimer = setTimeout(markReady, 650);
      } catch (err) {
        console.error('Gemini Live connect failed:', err);
        const errMsg = err instanceof Error ? err.message : String(err);
        if (isQuotaExhaustedError(errMsg)) {
          markLiveQuotaCooldown();
          activateRelayFallback();
        } else if (isTransientOverloadError(errMsg)) {
          scheduleRecovery(errMsg, 1013);
        } else {
          const formatted = formatErrorMessage(err);
          safeSend({ type: 'error', message: formatted.message });
        }
      }
    };

    let authHandshakeTimer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
      if (!wsAuthenticated && !closed) {
        safeSend({
          type: 'error',
          code: 'UNAUTHORIZED',
          message:
            'Authentification requise avant d’ouvrir la session vocale.',
        });
        try {
          clientWs.close(4001, 'Authentication timeout');
        } catch {
          // ignore
        }
      }
    }, 8000);

    const clearAuthHandshakeTimer = () => {
      if (authHandshakeTimer) {
        clearTimeout(authHandshakeTimer);
        authHandshakeTimer = null;
      }
    };

    clientWs.on('message', async (rawData) => {
      let parsed: {
        type?: string;
        authToken?: string;
        githubSessionId?: string;
        gmailAccessToken?: string;
        gmailTokensMap?: unknown;
        imapSessionsMap?: unknown;
        microsoftSessionsMap?: unknown;
        archiveSessionsMap?: unknown;
        jmapSessionsMap?: unknown;
        phoneSessionIds?: unknown;
        data?: string;
        text?: string;
        voiceName?: string;
        playing?: boolean;
        mode?: CommunicationMode;
        meetingMode?: 'duet' | 'group';
        meetingParticipants?: unknown;
        meetingTitle?: string;
        memoryEnabled?: boolean;
        memories?: MemoryItem[];
        recentHistory?: Array<{ role: 'user' | 'sora'; text: string }>;
      };

      try {
        parsed = JSON.parse(rawData.toString());
      } catch {
        return;
      }

      if (parsed.type === 'init') {
        if (!hasConfiguredPassword() || !verifyAuthToken(parsed.authToken)) {
          safeSend({
            type: 'error',
            code: 'UNAUTHORIZED',
            message:
              'Accès verrouillé. Saisissez le mot de passe défini par Babacar.',
          });
          try {
            clientWs.close(4001, 'Unauthorized');
          } catch {
            // ignore
          }
          return;
        }
        wsAuthenticated = true;
        clearAuthHandshakeTimer();

        const rawWsCookies =
          typeof wsReq?.headers?.cookie === 'string' ? wsReq.headers.cookie : '';
        const wsGithubSid = rawWsCookies
          .split(';')
          .map((part) => part.trim())
          .find((part) => part.startsWith(`${SESSION_COOKIE_NAME}=`))
          ?.slice(SESSION_COOKIE_NAME.length + 1);
        wsGithubSessionId = wsGithubSid ? decodeURIComponent(wsGithubSid) : undefined;
        const wsMsSid = rawWsCookies
          .split(';')
          .map((part) => part.trim())
          .find((part) => part.startsWith(`${MS_SESSION_COOKIE_NAME}=`))
          ?.slice(MS_SESSION_COOKIE_NAME.length + 1);
        wsMicrosoftCookieSid = wsMsSid ? decodeURIComponent(wsMsSid) : undefined;

        if (
          typeof parsed.githubSessionId === 'string' &&
          parsed.githubSessionId.trim()
        ) {
          wsGithubSessionId = parsed.githubSessionId.trim();
        }
        if (
          typeof parsed.gmailAccessToken === 'string' &&
          parsed.gmailAccessToken.trim()
        ) {
          wsGmailAccessToken = parsed.gmailAccessToken.trim();
        } else {
          wsGmailAccessToken = undefined;
        }
        if (parsed.gmailTokensMap && typeof parsed.gmailTokensMap === 'object') {
          wsGmailTokensMap = parseSessionHeaderJson(
            JSON.stringify(parsed.gmailTokensMap)
          );
        }
        if (parsed.imapSessionsMap && typeof parsed.imapSessionsMap === 'object') {
          wsImapSessionsMap = parseSessionHeaderJson(
            JSON.stringify(parsed.imapSessionsMap)
          );
        }
        if (parsed.microsoftSessionsMap && typeof parsed.microsoftSessionsMap === 'object') {
          wsMicrosoftSessionsMap = parseSessionHeaderJson(
            JSON.stringify(parsed.microsoftSessionsMap)
          );
        }
        if (parsed.archiveSessionsMap && typeof parsed.archiveSessionsMap === 'object') {
          wsArchiveSessionsMap = parseSessionHeaderJson(
            JSON.stringify(parsed.archiveSessionsMap)
          );
        }
        if (parsed.jmapSessionsMap && typeof parsed.jmapSessionsMap === 'object') {
          wsJmapSessionsMap = parseSessionHeaderJson(
            JSON.stringify(parsed.jmapSessionsMap)
          );
        }
        if (Array.isArray(parsed.phoneSessionIds)) {
          wsPhoneSessionIds = parsePhoneSessionsHeader(
            JSON.stringify(parsed.phoneSessionIds)
          );
        }

        if (!process.env.GEMINI_API_KEY) {
          safeSend({
            type: 'error',
            message:
              'La clé GEMINI_API_KEY est absente sur le serveur. Ajoutez-la dans les variables d’environnement.',
          });
          return;
        }

        clearTimers();
        closeLiveSessionQuietly();
        sessionEpoch += 1;
        relayCancelToken += 1;
        hangupRequested = false;
        liveRetryCount = 0;
        transportMode = 'idle';
        currentUserTurnText = '';
        currentSoraTurnText = '';
        resetLiveTurnGate();

        currentMemoryEnabled = Boolean(parsed.memoryEnabled);
        currentMemories = Array.isArray(parsed.memories) ? parsed.memories : [];
        currentMode = parsed.mode === 'mixed' ? 'mixed' : 'voice';
        currentVoiceName = CALM_SORA_VOICE;
        currentMeetingMode = parsed.meetingMode === 'group' ? 'group' : 'duet';
        currentMeetingParticipants = normalizeMeetingParticipants(
          parsed.meetingParticipants
        );
        currentMeetingTitle =
          typeof parsed.meetingTitle === 'string'
            ? parsed.meetingTitle.trim().slice(0, 140)
            : '';
        groupTurnInvited = false;
        groupFollowUpUntilMs = 0;
        recentTurns = Array.isArray(parsed.recentHistory)
          ? parsed.recentHistory
              .slice(-10)
              .filter(
                (h) =>
                  (h.role === 'user' || h.role === 'sora') &&
                  typeof h.text === 'string' &&
                  h.text.trim().length > 0
              )
          : [];

        void startLiveConnection(sessionEpoch);
        return;
      }

      if (!wsAuthenticated) {
        safeSend({
          type: 'error',
          code: 'UNAUTHORIZED',
          message:
            'Accès verrouillé. Saisissez le mot de passe défini par Babacar.',
        });
        try {
          clientWs.close(4001, 'Unauthorized');
        } catch {
          // ignore
        }
        return;
      }

      if (parsed.type === 'audio' && typeof parsed.data === 'string') {
        if (transportMode === 'live' && liveSession) {
          try {
            const pcmBuf = Buffer.from(parsed.data, 'base64');
            if (pcmBuf.length >= 4) {
              const rms = computePcm16Rms(pcmBuf);
              const chunkMs = (pcmBuf.length / (16000 * 2)) * 1000;
              if (rms >= 0.018) {
                liveUserActiveAudioMs += chunkMs;
                if (rms > liveUserPeakRms) {
                  liveUserPeakRms = rms;
                }
              }
            }
            liveSession.sendRealtimeInput({
              audio: { data: parsed.data, mimeType: 'audio/pcm;rate=16000' },
            });
            lastLiveInputSentAtMs = Date.now();
          } catch {
            // ignore transient send error while reconnecting
          }
        } else if (transportMode === 'relay') {
          handleRelayAudioChunk(parsed.data);
        }
      } else if (parsed.type === 'text' && typeof parsed.text === 'string') {
        const cleanText = parsed.text.trim();
        if (!cleanText) return;
        groupTurnInvited = true;
        if (currentMeetingMode === 'group') {
          emitMeetingListenState('addressed');
        }
        if (transportMode === 'live' && liveSession) {
          currentUserTurnText += ` ${cleanText}`;
          authorizeAndFlushLiveOutputs();
          try {
            liveSession.sendRealtimeInput({ text: cleanText });
            lastLiveInputSentAtMs = Date.now();
          } catch {
            // ignore transient send error
          }
        } else if (transportMode === 'relay') {
          const myToken = ++relayCancelToken;
          relayProcessing = true;
          pushRecentTurn('user', cleanText);
          void runRelaySoraReply(cleanText, myToken).finally(() => {
            if (myToken === relayCancelToken) {
              relayProcessing = false;
              groupTurnInvited = false;
              if (currentMeetingMode === 'group') {
                emitMeetingListenState('listening');
              }
            }
          });
        }
      } else if (parsed.type === 'inviteSoraToSpeak') {
        groupTurnInvited = true;
        emitMeetingListenState('addressed');
        const invitePrompt =
          typeof parsed.text === 'string' && parsed.text.trim()
            ? parsed.text.trim().slice(0, 400)
            : 'On vient de te passer la parole en réunion. Rebondis brièvement, naturellement et humainement sur ce qui vient d’être discuté.';
        if (transportMode === 'live' && liveSession) {
          authorizeAndFlushLiveOutputs();
          try {
            liveSession.sendRealtimeInput({ text: invitePrompt });
            lastLiveInputSentAtMs = Date.now();
          } catch {
            // ignore transient send error
          }
        } else if (transportMode === 'relay') {
          const myToken = ++relayCancelToken;
          relayProcessing = true;
          void runRelaySoraReply(invitePrompt, myToken, false).finally(() => {
            if (myToken === relayCancelToken) {
              relayProcessing = false;
              groupTurnInvited = false;
              emitMeetingListenState(
                currentMeetingMode === 'group' ? 'listening' : 'idle'
              );
            }
          });
        }
      } else if (parsed.type === 'setMeetingMode') {
        currentMeetingMode = parsed.meetingMode === 'group' ? 'group' : 'duet';
        if (Array.isArray(parsed.meetingParticipants)) {
          currentMeetingParticipants = normalizeMeetingParticipants(
            parsed.meetingParticipants
          );
        }
        if (typeof parsed.meetingTitle === 'string') {
          currentMeetingTitle = parsed.meetingTitle.trim().slice(0, 140);
        }
        groupTurnInvited = false;
        groupFollowUpUntilMs = 0;
        resetLiveTurnGate();
        emitMeetingListenState(
          currentMeetingMode === 'group' ? 'listening' : 'idle'
        );
        if (transportMode === 'live' && liveSession) {
          try {
            liveSession.sendContextUpdate({
              systemInstruction: buildCurrentSystemInstruction(),
            });
          } catch {
            // ignore if reconnecting
          }
        }
      } else if (parsed.type === 'interrupt') {
        relayCancelToken += 1;
        relayProcessing = false;
        clientPlaybackActive = false;
        clientPlaybackEndedAtMs = Date.now();
        currentSoraTurnText = '';
        safeSend({ type: 'interrupted' });
      } else if (parsed.type === 'micMuted') {
        if (transportMode === 'relay') {
          flushPendingRelayUtterance();
        }
      } else if (parsed.type === 'playbackState') {
        const isPlaying = Boolean(parsed.playing);
        if (clientPlaybackActive && !isPlaying) {
          clientPlaybackEndedAtMs = Date.now();
        }
        clientPlaybackActive = isPlaying;
      } else if (parsed.type === 'setVoice' && typeof parsed.voiceName === 'string') {
        currentVoiceName = CALM_SORA_VOICE;
        safeSend({ type: 'voiceApplied', voiceName: currentVoiceName });
      } else if (parsed.type === 'setGmailToken') {
        wsGmailAccessToken =
          typeof parsed.gmailAccessToken === 'string' &&
          parsed.gmailAccessToken.trim()
            ? parsed.gmailAccessToken.trim()
            : undefined;
        if (parsed.gmailTokensMap && typeof parsed.gmailTokensMap === 'object') {
          wsGmailTokensMap = parseSessionHeaderJson(
            JSON.stringify(parsed.gmailTokensMap)
          );
        }
        if (parsed.imapSessionsMap && typeof parsed.imapSessionsMap === 'object') {
          wsImapSessionsMap = parseSessionHeaderJson(
            JSON.stringify(parsed.imapSessionsMap)
          );
        }
        if (parsed.microsoftSessionsMap && typeof parsed.microsoftSessionsMap === 'object') {
          wsMicrosoftSessionsMap = parseSessionHeaderJson(
            JSON.stringify(parsed.microsoftSessionsMap)
          );
        }
        if (parsed.archiveSessionsMap && typeof parsed.archiveSessionsMap === 'object') {
          wsArchiveSessionsMap = parseSessionHeaderJson(
            JSON.stringify(parsed.archiveSessionsMap)
          );
        }
        if (parsed.jmapSessionsMap && typeof parsed.jmapSessionsMap === 'object') {
          wsJmapSessionsMap = parseSessionHeaderJson(
            JSON.stringify(parsed.jmapSessionsMap)
          );
        }
        if (Array.isArray(parsed.phoneSessionIds)) {
          wsPhoneSessionIds = parsePhoneSessionsHeader(
            JSON.stringify(parsed.phoneSessionIds)
          );
        }
      } else if (parsed.type === 'context') {
        currentMemoryEnabled = Boolean(parsed.memoryEnabled);
        currentMemories = Array.isArray(parsed.memories) ? parsed.memories : [];
        currentMode = parsed.mode === 'mixed' ? 'mixed' : 'voice';
        currentVoiceName = CALM_SORA_VOICE;
        if (parsed.meetingMode === 'group' || parsed.meetingMode === 'duet') {
          currentMeetingMode = parsed.meetingMode;
        }
        if (Array.isArray(parsed.meetingParticipants)) {
          currentMeetingParticipants = normalizeMeetingParticipants(
            parsed.meetingParticipants
          );
        }
        if (typeof parsed.meetingTitle === 'string') {
          currentMeetingTitle = parsed.meetingTitle.trim().slice(0, 140);
        }
        const voiceChanged = false;
        if (transportMode === 'live' && liveSession) {
          if (voiceChanged) {
            clearTimers();
            closeLiveSessionQuietly();
            sessionEpoch += 1;
            safeSend({
              type: 'reconnecting',
              message: `Application de la voix ${currentVoiceName}...`,
            });
            void startLiveConnection(sessionEpoch);
          } else {
            try {
              liveSession.sendContextUpdate({
                systemInstruction: buildCurrentSystemInstruction(),
              });
            } catch {
              // ignore if reconnecting
            }
          }
        } else if (voiceChanged) {
          safeSend({ type: 'voiceApplied', voiceName: currentVoiceName });
        }
      }
    });

    clientWs.on('close', () => {
      closed = true;
      clearAuthHandshakeTimer();
      clearInterval(heartbeatTimer);
      sessionEpoch += 1;
      relayCancelToken += 1;
      clearTimers();
      closeLiveSessionQuietly();
    });
  });

  server.on('error', (err) => {
    console.error('[Sora] Server error:', err);
    process.exit(1);
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Sora server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[Sora] Fatal startup error:', err);
  process.exit(1);
});
