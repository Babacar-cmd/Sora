import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  GoogleGenAI,
  Modality,
  Type,
  type Content,
  type FunctionDeclaration,
  type LiveServerMessage,
  type Part,
} from '@google/genai';
import { buildSoraSystemPrompt } from './server/soraPrompt.ts';
import { analyzeNumericDataset } from './server/engineeringTools.ts';
import {
  checkDomainSecurity,
  inspectEmailDomainContext,
  lookupRdap,
} from './server/osintTools.ts';
import {
  CURATED_FEMALE_VOICES,
  type ChatMessage,
  type CommunicationMode,
  type GroundingSource,
  type MemoryCategory,
  type MemoryItem,
  type MemoryMutationEvent,
  type OsintFinding,
} from './src/types/sora.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT =
  process.env.NODE_ENV === 'production'
    ? Number(process.env.PORT) || 3000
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
];

const liveWebSearchTool: FunctionDeclaration = {
  name: 'web_search_osint',
  description:
    'Effectue une recherche web actualisée via Google Search pour vérifier des faits, l’actualité ou des incidents publics connus.',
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
    onMemoryMutation: (ev: MemoryMutationEvent) => void;
    onOsintFinding: (finding: OsintFinding) => void;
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

  if (name === 'analyze_numeric_dataset') {
    const label = typeof args.label === 'string' ? args.label : 'Série numérique';
    const analysis = analyzeNumericDataset(args.values, label);
    if (!analysis.ok) {
      return { error: analysis.error };
    }
    return { ...analysis.result };
  }

  if (name === 'web_search_osint') {
    const query = typeof args.query === 'string' ? args.query.trim() : '';
    if (!query) return { error: 'Requête vide.' };
    try {
      const searchRes = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: query,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });
      const sources: GroundingSource[] = [];
      const chunks = searchRes.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      for (const chunk of chunks) {
        if (chunk.web?.uri) {
          sources.push({
            title: chunk.web.title ?? chunk.web.uri,
            uri: chunk.web.uri,
          });
        }
      }
      if (sources.length > 0) {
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
      return {
        answer: searchRes.text ?? 'Aucun résultat exploitable.',
        sources,
      };
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      if (rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED')) {
        return {
          unavailable: true,
          note:
            'La recherche Google Search en direct n’est pas disponible sur le palier gratuit de cette clé API. Indique-le honnêtement à l’utilisateur sans rien inventer, et propose plutôt une vérification DNS/RDAP directe si c’est un domaine.',
        };
      }
      return {
        error: rawMsg || 'Erreur de recherche web.',
      };
    }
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

function formatErrorMessage(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return {
      status: 403,
      message:
        'La clé API Gemini semble absente ou invalide. Vérifiez qu’il s’agit bien d’une clé Google AI Studio (AIza...).',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message:
        'Le quota de requêtes Gemini est temporairement atteint. Patientez quelques secondes ou vérifiez votre clé Google AI Studio.',
    };
  }
  return {
    status: 500,
    message: msg || 'Une erreur inattendue est survenue côté serveur.',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/voices', async (_req, res) => {
    try {
      const { voices = [] } = await liveAi.voices.list({
        type: ['prebuilt'],
        gender: ['female'],
        page_size: 40,
      });
      const curatedIds = new Set(CURATED_FEMALE_VOICES.map((v) => v.id));
      const matched = voices
        .filter((v) => v.id && (curatedIds.has(v.id) || v.language_code?.startsWith('fr')))
        .slice(0, 8)
        .map((v) => ({
          id: v.id as string,
          label: v.display_name || (v.id as string),
          description: v.description || 'Voix féminine naturelle',
        }));

      res.json({
        voices: matched.length > 0 ? matched : CURATED_FEMALE_VOICES,
      });
    } catch {
      res.json({ voices: CURATED_FEMALE_VOICES });
    }
  });

  app.post('/api/chat', async (req, res) => {
    const body = req.body as {
      messages?: ChatMessage[];
      mode?: CommunicationMode;
      memoryEnabled?: boolean;
      memories?: MemoryItem[];
    };

    const rawMessages = Array.isArray(body?.messages) ? body.messages : [];
    if (rawMessages.length === 0) {
      res.status(400).json({ error: 'Aucun message fourni.' });
      return;
    }

    const mode: CommunicationMode =
      body.mode === 'voice' || body.mode === 'mixed' ? body.mode : 'text';
    const memoryEnabled = Boolean(body.memoryEnabled);
    const memories: MemoryItem[] = Array.isArray(body.memories)
      ? body.memories.slice(0, 60)
      : [];

    const systemInstruction = buildSoraSystemPrompt({
      mode,
      memoryEnabled,
      memories,
    });

    const contents: Content[] = rawMessages
      .slice(-24)
      .filter((m) => typeof m.text === 'string' && m.text.trim().length > 0)
      .map((m) => ({
        role: m.role === 'user' ? 'user' : 'model',
        parts: [{ text: m.text.trim() }],
      }));

    if (contents.length === 0) {
      res.status(400).json({ error: 'Le message est vide.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');

    const sendEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      const tools = [
        {
          functionDeclarations: [
            ...soraFunctionDeclarations,
            liveWebSearchTool,
          ],
        },
      ];

      const allSources: GroundingSource[] = [];
      let loopContents = [...contents];
      let rounds = 0;

      while (rounds < 3) {
        rounds += 1;
        let stream;
        try {
          stream = await ai.models.generateContentStream({
            model: 'gemini-4-hydrogen',
            contents: loopContents,
            config: {
              systemInstruction,
              tools,
            },
          });
        } catch (primaryErr) {
          const errStr = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
          if (errStr.includes('503') || errStr.includes('429') || errStr.includes('RESOURCE_EXHAUSTED') || errStr.includes('UNAVAILABLE')) {
            stream = await ai.models.generateContentStream({
              model: 'gemini-3.1-flash-lite',
              contents: loopContents,
              config: {
                systemInstruction,
                tools,
              },
            });
          } else {
            throw primaryErr;
          }
        }

        const turnParts: Part[] = [];
        const pendingFunctionCalls: Array<{
          id?: string;
          name: string;
          args: Record<string, unknown>;
        }> = [];

        let streamSucceeded = false;
        try {
          for await (const chunk of stream) {
            const textDelta = chunk.text;
            if (textDelta) {
              sendEvent({ type: 'delta', text: textDelta });
            }

            const candidate = chunk.candidates?.[0];
            const parts = candidate?.content?.parts ?? [];
            for (const part of parts) {
              turnParts.push(part);
              if (part.functionCall?.name) {
                pendingFunctionCalls.push({
                  id: part.functionCall.id,
                  name: part.functionCall.name,
                  args: (part.functionCall.args as Record<string, unknown>) ?? {},
                });
              }
            }

            const chunkSources = extractGroundingSources(
              candidate?.groundingMetadata?.groundingChunks
            );
            for (const src of chunkSources) {
              if (!allSources.some((s) => s.uri === src.uri)) {
                allSources.push(src);
              }
            }
          }
          streamSucceeded = true;
        } catch (streamErr) {
          const errStr = streamErr instanceof Error ? streamErr.message : String(streamErr);
          if (turnParts.length === 0 && (errStr.includes('503') || errStr.includes('429') || errStr.includes('RESOURCE_EXHAUSTED') || errStr.includes('UNAVAILABLE'))) {
            const fallbackStream = await ai.models.generateContentStream({
              model: 'gemini-3.1-flash-lite',
              contents: loopContents,
              config: {
                systemInstruction,
                tools,
              },
            });
            for await (const chunk of fallbackStream) {
              const textDelta = chunk.text;
              if (textDelta) {
                sendEvent({ type: 'delta', text: textDelta });
              }
              const candidate = chunk.candidates?.[0];
              const parts = candidate?.content?.parts ?? [];
              for (const part of parts) {
                turnParts.push(part);
                if (part.functionCall?.name) {
                  pendingFunctionCalls.push({
                    id: part.functionCall.id,
                    name: part.functionCall.name,
                    args: (part.functionCall.args as Record<string, unknown>) ?? {},
                  });
                }
              }
            }
            streamSucceeded = true;
          }
          if (!streamSucceeded) {
            throw streamErr;
          }
        }

        if (pendingFunctionCalls.length === 0) {
          break;
        }

        const functionResponseParts: Part[] = [];
        for (const call of pendingFunctionCalls) {
          const toolResult = await executeSoraTool(call.name, call.args, {
            memoryEnabled,
            onMemoryMutation: (ev) => sendEvent({ type: 'memory', event: ev }),
            onOsintFinding: (finding) => sendEvent({ type: 'osint', finding }),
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

      if (allSources.length > 0) {
        sendEvent({ type: 'sources', sources: allSources });
      }
      sendEvent({ type: 'done' });
      res.end();
    } catch (err) {
      const formatted = formatErrorMessage(err);
      sendEvent({ type: 'error', message: formatted.message });
      res.end();
    }
  });

  app.post('/api/tts', async (req, res) => {
    const body = req.body as { text?: string; voiceName?: string };
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    const requestedVoice = typeof body?.voiceName === 'string' ? body.voiceName.trim() : 'Kore';

    if (!text) {
      res.status(400).json({ error: 'Texte requis pour la synthèse vocale.' });
      return;
    }

    const cleanSpeechText = text
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[*_#>-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1800);

    if (!cleanSpeechText) {
      res.status(400).json({ error: 'Aucun texte lisible.' });
      return;
    }

    const trySynthesize = async (voiceName: string) => {
      return ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: cleanSpeechText,
                speechMetadata: {
                  style:
                    'Voix féminine chaleureuse, naturelle, cultivée, française fluide et bienveillante',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });
    };

    try {
      let response;
      try {
        response = await trySynthesize(requestedVoice);
      } catch {
        response = await trySynthesize('Kore');
      }

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!base64Audio) {
        res.status(502).json({ error: 'Audio non généré par le modèle vocal.' });
        return;
      }

      res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
    } catch (err) {
      const formatted = formatErrorMessage(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/osint/inspect', async (req, res) => {
    const body = req.body as {
      type?: 'domain' | 'email';
      target?: string;
      confirmed?: boolean;
    };
    const target = typeof body?.target === 'string' ? body.target.trim() : '';
    if (!target) {
      res.status(400).json({ error: 'Cible requise.' });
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

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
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
    if (reqUrl.pathname === '/ws/live') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  wss.on('connection', (clientWs: WebSocket) => {
    let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let currentMemoryEnabled = false;
    let closed = false;

    const safeSend = (payload: Record<string, unknown>) => {
      if (!closed && clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    clientWs.on('message', async (rawData) => {
      let parsed: {
        type?: string;
        data?: string;
        text?: string;
        voiceName?: string;
        mode?: CommunicationMode;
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
        if (!process.env.GEMINI_API_KEY) {
          safeSend({
            type: 'error',
            message:
              'La clé GEMINI_API_KEY est absente sur le serveur. Ajoutez-la dans les variables d’environnement.',
          });
          return;
        }

        currentMemoryEnabled = Boolean(parsed.memoryEnabled);
        const memories = Array.isArray(parsed.memories) ? parsed.memories : [];
        const mode: CommunicationMode =
          parsed.mode === 'mixed' ? 'mixed' : 'voice';
        const voiceName = parsed.voiceName || 'Aoede';

        const historySummary =
          Array.isArray(parsed.recentHistory) && parsed.recentHistory.length > 0
            ? '\n\nCONTEXTE RÉCENT DE LA CONVERSATION EN COURS :\n' +
              parsed.recentHistory
                .slice(-10)
                .map((h) => `${h.role === 'user' ? 'Utilisateur' : 'Sora'} : ${h.text}`)
                .join('\n')
            : '';

        const systemInstruction =
          buildSoraSystemPrompt({
            mode,
            memoryEnabled: currentMemoryEnabled,
            memories,
          }) + historySummary;

        let readySent = false;
        const markReady = () => {
          if (!readySent) {
            readySent = true;
            safeSend({ type: 'ready' });
          }
        };

        const connectSession = async (chosenVoice: string) => {
          return liveAi.live.connect({
            model: 'gemini-4-live',
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: chosenVoice },
                },
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              tools: [
                {
                  functionDeclarations: [
                    ...soraFunctionDeclarations,
                    liveWebSearchTool,
                  ],
                },
              ],
              systemInstruction,
            },
            callbacks: {
              onmessage: async (message: LiveServerMessage) => {
                if (message.setupComplete) {
                  markReady();
                }

                const content = message.serverContent;

                if (content?.inputTranscription?.text) {
                  safeSend({
                    type: 'inputTranscript',
                    text: content.inputTranscription.text,
                  });
                }

                if (content?.outputTranscription?.text) {
                  safeSend({
                    type: 'outputTranscript',
                    text: content.outputTranscription.text,
                  });
                }

                for (const part of content?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    safeSend({ type: 'audio', data: part.inlineData.data });
                  }
                }

                if (content?.interrupted) {
                  safeSend({ type: 'interrupted' });
                }

                if (content?.turnComplete) {
                  safeSend({ type: 'turnComplete' });
                }

                const calls = message.toolCall?.functionCalls ?? [];
                if (calls.length > 0 && liveSession) {
                  const responses = [];
                  for (const call of calls) {
                    if (!call.name) continue;
                    const toolResult = await executeSoraTool(
                      call.name,
                      (call.args as Record<string, unknown>) ?? {},
                      {
                        memoryEnabled: currentMemoryEnabled,
                        onMemoryMutation: (ev) =>
                          safeSend({ type: 'memoryAction', event: ev }),
                        onOsintFinding: (finding) =>
                          safeSend({ type: 'osintFinding', finding }),
                      }
                    );
                    responses.push({
                      id: call.id,
                      name: call.name,
                      response: { result: toolResult },
                    });
                  }
                  if (responses.length > 0) {
                    liveSession.sendToolResponse({
                      functionResponses: responses,
                    });
                  }
                }
              },
              onerror: (err) => {
                console.error('Gemini Live error:', err);
                safeSend({
                  type: 'error',
                  message:
                    err instanceof Error
                      ? err.message
                      : 'Erreur de session vocale temps réel.',
                });
              },
              onclose: (ev) => {
                console.warn('Gemini Live closed:', ev?.code, ev?.reason);
                liveSession = null;
                safeSend({
                  type: 'closed',
                  code: ev?.code,
                  reason: ev?.reason || '',
                });
              },
            },
          });
        };

        try {
          try {
            liveSession = await connectSession(voiceName);
          } catch {
            liveSession = await connectSession('Kore');
          }
          // Fallback ready signal if setupComplete arrived before assignment or omitted
          setTimeout(markReady, 400);
        } catch (err) {
          console.error('Gemini Live connect failed:', err);
          const formatted = formatErrorMessage(err);
          safeSend({ type: 'error', message: formatted.message });
        }
        return;
      }

      if (!liveSession) return;

      if (parsed.type === 'audio' && typeof parsed.data === 'string') {
        liveSession.sendRealtimeInput({
          audio: { data: parsed.data, mimeType: 'audio/pcm;rate=16000' },
        });
      } else if (parsed.type === 'text' && typeof parsed.text === 'string') {
        const cleanText = parsed.text.trim();
        if (cleanText) {
          liveSession.sendRealtimeInput({ text: cleanText });
        }
      } else if (parsed.type === 'context') {
        currentMemoryEnabled = Boolean(parsed.memoryEnabled);
        const memories = Array.isArray(parsed.memories) ? parsed.memories : [];
        const mode: CommunicationMode =
          parsed.mode === 'mixed' ? 'mixed' : 'voice';
        liveSession.sendContextUpdate({
          systemInstruction: buildSoraSystemPrompt({
            mode,
            memoryEnabled: currentMemoryEnabled,
            memories,
          }),
        });
      }
    });

    clientWs.on('close', () => {
      closed = true;
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // ignore close errors
        }
        liveSession = null;
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Sora server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
