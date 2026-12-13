import React, { useState } from 'react';
import {
  ExternalLink,
  Play,
  ShieldCheck,
  Video,
  X,
} from 'lucide-react';
import type { SocialMediaResult, SocialPlatform } from '../types/sora';

interface SocialResultsGridProps {
  results: SocialMediaResult[];
}

const PLATFORM_META: Record<
  SocialPlatform,
  {
    label: string;
    badgeBg: string;
    badgeText: string;
    accentBorder: string;
    openLabel: string;
  }
> = {
  tiktok: {
    label: 'TikTok',
    badgeBg: 'bg-[#111111] dark:bg-[#1F2428]',
    badgeText: 'text-white',
    accentBorder: 'hover:border-[#111111]/40 dark:hover:border-[#2DD4BF]/45',
    openLabel: 'Voir sur TikTok',
  },
  instagram: {
    label: 'Instagram',
    badgeBg: 'bg-gradient-to-r from-[#D62976] via-[#E1306C] to-[#F77737]',
    badgeText: 'text-white',
    accentBorder: 'hover:border-[#E1306C]/45 dark:hover:border-[#F472B6]/45',
    openLabel: 'Voir sur Instagram',
  },
  facebook: {
    label: 'Facebook',
    badgeBg: 'bg-[#1877F2]',
    badgeText: 'text-white',
    accentBorder: 'hover:border-[#1877F2]/45 dark:hover:border-[#60A5FA]/45',
    openLabel: 'Voir sur Facebook',
  },
  snapchat: {
    label: 'Snapchat',
    badgeBg: 'bg-[#FACC15]',
    badgeText: 'text-[#18181B]',
    accentBorder: 'hover:border-[#CA8A04]/45 dark:hover:border-[#FACC15]/50',
    openLabel: 'Voir sur Snapchat',
  },
  video_web: {
    label: 'Vidéo · Actu',
    badgeBg: 'bg-[#0F766E] dark:bg-[#14B8A6]',
    badgeText: 'text-white dark:text-[#08201E]',
    accentBorder: 'hover:border-[#0F766E]/45 dark:hover:border-[#2DD4BF]/45',
    openLabel: 'Voir la vidéo',
  },
};

const ALLOWED_EMBED_HOSTS = [
  'www.tiktok.com',
  'www.instagram.com',
  'www.facebook.com',
  'geo.dailymotion.com',
  'www.dailymotion.com',
];

function isSafeHttpsUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isSafeEmbedUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return (
      parsed.protocol === 'https:' &&
      ALLOWED_EMBED_HOSTS.includes(parsed.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

export const SocialResultsGrid: React.FC<SocialResultsGridProps> = ({
  results,
}) => {
  const [activeEmbedId, setActiveEmbedId] = useState<string | null>(null);

  const safeResults = results.filter((r) => isSafeHttpsUrl(r.url));
  if (safeResults.length === 0) return null;

  return (
    <div className="mt-4 pt-3.5 border-t border-[#EFEFE9] dark:border-[#222A30] space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
          <Video className="w-3.5 h-3.5 shrink-0" />
          <span>Vidéos & contenus publics vérifiés (Réseaux sociaux)</span>
        </p>
        <span className="inline-flex items-center gap-1 text-[11px] text-[#71717A] dark:text-[#9CA3AF]">
          <ShieldCheck className="w-3 h-3 text-[#0F766E] dark:text-[#2DD4BF]" />
          <span>{safeResults.length} résultat{safeResults.length > 1 ? 's' : ''}</span>
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {safeResults.map((item) => {
          const meta = PLATFORM_META[item.platform];
          const canEmbed = isSafeEmbedUrl(item.embedUrl);
          const isPlayingEmbed = canEmbed && activeEmbedId === item.id;
          const kindLabel =
            item.kind === 'video'
              ? item.platform === 'snapchat'
                ? 'Spotlight / Vidéo'
                : item.platform === 'instagram'
                ? 'Reel / Vidéo'
                : 'Vidéo'
              : item.kind === 'profile'
              ? 'Profil public'
              : 'Publication';

          return (
            <div
              key={item.id}
              className={`rounded-xl bg-[#FAF9F6] dark:bg-[#171E23] border border-[#E6E5DF] dark:border-[#262F35] overflow-hidden transition-colors flex flex-col ${meta.accentBorder}`}
            >
              {isPlayingEmbed && item.embedUrl ? (
                <div className="relative bg-black">
                  <button
                    type="button"
                    onClick={() => setActiveEmbedId(null)}
                    aria-label="Fermer le lecteur vidéo"
                    className="absolute top-2 right-2 z-10 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-black/75 text-white text-[11px] font-medium hover:bg-black cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    <span>Fermer</span>
                  </button>
                  <iframe
                    src={item.embedUrl}
                    title={item.title}
                    className="w-full h-[320px] sm:h-[360px] border-0 bg-black"
                    allow="encrypted-media; picture-in-picture"
                    sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
                    loading="lazy"
                    referrerPolicy="no-referrer"
                  />
                </div>
              ) : item.thumbnailUrl && isSafeHttpsUrl(item.thumbnailUrl) ? (
                <div className="relative h-36 bg-[#ECEBE4] dark:bg-[#101518] overflow-hidden">
                  <img
                    src={item.thumbnailUrl}
                    alt={item.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
                  <span
                    className={`absolute top-2 left-2 px-2 py-0.5 rounded-md text-[10px] font-semibold tracking-wide ${meta.badgeBg} ${meta.badgeText}`}
                  >
                    {meta.label}
                  </span>
                  <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md text-[10px] font-medium bg-black/60 text-white backdrop-blur-xs">
                    {kindLabel}
                  </span>
                  {canEmbed && (
                    <button
                      type="button"
                      onClick={() => setActiveEmbedId(item.id)}
                      className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/95 text-[#18181B] text-[11px] font-semibold shadow-sm hover:bg-white transition-colors cursor-pointer"
                    >
                      <Play className="w-3 h-3 fill-current text-[#0F766E]" />
                      <span>Lire ici</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="px-3 pt-3 flex items-center justify-between gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-semibold tracking-wide ${meta.badgeBg} ${meta.badgeText}`}
                  >
                    {meta.label}
                  </span>
                  <span className="text-[11px] text-[#71717A] dark:text-[#9CA3AF]">
                    {kindLabel}
                  </span>
                </div>
              )}

              <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                <div className="space-y-1">
                  {item.author && (
                    <p className="text-[11px] font-semibold text-[#0F766E] dark:text-[#2DD4BF] truncate">
                      {item.author}
                    </p>
                  )}
                  <p className="text-xs font-medium text-[#18181B] dark:text-[#F1F0EA] leading-snug line-clamp-2">
                    {item.title}
                  </p>
                  {item.description && (
                    <p className="text-[11px] text-[#71717A] dark:text-[#9CA3AF] leading-relaxed line-clamp-2">
                      {item.description}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {canEmbed && !isPlayingEmbed && !item.thumbnailUrl && (
                    <button
                      type="button"
                      onClick={() => setActiveEmbedId(item.id)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0F766E] hover:bg-[#0D665F] dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] text-white dark:text-[#08201E] text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>Lire la vidéo</span>
                    </button>
                  )}
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1F272D] border border-[#E2E1D9] dark:border-[#2E3840] hover:border-[#0F766E]/45 dark:hover:border-[#2DD4BF]/45 text-[11px] font-medium text-[#18181B] dark:text-[#E5E7EB] hover:text-[#0F766E] dark:hover:text-[#2DD4BF] transition-colors"
                  >
                    <span>{meta.openLabel}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
