import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import type { GoogleGenAI } from '@google/genai';
import type {
  CodeProject,
  CodeProjectFile,
  GitHubDeploymentInfo,
  PrototypeScreen,
} from '../src/types/sora.ts';

function resolveProjectsRoot(): string {
  const candidates = [
    process.env.SORA_DATA_DIR
      ? path.resolve(process.env.SORA_DATA_DIR, 'projects')
      : path.resolve(process.cwd(), 'data', 'projects'),
    path.join(os.tmpdir(), 'sora-data', 'projects'),
  ];
  for (const dir of candidates) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.accessSync(dir, fs.constants.W_OK);
      return dir;
    } catch {
      // Try next writable directory
    }
  }
  return path.resolve(process.cwd(), 'data', 'projects');
}

const PROJECTS_ROOT = resolveProjectsRoot();
const PROJECT_ID_RE = /^proj-[a-f0-9]{12}$/;
export const MAX_FILES_PER_PROJECT = 150;
export const MAX_FILE_BYTES = 512 * 1024; // 512 KB per file

function slugifyProjectName(value: string): string {
  return (
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 56) || 'sora-project'
  );
}

/**
 * Strictly validates and normalizes a relative file path inside a code project
 * to prevent path traversal, Zip-Slip, or .git directory tampering.
 */
