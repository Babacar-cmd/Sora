import { GoogleGenAI } from '@google/genai';
import type { SharedResource } from '../src/types/sora.ts';
import { createUploadShare } from './shareStore.ts';

const VALID_IMAGE_ASPECT_RATIOS = new Set([
  '1:1',
  '2:3',
  '3:2',
  '3:4',
  '4:3',
  '9:16',
  '16:9',
]);

const VALID_VIDEO_ASPECT_RATIOS = new Set(['16:9', '9:16']);

function getMediaBetaClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    apiVersion: 'v1beta',
    httpOptions: {
      timeout: 300_000,
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

function buildDesignerArtDirectedImagePrompt(options: {
  description: string;
  styleDirective?: string;
}): string {
  const base = options.description.trim();
  const style = options.styleDirective?.trim();

  // Enrich simple requests with Sora's creative director aesthetic while faithfully honoring Babacar's brief
  return [
    base,
    style
      ? `Artistic & design direction: ${style}.`
      : 'Art direction: editorial studio-grade composition, harmonious lighting, intentional color palette, refined textures, crisp focal hierarchy, realistic proportions, gallery-quality craft.',
  ].join(' ');
}

function buildDesignerArtDirectedVideoPrompt(options: {
  description: string;
  styleDirective?: string;
}): string {
  const base = options.description.trim();
  const style = options.styleDirective?.trim();

  return [
    base,
    style
      ? `Cinematography & design direction: ${style}.`
      : 'Cinematography & visual direction: smooth controlled camera motion, atmospheric natural lighting, harmonious color grading, crisp visual storytelling, rich tactile textures, coherent continuous motion.',
  ].join(' ');
}

function parseMediaError(err: unknown, mediaKind: 'image' | 'vidéo'): Error {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const lower = raw.toLowerCase();

  if (
    lower.includes('403') ||
    lower.includes('429') ||
    lower.includes('permission') ||
    lower.includes('billing') ||
    lower.includes('quota') ||
    lower.includes('paid') ||
    lower.includes('resource_exhausted')
  ) {
    return new Error(
      `La création de ${mediaKind} IA nécessite une clé GEMINI_API_KEY associée à un projet Google AI Studio facturé (Pay-as-you-go). Vérifiez ou sélectionnez votre clé API payante dans Settings > Secrets.`
    );
  }

  return new Error(
    `Impossible de générer la ${mediaKind} pour le moment : ${raw || 'erreur inattendue.'}`
  );
}

export async function generateArtDirectedImage(options: {
  description: string;
  title?: string;
  aspectRatio?: string;
  quality?: 'standard' | 'hd';
  styleDirective?: string;
}): Promise<SharedResource> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('Clé GEMINI_API_KEY manquante pour générer des images.');
  }

  const client = getMediaBetaClient();
  const aspectRatio =
    options.aspectRatio && VALID_IMAGE_ASPECT_RATIOS.has(options.aspectRatio)
      ? options.aspectRatio
      : '16:9';

  const useProModel = options.quality === 'hd';
  const model = useProModel
    ? 'gemini-nano-banana-3'
    : 'gemini-3.1-flash-lite-image';

  const directedPrompt = buildDesignerArtDirectedImagePrompt({
    description: options.description,
    styleDirective: options.styleDirective,
  });

  try {
    const interaction = await client.interactions.create({
      model,
      input: directedPrompt,
      response_format: {
        type: 'image',
        aspect_ratio: aspectRatio as
          | '1:1'
          | '2:3'
          | '3:2'
          | '3:4'
          | '4:3'
          | '9:16'
          | '16:9',
        ...(useProModel ? { image_size: '2K' } : {}),
      },
      background: false,
      store: false,
      stream: false,
    });

    let base64Data = interaction.output_image?.data;
    let mimeType = interaction.output_image?.mime_type || 'image/png';

    if (!base64Data && Array.isArray(interaction.steps)) {
      for (const step of interaction.steps) {
        const s = step as unknown as Record<string, unknown>;
        const content = s.content as
          | Array<{ type?: string; data?: string; mime_type?: string }>
          | undefined;
        if (Array.isArray(content)) {
          for (const block of content) {
            if (block?.type === 'image' && block.data) {
              base64Data = block.data;
              mimeType = block.mime_type || mimeType;
              break;
            }
          }
        }
        if (base64Data) break;
      }
    }

    if (!base64Data) {
      throw new Error('Le modèle n’a retourné aucune donnée image exploitable.');
    }

    const buffer = Buffer.from(base64Data, 'base64');
    const cleanTitle =
      options.title?.trim().slice(0, 140) ||
      `Création visuelle · ${options.description.trim().slice(0, 56)}`;

    const resource = createUploadShare({
      buffer,
      originalName: `${cleanTitle}.png`,
      mimeType,
      title: cleanTitle,
      subtitle: `Direction artistique Sora · Format ${aspectRatio}`,
      summary: options.description.trim().slice(0, 500),
      createdBy: 'sora',
    });

    return resource;
  } catch (err) {
    throw parseMediaError(err, 'image');
  }
}

