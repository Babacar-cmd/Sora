import { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileText,
  GraduationCap,
  HelpCircle,
  Layers,
  Presentation,
  Scale,
  Target,
} from 'lucide-react';
import type { AcademicThesisProject } from '../types/sora';

function isSafeShareRawUrl(url?: string): boolean {
  if (!url || typeof url !== 'string') return false;
  return url.startsWith('/api/shares/') && !url.includes('..');
}

function buildThesisMarkdown(data: AcademicThesisProject): string {
  const lines: string[] = [];
  lines.push(`# ${data.title}`);
  if (data.subtitle) lines.push(`*${data.subtitle}*`);
  lines.push('');
  lines.push(`- **Niveau** : ${data.levelLabel}`);
  lines.push(`- **Discipline** : ${data.discipline}`);
  lines.push(`- **Norme bibliographique** : ${data.citationStyle}`);
  lines.push(`- **Volume cible** : ${data.targetPagesRange} (${data.targetWordsRange})`);
  if (data.institution) {
    lines.push(`- **Établissement** : ${data.institution}${data.faculty ? ` — ${data.faculty}` : ''}`);
  }
  if (data.authorName) lines.push(`- **Auteur(e)** : ${data.authorName}`);
  if (data.supervisorName) lines.push(`- **Direction de mémoire** : ${data.supervisorName}`);
  if (data.academicYear) lines.push(`- **Année académique** : ${data.academicYear}`);
  lines.push('');
  lines.push(`> ${data.integrityNotice}`);
  lines.push('');
  lines.push('## Résumé');
  lines.push(data.abstractFr);
  if (data.abstractEn) {
    lines.push('');
    lines.push('## Abstract');
    lines.push(data.abstractEn);
  }
  lines.push('');
  lines.push(`**Mots-clés** : ${data.keywords.join(', ')}`);
  lines.push('');
  lines.push('## Cadrage scientifique');
  lines.push(`- **Problématique** : ${data.problematic}`);
  lines.push(`- **Objectif général** : ${data.objectives.general}`);
  lines.push('### Questions de recherche');
  data.researchQuestions.forEach((q, i) => lines.push(`${i + 1}. ${q}`));
  lines.push('### Objectifs spécifiques');
  data.objectives.specific.forEach((o, i) => lines.push(`${i + 1}. ${o}`));
  lines.push('### Hypothèses');
  data.hypotheses.forEach((h) => lines.push(`- ${h}`));
  lines.push('### Méthodologie');
  lines.push(`- **Approche** : ${data.methodology.approach}`);
  lines.push(`- **Corpus / Échantillon** : ${data.methodology.sampleOrCorpus}`);
  lines.push(`- **Outils** : ${data.methodology.tools.join(', ')}`);
  lines.push(`- **Analyse** : ${data.methodology.analysisMethod}`);
  lines.push('');
  lines.push('## Architecture & Contenu du mémoire');
  for (const chap of data.chapters) {
    lines.push('');
    lines.push(`### ${chap.number} — ${chap.title} (~${chap.targetWords} mots)`);
    lines.push(`*Objectif : ${chap.objective}*`);
    for (const sec of chap.sections) {
      lines.push('');
      lines.push(`#### ${sec.title}`);
      lines.push(sec.content);
      if (sec.keyPoints && sec.keyPoints.length > 0) {
        lines.push('');
        sec.keyPoints.forEach((kp) => lines.push(`- ${kp}`));
      }
    }
    if (chap.methodologicalTip) {
      lines.push('');
      lines.push(`> Conseil méthodologique : ${chap.methodologicalTip}`);
    }
  }
  lines.push('');
  lines.push(`## Bibliographie (${data.citationStyle})`);
  data.references.forEach((ref) => {
    lines.push(`- ${ref.formatted}${ref.verificationNote ? ` *(${ref.verificationNote})*` : ''}`);
  });
  lines.push('');
  lines.push('## Préparation de la soutenance (Questions / Réponses jury)');
  data.defenseQuestions.forEach((q, i) => {
    lines.push(`### Q${i + 1} [${q.category}] — ${q.question}`);
    lines.push(q.suggestedAnswer);
    lines.push('');
  });
  return lines.join('\n');
}

const DEFENSE_CATEGORY_LABEL: Record<string, string> = {
  problématique: 'Problématique',
  méthodologie: 'Méthodologie',
  résultats: 'Résultats',
  limites: 'Limites',
  perspectives: 'Perspectives',
};

export interface AcademicThesisCardProps {
  data: AcademicThesisProject;
  onAskSora?: (prompt: string) => void;
}

