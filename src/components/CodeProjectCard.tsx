import { useState } from 'react';
import {
  Archive,
  Code2,
  Download,
  ExternalLink,
  FileCode2,
  FolderGit2,
  Image as ImageIcon,
  Layers,
  Maximize2,
  X,
} from 'lucide-react';
import type { CodeProject, PrototypeScreen } from '../types/sora';
import {
  downloadProjectZip,
  downloadPrototypeAsPng,
  downloadPrototypeAsSvg,
  formatBytes,
  svgToDataUrl,
} from '../utils/projectExport';

interface PrototypeGalleryProps {
  screens: PrototypeScreen[];
  onOpenStudio?: () => void;
}

export function PrototypeGalleryCard({
  screens,
  onOpenStudio,
}: PrototypeGalleryProps) {
  const [zoomed, setZoomed] = useState<PrototypeScreen | null>(null);
  const [exportingId, setExportingId] = useState<string | null>(null);

  if (!screens || screens.length === 0) return null;

  const handleDownloadPng = async (screen: PrototypeScreen) => {
    setExportingId(screen.id);
    try {
      await downloadPrototypeAsPng(screen);
    } catch {
      downloadPrototypeAsSvg(screen);
    } finally {
      setExportingId(null);
    }
  };

  return (
    <div className="mt-3 rounded-2xl border border-[#E4E2DA] dark:border-[#262F35] bg-[#FAF9F6] dark:bg-[#12171A] p-3.5 sm:p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-[#0F766E]/10 dark:bg-[#2DD4BF]/15 text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
            <ImageIcon className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h4 className="text-xs sm:text-sm font-semibold text-[#18181B] dark:text-[#F5F4EF]">
              Prototypes visuels lisibles ({screens.length} écrans)
            </h4>
            <p className="text-[11px] text-[#6B6B73] dark:text-[#9CA3AF]">
              Cliquez sur une capture pour l’agrandir en plein écran ou la télécharger en PNG HD
            </p>
          </div>
        </div>
        {onOpenStudio && (
          <button
            type="button"
            onClick={onOpenStudio}
            className="text-xs font-medium px-3 py-1.5 rounded-lg bg-white dark:bg-[#1A2126] border border-[#DDDCD4] dark:border-[#2C353C] text-[#18181B] dark:text-[#F1F0EA] hover:border-[#0F766E] transition-colors cursor-pointer"
          >
            Ouvrir dans Studio Code
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {screens.map((screen) => (
          <div
            key={screen.id}
            className="rounded-xl overflow-hidden bg-white dark:bg-[#171D21] border border-[#E5E3DB] dark:border-[#262F35] flex flex-col"
          >
            <button
              type="button"
              onClick={() => setZoomed(screen)}
              className="group relative aspect-[16/10] w-full bg-[#F1F5F9] overflow-hidden cursor-pointer"
              title="Agrandir la capture"
            >
              <img
                src={svgToDataUrl(screen.svgContent)}
                alt={screen.title}
                className="w-full h-full object-contain transition-transform duration-200 group-hover:scale-[1.02]"
              />
              <span className="absolute top-2 right-2 px-2 py-1 rounded-lg bg-[#0F172A]/80 text-white text-[10px] font-medium inline-flex items-center gap-1 opacity-90 group-hover:opacity-100">
                <Maximize2 className="w-3 h-3" />
                Zoom
              </span>
            </button>
            <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[#18181B] dark:text-[#F5F4EF] line-clamp-1">
                  {screen.title}
                </p>
                <p className="text-[11px] text-[#6B6B73] dark:text-[#9CA3AF] line-clamp-2 mt-0.5">
                  {screen.subtitle || screen.viewportLabel}
                </p>
              </div>
              <div className="flex items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => void handleDownloadPng(screen)}
                  disabled={exportingId === screen.id}
                  className="flex-1 min-h-[32px] inline-flex items-center justify-center gap-1 px-2 py-1 text-[11px] font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  {exportingId === screen.id ? 'Export...' : 'PNG HD'}
                </button>
                <button
                  type="button"
                  onClick={() => downloadPrototypeAsSvg(screen)}
                  className="min-h-[32px] px-2.5 py-1 text-[11px] font-medium rounded-lg border border-[#DCDAD1] dark:border-[#2C353C] text-[#3F3F46] dark:text-[#D4D4D8] hover:border-[#0F766E] transition-colors cursor-pointer"
                >
                  SVG
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {zoomed && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          onClick={() => setZoomed(null)}
        >
          <div
            className="w-full max-w-6xl max-h-[92dvh] rounded-2xl bg-white dark:bg-[#141A1E] border border-[#2C353C] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[#E5E3DB] dark:border-[#252E34] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h5 className="text-sm font-semibold text-[#18181B] dark:text-[#F5F4EF] truncate">
                  {zoomed.title}
                </h5>
                <p className="text-xs text-[#6B6B73] dark:text-[#9CA3AF] truncate">
                  {zoomed.viewportLabel} · {zoomed.subtitle}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleDownloadPng(zoomed)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  PNG HD
                </button>
                <button
                  type="button"
                  onClick={() => downloadPrototypeAsSvg(zoomed)}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#DCDAD1] dark:border-[#2C353C] text-[#3F3F46] dark:text-[#D4D4D8] cursor-pointer"
                >
                  SVG
                </button>
                <button
                  type="button"
                  onClick={() => setZoomed(null)}
                  aria-label="Fermer l’aperçu"
                  className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#52525B] dark:text-[#A1A8B0] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-[#F1F5F9] p-3 sm:p-5 flex items-center justify-center">
              <img
                src={svgToDataUrl(zoomed.svgContent)}
                alt={zoomed.title}
                className="w-full max-w-[1200px] h-auto rounded-xl shadow-lg"
              />
            </div>
            {zoomed.annotations.length > 0 && (
              <div className="px-4 py-2.5 border-t border-[#E5E3DB] dark:border-[#252E34] bg-[#FAF9F6] dark:bg-[#101518] flex flex-wrap gap-2">
                {zoomed.annotations.map((note, idx) => (
                  <span
                    key={idx}
                    className="text-xs text-[#3F3F46] dark:text-[#D4D4D8] bg-white dark:bg-[#192025] border border-[#E5E3DB] dark:border-[#2A333A] rounded-lg px-2.5 py-1"
                  >
                    {idx + 1}. {note}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface CodeProjectCardProps {
  project: CodeProject;
  onOpenInStudio: (project: CodeProject, initialTab?: 'prototype' | 'code' | 'deploy') => void;
}

export function CodeProjectCard({
  project,
  onOpenInStudio,
}: CodeProjectCardProps) {
  const [downloading, setDownloading] = useState(false);
  const [downloadErr, setDownloadErr] = useState<string | null>(null);

  const handleZip = async () => {
    setDownloadErr(null);
    setDownloading(true);
    try {
      await downloadProjectZip(project.id, project.slug);
    } catch (err) {
      setDownloadErr(
        err instanceof Error ? err.message : 'Erreur lors du téléchargement ZIP.'
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="mt-3 rounded-2xl border border-[#D8D6CC] dark:border-[#273138] bg-white dark:bg-[#141A1E] p-4 shadow-[0_6px_20px_rgba(24,24,27,0.05)] space-y-3.5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-xl bg-[#0F766E] text-white flex items-center justify-center shrink-0 mt-0.5">
            <Code2 className="w-4.5 h-4.5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-sm sm:text-[15px] font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                {project.name}
              </h4>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[#0F766E]/10 dark:bg-[#2DD4BF]/15 text-[#0F766E] dark:text-[#2DD4BF]">
                {project.primaryLanguage} · {project.framework}
              </span>
            </div>
            <p className="text-xs text-[#52525B] dark:text-[#A1A8B0] mt-0.5 leading-relaxed">
              {project.description}
            </p>
            {project.clonedFrom && (
              <p className="text-[11px] font-mono text-[#0F766E] dark:text-[#2DD4BF] mt-0.5 truncate max-w-md">
                Cloné depuis : {project.clonedFrom.sourcePath}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-[#6B6B73] dark:text-[#9CA3AF] shrink-0">
          <span className="inline-flex items-center gap-1">
            <FileCode2 className="w-3.5 h-3.5" />
            {project.totalFiles} fichiers
          </span>
          <span>·</span>
          <span>{formatBytes(project.totalBytes)}</span>
        </div>
      </div>

      {/* File preview strip */}
      <div className="flex flex-wrap gap-1.5">
        {project.files.slice(0, 8).map((f) => (
          <span
            key={f.path}
            className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-[#F6F6F3] dark:bg-[#1C2328] border border-[#E5E3DB] dark:border-[#2A333A] text-[#3F3F46] dark:text-[#D4D4D8]"
          >
            {f.path}
          </span>
        ))}
        {project.files.length > 8 && (
          <span className="text-[11px] px-2 py-0.5 rounded-md text-[#6B6B73] dark:text-[#9CA3AF]">
            +{project.files.length - 8} autres fichiers
          </span>
        )}
      </div>

      {/* Prototypes attached to this project */}
      {project.prototypes && project.prototypes.length > 0 && (
        <PrototypeGalleryCard screens={project.prototypes} />
      )}

      {downloadErr && (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400">
          {downloadErr}
        </p>
      )}

      {/* Action buttons */}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => void handleZip()}
          disabled={downloading}
          className="min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-60 transition-colors cursor-pointer"
        >
          <Archive className="w-4 h-4" />
          {downloading ? 'Création du ZIP...' : 'Télécharger le dossier complet (.zip)'}
        </button>

        <button
          type="button"
          onClick={() => onOpenInStudio(project, 'code')}
          className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl border border-[#DCDAD1] dark:border-[#2C353C] bg-[#FAF9F6] dark:bg-[#1A2126] text-[#18181B] dark:text-[#F1F0EA] hover:border-[#0F766E] transition-colors cursor-pointer"
        >
          <Layers className="w-3.5 h-3.5" />
          Inspecter &amp; éditer le code
        </button>

        <button
          type="button"
          onClick={() => onOpenInStudio(project, 'deploy')}
          className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl border border-[#DCDAD1] dark:border-[#2C353C] bg-white dark:bg-[#171D21] text-[#18181B] dark:text-[#F1F0EA] hover:border-[#0F766E] transition-colors cursor-pointer"
        >
          <FolderGit2 className="w-3.5 h-3.5" />
          Déployer sur GitHub
        </button>

        {project.githubDeployment && (
          <a
            href={project.githubDeployment.repoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF] hover:underline"
          >
            <span>{project.githubDeployment.owner}/{project.githubDeployment.repoName}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>
    </div>
  );
}
