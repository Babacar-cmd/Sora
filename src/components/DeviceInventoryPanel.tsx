import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Code2,
  Database,
  Download,
  Eye,
  File,
  FileText,
  Film,
  FolderOpen,
  HardDrive,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Monitor,
  Search,
  Trash2,
  Upload,
  X,
  AlertCircle,
} from 'lucide-react';
import type {
  DeviceEnvironmentSummary,
  DeviceFileCategory,
  DeviceInventoryEntry,
  DeviceInventoryPrompt,
  DeviceInventorySnapshot,
} from '../types/sora';
import {
  DEVICE_CATEGORY_LABELS,
  buildDeviceInventoryFromFiles,
  clearLocalDeviceFiles,
  collectDeviceEnvironment,
  downloadSelectedDeviceFilesAsZip,
  formatBytesFr,
  getLocalDeviceFiles,
  pickDeviceDirectoryInventory,
  readLocalDeviceFilePreview,
  supportsNativeDirectoryPicker,
  type LocalFilePreviewResult,
} from '../utils/deviceInventory';

function CategoryIcon({ category }: { category: DeviceFileCategory }) {
  const cls = 'w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0';
  switch (category) {
    case 'document':
      return <FileText className={cls} />;
    case 'image':
      return <ImageIcon className={cls} />;
    case 'media':
      return <Film className={cls} />;
    case 'code':
      return <Code2 className={cls} />;
    case 'data':
      return <Database className={cls} />;
    case 'archive':
      return <Archive className={cls} />;
    default:
      return <File className={cls} />;
  }
}

function formatDateFr(ts?: number): string {
  if (!ts || !Number.isFinite(ts) || ts <= 0) return '—';
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '—';
  }
}

export interface DeviceInventoryPanelProps {
  snapshot: DeviceInventorySnapshot | null;
  onSnapshotChange: (next: DeviceInventorySnapshot | null) => void;
  onSendFilesToSora?: (files: File[], promptHint?: string) => Promise<void> | void;
  initialQuery?: string;
  initialCategory?: DeviceFileCategory;
  compact?: boolean;
}

