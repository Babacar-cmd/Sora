import { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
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

function getKindLabel(kind: SharedItemKind): string {
  switch (kind) {
    case 'presentation':
      return 'Présentation · PDF, Word, PowerPoint';
    case 'research':
      return 'Recherche web & liens publics';
    case 'video':
      return 'Vidéo partagée';
    case 'illustration':
      return 'Illustration vectorielle';
    default:
      return 'Image partagée';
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
    <div className="bg-white border border-[#E6E5DF] rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#0F766E]">
              {resource.kind === 'presentation' ? (
                <Presentation className="w-3.5 h-3.5 shrink-0" />
              ) : resource.kind === 'research' ? (
                <Globe className="w-3.5 h-3.5 shrink-0" />
              ) : resource.kind === 'video' ? (
                <Film className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ImageIcon className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{getKindLabel(resource.kind)}</span>
            </span>
            <span className="text-[#A1A1AA]" aria-hidden="true">
              ·
            </span>
            <span className="text-[#71717A] tabular-nums">
              {formatBytes(resource.sizeBytes)}
            </span>
            {resource.slideCount ? (
              <>
                <span className="text-[#A1A1AA]" aria-hidden="true">
                  ·
                </span>
                <span className="text-[#71717A] tabular-nums">
                  {resource.slideCount} diapositives
                </span>
              </>
            ) : resource.linkCount || resource.links?.length ? (
              <>
                <span className="text-[#A1A1AA]" aria-hidden="true">
                  ·
                </span>
                <span className="text-[#71717A] tabular-nums">
                  {resource.linkCount ?? resource.links?.length} liens publics
                </span>
              </>
            ) : null}
          </div>

          <h3 className="mt-1.5 text-base font-semibold text-[#18181B] break-words">
            {resource.title}
          </h3>
          {resource.subtitle && (
            <p className="mt-0.5 text-sm text-[#52525B] leading-relaxed">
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
              ? 'bg-[#FAF9F6] text-[#0F766E] border-[#0F766E]/35 hover:bg-[#EFEFE9]'
              : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA] hover:bg-[#FEE2E2]'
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

      {/* Media Preview */}
      {!compact && resource.isPublic && (resource.kind === 'image' || resource.kind === 'illustration') && (
        <div className="rounded-xl overflow-hidden border border-[#EFEFE9] bg-[#FAF9F6]">
          <img
            src={resource.rawUrl}
            alt={resource.title}
            className="w-full max-h-80 object-contain mx-auto"
            loading="lazy"
          />
        </div>
      )}

      {!compact && resource.isPublic && resource.kind === 'video' && (
        <div className="rounded-xl overflow-hidden border border-[#EFEFE9] bg-[#18181B]">
          <video
            controls
            playsInline
            preload="metadata"
            src={resource.rawUrl}
            className="w-full max-h-80"
          />
        </div>
      )}

      {!resource.isPublic && (
        <p className="text-xs text-[#71717A] bg-[#FAF9F6] border border-[#EFEFE9] rounded-xl px-3.5 py-2.5">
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
            className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-white text-[#18181B] border border-[#DCDCD5] hover:bg-[#FAF9F6] transition-colors whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
            <span>Word (.docx)</span>
          </a>
          <a
            href={`${resource.rawUrl}?format=pptx`}
            download
            className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-white text-[#18181B] border border-[#DCDCD5] hover:bg-[#FAF9F6] transition-colors whitespace-nowrap"
          >
            <Presentation className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
            <span>PowerPoint (.pptx)</span>
          </a>
        </div>
      )}

      {/* Research Public Links Preview & Markdown Download */}
      {resource.kind === 'research' && resource.isPublic && (
        <div className="space-y-3">
          {!compact && resource.summary && (
            <p className="text-xs sm:text-sm text-[#3F3F46] leading-relaxed bg-[#FAF9F6] border border-[#EFEFE9] rounded-xl px-3.5 py-2.5 whitespace-pre-line">
              {resource.summary}
            </p>
          )}

          {resource.links && resource.links.length > 0 && (
            <ul className="space-y-2">
              {(compact ? resource.links.slice(0, 4) : resource.links).map((lnk) => (
                <li
                  key={lnk.url}
                  className="bg-[#FAF9F6] border border-[#EFEFE9] rounded-xl px-3.5 py-2.5"
                >
                  <a
                    href={lnk.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F766E] hover:underline break-all"
                  >
                    <span>{lnk.title}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                  {lnk.note && (
                    <p className="mt-0.5 text-xs text-[#52525B] leading-relaxed">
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
              className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-white text-[#18181B] border border-[#DCDCD5] hover:bg-[#FAF9F6] transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
              <span>Télécharger la fiche (.md)</span>
            </a>
          </div>
        </div>
      )}

      {/* Public Link Bar */}
      <div className="pt-3 border-t border-[#EFEFE9] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-medium text-[#71717A]">
              Lien public
            </div>
            <div className="mt-0.5 font-mono text-xs text-[#18181B] truncate">
              {resource.publicUrl}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DCDCD5] bg-white text-[#18181B] hover:bg-[#FAF9F6] transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#0F766E]" />
                  <span className="text-[#0F766E]">Copié</span>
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
                className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DCDCD5] bg-white text-[#18181B] hover:bg-[#FAF9F6] transition-colors"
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
              className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DCDCD5] bg-white text-[#18181B] hover:bg-[#FAF9F6] transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5 text-[#0F766E]" />
              <span>Modifier le lien</span>
            </button>

            {onDiscussWithSora && (
              <button
                type="button"
                onClick={() => onDiscussWithSora(resource)}
                className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#18181B] text-white hover:bg-[#27272A] transition-colors cursor-pointer"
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
                className="min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center p-2 text-[#71717A] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {editing && (
          <form
            onSubmit={(e) => void handleSaveEdit(e)}
            className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E5E4DE] space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#52525B] mb-1">
                  Nouveau lien (/share/...)
                </label>
                <div className="flex items-center bg-white border border-[#DCDCD5] rounded-lg overflow-hidden focus-within:border-[#0F766E]">
                  <span className="pl-3 pr-1 text-xs font-mono text-[#71717A] shrink-0">
                    /share/
                  </span>
                  <input
                    type="text"
                    value={slugInput}
                    onChange={(e) => setSlugInput(e.target.value)}
                    placeholder="mon-lien-personnalise"
                    className="min-h-[44px] sm:min-h-0 w-full pr-3 py-2 text-base sm:text-xs font-mono text-[#18181B] bg-transparent focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#52525B] mb-1">
                  Titre affiché
                </label>
                <input
                  type="text"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  className="min-h-[44px] sm:min-h-0 w-full px-3 py-2 text-base sm:text-xs text-[#18181B] bg-white border border-[#DCDCD5] rounded-lg focus:outline-none focus:border-[#0F766E]"
                />
              </div>
            </div>

            {editError && (
              <p className="text-xs text-[#B91C1C]" role="alert">
                {editError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#52525B] hover:text-[#18181B] cursor-pointer"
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

type ShareFilter = 'all' | 'research' | 'presentation' | 'images' | 'video';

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
    if (filter === 'research') return s.kind === 'research';
    if (filter === 'presentation') return s.kind === 'presentation';
    if (filter === 'video') return s.kind === 'video';
    return s.kind === 'image' || s.kind === 'illustration';
  });

  return (
    <div className="max-w-4xl mx-auto py-6 sm:py-8 px-4 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#E6E5DF]">
        <div>
          <h1 className="text-lg font-semibold text-[#18181B]">
            Médias, présentations & liens publics
          </h1>
          <p className="mt-1 text-sm text-[#52525B] max-w-xl">
            Retrouvez les images, vidéos, visuels et présentations (PDF, Word, PowerPoint) partagés avec Sora. Vous pouvez aussi demander directement à Sora dans la discussion de créer une présentation ou de modifier un lien public.
          </p>
        </div>

        <div>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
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
            className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>
              {isUploading ? 'Envoi en cours...' : 'Partager image ou vidéo'}
            </span>
          </button>
        </div>
      </div>

      {uploadError && (
        <p
          role="alert"
          className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-4 py-3"
        >
          {uploadError}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EFEFE9] rounded-lg w-fit">
        {(
          [
            { id: 'all', label: `Tout (${shares.length})` },
            { id: 'research', label: 'Recherches & Liens' },
            { id: 'presentation', label: 'Présentations' },
            { id: 'images', label: 'Images & Visuels' },
            { id: 'video', label: 'Vidéos' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filter === tab.id
                ? 'bg-white text-[#18181B] shadow-xs'
                : 'text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="py-12 px-6 text-center bg-white border border-[#E6E5DF] rounded-2xl">
          <p className="text-sm font-medium text-[#18181B]">
            Aucun élément partagé dans cette section
          </p>
          <p className="mt-1.5 text-sm text-[#71717A] max-w-md mx-auto">
            Joignez une image ou une vidéo depuis la conversation, ou demandez à Sora de vous préparer une présentation en PDF, Word et PowerPoint.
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