export async function generateArtDirectedVideo(options: {
  description: string;
  title?: string;
  aspectRatio?: string;
  durationSeconds?: number;
  resolution?: '720p' | '1080p';
  styleDirective?: string;
}): Promise<SharedResource> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Clé GEMINI_API_KEY manquante pour générer des vidéos.');
  }

  const client = getMediaBetaClient();
  const aspectRatio =
    options.aspectRatio && VALID_VIDEO_ASPECT_RATIOS.has(options.aspectRatio)
      ? (options.aspectRatio as '16:9' | '9:16')
      : '16:9';

  const rawDuration =
    typeof options.durationSeconds === 'number' &&
    Number.isFinite(options.durationSeconds)
      ? Math.min(12, Math.max(5, Math.round(options.durationSeconds)))
      : 6;
  const duration = `${rawDuration}s`;
  const resolution: '720p' | '1080p' =
    options.resolution === '1080p' ? '1080p' : '720p';

  const directedPrompt = buildDesignerArtDirectedVideoPrompt({
    description: options.description,
    styleDirective: options.styleDirective,
  });

  try {
    const interaction = await client.interactions.create(
      {
        model: 'gemini-omni-1.2-flash',
        input: directedPrompt,
        background: false,
        store: false,
        stream: false,
        response_format: {
          type: 'video',
          aspect_ratio: aspectRatio,
          duration,
          resolution,
        },
      },
      { timeout: 300_000 }
    );

    const videoBlock = interaction.output_video as
      | { data?: string; uri?: string; mime_type?: string }
      | undefined;

    let videoBuffer: Buffer | null = null;
    let mimeType = videoBlock?.mime_type || 'video/mp4';

    if (videoBlock?.data) {
      videoBuffer = Buffer.from(videoBlock.data, 'base64');
    } else if (videoBlock?.uri) {
      const parsed = new URL(videoBlock.uri);
      if (
        parsed.protocol !== 'https:' ||
        parsed.hostname !== 'generativelanguage.googleapis.com'
      ) {
        throw new Error('Origine de téléchargement vidéo non autorisée.');
      }
      const res = await fetch(parsed.toString(), {
        headers: { 'x-goog-api-key': apiKey },
      });
      if (!res.ok) {
        throw new Error(`Téléchargement vidéo refusé (HTTP ${res.status}).`);
      }
      const arr = await res.arrayBuffer();
      videoBuffer = Buffer.from(arr);
      mimeType = res.headers.get('content-type')?.split(';')[0] || 'video/mp4';
    }

    if (!videoBuffer || videoBuffer.length === 0) {
      throw new Error('Le modèle n’a retourné aucun flux vidéo exploitable.');
    }

    const cleanTitle =
      options.title?.trim().slice(0, 140) ||
      `Vidéo Sora · ${options.description.trim().slice(0, 56)}`;

    const resource = createUploadShare({
      buffer: videoBuffer,
      originalName: `${cleanTitle}.mp4`,
      mimeType: mimeType.startsWith('video/') ? mimeType : 'video/mp4',
      title: cleanTitle,
      subtitle: `Réalisation Sora · ${aspectRatio} · ${resolution} (${duration})`,
      summary: options.description.trim().slice(0, 500),
      createdBy: 'sora',
    });

    return resource;
  } catch (err) {
    throw parseMediaError(err, 'vidéo');
  }
}
