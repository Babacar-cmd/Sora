import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileJson,
  FileText,
  Globe,
  HardDrive,
  List,
  Network,
  Presentation,
  Scale,
  Server,
  ShieldCheck,
} from 'lucide-react';
import type {
  AssetCartographyResult,
  AssetGraphNode,
  AssetNodeKind,
  SecurityAuditSeverity,
} from '../types/sora';
import { SecurityAuditReportCard } from './SecurityAuditReportCard';

const KIND_META: Record<
  AssetNodeKind,
  { label: string; color: string; stroke: string; short: string }
> = {
  root: {
    label: 'Cible racine',
    color: '#0F766E',
    stroke: '#115E59',
    short: 'CIBLE',
  },
  ip: {
    label: 'Adresse IP',
    color: '#1D4ED8',
    stroke: '#1E40AF',
    short: 'IP',
  },
  subdomain: {
    label: 'Sous-domaine (CT)',
    color: '#0D9488',
    stroke: '#0F766E',
    short: 'SUB',
  },
  hostname: {
    label: 'Nom d’hôte / PTR',
    color: '#0369A1',
    stroke: '#075985',
    short: 'PTR',
  },
  asn_org: {
    label: 'Organisation / ASN',
    color: '#4338CA',
    stroke: '#3730A3',
    short: 'ORG',
  },
  cidr: {
    label: 'Bloc CIDR',
    color: '#6D28D9',
    stroke: '#5B21B6',
    short: 'CIDR',
  },
  dns_ns: {
    label: 'Serveur DNS (NS)',
    color: '#475569',
    stroke: '#334155',
    short: 'NS',
  },
  dns_mx: {
    label: 'Serveur Mail (MX)',
    color: '#64748B',
    stroke: '#475569',
    short: 'MX',
  },
  service: {
    label: 'Port / Service',
    color: '#B45309',
    stroke: '#92400E',
    short: 'SVC',
  },
  cve: {
    label: 'CVE potentielle',
    color: '#B91C1C',
    stroke: '#991B1B',
    short: 'CVE',
  },
};

const RISK_LABEL: Record<SecurityAuditSeverity, string> = {
  critique: 'Critique',
  élevée: 'Élevée',
  moyenne: 'Moyenne',
  faible: 'Faible',
};

const SOURCE_LABEL: Record<AssetGraphNode['source'], string> = {
  dns: 'DNS public',
  rdns: 'DNS inverse',
  ct_logs: 'Logs CT (crt.sh)',
  rdap: 'RDAP',
  passive_index: 'Index passif',
  nmap_import: 'Import hors-ligne',
  declared: 'Déclaré',
  web_posture: 'Posture web',
};

function isSafeShareRawUrl(url?: string): boolean {
  if (!url || typeof url !== 'string') return false;
  return url.startsWith('/api/shares/') && !url.includes('..');
}

function truncateLabel(text: string, max = 18): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

function computeRadialLayout(
  nodes: AssetGraphNode[],
  width: number,
  height: number
): Map<string, { x: number; y: number }> {
  const pos = new Map<string, { x: number; y: number }>();
  const cx = width / 2;
  const cy = height / 2;

  const roots = nodes.filter((n) => n.kind === 'root');
  const innerKinds: AssetNodeKind[] = ['ip', 'dns_ns', 'dns_mx', 'subdomain'];
  const inner = nodes.filter((n) => innerKinds.includes(n.kind));
  const outer = nodes.filter(
    (n) => n.kind !== 'root' && !innerKinds.includes(n.kind)
  );

  roots.forEach((n) => pos.set(n.id, { x: cx, y: cy }));

  const innerRx = Math.min(width, height) * 0.24;
  const innerRy = Math.min(width, height) * 0.22;
  inner.forEach((n, idx) => {
    const angle = (2 * Math.PI * idx) / Math.max(inner.length, 1) - Math.PI / 2;
    pos.set(n.id, {
      x: cx + Math.cos(angle) * innerRx,
      y: cy + Math.sin(angle) * innerRy,
    });
  });

  const outerRx = Math.min(width * 0.43, 355);
  const outerRy = Math.min(height * 0.41, 195);
  outer.forEach((n, idx) => {
    const angle = (2 * Math.PI * idx) / Math.max(outer.length, 1) - Math.PI / 2 + 0.18;
    pos.set(n.id, {
      x: cx + Math.cos(angle) * outerRx,
      y: cy + Math.sin(angle) * outerRy,
    });
  });

  return pos;
}