export function sanitizeProjectFilePath(rawPath: unknown): string | null {
  if (typeof rawPath !== 'string') return null;
  const trimmed = rawPath.trim();
  if (!trimmed || trimmed.startsWith('/') || trimmed.startsWith('\\') || trimmed.includes('\0')) {
    return null;
  }
  let normalized = trimmed.replace(/\\/g, '/');
  if (/^[a-zA-Z]:/.test(normalized)) return null;

  const segments = normalized.split('/').filter((seg) => seg.length > 0 && seg !== '.');
  if (segments.length === 0 || segments.length > 12) return null;

  for (const seg of segments) {
    if (seg === '..' || seg === '.git' || seg.includes('..') || seg.length > 120) {
      return null;
    }
    if (/[\x00-\x1f<>:"|?*]/.test(seg)) {
      return null;
    }
  }

  normalized = segments.join('/');
  return normalized;
}

function getProjectDir(projectId: string): string | null {
  if (!PROJECT_ID_RE.test(projectId)) return null;
  const resolved = path.resolve(PROJECTS_ROOT, projectId);
  if (!resolved.startsWith(PROJECTS_ROOT + path.sep)) return null;
  return resolved;
}

function getMetadataPath(projectId: string): string | null {
  const dir = getProjectDir(projectId);
  if (!dir) return null;
  const metaPath = path.resolve(dir, 'project.json');
  if (!metaPath.startsWith(dir + path.sep)) return null;
  return metaPath;
}

function computeProjectMetrics(files: CodeProjectFile[]): {
  totalFiles: number;
  totalBytes: number;
} {
  let totalBytes = 0;
  for (const f of files) {
    totalBytes += f.sizeBytes;
  }
  return { totalFiles: files.length, totalBytes };
}

function saveProjectToDisk(project: CodeProject): void {
  const dir = getProjectDir(project.id);
  const metaPath = getMetadataPath(project.id);
  if (!dir || !metaPath) {
    throw new Error('Identifiant de projet invalide.');
  }
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(metaPath, JSON.stringify(project, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  });
}

export function listCodeProjects(): CodeProject[] {
  try {
    if (!fs.existsSync(PROJECTS_ROOT)) return [];
    const entries = fs.readdirSync(PROJECTS_ROOT, { withFileTypes: true });
    const projects: CodeProject[] = [];
    for (const entry of entries) {
      if (!entry.isDirectory() || !PROJECT_ID_RE.test(entry.name)) continue;
      const proj = getCodeProjectById(entry.name);
      if (proj) projects.push(proj);
    }
    projects.sort((a, b) => b.updatedAt - a.updatedAt);
    return projects;
  } catch {
    return [];
  }
}

export function getCodeProjectById(projectId: string): CodeProject | null {
  const metaPath = getMetadataPath(projectId);
  if (!metaPath || !fs.existsSync(metaPath)) return null;
  try {
    const raw = fs.readFileSync(metaPath, 'utf8');
    const parsed = JSON.parse(raw) as CodeProject;
    if (!parsed || typeof parsed.id !== 'string' || !Array.isArray(parsed.files)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function deleteCodeProject(projectId: string): boolean {
  const dir = getProjectDir(projectId);
  if (!dir || !fs.existsSync(dir)) return false;
  fs.rmSync(dir, { recursive: true, force: true });
  return true;
}

export function updateCodeProjectFile(
  projectId: string,
  filePath: unknown,
  content: unknown,
  language?: string
): CodeProject | null {
  const project = getCodeProjectById(projectId);
  if (!project) return null;
  const cleanPath = sanitizeProjectFilePath(filePath);
  if (!cleanPath || typeof content !== 'string') return null;

  const byteLen = Buffer.byteLength(content, 'utf8');
  if (byteLen > MAX_FILE_BYTES) {
    throw new Error('Le fichier dépasse la taille maximale autorisée (512 Ko).');
  }

  const idx = project.files.findIndex((f) => f.path === cleanPath);
  if (idx >= 0) {
    project.files[idx] = {
      ...project.files[idx],
      content,
      language: language || project.files[idx].language,
      sizeBytes: byteLen,
    };
  } else {
    if (project.files.length >= MAX_FILES_PER_PROJECT) {
      throw new Error('Nombre maximal de fichiers atteint pour ce projet.');
    }
    project.files.push({
      path: cleanPath,
      language: language || inferLanguageFromPath(cleanPath),
      content,
      sizeBytes: byteLen,
    });
  }

  const metrics = computeProjectMetrics(project.files);
  project.totalFiles = metrics.totalFiles;
  project.totalBytes = metrics.totalBytes;
  project.updatedAt = Date.now();
  saveProjectToDisk(project);
  return project;
}

export function attachPrototypesToProject(
  projectId: string,
  prototypes: PrototypeScreen[]
): CodeProject | null {
  const project = getCodeProjectById(projectId);
  if (!project) return null;
  project.prototypes = prototypes;
  project.updatedAt = Date.now();
  saveProjectToDisk(project);
  return project;
}

export function saveProjectGitHubDeployment(
  projectId: string,
  deployment: GitHubDeploymentInfo
): CodeProject | null {
  const project = getCodeProjectById(projectId);
  if (!project) return null;
  project.githubDeployment = deployment;
  project.updatedAt = Date.now();
  saveProjectToDisk(project);
  return project;
}

export async function buildProjectZipBuffer(
  project: CodeProject,
  includePrototypes = true
): Promise<Buffer> {
  const zip = new JSZip();
  const rootFolder = zip.folder(project.slug || 'sora-project') ?? zip;

  for (const file of project.files) {
    const safePath = sanitizeProjectFilePath(file.path);
    if (!safePath) continue;
    rootFolder.file(safePath, file.content);
  }

  if (includePrototypes && Array.isArray(project.prototypes) && project.prototypes.length > 0) {
    const protoFolder = rootFolder.folder('prototypes');
    if (protoFolder) {
      for (const screen of project.prototypes) {
        const safeName = sanitizeProjectFilePath(screen.fileName);
        if (!safeName) continue;
        protoFolder.file(safeName, screen.svgContent);
      }
    }
  }

  return zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });
}

export function inferLanguageFromPath(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  const map: Record<string, string> = {
    '.ts': 'typescript',
    '.tsx': 'tsx',
    '.js': 'javascript',
    '.jsx': 'jsx',
    '.py': 'python',
    '.go': 'go',
    '.rs': 'rust',
    '.java': 'java',
    '.kt': 'kotlin',
    '.cs': 'csharp',
    '.cpp': 'cpp',
    '.c': 'c',
    '.h': 'c',
    '.php': 'php',
    '.rb': 'ruby',
    '.swift': 'swift',
    '.dart': 'dart',
    '.sql': 'sql',
    '.sol': 'solidity',
    '.html': 'html',
    '.css': 'css',
    '.scss': 'scss',
    '.json': 'json',
    '.yaml': 'yaml',
    '.yml': 'yaml',
    '.toml': 'toml',
    '.md': 'markdown',
    '.sh': 'bash',
    '.xml': 'xml',
  };
  if (path.basename(filePath).toLowerCase() === 'dockerfile') return 'dockerfile';
  return map[ext] || 'text';
}

interface GeneratedProjectPayload {
  name: string;
  description: string;
  primaryLanguage: string;
  languages: string[];
  framework: string;
  architectureSummary: string;
  setupCommands: string[];
  runCommands: string[];
  files: Array<{
    path: string;
    language?: string;
    description?: string;
    content: string;
  }>;
}

const CODE_PROJECT_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string', description: 'Nom clair et professionnel du projet' },
    description: { type: 'string', description: 'Résumé clair en français du projet généré' },
    primaryLanguage: { type: 'string', description: 'Langage principal (ex. TypeScript, Python, Go, Rust, Java, C#, PHP, Flutter/Dart, etc.)' },
    languages: {
      type: 'array',
      items: { type: 'string' },
      description: 'Liste des langages utilisés dans le projet',
    },
    framework: { type: 'string', description: 'Framework ou runtime principal' },
    architectureSummary: {
      type: 'string',
      description: 'Explication structurée en français de l’architecture logicielle et de l’organisation des dossiers',
    },
    setupCommands: {
      type: 'array',
      items: { type: 'string' },
      description: 'Commandes d’installation exactes',
    },
    runCommands: {
      type: 'array',
      items: { type: 'string' },
      description: 'Commandes de lancement et tests exactes',
    },
    files: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Chemin relatif propre (ex. src/index.ts, app/main.py, README.md)' },
          language: { type: 'string' },
          description: { type: 'string' },
          content: { type: 'string', description: 'Code source complet et prêt à exécuter, sans placeholder ni TODO vide' },
        },
        required: ['path', 'content'],
      },
    },
  },
  required: [
    'name',
    'description',
    'primaryLanguage',
    'languages',
    'framework',
    'architectureSummary',
    'setupCommands',
    'runCommands',
    'files',
  ],
};

