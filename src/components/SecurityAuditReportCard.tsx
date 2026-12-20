import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Compass,
  Copy,
  Download,
  FileText,
  Globe,
  ListChecks,
  Presentation,
  Scale,
  Server,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type {
  SecurityAuditReport,
  SecurityAuditSeverity,
} from '../types/sora';

const SEVERITY_LABELS: Record<SecurityAuditSeverity, string> = {
  critique: 'Critique',
  élevée: 'Élevée',
  moyenne: 'Moyenne',
  faible: 'Faible',
};

const SEVERITY_STYLES: Record<
  SecurityAuditSeverity,
  { text: string; bar: string; border: string; bg: string }
> = {
  critique: {
    text: 'text-[#991B1B] dark:text-[#FCA5A5]',
    bar: 'bg-[#DC2626] dark:bg-[#F87171]',
    border: 'border-[#F0CFCB] dark:border-[#4E2423]',
    bg: 'bg-[#FDF4F3] dark:bg-[#221313]',
  },
  élevée: {
    text: 'text-[#9A3412] dark:text-[#FDBA74]',
    bar: 'bg-[#EA580C] dark:bg-[#FB923C]',
    border: 'border-[#F3D7C4] dark:border-[#4A2E1A]',
    bg: 'bg-[#FEF7F2] dark:bg-[#211811]',
  },
  moyenne: {
    text: 'text-[#854D0E] dark:text-[#FDE047]',
    bar: 'bg-[#CA8A04] dark:bg-[#FACC15]',
    border: 'border-[#ECE0B8] dark:border-[#443916]',
    bg: 'bg-[#FCF9EE] dark:bg-[#1E1A0E]',
  },
  faible: {
    text: 'text-[#0F766E] dark:text-[#5EEAD4]',
    bar: 'bg-[#0F766E] dark:bg-[#2DD4BF]',
    border: 'border-[#CBE6DE] dark:border-[#1E413B]',
    bg: 'bg-[#F3FAF8] dark:bg-[#101F1D]',
  },
};

function isSafeShareRawUrl(url?: string): boolean {
  if (!url || typeof url !== 'string') return false;
  return url.startsWith('/api/shares/') && !url.includes('..');
}