export function AcademicThesisCard({ data, onAskSora }: AcademicThesisCardProps) {
  type TabId = 'plan' | 'cadrage' | 'biblio' | 'soutenance';

  const [activeTab, setActiveTab] = useState<TabId>('plan');
  const [expandedChapterId, setExpandedChapterId] = useState<string | null>(
    data.chapters[0]?.id ?? null
  );
  const [expandedQuestionId, setExpandedQuestionId] = useState<string | null>(
    data.defenseQuestions[0]?.id ?? null
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const markdown = useMemo(() => buildThesisMarkdown(data), [data]);
  const canDownloadShare =
    Boolean(data.exportShare) && isSafeShareRawUrl(data.exportShare?.rawUrl);

  const copyText = (key: string, text: string) => {
    void navigator.clipboard?.writeText(text).then(() => {
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2000);
    });
  };

  const handleDownloadMarkdown = () => {
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${data.id}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const tabs: Array<{ id: TabId; label: string; count?: number }> = [
    { id: 'plan', label: 'Plan & Chapitres', count: data.chapters.length },
    { id: 'cadrage', label: 'Cadrage scientifique' },
    { id: 'biblio', label: 'Bibliographie', count: data.references.length },
    { id: 'soutenance', label: 'Soutenance', count: data.defenseQuestions.length },
  ];

  return (
    <div className="mt-4 rounded-2xl border border-[#DFDDD5] dark:border-[#253038] bg-[#FAF9F6] dark:bg-[#14191D] text-[#1A1D1F] dark:text-[#EDF1F3] overflow-hidden shadow-sm">
      {/* Header */}
      <div className="px-4 sm:px-5 pt-4 pb-3 border-b border-[#E8E6DE] dark:border-[#222B32]">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0F766E]/10 dark:bg-[#2DD4BF]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
            <GraduationCap className="h-3.5 w-3.5" />
            {data.levelLabel}
          </span>
          <span className="inline-flex items-center rounded-full border border-[#D8D6CE] dark:border-[#2E3A42] px-2 py-0.5 text-[11px] font-medium text-[#545D64] dark:text-[#AAB5BD]">
            Norme {data.citationStyle}
          </span>
          <span className="inline-flex items-center rounded-full border border-[#D8D6CE] dark:border-[#2E3A42] px-2 py-0.5 text-[11px] text-[#545D64] dark:text-[#AAB5BD]">
            {data.discipline}
          </span>
        </div>

        <h3 className="text-base sm:text-lg font-semibold leading-snug tracking-tight">
          {data.title}
        </h3>
        {data.subtitle && (
          <p className="mt-0.5 text-xs sm:text-sm text-[#5A636A] dark:text-[#9CA8B1]">
            {data.subtitle}
          </p>
        )}

        {(data.institution || data.authorName || data.supervisorName || data.academicYear) && (
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#5A636A] dark:text-[#9CA8B1]">
            {data.institution && (
              <span>
                {data.institution}
                {data.faculty ? ` · ${data.faculty}` : ''}
              </span>
            )}
            {data.authorName && <span>Auteur : {data.authorName}</span>}
            {data.supervisorName && <span>Direction : {data.supervisorName}</span>}
            {data.academicYear && <span>{data.academicYear}</span>}
          </div>
        )}

        {/* KPI strip */}
        <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="rounded-xl bg-white/80 dark:bg-[#1A2127] border border-[#E8E6DE] dark:border-[#263038] px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-[#6A737B] dark:text-[#8B98A1]">
              Volume cible
            </div>
            <div className="text-xs font-semibold mt-0.5">{data.targetPagesRange}</div>
          </div>
          <div className="rounded-xl bg-white/80 dark:bg-[#1A2127] border border-[#E8E6DE] dark:border-[#263038] px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-[#6A737B] dark:text-[#8B98A1]">
              Mots prévus
            </div>
            <div className="text-xs font-semibold mt-0.5">
              ~{data.estimatedWords.toLocaleString('fr-FR')}
            </div>
          </div>
          <div className="rounded-xl bg-white/80 dark:bg-[#1A2127] border border-[#E8E6DE] dark:border-[#263038] px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-[#6A737B] dark:text-[#8B98A1]">
              Parties / Chap.
            </div>
            <div className="text-xs font-semibold mt-0.5">{data.chapters.length}</div>
          </div>
          <div className="rounded-xl bg-white/80 dark:bg-[#1A2127] border border-[#E8E6DE] dark:border-[#263038] px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-[#6A737B] dark:text-[#8B98A1]">
              Questions jury
            </div>
            <div className="text-xs font-semibold mt-0.5">{data.defenseQuestions.length}</div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex overflow-x-auto border-b border-[#E8E6DE] dark:border-[#222B32] bg-[#F3F1EA]/70 dark:bg-[#101518]">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 px-3.5 py-2.5 text-xs font-medium transition-colors border-b-2 ${
                active
                  ? 'border-[#0F766E] dark:border-[#2DD4BF] text-[#0F766E] dark:text-[#2DD4BF] bg-[#FAF9F6] dark:bg-[#14191D]'
                  : 'border-transparent text-[#5A636A] dark:text-[#9CA8B1] hover:text-[#1A1D1F] dark:hover:text-[#EDF1F3]'
              }`}
            >
              {tab.label}
              {typeof tab.count === 'number' && (
                <span className="ml-1.5 text-[10px] opacity-75">({tab.count})</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Body */}
      <div className="p-4 sm:p-5 space-y-3 text-xs sm:text-sm leading-relaxed">
        {activeTab === 'plan' && (
          <div className="space-y-2.5">
            {data.chapters.map((chap) => {
              const isOpen = expandedChapterId === chap.id;
              return (
                <div
                  key={chap.id}
                  className="rounded-xl border border-[#E4E2D9] dark:border-[#263038] bg-white dark:bg-[#181F24] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedChapterId(isOpen ? null : chap.id)}
                    className="w-full flex items-start justify-between gap-3 px-3.5 py-3 text-left hover:bg-[#F7F6F1] dark:hover:bg-[#1D252C] transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
                          <Layers className="h-3 w-3" />
                          {chap.number}
                        </span>
                        <span className="text-[11px] text-[#6A737B] dark:text-[#8B98A1]">
                          ~{chap.targetWords.toLocaleString('fr-FR')} mots
                        </span>
                      </div>
                      <p className="font-medium text-[#1A1D1F] dark:text-[#EDF1F3] mt-0.5">
                        {chap.title}
                      </p>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4 shrink-0 mt-1 text-[#6A737B]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 mt-1 text-[#6A737B]" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="px-3.5 pb-3.5 pt-1 border-t border-[#EEECE5] dark:border-[#222B32] space-y-3">
                      <p className="text-xs italic text-[#545D64] dark:text-[#A4B0B8]">
                        Objectif : {chap.objective}
                      </p>
                      {chap.sections.map((sec, sIdx) => (
                        <div
                          key={`${chap.id}-s-${sIdx}`}
                          className="rounded-lg bg-[#FAF9F6] dark:bg-[#13181C] border border-[#EBE9E2] dark:border-[#232C33] p-3"
                        >
                          <div className="font-semibold text-xs text-[#1A1D1F] dark:text-[#EDF1F3]">
                            {sec.title}
                          </div>
                          <p className="mt-1 text-xs text-[#3D464D] dark:text-[#C5CFD6] whitespace-pre-line">
                            {sec.content}
                          </p>
                          {sec.keyPoints && sec.keyPoints.length > 0 && (
                            <ul className="mt-2 space-y-1 text-xs text-[#4C555C] dark:text-[#B4BFC7] list-disc pl-4">
                              {sec.keyPoints.map((kp, kIdx) => (
                                <li key={kIdx}>{kp}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                      {chap.methodologicalTip && (
                        <div className="rounded-lg bg-[#0F766E]/8 dark:bg-[#2DD4BF]/10 border border-[#0F766E]/20 dark:border-[#2DD4BF]/25 px-3 py-2 text-xs text-[#0B5A54] dark:text-[#99F6E4]">
                          <strong>Conseil méthodologique :</strong> {chap.methodologicalTip}
                        </div>
                      )}
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            const txt = [
                              `${chap.number} — ${chap.title}`,
                              ...chap.sections.map((s) => `\n${s.title}\n${s.content}`),
                            ].join('\n');
                            copyText(chap.id, txt);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D6CE] dark:border-[#2E3A42] px-2.5 py-1 text-[11px] font-medium hover:bg-[#F3F1EA] dark:hover:bg-[#1E262D]"
                        >
                          {copiedKey === chap.id ? (
                            <Check className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          Copier cette partie
                        </button>
                        {onAskSora && (
                          <button
                            type="button"
                            onClick={() =>
                              onAskSora(
                                `Développe et rédige intégralement en style académique de ${data.levelLabel} la section « ${chap.number} — ${chap.title} » de mon mémoire intitulé « ${data.title} », avec transitions fluides et citations ${data.citationStyle} à vérifier.`
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] hover:bg-[#0D665F] text-white px-2.5 py-1 text-[11px] font-medium transition-colors"
                          >
                            Rédiger en détail avec Sora
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {activeTab === 'cadrage' && (
          <div className="space-y-3">
            <div className="rounded-xl border border-[#E4E2D9] dark:border-[#263038] bg-white dark:bg-[#181F24] p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] mb-1">
                <Target className="h-3.5 w-3.5" />
                Problématique centrale
              </div>
              <p className="text-xs sm:text-sm font-medium">{data.problematic}</p>
            </div>

            <div className="rounded-xl border border-[#E4E2D9] dark:border-[#263038] bg-white dark:bg-[#181F24] p-3.5">
              <div className="text-xs font-semibold mb-1.5">Résumé (FR)</div>
              <p className="text-xs text-[#3D464D] dark:text-[#C5CFD6]">{data.abstractFr}</p>
              {data.abstractEn && (
                <div className="mt-2.5 pt-2.5 border-t border-[#EEECE5] dark:border-[#232C33]">
                  <div className="text-xs font-semibold mb-1">Abstract (EN)</div>
                  <p className="text-xs text-[#3D464D] dark:text-[#C5CFD6] italic">
                    {data.abstractEn}
                  </p>
                </div>
              )}
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {data.keywords.map((kw, i) => (
                  <span
                    key={i}
                    className="rounded-md bg-[#F2F0E8] dark:bg-[#212A31] px-2 py-0.5 text-[11px] text-[#4C555C] dark:text-[#B4BFC7]"
                  >
                    {kw}
                  </span>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-xl border border-[#E4E2D9] dark:border-[#263038] bg-white dark:bg-[#181F24] p-3.5">
                <div className="text-xs font-semibold mb-1.5">Questions & Hypothèses</div>
                <ul className="space-y-1 text-xs text-[#3D464D] dark:text-[#C5CFD6] list-disc pl-4">
                  {data.researchQuestions.map((q, i) => (
                    <li key={i}>{q}</li>
                  ))}
                </ul>
                <div className="mt-2.5 pt-2 border-t border-[#EEECE5] dark:border-[#232C33] space-y-1">
                  {data.hypotheses.map((h, i) => (
                    <p key={i} className="text-xs text-[#0B5A54] dark:text-[#99F6E4]">
                      {h}
                    </p>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-[#E4E2D9] dark:border-[#263038] bg-white dark:bg-[#181F24] p-3.5">
                <div className="text-xs font-semibold mb-1.5">Objectifs</div>
                <p className="text-xs font-medium mb-1.5">{data.objectives.general}</p>
                <ol className="space-y-1 text-xs text-[#3D464D] dark:text-[#C5CFD6] list-decimal pl-4">
                  {data.objectives.specific.map((o, i) => (
                    <li key={i}>{o}</li>
                  ))}
                </ol>
              </div>
            </div>

            <div className="rounded-xl border border-[#E4E2D9] dark:border-[#263038] bg-white dark:bg-[#181F24] p-3.5 space-y-1.5 text-xs">
              <div className="font-semibold mb-1">Protocole méthodologique</div>
              <p>
                <strong>Approche :</strong> {data.methodology.approach}
              </p>
              <p>
                <strong>Corpus / Échantillon :</strong> {data.methodology.sampleOrCorpus}
              </p>
              <p>
                <strong>Outils :</strong> {data.methodology.tools.join(' · ')}
              </p>
              <p>
                <strong>Analyse :</strong> {data.methodology.analysisMethod}
              </p>
            </div>
          </div>
        )}

        {activeTab === 'biblio' && (
          <div className="space-y-2.5">
            <div className="rounded-xl bg-[#FCF9EE] dark:bg-[#1E1A0E] border border-[#ECE0B8] dark:border-[#443916] px-3.5 py-2.5 flex items-start gap-2 text-xs text-[#713F12] dark:text-[#FDE68A]">
              <Scale className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{data.integrityNotice}</span>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() =>
                  copyText(
                    'all-refs',
                    data.references.map((r) => r.formatted).join('\n')
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D6CE] dark:border-[#2E3A42] px-2.5 py-1 text-[11px] font-medium hover:bg-[#F3F1EA] dark:hover:bg-[#1E262D]"
              >
                {copiedKey === 'all-refs' ? (
                  <Check className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                Copier toute la bibliographie
              </button>
            </div>
            {data.references.map((ref) => (
              <div
                key={ref.id}
                className="rounded-xl border border-[#E4E2D9] dark:border-[#263038] bg-white dark:bg-[#181F24] p-3 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <BookOpen className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                    <span className="font-medium break-words">{ref.formatted}</span>
                  </div>
                  <span className="shrink-0 rounded bg-[#F2F0E8] dark:bg-[#212A31] px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-[#5A636A] dark:text-[#9CA8B1]">
                    {ref.type}
                  </span>
                </div>
                {ref.verificationNote && (
                  <p className="mt-1 pl-5 text-[11px] text-[#7A6A42] dark:text-[#E5C97B]">
                    {ref.verificationNote}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        {activeTab === 'soutenance' && (
          <div className="space-y-2.5">
            {data.defenseQuestions.map((q) => {
              const isOpen = expandedQuestionId === q.id;
              return (
                <div
                  key={q.id}
                  className="rounded-xl border border-[#E4E2D9] dark:border-[#263038] bg-white dark:bg-[#181F24] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedQuestionId(isOpen ? null : q.id)}
                    className="w-full flex items-start justify-between gap-3 px-3.5 py-3 text-left hover:bg-[#F7F6F1] dark:hover:bg-[#1D252C]"
                  >
                    <div className="flex items-start gap-2">
                      <HelpCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#0F766E] dark:text-[#2DD4BF]">
                          {DEFENSE_CATEGORY_LABEL[q.category] ?? q.category}
                        </span>
                        <p className="text-xs sm:text-sm font-medium mt-0.5">{q.question}</p>
                      </div>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4 shrink-0 mt-1 text-[#6A737B]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 mt-1 text-[#6A737B]" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="px-3.5 pb-3.5 pt-2 border-t border-[#EEECE5] dark:border-[#222B32] text-xs text-[#3D464D] dark:text-[#C5CFD6]">
                      <strong className="text-[#0F766E] dark:text-[#2DD4BF]">
                        Éléments de réponse :
                      </strong>{' '}
                      {q.suggestedAnswer}
                    </div>
                  )}
                </div>
              );
            })}
            {onAskSora && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() =>
                    onAskSora(
                      `Joue le rôle d’un jury exigeant de ${data.levelLabel} et fais-moi passer une simulation de soutenance orale pour mon mémoire « ${data.title} », en commençant par le discours chronométré de 10 minutes puis 3 questions difficiles.`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] hover:bg-[#0D665F] text-white px-3.5 py-2 text-xs font-medium transition-colors"
                >
                  Lancer une simulation de jury avec Sora
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer export actions */}
      <div className="px-4 sm:px-5 py-3 border-t border-[#E8E6DE] dark:border-[#222B32] bg-[#F3F1EA]/70 dark:bg-[#101518] flex flex-wrap items-center gap-2">
        {canDownloadShare && data.exportShare && (
          <>
            <a
              href={`${data.exportShare.rawUrl}?format=docx`}
              download
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] hover:bg-[#0D665F] text-white px-3 py-1.5 text-xs font-medium transition-colors"
            >
              <FileText className="h-3.5 w-3.5" />
              Word (.docx)
            </a>
            <a
              href={`${data.exportShare.rawUrl}?format=pdf`}
              download
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D6CE] dark:border-[#2E3A42] bg-white dark:bg-[#1A2127] px-3 py-1.5 text-xs font-medium hover:bg-[#F7F6F1] dark:hover:bg-[#222B32]"
            >
              <Download className="h-3.5 w-3.5" />
              PDF (.pdf)
            </a>
            <a
              href={`${data.exportShare.rawUrl}?format=pptx`}
              download
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D6CE] dark:border-[#2E3A42] bg-white dark:bg-[#1A2127] px-3 py-1.5 text-xs font-medium hover:bg-[#F7F6F1] dark:hover:bg-[#222B32]"
            >
              <Presentation className="h-3.5 w-3.5" />
              Soutenance (.pptx)
            </a>
          </>
        )}
        <button
          type="button"
          onClick={handleDownloadMarkdown}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D6CE] dark:border-[#2E3A42] bg-white dark:bg-[#1A2127] px-3 py-1.5 text-xs font-medium hover:bg-[#F7F6F1] dark:hover:bg-[#222B32]"
        >
          <Download className="h-3.5 w-3.5" />
          Manuscrit (.md)
        </button>
        <button
          type="button"
          onClick={() => copyText('full-md', markdown)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D6CE] dark:border-[#2E3A42] bg-white dark:bg-[#1A2127] px-3 py-1.5 text-xs font-medium hover:bg-[#F7F6F1] dark:hover:bg-[#222B32]"
        >
          {copiedKey === 'full-md' ? (
            <Check className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
          Copier
        </button>
      </div>
    </div>
  );
}
