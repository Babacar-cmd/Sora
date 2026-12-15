import React, { useEffect, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  Play,
  ShieldCheck,
  Video,
  X,
  ZoomIn,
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
    openLabel: 'Ouvrir sur TikTok',
  },
  instagram: {
    label: 'Instagram',
    badgeBg: 'bg-gradient-to-r from-[#D62976] via-[#E1306C] to-[#F77737]',
    badgeText: 'text-white',
    accentBorder: 'hover:border-[#E1306C]/45 dark:hover:border-[#F472B6]/45',
    openLabel: 'Ouvrir sur Instagram',
  },
  facebook: {
    label: 'Facebook',
    badgeBg: 'bg-[#1877F2]',
    badgeText: 'text-white',
    accentBorder: 'hover:border-[#1877F2]/45 dark:hover:border-[#60A5FA]/45',
    openLabel: 'Ouvrir sur Facebook',
  },
  snapchat: {
    label: 'Snapchat',
    badgeBg: 'bg-[#FACC15]',
    badgeText: 'text-[#18181B]',
    accentBorder: 'hover:border-[#CA8A04]/45 dark:hover:border-[#FACC15]/50',
    openLabel: 'Ouvrir sur Snapchat',
  },
  video_web: {
    label: 'Vidéo · Actu',
    badgeBg: 'bg-[#0F766E] dark:bg-[#14B8A6]',
    badgeText: 'text-white dark:text-[#08201E]',
    accentBorder: 'hover:border-[#0F766E]/45 dark:hover:border-[#2DD4BF]/45',
    openLabel: 'Ouvrir la vidéo',
  },
  photo_web: {
    label: 'Photo publique',
    badgeBg: 'bg-[#0F766E] dark:bg-[#14B8A6]',
    badgeText: 'text-white dark:text-[#08201E]',
    accentBorder: 'hover:border-[#0F766E]/45 dark:hover:border-[#2DD4BF]/45',
    openLabel: 'Voir la source',
  },
};

const ALLOWED_EMBED_HOSTS = [
  'www.tiktok.com',
  'www.instagram.com',
  'www.facebook.com',
  'geo.dailymotion.com',
  'www.dailymotion.com',
  'www.youtube-nocookie.com',
  'www.youtube.com',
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

function buildAutoplayEmbedUrl(raw: string): string {
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    if (host === 'geo.dailymotion.com' || host === 'www.dailymotion.com') {
      parsed.searchParams.set('autoplay', '1');
      return parsed.toString();
    }
    if (host === 'www.youtube-nocookie.com' || host === 'www.youtube.com') {
      parsed.searchParams.set('autoplay', '1');
      parsed.searchParams.set('rel', '0');
      return parsed.toString();
    }
    if (host === 'www.facebook.com') {
      parsed.searchParams.set('autoplay', 'true');
      return parsed.toString();
    }
    return parsed.toString();
  } catch {
    return raw;
  }
}