function buildReportMarkdown(report: SecurityAuditReport): string {
  const lines: string[] = [];
  lines.push(`# ${report.title}`);
  lines.push('');
  lines.push(`- **Type** : ${report.auditTypeLabel}`);
  lines.push(`- **Cible** : ${report.target}`);
  lines.push(`- **Périmètre** : ${report.scope}`);
  lines.push(
    `- **Niveau de risque global** : ${SEVERITY_LABELS[report.overallRiskLevel]}`
  );
  lines.push(
    `- **Répartition** : Critique (${report.summaryBySeverity.critique}) · Élevée (${report.summaryBySeverity.élevée}) · Moyenne (${report.summaryBySeverity.moyenne}) · Faible (${report.summaryBySeverity.faible})`
  );
  lines.push('');
  lines.push(`> ${report.legalBasis}`);
  lines.push('');
  lines.push('## Synthèse exécutive');
  lines.push(report.executiveSummary);
  lines.push('');

  if (report.passiveTelemetry) {
    const pt = report.passiveTelemetry;
    lines.push('## Télémétrie passive de l’enceinte');
    lines.push(`- **Type de cible** : ${pt.targetType === 'ip' ? 'Adresse IP publique' : 'Nom de domaine'}`);
    if (pt.resolvedIps.length > 0) {
      lines.push(`- **IPs résolues** : ${pt.resolvedIps.join(', ')}`);
    }
    if (pt.reverseHostnames.length > 0) {
      lines.push(`- **DNS inverse (PTR)** : ${pt.reverseHostnames.join(', ')}`);
    }
    if (pt.organization) lines.push(`- **Organisation / Hébergeur** : ${pt.organization}`);
    if (pt.cidr) lines.push(`- **Bloc réseau (CIDR)** : ${pt.cidr}`);
    if (pt.country) lines.push(`- **Pays** : ${pt.country}`);
    if (typeof pt.webPostureScore === 'number') {
      lines.push(
        `- **Score posture web passive** : ${pt.webPostureScore}/100${pt.webPostureGrade ? ` (${pt.webPostureGrade})` : ''}`
      );
    }
    if (pt.observedPorts.length > 0) {
      lines.push('- **Ports et services observés (passif / déclarés)** :');
      for (const p of pt.observedPorts) {
        const srcLabel = p.source === 'declared' ? 'déclaré' : 'index passif';
        lines.push(
          `  - Port \`${p.port}\` — ${p.service} [${SEVERITY_LABELS[p.exposureRisk]} · ${srcLabel}]${p.bannerOrNote ? ` : ${p.bannerOrNote}` : ''}`
        );
      }
    }
    if (pt.cves.length > 0) {
      lines.push(`- **CVE signalées par index passif** : ${pt.cves.join(', ')}`);
    }
    lines.push('');
  }

  if (report.findings.length > 0) {
    lines.push('## Constats classés par criticité (CVSS v3.1)');
    lines.push('');
    for (const f of report.findings) {
      lines.push(
        `### ${f.id} — ${f.title} [${SEVERITY_LABELS[f.severity]} · CVSS ${f.cvssScore.toFixed(1)} · ${f.remediationPriority}]`
      );
      lines.push(`- **Vecteur CVSS v3.1** : \`${f.cvssVector}\``);
      if (f.owasp) lines.push(`- **OWASP** : ${f.owasp}`);
      if (f.strideLabel) lines.push(`- **STRIDE** : ${f.strideLabel}`);
      lines.push(`- **Composant affecté** : ${f.affectedComponent}`);
      lines.push(`- **Impact métier** : ${f.businessImpact}`);
      lines.push(`- **Cause racine** : ${f.rootCause}`);
      lines.push(`- **Remédiation** : ${f.remediation}`);
      if (f.secureCodeFix) {
        lines.push(`- **Correctif sécurisé** : ${f.secureCodeFix.label}`);
        if (f.secureCodeFix.beforePattern) {
          lines.push('```' + f.secureCodeFix.language);
          lines.push(f.secureCodeFix.beforePattern);
          lines.push('```');
        }
        lines.push('```' + f.secureCodeFix.language);
        lines.push(f.secureCodeFix.afterCode);
        lines.push('```');
      }
      lines.push('');
    }
  }

  if (report.strideMatrix.length > 0) {
    lines.push('## Modélisation des menaces (STRIDE)');
    lines.push('');
    lines.push('| Catégorie | Actif ciblé | Scénario de menace | Probabilité | Mesure défensive |');
    lines.push('| --- | --- | --- | --- | --- |');
    for (const s of report.strideMatrix) {
      lines.push(
        `| ${s.category} — ${s.categoryLabel} | ${s.targetAsset} | ${s.threat} | ${s.likelihood} | ${s.mitigation} |`
      );
    }
    lines.push('');
  }

  if (report.authorizedScanPlan.length > 0) {
    lines.push('## Méthodologie de scan actif autorisé');
    lines.push('');
    for (const p of report.authorizedScanPlan) {
      lines.push(`### ${p.phase}`);
      lines.push(`- **Objectif** : ${p.objective}`);
      lines.push(`- **Règle de périmètre** : ${p.authorizedScopeRule}`);
      if (p.safeguards.length > 0) {
        lines.push(`- **Garde-fous** : ${p.safeguards.join('; ')}`);
      }
      if (p.expectedArtifacts.length > 0) {
        lines.push(`- **Livrables attendus** : ${p.expectedArtifacts.join('; ')}`);
      }
      lines.push('');
    }
  }

  if (report.remediationRoadmap.length > 0) {
    lines.push('## Plan de remédiation priorisé');
    lines.push('');
    for (const r of report.remediationRoadmap) {
      const refs = r.findingRefs.length > 0 ? ` (${r.findingRefs.join(', ')})` : '';
      lines.push(`- **${r.priority} — ${r.horizon}**${refs} : ${r.action}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

export interface SecurityAuditReportCardProps {
  report: SecurityAuditReport;
  onExportDeck?: (prompt: string) => void;
}

export function SecurityAuditReportCard({
  report,
  onExportDeck,
}: SecurityAuditReportCardProps) {
  type TabId = 'findings' | 'stride' | 'methodology' | 'roadmap';
  const defaultTab: TabId =
    report.findings.length > 0
      ? 'findings'
      : report.strideMatrix.length > 0
      ? 'stride'
      : report.authorizedScanPlan.length > 0
      ? 'methodology'
      : 'roadmap';

  const [activeTab, setActiveTab] = useState<TabId>(defaultTab);
  const [severityFilter, setSeverityFilter] = useState<'all' | SecurityAuditSeverity>('all');
  const [expandedId, setExpandedId] = useState<string | null>(
    report.findings[0]?.id ?? null
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedReport, setCopiedReport] = useState(false);

  const filteredFindings = useMemo(() => {
    if (severityFilter === 'all') return report.findings;
    return report.findings.filter((f) => f.severity === severityFilter);
  }, [report.findings, severityFilter]);

  const markdown = useMemo(() => buildReportMarkdown(report), [report]);
  const riskStyle = SEVERITY_STYLES[report.overallRiskLevel];

  const handleCopyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      if (id === '__report__') {
        setCopiedReport(true);
        window.setTimeout(() => setCopiedReport(false), 1600);
      } else {
        setCopiedId(id);
        window.setTimeout(
          () => setCopiedId((prev) => (prev === id ? null : prev)),
          1600
        );
      }
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleDownloadMarkdown = () => {
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${report.id}-rapport-securite.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const tabs: Array<{ id: TabId; label: string; icon: typeof ShieldAlert; hidden?: boolean }> = [
    {
      id: 'findings',
      label: `Constats (${report.findings.length})`,
      icon: ShieldAlert,
      hidden: report.findings.length === 0,
    },
    {
      id: 'stride',
      label: `STRIDE (${report.strideMatrix.length})`,
      icon: AlertTriangle,
      hidden: report.strideMatrix.length === 0,
    },
    {
      id: 'methodology',
      label: `Méthodologie active (${report.authorizedScanPlan.length})`,
      icon: Compass,
      hidden: report.authorizedScanPlan.length === 0,
    },
    {
      id: 'roadmap',
      label: `Remédiation (${report.remediationRoadmap.length})`,
      icon: ListChecks,
      hidden: report.remediationRoadmap.length === 0,
    },
  ];

  return (
    <div className="mt-4 rounded-2xl border border-[#E2E0D8] dark:border-[#262E35] bg-[#FAF9F6] dark:bg-[#14191D] overflow-hidden">
      {/* Header */}
      <div className="px-4 sm:px-5 py-4 border-b border-[#E6E4DC] dark:border-[#232B31] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-medium text-[#0F766E] dark:text-[#2DD4BF]">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>{report.auditTypeLabel}</span>
              <span className="text-[#A1A1AA] dark:text-[#525B63]">·</span>
              <span className="text-[#52525B] dark:text-[#A1A8B0] font-mono">
                {report.target}
              </span>
            </div>
            <h4 className="text-base font-semibold tracking-tight text-[#18181B] dark:text-[#F5F4EF]">
              {report.title}
            </h4>
            <p className="text-xs sm:text-sm text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
              {report.executiveSummary}
            </p>
          </div>

          <div
            className={`shrink-0 px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap ${riskStyle.border} ${riskStyle.bg} ${riskStyle.text}`}
          >
            Risque global : {SEVERITY_LABELS[report.overallRiskLevel]}
          </div>
        </div>

        {/* Severity KPI strip */}
        {report.findings.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(['critique', 'élevée', 'moyenne', 'faible'] as const).map((sev) => {
              const st = SEVERITY_STYLES[sev];
              const active = severityFilter === sev;
              return (
                <button
                  key={sev}
                  type="button"
                  onClick={() => {
                    setActiveTab('findings');
                    setSeverityFilter((prev) => (prev === sev ? 'all' : sev));
                  }}
                  className={`text-left px-3 py-2 rounded-xl border transition-colors cursor-pointer ${
                    active
                      ? `${st.border} ${st.bg}`
                      : 'border-[#E6E4DC] dark:border-[#232B31] bg-white dark:bg-[#181E23] hover:border-[#0F766E] dark:hover:border-[#2DD4BF]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#52525B] dark:text-[#9CA3AF]">
                      {SEVERITY_LABELS[sev]}
                    </span>
                    <span className={`w-2 h-2 rounded-full ${st.bar}`} />
                  </div>
                  <div
                    className={`mt-0.5 text-lg font-bold tabular-nums ${st.text}`}
                  >
                    {report.summaryBySeverity[sev]}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {report.passiveTelemetry && (
          <div className="rounded-xl border border-[#E6E4DC] dark:border-[#232B31] bg-white dark:bg-[#181E23] p-3.5 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                {report.passiveTelemetry.targetType === 'ip' ? (
                  <Server className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                ) : (
                  <Globe className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                )}
                <span>Télémétrie passive de l’enceinte</span>
              </div>
              {typeof report.passiveTelemetry.webPostureScore === 'number' && (
                <span className="font-semibold tabular-nums text-[#0F766E] dark:text-[#2DD4BF]">
                  Posture web : {report.passiveTelemetry.webPostureScore}/100
                  {report.passiveTelemetry.webPostureGrade
                    ? ` (${report.passiveTelemetry.webPostureGrade})`
                    : ''}
                </span>
              )}
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-2">
              {report.passiveTelemetry.resolvedIps.length > 0 && (
                <div className="min-w-0">
                  <dt className="text-[10px] uppercase tracking-wide text-[#71717A] dark:text-[#8B949E]">
                    IP publique(s)
                  </dt>
                  <dd className="font-mono text-[#18181B] dark:text-[#E5E7EB] break-all">
                    {report.passiveTelemetry.resolvedIps.join(', ')}
                  </dd>
                </div>
              )}
              {(report.passiveTelemetry.organization ||
                report.passiveTelemetry.country) && (
                <div className="min-w-0">
                  <dt className="text-[10px] uppercase tracking-wide text-[#71717A] dark:text-[#8B949E]">
                    Organisation / Pays
                  </dt>
                  <dd className="text-[#18181B] dark:text-[#E5E7EB] truncate">
                    {[
                      report.passiveTelemetry.organization,
                      report.passiveTelemetry.country,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </dd>
                </div>
              )}
              {report.passiveTelemetry.cidr && (
                <div className="min-w-0">
                  <dt className="text-[10px] uppercase tracking-wide text-[#71717A] dark:text-[#8B949E]">
                    Bloc CIDR
                  </dt>
                  <dd className="font-mono text-[#18181B] dark:text-[#E5E7EB]">
                    {report.passiveTelemetry.cidr}
                  </dd>
                </div>
              )}
              {report.passiveTelemetry.reverseHostnames.length > 0 && (
                <div className="min-w-0">
                  <dt className="text-[10px] uppercase tracking-wide text-[#71717A] dark:text-[#8B949E]">
                    DNS inverse
                  </dt>
                  <dd className="font-mono text-[#18181B] dark:text-[#E5E7EB] truncate">
                    {report.passiveTelemetry.reverseHostnames[0]}
                  </dd>
                </div>
              )}
            </dl>

            {report.passiveTelemetry.observedPorts.length > 0 ? (
              <div className="pt-2 border-t border-[#EFEFE9] dark:border-[#232B31] space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-[#71717A] dark:text-[#8B949E]">
                  Ports &amp; services observés ({report.passiveTelemetry.observedPorts.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {report.passiveTelemetry.observedPorts.map((p) => {
                    const st = SEVERITY_STYLES[p.exposureRisk];
                    return (
                      <span
                        key={`${p.port}-${p.source}`}
                        className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] font-mono ${st.border} ${st.bg} ${st.text}`}
                      >
                        <span className="font-semibold tabular-nums">
                          {p.port}
                        </span>
                        <span className="font-sans">{p.service}</span>
                        <span className="font-sans text-[10px] opacity-80">
                          {p.source === 'declared' ? 'déclaré' : 'passif'}
                        </span>
                      </span>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="pt-2 border-t border-[#EFEFE9] dark:border-[#232B31] text-[11px] text-[#71717A] dark:text-[#9CA3AF]">
                {report.passiveTelemetry.passiveIndexStatus === 'no_data'
                  ? 'Aucun port ouvert public répertorié dans l’index passif pour cette adresse.'
                  : report.passiveTelemetry.passiveIndexStatus === 'unavailable'
                  ? 'Index public passif temporairement indisponible — l’audit s’appuie sur DNS, RDAP, posture web passive et les ports déclarés.'
                  : 'Aucun port exposé signalé dans cette collecte passive.'}
              </div>
            )}

            {report.passiveTelemetry.cves.length > 0 && (
              <div className="pt-2 border-t border-[#EFEFE9] dark:border-[#232B31] flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="font-semibold text-[#991B1B] dark:text-[#FCA5A5]">
                  CVE (index passif) :
                </span>
                {report.passiveTelemetry.cves.slice(0, 12).map((cve) => (
                  <span
                    key={cve}
                    className="font-mono px-1.5 py-0.5 rounded bg-[#FDF4F3] dark:bg-[#221313] border border-[#F0CFCB] dark:border-[#4E2423] text-[#991B1B] dark:text-[#FCA5A5]"
                  >
                    {cve}
                  </span>
                ))}
                {report.passiveTelemetry.cves.length > 12 && (
                  <span className="text-[#71717A] dark:text-[#9CA3AF]">
                    +{report.passiveTelemetry.cves.length - 12}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        <div className="flex items-start gap-2 text-[11px] text-[#52525B] dark:text-[#9CA3AF] leading-relaxed">
          <Scale className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0 mt-0.5" />
          <span>{report.legalBasis}</span>
        </div>
      </div>

      {/* Tabs */}
      {tabs.filter((t) => !t.hidden).length > 0 && (
        <div className="px-3 sm:px-5 pt-2.5 border-b border-[#E6E4DC] dark:border-[#232B31] flex items-center gap-1 overflow-x-auto no-scrollbar bg-[#F3F2ED]/60 dark:bg-[#111519]">
          {tabs
            .filter((t) => !t.hidden)
            .map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-[#0F766E] dark:border-[#2DD4BF] text-[#0F766E] dark:text-[#2DD4BF]'
                      : 'border-transparent text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-[#F1F0EA]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
        </div>
      )}

      {/* Body */}
      <div className="p-4 sm:p-5 space-y-3">
        {activeTab === 'findings' && (
          <>
            {severityFilter !== 'all' && (
              <div className="flex items-center justify-between text-xs text-[#52525B] dark:text-[#A1A8B0]">
                <span>
                  Filtre actif : <strong>{SEVERITY_LABELS[severityFilter]}</strong> ({filteredFindings.length})
                </span>
                <button
                  type="button"
                  onClick={() => setSeverityFilter('all')}
                  className="text-[#0F766E] dark:text-[#2DD4BF] hover:underline cursor-pointer"
                >
                  Tout afficher
                </button>
              </div>
            )}

            <div className="space-y-2.5">
              {filteredFindings.map((f) => {
                const st = SEVERITY_STYLES[f.severity];
                const isOpen = expandedId === f.id;
                return (
                  <div
                    key={f.id}
                    className={`rounded-xl border overflow-hidden bg-white dark:bg-[#181E23] ${
                      isOpen ? st.border : 'border-[#E6E4DC] dark:border-[#232B31]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : f.id)}
                      className="w-full px-3.5 py-3 text-left flex items-start justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium">
                          <span className="font-mono text-[#71717A] dark:text-[#8B949E]">
                            {f.id}
                          </span>
                          <span className={st.text}>
                            {SEVERITY_LABELS[f.severity]}
                          </span>
                          <span className="text-[#A1A1AA] dark:text-[#525B63]">·</span>
                          <span className="font-semibold tabular-nums text-[#18181B] dark:text-[#F5F4EF]">
                            CVSS {f.cvssScore.toFixed(1)}
                          </span>
                          <span className="text-[#A1A1AA] dark:text-[#525B63]">·</span>
                          <span className="text-[#52525B] dark:text-[#A1A8B0]">
                            Priorité {f.remediationPriority}
                          </span>
                          {f.stride && (
                            <>
                              <span className="text-[#A1A1AA] dark:text-[#525B63]">·</span>
                              <span className="text-[#52525B] dark:text-[#A1A8B0]">
                                STRIDE {f.stride}
                              </span>
                            </>
                          )}
                        </div>
                        <div className="text-sm font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                          {f.title}
                        </div>
                        <div className="text-xs text-[#71717A] dark:text-[#8B949E] truncate">
                          {f.affectedComponent}
                          {f.owasp ? ` · ${f.owasp}` : ''}
                        </div>
                      </div>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-[#71717A] shrink-0 mt-1" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[#71717A] shrink-0 mt-1" />
                      )}
                    </button>

                    {isOpen && (
                      <div className="px-3.5 pb-4 pt-2 border-t border-[#EFEFE9] dark:border-[#232B31] space-y-3 text-xs sm:text-sm">
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-[#52525B] dark:text-[#9CA3AF]">
                          <span>{f.cvssVector}</span>
                          <span className="tabular-nums">
                            Impact: {f.impactScore.toFixed(1)}
                          </span>
                          <span className="tabular-nums">
                            Exploitabilité: {f.exploitabilityScore.toFixed(1)}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <div className="text-[11px] font-semibold uppercase tracking-wide text-[#52525B] dark:text-[#9CA3AF]">
                              Impact métier
                            </div>
                            <p className="text-xs sm:text-sm text-[#27272A] dark:text-[#D4D4D8] leading-relaxed">
                              {f.businessImpact}
                            </p>
                          </div>
                          <div className="space-y-1">
                            <div className="text-[11px] font-semibold uppercase tracking-wide text-[#52525B] dark:text-[#9CA3AF]">
                              Cause racine
                            </div>
                            <p className="text-xs sm:text-sm text-[#27272A] dark:text-[#D4D4D8] leading-relaxed">
                              {f.rootCause}
                            </p>
                          </div>
                        </div>

                        <div className="p-3 rounded-lg border border-[#CBE6DE] dark:border-[#1E413B] bg-[#F3FAF8] dark:bg-[#101F1D] space-y-1">
                          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#0F766E] dark:text-[#5EEAD4]">
                            Plan de remédiation ({f.remediationPriority})
                          </div>
                          <p className="text-xs sm:text-sm text-[#0D2B27] dark:text-[#DCFBF5] leading-relaxed">
                            {f.remediation}
                          </p>
                        </div>

                        {f.secureCodeFix && (
                          <div className="rounded-xl border border-[#CBE6DE] dark:border-[#1E413B] bg-[#F3FAF8] dark:bg-[#101F1D] overflow-hidden">
                            <div className="px-3 py-2 border-b border-[#CBE6DE] dark:border-[#1E413B] flex items-center justify-between gap-2 text-xs font-medium text-[#0F766E] dark:text-[#5EEAD4]">
                              <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                                <Code2 className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">
                                  {f.secureCodeFix.label}
                                </span>
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleCopyText(
                                    f.secureCodeFix!.afterCode,
                                    f.id
                                  )
                                }
                                className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                {copiedId === f.id ? (
                                  <>
                                    <Check className="w-3 h-3" />
                                    <span>Copié</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    <span>Copier</span>
                                  </>
                                )}
                              </button>
                            </div>
                            <pre className="p-3 text-xs font-mono text-[#0D2B27] dark:text-[#DCFBF5] overflow-x-auto leading-relaxed whitespace-pre">
                              {f.secureCodeFix.afterCode}
                            </pre>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {activeTab === 'stride' && (
          <div className="overflow-x-auto rounded-xl border border-[#E6E4DC] dark:border-[#232B31] bg-white dark:bg-[#181E23]">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E6E4DC] dark:border-[#232B31] bg-[#F3F2ED]/60 dark:bg-[#111519] text-[#52525B] dark:text-[#9CA3AF]">
                  <th className="px-3 py-2.5 font-semibold whitespace-nowrap">STRIDE</th>
                  <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Actif</th>
                  <th className="px-3 py-2.5 font-semibold">Scénario de menace</th>
                  <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Probabilité</th>
                  <th className="px-3 py-2.5 font-semibold">Mitigation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEFE9] dark:divide-[#232B31]">
                {report.strideMatrix.map((s, idx) => (
                  <tr key={idx} className="align-top">
                    <td className="px-3 py-2.5 font-medium text-[#0F766E] dark:text-[#2DD4BF] whitespace-nowrap">
                      {s.category} · {s.categoryLabel.split(' (')[0]}
                    </td>
                    <td className="px-3 py-2.5 text-[#3F3F46] dark:text-[#C9CDD2] whitespace-nowrap">
                      {s.targetAsset}
                    </td>
                    <td className="px-3 py-2.5 text-[#27272A] dark:text-[#E4E4E7] leading-relaxed">
                      {s.threat}
                    </td>
                    <td className="px-3 py-2.5 text-[#52525B] dark:text-[#A1A8B0] capitalize whitespace-nowrap">
                      {s.likelihood}
                    </td>
                    <td className="px-3 py-2.5 text-[#27272A] dark:text-[#E4E4E7] leading-relaxed">
                      {s.mitigation}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'methodology' && (
          <div className="space-y-3">
            {report.authorizedScanPlan.map((phase, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-xl border border-[#E6E4DC] dark:border-[#232B31] bg-white dark:bg-[#181E23] space-y-2"
              >
                <div className="text-sm font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                  <span className="text-[#0F766E] dark:text-[#2DD4BF] tabular-nums mr-1.5">
                    0{idx + 1}.
                  </span>
                  {phase.phase}
                </div>
                <p className="text-xs sm:text-sm text-[#3F3F46] dark:text-[#C9CDD2] leading-relaxed">
                  {phase.objective}
                </p>
                <p className="text-xs text-[#115E59] dark:text-[#5EEAD4]">
                  <strong>Périmètre autorisé :</strong> {phase.authorizedScopeRule}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[#EFEFE9] dark:border-[#232B31] text-xs">
                  <div>
                    <div className="font-semibold text-[#52525B] dark:text-[#9CA3AF] mb-1">
                      Garde-fous opérationnels
                    </div>
                    <ul className="space-y-1 text-[#3F3F46] dark:text-[#C9CDD2]">
                      {phase.safeguards.map((sg, i) => (
                        <li key={i}>• {sg}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="font-semibold text-[#52525B] dark:text-[#9CA3AF] mb-1">
                      Livrables / Preuves attendues
                    </div>
                    <ul className="space-y-1 text-[#3F3F46] dark:text-[#C9CDD2]">
                      {phase.expectedArtifacts.map((art, i) => (
                        <li key={i}>• {art}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'roadmap' && (
          <div className="space-y-2.5">
            {report.remediationRoadmap.map((step, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-xl border border-[#E6E4DC] dark:border-[#232B31] bg-white dark:bg-[#181E23] flex flex-col sm:flex-row sm:items-start gap-2.5 sm:gap-4"
              >
                <div className="shrink-0 sm:w-40">
                  <div className="text-xs font-bold text-[#0F766E] dark:text-[#2DD4BF]">
                    {step.priority}
                  </div>
                  <div className="text-[11px] text-[#71717A] dark:text-[#8B949E]">
                    {step.horizon}
                  </div>
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-xs sm:text-sm text-[#27272A] dark:text-[#E4E4E7] leading-relaxed">
                    {step.action}
                  </p>
                  {step.findingRefs.length > 0 && (
                    <div className="text-[11px] font-mono text-[#71717A] dark:text-[#8B949E]">
                      Constats liés : {step.findingRefs.join(', ')}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Actions Footer */}
      <div className="px-4 sm:px-5 py-3 border-t border-[#E6E4DC] dark:border-[#232B31] bg-[#F3F2ED]/60 dark:bg-[#111519] flex flex-wrap items-center gap-2">
        {report.exportShare && isSafeShareRawUrl(report.exportShare.rawUrl) ? (
          <>
            <a
              href={`${report.exportShare.rawUrl}?format=pdf`}
              download
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#115E59] transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>PDF (.pdf)</span>
            </a>
            <a
              href={`${report.exportShare.rawUrl}?format=docx`}
              download
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCDCD5] dark:border-[#2A3339] bg-white dark:bg-[#181E23] text-xs font-medium text-[#18181B] dark:text-[#F1F0EA] hover:border-[#0F766E] dark:hover:border-[#2DD4BF] transition-colors whitespace-nowrap shrink-0"
            >
              <FileText className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
              <span>Word (.docx)</span>
            </a>
            <a
              href={`${report.exportShare.rawUrl}?format=pptx`}
              download
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCDCD5] dark:border-[#2A3339] bg-white dark:bg-[#181E23] text-xs font-medium text-[#18181B] dark:text-[#F1F0EA] hover:border-[#0F766E] dark:hover:border-[#2DD4BF] transition-colors whitespace-nowrap shrink-0"
            >
              <Presentation className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
              <span>PowerPoint (.pptx)</span>
            </a>
          </>
        ) : null}

        <button
          type="button"
          onClick={handleDownloadMarkdown}
          className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            report.exportShare && isSafeShareRawUrl(report.exportShare.rawUrl)
              ? 'border border-[#DCDCD5] dark:border-[#2A3339] bg-white dark:bg-[#181E23] text-[#18181B] dark:text-[#F1F0EA] hover:border-[#0F766E] dark:hover:border-[#2DD4BF]'
              : 'bg-[#0F766E] text-white hover:bg-[#115E59]'
          }`}
        >
          <Download className="w-3.5 h-3.5" />
          <span>Télécharger (.md)</span>
        </button>

        <button
          type="button"
          onClick={() => void handleCopyText(markdown, '__report__')}
          className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCDCD5] dark:border-[#2A3339] bg-white dark:bg-[#181E23] text-xs font-medium text-[#18181B] dark:text-[#F1F0EA] hover:border-[#0F766E] dark:hover:border-[#2DD4BF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {copiedReport ? (
            <>
              <Check className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
              <span>Copié</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copier le rapport</span>
            </>
          )}
        </button>

        {!report.exportShare && onExportDeck && (
          <button
            type="button"
            onClick={() =>
              onExportDeck(
                `Sora, transforme le rapport d’audit « ${report.title} » en présentation complète téléchargeable (PDF, Word et PowerPoint) structurée par criticité CVSS v3.1 avec le plan de remédiation priorisé.`
              )
            }
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCDCD5] dark:border-[#2A3339] bg-white dark:bg-[#181E23] text-xs font-medium text-[#18181B] dark:text-[#F1F0EA] hover:border-[#0F766E] dark:hover:border-[#2DD4BF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
            <span>Exporter PDF / Word / PPT</span>
          </button>
        )}
      </div>
    </div>
  );
}
