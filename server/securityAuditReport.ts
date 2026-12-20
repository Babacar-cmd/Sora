import crypto from 'node:crypto';
import type {
  ActiveScanMethodologyPhase,
  SecurityAuditFindingItem,
  SecurityAuditRemediationStep,
  SecurityAuditReport,
  SecurityAuditSeverity,
  SecurityAuditType,
  StrideCategory,
  StrideThreatScenario,
} from '../src/types/sora.ts';
import { calculateCvssV31Score } from './securityAuditTools.ts';

export const AUDIT_TYPE_LABELS: Record<SecurityAuditType, string> = {
  web_passive: 'Audit passif de posture web',
  code_review: 'Analyse défensive de code source',
  stride_threat_model: 'Modélisation des menaces (STRIDE)',
  active_methodology: 'Méthodologie de scan actif autorisé',
  full_architecture: 'Audit d’architecture & pentest complet',
};

export const STRIDE_LABELS: Record<StrideCategory, string> = {
  S: 'Usurpation d’identité (Spoofing)',
  T: 'Altération des données (Tampering)',
  R: 'Répudiation (Repudiation)',
  I: 'Divulgation d’informations (Info Disclosure)',
  D: 'Déni de service (Denial of Service)',
  E: 'Élévation de privilèges (Elevation of Privilege)',
};

const DEFAULT_LEGAL_BASIS =
  'Audit conduit strictement à des fins défensives et d’amélioration continue, dans le respect du cadre légal sénégalais (Loi n° 2008-11 sur la cybercriminalité et Loi n° 2008-12 sur les données à caractère personnel) et avec autorisation écrite explicite du propriétaire du périmètre. Aucun outil d’exploitation, malware ni script malveillant n’est fourni.';

const SEVERITY_ORDER: Record<SecurityAuditSeverity, number> = {
  critique: 0,
  élevée: 1,
  moyenne: 2,
  faible: 3,
};

const DEFAULT_HORIZON_BY_PRIORITY: Record<'P0' | 'P1' | 'P2' | 'P3', string> = {
  P0: 'Immédiat (0 à 48 h)',
  P1: 'Court terme (1 à 2 semaines)',
  P2: 'Moyen terme (30 jours)',
  P3: 'Durcissement continu (60–90 jours)',
};

