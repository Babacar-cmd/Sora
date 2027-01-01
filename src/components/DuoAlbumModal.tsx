import { useEffect, useState } from 'react';
import { Check, Clock, Heart, Sparkles, X } from 'lucide-react';
import {
  DUO_PORTRAITS,
  type DuoLockSelection,
  type DuoPortraitId,
  type DuoPortraitItem,
} from './DuoPortraitCatalog';
import { PortraitFrame } from './PortraitFrame';

interface DuoAlbumModalProps {
  open: boolean;
  onClose: () => void;
  selectedLockPortrait: DuoLockSelection;
  onSelectLockPortrait: (next: DuoLockSelection) => void;
  favorites: DuoPortraitId[];
  onToggleFavorite: (id: DuoPortraitId) => void;
  effectsEnabled: boolean;
  onToggleEffects: () => void;
}

export function DuoAlbumModal({
  open,
  onClose,
  selectedLockPortrait,
  onSelectLockPortrait,
  favorites,
  onToggleFavorite,
  effectsEnabled,
  onToggleEffects,
}: DuoAlbumModalProps) {
  const [filter, setFilter] = useState<'all' | 'favorites'>('all');
  const [previewItem, setPreviewItem] = useState<DuoPortraitItem | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (previewItem) {
          setPreviewItem(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, previewItem, onClose]);

  if (!open) return null;

  const visibleItems =
    filter === 'favorites'
      ? DUO_PORTRAITS.filter((p) => favorites.includes(p.id))
      : DUO_PORTRAITS;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Album privé de Babacar et Sora"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-6 bg-[#070D16]/70 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setPreviewItem(null);
          onClose();
        }
      }}
    >
      <div className="relative w-full max-w-4xl max-h-[92dvh] sm:max-h-[88dvh] rounded-2xl sm:rounded-3xl overflow-hidden bg-[#FCFAF5] dark:bg-[#111821] border border-[#E2D9C8] dark:border-[#263242] shadow-[0_28px_80px_rgba(0,0,0,0.5)] flex flex-col">
        {/* Accent top ribbon */}
        <div
          aria-hidden="true"
          className="h-[3px] w-full shrink-0 bg-gradient-to-r from-[#1E3A5F] via-[#0F766E] to-[#D4A364]"
        />

        {/* Header */}
        <header className="shrink-0 px-4 sm:px-7 py-3 sm:py-4 border-b border-[#EAE4D7] dark:border-[#212D3A] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold tracking-tight text-[#18181B] dark:text-[#F5F2EA]">
              Album privé · Babacar &amp; Sora
            </h2>
            <p className="text-xs text-[#6B6E75] dark:text-[#96A2B0] mt-0.5">
              Choisissez vos portraits favoris et l’image affichée sur l’écran verrouillé.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setPreviewItem(null);
              onClose();
            }}
            aria-label="Fermer l’album privé"
            className="w-9 h-9 rounded-xl inline-flex items-center justify-center text-[#52525B] dark:text-[#A1A8B0] hover:bg-[#EFECE4] dark:hover:bg-[#1E2936] hover:text-[#18181B] dark:hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Controls Bar */}
        <div className="shrink-0 px-4 sm:px-7 py-2.5 sm:py-3 border-b border-[#F0EBE0] dark:border-[#1D2733] flex flex-wrap items-center justify-between gap-2.5 bg-[#F7F4EC]/70 dark:bg-[#0D141C]/60">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#ECE7DB] dark:bg-[#18222E]">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                filter === 'all'
                  ? 'bg-white dark:bg-[#243242] text-[#18181B] dark:text-[#F5F2EA] shadow-xs'
                  : 'text-[#62656B] dark:text-[#94A2B2] hover:text-[#18181B] dark:hover:text-white'
              }`}
            >
              Tous ({DUO_PORTRAITS.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('favorites')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                filter === 'favorites'
                  ? 'bg-white dark:bg-[#243242] text-[#18181B] dark:text-[#F5F2EA] shadow-xs'
                  : 'text-[#62656B] dark:text-[#94A2B2] hover:text-[#18181B] dark:hover:text-white'
              }`}
            >
              <Heart className="w-3 h-3" />
              <span>Favoris ({favorites.length})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onSelectLockPortrait('auto')}
              aria-pressed={selectedLockPortrait === 'auto'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                selectedLockPortrait === 'auto'
                  ? 'bg-[#0F766E] border-[#0F766E] text-white'
                  : 'bg-white dark:bg-[#16202B] border-[#DFD9CC] dark:border-[#2A3746] text-[#3F3F46] dark:text-[#CBD5E1] hover:border-[#0F766E]/60'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Auto selon l’heure</span>
            </button>

            <button
              type="button"
              onClick={onToggleEffects}
              aria-pressed={effectsEnabled}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                effectsEnabled
                  ? 'bg-[#1E3A5F] border-[#1E3A5F] text-white dark:bg-[#1B3A5E] dark:border-[#D4A364]/40'
                  : 'bg-white dark:bg-[#16202B] border-[#DFD9CC] dark:border-[#2A3746] text-[#52525B] dark:text-[#9BA8B7] hover:border-[#1E3A5F]/50'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Flocons &amp; lueurs</span>
            </button>
          </div>
        </div>

        {/* Gallery Grid */}
        <div className="flex-1 min-h-0 overflow-y-auto sora-scroll p-3.5 sm:p-7">
          {visibleItems.length === 0 ? (
            <div className="py-16 text-center">
              <Heart className="w-8 h-8 mx-auto text-[#C28B4E]/60 mb-3" />
              <p className="text-sm font-medium text-[#27272A] dark:text-[#E5E7EB]">
                Aucun portrait dans vos favoris pour l’instant.
              </p>
              <p className="text-xs text-[#71717A] dark:text-[#94A3B8] mt-1">
                Touchez le cœur sur un portrait pour le garder ici.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-5">
              {visibleItems.map((item) => {
                const isFav = favorites.includes(item.id);
                const isActiveLock = selectedLockPortrait === item.id;
                return (
                  <article
                    key={item.id}
                    className={`group rounded-2xl overflow-hidden border transition-all duration-200 flex flex-col bg-white dark:bg-[#161F2A] ${
                      isActiveLock
                        ? 'border-[#0F766E] dark:border-[#2DD4BF] shadow-[0_8px_24px_rgba(15,118,110,0.16)]'
                        : 'border-[#E6E0D3] dark:border-[#253140] hover:border-[#C28B4E]/65 hover:shadow-[0_10px_28px_rgba(24,24,27,0.08)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setPreviewItem(item)}
                      className="relative aspect-[3/4] w-full p-2.5 pb-1 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C28B4E]"
                    >
                      <PortraitFrame variant="card" className="w-full h-full">
                        <img
                          src={item.src}
                          alt={item.caption}
                          referrerPolicy="no-referrer"
                          className="absolute inset-x-0 bottom-0 mx-auto w-auto h-full max-w-full max-h-full object-contain object-bottom group-hover:scale-[1.03] transition-transform duration-300"
                        />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />
                        <span className="absolute bottom-2 left-2.5 text-[11px] font-medium text-white/95">
                          {item.season}
                        </span>
                      </PortraitFrame>
                    </button>

                    <div className="p-3.5 flex flex-col gap-2.5 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-[#18181B] dark:text-[#F5F2EA] truncate">
                            {item.label}
                          </h3>
                          <p className="text-xs text-[#686C74] dark:text-[#96A2B0] leading-snug mt-0.5 line-clamp-2">
                            {item.caption}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => onToggleFavorite(item.id)}
                          aria-label={
                            isFav
                              ? `Retirer ${item.label} des favoris`
                              : `Ajouter ${item.label} aux favoris`
                          }
                          className={`w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                            isFav
                              ? 'bg-[#FDF2F2] dark:bg-[#3A1C22] text-[#DC2626] dark:text-[#F87171]'
                              : 'text-[#8C8F96] hover:bg-[#F3EFE6] dark:hover:bg-[#222E3D] hover:text-[#DC2626]'
                          }`}
                        >
                          <Heart
                            className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`}
                          />
                        </button>
                      </div>

                      <div className="mt-auto pt-1">
                        {item.allowOnLock ? (
                          <button
                            type="button"
                            onClick={() => onSelectLockPortrait(item.id)}
                            className={`w-full min-h-[36px] inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                              isActiveLock
                                ? 'bg-[#0F766E] text-white'
                                : 'bg-[#F4F1E8] dark:bg-[#1E2A38] text-[#18181B] dark:text-[#E5EAF0] hover:bg-[#0F766E] hover:text-white'
                            }`}
                          >
                            {isActiveLock && <Check className="w-3.5 h-3.5" />}
                            <span>
                              {isActiveLock
                                ? 'Sur l’écran verrouillé'
                                : 'Choisir pour le verrouillage'}
                            </span>
                          </button>
                        ) : (
                          <div className="min-h-[36px] flex items-center justify-center text-xs text-[#6B6E75] dark:text-[#94A3B8]">
                            Affiché sur l’accueil du chat
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Fullscreen Lightbox Preview */}
      {previewItem && (
        <div
          className="fixed inset-0 z-[60] bg-black/88 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="relative max-w-xl w-full max-h-[92dvh] flex flex-col rounded-2xl sm:rounded-3xl overflow-hidden bg-[#F8F7F4] dark:bg-[#0E1113] border border-[#E2D9C8] dark:border-white/15 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative flex-1 min-h-0 flex items-center justify-center p-3 sm:p-5 bg-[#F8F7F4] dark:bg-[#0E1113]">
              <PortraitFrame
                variant="lightbox"
                className="w-full max-w-[430px] aspect-[3/4] max-h-[68dvh]"
              >
                <img
                  src={previewItem.src}
                  alt={previewItem.caption}
                  referrerPolicy="no-referrer"
                  className="absolute inset-x-0 bottom-0 mx-auto w-auto h-full max-w-full max-h-full object-contain object-bottom"
                />
              </PortraitFrame>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                aria-label="Fermer l’aperçu"
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/85 dark:bg-black/55 text-[#141920] dark:text-white hover:bg-white dark:hover:bg-black/75 border border-[#141920]/15 dark:border-white/20 inline-flex items-center justify-center cursor-pointer z-30"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="shrink-0 p-3.5 sm:p-5 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#14191D] border-t border-[#E6E0D3] dark:border-white/10">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#141920] dark:text-[#F5F4EF] truncate">
                  {previewItem.label}
                </p>
                <p className="text-xs text-[#525866] dark:text-[#A4B0BD] mt-0.5 line-clamp-2">
                  {previewItem.caption}
                </p>
              </div>
              {previewItem.allowOnLock && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectLockPortrait(previewItem.id);
                    setPreviewItem(null);
                  }}
                  className="px-3.5 py-2 min-h-[38px] rounded-xl bg-[#0F766E] hover:bg-[#12897F] text-white text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Appliquer
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
