import { useMemo, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Download,
  ExternalLink,
  FileCode2,
  FileText,
  Film,
  FolderArchive,
  Globe,
  Image as ImageIcon,
  Link2,
  Loader2,
  Palette,
  Search,
  AlertCircle,
  ListChecks,
} from 'lucide-react';
import type {
  CodeProject,
  LinkCloneResult,
  LinkInventoryItem,
  LinkInventoryResult,
  LinkResourceCategory,
  LinkSourceKind,
} from '../types/sora';

function isSafeExternalUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function isSafeHref(raw?: string): boolean {
  if (!raw) return false;
  if (raw.startsWith('/') && !raw.startsWith('//')) return true;
  return isSafeExternalUrl(raw);
}

function formatBytes(bytes?: number): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) {
    return '—';
  }
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

const SOURCE_KIND_LABELS: Record<LinkSourceKind, string> = {
  webpage: 'Page web',
  direct_file: 'Fichier direct',
  zip_archive: 'Archive ZIP',
  github_repo: 'Dépôt GitHub',
};

const CATEGORY_LABELS: Record<LinkResourceCategory, string> = {
  page: 'Page',
  document: 'Documents',
  image: 'Images',
  media: 'Médias',
  stylesheet: 'Styles CSS',
  script: 'Scripts',
  archive: 'Archives',
  code: 'Code',
  link: 'Liens',
};

function CategoryIcon({ category }: { category: LinkResourceCategory }) {
  const cls = 'w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0';
  switch (category) {
    case 'page':
      return <Globe className={cls} />;
    case 'document':
      return <FileText className={cls} />;
    case 'image':
      return <ImageIcon className={cls} />;
    case 'media':
      return <Film className={cls} />;
    case 'stylesheet':
      return <Palette className={cls} />;
    case 'script':
      return <FileCode2 className={cls} />;
    case 'archive':
      return <Archive className={cls} />;
    case 'code':
      return <Code2 className={cls} />;
    case 'link':
    default:
      return <Link2 className={cls} />;
  }
}

export interface LinkInventoryCardProps {
  data: LinkInventoryResult;
  cloning?: boolean;
  cloneError?: string | null;
  clonedResult?: LinkCloneResult | null;
  onClone?: (options: {
    inventoryId: string;
    selectedItemIds: string[];
    customName?: string;
  }) => Promise<void> | void;
}