export async function generateComplexCodeProject(
  ai: GoogleGenAI,
  options: {
    brief: string;
    primaryLanguage?: string;
    framework?: string;
    prototypes?: PrototypeScreen[];
  }
): Promise<CodeProject> {
  const protoContext =
    options.prototypes && options.prototypes.length > 0
      ? `\nÉcrans de prototype déjà validés à refléter fidèlement dans l'application :\n${options.prototypes
          .map((p, idx) => `${idx + 1}. ${p.title} (${p.screenType}) : ${p.subtitle} — Notes UX : ${p.annotations.join('; ')}`)
          .join('\n')}`
      : '';

  const userPrompt = `Développe un projet logiciel complet, propre, modulaire et prêt à exécuter pour Babacar.
Brief du projet : ${options.brief}
Langage souhaité : ${options.primaryLanguage || 'Choisis le meilleur langage adapté au besoin'}
Framework / stack souhaitée : ${options.framework || 'Meilleur standard moderne pour ce langage'}${protoContext}

Exigences de qualité d'ingénierie (STRICTES) :
1. Maîtrise complète du langage demandé (Python, TypeScript, JavaScript, Go, Rust, Java, C#, PHP, Ruby, C/C++, Kotlin, Swift, Dart/Flutter, SQL, Solidity, Bash, etc.).
2. Génère entre 8 et 18 fichiers complets et cohérents : point d'entrée, modules métiers séparés, modèles/types, routes ou contrôleurs, interface UI si applicable (ou page HTML/CSS/JS fonctionnelle), fichier de configuration des dépendances (package.json / requirements.txt / go.mod / Cargo.toml / pom.xml / composer.json / etc.), .env.example (SANS aucun secret réel), Dockerfile ou script de build, au moins 1 fichier de tests automatisés, et un README.md détaillé en français.
3. AUCUN code tronqué, AUCUN "// TODO: implement", AUCUNE clé API ni mot de passe en dur.
4. Si c'est une application web ou frontend, inclus un index.html fonctionnel ou une structure Vite/React/HTML propre pour que Babacar puisse prévisualiser ou lancer immédiatement.
5. Tous les chemins doivent être relatifs et propres (ex. src/main.ts, tests/app.test.ts, README.md).`;

  const models: Array<{ model: string; thinking: boolean }> = [
    { model: 'gemini-4-hydrogen', thinking: true },
    { model: 'gemini-3.5-flash-lite', thinking: false },
  ];

  let generated: GeneratedProjectPayload | null = null;
  let lastError: unknown;

  for (const attempt of models) {
    try {
      const interaction = await ai.interactions.create({
        model: attempt.model,
        input: userPrompt,
        system_instruction:
          'Tu es Sora, architecte logicielle principal (Principal Staff Engineer) polyglotte maîtrisant tous les langages de programmation modernes et historiques. Tu livres des projets complets, propres, sécurisés, testés et immédiatement exécutables. Retourne exclusivement le JSON conforme au schéma.',
        ...(attempt.thinking
          ? { generation_config: { thinking_level: 'high' as const } }
          : {}),
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: CODE_PROJECT_SCHEMA,
        },
      });
      const raw = interaction.output_text?.trim();
      if (!raw) throw new Error('Le moteur de génération de code a retourné une réponse vide.');
      const parsed = JSON.parse(raw) as GeneratedProjectPayload;
      if (parsed && Array.isArray(parsed.files) && parsed.files.length > 0) {
        generated = parsed;
        break;
      }
    } catch (err) {
      lastError = err;
    }
  }

  if (!generated) {
    throw lastError instanceof Error
      ? lastError
      : new Error('Impossible de générer le projet de code.');
  }

  const normalizedFiles: CodeProjectFile[] = [];
  const seenPaths = new Set<string>();

  for (const rawFile of generated.files.slice(0, MAX_FILES_PER_PROJECT)) {
    const safePath = sanitizeProjectFilePath(rawFile.path);
    if (!safePath || seenPaths.has(safePath)) continue;
    const content = typeof rawFile.content === 'string' ? rawFile.content : '';
    const sizeBytes = Buffer.byteLength(content, 'utf8');
    if (sizeBytes > MAX_FILE_BYTES) continue;
    seenPaths.add(safePath);
    normalizedFiles.push({
      path: safePath,
      language: rawFile.language || inferLanguageFromPath(safePath),
      description: rawFile.description,
      content,
      sizeBytes,
    });
  }

  if (normalizedFiles.length === 0) {
    throw new Error('Aucun fichier valide n’a pu être assemblé pour ce projet.');
  }

  const id = `proj-${crypto.randomBytes(6).toString('hex')}`;
  const slug = slugifyProjectName(generated.name || options.brief);
  const metrics = computeProjectMetrics(normalizedFiles);
  const now = Date.now();

  const project: CodeProject = {
    id,
    name: generated.name?.trim() || 'Projet Sora Studio',
    slug,
    description: generated.description?.trim() || options.brief.slice(0, 220),
    prompt: options.brief,
    primaryLanguage: generated.primaryLanguage || options.primaryLanguage || 'TypeScript',
    languages:
      Array.isArray(generated.languages) && generated.languages.length > 0
        ? generated.languages
        : [generated.primaryLanguage || 'TypeScript'],
    framework: generated.framework || options.framework || 'Standard',
    architectureSummary: generated.architectureSummary || '',
    setupCommands: Array.isArray(generated.setupCommands) ? generated.setupCommands : [],
    runCommands: Array.isArray(generated.runCommands) ? generated.runCommands : [],
    files: normalizedFiles,
    prototypes: options.prototypes ?? [],
    totalFiles: metrics.totalFiles,
    totalBytes: metrics.totalBytes,
    zipUrl: `/api/studio/projects/${id}/zip`,
    createdAt: now,
    updatedAt: now,
  };

  saveProjectToDisk(project);
  return project;
}

