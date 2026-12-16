import crypto from 'node:crypto';
import type { GoogleGenAI } from '@google/genai';
import type { PrototypeScreen } from '../src/types/sora.ts';

interface PrototypeKpi {
  label: string;
  value: string;
  delta?: string;
}

interface PrototypeCardOrRow {
  title: string;
  subtitle: string;
  badge?: string;
  metric?: string;
}

interface PrototypeChartBar {
  label: string;
  value: number; // 10..100
}

interface PrototypeScreenBlueprint {
  title: string;
  subtitle: string;
  screenType:
    | 'desktop-dashboard'
    | 'desktop-landing'
    | 'desktop-workspace'
    | 'mobile-flow'
    | 'architecture-diagram';
  brandName: string;
  urlBar: string;
  primaryColor: string;
  accentColor: string;
  navItems: string[];
  heroTitle: string;
  heroSubtitle: string;
  primaryCta: string;
  secondaryCta: string;
  kpis: PrototypeKpi[];
  items: PrototypeCardOrRow[];
  chartTitle?: string;
  chartBars?: PrototypeChartBar[];
  annotations: string[];
}

function escapeXml(input: unknown): string {
  const str = String(input ?? '');
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function truncateText(input: unknown, maxLen: number): string {
  const clean = String(input ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
}

function sanitizeHexColor(color: unknown, fallback: string): string {
  if (typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color.trim())) {
    return color.trim();
  }
  return fallback;
}

function slugify(value: string): string {
  return (
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'ecran'
  );
}

function renderDesktopDashboardSvg(bp: PrototypeScreenBlueprint): string {
  const primary = sanitizeHexColor(bp.primaryColor, '#0F766E');
  const accent = sanitizeHexColor(bp.accentColor, '#0284C7');
  const nav = (bp.navItems.length > 0 ? bp.navItems : ['Tableau de bord', 'Projets', 'Analytique', 'Utilisateurs', 'Paramètres']).slice(0, 6);
  const kpis = (bp.kpis.length > 0 ? bp.kpis : [
    { label: 'Utilisateurs actifs', value: '12 480', delta: '+18%' },
    { label: 'Performance API', value: '42 ms', delta: '99,9%' },
    { label: 'Taux de succès', value: '98,4%', delta: '+2,1%' },
    { label: 'Opérations / jour', value: '3 890', delta: '+11%' },
  ]).slice(0, 4);
  const items = (bp.items.length > 0 ? bp.items : [
    { title: 'Module principal opérationnel', subtitle: 'Synchronisation temps réel active', badge: 'Actif', metric: '99,9%' },
    { title: 'Pipeline automatisé', subtitle: 'Validation et déploiement continu', badge: 'Prêt', metric: '12 ms' },
    { title: 'Sécurité & contrôle d’accès', subtitle: 'Chiffrement et journalisation', badge: 'Vérifié', metric: '100%' },
    { title: 'Tableau analytique', subtitle: 'Rapports consolidés en direct', badge: 'En ligne', metric: '24/7' },
  ]).slice(0, 5);
  const bars = (bp.chartBars && bp.chartBars.length > 0 ? bp.chartBars : [
    { label: 'Lun', value: 58 },
    { label: 'Mar', value: 74 },
    { label: 'Mer', value: 66 },
    { label: 'Jeu', value: 88 },
    { label: 'Ven', value: 94 },
    { label: 'Sam', value: 79 },
    { label: 'Dim', value: 84 },
  ]).slice(0, 7);

  const navMarkup = nav
    .map((item, idx) => {
      const y = 148 + idx * 44;
      const isActive = idx === 0;
      return `
        <rect x="28" y="${y}" width="196" height="34" rx="8" fill="${isActive ? primary : 'transparent'}" fill-opacity="${isActive ? '0.14' : '0'}"/>
        <circle cx="46" cy="${y + 17}" r="4.5" fill="${isActive ? primary : '#94A3B8'}"/>
        <text x="60" y="${y + 22}" font-size="13.5" font-weight="${isActive ? '600' : '500'}" fill="${isActive ? primary : '#334155'}">${escapeXml(truncateText(item, 22))}</text>
      `;
    })
    .join('');

  const kpiMarkup = kpis
    .map((kpi, idx) => {
      const x = 276 + idx * 244;
      return `
        <rect x="${x}" y="200" width="228" height="104" rx="14" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1.2"/>
        <text x="${x + 18}" y="228" font-size="12.5" font-weight="500" fill="#64748B">${escapeXml(truncateText(kpi.label, 24))}</text>
        <text x="${x + 18}" y="266" font-size="25" font-weight="700" fill="#0F172A">${escapeXml(truncateText(kpi.value, 14))}</text>
        ${kpi.delta ? `<rect x="${x + 18}" y="276" width="76" height="20" rx="10" fill="${primary}" fill-opacity="0.12"/><text x="${x + 56}" y="290" text-anchor="middle" font-size="11.5" font-weight="600" fill="${primary}">${escapeXml(truncateText(kpi.delta, 10))}</text>` : ''}
      `;
    })
    .join('');

  const chartMarkup = bars
    .map((b, idx) => {
      const clamped = Math.max(12, Math.min(100, Number(b.value) || 50));
      const barH = Math.round((clamped / 100) * 145);
      const x = 298 + idx * 54;
      const y = 528 - barH;
      return `
        <rect x="${x}" y="${y}" width="32" height="${barH}" rx="7" fill="${idx === bars.length - 1 ? accent : primary}" fill-opacity="${idx === bars.length - 1 ? '0.92' : '0.82'}"/>
        <text x="${x + 16}" y="548" text-anchor="middle" font-size="11.5" font-weight="500" fill="#64748B">${escapeXml(truncateText(b.label, 6))}</text>
      `;
    })
    .join('');

  const rowsMarkup = items
    .map((item, idx) => {
      const y = 376 + idx * 54;
      return `
        <line x1="726" y1="${y}" x2="1220" y2="${y}" stroke="#F1F5F9" stroke-width="1"/>
        <text x="734" y="${y + 22}" font-size="13.5" font-weight="600" fill="#0F172A">${escapeXml(truncateText(item.title, 34))}</text>
        <text x="734" y="${y + 40}" font-size="12" fill="#64748B">${escapeXml(truncateText(item.subtitle, 44))}</text>
        ${item.badge ? `<rect x="1058" y="${y + 12}" width="78" height="24" rx="12" fill="${primary}" fill-opacity="0.12"/><text x="1097" y="${y + 28}" text-anchor="middle" font-size="11.5" font-weight="600" fill="${primary}">${escapeXml(truncateText(item.badge, 11))}</text>` : ''}
        ${item.metric ? `<text x="1212" y="${y + 29}" text-anchor="end" font-size="13" font-weight="700" fill="#0F172A">${escapeXml(truncateText(item.metric, 10))}</text>` : ''}
      `;
    })
    .join('');

  const footerAnnotations = (bp.annotations || []).slice(0, 3)
    .map((note, idx) => {
      const x = 36 + idx * 408;
      return `
        <rect x="${x}" y="728" width="392" height="52" rx="10" fill="#FFFFFF" stroke="#E2E8F0"/>
        <circle cx="${x + 20}" cy="754" r="10" fill="${primary}"/>
        <text x="${x + 20}" y="758" text-anchor="middle" font-size="11" font-weight="700" fill="#FFFFFF">${idx + 1}</text>
        <text x="${x + 38}" y="758" font-size="12.5" font-weight="500" fill="#334155">${escapeXml(truncateText(note, 52))}</text>
      `;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 800" width="1280" height="800" role="img" aria-label="${escapeXml(bp.title)}">
  <defs>
    <style>
      text { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, Helvetica, Arial, sans-serif; }
    </style>
  </defs>
  <rect width="1280" height="800" fill="#F1F5F9"/>
  <!-- Browser Window -->
  <rect x="20" y="18" width="1240" height="694" rx="18" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.5"/>
  <!-- Browser Chrome -->
  <path d="M20 36 Q20 18 38 18 L1242 18 Q1260 18 1260 36 L1260 66 L20 66 Z" fill="#FFFFFF"/>
  <line x1="20" y1="66" x2="1260" y2="66" stroke="#E2E8F0" stroke-width="1"/>
  <circle cx="46" cy="42" r="6" fill="#EF4444"/>
  <circle cx="66" cy="42" r="6" fill="#F59E0B"/>
  <circle cx="86" cy="42" r="6" fill="#10B981"/>
  <rect x="340" y="29" width="600" height="26" rx="13" fill="#F1F5F9" stroke="#E2E8F0"/>
  <text x="640" y="46" text-anchor="middle" font-size="12.5" fill="#475569">${escapeXml(truncateText(bp.urlBar || 'https://app.projet.dev/dashboard', 64))}</text>

  <!-- Left Sidebar -->
  <rect x="20" y="66" width="232" height="646" fill="#FFFFFF"/>
  <line x1="252" y1="66" x2="252" y2="712" stroke="#E2E8F0" stroke-width="1"/>
  <rect x="32" y="88" width="34" height="34" rx="10" fill="${primary}"/>
  <text x="49" y="110" text-anchor="middle" font-size="16" font-weight="700" fill="#FFFFFF">${escapeXml((bp.brandName || 'S').slice(0, 1).toUpperCase())}</text>
  <text x="76" y="103" font-size="15.5" font-weight="700" fill="#0F172A">${escapeXml(truncateText(bp.brandName, 18))}</text>
  <text x="76" y="119" font-size="11.5" fill="#64748B">Prototype · Sora Studio</text>
  ${navMarkup}

  <!-- Main Header -->
  <text x="276" y="112" font-size="24" font-weight="700" fill="#0F172A">${escapeXml(truncateText(bp.heroTitle, 52))}</text>
  <text x="276" y="138" font-size="14" fill="#475569">${escapeXml(truncateText(bp.heroSubtitle, 86))}</text>
  <rect x="920" y="92" width="144" height="38" rx="10" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
  <text x="992" y="116" text-anchor="middle" font-size="13" font-weight="600" fill="#334155">${escapeXml(truncateText(bp.secondaryCta || 'Exporter', 16))}</text>
  <rect x="1076" y="92" width="160" height="38" rx="10" fill="${primary}"/>
  <text x="1156" y="116" text-anchor="middle" font-size="13" font-weight="600" fill="#FFFFFF">${escapeXml(truncateText(bp.primaryCta || 'Nouvelle action', 18))}</text>
  <line x1="276" y1="172" x2="1236" y2="172" stroke="#E2E8F0" stroke-width="1"/>

  <!-- KPI Row -->
  ${kpiMarkup}

  <!-- Chart Panel -->
  <rect x="276" y="324" width="420" height="364" rx="16" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1.2"/>
  <text x="298" y="356" font-size="15.5" font-weight="700" fill="#0F172A">${escapeXml(truncateText(bp.chartTitle || 'Activité & performance', 34))}</text>
  <text x="298" y="376" font-size="12" fill="#64748B">Évolution hebdomadaire mesurée</text>
  <line x1="298" y1="528" x2="672" y2="528" stroke="#CBD5E1" stroke-width="1"/>
  ${chartMarkup}
  <rect x="298" y="576" width="376" height="88" rx="12" fill="#F8FAFC" stroke="#E2E8F0"/>
  <text x="316" y="604" font-size="13" font-weight="700" fill="#0F172A">Vue d’ensemble UX</text>
  <text x="316" y="626" font-size="12" fill="#475569">${escapeXml(truncateText(bp.subtitle, 54))}</text>
  <text x="316" y="646" font-size="12" fill="${primary}" font-weight="600">✓ Interface responsive prête pour le développement</text>

  <!-- Data Table / List Panel -->
  <rect x="712" y="324" width="524" height="364" rx="16" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1.2"/>
  <text x="734" y="356" font-size="15.5" font-weight="700" fill="#0F172A">Éléments &amp; modules clés</text>
  ${rowsMarkup}

  <!-- UX Annotations Bar -->
  ${footerAnnotations}
</svg>`;
}

function renderDesktopLandingSvg(bp: PrototypeScreenBlueprint): string {
  const primary = sanitizeHexColor(bp.primaryColor, '#0F766E');
  const accent = sanitizeHexColor(bp.accentColor, '#0284C7');
  const nav = (bp.navItems.length > 0 ? bp.navItems : ['Produit', 'Fonctionnalités', 'Architecture', 'Tarifs']).slice(0, 4);
  const cards = (bp.items.length > 0 ? bp.items : [
    { title: 'Rapide & modulaire', subtitle: 'Architecture moderne prête pour la production', badge: 'Core' },
    { title: 'Sécurité intégrée', subtitle: 'Authentification et contrôle d’accès natif', badge: 'Sécurité' },
    { title: 'Déploiement instantané', subtitle: 'Compatible GitHub, Docker et Cloud', badge: 'Cloud' },
  ]).slice(0, 3);
  const kpis = (bp.kpis.length > 0 ? bp.kpis : [
    { label: 'Temps de réponse', value: '< 50 ms' },
    { label: 'Disponibilité', value: '99,95%' },
    { label: 'Langages', value: 'Multi-stack' },
  ]).slice(0, 3);

  const navMarkup = nav
    .map((item, idx) => `<text x="${480 + idx * 124}" y="114" font-size="13.5" font-weight="500" fill="#334155">${escapeXml(truncateText(item, 15))}</text>`)
    .join('');

  const cardsMarkup = cards
    .map((card, idx) => {
      const x = 68 + idx * 388;
      return `
        <rect x="${x}" y="486" width="368" height="196" rx="16" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1.2"/>
        <rect x="${x + 22}" y="510" width="96" height="24" rx="12" fill="${primary}" fill-opacity="0.12"/>
        <text x="${x + 70}" y="526" text-anchor="middle" font-size="11.5" font-weight="600" fill="${primary}">${escapeXml(truncateText(card.badge || `Module ${idx + 1}`, 13))}</text>
        <text x="${x + 22}" y="566" font-size="17" font-weight="700" fill="#0F172A">${escapeXml(truncateText(card.title, 30))}</text>
        <text x="${x + 22}" y="594" font-size="13" fill="#475569">${escapeXml(truncateText(card.subtitle, 46))}</text>
        <text x="${x + 22}" y="652" font-size="12.5" font-weight="600" fill="${accent}">${escapeXml(truncateText(card.metric || 'Explorer le module →', 28))}</text>
      `;
    })
    .join('');

  const kpiStrip = kpis
    .map((k, idx) => {
      const x = 760 + idx * 150;
      return `
        <rect x="${x}" y="356" width="138" height="84" rx="12" fill="#FFFFFF" stroke="#E2E8F0"/>
        <text x="${x + 14}" y="384" font-size="11.5" fill="#64748B">${escapeXml(truncateText(k.label, 16))}</text>
        <text x="${x + 14}" y="420" font-size="20" font-weight="700" fill="#0F172A">${escapeXml(truncateText(k.value, 10))}</text>
      `;
    })
    .join('');

  const footerAnnotations = (bp.annotations || []).slice(0, 3)
    .map((note, idx) => {
      const x = 36 + idx * 408;
      return `
        <rect x="${x}" y="728" width="392" height="52" rx="10" fill="#FFFFFF" stroke="#E2E8F0"/>
        <circle cx="${x + 20}" cy="754" r="10" fill="${primary}"/>
        <text x="${x + 20}" y="758" text-anchor="middle" font-size="11" font-weight="700" fill="#FFFFFF">${idx + 1}</text>
        <text x="${x + 38}" y="758" font-size="12.5" font-weight="500" fill="#334155">${escapeXml(truncateText(note, 52))}</text>
      `;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 800" width="1280" height="800" role="img" aria-label="${escapeXml(bp.title)}">
  <defs>
    <style>
      text { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, Helvetica, Arial, sans-serif; }
    </style>
  </defs>
  <rect width="1280" height="800" fill="#F1F5F9"/>
  <rect x="20" y="18" width="1240" height="694" rx="18" fill="#FAF9F6" stroke="#CBD5E1" stroke-width="1.5"/>
  <path d="M20 36 Q20 18 38 18 L1242 18 Q1260 18 1260 36 L1260 66 L20 66 Z" fill="#FFFFFF"/>
  <line x1="20" y1="66" x2="1260" y2="66" stroke="#E2E8F0" stroke-width="1"/>
  <circle cx="46" cy="42" r="6" fill="#EF4444"/>
  <circle cx="66" cy="42" r="6" fill="#F59E0B"/>
  <circle cx="86" cy="42" r="6" fill="#10B981"/>
  <rect x="340" y="29" width="600" height="26" rx="13" fill="#F1F5F9" stroke="#E2E8F0"/>
  <text x="640" y="46" text-anchor="middle" font-size="12.5" fill="#475569">${escapeXml(truncateText(bp.urlBar || 'https://app.projet.dev', 64))}</text>

  <!-- Top Navigation Bar -->
  <rect x="20" y="66" width="1240" height="76" fill="#FFFFFF"/>
  <line x1="20" y1="142" x2="1260" y2="142" stroke="#E2E8F0" stroke-width="1"/>
  <rect x="68" y="88" width="34" height="34" rx="10" fill="${primary}"/>
  <text x="85" y="110" text-anchor="middle" font-size="16" font-weight="700" fill="#FFFFFF">${escapeXml((bp.brandName || 'P').slice(0, 1).toUpperCase())}</text>
  <text x="112" y="111" font-size="17" font-weight="700" fill="#0F172A">${escapeXml(truncateText(bp.brandName, 24))}</text>
  ${navMarkup}
  <rect x="1064" y="86" width="150" height="38" rx="10" fill="${primary}"/>
  <text x="1139" y="110" text-anchor="middle" font-size="13" font-weight="600" fill="#FFFFFF">${escapeXml(truncateText(bp.primaryCta || 'Commencer', 16))}</text>

  <!-- Hero Section -->
  <rect x="68" y="176" width="152" height="26" rx="13" fill="${primary}" fill-opacity="0.12"/>
  <text x="144" y="193" text-anchor="middle" font-size="11.5" font-weight="600" fill="${primary}">PROTOTYPE VISUEL</text>
  <text x="68" y="248" font-size="36" font-weight="800" fill="#0F172A">${escapeXml(truncateText(bp.heroTitle, 38))}</text>
  <text x="68" y="286" font-size="16" fill="#475569">${escapeXml(truncateText(bp.heroSubtitle, 64))}</text>
  <text x="68" y="312" font-size="14" fill="#64748B">${escapeXml(truncateText(bp.subtitle, 68))}</text>
  <rect x="68" y="348" width="192" height="46" rx="12" fill="${primary}"/>
  <text x="164" y="376" text-anchor="middle" font-size="14" font-weight="600" fill="#FFFFFF">${escapeXml(truncateText(bp.primaryCta || 'Démarrer maintenant', 20))}</text>
  <rect x="276" y="348" width="180" height="46" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.3"/>
  <text x="366" y="376" text-anchor="middle" font-size="14" font-weight="600" fill="#0F172A">${escapeXml(truncateText(bp.secondaryCta || 'Voir la démo', 18))}</text>

  <!-- Right Preview Card in Hero -->
  <rect x="740" y="174" width="474" height="284" rx="18" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
  <rect x="760" y="194" width="434" height="144" rx="12" fill="${primary}" fill-opacity="0.09"/>
  <text x="782" y="232" font-size="18" font-weight="700" fill="${primary}">${escapeXml(truncateText(bp.brandName, 26))}</text>
  <text x="782" y="260" font-size="13.5" fill="#334155">${escapeXml(truncateText(bp.title, 44))}</text>
  <rect x="782" y="284" width="160" height="32" rx="8" fill="${primary}"/>
  <text x="862" y="305" text-anchor="middle" font-size="12.5" font-weight="600" fill="#FFFFFF">Aperçu interactif</text>
  ${kpiStrip}

  <!-- Feature Cards -->
  ${cardsMarkup}

  <!-- UX Annotations -->
  ${footerAnnotations}
</svg>`;
}

function renderMobileFlowSvg(bp: PrototypeScreenBlueprint): string {
  const primary = sanitizeHexColor(bp.primaryColor, '#0F766E');
  const accent = sanitizeHexColor(bp.accentColor, '#0284C7');
  const items = (bp.items.length > 0 ? bp.items : [
    { title: 'Accueil rapide', subtitle: 'Navigation intuitive au pouce', badge: 'Écran 1', metric: '100%' },
    { title: 'Action principale', subtitle: 'Formulaire et suivi en direct', badge: 'Écran 2', metric: 'Live' },
    { title: 'Confirmation', subtitle: 'Historique et notifications', badge: 'Écran 3', metric: 'OK' },
  ]).slice(0, 3);
  const kpis = (bp.kpis.length > 0 ? bp.kpis : [
    { label: 'Score UX', value: '98/100' },
    { label: 'Latence', value: '38 ms' },
  ]).slice(0, 2);

  const phones = [0, 1, 2]
    .map((idx) => {
      const x = 112 + idx * 366;
      const item = items[idx] || items[0];
      const stepLabel = idx === 0 ? '1 · Accueil' : idx === 1 ? '2 · Détail & Action' : '3 · Suivi & Confirmation';
      return `
        <text x="${x + 162}" y="94" text-anchor="middle" font-size="14" font-weight="700" fill="#334155">${escapeXml(stepLabel)}</text>
        <rect x="${x}" y="108" width="324" height="588" rx="34" fill="#0F172A"/>
        <rect x="${x + 12}" y="120" width="300" height="564" rx="26" fill="#F8FAFC"/>
        <rect x="${x + 114}" y="130" width="96" height="16" rx="8" fill="#0F172A"/>
        <!-- Status & App Header -->
        <rect x="${x + 12}" y="156" width="300" height="54" fill="#FFFFFF"/>
        <text x="${x + 28}" y="188" font-size="15" font-weight="700" fill="#0F172A">${escapeXml(truncateText(bp.brandName, 18))}</text>
        <rect x="${x + 224}" y="170" width="72" height="24" rx="12" fill="${primary}" fill-opacity="0.14"/>
        <text x="${x + 260}" y="186" text-anchor="middle" font-size="11" font-weight="600" fill="${primary}">${escapeXml(truncateText(item.badge || `Vue ${idx + 1}`, 10))}</text>

        <!-- Highlight Card -->
        <rect x="${x + 26}" y="226" width="272" height="128" rx="16" fill="${idx === 1 ? accent : primary}"/>
        <text x="${x + 44}" y="262" font-size="17" font-weight="700" fill="#FFFFFF">${escapeXml(truncateText(item.title, 24))}</text>
        <text x="${x + 44}" y="288" font-size="12.5" fill="#E2E8F0">${escapeXml(truncateText(item.subtitle, 34))}</text>
        <rect x="${x + 44}" y="308" width="128" height="30" rx="8" fill="#FFFFFF"/>
        <text x="${x + 108}" y="328" text-anchor="middle" font-size="12" font-weight="700" fill="${idx === 1 ? accent : primary}">${escapeXml(truncateText(idx === 0 ? bp.primaryCta : idx === 1 ? 'Continuer' : 'Terminer', 14))}</text>

        <!-- Two Mobile Mini KPIs -->
        <rect x="${x + 26}" y="370" width="130" height="72" rx="12" fill="#FFFFFF" stroke="#E2E8F0"/>
        <text x="${x + 38}" y="394" font-size="11" fill="#64748B">${escapeXml(truncateText(kpis[0]?.label || 'Statut', 14))}</text>
        <text x="${x + 38}" y="424" font-size="18" font-weight="700" fill="#0F172A">${escapeXml(truncateText(kpis[0]?.value || 'Actif', 10))}</text>

        <rect x="${x + 168}" y="370" width="130" height="72" rx="12" fill="#FFFFFF" stroke="#E2E8F0"/>
        <text x="${x + 180}" y="394" font-size="11" fill="#64748B">${escapeXml(truncateText(kpis[1]?.label || 'Indicateur', 14))}</text>
        <text x="${x + 180}" y="424" font-size="18" font-weight="700" fill="#0F172A">${escapeXml(truncateText(kpis[1]?.value || '99%', 10))}</text>

        <!-- List Items -->
        <rect x="${x + 26}" y="458" width="272" height="62" rx="12" fill="#FFFFFF" stroke="#E2E8F0"/>
        <text x="${x + 42}" y="484" font-size="13" font-weight="600" fill="#0F172A">${escapeXml(truncateText(bp.navItems[idx] || item.title, 26))}</text>
        <text x="${x + 42}" y="504" font-size="11.5" fill="#64748B">Synchronisé avec le backend</text>

        <rect x="${x + 26}" y="532" width="272" height="62" rx="12" fill="#FFFFFF" stroke="#E2E8F0"/>
        <text x="${x + 42}" y="558" font-size="13" font-weight="600" fill="#0F172A">${escapeXml(truncateText(bp.annotations[idx] || 'Parcours utilisateur fluide', 26))}</text>
        <text x="${x + 42}" y="578" font-size="11.5" fill="#64748B">Validation instantanée</text>

        <!-- Bottom Mobile Tab Bar -->
        <rect x="${x + 12}" y="624" width="300" height="60" rx="16" fill="#FFFFFF" stroke="#E2E8F0"/>
        <circle cx="${x + 76}" cy="654" r="6" fill="${idx === 0 ? primary : '#CBD5E1'}"/>
        <circle cx="${x + 162}" cy="654" r="6" fill="${idx === 1 ? primary : '#CBD5E1'}"/>
        <circle cx="${x + 248}" cy="654" r="6" fill="${idx === 2 ? primary : '#CBD5E1'}"/>
      `;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 800" width="1280" height="800" role="img" aria-label="${escapeXml(bp.title)}">
  <defs>
    <style>
      text { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, Helvetica, Arial, sans-serif; }
    </style>
  </defs>
  <rect width="1280" height="800" fill="#F1F5F9"/>
  <text x="640" y="44" text-anchor="middle" font-size="22" font-weight="700" fill="#0F172A">${escapeXml(truncateText(bp.title, 58))}</text>
  <text x="640" y="68" text-anchor="middle" font-size="13.5" fill="#475569">${escapeXml(truncateText(bp.subtitle, 88))}</text>
  ${phones}
  <rect x="112" y="724" width="1056" height="54" rx="12" fill="#FFFFFF" stroke="#E2E8F0"/>
  <text x="640" y="756" text-anchor="middle" font-size="13" font-weight="500" fill="#334155">${escapeXml(truncateText(bp.annotations.join('  •  ') || 'Parcours mobile responsive conçu par Sora Studio', 110))}</text>
</svg>`;
}

function renderArchitectureDiagramSvg(bp: PrototypeScreenBlueprint): string {
  const primary = sanitizeHexColor(bp.primaryColor, '#0F766E');
  const accent = sanitizeHexColor(bp.accentColor, '#0284C7');
  const layers = (bp.items.length > 0 ? bp.items : [
    { title: 'Frontend Web & Mobile', subtitle: 'Interface utilisateur responsive & état local', badge: 'Couche UI' },
    { title: 'API & Logique Métier', subtitle: 'Routes REST/WebSocket, auth & validation', badge: 'Couche Service' },
    { title: 'Base de Données & Stockage', subtitle: 'Persistance, cache & sauvegardes', badge: 'Couche Données' },
    { title: 'CI/CD & Déploiement GitHub', subtitle: 'Tests automatisés, Docker & Cloud', badge: 'DevOps' },
  ]).slice(0, 4);

  const boxes = layers
    .map((layer, idx) => {
      const y = 148 + idx * 142;
      return `
        <rect x="120" y="${y}" width="1040" height="106" rx="16" fill="#FFFFFF" stroke="${idx === 1 ? primary : '#CBD5E1'}" stroke-width="${idx === 1 ? '2' : '1.4'}"/>
        <rect x="148" y="${y + 22}" width="150" height="28" rx="14" fill="${idx % 2 === 0 ? primary : accent}" fill-opacity="0.14"/>
        <text x="223" y="${y + 40}" text-anchor="middle" font-size="12" font-weight="700" fill="${idx % 2 === 0 ? primary : accent}">${escapeXml(truncateText(layer.badge || `Couche ${idx + 1}`, 18))}</text>
        <text x="322" y="${y + 44}" font-size="19" font-weight="700" fill="#0F172A">${escapeXml(truncateText(layer.title, 48))}</text>
        <text x="322" y="${y + 72}" font-size="14" fill="#475569">${escapeXml(truncateText(layer.subtitle, 82))}</text>
        ${idx < layers.length - 1 ? `<line x1="640" y1="${y + 106}" x2="640" y2="${y + 142}" stroke="${primary}" stroke-width="2.5" stroke-dasharray="5,4"/>` : ''}
      `;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 800" width="1280" height="800" role="img" aria-label="${escapeXml(bp.title)}">
  <defs>
    <style>
      text { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, Helvetica, Arial, sans-serif; }
    </style>
  </defs>
  <rect width="1280" height="800" fill="#F8FAFC"/>
  <text x="120" y="64" font-size="26" font-weight="800" fill="#0F172A">${escapeXml(truncateText(bp.title, 60))}</text>
  <text x="120" y="96" font-size="14.5" fill="#475569">${escapeXml(truncateText(bp.subtitle, 96))}</text>
  <line x1="120" y1="118" x2="1160" y2="118" stroke="#E2E8F0" stroke-width="1.5"/>
  ${boxes}
  <rect x="120" y="720" width="1040" height="54" rx="12" fill="#FFFFFF" stroke="#E2E8F0"/>
  <text x="640" y="752" text-anchor="middle" font-size="13" font-weight="600" fill="#334155">${escapeXml(truncateText(bp.annotations.join('  •  ') || bp.heroSubtitle, 110))}</text>
</svg>`;
}

export function renderPrototypeScreenSvg(bp: PrototypeScreenBlueprint): string {
  switch (bp.screenType) {
    case 'desktop-landing':
      return renderDesktopLandingSvg(bp);
    case 'mobile-flow':
      return renderMobileFlowSvg(bp);
    case 'architecture-diagram':
      return renderArchitectureDiagramSvg(bp);
    case 'desktop-workspace':
    case 'desktop-dashboard':
    default:
      return renderDesktopDashboardSvg(bp);
  }
}

export async function generatePrototypeScreens(
  ai: GoogleGenAI,
  options: {
    brief: string;
    primaryLanguage?: string;
    framework?: string;
    screenCount?: number;
  }
): Promise<PrototypeScreen[]> {
  const count = Math.max(2, Math.min(4, options.screenCount ?? 3));
  const prompt = `Conçois ${count} écrans de prototype visuel très lisibles et réalistes en français pour le projet suivant :
Demande de Babacar : ${options.brief}
Langage / stack envisagée : ${options.primaryLanguage || 'Automatique'} ${options.framework ? `(${options.framework})` : ''}

Règles strictes :
- Chaque écran doit refléter exactement le domaine fonctionnel demandé (labels réels, métriques crédibles, actions précises, aucun lorem ipsum).
- Varie les types d'écrans de manière complémentaire : par exemple 1 écran "desktop-landing" ou "desktop-dashboard", 1 écran "desktop-workspace" ou "desktop-dashboard", et 1 écran "mobile-flow" (ou "architecture-diagram" pour un projet backend/CLI/API).
- Choisis une palette harmonieuse avec primaryColor et accentColor en hexadécimal (#RRGGBB) à bon contraste.
- Remplis tous les textes de façon concise, claire et parfaitement lisible en français.`;

  const schema = {
    type: 'object',
    properties: {
      screens: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            subtitle: { type: 'string' },
            screenType: {
              type: 'string',
              enum: [
                'desktop-dashboard',
                'desktop-landing',
                'desktop-workspace',
                'mobile-flow',
                'architecture-diagram',
              ],
            },
            brandName: { type: 'string' },
            urlBar: { type: 'string' },
            primaryColor: { type: 'string' },
            accentColor: { type: 'string' },
            navItems: { type: 'array', items: { type: 'string' } },
            heroTitle: { type: 'string' },
            heroSubtitle: { type: 'string' },
            primaryCta: { type: 'string' },
            secondaryCta: { type: 'string' },
            kpis: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  label: { type: 'string' },
                  value: { type: 'string' },
                  delta: { type: 'string' },
                },
                required: ['label', 'value'],
              },
            },
            items: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  subtitle: { type: 'string' },
                  badge: { type: 'string' },
                  metric: { type: 'string' },
                },
                required: ['title', 'subtitle'],
              },
            },
            chartTitle: { type: 'string' },
            chartBars: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  label: { type: 'string' },
                  value: { type: 'number' },
                },
                required: ['label', 'value'],
              },
            },
            annotations: { type: 'array', items: { type: 'string' } },
          },
          required: [
            'title',
            'subtitle',
            'screenType',
            'brandName',
            'urlBar',
            'primaryColor',
            'accentColor',
            'navItems',
            'heroTitle',
            'heroSubtitle',
            'primaryCta',
            'secondaryCta',
            'kpis',
            'items',
            'annotations',
          ],
        },
      },
    },
    required: ['screens'],
  };

  let blueprints: PrototypeScreenBlueprint[] = [];
  const models = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
  let lastError: unknown;

  for (const model of models) {
    try {
      const interaction = await ai.interactions.create({
        model,
        input: prompt,
        system_instruction:
          'Tu es Sora, architecte produit & UX senior. Tu conçois des prototypes visuels ultra-clairs, lisibles et réalistes en français. Retourne uniquement un JSON conforme au schéma.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
      });
      const raw = interaction.output_text?.trim();
      if (!raw) throw new Error('Réponse vide du générateur de prototype.');
      const parsed = JSON.parse(raw) as { screens?: PrototypeScreenBlueprint[] };
      if (Array.isArray(parsed.screens) && parsed.screens.length > 0) {
        blueprints = parsed.screens.slice(0, count);
        break;
      }
    } catch (err) {
      lastError = err;
    }
  }

  if (blueprints.length === 0) {
    throw lastError instanceof Error
      ? lastError
      : new Error('Impossible de générer les écrans de prototype.');
  }

  const now = Date.now();
  return blueprints.map((bp, idx) => {
    const id = `proto-${crypto.randomBytes(6).toString('hex')}`;
    const svgContent = renderPrototypeScreenSvg(bp);
    const viewportLabel =
      bp.screenType === 'mobile-flow'
        ? 'Mobile Flow · 3 écrans'
        : bp.screenType === 'architecture-diagram'
        ? 'Architecture · 1280×800'
        : 'Desktop HD · 1280×800';
    return {
      id,
      title: bp.title || `Écran ${idx + 1}`,
      subtitle: bp.subtitle || '',
      screenType: bp.screenType,
      viewportLabel,
      annotations: Array.isArray(bp.annotations) ? bp.annotations.slice(0, 4) : [],
      svgContent,
      fileName: `${String(idx + 1).padStart(2, '0')}-${slugify(bp.title || `ecran-${idx + 1}`)}.svg`,
      createdAt: now,
    };
  });
}