function formatDuration(seconds?: number): string | null {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return null;
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function isPortraitVideo(item: SocialMediaResult): boolean {
  if (item.platform === 'tiktok' || item.platform === 'instagram') return true;
  if (typeof item.aspectRatio === 'number' && item.aspectRatio > 0 && item.aspectRatio < 0.9) {
    return true;
  }
  return false;
}

export const SocialResultsGrid: React.FC<SocialResultsGridProps> = ({
  results,
}) => {
  const [activeEmbedId, setActiveEmbedId] = useState<string | null>(null);
  const [iframeLoading, setIframeLoading] = useState(false);
  const [activePhotoIndex, setActivePhotoIndex] = useState<number | null>(null);
  const [failedPhotoIds, setFailedPhotoIds] = useState<Record<string, boolean>>({});

  const safeResults = results.filter((r) => isSafeHttpsUrl(r.url));

  const photoItems = safeResults.filter(
    (r) =>
      r.kind === 'photo' &&
      isSafeHttpsUrl(r.thumbnailUrl) &&
      !failedPhotoIds[r.id]
  );
  const playableVideos = safeResults.filter((r) => isSafeEmbedUrl(r.embedUrl));
  const externalItems = safeResults.filter(
    (r) =>
      !isSafeEmbedUrl(r.embedUrl) &&
      !(r.kind === 'photo' && isSafeHttpsUrl(r.thumbnailUrl))
  );

  const activeVideo =
    playableVideos.find((v) => v.id === activeEmbedId) ?? null;

  const activePhoto =
    activePhotoIndex !== null && photoItems[activePhotoIndex]
      ? photoItems[activePhotoIndex]
      : null;

  useEffect(() => {
    if (activePhotoIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActivePhotoIndex(null);
      } else if (e.key === 'ArrowRight' && photoItems.length > 1) {
        setActivePhotoIndex((prev) =>
          prev === null ? null : (prev + 1) % photoItems.length
        );
      } else if (e.key === 'ArrowLeft' && photoItems.length > 1) {
        setActivePhotoIndex((prev) =>
          prev === null
            ? null
            : (prev - 1 + photoItems.length) % photoItems.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePhotoIndex, photoItems.length]);

  if (safeResults.length === 0) return null;

  const handlePlayVideo = (id: string) => {
    if (activeEmbedId === id) return;
    setIframeLoading(true);
    setActiveEmbedId(id);
  };

  const handleClosePlayer = () => {
    setActiveEmbedId(null);
    setIframeLoading(false);
  };

  const handlePhotoError = (id: string) => {
    setFailedPhotoIds((prev) => ({ ...prev, [id]: true }));
  };

  const visibleCount =
    photoItems.length + playableVideos.length + externalItems.length;

  const headerLabel =
    photoItems.length > 0 && playableVideos.length > 0
      ? 'Photos publiques, vidéos lisibles & réseaux sociaux'
      : photoItems.length > 0
      ? 'Photos publiques vérifiées & accès plateformes'
      : playableVideos.length > 0
      ? 'Vidéos lisibles directement & contenus réseaux sociaux'
      : 'Contenus publics vérifiés (Réseaux sociaux)';

  return (
    <div className="mt-4 pt-3.5 border-t border-[#EFEFE9] dark:border-[#222A30] space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
          {photoItems.length > 0 && playableVideos.length === 0 ? (
            <Camera className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <Video className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{headerLabel}</span>
        </p>
        <span className="inline-flex items-center gap-1 text-[11px] text-[#71717A] dark:text-[#9CA3AF]">
          <ShieldCheck className="w-3 h-3 text-[#0F766E] dark:text-[#2DD4BF]" />
          <span>
            {visibleCount} résultat{visibleCount > 1 ? 's' : ''}
          </span>
        </span>
      </div>

      {/* Verified Public Figure Photos Gallery */}
      {photoItems.length > 0 && (
        <div className="space-y-2">
          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 sm:grid-cols-3 gap-2.5">
            {photoItems.map((item, idx) => {
              const meta = PLATFORM_META[item.platform];
              return (
                <div
                  key={item.id}
                  className={`group rounded-xl bg-[#FAF9F6] dark:bg-[#171E23] border border-[#E6E5DF] dark:border-[#262F35] overflow-hidden transition-all flex flex-col ${meta.accentBorder}`}
                >
                  <button
                    type="button"
                    onClick={() => setActivePhotoIndex(idx)}
                    aria-label={`Agrandir la photo : ${item.title}`}
                    className="relative aspect-[4/5] w-full bg-[#EFEFE9] dark:bg-[#10161A] overflow-hidden cursor-pointer focus:outline-none"
                  >
                    <img
                      src={item.thumbnailUrl}
                      alt={item.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={() => handlePhotoError(item.id)}
                      className="w-full h-full object-cover object-top group-hover:scale-[1.04] transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/15 opacity-80 group-hover:opacity-95 transition-opacity" />

                    <span
                      className={`absolute top-2 left-2 px-1.5 py-0.5 rounded-md text-[10px] font-semibold tracking-wide shadow-xs ${meta.badgeBg} ${meta.badgeText}`}
                    >
                      {meta.label}
                    </span>

                    <span className="absolute bottom-2 right-2 w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center opacity-90 group-hover:bg-[#0F766E] group-hover:scale-105 transition-all">
                      <ZoomIn className="w-3.5 h-3.5" />
                    </span>
                  </button>

                  <div className="p-2.5 flex-1 flex flex-col justify-between gap-1.5">
                    <div className="space-y-0.5">
                      <p className="text-[11px] font-semibold text-[#18181B] dark:text-[#F1F0EA] leading-snug line-clamp-2">
                        {item.title}
                      </p>
                      {item.author && (
                        <p className="text-[10px] text-[#71717A] dark:text-[#9CA3AF] truncate">
                          {item.author}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-1 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setActivePhotoIndex(idx)}
                        className="text-[10px] font-semibold text-[#0F766E] dark:text-[#2DD4BF] hover:underline cursor-pointer"
                      >
                        Agrandir
                      </button>
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[10px] text-[#71717A] dark:text-[#9CA3AF] hover:text-[#0F766E] dark:hover:text-[#2DD4BF] transition-colors"
                      >
                        <span>Source</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Dedicated Full-Width Inline Theater Player when a video is active */}
      {activeVideo && activeVideo.embedUrl && (
        <div className="rounded-2xl overflow-hidden bg-[#101417] border border-[#0F766E]/40 dark:border-[#2DD4BF]/40 shadow-[0_10px_30px_rgba(15,118,110,0.14)]">
          {/* Player Header */}
          <div className="px-3.5 py-2.5 bg-[#151B1F] border-b border-white/10 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold tracking-wide shrink-0 ${
                  PLATFORM_META[activeVideo.platform].badgeBg
                } ${PLATFORM_META[activeVideo.platform].badgeText}`}
              >
                {PLATFORM_META[activeVideo.platform].label}
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#F5F4EF] truncate">
                  {activeVideo.title}
                </p>
                {activeVideo.author && (
                  <p className="text-[10px] text-[#9CA3AF] truncate">
                    {activeVideo.author}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <a
                href={activeVideo.url}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[38px] sm:min-h-0 inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[#F1F0EA] text-[11px] font-medium transition-colors"
              >
                <span className="hidden sm:inline">Source</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <button
                type="button"
                onClick={handleClosePlayer}
                aria-label="Fermer le lecteur vidéo"
                className="min-h-[38px] sm:min-h-0 inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-medium transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span className="hidden min-[380px]:inline">Fermer</span>
              </button>
            </div>
          </div>

          {/* Responsive Proper Aspect-Ratio Stage (9:16 portrait or 16:9 widescreen) */}
          <div className="relative bg-black flex items-center justify-center">
            {iframeLoading && (
              <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-black/75 text-white/90 text-xs">
                <Loader2 className="w-6 h-6 animate-spin text-[#2DD4BF]" />
                <span>Chargement du lecteur vidéo...</span>
              </div>
            )}

            <div
              className={
                isPortraitVideo(activeVideo)
                  ? 'w-full max-w-[360px] mx-auto aspect-[9/16] max-h-[65dvh] sm:max-h-[540px]'
                  : 'w-full aspect-video max-h-[55dvh] sm:max-h-[440px]'
              }
            >
              <iframe
                key={activeVideo.id}
                src={buildAutoplayEmbedUrl(activeVideo.embedUrl)}
                title={activeVideo.title}
                onLoad={() => setIframeLoading(false)}
                className="w-full h-full border-0 bg-black"
                allow="autoplay; fullscreen; picture-in-picture; encrypted-media; web-share; clipboard-write"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>
          </div>

          {/* Helpful fallback bar */}
          <div className="px-3.5 py-2 bg-[#151B1F] border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9CA3AF]">
            <span>
              Lecture intégrée dans la discussion · Plein écran disponible dans le lecteur
            </span>
            <a
              href={activeVideo.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[#2DD4BF] hover:underline font-medium"
            >
              <span>{PLATFORM_META[activeVideo.platform].openLabel}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      )}

      {/* Playable Video Cards Grid */}
      {playableVideos.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {playableVideos.map((item) => {
            const meta = PLATFORM_META[item.platform];
            const isPlaying = activeEmbedId === item.id;
            const durationText = formatDuration(item.durationSeconds);

            return (
              <div
                key={item.id}
                className={`rounded-xl bg-[#FAF9F6] dark:bg-[#171E23] border overflow-hidden transition-all flex flex-col ${
                  isPlaying
                    ? 'border-[#0F766E] dark:border-[#2DD4BF] ring-1 ring-[#0F766E]/35 dark:ring-[#2DD4BF]/35'
                    : `border-[#E6E5DF] dark:border-[#262F35] ${meta.accentBorder}`
                }`}
              >
                {/* Clickable Video Preview Thumbnail */}
                <button
                  type="button"
                  onClick={() => handlePlayVideo(item.id)}
                  className="group relative h-36 w-full bg-[#111518] overflow-hidden text-left cursor-pointer focus:outline-none"
                  aria-label={`Lire la vidéo : ${item.title}`}
                >
                  {item.thumbnailUrl && isSafeHttpsUrl(item.thumbnailUrl) ? (
                    <img
                      src={item.thumbnailUrl}
                      alt={item.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-[#132927] to-[#111518]" />
                  )}

                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-black/10 group-hover:via-black/15 transition-colors" />

                  {/* Platform Badge */}
                  <span
                    className={`absolute top-2 left-2 px-2 py-0.5 rounded-md text-[10px] font-semibold tracking-wide shadow-xs ${meta.badgeBg} ${meta.badgeText}`}
                  >
                    {meta.label}
                  </span>

                  {/* Playing or Duration Badge */}
                  {isPlaying ? (
                    <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#0F766E] text-white shadow-xs">
                      En lecture
                    </span>
                  ) : durationText ? (
                    <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded-md text-[10px] font-mono font-medium bg-black/75 text-white">
                      {durationText}
                    </span>
                  ) : null}

                  {/* Prominent Centered Play Button */}
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span
                      className={`w-11 h-11 rounded-full flex items-center justify-center shadow-lg transition-transform duration-200 ${
                        isPlaying
                          ? 'bg-[#0F766E] text-white scale-95'
                          : 'bg-white/95 text-[#0F766E] group-hover:scale-110'
                      }`}
                    >
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    </span>
                  </span>
                </button>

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
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => handlePlayVideo(item.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                        isPlaying
                          ? 'bg-[#EEF6F4] dark:bg-[#132927] text-[#0F766E] dark:text-[#2DD4BF] border border-[#0F766E]/35 dark:border-[#2DD4BF]/35'
                          : 'bg-[#0F766E] hover:bg-[#0D665F] dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] text-white dark:text-[#08201E]'
                      }`}
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>{isPlaying ? 'En cours' : 'Lire ici'}</span>
                    </button>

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
      )}

      {/* Direct Platform Links / Non-Embeddable Social Posts */}
      {externalItems.length > 0 && (
        <div className="space-y-1.5 pt-1">
          {(playableVideos.length > 0 || photoItems.length > 0) && (
            <p className="text-[11px] font-medium text-[#71717A] dark:text-[#9CA3AF]">
              Explorer directement sur les plateformes :
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {externalItems.map((item) => {
              const meta = PLATFORM_META[item.platform];
              return (
                <a
                  key={item.id}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`max-w-full min-w-0 min-h-[38px] sm:min-h-0 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#FAF9F6] dark:bg-[#171E23] border border-[#E6E5DF] dark:border-[#262F35] text-xs text-[#18181B] dark:text-[#E5E7EB] transition-colors ${meta.accentBorder}`}
                >
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${meta.badgeBg} ${meta.badgeText}`}
                  >
                    {meta.label}
                  </span>
                  <span className="truncate min-w-0 font-medium">
                    {item.title}
                  </span>
                  <ExternalLink className="w-3 h-3 text-[#71717A] dark:text-[#9CA3AF] shrink-0" />
                </a>
              );
            })}
          </div>
        </div>
      )}

      {/* Full-Screen Photo Lightbox Viewer */}
      {activePhoto && activePhotoIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Aperçu photo : ${activePhoto.title}`}
          onClick={() => setActivePhotoIndex(null)}
          className="fixed inset-0 z-50 bg-black/88 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-6 pt-safe pb-safe"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-3xl max-h-[92dvh] rounded-2xl overflow-hidden bg-[#12171A] border border-white/15 shadow-2xl flex flex-col"
          >
            {/* Lightbox Header */}
            <div className="px-3.5 sm:px-4 py-2.5 sm:py-3 bg-[#161D21] border-b border-white/10 flex items-center justify-between gap-2 sm:gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-semibold shrink-0 ${
                    PLATFORM_META[activePhoto.platform].badgeBg
                  } ${PLATFORM_META[activePhoto.platform].badgeText}`}
                >
                  {PLATFORM_META[activePhoto.platform].label}
                </span>
                <p className="text-xs sm:text-sm font-semibold text-[#F5F4EF] truncate">
                  {activePhoto.title}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {photoItems.length > 1 && (
                  <span className="text-[11px] font-mono tabular-nums text-[#9CA3AF]">
                    {activePhotoIndex + 1} / {photoItems.length}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setActivePhotoIndex(null)}
                  aria-label="Fermer l'aperçu photo"
                  className="w-11 h-11 sm:w-9 sm:h-9 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Lightbox Image Stage */}
            <div className="relative flex-1 min-h-[200px] sm:min-h-[260px] bg-black flex items-center justify-center p-2 sm:p-4 overflow-hidden">
              <img
                src={activePhoto.thumbnailUrl}
                alt={activePhoto.title}
                referrerPolicy="no-referrer"
                className="max-h-[60dvh] sm:max-h-[65dvh] max-w-full w-auto h-auto object-contain rounded-lg"
              />

              {photoItems.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setActivePhotoIndex(
                        (activePhotoIndex - 1 + photoItems.length) %
                          photoItems.length
                      )
                    }
                    aria-label="Photo précédente"
                    className="absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/70 hover:bg-[#0F766E] text-white flex items-center justify-center border border-white/15 transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setActivePhotoIndex(
                        (activePhotoIndex + 1) % photoItems.length
                      )
                    }
                    aria-label="Photo suivante"
                    className="absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/70 hover:bg-[#0F766E] text-white flex items-center justify-center border border-white/15 transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>

            {/* Lightbox Footer */}
            <div className="px-3.5 sm:px-4 py-3 bg-[#161D21] border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="min-w-0 space-y-0.5">
                {activePhoto.author && (
                  <p className="text-[11px] font-medium text-[#2DD4BF] truncate">
                    {activePhoto.author}
                  </p>
                )}
                {activePhoto.description && (
                  <p className="text-[11px] text-[#B8C0C8] line-clamp-2">
                    {activePhoto.description}
                  </p>
                )}
              </div>
              <a
                href={activePhoto.url}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-1.5 rounded-lg bg-[#0F766E] hover:bg-[#0D665F] text-white text-xs font-semibold shrink-0 transition-colors"
              >
                <span>Ouvrir la source</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
