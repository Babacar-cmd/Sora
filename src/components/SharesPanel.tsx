import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Film,
  Globe,
  Image as ImageIcon,
  Link2,
  Lock,
  MessageCircle,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Presentation,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  SharedResource,
  UnifiedAppLinkItem,
} from '../types/sora';
import { getAuthHeaders, notifyAuthUnauthorized } from '../utils/authSession';

function isSafeBrowserHref(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  return /^https?:\/\//i.test(trimmed);
}

interface SharedResourceCardProps {
  resource: SharedResource;
  compact?: boolean;
  onUpdateLink: (
    id: string,
    patch: { slug?: string; isPublic?: boolean; title?: string }
  ) => Promise<SharedResource | null>;
  onDelete?: (id: string) => Promise<void> | void;
  onDiscussWithSora?: (resource: SharedResource) => void;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

function getKindLabel(resource: SharedResource): string {
  const ext = resource.fileExtension?.toUpperCase();
  switch (resource.kind) {
    case 'presentation':
      return 'Présentation · PDF, Word, PowerPoint';
    case 'research':
      return 'Recherche web & liens publics';
    case 'video':
      return resource.createdBy === 'sora'
        ? 'Vidéo créée par Sora'
        : 'Vidéo partagée';
    case 'illustration':
      return 'Illustration vectorielle';
    case 'archive':
      return 'Dossier compressé ZIP';
    case 'document':
      if (ext === 'XLSX' || ext === 'XLS' || ext === 'CSV') {
        return `Classeur Excel (${ext})`;
      }
      if (ext === 'PPTX' || ext === 'PPT') {
        return `PowerPoint (${ext})`;
      }
      if (ext === 'DOCX' || ext === 'DOC') {
        return `Document Word (${ext})`;
      }
      if (ext === 'PDF') {
        return 'Document PDF';
      }
      return ext ? `Document (${ext})` : 'Document partagé';
    default:
      return resource.createdBy === 'sora'
        ? 'Image créée par Sora'
        : 'Image partagée';
  }
}

export function SharedResourceCard({
  resource,
  compact = false,
  onUpdateLink,
  onDelete,
  onDiscussWithSora,
}: SharedResourceCardProps) {
  const [editing, setEditing] = useState(false);
  const [slugInput, setSlugInput] = useState(resource.slug);
  const [titleInput, setTitleInput] = useState(resource.title);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const fullPublicUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${resource.publicUrl}`
      : resource.publicUrl;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fullPublicUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setEditError(null);
    const updated = await onUpdateLink(resource.id, {
      slug: slugInput.trim() || resource.slug,
      title: titleInput.trim() || resource.title,
    });
    setSaving(false);
    if (!updated) {
      setEditError('Impossible de modifier ce lien public.');
      return;
    }
    setSlugInput(updated.slug);
    setTitleInput(updated.title);
    setEditing(false);
  };

  const handleToggleVisibility = async () => {
    setSaving(true);
    await onUpdateLink(resource.id, { isPublic: !resource.isPublic });
    setSaving(false);
  };

  return (
    <div className="bg-white dark:bg-[#151A1E] border border-[#E6E5DF] dark:border-[#252D33] rounded-2xl p-3.5 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#0F766E] dark:text-[#2DD4BF]">
              {resource.kind === 'presentation' ? (
                <Presentation className="w-3.5 h-3.5 shrink-0" />
              ) : resource.kind === 'research' ? (
                <Globe className="w-3.5 h-3.5 shrink-0" />
              ) : resource.kind === 'video' ? (
                <Film className="w-3.5 h-3.5 shrink-0" />
              ) : resource.kind === 'archive' ? (
                <FileArchive className="w-3.5 h-3.5 shrink-0" />
              ) : resource.kind === 'document' ? (
                resource.fileExtension === 'xlsx' ||
                resource.fileExtension === 'xls' ||
                resource.fileExtension === 'csv' ? (
                  <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                )
              ) : (
                <ImageIcon className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{getKindLabel(resource)}</span>
            </span>
            <span className="text-[#A1A1AA] dark:text-[#525B63]" aria-hidden="true">
              ·
            </span>
            <span className="text-[#71717A] dark:text-[#9CA3AF] tabular-nums">
              {formatBytes(resource.sizeBytes)}
            </span>
            {resource.slideCount ? (
              <>
                <span className="text-[#A1A1AA] dark:text-[#525B63]" aria-hidden="true">
                  ·
                </span>
                <span className="text-[#71717A] dark:text-[#9CA3AF] tabular-nums">
                  {resource.slideCount} diapositives
                </span>
              </>
            ) : resource.linkCount || resource.links?.length ? (
              <>
                <span className="text-[#A1A1AA] dark:text-[#525B63]" aria-hidden="true">
                  ·
                </span>
                <span className="text-[#71717A] dark:text-[#9CA3AF] tabular-nums">
                  {resource.linkCount ?? resource.links?.length} liens publics
                </span>
              </>
            ) : null}
          </div>

          <h3 className="mt-1.5 text-base font-semibold text-[#18181B] dark:text-[#F5F4EF] break-words">
            {resource.title}
          </h3>
          {resource.subtitle && (
            <p className="mt-0.5 text-sm text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
              {resource.subtitle}
            </p>
          )}
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={() => void handleToggleVisibility()}
          className={`min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            resource.isPublic
              ? 'bg-[#FAF9F6] dark:bg-[#142322] text-[#0F766E] dark:text-[#2DD4BF] border-[#0F766E]/35 dark:border-[#2DD4BF]/35 hover:bg-[#EFEFE9] dark:hover:bg-[#192D2B]'
              : 'bg-[#FEF2F2] dark:bg-[#2C1618] text-[#B91C1C] dark:text-[#FCA5A5] border-[#FECACA] dark:border-[#7F1D1D] hover:bg-[#FEE2E2] dark:hover:bg-[#3A1C1F]'
          }`}
        >
          {resource.isPublic ? (
            <>
              <Globe className="w-3.5 h-3.5 shrink-0" />
              <span>Lien public actif</span>
            </>
          ) : (
            <>
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Lien désactivé</span>
            </>
          )}
        </button>
      </div>

      {/* Media Preview & Direct Download */}
      {resource.isPublic && (resource.kind === 'image' || resource.kind === 'illustration') && (
        <div className="space-y-2.5">
          {!compact && (
            <div className="rounded-xl overflow-hidden border border-[#EFEFE9] dark:border-[#252D33] bg-[#FAF9F6] dark:bg-[#101417]">
              <img
                src={resource.rawUrl}
                alt={resource.title}
                className="w-full max-h-96 object-contain mx-auto"
                loading="lazy"
              />
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`${resource.rawUrl}?download=1`}
              download
              className="min-h-[42px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Télécharger l’image</span>
            </a>
          </div>
        </div>
      )}

      {resource.isPublic && resource.kind === 'video' && (
        <div className="space-y-2.5">
          {!compact && (
            <div className="rounded-xl overflow-hidden border border-[#EFEFE9] dark:border-[#252D33] bg-[#18181B]">
              <video
                controls
                playsInline
                preload="metadata"
                src={resource.rawUrl}
                className="w-full max-h-96"
              />
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`${resource.rawUrl}?download=1`}
              download
              className="min-h-[42px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Télécharger la vidéo</span>
            </a>
          </div>
        </div>
      )}

      {resource.isPublic && (resource.kind === 'document' || resource.kind === 'archive') && (
        <div className="space-y-2.5">
          {resource.summary && (
            <p className="text-xs sm:text-sm text-[#3F3F46] dark:text-[#CBD5E1] bg-[#FAF9F6] dark:bg-[#1A2025] border border-[#EFEFE9] dark:border-[#252D33] rounded-xl px-3.5 py-2.5">
              {resource.summary}
            </p>
          )}
          {!compact && resource.entriesPreview && resource.entriesPreview.length > 0 && (
            <div className="bg-[#FAF9F6] dark:bg-[#1A2025] border border-[#EFEFE9] dark:border-[#252D33] rounded-xl px-3.5 py-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[#0F766E] dark:text-[#2DD4BF] mb-1.5">
                Aperçu ({resource.entryCount ?? resource.entriesPreview.length})
              </div>
              <ul className="max-h-32 overflow-y-auto space-y-0.5 text-xs font-mono text-[#52525B] dark:text-[#9CA3AF]">
                {resource.entriesPreview.slice(0, 12).map((entry) => (
                  <li key={entry} className="truncate">
                    {entry}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`${resource.rawUrl}?download=1`}
              download
              className="min-h-[42px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>
                Télécharger
                {resource.fileExtension
                  ? ` (.${resource.fileExtension})`
                  : ' le fichier'}
              </span>
            </a>
          </div>
        </div>
      )}

      {!resource.isPublic && (
        <p className="text-xs text-[#71717A] dark:text-[#9CA3AF] bg-[#FAF9F6] dark:bg-[#1B2126] border border-[#EFEFE9] dark:border-[#273036] rounded-xl px-3.5 py-2.5">
          L’accès public est temporairement coupé pour ce lien. Réactivez-le pour ouvrir la page ou télécharger le fichier.
        </p>
      )}

      {/* Presentation Multi-Format Downloads */}
      {resource.kind === 'presentation' && resource.isPublic && (
        <div className="flex flex-wrap gap-2">
          <a
            href={`${resource.rawUrl}?format=pdf`}
            download
            className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>PDF</span>
          </a>
          <a
            href={`${resource.rawUrl}?format=docx`}
            download
            className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-white dark:bg-[#1B2126] text-[#18181B] dark:text-[#F1F0EA] border border-[#DCDCD5] dark:border-[#2C353C] hover:bg-[#FAF9F6] dark:hover:bg-[#232B31] transition-colors whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
            <span>Word (.docx)</span>
          </a>
          <a
            href={`${resource.rawUrl}?format=pptx`}
            download
            className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-white dark:bg-[#1B2126] text-[#18181B] dark:text-[#F1F0EA] border border-[#DCDCD5] dark:border-[#2C353C] hover:bg-[#FAF9F6] dark:hover:bg-[#232B31] transition-colors whitespace-nowrap"
          >
            <Presentation className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
            <span>PowerPoint (.pptx)</span>
          </a>
        </div>
      )}

      {/* Research Public Links Preview & Markdown Download */}
      {resource.kind === 'research' && resource.isPublic && (
        <div className="space-y-3">
          {!compact && resource.summary && (
            <p className="text-xs sm:text-sm text-[#3F3F46] dark:text-[#CBD5E1] leading-relaxed bg-[#FAF9F6] dark:bg-[#1A2025] border border-[#EFEFE9] dark:border-[#252D33] rounded-xl px-3.5 py-2.5 whitespace-pre-line">
              {resource.summary}
            </p>
          )}

          {resource.links && resource.links.length > 0 && (
            <ul className="space-y-2">
              {(compact ? resource.links.slice(0, 4) : resource.links).map((lnk) => (
                <li
                  key={lnk.url}
                  className="bg-[#FAF9F6] dark:bg-[#1A2025] border border-[#EFEFE9] dark:border-[#252D33] rounded-xl px-3.5 py-2.5"
                >
                  <a
                    href={lnk.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF] hover:underline break-all"
                  >
                    <span>{lnk.title}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                  {lnk.note && (
                    <p className="mt-0.5 text-xs text-[#52525B] dark:text-[#9CA3AF] leading-relaxed">
                      {lnk.note}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}

          <div>
            <a
              href={`${resource.rawUrl}?download=1`}
              download
              className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-white dark:bg-[#1B2126] text-[#18181B] dark:text-[#F1F0EA] border border-[#DCDCD5] dark:border-[#2C353C] hover:bg-[#FAF9F6] dark:hover:bg-[#232B31] transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
              <span>Télécharger la fiche (.md)</span>
            </a>
          </div>
        </div>
      )}

      {/* Public Link Bar */}
      <div className="pt-3 border-t border-[#EFEFE9] dark:border-[#222A30] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-medium text-[#71717A] dark:text-[#9CA3AF]">
              Lien public
            </div>
            <div className="mt-0.5 font-mono text-xs text-[#18181B] dark:text-[#E5E7EB] truncate">
              {resource.publicUrl}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DCDCD5] dark:border-[#2C353C] bg-white dark:bg-[#1B2126] text-[#18181B] dark:text-[#F1F0EA] hover:bg-[#FAF9F6] dark:hover:bg-[#232B31] transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                  <span className="text-[#0F766E] dark:text-[#2DD4BF]">Copié</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copier</span>
                </>
              )}
            </button>

            {resource.isPublic && (
              <a
                href={resource.publicUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DCDCD5] dark:border-[#2C353C] bg-white dark:bg-[#1B2126] text-[#18181B] dark:text-[#F1F0EA] hover:bg-[#FAF9F6] dark:hover:bg-[#232B31] transition-colors"
              >
                <span>Ouvrir</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}

            <button
              type="button"
              onClick={() => {
                setSlugInput(resource.slug);
                setTitleInput(resource.title);
                setEditError(null);
                setEditing((v) => !v);
              }}
              className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DCDCD5] dark:border-[#2C353C] bg-white dark:bg-[#1B2126] text-[#18181B] dark:text-[#F1F0EA] hover:bg-[#FAF9F6] dark:hover:bg-[#232B31] transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
              <span>Modifier le lien</span>
            </button>

            {onDiscussWithSora && (
              <button
                type="button"
                onClick={() => onDiscussWithSora(resource)}
                className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#18181B] dark:bg-[#0F766E] text-white hover:bg-[#27272A] dark:hover:bg-[#115E59] transition-colors cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Discuter</span>
              </button>
            )}

            {onDelete && (
              <button
                type="button"
                onClick={() => void onDelete(resource.id)}
                aria-label="Supprimer ce partage"
                className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center p-2 text-[#71717A] dark:text-[#9CA3AF] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5] hover:bg-[#FEF2F2] dark:hover:bg-[#2C1618] rounded-lg transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {editing && (
          <form
            onSubmit={(e) => void handleSaveEdit(e)}
            className="p-3.5 rounded-xl bg-[#FAF9F6] dark:bg-[#1A2025] border border-[#E5E4DE] dark:border-[#273036] space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#52525B] dark:text-[#A1A8B0] mb-1">
                  Nouveau lien (/share/...)
                </label>
                <div className="flex items-center bg-white dark:bg-[#13181C] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg overflow-hidden focus-within:border-[#0F766E] dark:focus-within:border-[#2DD4BF]">
                  <span className="pl-3 pr-1 text-xs font-mono text-[#71717A] dark:text-[#9CA3AF] shrink-0">
                    /share/
                  </span>
                  <input
                    type="text"
                    value={slugInput}
                    onChange={(e) => setSlugInput(e.target.value)}
                    placeholder="mon-lien-personnalise"
                    className="min-h-[44px] sm:min-h-0 w-full pr-3 py-2 text-base sm:text-xs font-mono text-[#18181B] dark:text-[#F1F0EA] bg-transparent focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#52525B] dark:text-[#A1A8B0] mb-1">
                  Titre affiché
                </label>
                <input
                  type="text"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  className="min-h-[44px] sm:min-h-0 w-full px-3 py-2 text-base sm:text-xs text-[#18181B] dark:text-[#F1F0EA] bg-white dark:bg-[#13181C] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
                />
              </div>
            </div>

            {editError && (
              <p className="text-xs text-[#B91C1C] dark:text-[#FCA5A5]" role="alert">
                {editError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#52525B] dark:text-[#A1A8B0] hover:text-[#18181B] dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Annuler</span>
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-50 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{saving ? 'Enregistrement...' : 'Appliquer'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export interface AppLinkControlCardProps {
  item: UnifiedAppLinkItem;
  onToggle: (item: UnifiedAppLinkItem) => Promise<void>;
  busy?: boolean;
}

export function AppLinkControlCard({
  item,
  onToggle,
  busy = false,
}: AppLinkControlCardProps) {
  const [copied, setCopied] = useState(false);

  const fullPublicUrl =
    item.publicUrl.startsWith('/') && typeof window !== 'undefined'
      ? `${window.location.origin}${item.publicUrl}`
      : item.publicUrl;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fullPublicUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="bg-[#FAF9F6] dark:bg-[#192025] border border-[#E6E5DF] dark:border-[#263037] rounded-xl p-3.5 space-y-2.5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md border ${
                item.enabled
                  ? 'bg-white dark:bg-[#142322] text-[#0F766E] dark:text-[#2DD4BF] border-[#0F766E]/30 dark:border-[#2DD4BF]/30'
                  : 'bg-[#FEF2F2] dark:bg-[#2C1618] text-[#B91C1C] dark:text-[#FCA5A5] border-[#FECACA] dark:border-[#7F1D1D]'
              }`}
            >
              {item.enabled ? (
                <Globe className="w-3 h-3" />
              ) : (
                <Lock className="w-3 h-3" />
              )}
              <span>{item.enabled ? 'Lien actif' : 'Désactivé temporairement'}</span>
            </span>
            <span className="text-xs font-semibold text-[#18181B] dark:text-[#F1F0EA] truncate">
              {item.label}
            </span>
            <span className="text-[11px] text-[#71717A] dark:text-[#9CA3AF]">
              · {item.kindLabel}
            </span>
          </div>

          <div className="text-[11px] font-mono text-[#18181B] dark:text-[#E5E7EB] break-all">
            {fullPublicUrl}
          </div>
          {item.targetUrl !== item.publicUrl && (
            <div className="text-[11px] font-mono text-[#71717A] dark:text-[#9CA3AF] break-all">
              Cible : {item.targetUrl}
            </div>
          )}
          {!item.enabled && item.disabledReason && (
            <p className="text-[11px] text-[#B91C1C] dark:text-[#FCA5A5]">
              Motif : {item.disabledReason}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="min-h-[36px] sm:min-h-0 inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#DCDCD5] dark:border-[#2C353C] bg-white dark:bg-[#1B2126] text-[#18181B] dark:text-[#F1F0EA] hover:bg-[#EFEFE9] dark:hover:bg-[#232B31] transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                <span className="text-[#0F766E] dark:text-[#2DD4BF]">Copié</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copier</span>
              </>
            )}
          </button>

          {item.enabled && isSafeBrowserHref(item.publicUrl) && (
            <a
              href={item.publicUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[36px] sm:min-h-0 inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#DCDCD5] dark:border-[#2C353C] bg-white dark:bg-[#1B2126] text-[#18181B] dark:text-[#F1F0EA] hover:bg-[#EFEFE9] dark:hover:bg-[#232B31] transition-colors"
            >
              <span>Ouvrir</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => void onToggle(item)}
            className={`min-h-[36px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer disabled:opacity-50 ${
              item.enabled
                ? 'bg-[#FEF2F2] dark:bg-[#2C1618] text-[#B91C1C] dark:text-[#FCA5A5] border-[#FECACA] dark:border-[#7F1D1D] hover:bg-[#FEE2E2] dark:hover:bg-[#3A1C1F]'
                : 'bg-[#0F766E] text-white border-[#0F766E] hover:bg-[#115E59]'
            }`}
          >
            {item.enabled ? (
              <>
                <PauseCircle className="w-3.5 h-3.5" />
                <span>Désactiver</span>
              </>
            ) : (
              <>
                <PlayCircle className="w-3.5 h-3.5" />
                <span>Réactiver</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

interface SharesPanelProps {
  shares: SharedResource[];
  onUploadFiles: (files: FileList | File[]) => Promise<void>;
  isUploading: boolean;
  uploadError: string | null;
  onUpdateLink: (
    id: string,
    patch: { slug?: string; isPublic?: boolean; title?: string }
  ) => Promise<SharedResource | null>;
  onDeleteShare: (id: string) => Promise<void>;
  onDiscussWithSora: (resource: SharedResource) => void;
}

type ShareFilter =
  | 'all'
  | 'documents'
  | 'images'
  | 'video'
  | 'presentation'
  | 'research';

export function SharesPanel({
  shares,
  onUploadFiles,
  isUploading,
  uploadError,
  onUpdateLink,
  onDeleteShare,
  onDiscussWithSora,
}: SharesPanelProps) {
  const [filter, setFilter] = useState<ShareFilter>('all');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [appLinks, setAppLinks] = useState<UnifiedAppLinkItem[]>([]);
  const [linksLoading, setLinksLoading] = useState(false);
  const [linksError, setLinksError] = useState<string | null>(null);
  const [togglingLinkId, setTogglingLinkId] = useState<string | null>(null);
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);
  const [newLinkLabel, setNewLinkLabel] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [newLinkReason, setNewLinkReason] = useState('');
  const [creatingLink, setCreatingLink] = useState(false);
  const [showAddLinkForm, setShowAddLinkForm] = useState(false);

  const loadAppLinks = useCallback(async () => {
    setLinksLoading(true);
    setLinksError(null);
    try {
      const res = await fetch('/api/app-links', {
        headers: getAuthHeaders(),
      });
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        links?: UnifiedAppLinkItem[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Impossible de charger les liens d’application.');
      }
      setAppLinks(Array.isArray(data.links) ? data.links : []);
    } catch (err) {
      setLinksError(
        err instanceof Error
          ? err.message
          : 'Erreur lors du chargement des liens d’application.'
      );
    } finally {
      setLinksLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAppLinks();
  }, [loadAppLinks, shares]);

  const handleToggleAppLink = async (item: UnifiedAppLinkItem) => {
    setTogglingLinkId(item.id);
    setLinksError(null);
    try {
      if (item.source === 'share') {
        const updated = await onUpdateLink(item.id, { isPublic: !item.enabled });
        if (!updated) {
          throw new Error('Impossible de modifier ce lien de partage.');
        }
        await loadAppLinks();
        return;
      }

      const res = await fetch(`/api/app-links/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          target: item.targetUrl || item.id,
          enabled: !item.enabled,
          label: item.label,
        }),
      });
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        links?: UnifiedAppLinkItem[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Impossible de modifier ce lien.');
      }
      if (Array.isArray(data.links)) {
        setAppLinks(data.links);
      } else {
        await loadAppLinks();
      }
    } catch (err) {
      setLinksError(
        err instanceof Error ? err.message : 'Erreur lors du changement d’état.'
      );
    } finally {
      setTogglingLinkId(null);
    }
  };

  const handleCreateAppLink = async (
    e: React.FormEvent,
    startDisabled: boolean
  ) => {
    e.preventDefault();
    const targetUrl = newLinkUrl.trim();
    if (!targetUrl) {
      setLinksError('Indiquez l’URL (https://...) ou le chemin (/...) du lien.');
      return;
    }
    setCreatingLink(true);
    setLinksError(null);
    try {
      const res = await fetch('/api/app-links', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          label: newLinkLabel.trim() || undefined,
          targetUrl,
          enabled: !startDisabled,
          disabledReason:
            startDisabled && newLinkReason.trim()
              ? newLinkReason.trim()
              : undefined,
        }),
      });
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        links?: UnifiedAppLinkItem[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Impossible d’enregistrer ce lien.');
      }
      if (Array.isArray(data.links)) {
        setAppLinks(data.links);
      } else {
        await loadAppLinks();
      }
      setNewLinkLabel('');
      setNewLinkUrl('');
      setNewLinkReason('');
      setShowAddLinkForm(false);
    } catch (err) {
      setLinksError(
        err instanceof Error ? err.message : 'Erreur lors de l’ajout du lien.'
      );
    } finally {
      setCreatingLink(false);
    }
  };

  const handleDeleteManagedLink = async (id: string) => {
    setTogglingLinkId(id);
    setLinksError(null);
    try {
      const res = await fetch(`/api/app-links/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        links?: UnifiedAppLinkItem[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Impossible de supprimer ce lien.');
      }
      if (Array.isArray(data.links)) {
        setAppLinks(data.links);
      } else {
        await loadAppLinks();
      }
    } catch (err) {
      setLinksError(
        err instanceof Error ? err.message : 'Erreur lors de la suppression.'
      );
    } finally {
      setTogglingLinkId(null);
    }
  };

  const handleReactivateAllDisabled = async () => {
    setTogglingLinkId('all-disabled');
    setLinksError(null);
    try {
      const res = await fetch('/api/app-links/all-disabled', {
        method: 'PATCH',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ target: 'all-disabled', enabled: true }),
      });
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        links?: UnifiedAppLinkItem[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Impossible de réactiver les liens.');
      }
      if (Array.isArray(data.links)) {
        setAppLinks(data.links);
      }
      // Sync share items state via existing toggle or page reload fallback
      for (const s of shares) {
        if (!s.isPublic) {
          await onUpdateLink(s.id, { isPublic: true });
        }
      }
    } catch (err) {
      setLinksError(
        err instanceof Error ? err.message : 'Erreur lors de la réactivation.'
      );
    } finally {
      setTogglingLinkId(null);
    }
  };

  const handleCopyManagedLink = async (item: UnifiedAppLinkItem) => {
    try {
      const fullUrl =
        item.publicUrl.startsWith('/') && typeof window !== 'undefined'
          ? `${window.location.origin}${item.publicUrl}`
          : item.publicUrl;
      await navigator.clipboard.writeText(fullUrl);
      setCopiedLinkId(item.id);
      window.setTimeout(() => setCopiedLinkId(null), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const disabledCount = appLinks.filter((l) => !l.enabled).length;

  const filtered = shares.filter((s) => {
    if (filter === 'all') return true;
    if (filter === 'documents') {
      return s.kind === 'document' || s.kind === 'archive';
    }
    if (filter === 'research') return s.kind === 'research';
    if (filter === 'presentation') return s.kind === 'presentation';
    if (filter === 'video') return s.kind === 'video';
    return s.kind === 'image' || s.kind === 'illustration';
  });

  return (
    <div className="max-w-4xl xl:max-w-5xl mx-auto py-5 sm:py-8 px-3.5 sm:px-6 pb-safe space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-[#E6E5DF] dark:border-[#242C32]">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-semibold text-[#18181B] dark:text-[#F5F4EF]">
            Fichiers, médias créés &amp; liens publics
          </h1>
          <p className="mt-1 text-sm text-[#52525B] dark:text-[#A1A8B0] max-w-xl">
            Partagez avec Sora vos fichiers Word, PowerPoint, PDF, Excel, dossiers ZIP, images ou vidéos, téléchargez vos créations et contrôlez temporairement l’activation de n’importe quel lien d’application.
          </p>
        </div>

        <div className="w-full sm:w-auto shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.zip,image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                void onUploadFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
          <button
            type="button"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
            className="w-full sm:w-auto min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>
              {isUploading ? 'Envoi en cours...' : 'Partager fichier ou média'}
            </span>
          </button>
        </div>
      </div>

      {uploadError && (
        <p
          role="alert"
          className="text-xs text-[#B91C1C] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#2C1618] border border-[#FECACA] dark:border-[#7F1D1D] rounded-xl px-4 py-3"
        >
          {uploadError}
        </p>
      )}

      {/* Application Link Gatekeeper Section */}
      <section className="bg-white dark:bg-[#151A1E] border border-[#E6E5DF] dark:border-[#252D33] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Link2 className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
              <h2 className="text-sm sm:text-base font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                Contrôle temporaire des liens d’application
              </h2>
              {disabledCount > 0 && (
                <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-md bg-[#FEF2F2] dark:bg-[#2C1618] text-[#B91C1C] dark:text-[#FCA5A5] border border-[#FECACA] dark:border-[#7F1D1D]">
                  {disabledCount} en pause
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
              Désactivez temporairement ou réactivez n’importe quel lien (ou demandez-le directement à Sora dans la discussion).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {disabledCount > 0 && (
              <button
                type="button"
                disabled={togglingLinkId === 'all-disabled'}
                onClick={() => void handleReactivateAllDisabled()}
                className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <PlayCircle className="w-3.5 h-3.5" />
                <span>Tout réactiver</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setLinksError(null);
                setShowAddLinkForm((v) => !v);
              }}
              className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DCDCD5] dark:border-[#2C353C] bg-[#FAF9F6] dark:bg-[#1B2126] text-[#18181B] dark:text-[#F1F0EA] hover:bg-[#EFEFE9] dark:hover:bg-[#232B31] transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
              <span>Ajouter un lien</span>
            </button>

            <button
              type="button"
              disabled={linksLoading}
              onClick={() => void loadAppLinks()}
              aria-label="Actualiser les liens"
              className="min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center p-2 rounded-lg border border-[#DCDCD5] dark:border-[#2C353C] text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-white transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${linksLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {showAddLinkForm && (
          <form
            onSubmit={(e) => void handleCreateAppLink(e, false)}
            className="p-3.5 rounded-xl bg-[#FAF9F6] dark:bg-[#1A2025] border border-[#E5E4DE] dark:border-[#273036] space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#52525B] dark:text-[#A1A8B0] mb-1">
                  URL ou chemin d’application
                </label>
                <input
                  type="text"
                  value={newLinkUrl}
                  onChange={(e) => setNewLinkUrl(e.target.value)}
                  placeholder="https://mon-app.onrender.com ou /studio"
                  className="min-h-[42px] sm:min-h-0 w-full px-3 py-2 text-base sm:text-xs font-mono text-[#18181B] dark:text-[#F1F0EA] bg-white dark:bg-[#13181C] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52525B] dark:text-[#A1A8B0] mb-1">
                  Nom affiché (optionnel)
                </label>
                <input
                  type="text"
                  value={newLinkLabel}
                  onChange={(e) => setNewLinkLabel(e.target.value)}
                  placeholder="Ex : Portail client"
                  className="min-h-[42px] sm:min-h-0 w-full px-3 py-2 text-base sm:text-xs text-[#18181B] dark:text-[#F1F0EA] bg-white dark:bg-[#13181C] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#52525B] dark:text-[#A1A8B0] mb-1">
                Motif de pause (optionnel, affiché si désactivé)
              </label>
              <input
                type="text"
                value={newLinkReason}
                onChange={(e) => setNewLinkReason(e.target.value)}
                placeholder="Ex : Maintenance temporaire décidée par Babacar"
                className="min-h-[42px] sm:min-h-0 w-full px-3 py-2 text-base sm:text-xs text-[#18181B] dark:text-[#F1F0EA] bg-white dark:bg-[#13181C] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
              />
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddLinkForm(false)}
                className="min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-medium text-[#52525B] dark:text-[#A1A8B0] hover:text-[#18181B] dark:hover:text-white cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={creatingLink}
                onClick={(e) => void handleCreateAppLink(e, true)}
                className="min-h-[38px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#FEF2F2] dark:bg-[#2C1618] text-[#B91C1C] dark:text-[#FCA5A5] border border-[#FECACA] dark:border-[#7F1D1D] hover:bg-[#FEE2E2] dark:hover:bg-[#3A1C1F] disabled:opacity-50 cursor-pointer"
              >
                <PauseCircle className="w-3.5 h-3.5" />
                <span>Enregistrer et désactiver</span>
              </button>
              <button
                type="submit"
                disabled={creatingLink}
                className="min-h-[38px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-50 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Enregistrer (actif)</span>
              </button>
            </div>
          </form>
        )}

        {linksError && (
          <p
            role="alert"
            className="text-xs text-[#B91C1C] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#2C1618] border border-[#FECACA] dark:border-[#7F1D1D] rounded-xl px-3.5 py-2.5"
          >
            {linksError}
          </p>
        )}

        {appLinks.length === 0 ? (
          <p className="text-xs text-[#71717A] dark:text-[#9CA3AF]">
            Aucun lien d’application enregistré pour le moment. Partagez une ressource, générez un projet Studio ou ajoutez une URL ci-dessus pour la contrôler ici ou par commande à Sora.
          </p>
        ) : (
          <ul className="divide-y divide-[#EFEFE9] dark:divide-[#222A30]">
            {appLinks.map((item) => {
              const busy = togglingLinkId === item.id;
              return (
                <li
                  key={item.id}
                  className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md border ${
                          item.enabled
                            ? 'bg-[#FAF9F6] dark:bg-[#142322] text-[#0F766E] dark:text-[#2DD4BF] border-[#0F766E]/30 dark:border-[#2DD4BF]/30'
                            : 'bg-[#FEF2F2] dark:bg-[#2C1618] text-[#B91C1C] dark:text-[#FCA5A5] border-[#FECACA] dark:border-[#7F1D1D]'
                        }`}
                      >
                        {item.enabled ? (
                          <Globe className="w-3 h-3" />
                        ) : (
                          <Lock className="w-3 h-3" />
                        )}
                        <span>{item.enabled ? 'Actif' : 'Désactivé'}</span>
                      </span>
                      <span className="text-xs font-semibold text-[#18181B] dark:text-[#F1F0EA] truncate">
                        {item.label}
                      </span>
                      <span className="text-[11px] text-[#71717A] dark:text-[#9CA3AF]">
                        · {item.kindLabel}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-[#52525B] dark:text-[#9CA3AF]">
                      <span className="truncate max-w-full">{item.publicUrl}</span>
                      {item.targetUrl !== item.publicUrl && (
                        <span className="truncate max-w-full text-[#71717A] dark:text-[#7E8790]">
                          → {item.targetUrl}
                        </span>
                      )}
                    </div>
                    {!item.enabled && item.disabledReason && (
                      <p className="text-[11px] text-[#B91C1C] dark:text-[#FCA5A5]">
                        Motif : {item.disabledReason}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopyManagedLink(item)}
                      className="min-h-[38px] sm:min-h-0 inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#DCDCD5] dark:border-[#2C353C] bg-white dark:bg-[#1B2126] text-[#18181B] dark:text-[#F1F0EA] hover:bg-[#FAF9F6] dark:hover:bg-[#232B31] transition-colors cursor-pointer"
                    >
                      {copiedLinkId === item.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                          <span className="text-[#0F766E] dark:text-[#2DD4BF]">Copié</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copier</span>
                        </>
                      )}
                    </button>

                    {item.enabled && isSafeBrowserHref(item.publicUrl) && (
                      <a
                        href={item.publicUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[38px] sm:min-h-0 inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#DCDCD5] dark:border-[#2C353C] bg-white dark:bg-[#1B2126] text-[#18181B] dark:text-[#F1F0EA] hover:bg-[#FAF9F6] dark:hover:bg-[#232B31] transition-colors"
                      >
                        <span>Ouvrir</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleToggleAppLink(item)}
                      className={`min-h-[38px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer disabled:opacity-50 ${
                        item.enabled
                          ? 'bg-[#FEF2F2] dark:bg-[#2C1618] text-[#B91C1C] dark:text-[#FCA5A5] border-[#FECACA] dark:border-[#7F1D1D] hover:bg-[#FEE2E2] dark:hover:bg-[#3A1C1F]'
                          : 'bg-[#0F766E] text-white border-[#0F766E] hover:bg-[#115E59]'
                      }`}
                    >
                      {item.enabled ? (
                        <>
                          <PauseCircle className="w-3.5 h-3.5" />
                          <span>Désactiver</span>
                        </>
                      ) : (
                        <>
                          <PlayCircle className="w-3.5 h-3.5" />
                          <span>Réactiver</span>
                        </>
                      )}
                    </button>

                    {item.source === 'managed' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDeleteManagedLink(item.id)}
                        aria-label="Supprimer ce lien géré"
                        className="min-h-[38px] min-w-[38px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center p-1.5 text-[#71717A] dark:text-[#9CA3AF] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5] hover:bg-[#FEF2F2] dark:hover:bg-[#2C1618] rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="flex items-center gap-1 p-1 bg-[#EFEFE9] dark:bg-[#161B1F] rounded-lg overflow-x-auto no-scrollbar max-w-full sm:w-fit">
        {(
          [
            { id: 'all', label: `Tout (${shares.length})` },
            { id: 'documents', label: 'Word · PPT · PDF · Excel · ZIP' },
            { id: 'images', label: 'Images & Visuels' },
            { id: 'video', label: 'Vidéos' },
            { id: 'presentation', label: 'Présentations' },
            { id: 'research', label: 'Recherches & Liens' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`min-h-[40px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filter === tab.id
                ? 'bg-white dark:bg-[#232B31] text-[#18181B] dark:text-white shadow-xs'
                : 'text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="py-12 px-6 text-center bg-white dark:bg-[#151A1E] border border-[#E6E5DF] dark:border-[#252D33] rounded-2xl">
          <p className="text-sm font-medium text-[#18181B] dark:text-[#F5F4EF]">
            Aucun élément partagé dans cette section
          </p>
          <p className="mt-1.5 text-sm text-[#71717A] dark:text-[#9CA3AF] max-w-md mx-auto">
            Partagez un Word, PowerPoint, PDF, Excel, dossier ZIP, image ou vidéo, ou demandez à Sora de créer une image ou vidéo téléchargeable à partir de votre description.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => (
            <SharedResourceCard
              key={item.id}
              resource={item}
              onUpdateLink={onUpdateLink}
              onDelete={onDeleteShare}
              onDiscussWithSora={onDiscussWithSora}
            />
          ))}
        </div>
      )}
    </div>
  );
}
