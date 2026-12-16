import { useRef, useState } from 'react';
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
  Lock,
  MessageCircle,
  Pencil,
  Presentation,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { SharedItemKind, SharedResource } from '../types/sora';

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
            Partagez avec Sora vos fichiers Word, PowerPoint, PDF, Excel, dossiers ZIP, images ou vidéos, et téléchargez ici les images et vidéos créées par Sora.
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