export function createClonedCodeProject(options: {
  name: string;
  description: string;
  sourceKind:
    | 'github'
    | 'workspace'
    | 'studio'
    | 'share'
    | 'zip-url'
    | 'local-folder';
  sourcePath: string;
  files: Array<{
    path: string;
    content: string;
    language?: string;
    description?: string;
  }>;
  architectureSummary?: string;
  setupCommands?: string[];
  runCommands?: string[];
  prototypes?: PrototypeScreen[];
}): CodeProject {
  const normalizedFiles: CodeProjectFile[] = [];
  const seenPaths = new Set<string>();
  const languageCounts = new Map<string, number>();

  for (const rawFile of options.files) {
    if (normalizedFiles.length >= MAX_FILES_PER_PROJECT) break;
    const safePath = sanitizeProjectFilePath(rawFile.path);
    if (!safePath || seenPaths.has(safePath)) continue;
    if (typeof rawFile.content !== 'string') continue;
    const sizeBytes = Buffer.byteLength(rawFile.content, 'utf8');
    if (sizeBytes > MAX_FILE_BYTES) continue;

    const lang = rawFile.language || inferLanguageFromPath(safePath);
    seenPaths.add(safePath);
    normalizedFiles.push({
      path: safePath,
      language: lang,
      description: rawFile.description,
      content: rawFile.content,
      sizeBytes,
    });

    if (lang !== 'json' && lang !== 'markdown' && lang !== 'text' && lang !== 'yaml') {
      languageCounts.set(lang, (languageCounts.get(lang) ?? 0) + 1);
    }
  }

  if (normalizedFiles.length === 0) {
    throw new Error(
      'Aucun fichier texte/code exploitable n’a été trouvé dans ce dossier ou chemin.'
    );
  }

  normalizedFiles.sort((a, b) => a.path.localeCompare(b.path));

  const rankedLangs = Array.from(languageCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([lang]) => formatLanguageLabel(lang));
  const primaryLanguage = rankedLangs[0] || 'Multi-langages';
  const languages =
    rankedLangs.length > 0 ? rankedLangs.slice(0, 6) : [primaryLanguage];

  const filePathsSet = new Set(normalizedFiles.map((f) => f.path.toLowerCase()));
  let framework = 'Projet cloné';
  if (filePathsSet.has('package.json')) framework = 'Node.js / JavaScript / TypeScript';
  else if (filePathsSet.has('requirements.txt') || filePathsSet.has('pyproject.toml')) framework = 'Python';
  else if (filePathsSet.has('go.mod')) framework = 'Go Module';
  else if (filePathsSet.has('cargo.toml')) framework = 'Rust / Cargo';
  else if (filePathsSet.has('pom.xml') || filePathsSet.has('build.gradle')) framework = 'Java / JVM';
  else if (filePathsSet.has('composer.json')) framework = 'PHP / Composer';
  else if (filePathsSet.has('pubspec.yaml')) framework = 'Dart / Flutter';

  const id = `proj-${crypto.randomBytes(6).toString('hex')}`;
  const slug = slugifyProjectName(options.name || 'projet-clone');
  const metrics = computeProjectMetrics(normalizedFiles);
  const now = Date.now();

  const project: CodeProject = {
    id,
    name: options.name.trim() || 'Projet cloné',
    slug,
    description: options.description.trim() || `Copie clonée depuis ${options.sourcePath}`,
    prompt: `Clonage de projet depuis : ${options.sourcePath}`,
    primaryLanguage,
    languages,
    framework,
    architectureSummary:
      options.architectureSummary ||
      `Projet cloné fidèlement depuis « ${options.sourcePath} » (${metrics.totalFiles} fichiers). Prêt pour inspection, édition, audit de sécurité, téléchargement ZIP et déploiement GitHub.`,
    setupCommands: options.setupCommands ?? [],
    runCommands: options.runCommands ?? [],
    files: normalizedFiles,
    prototypes: options.prototypes ?? [],
    totalFiles: metrics.totalFiles,
    totalBytes: metrics.totalBytes,
    zipUrl: `/api/studio/projects/${id}/zip`,
    clonedFrom: {
      sourceKind: options.sourceKind,
      sourcePath: options.sourcePath,
      clonedAt: now,
    },
    createdAt: now,
    updatedAt: now,
  };

  saveProjectToDisk(project);
  return project;
}