function toText(value: unknown, fallback = '', maxLen = 1200): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.trim();
  if (!cleaned) return fallback;
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1)}…` : cleaned;
}

function normalizeAuditType(raw: unknown): SecurityAuditType {
  const val = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (val in AUDIT_TYPE_LABELS) return val as SecurityAuditType;
  if (/stride|threat|menace/.test(val)) return 'stride_threat_model';
  if (/active|scan|ptes|method|méthod/.test(val)) return 'active_methodology';
  if (/code|sast|source|revue/.test(val)) return 'code_review';
  if (/web|posture|passif|dns|http/.test(val)) return 'web_passive';
  return 'full_architecture';
}

function normalizeStride(raw: unknown): StrideCategory | undefined {
  if (typeof raw !== 'string') return undefined;
  const v = raw.trim().toUpperCase();
  if (v === 'S' || v === 'T' || v === 'R' || v === 'I' || v === 'D' || v === 'E') {
    return v;
  }
  const low = raw.trim().toLowerCase();
  if (low.includes('spoof') || low.includes('usurp')) return 'S';
  if (low.includes('tamper') || low.includes('altér') || low.includes('alter')) return 'T';
  if (low.includes('repud') || low.includes('répud')) return 'R';
  if (low.includes('info') || low.includes('divulg')) return 'I';
  if (low.includes('denial') || low.includes('déni') || low.includes('dos')) return 'D';
  if (low.includes('elevat') || low.includes('élévat') || low.includes('privil')) return 'E';
  return undefined;
}

function cvssSeverityToAuditSeverity(
  sev: ReturnType<typeof calculateCvssV31Score>['severity']
): SecurityAuditSeverity {
  if (sev === 'Critique') return 'critique';
  if (sev === 'Élevée') return 'élevée';
  if (sev === 'Moyenne') return 'moyenne';
  return 'faible';
}

function priorityForSeverity(sev: SecurityAuditSeverity): 'P0' | 'P1' | 'P2' | 'P3' {
  if (sev === 'critique') return 'P0';
  if (sev === 'élevée') return 'P1';
  if (sev === 'moyenne') return 'P2';
  return 'P3';
}

function parseCvssVector(vector: string | undefined) {
  if (!vector || typeof vector !== 'string') return null;
  const upper = vector.toUpperCase();
  const pick = (key: string) => {
    const m = upper.match(new RegExp(`\\b${key}:([A-Z])\\b`));
    return m ? m[1] : undefined;
  };
  if (!pick('AV') && !pick('C') && !pick('I') && !pick('A')) return null;
  return {
    attackVector: pick('AV'),
    attackComplexity: pick('AC'),
    privilegesRequired: pick('PR'),
    userInteraction: pick('UI'),
    scope: pick('S'),
    confidentiality: pick('C'),
    integrity: pick('I'),
    availability: pick('A'),
  };
}

function normalizeLikelihood(raw: unknown): 'faible' | 'moyenne' | 'élevée' {
  const low = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (low.includes('elev') || low.includes('élev') || low === 'high') return 'élevée';
  if (low.includes('moy') || low === 'medium') return 'moyenne';
  return 'faible';
}

function normalizePriority(
  raw: unknown,
  fallbackSeverity: SecurityAuditSeverity
): 'P0' | 'P1' | 'P2' | 'P3' {
  const up = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  if (up === 'P0' || up === 'P1' || up === 'P2' || up === 'P3') return up;
  return priorityForSeverity(fallbackSeverity);
}

export interface RawSecurityAuditReportInput {
  title?: unknown;
  target?: unknown;
  auditType?: unknown;
  scope?: unknown;
  legalBasis?: unknown;
  executiveSummary?: unknown;
  findings?: unknown;
  strideMatrix?: unknown;
  authorizedScanPlan?: unknown;
  remediationRoadmap?: unknown;
}

export function buildSecurityAuditReport(
  input: RawSecurityAuditReportInput
): SecurityAuditReport {
  const auditType = normalizeAuditType(input.auditType);
  const target = toText(input.target, 'Périmètre autorisé', 180);
  const title = toText(
    input.title,
    `${AUDIT_TYPE_LABELS[auditType]} — ${target}`,
    160
  );
  const scope = toText(
    input.scope,
    'Analyse défensive limitée aux composants explicitement autorisés par le propriétaire du système.',
    500
  );
  const executiveSummary = toText(
    input.executiveSummary,
    'Synthèse structurée des risques identifiés, classés par criticité officielle CVSS v3.1 avec causes racines, impacts métiers et plan de remédiation priorisé.',
    900
  );

  const rawFindings = Array.isArray(input.findings) ? input.findings : [];
  const findings: SecurityAuditFindingItem[] = rawFindings
    .map((item, idx) => {
      if (!item || typeof item !== 'object') return null;
      const rec = item as Record<string, unknown>;
      const fTitle = toText(rec.title, '', 160);
      if (!fTitle) return null;

      // Compute official deterministic CVSS v3.1 score from vector or individual metrics
      const fromVector = parseCvssVector(
        typeof rec.cvssVector === 'string' ? rec.cvssVector : undefined
      );
      const cvssObj =
        rec.cvss && typeof rec.cvss === 'object'
          ? (rec.cvss as Record<string, unknown>)
          : null;

      const cvss = calculateCvssV31Score({
        attackVector:
          (typeof cvssObj?.attackVector === 'string'
            ? cvssObj.attackVector
            : undefined) ?? fromVector?.attackVector,
        attackComplexity:
          (typeof cvssObj?.attackComplexity === 'string'
            ? cvssObj.attackComplexity
            : undefined) ?? fromVector?.attackComplexity,
        privilegesRequired:
          (typeof cvssObj?.privilegesRequired === 'string'
            ? cvssObj.privilegesRequired
            : undefined) ?? fromVector?.privilegesRequired,
        userInteraction:
          (typeof cvssObj?.userInteraction === 'string'
            ? cvssObj.userInteraction
            : undefined) ?? fromVector?.userInteraction,
        scope:
          (typeof cvssObj?.scope === 'string' ? cvssObj.scope : undefined) ??
          fromVector?.scope,
        confidentiality:
          (typeof cvssObj?.confidentiality === 'string'
            ? cvssObj.confidentiality
            : undefined) ?? fromVector?.confidentiality,
        integrity:
          (typeof cvssObj?.integrity === 'string'
            ? cvssObj.integrity
            : undefined) ?? fromVector?.integrity,
        availability:
          (typeof cvssObj?.availability === 'string'
            ? cvssObj.availability
            : undefined) ?? fromVector?.availability,
      });

      const severity = cvssSeverityToAuditSeverity(cvss.severity);
      const stride = normalizeStride(rec.stride);

      let secureCodeFix: SecurityAuditFindingItem['secureCodeFix'];
      if (rec.secureCodeFix && typeof rec.secureCodeFix === 'object') {
        const fixRec = rec.secureCodeFix as Record<string, unknown>;
        const afterCode = toText(fixRec.afterCode, '', 2600);
        if (afterCode) {
          secureCodeFix = {
            label: toText(fixRec.label, 'Correctif de code sécurisé', 140),
            language: toText(fixRec.language, 'typescript', 32),
            beforePattern: toText(fixRec.beforePattern, '', 1200) || undefined,
            afterCode,
          };
        }
      }

      const out: SecurityAuditFindingItem = {
        id: `F-${String(idx + 1).padStart(2, '0')}`,
        title: fTitle,
        severity,
        cvssScore: cvss.baseScore,
        cvssVector: cvss.vectorString,
        impactScore: cvss.impactScore,
        exploitabilityScore: cvss.exploitabilityScore,
        owasp: toText(rec.owasp, '', 100) || undefined,
        stride,
        strideLabel: stride ? STRIDE_LABELS[stride] : undefined,
        affectedComponent: toText(rec.affectedComponent, target, 180),
        businessImpact: toText(
          rec.businessImpact,
          'Risque potentiel sur la confidentialité, l’intégrité ou la disponibilité du service.',
          700
        ),
        rootCause: toText(
          rec.rootCause,
          'Absence de contrôle défensif strict à la frontière de confiance concernée.',
          700
        ),
        remediation: toText(
          rec.remediation,
          'Mettre en place le contrôle serveur recommandé et valider par test automatisé.',
          800
        ),
        remediationPriority: normalizePriority(
          rec.remediationPriority,
          severity
        ),
        secureCodeFix,
      };
      return out;
    })
    .filter((x): x is SecurityAuditFindingItem => x !== null)
    .slice(0, 20);

  // Sort strictly by severity (Critique -> Faible), then CVSS descending
  findings.sort((a, b) => {
    const sevDiff = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
    if (sevDiff !== 0) return sevDiff;
    return b.cvssScore - a.cvssScore;
  });

  // Re-number IDs in final display order
  findings.forEach((f, idx) => {
    f.id = `F-${String(idx + 1).padStart(2, '0')}`;
  });

  const summaryBySeverity: Record<SecurityAuditSeverity, number> = {
    critique: 0,
    élevée: 0,
    moyenne: 0,
    faible: 0,
  };
  for (const f of findings) {
    summaryBySeverity[f.severity] += 1;
  }

  const overallRiskLevel: SecurityAuditSeverity =
    summaryBySeverity.critique > 0
      ? 'critique'
      : summaryBySeverity.élevée > 0
      ? 'élevée'
      : summaryBySeverity.moyenne > 0
      ? 'moyenne'
      : 'faible';

  const rawStride = Array.isArray(input.strideMatrix) ? input.strideMatrix : [];
  const strideMatrix: StrideThreatScenario[] = rawStride
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const rec = entry as Record<string, unknown>;
      const category = normalizeStride(rec.category) ?? 'I';
      const threat = toText(rec.threat, '', 500);
      const mitigation = toText(rec.mitigation, '', 500);
      if (!threat || !mitigation) return null;
      return {
        category,
        categoryLabel: STRIDE_LABELS[category],
        targetAsset: toText(rec.targetAsset, target, 140),
        threat,
        likelihood: normalizeLikelihood(rec.likelihood),
        mitigation,
      };
    })
    .filter((x): x is StrideThreatScenario => x !== null)
    .slice(0, 12);

  const rawScanPlan = Array.isArray(input.authorizedScanPlan)
    ? input.authorizedScanPlan
    : [];
  const authorizedScanPlan: ActiveScanMethodologyPhase[] = rawScanPlan
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const rec = entry as Record<string, unknown>;
      const phase = toText(rec.phase, '', 140);
      const objective = toText(rec.objective, '', 420);
      if (!phase || !objective) return null;
      return {
        phase,
        objective,
        authorizedScopeRule: toText(
          rec.authorizedScopeRule,
          'Autorisation écrite préalable requise (plages IP/domaines explicitement listés).',
          320
        ),
        safeguards: Array.isArray(rec.safeguards)
          ? rec.safeguards
              .map((s) => toText(s, '', 220))
              .filter(Boolean)
              .slice(0, 5)
          : ['Limitation de débit (rate limiting)', 'Fenêtre de test convenue avec l’équipe exploitation'],
        expectedArtifacts: Array.isArray(rec.expectedArtifacts)
          ? rec.expectedArtifacts
              .map((s) => toText(s, '', 220))
              .filter(Boolean)
              .slice(0, 5)
          : ['Journal horodaté des vérifications', 'Preuves non destructives'],
      };
    })
    .filter((x): x is ActiveScanMethodologyPhase => x !== null)
    .slice(0, 8);

  const rawRoadmap = Array.isArray(input.remediationRoadmap)
    ? input.remediationRoadmap
    : [];
  let remediationRoadmap: SecurityAuditRemediationStep[] = rawRoadmap
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const rec = entry as Record<string, unknown>;
      const action = toText(rec.action, '', 400);
      if (!action) return null;
      const pRaw =
        typeof rec.priority === 'string' ? rec.priority.trim().toUpperCase() : '';
      const priority: 'P0' | 'P1' | 'P2' | 'P3' =
        pRaw === 'P0' || pRaw === 'P1' || pRaw === 'P2' || pRaw === 'P3'
          ? pRaw
          : 'P1';
      return {
        priority,
        horizon: toText(
          rec.horizon,
          DEFAULT_HORIZON_BY_PRIORITY[priority],
          80
        ),
        action,
        findingRefs: Array.isArray(rec.findingRefs)
          ? rec.findingRefs
              .map((r) => toText(r, '', 20))
              .filter(Boolean)
              .slice(0, 8)
          : [],
      };
    })
    .filter((x): x is SecurityAuditRemediationStep => x !== null)
    .slice(0, 12);

  // Auto-generate prioritized roadmap from findings if none explicitly provided
  if (remediationRoadmap.length === 0 && findings.length > 0) {
    const groups: Record<'P0' | 'P1' | 'P2' | 'P3', SecurityAuditFindingItem[]> = {
      P0: [],
      P1: [],
      P2: [],
      P3: [],
    };
    for (const f of findings) {
      groups[f.remediationPriority].push(f);
    }
    remediationRoadmap = (['P0', 'P1', 'P2', 'P3'] as const)
      .filter((p) => groups[p].length > 0)
      .map((p) => ({
        priority: p,
        horizon: DEFAULT_HORIZON_BY_PRIORITY[p],
        action: groups[p]
          .slice(0, 3)
          .map((f) => `${f.title} : ${f.remediation}`)
          .join(' | '),
        findingRefs: groups[p].map((f) => f.id),
      }));
  }

  return {
    id: `sec-${crypto.randomBytes(5).toString('hex')}`,
    title,
    target,
    auditType,
    auditTypeLabel: AUDIT_TYPE_LABELS[auditType],
    scope,
    legalBasis: DEFAULT_LEGAL_BASIS,
    executiveSummary,
    overallRiskLevel,
    summaryBySeverity,
    findings,
    strideMatrix,
    authorizedScanPlan,
    remediationRoadmap,
    createdAt: Date.now(),
  };
}