export function DeviceInventoryPanel({
  snapshot,
  onSnapshotChange,
  onSendFilesToSora,
  initialQuery = '',
  initialCategory,
  compact = false,
}: DeviceInventoryPanelProps) {
  const dirInputRef = useRef<HTMLInputElement | null>(null);
  const filesInputRef = useRef<HTMLInputElement | null>(null);

  const [env, setEnv] = useState<DeviceEnvironmentSummary | null>(null);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [categoryFilter, setCategoryFilter] = useState<'all' | DeviceFileCategory>(
    initialCategory ?? 'all'
  );
  const [extensionFilter, setExtensionFilter] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'largest' | 'name'>('recent');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [exportingZip, setExportingZip] = useState(false);
  const [sendingToSora, setSendingToSora] = useState(false);
  const [preview, setPreview] = useState<LocalFilePreviewResult | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  useEffect(() => {
    let active = true;
    collectDeviceEnvironment()
      .then((info) => {
        if (active) setEnv(info);
      })
      .catch(() => {
        // ignore env read error
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (preview?.objectUrl) {
        URL.revokeObjectURL(preview.objectUrl);
      }
    };
  }, [preview]);

  const closePreview = () => {
    if (preview?.objectUrl) {
      URL.revokeObjectURL(preview.objectUrl);
    }
    setPreview(null);
  };

  const handlePickDirectory = async () => {
    setError(null);
    setStatusMsg(null);
    if (supportsNativeDirectoryPicker()) {
      setScanning(true);
      try {
        const result = await pickDeviceDirectoryInventory();
        if (result) {
          onSnapshotChange(result);
          setSelectedIds(new Set());
          setStatusMsg(
            `${result.totalFiles.toLocaleString('fr-FR')} élément(s) inventorié(s) localement dans « ${result.rootLabel} ». Rien n’a été envoyé au serveur.`
          );
        }
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        // Fall through to webkitdirectory input fallback
        dirInputRef.current?.click();
      } finally {
        setScanning(false);
      }
      return;
    }
    dirInputRef.current?.click();
  };

  const handleFallbackDirectorySelected = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    setStatusMsg(null);
    setScanning(true);
    try {
      const pairs = Array.from(fileList).map((file) => ({
        file,
        relativePath:
          (file as File & { webkitRelativePath?: string }).webkitRelativePath ||
          file.name,
      }));
      const firstPath = pairs[0]?.relativePath || '';
      const rootLabel = firstPath.includes('/')
        ? firstPath.split('/')[0]
        : 'Dossier sélectionné';
      const result = buildDeviceInventoryFromFiles(pairs, {
        rootLabel,
        sourceMethod: 'webkitdirectory',
      });
      onSnapshotChange(result);
      setSelectedIds(new Set());
      setStatusMsg(
        `${result.totalFiles.toLocaleString('fr-FR')} élément(s) inventorié(s) localement. Rien n’a été envoyé au serveur.`
      );
    } catch {
      setError('Impossible de lire les fichiers du dossier sélectionné.');
    } finally {
      setScanning(false);
      if (dirInputRef.current) dirInputRef.current.value = '';
    }
  };

  const handleFilesSelected = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    setStatusMsg(null);
    const pairs = Array.from(fileList).map((file) => ({
      file,
      relativePath: file.name,
    }));
    const result = buildDeviceInventoryFromFiles(pairs, {
      rootLabel:
        pairs.length === 1
          ? pairs[0].file.name
          : `${pairs.length} fichiers sélectionnés`,
      sourceMethod: 'file_picker',
    });
    onSnapshotChange(result);
    setSelectedIds(new Set());
    setStatusMsg(
      `${result.totalFiles} fichier(s) inventorié(s) localement. Rien n’a été envoyé au serveur.`
    );
    if (filesInputRef.current) filesInputRef.current.value = '';
  };

  const handleClearInventory = () => {
    clearLocalDeviceFiles();
    onSnapshotChange(null);
    setSelectedIds(new Set());
    setStatusMsg(null);
    setError(null);
    closePreview();
  };

  const availableExtensions = useMemo(() => {
    if (!snapshot) return [];
    const set = new Set<string>();
    for (const e of snapshot.entries) {
      if (e.extension) set.add(e.extension);
    }
    return Array.from(set).sort().slice(0, 40);
  }, [snapshot]);

  const filteredEntries = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    const ext = extensionFilter.trim().toLowerCase().replace(/^\./, '');
    const list = snapshot.entries.filter((e) => {
      if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
      if (ext && e.extension !== ext) return false;
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        e.relativePath.toLowerCase().includes(q) ||
        e.extension.toLowerCase().includes(q)
      );
    });
    if (sortBy === 'largest') {
      list.sort((a, b) => b.sizeBytes - a.sizeBytes);
    } else if (sortBy === 'name') {
      list.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    } else {
      list.sort((a, b) => b.lastModified - a.lastModified);
    }
    return list;
  }, [snapshot, searchQuery, categoryFilter, extensionFilter, sortBy]);

  const toggleEntry = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleOpenPreview = async (entry: DeviceInventoryEntry) => {
    setError(null);
    closePreview();
    setPreviewLoading(true);
    try {
      const res = await readLocalDeviceFilePreview(entry);
      setPreview(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible d’ouvrir l’aperçu local de ce fichier.'
      );
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleExportSelectedZip = async () => {
    if (!snapshot || selectedIds.size === 0) return;
    setError(null);
    setStatusMsg(null);
    setExportingZip(true);
    try {
      const selectedEntries = snapshot.entries.filter((e) => selectedIds.has(e.id));
      const { fileCount, totalBytes } = await downloadSelectedDeviceFilesAsZip(
        selectedEntries,
        snapshot.rootLabel
      );
      setStatusMsg(
        `Archive ZIP créée localement : ${fileCount} fichier(s) (${formatBytesFr(totalBytes)}).`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de créer l’archive ZIP locale.'
      );
    } finally {
      setExportingZip(false);
    }
  };

  const handleSendSelectedToSora = async () => {
    if (!snapshot || !onSendFilesToSora || selectedIds.size === 0) return;
    setError(null);
    setSendingToSora(true);
    try {
      const ids = Array.from(selectedIds).slice(0, 4);
      const files = getLocalDeviceFiles(ids);
      if (files.length === 0) {
        setError(
          'Les fichiers sélectionnés ne sont plus en mémoire. Resélectionnez le dossier.'
        );
        return;
      }
      const names = files.map((f) => f.name).join(', ');
      await onSendFilesToSora(
        files,
        `Voici les données précises que j’ai récupérées depuis mon appareil (${names}). Peux-tu les analyser ?`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible d’envoyer ces fichiers à Sora.'
      );
    } finally {
      setSendingToSora(false);
    }
  };

  const categoriesSummary = useMemo(() => {
    if (!snapshot) return [];
    return (Object.keys(DEVICE_CATEGORY_LABELS) as DeviceFileCategory[])
      .map((cat) => ({
        cat,
        label: DEVICE_CATEGORY_LABELS[cat],
        count: snapshot.categoryCounts[cat] || 0,
        bytes: snapshot.categoryBytes[cat] || 0,
      }))
      .filter((c) => c.count > 0)
      .sort((a, b) => b.bytes - a.bytes);
  }, [snapshot]);

  return (
    <div className="space-y-5">
      <input
        ref={dirInputRef}
        type="file"
        multiple
        webkitdirectory=""
        className="hidden"
        onChange={(e) => handleFallbackDirectorySelected(e.target.files)}
      />
      <input
        ref={filesInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => handleFilesSelected(e.target.files)}
      />

      {/* Header & Picker Actions */}
      <div className="p-5 sm:p-6 bg-white dark:bg-[#151A1E] border border-[#E6E5DF] dark:border-[#252D33] rounded-2xl space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-[#0F766E] dark:text-[#2DD4BF]">
            <HardDrive className="w-3.5 h-3.5 shrink-0" />
            <span>Inventaire local de l’appareil</span>
          </div>
          <h3 className="text-base font-semibold text-[#18181B] dark:text-[#F5F4EF]">
            Inventorier vos dossiers et récupérer des fichiers précis
          </h3>
          <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
            Par sécurité, votre navigateur ne permet jamais à une application web de parcourir tout l’appareil sans votre accord. Choisissez un dossier (Documents, Bureau, Téléchargements, projet…) ou des fichiers précis : l’inventaire reste <strong>100 % local</strong> et rien n’est transmis à Sora tant que vous ne sélectionnez pas explicitement les éléments à récupérer.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handlePickDirectory()}
            disabled={scanning}
            className="min-h-[42px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#2DD4BF] dark:text-[#0E1113] dark:hover:bg-[#14B8A6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {scanning ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FolderOpen className="w-4 h-4" />
            )}
            <span>
              {scanning ? 'Inventaire local…' : 'Choisir un dossier'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => filesInputRef.current?.click()}
            disabled={scanning}
            className="min-h-[42px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium text-[#18181B] dark:text-[#F1F0EA] bg-[#F6F6F3] dark:bg-[#1C2328] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg hover:bg-[#EFEFE9] dark:hover:bg-[#242D33] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <Upload className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
            <span>Sélectionner des fichiers</span>
          </button>

          {snapshot && (
            <button
              type="button"
              onClick={handleClearInventory}
              className="min-h-[42px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#B91C1C] dark:text-[#FCA5A5] border border-[#FECACA] dark:border-[#7F1D1D] rounded-lg hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Effacer l’inventaire</span>
            </button>
          )}
        </div>

        {statusMsg && (
          <p className="text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF]">
            {statusMsg}
          </p>
        )}

        {error && (
          <p
            role="alert"
            className="flex items-start gap-1.5 text-xs text-[#B91C1C] dark:text-[#FCA5A5]"
          >
            <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            <span>{error}</span>
          </p>
        )}
      </div>

      {/* Device Environment Summary */}
      {!compact && env && (
        <div className="p-4 sm:p-5 bg-white dark:bg-[#151A1E] border border-[#E6E5DF] dark:border-[#252D33] rounded-xl space-y-3">
          <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-wide text-[#71717A] dark:text-[#9CA3AF]">
            <Monitor className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
            <span>Environnement détecté sur cet appareil</span>
          </div>
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <dt className="text-[11px] text-[#71717A] dark:text-[#9CA3AF]">Système &amp; navigateur</dt>
              <dd className="mt-0.5 font-medium text-[#18181B] dark:text-[#F5F4EF]">
                {env.platformLabel} · {env.browserLabel}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-[#71717A] dark:text-[#9CA3AF]">Écran</dt>
              <dd className="mt-0.5 font-medium text-[#18181B] dark:text-[#F5F4EF] tabular-nums">
                {env.screenResolution} ({env.devicePixelRatio}x)
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-[#71717A] dark:text-[#9CA3AF]">Ressources exposées</dt>
              <dd className="mt-0.5 font-medium text-[#18181B] dark:text-[#F5F4EF] tabular-nums">
                {env.cpuCores ? `${env.cpuCores} cœurs` : '—'}
                {env.memoryGb ? ` · ~${env.memoryGb} Go RAM` : ''}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-[#71717A] dark:text-[#9CA3AF]">Fuseau &amp; réseau</dt>
              <dd className="mt-0.5 font-medium text-[#18181B] dark:text-[#F5F4EF]">
                {env.timezone} · {env.online ? 'En ligne' : 'Hors ligne'}
              </dd>
            </div>
            {typeof env.storageQuotaBytes === 'number' && (
              <div>
                <dt className="text-[11px] text-[#71717A] dark:text-[#9CA3AF]">Stockage navigateur (app)</dt>
                <dd className="mt-0.5 font-medium text-[#18181B] dark:text-[#F5F4EF] tabular-nums">
                  {formatBytesFr(env.storageUsageBytes ?? 0)} / {formatBytesFr(env.storageQuotaBytes)}
                </dd>
              </div>
            )}
            {typeof env.batteryLevelPct === 'number' && (
              <div>
                <dt className="text-[11px] text-[#71717A] dark:text-[#9CA3AF]">Batterie</dt>
                <dd className="mt-0.5 font-medium text-[#18181B] dark:text-[#F5F4EF] tabular-nums">
                  {env.batteryLevelPct}%{env.batteryCharging ? ' (en charge)' : ''}
                </dd>
              </div>
            )}
          </dl>
        </div>
      )}

      {/* Inventory Results */}
      {snapshot ? (
        <section className="bg-white dark:bg-[#151A1E] border border-[#E6E5DF] dark:border-[#252D33] rounded-xl overflow-hidden">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#EFEFE9] dark:divide-[#222A30] border-b border-[#EFEFE9] dark:border-[#222A30] bg-[#FAF9F6] dark:bg-[#121619]">
            <div className="px-4 py-3">
              <p className="text-[11px] uppercase tracking-wide text-[#71717A] dark:text-[#9CA3AF]">
                Fichiers
              </p>
              <p className="mt-0.5 text-lg font-semibold text-[#18181B] dark:text-[#F5F4EF] tabular-nums">
                {snapshot.totalFiles.toLocaleString('fr-FR')}
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="text-[11px] uppercase tracking-wide text-[#71717A] dark:text-[#9CA3AF]">
                Dossiers
              </p>
              <p className="mt-0.5 text-lg font-semibold text-[#18181B] dark:text-[#F5F4EF] tabular-nums">
                {snapshot.totalFolders.toLocaleString('fr-FR')}
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="text-[11px] uppercase tracking-wide text-[#71717A] dark:text-[#9CA3AF]">
                Taille totale
              </p>
              <p className="mt-0.5 text-lg font-semibold text-[#18181B] dark:text-[#F5F4EF] tabular-nums">
                {formatBytesFr(snapshot.totalBytes)}
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="text-[11px] uppercase tracking-wide text-[#71717A] dark:text-[#9CA3AF]">
                Catégories
              </p>
              <p className="mt-0.5 text-lg font-semibold text-[#18181B] dark:text-[#F5F4EF] tabular-nums">
                {categoriesSummary.length}
              </p>
            </div>
          </div>

          {/* Category breakdown */}
          {categoriesSummary.length > 0 && (
            <div className="px-4 sm:px-5 py-3.5 border-b border-[#EFEFE9] dark:border-[#222A30] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[#18181B] dark:text-[#F5F4EF]">
                  Source : {snapshot.rootLabel}
                </span>
                {snapshot.truncatedCount > 0 && (
                  <span className="text-[#B45309] dark:text-[#FCD34D] tabular-nums">
                    +{snapshot.truncatedCount} fichiers non indexés (limite 2 500)
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {categoriesSummary.map((c) => {
                  const pct =
                    snapshot.totalBytes > 0
                      ? Math.max(2, Math.round((c.bytes / snapshot.totalBytes) * 100))
                      : 0;
                  return (
                    <div key={c.cat} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                        <span className="inline-flex items-center gap-1.5">
                          <CategoryIcon category={c.cat} />
                          <span>{c.label}</span>
                        </span>
                        <span className="tabular-nums">
                          {c.count} · {formatBytesFr(c.bytes)}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#EFEFE9] dark:bg-[#222A30] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#0F766E] dark:bg-[#2DD4BF]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Filter & Selective Retrieval Toolbar */}
          <div className="p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher un fichier, chemin ou mot-clé…"
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#FAF9F6] dark:bg-[#0E1113] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg text-[#18181B] dark:text-[#F5F4EF] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
                />
              </div>
              {availableExtensions.length > 0 && (
                <select
                  value={extensionFilter}
                  onChange={(e) => setExtensionFilter(e.target.value)}
                  aria-label="Filtrer par extension"
                  className="px-2.5 py-1.5 text-xs bg-[#FAF9F6] dark:bg-[#0E1113] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg text-[#18181B] dark:text-[#F5F4EF]"
                >
                  <option value="">Toutes extensions</option>
                  {availableExtensions.map((ext) => (
                    <option key={ext} value={ext}>
                      .{ext}
                    </option>
                  ))}
                </select>
              )}
              <select
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as 'recent' | 'largest' | 'name')
                }
                aria-label="Trier les fichiers"
                className="px-2.5 py-1.5 text-xs bg-[#FAF9F6] dark:bg-[#0E1113] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg text-[#18181B] dark:text-[#F5F4EF]"
              >
                <option value="recent">Plus récents</option>
                <option value="largest">Plus volumineux</option>
                <option value="name">Nom (A–Z)</option>
              </select>
            </div>

            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`px-2.5 py-1 text-xs rounded-lg border whitespace-nowrap shrink-0 cursor-pointer ${
                  categoryFilter === 'all'
                    ? 'bg-[#0F766E] border-[#0F766E] text-white dark:bg-[#2DD4BF] dark:border-[#2DD4BF] dark:text-[#0E1113] font-medium'
                    : 'border-[#DCDCD5] dark:border-[#2C353C] text-[#52525B] dark:text-[#9CA3AF]'
                }`}
              >
                Tout ({snapshot.entries.length})
              </button>
              {categoriesSummary.map((c) => (
                <button
                  key={c.cat}
                  type="button"
                  onClick={() => setCategoryFilter(c.cat)}
                  className={`px-2.5 py-1 text-xs rounded-lg border whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
                    categoryFilter === c.cat
                      ? 'bg-[#0F766E] border-[#0F766E] text-white dark:bg-[#2DD4BF] dark:border-[#2DD4BF] dark:text-[#0E1113] font-medium'
                      : 'border-[#DCDCD5] dark:border-[#2C353C] text-[#52525B] dark:text-[#9CA3AF]'
                  }`}
                >
                  {c.label} ({c.count})
                </button>
              ))}
            </div>

            {/* Action bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[#71717A] dark:text-[#9CA3AF] tabular-nums">
                  {filteredEntries.length} affiché(s) · {selectedIds.size} sélectionné(s)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next = new Set(selectedIds);
                    for (const e of filteredEntries.slice(0, 100)) next.add(e.id);
                    setSelectedIds(next);
                  }}
                  className="px-2 py-1 rounded border border-[#DCDCD5] dark:border-[#2C353C] text-[#18181B] dark:text-[#E5E7EB] hover:bg-[#F6F6F3] dark:hover:bg-[#1C2328] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Cocher visibles
                </button>
                {selectedIds.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set())}
                    className="px-2 py-1 rounded border border-[#DCDCD5] dark:border-[#2C353C] text-[#52525B] dark:text-[#9CA3AF] hover:bg-[#F6F6F3] dark:hover:bg-[#1C2328] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Vider
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleExportSelectedZip()}
                  disabled={selectedIds.size === 0 || exportingZip}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#18181B] dark:text-[#F1F0EA] bg-[#F6F6F3] dark:bg-[#1C2328] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg hover:bg-[#EFEFE9] dark:hover:bg-[#242D33] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {exportingZip ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                  )}
                  <span className="tabular-nums">ZIP local ({selectedIds.size})</span>
                </button>

                {onSendFilesToSora && (
                  <button
                    type="button"
                    onClick={() => void handleSendSelectedToSora()}
                    disabled={selectedIds.size === 0 || sendingToSora}
                    title="Envoie uniquement les 4 premiers fichiers cochés à Sora"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#2DD4BF] dark:text-[#0E1113] dark:hover:bg-[#14B8A6] rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {sendingToSora ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <MessageSquare className="w-3.5 h-3.5" />
                    )}
                    <span className="tabular-nums">
                      Envoyer à Sora ({Math.min(4, selectedIds.size)})
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Entries List */}
            <div className={`${compact ? 'max-h-60' : 'max-h-96'} overflow-y-auto border border-[#EFEFE9] dark:border-[#222A30] rounded-lg divide-y divide-[#EFEFE9] dark:divide-[#222A30]`}>
              {filteredEntries.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-[#71717A] dark:text-[#9CA3AF]">
                  Aucun fichier ne correspond à votre recherche.
                </div>
              ) : (
                filteredEntries.slice(0, 200).map((entry) => {
                  const checked = selectedIds.has(entry.id);
                  return (
                    <div
                      key={entry.id}
                      className={`flex items-center gap-2.5 px-3 py-2 text-xs transition-colors ${
                        checked
                          ? 'bg-[#F0FDFA]/70 dark:bg-[#0F766E]/10'
                          : 'hover:bg-[#FAF9F6] dark:hover:bg-[#192026]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleEntry(entry.id)}
                        className="rounded border-[#CBD5E1] text-[#0F766E] focus:ring-[#0F766E] cursor-pointer"
                      />
                      <CategoryIcon category={entry.category} />
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-[#18181B] dark:text-[#F5F4EF] truncate">
                          {entry.name}
                        </p>
                        <p className="text-[11px] font-mono text-[#71717A] dark:text-[#9CA3AF] truncate">
                          {entry.relativePath}
                        </p>
                      </div>
                      <span className="hidden sm:inline text-[11px] text-[#71717A] dark:text-[#9CA3AF] tabular-nums whitespace-nowrap shrink-0">
                        {formatDateFr(entry.lastModified)}
                      </span>
                      <span className="text-[11px] text-[#52525B] dark:text-[#CBD5E1] tabular-nums whitespace-nowrap shrink-0">
                        {formatBytesFr(entry.sizeBytes)}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleOpenPreview(entry)}
                        title="Aperçu local sécurisé"
                        className="p-1.5 rounded hover:bg-[#EFEFE9] dark:hover:bg-[#242D33] text-[#0F766E] dark:text-[#2DD4BF] shrink-0 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
              {filteredEntries.length > 200 && (
                <div className="px-4 py-2 text-center text-[11px] text-[#71717A] dark:text-[#9CA3AF] bg-[#FAF9F6] dark:bg-[#121619]">
                  Affichage des 200 premiers résultats. Affinez la recherche pour cibler un fichier précis.
                </div>
              )}
            </div>
          </div>
        </section>
      ) : (
        !compact && (
          <div className="py-12 text-center border border-dashed border-[#DCDCD5] dark:border-[#2A3339] rounded-xl text-sm text-[#71717A] dark:text-[#9CA3AF]">
            Aucun dossier inventorié pour le moment. Cliquez sur <strong>Choisir un dossier</strong> ou <strong>Sélectionner des fichiers</strong> ci-dessus.
          </div>
        )
      )}

      {/* Safe Local Preview Drawer */}
      {(previewLoading || preview) && (
        <div className="p-4 sm:p-5 bg-white dark:bg-[#151A1E] border border-[#0F766E]/40 dark:border-[#2DD4BF]/40 rounded-xl space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EFEFE9] dark:border-[#222A30]">
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-wide text-[#0F766E] dark:text-[#2DD4BF] font-medium">
                Aperçu local (lecture seule)
              </p>
              <h4 className="text-sm font-semibold text-[#18181B] dark:text-[#F5F4EF] truncate">
                {preview?.name || 'Chargement…'}
              </h4>
            </div>
            <button
              type="button"
              onClick={closePreview}
              aria-label="Fermer l’aperçu"
              className="p-1.5 rounded-lg hover:bg-[#F6F6F3] dark:hover:bg-[#1C2328] text-[#52525B] dark:text-[#9CA3AF] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {previewLoading && (
            <div className="py-6 flex items-center justify-center gap-2 text-xs text-[#71717A]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Lecture locale…</span>
            </div>
          )}
          {preview?.kind === 'text' && (
            <div className="space-y-1.5">
              <pre className="max-h-72 overflow-auto p-3 rounded-lg bg-[#FAF9F6] dark:bg-[#0E1113] border border-[#EFEFE9] dark:border-[#222A30] text-xs font-mono text-[#18181B] dark:text-[#E5E7EB] whitespace-pre-wrap break-words">
                {preview.textContent}
              </pre>
              {preview.truncated && (
                <p className="text-[11px] text-[#71717A] dark:text-[#9CA3AF]">
                  Aperçu limité aux 250 premiers Ko. Utilisez « Envoyer à Sora » pour analyser le document complet.
                </p>
              )}
            </div>
          )}
          {preview?.kind === 'image' && preview.objectUrl && (
            <div className="flex justify-center bg-[#FAF9F6] dark:bg-[#0E1113] rounded-lg p-3 border border-[#EFEFE9] dark:border-[#222A30]">
              <img
                src={preview.objectUrl}
                alt={preview.name}
                className="max-h-72 rounded object-contain"
              />
            </div>
          )}
          {preview?.kind === 'binary' && (
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
              Ce format binaire ({preview.mimeType} · {formatBytesFr(preview.sizeBytes)}) ne dispose pas d’aperçu texte direct. Cochez-le et cliquez sur <strong>Envoyer à Sora</strong> pour qu’elle en extraie le contenu ou sur <strong>ZIP local</strong> pour l’archiver.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export interface DeviceInventoryChatCardProps {
  prompt: DeviceInventoryPrompt;
  snapshot: DeviceInventorySnapshot | null;
  onSnapshotChange: (next: DeviceInventorySnapshot | null) => void;
  onSendFilesToSora?: (files: File[], promptHint?: string) => Promise<void> | void;
}

export function DeviceInventoryChatCard({
  prompt,
  snapshot,
  onSnapshotChange,
  onSendFilesToSora,
}: DeviceInventoryChatCardProps) {
  return (
    <div className="mt-4">
      <DeviceInventoryPanel
        snapshot={snapshot}
        onSnapshotChange={onSnapshotChange}
        onSendFilesToSora={onSendFilesToSora}
        initialQuery={prompt.suggestedQuery || ''}
        initialCategory={prompt.suggestedCategory}
        compact
      />
    </div>
  );
}
