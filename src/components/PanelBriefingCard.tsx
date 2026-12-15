import { useState } from 'react';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Film,
  Globe,
  Layers,
  MessageSquare,
  Mic,
  Presentation,
  Scale,
  Users,
} from 'lucide-react';
import type { PanelBriefing, PanelResourceItem } from '../types/sora';

interface PanelBriefingCardProps {
  panel: PanelBriefing;
  onSelectDebateQuestion?: (question: string) => void;
}

function isSafeHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function getResourceKindMeta(kind: PanelResourceItem['kind']): {
  label: string;
  Icon: typeof Globe;
} {
  switch (kind) {
    case 'reference':
      return { label: 'Référence', Icon: BookOpen };
    case 'video':
      return { label: 'Vidéo', Icon: Film };
    case 'document':
      return { label: 'Document', Icon: FileText };
    default:
      return { label: 'Article / Rapport', Icon: Globe };
  }
}

export function PanelBriefingCard({
  panel,
  onSelectDebateQuestion,
}: PanelBriefingCardProps) {
  const [selectedPanelistId, setSelectedPanelistId] = useState<string>(
    panel.panelists[0]?.id ?? 'all'
  );
  const [showAllPanelists, setShowAllPanelists] = useState(false);

  const safeResources = (panel.resources ?? []).filter((res) =>
    isSafeHttpsUrl(res.url)
  );
  const visiblePanelists = showAllPanelists
    ? panel.panelists
    : panel.panelists.filter((p) => p.id === selectedPanelistId).length > 0
    ? panel.panelists.filter((p) => p.id === selectedPanelistId)
    : panel.panelists.slice(0, 1);

  const dossier = panel.dossierShare;

  return (
    <section
      aria-label={`Panel thématique : ${panel.topic}`}
      className="mt-4 rounded-2xl border border-[#E2E1D8] dark:border-[#263038] bg-[#FAF9F6] dark:bg-[#13191D] overflow-hidden"
    >
      {/* Editorial Conference Header */}
      <div className="px-4 sm:px-5 pt-4 sm:pt-5 pb-4 border-b border-[#E6E5DF] dark:border-[#222B32] bg-white dark:bg-[#171E23]">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-[#0F766E] dark:text-[#2DD4BF]">
          <span className="inline-flex items-center gap-1.5 uppercase tracking-wider">
            <Mic className="w-3.5 h-3.5 shrink-0" />
            <span>Panel thématique · Ressources palpables</span>
          </span>
          <div className="flex flex-wrap items-center gap-2 text-[#71717A] dark:text-[#9CA3AF]">
            {panel.dateLabel && (
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3 h-3 shrink-0" />
                <span>{panel.dateLabel}</span>
              </span>
            )}
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {panel.panelists.length} angles · {safeResources.length} ressource
              {safeResources.length > 1 ? 's' : ''}
            </span>
          </div>
        </div>

        <h3 className="mt-2 font-serif text-lg sm:text-xl font-semibold text-[#18181B] dark:text-[#F5F4EF] leading-snug break-words">
          {panel.topic}
        </h3>
        {panel.subtitle && (
          <p className="mt-1 text-xs sm:text-sm text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
            {panel.subtitle}
          </p>
        )}

        {/* Problématique centrale */}
        <div className="mt-3.5 rounded-xl bg-[#F2F7F6] dark:bg-[#142322] border border-[#0F766E]/20 dark:border-[#2DD4BF]/25 px-3.5 py-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#0F766E] dark:text-[#2DD4BF]">
            Problématique directrice
          </p>
          <p className="mt-1 text-xs sm:text-sm font-medium text-[#18181B] dark:text-[#F1F0EA] leading-relaxed">
            {panel.problematic}
          </p>
        </div>

        {panel.contextSummary && (
          <p className="mt-3 text-xs sm:text-[13px] text-[#3F3F46] dark:text-[#CBD5E1] leading-relaxed">
            {panel.contextSummary}
          </p>
        )}
      </div>

      {/* Interventions des panélistes */}
      {panel.panelists.length > 0 && (
        <div className="px-3.5 sm:px-5 py-4 border-b border-[#E6E5DF] dark:border-[#222B32] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#18181B] dark:text-[#F1F0EA]">
              <Users className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
              <span>Interventions du panel</span>
            </div>
            {panel.panelists.length > 1 && (
              <button
                type="button"
                onClick={() => setShowAllPanelists((prev) => !prev)}
                className="min-h-[36px] sm:min-h-0 px-2 -mx-2 sm:px-0 sm:mx-0 text-[11px] font-medium text-[#0F766E] dark:text-[#2DD4BF] hover:underline cursor-pointer"
              >
                {showAllPanelists ? 'Vue par onglet' : 'Tout afficher'}
              </button>
            )}
          </div>

          {!showAllPanelists && panel.panelists.length > 1 && (
            <div
              role="tablist"
              aria-label="Angles du panel"
              className="flex sm:flex-wrap gap-1.5 overflow-x-auto no-scrollbar pb-0.5 max-w-full"
            >
              {panel.panelists.map((p, idx) => {
                const isSelected = p.id === selectedPanelistId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setSelectedPanelistId(p.id)}
                    className={`min-h-[42px] sm:min-h-0 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer text-left whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-[#0F766E] text-white border-[#0F766E] dark:bg-[#0F766E] dark:border-[#14B8A6]/40'
                        : 'bg-white dark:bg-[#182026] text-[#3F3F46] dark:text-[#CBD5E1] border-[#E2E1D8] dark:border-[#28323A] hover:border-[#0F766E]/45 dark:hover:border-[#2DD4BF]/45'
                    }`}
                  >
                    <span className="opacity-75 mr-1">{idx + 1}.</span>
                    <span>{p.role}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="space-y-3">
            {visiblePanelists.map((p, index) => (
              <article
                key={p.id}
                className="rounded-xl bg-white dark:bg-[#171E23] border border-[#E6E5DF] dark:border-[#252E35] p-3.5 sm:p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[#0F766E] dark:text-[#2DD4BF]">
                    {showAllPanelists ? `Intervention ${index + 1} · ` : ''}
                    {p.role}
                  </span>
                </div>

                <h4 className="text-sm sm:text-[15px] font-semibold text-[#18181B] dark:text-[#F5F4EF] leading-snug">
                  {p.title}
                </h4>

                <p className="text-xs sm:text-[13px] text-[#27272A] dark:text-[#E2E8F0] leading-relaxed">
                  {p.thesis}
                </p>

                {p.keyPoints.length > 0 && (
                  <ul className="space-y-1.5 pt-1">
                    {p.keyPoints.map((pt, ptIdx) => (
                      <li
                        key={`${p.id}-pt-${ptIdx}`}
                        className="flex items-start gap-2 text-xs sm:text-[13px] text-[#3F3F46] dark:text-[#CBD5E1] leading-relaxed"
                      >
                        <span
                          className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#0F766E] dark:bg-[#2DD4BF] shrink-0"
                          aria-hidden="true"
                        />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {p.debateTension && (
                  <div className="mt-2 pt-2.5 border-t border-[#EFEFE9] dark:border-[#232C33] flex items-start gap-2 text-xs text-[#52525B] dark:text-[#9CA3AF]">
                    <Scale className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] mt-0.5 shrink-0" />
                    <p className="leading-relaxed">
                      <span className="font-semibold text-[#18181B] dark:text-[#E5E7EB]">
                        Point de tension :{' '}
                      </span>
                      {p.debateTension}
                    </p>
                  </div>
                )}
              </article>
            ))}
          </div>
        </div>
      )}

      {/* Synthèse & Questions de débat */}
      {(panel.keyTakeaways.length > 0 || panel.debateQuestions.length > 0) && (
        <div className="px-4 sm:px-5 py-4 border-b border-[#E6E5DF] dark:border-[#222B32] grid grid-cols-1 md:grid-cols-2 gap-4">
          {panel.keyTakeaways.length > 0 && (
            <div className="space-y-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#18181B] dark:text-[#F1F0EA]">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                <span>Points clés & pistes d’action</span>
              </p>
              <ul className="space-y-1.5">
                {panel.keyTakeaways.map((item, idx) => (
                  <li
                    key={`takeaway-${idx}`}
                    className="flex items-start gap-2 text-xs text-[#3F3F46] dark:text-[#CBD5E1] leading-relaxed"
                  >
                    <span className="text-[#0F766E] dark:text-[#2DD4BF] font-semibold tabular-nums shrink-0">
                      {idx + 1}.
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {panel.debateQuestions.length > 0 && (
            <div className="space-y-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#18181B] dark:text-[#F1F0EA]">
                <MessageSquare className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                <span>Relancer le débat avec Sora</span>
              </p>
              <div className="space-y-1.5">
                {panel.debateQuestions.map((question, idx) => (
                  <button
                    key={`debate-q-${idx}`}
                    type="button"
                    onClick={() => onSelectDebateQuestion?.(question)}
                    className="w-full min-h-[44px] sm:min-h-0 text-left px-3 py-2.5 sm:py-2 rounded-xl bg-white dark:bg-[#171E23] border border-[#E6E5DF] dark:border-[#263038] hover:border-[#0F766E]/50 dark:hover:border-[#2DD4BF]/50 hover:bg-[#F3F8F6] dark:hover:bg-[#1B2729] text-xs text-[#27272A] dark:text-[#E2E8F0] leading-relaxed transition-colors cursor-pointer"
                  >
                    {question}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Ressources palpables : Dossier téléchargeable + Sources vérifiées */}
      <div className="px-3.5 sm:px-5 py-4 space-y-4">
        {/* Dossier téléchargeable (PDF, Word, PowerPoint + lien public) */}
        {dossier && dossier.isPublic && (
          <div className="rounded-xl bg-white dark:bg-[#171E23] border border-[#E2E1D8] dark:border-[#263038] p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#18181B] dark:text-[#F1F0EA]">
                <Layers className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                <span>Dossier complet du panel prêt à télécharger</span>
              </div>
              <a
                href={dossier.publicUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0F766E] dark:text-[#2DD4BF] hover:underline"
              >
                <span>Ouvrir la fiche publique</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href={`${dossier.rawUrl}?format=pdf`}
                download
                className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>Télécharger PDF</span>
              </a>
              <a
                href={`${dossier.rawUrl}?format=docx`}
                download
                className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#FAF9F6] dark:bg-[#1B2228] text-[#18181B] dark:text-[#F1F0EA] border border-[#DCDCD5] dark:border-[#2D3740] hover:bg-[#EFEFE9] dark:hover:bg-[#232C34] transition-colors whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                <span>Word (.docx)</span>
              </a>
              <a
                href={`${dossier.rawUrl}?format=pptx`}
                download
                className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#FAF9F6] dark:bg-[#1B2228] text-[#18181B] dark:text-[#F1F0EA] border border-[#DCDCD5] dark:border-[#2D3740] hover:bg-[#EFEFE9] dark:hover:bg-[#232C34] transition-colors whitespace-nowrap"
              >
                <Presentation className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                <span>PowerPoint (.pptx)</span>
              </a>
            </div>
          </div>
        )}

        {/* Sources & ressources tangibles vérifiées */}
        {safeResources.length > 0 && (
          <div className="space-y-2">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#18181B] dark:text-[#F1F0EA]">
              <Globe className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
              <span>
                Ressources vérifiées ({safeResources.length})
              </span>
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {safeResources.map((res) => {
                const { label, Icon } = getResourceKindMeta(res.kind);
                return (
                  <a
                    key={res.url}
                    href={res.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group block rounded-xl bg-white dark:bg-[#171E23] border border-[#E6E5DF] dark:border-[#252E35] hover:border-[#0F766E]/50 dark:hover:border-[#2DD4BF]/50 p-3 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-medium text-[#0F766E] dark:text-[#2DD4BF]">
                      <span className="inline-flex items-center gap-1 truncate">
                        <Icon className="w-3 h-3 shrink-0" />
                        <span>{label}</span>
                        {res.source && (
                          <>
                            <span className="text-[#A1A1AA]" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-[#52525B] dark:text-[#9CA3AF] truncate">
                              {res.source}
                            </span>
                          </>
                        )}
                      </span>
                      <ExternalLink className="w-3 h-3 text-[#71717A] dark:text-[#9CA3AF] group-hover:text-[#0F766E] dark:group-hover:text-[#2DD4BF] shrink-0" />
                    </div>
                    <p className="mt-1 text-xs font-semibold text-[#18181B] dark:text-[#F1F0EA] group-hover:text-[#0F766E] dark:group-hover:text-[#2DD4BF] line-clamp-2 leading-snug">
                      {res.title}
                    </p>
                    {res.excerpt && (
                      <p className="mt-1 text-[11px] text-[#52525B] dark:text-[#9CA3AF] line-clamp-2 leading-relaxed">
                        {res.excerpt}
                      </p>
                    )}
                    {res.publishedAt && (
                      <p className="mt-1 text-[10px] text-[#71717A] dark:text-[#848E98]">
                        {res.publishedAt}
                      </p>
                    )}
                  </a>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