function formatLanguageLabel(lang: string): string {
  const labels: Record<string, string> = {
    typescript: 'TypeScript',
    tsx: 'TypeScript (TSX)',
    javascript: 'JavaScript',
    jsx: 'JavaScript (JSX)',
    python: 'Python',
    go: 'Go',
    rust: 'Rust',
    java: 'Java',
    kotlin: 'Kotlin',
    csharp: 'C#',
    cpp: 'C++',
    c: 'C',
    php: 'PHP',
    ruby: 'Ruby',
    swift: 'Swift',
    dart: 'Dart',
    sql: 'SQL',
    solidity: 'Solidity',
    html: 'HTML',
    css: 'CSS',
    scss: 'SCSS',
    bash: 'Bash',
    dockerfile: 'Docker',
  };
  return labels[lang] || lang;
}

export async function iterateOnCodeProject(
  ai: GoogleGenAI,
  projectId: string,
  instruction: string
): Promise<CodeProject> {
  const existing = getCodeProjectById(projectId);
  if (!existing) {
    throw new Error('Projet introuvable.');
  }

  const filesSnapshot = existing.files
    .map(
      (f) =>
        `--- FILE: ${f.path} (${f.language}) ---\n${f.content.slice(0, 12000)}`
    )
    .join('\n\n');

  const iterationSchema = {
    type: 'object',
    properties: {
      summary: { type: 'string' },
      updatedFiles: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            path: { type: 'string' },
            language: { type: 'string' },
            description: { type: 'string' },
            content: { type: 'string' },
          },
          required: ['path', 'content'],
        },
      },
      deletedPaths: {
        type: 'array',
        items: { type: 'string' },
      },
    },
    required: ['summary', 'updatedFiles'],
  };

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: `Projet existant : ${existing.name} (${existing.primaryLanguage} / ${existing.framework})
Demande d'évolution / correction de Babacar : ${instruction}

Code actuel du projet :
${filesSnapshot}

Retourne uniquement les fichiers modifiés ou nouvellement créés (avec leur contenu COMPLET, jamais de diff partiel) ainsi que les éventuels chemins à supprimer.`,
    system_instruction:
      'Tu es Sora, ingénieure logicielle senior polyglotte. Tu fais évoluer proprement des projets complexes existants en conservant la cohérence de tous les modules et tests.',
    generation_config: { thinking_level: 'high' },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: iterationSchema,
    },
  });

  const raw = interaction.output_text?.trim();
  if (!raw) throw new Error('Réponse vide lors de la mise à jour du projet.');
  const parsed = JSON.parse(raw) as {
    summary?: string;
    updatedFiles?: Array<{
      path: string;
      language?: string;
      description?: string;
      content: string;
    }>;
    deletedPaths?: string[];
  };

  const fileMap = new Map<string, CodeProjectFile>();
  for (const f of existing.files) {
    fileMap.set(f.path, f);
  }

  if (Array.isArray(parsed.deletedPaths)) {
    for (const dp of parsed.deletedPaths) {
      const safe = sanitizeProjectFilePath(dp);
      if (safe) fileMap.delete(safe);
    }
  }

  if (Array.isArray(parsed.updatedFiles)) {
    for (const uf of parsed.updatedFiles) {
      const safe = sanitizeProjectFilePath(uf.path);
      if (!safe || typeof uf.content !== 'string') continue;
      const sizeBytes = Buffer.byteLength(uf.content, 'utf8');
      if (sizeBytes > MAX_FILE_BYTES) continue;
      if (!fileMap.has(safe) && fileMap.size >= MAX_FILES_PER_PROJECT) continue;
      fileMap.set(safe, {
        path: safe,
        language: uf.language || inferLanguageFromPath(safe),
        description: uf.description,
        content: uf.content,
        sizeBytes,
      });
    }
  }

  const nextFiles = Array.from(fileMap.values()).sort((a, b) =>
    a.path.localeCompare(b.path)
  );
  const metrics = computeProjectMetrics(nextFiles);

  const updated: CodeProject = {
    ...existing,
    architectureSummary: parsed.summary
      ? `${existing.architectureSummary}\n\n• Mise à jour : ${parsed.summary}`.trim()
      : existing.architectureSummary,
    files: nextFiles,
    totalFiles: metrics.totalFiles,
    totalBytes: metrics.totalBytes,
    updatedAt: Date.now(),
  };

  saveProjectToDisk(updated);
  return updated;
}
