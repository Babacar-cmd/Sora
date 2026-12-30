import fs from 'node:fs';
import path from 'node:path';

export interface SoraSkillDefinition {
  name: string;
  description: string;
  version: string;
  category: string;
  triggers: string[];
  tools: string[];
  filePath: string;
  body: string;
}

const PREFERRED_ORDER: string[] = [
  'osint-recherche-numerique',
  'email-inventaire-messagerie',
  'telephone-analyse-activite',
  'pentest-ethique-architecture',
  'academie-piratage-ethique',
  'redaction-memoire-lmd',
  'musique-interpretation-vocale',
  'analyse-donnees-api-ia',
  'medias-documents-liens-publics',
  'comparatif-systemes-architecture',
  'droit-senegalais-ohada',
  'recherche-web-temps-reel',
  'reseaux-sociaux-medias-publics',
  'animation-panels-thematiques',
  'studio-code-github',
  'direction-artistique-design',
  'inventaire-clonage-liens',
  'inventaire-local-appareil',
  'reunions-google-meet',
  'participation-reunion-groupe',
  'pv-reunion-actions',
  'assistant-agenda-productivite',
  'redaction-courriers-emails',
  'memoire-documentaire-drive',
  'gestion-projet-agile',
  'finance-gestion-fcfa',
  'coaching-oratoire-negociation',
  'veille-intelligente',
  'traduction-fr-wolof-en',
  'devops-cloud-deploiement',
  'qa-tests-revue-code',
  'automatisation-workflows',
  'reponse-incident-crise',
  'carriere-cv-linkedin',
  'creation-contenu-linkedin-x',
  'prospection-vente-b2b',
  'tuteur-revisions-examens',
  'organisation-evenements-voyage',
  'analyse-image-verification-media',
];

const KEBAB_CASE_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

let cachedSkills: SoraSkillDefinition[] | null = null;

function unquoteYaml(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function parseFrontmatter(content: string): {
  meta: Record<string, string | string[]>;
  body: string;
} {
  const normalized = content.replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n')) {
    return { meta: {}, body: normalized.trim() };
  }
  const endIdx = normalized.indexOf('\n---\n', 4);
  if (endIdx === -1) {
    return { meta: {}, body: normalized.trim() };
  }

  const rawHeader = normalized.slice(4, endIdx);
  const body = normalized.slice(endIdx + 5).trim();
  const meta: Record<string, string | string[]> = {};
  let currentListKey: string | null = null;

  for (const line of rawHeader.split('\n')) {
    const listMatch = line.match(/^\s*-\s+(.*)$/);
    if (listMatch && currentListKey) {
      const existing = Array.isArray(meta[currentListKey])
        ? (meta[currentListKey] as string[])
        : [];
      existing.push(unquoteYaml(listMatch[1]));
      meta[currentListKey] = existing;
      continue;
    }

    const kvMatch = line.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
    if (!kvMatch) {
      currentListKey = null;
      continue;
    }
    const key = kvMatch[1].trim();
    const val = kvMatch[2].trim();
    if (!val) {
      meta[key] = [];
      currentListKey = key;
    } else {
      meta[key] = unquoteYaml(val);
      currentListKey = null;
    }
  }

  return { meta, body };
}

function resolveSkillsDir(): string {
  const candidates = [
    path.resolve(process.cwd(), 'skills'),
    path.resolve(path.dirname(process.argv[1] || process.cwd()), 'skills'),
  ];
  for (const dir of candidates) {
    try {
      if (fs.existsSync(dir) && fs.statSync(dir).isDirectory()) {
        return dir;
      }
    } catch {
      // try next candidate
    }
  }
  return candidates[0];
}

export function loadSoraSkills(forceReload = false): SoraSkillDefinition[] {
  if (cachedSkills && !forceReload) {
    return cachedSkills;
  }

  const skillsDir = resolveSkillsDir();
  const loaded: SoraSkillDefinition[] = [];

  try {
    if (!fs.existsSync(skillsDir)) {
      cachedSkills = [];
      return cachedSkills;
    }

    const entries = fs.readdirSync(skillsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const folderName = entry.name;
      if (!KEBAB_CASE_RE.test(folderName)) continue;

      const skillFile = path.join(skillsDir, folderName, 'SKILL.md');
      if (!fs.existsSync(skillFile)) continue;

      try {
        const raw = fs.readFileSync(skillFile, 'utf8');
        const { meta, body } = parseFrontmatter(raw);
        const name = typeof meta.name === 'string' ? meta.name.trim() : '';
        const description =
          typeof meta.description === 'string' ? meta.description.trim() : '';

        if (!name || name !== folderName || !description) {
          console.warn(
            `[skillsLoader] Compétence ignorée (frontmatter invalide ou nom != dossier) : skills/${folderName}/SKILL.md`
          );
          continue;
        }

        loaded.push({
          name,
          description,
          version: typeof meta.version === 'string' ? meta.version : '1.0.0',
          category: typeof meta.category === 'string' ? meta.category : 'general',
          triggers: Array.isArray(meta.triggers) ? meta.triggers : [],
          tools: Array.isArray(meta.tools) ? meta.tools : [],
          filePath: `skills/${folderName}/SKILL.md`,
          body,
        });
      } catch (err) {
        console.warn(
          `[skillsLoader] Lecture impossible pour skills/${folderName}/SKILL.md :`,
          err instanceof Error ? err.message : err
        );
      }
    }
  } catch (err) {
    console.warn(
      '[skillsLoader] Erreur de parcours du dossier skills/ :',
      err instanceof Error ? err.message : err
    );
  }

  loaded.sort((a, b) => {
    const ia = PREFERRED_ORDER.indexOf(a.name);
    const ib = PREFERRED_ORDER.indexOf(b.name);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.name.localeCompare(b.name, 'fr');
  });

  cachedSkills = loaded;
  return loaded;
}

export function formatSoraSkillsForPrompt(): string {
  const skills = loadSoraSkills();
  if (skills.length === 0) {
    return 'Aucune compétence externe chargée depuis skills/*/SKILL.md.';
  }

  const indexLines = skills.map(
    (s, idx) => `${idx + 1}. \`${s.name}\` (${s.category}) — ${s.description}`
  );

  const bodies = skills.map(
    (s) =>
      `### COMPÉTENCE : \`${s.name}\` (${s.filePath})\n${s.body}`
  );

  return [
    `CATALOGUE DES COMPÉTENCES CHARGÉES (${skills.length} fiches standardisées \`skills/*/SKILL.md\`)`,
    ...indexLines,
    '',
    'DIRECTIVES DÉTAILLÉES PAR COMPÉTENCE',
    ...bodies,
  ].join('\n\n');
}