export interface AssetCartographyCardProps {
  data: AssetCartographyResult;
  onExportDeck?: (prompt: string) => void;
}

export function AssetCartographyCard({
  data,
  onExportDeck,
}: AssetCartographyCardProps) {
  type TabId = 'graph' | 'list' | 'report';
  const [activeTab, setActiveTab] = useState<TabId>('graph');
  const [kindFilter, setKindFilter] = useState<'all' | AssetNodeKind>('all');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    data.nodes[0]?.id ?? null
  );

  const SVG_W = 840;
  const SVG_H = 480;

  const visibleNodes = useMemo(() => {
    if (kindFilter === 'all') return data.nodes;
    return data.nodes.filter((n) => n.kind === 'root' || n.kind === kindFilter);
  }, [data.nodes, kindFilter]);

  const visibleIds = useMemo(
    () => new Set(visibleNodes.map((n) => n.id)),
    [visibleNodes]
  );

  const visibleEdges = useMemo(
    () =>
      data.edges.filter((e) => visibleIds.has(e.from) && visibleIds.has(e.to)),
    [data.edges, visibleIds]
  );

  const layout = useMemo(
    () => computeRadialLayout(visibleNodes, SVG_W, SVG_H),
    [visibleNodes]
  );

  const selectedNode = useMemo(
    () => data.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [data.nodes, selectedNodeId]
  );

  const nodeConnections = useMemo(() => {
    if (!selectedNode) return [];
    const byId = new Map(data.nodes.map((n) => [n.id, n]));
    return data.edges
      .filter((e) => e.from === selectedNode.id || e.to === selectedNode.id)
      .map((e) => ({
        edge: e,
        direction: e.from === selectedNode.id ? 'out' : 'in',
        peer: byId.get(e.from === selectedNode.id ? e.to : e.from),
      }))
      .filter((c) => Boolean(c.peer));
  }, [data.edges, data.nodes, selectedNode]);

  const presentKinds = useMemo(() => {
    const counts = new Map<AssetNodeKind, number>();
    for (const n of data.nodes) {
      if (n.kind === 'root') continue;
      counts.set(n.kind, (counts.get(n.kind) ?? 0) + 1);
    }
    return Array.from(counts.entries());
  }, [data.nodes]);

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${data.id}-cartographie.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const canDownloadShare =
    Boolean(data.exportShare) && isSafeShareRawUrl(data.exportShare?.rawUrl);

  return (
    <div className="mt-4 rounded-2xl border border-[#E2E0D8] dark:border-[#262E35] bg-[#FAF9F6] dark:bg-[#14191D] overflow-hidden">
      {/* Header */}
      <div className="px-4 sm:px-5 py-4 border-b border-[#E6E4DC] dark:border-[#232B31] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-medium text-[#0F766E] dark:text-[#2DD4BF]">
              {data.mode === 'offline_private_import' ? (
                <HardDrive className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Network className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                {data.mode === 'offline_private_import'
                  ? 'Import hors-ligne — Périmètre privé'
                  : 'Cartographie passive — Sources publiques'}
              </span>
              <span className="text-[#A1A1AA] dark:text-[#525B63]">·</span>
              <span className="font-mono text-[#52525B] dark:text-[#A1A8B0]">
                {data.target}
              </span>
            </div>
            <h4 className="text-base font-semibold tracking-tight text-[#18181B] dark:text-[#F5F4EF]">
              {data.title}
            </h4>
            <p className="text-xs sm:text-sm text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
              {data.summary}
            </p>
          </div>
          {data.auditReport && (
            <div className="shrink-0 px-3 py-1.5 rounded-lg border border-[#E6E4DC] dark:border-[#2A3339] bg-white dark:bg-[#181E23] text-xs font-semibold text-[#18181B] dark:text-[#F5F4EF] whitespace-nowrap capitalize">
              Risque : {data.auditReport.overallRiskLevel}
            </div>
          )}
        </div>

        {/* KPI row */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
          {[
            { label: 'Entités', val: data.nodes.length },
            { label: 'Relations', val: data.edges.length },
            { label: 'IPs', val: data.resolvedIps.length },
            { label: 'Sous-dom.', val: data.subdomains.length },
            { label: 'Services', val: data.servicesCount },
            { label: 'CVE', val: data.cves.length },
          ].map((item) => (
            <div
              key={item.label}
              className="px-2 py-2 rounded-xl border border-[#E6E4DC] dark:border-[#232B31] bg-white dark:bg-[#181E23]"
            >
              <div className="text-sm font-bold tabular-nums text-[#18181B] dark:text-[#F5F4EF]">
                {item.val}
              </div>
              <div className="text-[10px] text-[#71717A] dark:text-[#9CA3AF]">
                {item.label}
              </div>
            </div>
          ))}
        </div>

        {data.sourcesUsed.length > 0 && (
          <div className="text-[11px] text-[#52525B] dark:text-[#9CA3AF]">
            <strong className="text-[#18181B] dark:text-[#E5E7EB]">
              Sources :
            </strong>{' '}
            {data.sourcesUsed.join(' · ')}
          </div>
        )}

        <div className="flex items-start gap-2 text-[11px] text-[#52525B] dark:text-[#9CA3AF] leading-relaxed">
          <Scale className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0 mt-0.5" />
          <span>{data.legalBasis}</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="px-3 sm:px-5 pt-2 border-b border-[#E6E4DC] dark:border-[#232B31] flex items-center gap-1 overflow-x-auto no-scrollbar bg-[#F3F2ED]/60 dark:bg-[#111519]">
        {[
          { id: 'graph' as const, label: 'Graphe relationnel', icon: Network },
          { id: 'list' as const, label: `Entités (${data.nodes.length})`, icon: List },
          ...(data.auditReport
            ? [
                {
                  id: 'report' as const,
                  label: `Rapport CVSS (${data.auditReport.findings.length})`,
                  icon: ShieldCheck,
                },
              ]
            : []),
        ].map((tab) => {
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

      {/* Body */}
      <div className="p-4 sm:p-5 space-y-3">
        {activeTab === 'graph' && (
          <>
            {/* Node type filters */}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setKindFilter('all')}
                className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                  kindFilter === 'all'
                    ? 'border-[#0F766E] bg-[#0F766E] text-white'
                    : 'border-[#DCDCD5] dark:border-[#2A3339] bg-white dark:bg-[#181E23] text-[#52525B] dark:text-[#A1A8B0]'
                }`}
              >
                Tout ({data.nodes.length})
              </button>
              {presentKinds.map(([kind, count]) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() =>
                    setKindFilter((prev) => (prev === kind ? 'all' : kind))
                  }
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                    kindFilter === kind
                      ? 'border-[#0F766E] bg-[#F3FAF8] dark:bg-[#101F1D] text-[#0F766E] dark:text-[#2DD4BF]'
                      : 'border-[#DCDCD5] dark:border-[#2A3339] bg-white dark:bg-[#181E23] text-[#52525B] dark:text-[#A1A8B0]'
                  }`}
                >
                  {KIND_META[kind].short} ({count})
                </button>
              ))}
            </div>

            {/* Interactive SVG graph */}
            <div className="rounded-xl border border-[#E6E4DC] dark:border-[#232B31] bg-white dark:bg-[#0F1418] overflow-hidden">
              <svg
                viewBox={`0 0 ${SVG_W} ${SVG_H}`}
                className="w-full h-auto max-h-[440px] block select-none"
                role="img"
                aria-label={`Graphe relationnel des actifs pour ${data.target}`}
              >
                {/* Edges */}
                {visibleEdges.map((e) => {
                  const p1 = layout.get(e.from);
                  const p2 = layout.get(e.to);
                  if (!p1 || !p2) return null;
                  const isActive =
                    selectedNodeId === e.from || selectedNodeId === e.to;
                  return (
                    <line
                      key={e.id}
                      x1={p1.x}
                      y1={p1.y}
                      x2={p2.x}
                      y2={p2.y}
                      stroke={isActive ? '#0F766E' : '#CBD5E1'}
                      strokeOpacity={isActive ? 0.95 : 0.45}
                      strokeWidth={isActive ? 2 : 1}
                    />
                  );
                })}

                {/* Nodes */}
                {visibleNodes.map((n) => {
                  const pt = layout.get(n.id);
                  if (!pt) return null;
                  const meta = KIND_META[n.kind];
                  const isSelected = selectedNodeId === n.id;
                  const radius = n.kind === 'root' ? 24 : n.kind === 'ip' ? 16 : 12;
                  const fill =
                    n.risk === 'critique'
                      ? '#DC2626'
                      : n.risk === 'élevée'
                      ? '#EA580C'
                      : meta.color;
                  return (
                    <g
                      key={n.id}
                      transform={`translate(${pt.x}, ${pt.y})`}
                      onClick={() => setSelectedNodeId(n.id)}
                      className="cursor-pointer"
                    >
                      {isSelected && (
                        <circle
                          r={radius + 6}
                          fill="none"
                          stroke="#2DD4BF"
                          strokeWidth={2.5}
                          strokeDasharray="4 2"
                        />
                      )}
                      <circle
                        r={radius}
                        fill={fill}
                        stroke="#FFFFFF"
                        strokeWidth={2}
                      />
                      <text
                        y={3.5}
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize={n.kind === 'root' ? 9 : 7.5}
                        fontWeight={700}
                        className="font-mono"
                      >
                        {meta.short.slice(0, 4)}
                      </text>
                      <text
                        y={radius + 13}
                        textAnchor="middle"
                        fill="currentColor"
                        fontSize={9.5}
                        fontWeight={isSelected ? 700 : 500}
                        className="fill-[#18181B] dark:fill-[#E5E7EB]"
                      >
                        {truncateLabel(n.label, n.kind === 'root' ? 24 : 18)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Selected Node Inspector */}
            {selectedNode && (
              <div className="p-3.5 rounded-xl border border-[#CBE6DE] dark:border-[#1E413B] bg-[#F3FAF8] dark:bg-[#101F1D] space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {selectedNode.kind === 'ip' ||
                    selectedNode.kind === 'service' ? (
                      <Server className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                    ) : selectedNode.kind === 'cve' ? (
                      <AlertTriangle className="w-3.5 h-3.5 text-[#DC2626] dark:text-[#F87171] shrink-0" />
                    ) : (
                      <Globe className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                    )}
                    <span className="font-mono font-semibold text-[#0D2B27] dark:text-[#DCFBF5] break-all">
                      {selectedNode.label}
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-[#115E59] dark:text-[#5EEAD4]">
                    {KIND_META[selectedNode.kind].label} ·{' '}
                    {SOURCE_LABEL[selectedNode.source]}
                    {selectedNode.risk
                      ? ` · Risque ${RISK_LABEL[selectedNode.risk]}`
                      : ''}
                  </span>
                </div>
                {selectedNode.detail && (
                  <p className="text-[#115E59] dark:text-[#CCFBF1]">
                    {selectedNode.detail}
                  </p>
                )}
                {nodeConnections.length > 0 && (
                  <div className="pt-2 border-t border-[#CBE6DE] dark:border-[#1E413B] flex flex-wrap gap-1.5">
                    {nodeConnections.slice(0, 10).map((c) => (
                      <button
                        key={c.edge.id}
                        type="button"
                        onClick={() => c.peer && setSelectedNodeId(c.peer.id)}
                        className="px-2 py-0.5 rounded bg-white dark:bg-[#181E23] border border-[#CBE6DE] dark:border-[#244D46] text-[11px] text-[#0D2B27] dark:text-[#E5E7EB] hover:border-[#0F766E] cursor-pointer"
                      >
                        {c.direction === 'out' ? '→' : '←'} {c.edge.relation}{' '}
                        <span className="font-mono">
                          {truncateLabel(c.peer!.label, 22)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {activeTab === 'list' && (
          <div className="overflow-x-auto rounded-xl border border-[#E6E4DC] dark:border-[#232B31] bg-white dark:bg-[#181E23]">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E6E4DC] dark:border-[#232B31] bg-[#F3F2ED]/60 dark:bg-[#111519] text-[#52525B] dark:text-[#9CA3AF]">
                  <th className="px-3 py-2 font-semibold">Type</th>
                  <th className="px-3 py-2 font-semibold">Entité</th>
                  <th className="px-3 py-2 font-semibold">Détail</th>
                  <th className="px-3 py-2 font-semibold">Source</th>
                  <th className="px-3 py-2 font-semibold">Risque</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEFE9] dark:divide-[#232B31]">
                {data.nodes.map((n) => (
                  <tr
                    key={n.id}
                    onClick={() => {
                      setSelectedNodeId(n.id);
                      setActiveTab('graph');
                    }}
                    className="hover:bg-[#FAF9F6] dark:hover:bg-[#1D2429] cursor-pointer"
                  >
                    <td className="px-3 py-2 font-medium text-[#0F766E] dark:text-[#2DD4BF] whitespace-nowrap">
                      {KIND_META[n.kind].label}
                    </td>
                    <td className="px-3 py-2 font-mono text-[#18181B] dark:text-[#F5F4EF] break-all">
                      {n.label}
                    </td>
                    <td className="px-3 py-2 text-[#52525B] dark:text-[#A1A8B0]">
                      {n.detail || '—'}
                    </td>
                    <td className="px-3 py-2 text-[#52525B] dark:text-[#A1A8B0] whitespace-nowrap">
                      {SOURCE_LABEL[n.source]}
                    </td>
                    <td className="px-3 py-2 capitalize whitespace-nowrap text-[#52525B] dark:text-[#A1A8B0]">
                      {n.risk ? RISK_LABEL[n.risk] : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'report' && data.auditReport && (
          <SecurityAuditReportCard
            report={data.auditReport}
            onExportDeck={onExportDeck}
          />
        )}
      </div>

      {/* Actions Footer */}
      <div className="px-4 sm:px-5 py-3 border-t border-[#E6E4DC] dark:border-[#232B31] bg-[#F3F2ED]/60 dark:bg-[#111519] flex flex-wrap items-center gap-2">
        {canDownloadShare && data.exportShare && (
          <>
            <a
              href={`${data.exportShare.rawUrl}?format=pdf`}
              download
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#115E59] transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>PDF (.pdf)</span>
            </a>
            <a
              href={`${data.exportShare.rawUrl}?format=docx`}
              download
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCDCD5] dark:border-[#2A3339] bg-white dark:bg-[#181E23] text-xs font-medium text-[#18181B] dark:text-[#F1F0EA] hover:border-[#0F766E] dark:hover:border-[#2DD4BF] transition-colors whitespace-nowrap shrink-0"
            >
              <FileText className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
              <span>Word (.docx)</span>
            </a>
            <a
              href={`${data.exportShare.rawUrl}?format=pptx`}
              download
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCDCD5] dark:border-[#2A3339] bg-white dark:bg-[#181E23] text-xs font-medium text-[#18181B] dark:text-[#F1F0EA] hover:border-[#0F766E] dark:hover:border-[#2DD4BF] transition-colors whitespace-nowrap shrink-0"
            >
              <Presentation className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
              <span>PowerPoint (.pptx)</span>
            </a>
          </>
        )}

        <button
          type="button"
          onClick={handleDownloadJson}
          className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCDCD5] dark:border-[#2A3339] bg-white dark:bg-[#181E23] text-xs font-medium text-[#18181B] dark:text-[#F1F0EA] hover:border-[#0F766E] dark:hover:border-[#2DD4BF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FileJson className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
          <span>Graphe (.json)</span>
        </button>
      </div>
    </div>
  );
}