export function LinkInventoryCard({
  data,
  cloning = false,
  cloneError = null,
  clonedResult = null,
  onClone,
}: LinkInventoryCardProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => {
    const initial = new Set<string>();
    for (const item of data.items) {
      if (item.selectedByDefault) initial.add(item.id);
    }
    return initial;
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | LinkResourceCategory>('all');
  const [customName, setCustomName] = useState('');
  const [showHeadings, setShowHeadings] = useState(false);
  const [showLinksSample, setShowLinksSample] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const availableCategories = useMemo(() => {
    const counts = new Map<LinkResourceCategory, number>();
    for (const item of data.items) {
      counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    }
    return Array.from(counts.entries());
  }, [data.items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.items.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.url.toLowerCase().includes(q) ||
        (item.mimeType?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [data.items, searchQuery, categoryFilter]);

  const isExpired = useMemo(() => Date.now() > data.expiresAt, [data.expiresAt]);

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const item of filteredItems) next.add(item.id);
      return next;
    });
  };

  const resetDefaultSelection = () => {
    const next = new Set<string>();
    for (const item of data.items) {
      if (item.selectedByDefault) next.add(item.id);
    }
    setSelectedIds(next);
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  const handleCloneClick = async () => {
    setLocalError(null);
    if (!onClone) return;
    if (selectedIds.size === 0) {
      setLocalError('Sélectionnez au moins un élément de l’inventaire à cloner.');
      return;
    }
    if (isExpired) {
      setLocalError('Cet inventaire a expiré. Relancez une analyse du lien avant de cloner.');
      return;
    }
    await onClone({
      inventoryId: data.inventoryId,
      selectedItemIds: Array.from(selectedIds),
      customName: customName.trim() || undefined,
    });
  };

  const isCodeLike =
    data.sourceKind === 'github_repo' || data.sourceKind === 'zip_archive';

  const kpis = isCodeLike
    ? [
        { label: 'Fichiers code', value: data.counts.codeFiles },
        { label: 'Documents', value: data.counts.documents },
        { label: 'Images', value: data.counts.images },
        { label: 'Archives / Médias', value: data.counts.archives + data.counts.media },
      ]
    : [
        { label: 'Documents', value: data.counts.documents },
        { label: 'Images', value: data.counts.images },
        {
          label: 'Styles / Scripts',
          value: data.counts.stylesheets + data.counts.scripts,
        },
        {
          label: 'Liens internes / ext.',
          value: `${data.counts.internalLinks} / ${data.counts.externalLinks}`,
        },
      ];

  const errorMessage = cloneError || localError;
  const safeFinalUrl = isSafeExternalUrl(data.finalUrl)
    ? data.finalUrl
    : isSafeExternalUrl(data.url)
    ? data.url
    : null;

  return (
    <section
      aria-label={`Inventaire du lien ${data.title}`}
      className="mt-4 bg-white dark:bg-[#151A1E] border border-[#E6E5DF] dark:border-[#252D33] rounded-xl overflow-hidden text-left"
    >
      {/* Header */}
      <div className="p-4 sm:p-5 border-b border-[#EFEFE9] dark:border-[#222A30] space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-medium text-[#71717A] dark:text-[#9CA3AF]">
            <ListChecks className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
            <span className="uppercase tracking-wide text-[#0F766E] dark:text-[#2DD4BF]">
              Inventaire préalable · {SOURCE_KIND_LABELS[data.sourceKind]}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[#52525B] dark:text-[#CBD5E1] break-all">
              {data.hostname}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">HTTP {data.statusCode}</span>
            {data.isPrivateAuthenticated && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#0F766E] dark:text-[#2DD4BF]">
                  Accès privé autorisé (
                  {data.authMode === 'bearer_token'
                    ? 'Bearer'
                    : data.authMode === 'basic_auth'
                    ? 'Basic Auth'
                    : data.authMode === 'cookie_header'
                    ? 'Cookie'
                    : data.authMode === 'custom_header'
                    ? 'En-tête'
                    : 'GitHub OAuth'}
                  )
                </span>
              </>
            )}
            {typeof data.contentLengthBytes === 'number' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {formatBytes(data.contentLengthBytes)}
                </span>
              </>
            )}
          </div>
          {safeFinalUrl && (
            <a
              href={safeFinalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF] hover:underline whitespace-nowrap shrink-0"
            >
              <span>Ouvrir le lien</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>

        <h3 className="text-base font-semibold text-[#18181B] dark:text-[#F5F4EF] break-words">
          {data.title}
        </h3>

        {data.description && (
          <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
            {data.description}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#71717A] dark:text-[#9CA3AF]">
          <span className="font-mono truncate max-w-full">{data.contentType}</span>
          {data.language && (
            <>
              <span aria-hidden="true">·</span>
              <span>Langue : {data.language}</span>
            </>
          )}
          {typeof data.textWordCount === 'number' && data.textWordCount > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {data.textWordCount.toLocaleString('fr-FR')} mots détectés
              </span>
            </>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#EFEFE9] dark:divide-[#222A30] border-b border-[#EFEFE9] dark:border-[#222A30] bg-[#FAF9F6] dark:bg-[#121619]">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="px-4 py-3">
            <p className="text-[11px] uppercase tracking-wide text-[#71717A] dark:text-[#9CA3AF]">
              {kpi.label}
            </p>
            <p className="mt-0.5 text-lg font-semibold text-[#18181B] dark:text-[#F5F4EF] tabular-nums">
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Text Preview & Headings */}
      {(data.textPreview || data.headings.length > 0) && (
        <div className="p-4 sm:p-5 border-b border-[#EFEFE9] dark:border-[#222A30] space-y-3">
          {data.textPreview && (
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-[#71717A] dark:text-[#9CA3AF] mb-1">
                Aperçu du contenu
              </p>
              <p className="text-xs sm:text-sm text-[#3F3F46] dark:text-[#D4D4D8] leading-relaxed line-clamp-4 whitespace-pre-line">
                {data.textPreview}
              </p>
            </div>
          )}

          {data.headings.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setShowHeadings((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF] hover:underline cursor-pointer"
              >
                {showHeadings ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
                <span className="tabular-nums">
                  Plan des titres ({data.headings.length})
                </span>
              </button>
              {showHeadings && (
                <ul className="mt-2 space-y-1 pl-2 border-l border-[#E6E5DF] dark:border-[#2A3339]">
                  {data.headings.map((h, idx) => (
                    <li
                      key={`${h.level}-${idx}`}
                      style={{ paddingLeft: `${Math.max(0, h.level - 1) * 12}px` }}
                      className="text-xs text-[#3F3F46] dark:text-[#D4D4D8]"
                    >
                      <span className="font-mono text-[10px] text-[#71717A] dark:text-[#9CA3AF] mr-1.5">
                        H{h.level}
                      </span>
                      <span>{h.text}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      {/* Selectable Items */}
      <div className="p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-[#18181B] dark:text-[#F5F4EF]">
              Contenu inventorié ({data.items.length} élément{data.items.length > 1 ? 's' : ''})
            </h4>
            <p className="text-xs text-[#71717A] dark:text-[#9CA3AF] mt-0.5 tabular-nums">
              {selectedIds.size} sélectionné{selectedIds.size > 1 ? 's' : ''} pour le clonage
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={selectAllFiltered}
              className="px-2 py-1 rounded border border-[#DCDCD5] dark:border-[#2C353C] text-[#18181B] dark:text-[#E5E7EB] hover:bg-[#F6F6F3] dark:hover:bg-[#1C2328] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Tout cocher
            </button>
            <button
              type="button"
              onClick={resetDefaultSelection}
              className="px-2 py-1 rounded border border-[#DCDCD5] dark:border-[#2C353C] text-[#18181B] dark:text-[#E5E7EB] hover:bg-[#F6F6F3] dark:hover:bg-[#1C2328] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Par défaut
            </button>
            <button
              type="button"
              onClick={clearSelection}
              className="px-2 py-1 rounded border border-[#DCDCD5] dark:border-[#2C353C] text-[#52525B] dark:text-[#9CA3AF] hover:bg-[#F6F6F3] dark:hover:bg-[#1C2328] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Vider
            </button>
          </div>
        </div>

        {/* Search & Category Filter */}
        {data.items.length > 4 && (
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrer les éléments..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#FAF9F6] dark:bg-[#0E1113] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg text-[#18181B] dark:text-[#F5F4EF] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
              />
            </div>
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`px-2.5 py-1.5 text-xs rounded-lg border whitespace-nowrap shrink-0 cursor-pointer ${
                  categoryFilter === 'all'
                    ? 'bg-[#0F766E] border-[#0F766E] text-white dark:bg-[#2DD4BF] dark:border-[#2DD4BF] dark:text-[#0E1113] font-medium'
                    : 'bg-transparent border-[#DCDCD5] dark:border-[#2C353C] text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-white'
                }`}
              >
                Tout ({data.items.length})
              </button>
              {availableCategories.map(([cat, count]) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2.5 py-1.5 text-xs rounded-lg border whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
                    categoryFilter === cat
                      ? 'bg-[#0F766E] border-[#0F766E] text-white dark:bg-[#2DD4BF] dark:border-[#2DD4BF] dark:text-[#0E1113] font-medium'
                      : 'bg-transparent border-[#DCDCD5] dark:border-[#2C353C] text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-white'
                  }`}
                >
                  {CATEGORY_LABELS[cat]} ({count})
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Items list */}
        <div className="max-h-72 overflow-y-auto border border-[#EFEFE9] dark:border-[#222A30] rounded-lg divide-y divide-[#EFEFE9] dark:divide-[#222A30]">
          {filteredItems.length === 0 ? (
            <div className="px-4 py-6 text-center text-xs text-[#71717A] dark:text-[#9CA3AF]">
              Aucun élément ne correspond à ce filtre.
            </div>
          ) : (
            filteredItems.map((item: LinkInventoryItem) => {
              const checked = selectedIds.has(item.id);
              const safeUrl = isSafeExternalUrl(item.url) ? item.url : null;
              return (
                <label
                  key={item.id}
                  className={`flex items-start gap-2.5 px-3 py-2.5 cursor-pointer transition-colors ${
                    checked
                      ? 'bg-[#F0FDFA]/70 dark:bg-[#0F766E]/10'
                      : 'hover:bg-[#FAF9F6] dark:hover:bg-[#192026]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleItem(item.id)}
                    className="mt-0.5 rounded border-[#CBD5E1] text-[#0F766E] focus:ring-[#0F766E] cursor-pointer"
                  />
                  <div className="mt-0.5">
                    <CategoryIcon category={item.category} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#18181B] dark:text-[#F5F4EF] truncate">
                        {item.label}
                      </span>
                      <span className="text-[11px] text-[#71717A] dark:text-[#9CA3AF] tabular-nums whitespace-nowrap shrink-0">
                        {CATEGORY_LABELS[item.category]}
                        {typeof item.sizeBytes === 'number'
                          ? ` · ${formatBytes(item.sizeBytes)}`
                          : ''}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[#71717A] dark:text-[#9CA3AF] min-w-0">
                      <span className="font-mono truncate">{item.url}</span>
                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          title="Ouvrir la ressource"
                          className="text-[#0F766E] dark:text-[#2DD4BF] hover:underline shrink-0"
                        >
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    {item.note && (
                      <p className="mt-0.5 text-[11px] text-[#71717A] dark:text-[#9CA3AF]">
                        {item.note}
                      </p>
                    )}
                  </div>
                </label>
              );
            })
          )}
        </div>

        {/* Links sample toggle */}
        {(data.internalLinksSample.length > 0 ||
          data.externalLinksSample.length > 0) && (
          <div>
            <button
              type="button"
              onClick={() => setShowLinksSample((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-white cursor-pointer"
            >
              {showLinksSample ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
              <span className="tabular-nums">
                Voir un aperçu des liens ({data.counts.internalLinks} internes ·{' '}
                {data.counts.externalLinks} externes)
              </span>
            </button>
            {showLinksSample && (
              <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {data.internalLinksSample.length > 0 && (
                  <div className="p-3 rounded-lg bg-[#FAF9F6] dark:bg-[#121619] border border-[#EFEFE9] dark:border-[#222A30] space-y-1.5">
                    <p className="font-medium text-[#18181B] dark:text-[#F5F4EF]">
                      Liens internes (extrait)
                    </p>
                    <ul className="space-y-1">
                      {data.internalLinksSample.slice(0, 8).map((l, idx) => (
                        <li key={idx} className="truncate">
                          {isSafeExternalUrl(l.url) ? (
                            <a
                              href={l.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#0F766E] dark:text-[#2DD4BF] hover:underline"
                            >
                              {l.label || l.url}
                            </a>
                          ) : (
                            <span className="text-[#52525B] dark:text-[#9CA3AF]">
                              {l.label || l.url}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {data.externalLinksSample.length > 0 && (
                  <div className="p-3 rounded-lg bg-[#FAF9F6] dark:bg-[#121619] border border-[#EFEFE9] dark:border-[#222A30] space-y-1.5">
                    <p className="font-medium text-[#18181B] dark:text-[#F5F4EF]">
                      Liens externes (extrait)
                    </p>
                    <ul className="space-y-1">
                      {data.externalLinksSample.slice(0, 8).map((l, idx) => (
                        <li key={idx} className="truncate">
                          {isSafeExternalUrl(l.url) ? (
                            <a
                              href={l.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#0F766E] dark:text-[#2DD4BF] hover:underline"
                            >
                              {l.label || l.url}
                            </a>
                          ) : (
                            <span className="text-[#52525B] dark:text-[#9CA3AF]">
                              {l.label || l.url}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Confirmation Notice & Clone Action */}
        <div className="pt-3 border-t border-[#EFEFE9] dark:border-[#222A30] space-y-3">
          <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
            {data.requiresConfirmationNotice}
          </p>

          {onClone && !clonedResult && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Nom d’archive optionnel"
                maxLength={80}
                disabled={cloning || isExpired}
                className="flex-1 min-w-0 px-3 py-2 text-xs bg-[#FAF9F6] dark:bg-[#0E1113] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg text-[#18181B] dark:text-[#F5F4EF] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF] disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => void handleCloneClick()}
                disabled={cloning || selectedIds.size === 0 || isExpired}
                className="min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#2DD4BF] dark:text-[#0E1113] dark:hover:bg-[#14B8A6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {cloning ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Clonage en cours…</span>
                  </>
                ) : (
                  <>
                    <FolderArchive className="w-3.5 h-3.5" />
                    <span className="tabular-nums">
                      Cloner la sélection ({selectedIds.size})
                    </span>
                  </>
                )}
              </button>
            </div>
          )}

          {clonedResult && (
            <div className="flex items-center gap-2 text-xs text-[#0F766E] dark:text-[#2DD4BF] font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Contenu cloné ci-dessous.</span>
            </div>
          )}

          {errorMessage && (
            <p
              role="alert"
              className="flex items-start gap-1.5 text-xs text-[#B91C1C] dark:text-[#FCA5A5]"
            >
              <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>{errorMessage}</span>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

export interface LinkCloneResultCardProps {
  data: LinkCloneResult;
  onOpenInStudio?: (project: CodeProject) => void;
}

export function LinkCloneResultCard({
  data,
  onOpenInStudio,
}: LinkCloneResultCardProps) {
  const [showFiles, setShowFiles] = useState(false);
  const [showSkipped, setShowSkipped] = useState(false);

  const downloadUrl = isSafeHref(data.share?.rawUrl)
    ? `${data.share.rawUrl}?download=1`
    : null;
  const publicUrl = isSafeHref(data.share?.publicUrl)
    ? data.share.publicUrl
    : null;

  return (
    <section
      aria-label={`Clonage terminé pour ${data.title}`}
      className="mt-4 bg-white dark:bg-[#151A1E] border border-[#0F766E]/35 dark:border-[#2DD4BF]/35 rounded-xl overflow-hidden text-left"
    >
      <div className="p-4 sm:p-5 border-b border-[#EFEFE9] dark:border-[#222A30] space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-[#0F766E] dark:text-[#2DD4BF] uppercase tracking-wide">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>Clonage terminé · {SOURCE_KIND_LABELS[data.sourceKind]}</span>
        </div>
        <h3 className="text-base font-semibold text-[#18181B] dark:text-[#F5F4EF] break-words">
          {data.title}
        </h3>
        {isSafeExternalUrl(data.sourceUrl) && (
          <p className="text-xs font-mono text-[#71717A] dark:text-[#9CA3AF] truncate">
            {data.sourceUrl}
          </p>
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-3 divide-x divide-[#EFEFE9] dark:divide-[#222A30] border-b border-[#EFEFE9] dark:border-[#222A30] bg-[#FAF9F6] dark:bg-[#121619]">
        <div className="px-4 py-3">
          <p className="text-[11px] uppercase tracking-wide text-[#71717A] dark:text-[#9CA3AF]">
            Éléments clonés
          </p>
          <p className="mt-0.5 text-lg font-semibold text-[#18181B] dark:text-[#F5F4EF] tabular-nums">
            {data.clonedCount}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] uppercase tracking-wide text-[#71717A] dark:text-[#9CA3AF]">
            Ignorés
          </p>
          <p className="mt-0.5 text-lg font-semibold text-[#18181B] dark:text-[#F5F4EF] tabular-nums">
            {data.skippedCount}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] uppercase tracking-wide text-[#71717A] dark:text-[#9CA3AF]">
            Taille ZIP
          </p>
          <p className="mt-0.5 text-lg font-semibold text-[#18181B] dark:text-[#F5F4EF] tabular-nums">
            {formatBytes(data.totalBytes)}
          </p>
        </div>
      </div>

      {/* Actions */}
      <div className="p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {downloadUrl && (
            <a
              href={downloadUrl}
              download
              className="min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#2DD4BF] dark:text-[#0E1113] dark:hover:bg-[#14B8A6] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Télécharger l’archive ZIP</span>
            </a>
          )}
          {publicUrl && (
            <a
              href={publicUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#18181B] dark:text-[#F1F0EA] bg-[#F6F6F3] dark:bg-[#1C2328] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg hover:bg-[#EFEFE9] dark:hover:bg-[#242D33] transition-colors whitespace-nowrap shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Lien de partage</span>
            </a>
          )}
          {data.codeProject && onOpenInStudio && (
            <button
              type="button"
              onClick={() => onOpenInStudio(data.codeProject!)}
              className="min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#18181B] dark:text-[#F1F0EA] bg-[#F6F6F3] dark:bg-[#1C2328] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg hover:bg-[#EFEFE9] dark:hover:bg-[#242D33] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Code2 className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
              <span>Ouvrir dans Studio Code</span>
            </button>
          )}
        </div>

        {/* Cloned files */}
        {data.clonedFiles.length > 0 && (
          <div>
            <button
              type="button"
              onClick={() => setShowFiles((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF] hover:underline cursor-pointer"
            >
              {showFiles ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
              <span className="tabular-nums">
                Fichiers inclus ({data.clonedFiles.length})
              </span>
            </button>
            {showFiles && (
              <ul className="mt-2 max-h-56 overflow-y-auto border border-[#EFEFE9] dark:border-[#222A30] rounded-lg divide-y divide-[#EFEFE9] dark:divide-[#222A30] text-xs">
                {data.clonedFiles.map((file, idx) => (
                  <li
                    key={`${file.path}-${idx}`}
                    className="flex items-center justify-between gap-3 px-3 py-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <CategoryIcon category={file.category} />
                      <span className="font-mono text-[#18181B] dark:text-[#E5E7EB] truncate">
                        {file.path}
                      </span>
                    </div>
                    <span className="text-[11px] text-[#71717A] dark:text-[#9CA3AF] tabular-nums whitespace-nowrap shrink-0">
                      {formatBytes(file.sizeBytes)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Skipped items */}
        {data.skippedItems.length > 0 && (
          <div>
            <button
              type="button"
              onClick={() => setShowSkipped((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-white cursor-pointer"
            >
              {showSkipped ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
              <span className="tabular-nums">
                Éléments ignorés ({data.skippedItems.length})
              </span>
            </button>
            {showSkipped && (
              <ul className="mt-2 max-h-44 overflow-y-auto border border-[#EFEFE9] dark:border-[#222A30] rounded-lg divide-y divide-[#EFEFE9] dark:divide-[#222A30] text-xs">
                {data.skippedItems.map((skip, idx) => (
                  <li key={`${skip.url}-${idx}`} className="px-3 py-2 space-y-0.5">
                    <p className="font-medium text-[#18181B] dark:text-[#E5E7EB] truncate">
                      {skip.label || skip.url}
                    </p>
                    <p className="text-[11px] text-[#71717A] dark:text-[#9CA3AF]">
                      {skip.reason}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
