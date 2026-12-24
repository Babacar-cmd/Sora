import { type ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FolderGit2,
  FolderInput,
  FolderOpen,
  GitFork,
  Globe,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Rocket,
  Save,
  Search,
  Sparkles,
  Star,
  Terminal,
  Trash2,
} from 'lucide-react';
import type {
  CodeProject,
  GitHubAccountStatus,
  GitHubRepoSummary,
  PrototypeScreen,
} from '../types/sora';
import {
  getAuthHeaders,
  notifyAuthUnauthorized,
  setGithubSessionId,
} from '../utils/authSession';
import {
  downloadProjectZip,
  formatBytes,
} from '../utils/projectExport';
import { PrototypeGalleryCard } from './CodeProjectCard';

const SUPPORTED_LANGUAGES = [
  'Automatique (Sora choisit)',
  'TypeScript',
  'JavaScript',
  'Python',
  'Go',
  'Rust',
  'Java',
  'C#',
  'PHP',
  'Ruby',
  'C++',
  'C',
  'Kotlin',
  'Swift',
  'Dart / Flutter',
  'SQL',
  'Solidity',
  'Bash / DevOps',
];

type StudioStage = 'prototype' | 'code' | 'deploy';

interface CodeStudioPanelProps {
  projects: CodeProject[];
  selectedProjectId: string | null;
  initialStage?: StudioStage;
  onSelectProject: (projectId: string | null) => void;
  onProjectSaved: (project: CodeProject) => void;
  onProjectDeleted: (projectId: string) => void;
  onRefreshProjects: () => Promise<void>;
}

export function CodeStudioPanel({
  projects,
  selectedProjectId,
  initialStage = 'prototype',
  onSelectProject,
  onProjectSaved,
  onProjectDeleted,
  onRefreshProjects,
}: CodeStudioPanelProps) {
  const [stage, setStage] = useState<StudioStage>(initialStage);
  const [brief, setBrief] = useState('');
  const [selectedLanguage, setSelectedLanguage] = useState(
    'Automatique (Sora choisit)'
  );
  const [framework, setFramework] = useState('');

  // Prototype draft state (before creating a full code project)
  const [draftPrototypes, setDraftPrototypes] = useState<PrototypeScreen[]>([]);
  const [isGeneratingProto, setIsGeneratingProto] = useState(false);
  const [isBuildingProject, setIsBuildingProject] = useState(false);
  const [studioError, setStudioError] = useState<string | null>(null);
  const [studioNotice, setStudioNotice] = useState<string | null>(null);

  // Code viewer/editor & iterative evolution state
  const [selectedFilePath, setSelectedFilePath] = useState<string>('');
  const [fileDraftContent, setFileDraftContent] = useState<string>('');
  const [isSavingFile, setIsSavingFile] = useState(false);
  const [copiedFile, setCopiedFile] = useState(false);
  const [iterateInstruction, setIterateInstruction] = useState('');
  const [isIterating, setIsIterating] = useState(false);
  const [isZipping, setIsZipping] = useState(false);
  const [newFilePath, setNewFilePath] = useState('');
  const [showNewFileInput, setShowNewFileInput] = useState(false);

  // GitHub OAuth & Deployment state
  const [githubStatus, setGithubStatus] = useState<GitHubAccountStatus | null>(
    null
  );
  const [isConnectingGitHub, setIsConnectingGitHub] = useState(false);
  const [githubError, setGithubError] = useState<string | null>(null);
  const [repoName, setRepoName] = useState('');
  const [repoDescription, setRepoDescription] = useState('');
  const [repoPrivate, setRepoPrivate] = useState(true);
  const [branchName, setBranchName] = useState('main');
  const [commitMessage, setCommitMessage] = useState('');
  const [includePrototypesInDeploy, setIncludePrototypesInDeploy] =
    useState(true);
  const [enableGitHubPages, setEnableGitHubPages] = useState(false);
  const [isDeploying, setIsDeploying] = useState(false);
  const [copiedCallback, setCopiedCallback] = useState(false);
  const [showCallbackHelp, setShowCallbackHelp] = useState(false);

  // Clone from path, GitHub account, or local folder state
  const [cloneTab, setCloneTab] = useState<'path' | 'account'>('path');
  const [clonePath, setClonePath] = useState('');
  const [cloneName, setCloneName] = useState('');
  const [isCloning, setIsCloning] = useState(false);
  const [cloneError, setCloneError] = useState<string | null>(null);

  // GitHub account repository browser & batch cloner state
  const [ghAccountQuery, setGhAccountQuery] = useState('');
  const [ghAccountResolved, setGhAccountResolved] = useState('');
  const [ghIncludesPrivate, setGhIncludesPrivate] = useState(false);
  const [ghRepos, setGhRepos] = useState<GitHubRepoSummary[]>([]);
  const [ghRepoFilter, setGhRepoFilter] = useState('');
  const [isListingGhAccount, setIsListingGhAccount] = useState(false);
  const [cloningGhRepoName, setCloningGhRepoName] = useState<string | null>(null);
  const [isCloningAllGh, setIsCloningAllGh] = useState(false);
  const [ghAccountError, setGhAccountError] = useState<string | null>(null);
  const [ghAccountNotice, setGhAccountNotice] = useState<string | null>(null);

  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const el = folderInputRef.current;
    if (el) {
      el.setAttribute('webkitdirectory', '');
      el.setAttribute('directory', '');
    }
  }, []);

  useEffect(() => {
    setStage(initialStage);
  }, [initialStage]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId]
  );

  // Sync file viewer and GitHub form defaults when switching project
  useEffect(() => {
    if (!activeProject) {
      setSelectedFilePath('');
      setFileDraftContent('');
      return;
    }
    const preferred =
      activeProject.files.find((f) => f.path.toLowerCase() === 'readme.md') ||
      activeProject.files[0];
    if (
      !selectedFilePath ||
      !activeProject.files.some((f) => f.path === selectedFilePath)
    ) {
      setSelectedFilePath(preferred?.path || '');
      setFileDraftContent(preferred?.content || '');
    } else {
      const current = activeProject.files.find(
        (f) => f.path === selectedFilePath
      );
      if (current) setFileDraftContent(current.content);
    }

    setRepoName(activeProject.githubDeployment?.repoName || activeProject.slug);
    setRepoDescription(activeProject.description || '');
    setBranchName(activeProject.githubDeployment?.branch || 'main');
    setCommitMessage(
      `feat: déploiement complet de ${activeProject.name} via Sora Studio`
    );
  }, [activeProject, selectedFilePath]);

  const stopOAuthPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const fetchGitHubStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/github/status', {
        headers: getAuthHeaders(),
        credentials: 'include',
        cache: 'no-store',
      });
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as GitHubAccountStatus & {
        githubSessionId?: string | null;
      };
      if (data.githubSessionId) {
        setGithubSessionId(data.githubSessionId);
      } else if (!data.connected) {
        setGithubSessionId(null);
      }
      setGithubStatus(data);
    } catch {
      // Ignore transient network errors
    }
  }, []);

  useEffect(() => {
    void fetchGitHubStatus();
  }, [fetchGitHubStatus]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        if (typeof event.data.githubSessionId === 'string') {
          setGithubSessionId(event.data.githubSessionId);
        }
        stopOAuthPolling();
        popupRef.current = null;
        setIsConnectingGitHub(false);
        setGithubError(null);
        void fetchGitHubStatus();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopOAuthPolling();
        popupRef.current = null;
        setIsConnectingGitHub(false);
        setGithubError(
          typeof event.data.error === 'string'
            ? event.data.error
            : 'Échec de l’authentification GitHub.'
        );
      }
    };
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopOAuthPolling();
    };
  }, [fetchGitHubStatus, stopOAuthPolling]);

  const handleConnectGitHub = async () => {
    setGithubError(null);
    setIsConnectingGitHub(true);
    try {
      const res = await fetch('/api/github/auth/url', {
        headers: getAuthHeaders(),
        credentials: 'include',
        cache: 'no-store',
      });
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };
      if (!res.ok || !data.url) {
        setIsConnectingGitHub(false);
        setGithubError(
          data.error || 'Impossible de préparer la connexion GitHub.'
        );
        return;
      }

      const popup = window.open(
        data.url,
        'github_oauth_popup',
        'width=620,height=720'
      );
      if (!popup) {
        setIsConnectingGitHub(false);
        setGithubError(
          'Les fenêtres pop-up sont bloquées par votre navigateur. Autorisez les pop-ups pour connecter GitHub.'
        );
        return;
      }

      popupRef.current = popup;
      stopOAuthPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopOAuthPolling();
        popupRef.current = null;
        setIsConnectingGitHub(false);
        await fetchGitHubStatus();
      }, 500);
    } catch {
      setIsConnectingGitHub(false);
      setGithubError('Erreur réseau lors de la connexion GitHub.');
    }
  };

  const handleDisconnectGitHub = async () => {
    setGithubError(null);
    try {
      await fetch('/api/github/logout', {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include',
      });
      setGithubSessionId(null);
      await fetchGitHubStatus();
    } catch {
      setGithubError('Impossible de déconnecter GitHub.');
    }
  };

  const handleGeneratePrototypes = async () => {
    const cleanBrief = brief.trim() || activeProject?.prompt || '';
    if (cleanBrief.length < 4) {
      setStudioError(
        'Décrivez d’abord votre idée ou cahier des charges pour générer les captures de prototype.'
      );
      return;
    }
    setStudioError(null);
    setStudioNotice(null);
    setIsGeneratingProto(true);
    try {
      const res = await fetch('/api/studio/prototype', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          brief: cleanBrief,
          primaryLanguage:
            selectedLanguage === 'Automatique (Sora choisit)'
              ? activeProject?.primaryLanguage
              : selectedLanguage,
          framework: framework.trim() || activeProject?.framework || undefined,
          screenCount: 3,
          projectId: activeProject?.id,
        }),
      });
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        screens?: PrototypeScreen[];
        project?: CodeProject | null;
        error?: string;
      };
      if (!res.ok || !data.screens) {
        throw new Error(
          data.error || 'Impossible de générer les captures de prototype.'
        );
      }
      setDraftPrototypes(data.screens);
      if (data.project) {
        onProjectSaved(data.project);
      }
      setStudioNotice(
        `${data.screens.length} captures de prototype lisibles générées avec succès.`
      );
      setStage('prototype');
    } catch (err) {
      setStudioError(
        err instanceof Error ? err.message : 'Erreur de prototypage.'
      );
    } finally {
      setIsGeneratingProto(false);
    }
  };

  const handleBuildProject = async () => {
    const cleanBrief = brief.trim();
    if (cleanBrief.length < 4) {
      setStudioError(
        'Décrivez le projet complexe que Sora doit coder (fonctionnalités, cible, contraintes).'
      );
      return;
    }
    setStudioError(null);
    setStudioNotice(null);
    setIsBuildingProject(true);
    try {
      const res = await fetch('/api/studio/projects', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          brief: cleanBrief,
          primaryLanguage:
            selectedLanguage === 'Automatique (Sora choisit)'
              ? undefined
              : selectedLanguage,
          framework: framework.trim() || undefined,
          prototypes: draftPrototypes.length > 0 ? draftPrototypes : undefined,
          generatePrototypes: true,
        }),
      });
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        project?: CodeProject;
        error?: string;
      };
      if (!res.ok || !data.project) {
        throw new Error(
          data.error || 'Impossible de générer le projet complet.'
        );
      }
      onProjectSaved(data.project);
      onSelectProject(data.project.id);
      setDraftPrototypes([]);
      setStudioNotice(
        `Projet « ${data.project.name} » codé (${data.project.totalFiles} fichiers) — archive ZIP prête et déploiement GitHub disponible.`
      );
      setStage('code');
    } catch (err) {
      setStudioError(
        err instanceof Error ? err.message : 'Erreur de génération du projet.'
      );
    } finally {
      setIsBuildingProject(false);
    }
  };

  const handleSaveFile = async () => {
    if (!activeProject || !selectedFilePath) return;
    setIsSavingFile(true);
    setStudioError(null);
    try {
      const res = await fetch(
        `/api/studio/projects/${encodeURIComponent(activeProject.id)}/files`,
        {
          method: 'PUT',
          headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            path: selectedFilePath,
            content: fileDraftContent,
          }),
        }
      );
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        project?: CodeProject;
        error?: string;
      };
      if (!res.ok || !data.project) {
        throw new Error(data.error || 'Impossible d’enregistrer le fichier.');
      }
      onProjectSaved(data.project);
      setStudioNotice(`Fichier ${selectedFilePath} enregistré.`);
    } catch (err) {
      setStudioError(
        err instanceof Error ? err.message : 'Erreur de sauvegarde.'
      );
    } finally {
      setIsSavingFile(false);
    }
  };

  const handleCreateNewFile = async () => {
    if (!activeProject) return;
    const clean = newFilePath.trim();
    if (!clean) return;
    setIsSavingFile(true);
    setStudioError(null);
    try {
      const res = await fetch(
        `/api/studio/projects/${encodeURIComponent(activeProject.id)}/files`,
        {
          method: 'PUT',
          headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            path: clean,
            content: '',
          }),
        }
      );
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        project?: CodeProject;
        error?: string;
      };
      if (!res.ok || !data.project) {
        throw new Error(data.error || 'Chemin de fichier invalide.');
      }
      onProjectSaved(data.project);
      setSelectedFilePath(clean);
      setFileDraftContent('');
      setNewFilePath('');
      setShowNewFileInput(false);
    } catch (err) {
      setStudioError(
        err instanceof Error ? err.message : 'Impossible de créer le fichier.'
      );
    } finally {
      setIsSavingFile(false);
    }
  };

  const handleIterateProject = async () => {
    if (!activeProject || iterateInstruction.trim().length < 3) return;
    setIsIterating(true);
    setStudioError(null);
    setStudioNotice(null);
    try {
      const res = await fetch(
        `/api/studio/projects/${encodeURIComponent(activeProject.id)}/iterate`,
        {
          method: 'POST',
          headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ instruction: iterateInstruction.trim() }),
        }
      );
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        project?: CodeProject;
        error?: string;
      };
      if (!res.ok || !data.project) {
        throw new Error(data.error || 'Échec de l’évolution du projet.');
      }
      onProjectSaved(data.project);
      setIterateInstruction('');
      setStudioNotice(
        `Projet mis à jour (${data.project.totalFiles} fichiers). Le nouveau ZIP est prêt.`
      );
    } catch (err) {
      setStudioError(
        err instanceof Error ? err.message : 'Impossible de modifier le projet.'
      );
    } finally {
      setIsIterating(false);
    }
  };

  const handleDownloadZip = async () => {
    if (!activeProject) return;
    setIsZipping(true);
    setStudioError(null);
    try {
      await downloadProjectZip(activeProject.id, activeProject.slug);
    } catch (err) {
      setStudioError(
        err instanceof Error ? err.message : 'Erreur de téléchargement ZIP.'
      );
    } finally {
      setIsZipping(false);
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    try {
      const res = await fetch(
        `/api/studio/projects/${encodeURIComponent(projectId)}`,
        {
          method: 'DELETE',
          headers: getAuthHeaders(),
        }
      );
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      if (res.ok) {
        onProjectDeleted(projectId);
      }
    } catch {
      setStudioError('Impossible de supprimer ce projet.');
    }
  };

  const handleDeployToGitHub = async () => {
    if (!activeProject) return;
    setGithubError(null);
    setStudioNotice(null);
    setIsDeploying(true);
    try {
      const res = await fetch('/api/github/deploy', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          projectId: activeProject.id,
          repoName: repoName.trim() || activeProject.slug,
          description: repoDescription.trim(),
          isPrivate: repoPrivate,
          branch: branchName.trim() || 'main',
          commitMessage: commitMessage.trim(),
          includePrototypes: includePrototypesInDeploy,
          enablePages: enableGitHubPages,
        }),
      });
      if (res.status === 401) {
        const data = (await res.json().catch(() => ({}))) as {
          code?: string;
          error?: string;
        };
        if (data.code === 'UNAUTHORIZED') {
          notifyAuthUnauthorized();
          return;
        }
        setGithubError(
          data.error || 'Reconnectez votre compte GitHub pour déployer.'
        );
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        project?: CodeProject;
        error?: string;
      };
      if (!res.ok || !data.project) {
        throw new Error(data.error || 'Le déploiement GitHub a échoué.');
      }
      onProjectSaved(data.project);
      setStudioNotice(
        `Déployé avec succès sur GitHub (${data.project.githubDeployment?.owner}/${data.project.githubDeployment?.repoName}).`
      );
    } catch (err) {
      setGithubError(
        err instanceof Error ? err.message : 'Erreur lors du déploiement GitHub.'
      );
    } finally {
      setIsDeploying(false);
    }
  };

  const handleCloneFromPath = async () => {
    const clean = clonePath.trim();
    if (!clean) {
      setCloneError(
        'Indiquez un chemin ou une URL à cloner (ex. owner/repo, https://github.com/..., src/components, proj-... ou shr-...).'
      );
      return;
    }
    setCloneError(null);
    setStudioError(null);
    setStudioNotice(null);
    setIsCloning(true);
    try {
      const res = await fetch('/api/studio/clone', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          sourcePath: clean,
          customName: cloneName.trim() || undefined,
        }),
      });
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        project?: CodeProject;
        skippedCount?: number;
        status?: string;
        error?: string;
      };
      if (!res.ok || !data.project) {
        throw new Error(data.error || 'Impossible de cloner ce chemin.');
      }
      onProjectSaved(data.project);
      onSelectProject(data.project.id);
      setClonePath('');
      setCloneName('');
      setStage('code');
      setStudioNotice(
        `Projet « ${data.project.name} » cloné (${data.project.totalFiles} fichiers${
          data.skippedCount ? `, ${data.skippedCount} ignorés` : ''
        }). Archive ZIP et déploiement GitHub prêts.`
      );
    } catch (err) {
      setCloneError(
        err instanceof Error ? err.message : 'Erreur lors du clonage.'
      );
    } finally {
      setIsCloning(false);
    }
  };

  const handleLocalFolderSelected = async (
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;

    setCloneError(null);
    setStudioError(null);
    setStudioNotice(null);
    setIsCloning(true);

    const skippedDirs = new Set([
      '.git',
      'node_modules',
      'dist',
      'build',
      '.next',
      'coverage',
      '__pycache__',
      '.venv',
      'venv',
      '.cache',
    ]);
    const sensitiveFileRe =
      /^(\.env(\..+)?|\.(npmrc|netrc|pypirc|htpasswd)|id_(rsa|ed25519|ecdsa|dsa).*|.*\.(pem|key|p12|pfx|jks|keystore))$/i;
    const binaryExtRe =
      /\.(png|jpe?g|webp|gif|ico|bmp|mp4|webm|mov|mp3|wav|pdf|docx?|pptx?|xlsx?|zip|tar|gz|7z|woff2?|ttf|eot|exe|dll|so|dylib|bin|sqlite|db)$/i;

    try {
      const filesArr = Array.from(fileList);
      const firstRel =
        (filesArr[0] as File & { webkitRelativePath?: string })
          ?.webkitRelativePath || filesArr[0].name;
      const topFolder = firstRel.includes('/')
        ? firstRel.split('/')[0]
        : 'dossier-local';

      const collected: Array<{ path: string; content: string }> = [];
      let totalBytes = 0;

      for (const file of filesArr) {
        if (collected.length >= 150) break;
        const rawRel =
          (file as File & { webkitRelativePath?: string })
            .webkitRelativePath || file.name;
        const rel = rawRel.startsWith(`${topFolder}/`)
          ? rawRel.slice(topFolder.length + 1)
          : rawRel;
        if (!rel) continue;

        const segments = rel.split('/');
        if (segments.some((s) => skippedDirs.has(s.toLowerCase()))) continue;
        const base = segments[segments.length - 1];
        const lowerBase = base.toLowerCase();
        if (
          lowerBase !== '.env.example' &&
          lowerBase !== '.env.sample' &&
          lowerBase !== '.env.template' &&
          sensitiveFileRe.test(base)
        ) {
          continue;
        }
        if (binaryExtRe.test(base)) continue;
        if (file.size > 512 * 1024 || totalBytes + file.size > 8 * 1024 * 1024) {
          continue;
        }

        const text = await file.text();
        if (text.includes('\0')) continue;
        totalBytes += file.size;
        collected.push({ path: rel, content: text });
      }

      if (collected.length === 0) {
        throw new Error(
          'Aucun fichier source ou texte exploitable trouvé dans ce dossier.'
        );
      }

      const res = await fetch('/api/studio/clone-local', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          folderName: cloneName.trim() || topFolder,
          originalPathHint: topFolder,
          files: collected,
        }),
      });
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        project?: CodeProject;
        skippedCount?: number;
        error?: string;
      };
      if (!res.ok || !data.project) {
        throw new Error(
          data.error || 'Impossible de cloner ce dossier local.'
        );
      }

      onProjectSaved(data.project);
      onSelectProject(data.project.id);
      setCloneName('');
      setStage('code');
      setStudioNotice(
        `Dossier local « ${topFolder} » cloné (${data.project.totalFiles} fichiers). ZIP prêt et déploiement GitHub disponible.`
      );
    } catch (err) {
      setCloneError(
        err instanceof Error
          ? err.message
          : 'Erreur lors du clonage du dossier local.'
      );
    } finally {
      setIsCloning(false);
      if (folderInputRef.current) {
        folderInputRef.current.value = '';
      }
    }
  };

  const handleListGitHubAccount = async (overrideAccount?: string) => {
    const rawAccount = (overrideAccount ?? ghAccountQuery).trim();
    if (!rawAccount) {
      setGhAccountError(
        'Indiquez un nom de compte ou une URL GitHub (ex. babacarmbow ou https://github.com/vercel).'
      );
      return;
    }
    if (overrideAccount) {
      setGhAccountQuery(overrideAccount);
    }
    setGhAccountError(null);
    setGhAccountNotice(null);
    setIsListingGhAccount(true);
    try {
      const res = await fetch(
        `/api/studio/github/repos?account=${encodeURIComponent(rawAccount)}&includeForks=true`,
        {
          headers: getAuthHeaders(),
          credentials: 'include',
          cache: 'no-store',
        }
      );
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        account?: string;
        includesPrivate?: boolean;
        repositories?: GitHubRepoSummary[];
        error?: string;
      };
      if (!res.ok || !Array.isArray(data.repositories)) {
        throw new Error(
          data.error || 'Impossible de lister les projets de ce compte GitHub.'
        );
      }
      setGhAccountResolved(data.account || rawAccount);
      setGhIncludesPrivate(Boolean(data.includesPrivate));
      setGhRepos(data.repositories);
      setGhRepoFilter('');
      setGhAccountNotice(
        data.repositories.length > 0
          ? `${data.repositories.length} projet${
              data.repositories.length > 1 ? 's' : ''
            } trouvé${data.repositories.length > 1 ? 's' : ''} sur « ${
              data.account || rawAccount
            } »${data.includesPrivate ? ' (dépôts privés inclus)' : ''}.`
          : `Aucun dépôt accessible trouvé sur « ${data.account || rawAccount} ».`
      );
    } catch (err) {
      setGhRepos([]);
      setGhAccountError(
        err instanceof Error
          ? err.message
          : 'Impossible de charger les projets de ce compte GitHub.'
      );
    } finally {
      setIsListingGhAccount(false);
    }
  };

  const handleCloneSingleGitHubRepo = async (repo: GitHubRepoSummary) => {
    const account = ghAccountResolved || ghAccountQuery.trim();
    if (!account) return;
    setGhAccountError(null);
    setGhAccountNotice(null);
    setCloningGhRepoName(repo.name);
    try {
      const res = await fetch('/api/studio/github/clone-account', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          account,
          repoNames: [repo.name],
        }),
      });
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        clonedProjects?: CodeProject[];
        failedRepos?: Array<{ name: string; error: string }>;
        error?: string;
      };
      if (!res.ok || !Array.isArray(data.clonedProjects)) {
        throw new Error(data.error || `Impossible de cloner ${repo.name}.`);
      }
      if (data.clonedProjects.length === 0) {
        throw new Error(
          data.failedRepos?.[0]?.error || `Impossible de cloner ${repo.name}.`
        );
      }
      const cloned = data.clonedProjects[0];
      onProjectSaved(cloned);
      onSelectProject(cloned.id);
      setStage('code');
      setStudioNotice(
        `Dépôt « ${cloned.name} » cloné (${cloned.totalFiles} fichiers). Archive ZIP et déploiement GitHub prêts.`
      );
    } catch (err) {
      setGhAccountError(
        err instanceof Error ? err.message : 'Erreur lors du clonage du dépôt.'
      );
    } finally {
      setCloningGhRepoName(null);
    }
  };

  const handleCloneAllGitHubRepos = async () => {
    const account = ghAccountResolved || ghAccountQuery.trim();
    if (!account) return;
    setGhAccountError(null);
    setGhAccountNotice(null);
    setIsCloningAllGh(true);
    try {
      const res = await fetch('/api/studio/github/clone-account', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          account,
          cloneAll: true,
          includeForks: true,
          offset: 0,
          limit: 25,
        }),
      });
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        clonedProjects?: CodeProject[];
        failedRepos?: Array<{ name: string; error: string }>;
        hasMore?: boolean;
        totalListed?: number;
        error?: string;
      };
      if (!res.ok || !Array.isArray(data.clonedProjects)) {
        throw new Error(
          data.error || 'Impossible de cloner tous les projets de ce compte.'
        );
      }
      for (const proj of data.clonedProjects) {
        onProjectSaved(proj);
      }
      if (data.clonedProjects.length > 0) {
        onSelectProject(data.clonedProjects[0].id);
        setStage('code');
        const failInfo =
          data.failedRepos && data.failedRepos.length > 0
            ? ` (${data.failedRepos.length} ignoré(s)/échec(s))`
            : '';
        const moreInfo = data.hasMore
          ? ` — premier lot de ${data.clonedProjects.length} sur ${data.totalListed ?? ''} dépôts`
          : '';
        setStudioNotice(
          `${data.clonedProjects.length} projet(s) du compte « ${account} » cloné(s) avec succès${failInfo}${moreInfo}.`
        );
      } else {
        throw new Error(
          data.failedRepos?.[0]?.error ||
            'Aucun dépôt n’a pu être cloné sur ce compte.'
        );
      }
    } catch (err) {
      setGhAccountError(
        err instanceof Error ? err.message : 'Échec du clonage complet.'
      );
    } finally {
      setIsCloningAllGh(false);
    }
  };

  const filteredGhRepos = useMemo(() => {
    const q = ghRepoFilter.trim().toLowerCase();
    if (!q) return ghRepos;
    return ghRepos.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.description || '').toLowerCase().includes(q) ||
        (r.language || '').toLowerCase().includes(q)
    );
  }, [ghRepos, ghRepoFilter]);

  const activeScreens =
    draftPrototypes.length > 0
      ? draftPrototypes
      : activeProject?.prototypes ?? [];

  const activeFile = activeProject?.files.find(
    (f) => f.path === selectedFilePath
  );
  const fileHasChanges =
    activeFile !== undefined && fileDraftContent !== activeFile.content;
  const hasRootHtml = Boolean(
    activeProject?.files.some((f) => f.path.toLowerCase() === 'index.html')
  );
  const browserCallbackUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/auth/callback`
      : '/auth/callback';
  const serverCallbackUrl = githubStatus?.callbackUrl || browserCallbackUrl;
  const callbackMismatch = Boolean(
    githubStatus?.callbackUrl &&
      typeof window !== 'undefined' &&
      githubStatus.callbackUrl !== browserCallbackUrl
  );
  const displayCallbackUrl = serverCallbackUrl;

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-6">
      {/* Studio Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-[#0F766E] dark:text-[#2DD4BF]">
            Studio Code Polyglotte · Sora
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[#18181B] dark:text-[#F5F4EF]">
            Prototypage, Développement &amp; Déploiement GitHub
          </h1>
          <p className="mt-1.5 text-sm text-[#52525B] dark:text-[#A1A8B0] max-w-2xl">
            Concevez des captures de prototype lisibles, codez des projets
            complexes dans tous les langages, téléchargez le dossier complet en
            ZIP et déployez directement sur le compte GitHub de Babacar.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void onRefreshProjects()}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border border-[#DCDAD1] dark:border-[#2C353C] bg-white dark:bg-[#161C20] text-[#3F3F46] dark:text-[#D4D4D8] hover:border-[#0F766E] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Actualiser
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectProject(null);
              setDraftPrototypes([]);
              setStage('prototype');
            }}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-[#0F766E] text-white hover:bg-[#115E59] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Nouveau projet
          </button>
        </div>
      </div>

      {/* Saved projects strip */}
      {projects.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {projects.map((p) => {
            const isSelected = p.id === activeProject?.id;
            return (
              <div
                key={p.id}
                className={`shrink-0 inline-flex items-center gap-2 pl-3 pr-2 py-2 rounded-xl border text-xs transition-colors ${
                  isSelected
                    ? 'bg-[#0F766E]/10 dark:bg-[#2DD4BF]/15 border-[#0F766E] dark:border-[#2DD4BF] text-[#0F766E] dark:text-[#5EEAD4] font-semibold'
                    : 'bg-white dark:bg-[#151B1F] border-[#E4E2DA] dark:border-[#262F35] text-[#3F3F46] dark:text-[#D4D4D8] hover:border-[#0F766E]/60'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectProject(p.id)}
                  className="inline-flex items-center gap-2 cursor-pointer"
                >
                  <Code2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="max-w-[180px] truncate">{p.name}</span>
                  <span className="text-[10px] opacity-75">
                    ({p.primaryLanguage})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteProject(p.id)}
                  aria-label={`Supprimer ${p.name}`}
                  className="p-1 rounded-md opacity-60 hover:opacity-100 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Brief & Polyglot Generator Card */}
      <section className="rounded-2xl bg-white dark:bg-[#151B1F] border border-[#E4E2DA] dark:border-[#262F35] p-4 sm:p-6 shadow-[0_6px_22px_rgba(24,24,27,0.04)] space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 space-y-1.5">
            <label
              htmlFor="studio-brief"
              className="block text-xs font-semibold text-[#3F3F46] dark:text-[#D4D4D8]"
            >
              Cahier des charges du projet à prototyper et coder
            </label>
            <textarea
              id="studio-brief"
              rows={3}
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
              placeholder="Ex. : Une plateforme SaaS de gestion de clinique à Dakar avec tableau de bord médecin, dossiers patients, rendez-vous, API REST sécurisée, base PostgreSQL, tests unitaires et Docker..."
              className="w-full rounded-xl bg-[#FAF9F6] dark:bg-[#101518] border border-[#DCDAD1] dark:border-[#2C353C] px-3.5 py-2.5 text-sm text-[#18181B] dark:text-[#F5F4EF] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#0F766E] dark:focus:border-[#2DD4BF]"
            />
          </div>

          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
            <div>
              <label
                htmlFor="studio-lang"
                className="block text-xs font-semibold text-[#3F3F46] dark:text-[#D4D4D8] mb-1.5"
              >
                Langage de programmation (tous langages)
              </label>
              <select
                id="studio-lang"
                value={selectedLanguage}
                onChange={(e) => setSelectedLanguage(e.target.value)}
                className="w-full min-h-[42px] rounded-xl bg-[#FAF9F6] dark:bg-[#101518] border border-[#DCDAD1] dark:border-[#2C353C] px-3 py-2 text-sm text-[#18181B] dark:text-[#F5F4EF] focus:outline-none focus:border-[#0F766E]"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="studio-framework"
                className="block text-xs font-semibold text-[#3F3F46] dark:text-[#D4D4D8] mb-1.5"
              >
                Framework / Architecture (optionnel)
              </label>
              <input
                id="studio-framework"
                type="text"
                value={framework}
                onChange={(e) => setFramework(e.target.value)}
                placeholder="Ex. FastAPI, React + Node, Spring Boot, Laravel, Flutter, Gin..."
                className="w-full min-h-[42px] rounded-xl bg-[#FAF9F6] dark:bg-[#101518] border border-[#DCDAD1] dark:border-[#2C353C] px-3 py-2 text-sm text-[#18181B] dark:text-[#F5F4EF] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#0F766E]"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => void handleGeneratePrototypes()}
            disabled={isGeneratingProto || isBuildingProject}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl border border-[#0F766E] text-[#0F766E] dark:text-[#2DD4BF] dark:border-[#2DD4BF] hover:bg-[#0F766E]/10 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {isGeneratingProto ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ImageIcon className="w-4 h-4" />
            )}
            {isGeneratingProto
              ? 'Génération des captures...'
              : '1. Prototyper (captures lisibles)'}
          </button>

          <button
            type="button"
            onClick={() => void handleBuildProject()}
            disabled={isBuildingProject || isGeneratingProto}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-gradient-to-b from-[#117E75] to-[#0D665F] text-white hover:from-[#0F766E] hover:to-[#0B554F] disabled:opacity-60 shadow-[0_6px_18px_rgba(15,118,110,0.22)] transition-all cursor-pointer"
          >
            {isBuildingProject ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            {isBuildingProject
              ? 'Sora code le projet complet...'
              : '2. Coder le projet complet + ZIP'}
          </button>
        </div>

        {studioError && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
          >
            {studioError}
          </div>
        )}
        {studioNotice && (
          <div className="rounded-xl bg-[#0F766E]/10 dark:bg-[#2DD4BF]/10 border border-[#0F766E]/25 px-3.5 py-2.5 text-xs text-[#0F766E] dark:text-[#5EEAD4]">
            {studioNotice}
          </div>
        )}
      </section>

      {/* Clone Project / Folder by Path, GitHub Account, or Local Picker */}
      <section className="rounded-2xl bg-white dark:bg-[#151B1F] border border-[#E4E2DA] dark:border-[#262F35] p-4 sm:p-5 shadow-[0_6px_22px_rgba(24,24,27,0.04)] space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-[#0F766E]/10 dark:bg-[#2DD4BF]/15 text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
              <FolderInput className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-xs sm:text-sm font-bold text-[#18181B] dark:text-[#F5F4EF]">
                Cloner un projet, un dossier ou explorer un compte GitHub
              </h2>
              <p className="text-[11px] text-[#6B6B73] dark:text-[#9CA3AF]">
                Clonage direct par chemin/URL, liste complète d’un compte GitHub (avec clonage unitaire ou complet), ou dossier local
              </p>
            </div>
          </div>

          <input
            ref={folderInputRef}
            type="file"
            multiple
            onChange={(e) => void handleLocalFolderSelected(e)}
            className="hidden"
            aria-label="Choisir un dossier local à cloner"
          />
          <button
            type="button"
            onClick={() => folderInputRef.current?.click()}
            disabled={isCloning}
            className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl border border-[#DCDAD1] dark:border-[#2C353C] bg-[#FAF9F6] dark:bg-[#101518] text-[#18181B] dark:text-[#F5F4EF] hover:border-[#0F766E] disabled:opacity-60 shrink-0 cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
            Choisir un dossier sur cet ordinateur
          </button>
        </div>

        {/* Mode switch: Path vs GitHub Account */}
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F3F2EC] dark:bg-[#101518] border border-[#E4E2DA] dark:border-[#262F35]">
          <button
            type="button"
            onClick={() => setCloneTab('path')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              cloneTab === 'path'
                ? 'bg-white dark:bg-[#1B2329] text-[#0F766E] dark:text-[#2DD4BF] shadow-xs'
                : 'text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-[#F5F4EF]'
            }`}
          >
            Par chemin / URL
          </button>
          <button
            type="button"
            onClick={() => setCloneTab('account')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              cloneTab === 'account'
                ? 'bg-white dark:bg-[#1B2329] text-[#0F766E] dark:text-[#2DD4BF] shadow-xs'
                : 'text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-[#F5F4EF]'
            }`}
          >
            <FolderGit2 className="w-3.5 h-3.5" />
            Par compte GitHub (lister &amp; tout cloner)
          </button>
        </div>

        {cloneTab === 'path' ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                value={clonePath}
                onChange={(e) => setClonePath(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !isCloning) {
                    e.preventDefault();
                    void handleCloneFromPath();
                  }
                }}
                placeholder="Ex. https://github.com/owner/repo, owner/repo/tree/main/src, src/components, proj-..., shr-..."
                aria-label="Chemin ou URL du projet à cloner"
                className="sm:col-span-7 min-h-[42px] rounded-xl bg-[#FAF9F6] dark:bg-[#101518] border border-[#DCDAD1] dark:border-[#2C353C] px-3.5 py-2 text-xs sm:text-sm font-mono text-[#18181B] dark:text-[#F5F4EF] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#0F766E]"
              />
              <input
                type="text"
                value={cloneName}
                onChange={(e) => setCloneName(e.target.value)}
                placeholder="Nom du clone (optionnel)"
                aria-label="Nom personnalisé du projet cloné"
                className="sm:col-span-3 min-h-[42px] rounded-xl bg-[#FAF9F6] dark:bg-[#101518] border border-[#DCDAD1] dark:border-[#2C353C] px-3 py-2 text-xs sm:text-sm text-[#18181B] dark:text-[#F5F4EF] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#0F766E]"
              />
              <button
                type="button"
                onClick={() => void handleCloneFromPath()}
                disabled={isCloning || !clonePath.trim()}
                className="sm:col-span-2 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-55 cursor-pointer"
              >
                {isCloning ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FolderInput className="w-3.5 h-3.5" />
                )}
                {isCloning ? 'Clonage...' : 'Cloner'}
              </button>
            </div>

            {cloneError && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
              >
                {cloneError}
              </div>
            )}
          </>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={ghAccountQuery}
                onChange={(e) => setGhAccountQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !isListingGhAccount) {
                    e.preventDefault();
                    void handleListGitHubAccount();
                  }
                }}
                placeholder="Nom de compte ou URL GitHub (ex. babacarmbow, https://github.com/vercel)"
                aria-label="Nom de compte ou URL GitHub"
                className="flex-1 min-h-[42px] rounded-xl bg-[#FAF9F6] dark:bg-[#101518] border border-[#DCDAD1] dark:border-[#2C353C] px-3.5 py-2 text-xs sm:text-sm font-mono text-[#18181B] dark:text-[#F5F4EF] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#0F766E]"
              />
              <button
                type="button"
                onClick={() => void handleListGitHubAccount()}
                disabled={isListingGhAccount || !ghAccountQuery.trim()}
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-55 shrink-0 cursor-pointer"
              >
                {isListingGhAccount ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Search className="w-3.5 h-3.5" />
                )}
                {isListingGhAccount ? 'Chargement...' : 'Lister les projets'}
              </button>
              {githubStatus?.connected && githubStatus.user?.login && (
                <button
                  type="button"
                  onClick={() =>
                    void handleListGitHubAccount(githubStatus.user!.login)
                  }
                  disabled={isListingGhAccount}
                  className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#DCDAD1] dark:border-[#2C353C] bg-[#FAF9F6] dark:bg-[#101518] text-[#18181B] dark:text-[#F5F4EF] hover:border-[#0F766E] disabled:opacity-55 shrink-0 cursor-pointer"
                >
                  Mon compte (@{githubStatus.user.login})
                </button>
              )}
            </div>

            {ghAccountError && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
              >
                {ghAccountError}
              </div>
            )}

            {ghAccountNotice && (
              <div className="rounded-xl bg-[#0F766E]/10 dark:bg-[#2DD4BF]/10 border border-[#0F766E]/25 px-3.5 py-2 text-xs text-[#0F766E] dark:text-[#5EEAD4]">
                {ghAccountNotice}
              </div>
            )}

            {ghRepos.length > 0 && (
              <div className="space-y-2.5 pt-1">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <input
                      type="text"
                      value={ghRepoFilter}
                      onChange={(e) => setGhRepoFilter(e.target.value)}
                      placeholder="Filtrer les dépôts listés..."
                      aria-label="Filtrer les dépôts GitHub"
                      className="w-full sm:max-w-xs min-h-[36px] rounded-lg bg-[#FAF9F6] dark:bg-[#101518] border border-[#DCDAD1] dark:border-[#2C353C] px-3 py-1.5 text-xs text-[#18181B] dark:text-[#F5F4EF] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#0F766E]"
                    />
                    <span className="text-[11px] text-[#6B6B73] dark:text-[#9CA3AF] shrink-0">
                      {filteredGhRepos.length} / {ghRepos.length} dépôt
                      {ghRepos.length > 1 ? 's' : ''}
                      {ghIncludesPrivate ? ' · Privés inclus' : ''}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleCloneAllGitHubRepos()}
                    disabled={isCloningAllGh || Boolean(cloningGhRepoName)}
                    className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-xl bg-[#18181B] dark:bg-[#F5F4EF] text-white dark:text-[#18181B] hover:opacity-90 disabled:opacity-55 shrink-0 cursor-pointer"
                  >
                    {isCloningAllGh ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    {isCloningAllGh
                      ? 'Clonage de tous les projets...'
                      : `Tout cloner (${Math.min(ghRepos.length, 25)})`}
                  </button>
                </div>

                <div className="max-h-72 overflow-y-auto divide-y divide-[#ECEBE4] dark:divide-[#232C32] rounded-xl border border-[#E4E2DA] dark:border-[#262F35] bg-[#FAF9F6] dark:bg-[#101518]">
                  {filteredGhRepos.map((repo) => {
                    const busyThis = cloningGhRepoName === repo.name;
                    return (
                      <div
                        key={repo.fullName}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold font-mono text-[#18181B] dark:text-[#F5F4EF] truncate">
                              {repo.name}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-md ${
                                repo.isPrivate
                                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                  : 'bg-[#0F766E]/10 dark:bg-[#2DD4BF]/15 text-[#0F766E] dark:text-[#5EEAD4]'
                              }`}
                            >
                              {repo.isPrivate ? (
                                <Lock className="w-2.5 h-2.5" />
                              ) : (
                                <Globe className="w-2.5 h-2.5" />
                              )}
                              {repo.isPrivate ? 'Privé' : 'Public'}
                            </span>
                            {repo.language && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-black/5 dark:bg-white/10 text-[#52525B] dark:text-[#D4D4D8]">
                                {repo.language}
                              </span>
                            )}
                            {repo.isFork && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] text-[#71717A] dark:text-[#9CA3AF]">
                                <GitFork className="w-2.5 h-2.5" />
                                Fork
                              </span>
                            )}
                            {repo.stars > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] text-[#71717A] dark:text-[#9CA3AF]">
                                <Star className="w-2.5 h-2.5" />
                                {repo.stars}
                              </span>
                            )}
                          </div>
                          {repo.description && (
                            <p className="text-[11px] text-[#6B6B73] dark:text-[#9CA3AF] line-clamp-1">
                              {repo.description}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => void handleCloneSingleGitHubRepo(repo)}
                          disabled={
                            busyThis ||
                            isCloningAllGh ||
                            Boolean(cloningGhRepoName)
                          }
                          className="min-h-[34px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#0F766E] text-[#0F766E] dark:text-[#2DD4BF] dark:border-[#2DD4BF] hover:bg-[#0F766E]/10 disabled:opacity-55 shrink-0 cursor-pointer"
                        >
                          {busyThis ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <FolderInput className="w-3 h-3" />
                          )}
                          {busyThis ? 'Clonage...' : 'Cloner'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 3-Stage Workflow Tabs */}
      <div className="grid grid-cols-3 gap-2 p-1.5 rounded-2xl bg-[#ECEBE4] dark:bg-[#171D21] border border-[#E2E0D8] dark:border-[#242D33]">
        {(
          [
            {
              id: 'prototype' as const,
              label: '1. Prototypage',
              icon: ImageIcon,
              count: activeScreens.length,
            },
            {
              id: 'code' as const,
              label: '2. Code & ZIP',
              icon: Code2,
              count: activeProject?.totalFiles ?? 0,
            },
            {
              id: 'deploy' as const,
              label: '3. GitHub',
              icon: FolderGit2,
              count: activeProject?.githubDeployment ? 1 : 0,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = stage === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStage(tab.id)}
              className={`min-h-[42px] px-2 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all cursor-pointer ${
                active
                  ? 'bg-white dark:bg-[#0E1113] text-[#0F766E] dark:text-[#2DD4BF] shadow-sm'
                  : 'text-[#52525B] dark:text-[#A1A8B0] hover:text-[#18181B] dark:hover:text-[#F5F4EF]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{tab.label}</span>
              {tab.count > 0 && (
                <span className="hidden sm:inline-flex text-[10px] px-1.5 py-0.5 rounded-md bg-[#0F766E]/10 dark:bg-[#2DD4BF]/15">
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* STAGE 1: PROTOTYPAGE VISUEL LISIBLE */}
      {stage === 'prototype' && (
        <section className="space-y-4">
          {activeScreens.length > 0 ? (
            <>
              <PrototypeGalleryCard screens={activeScreens} />
              {!activeProject && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => void handleBuildProject()}
                    disabled={isBuildingProject}
                    className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl bg-[#0F766E] text-white hover:bg-[#115E59] cursor-pointer"
                  >
                    <Code2 className="w-4 h-4" />
                    Développer le projet complet à partir de ce prototype
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="rounded-2xl border border-dashed border-[#D6D4CA] dark:border-[#2C353C] bg-white/60 dark:bg-[#151B1F]/60 p-8 text-center space-y-2">
              <ImageIcon className="w-8 h-8 mx-auto text-[#0F766E] dark:text-[#2DD4BF] opacity-80" />
              <h3 className="text-sm font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                Aucun prototype visuel généré pour le moment
              </h3>
              <p className="text-xs text-[#6B6B73] dark:text-[#9CA3AF] max-w-md mx-auto">
                Décrivez votre projet ci-dessus puis cliquez sur « 1. Prototyper »
                pour obtenir 3 captures d’écrans haute définition parfaitement
                lisibles (Desktop, Mobile Flow, Architecture) téléchargeables en
                PNG HD et SVG.
              </p>
            </div>
          )}
        </section>
      )}

      {/* STAGE 2: DÉVELOPPEMENT MULTI-FICHIERS & EXPORT ZIP */}
      {stage === 'code' && (
        <section className="space-y-4">
          {activeProject ? (
            <>
              {/* Project Action Bar */}
              <div className="rounded-2xl bg-white dark:bg-[#151B1F] border border-[#E4E2DA] dark:border-[#262F35] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base sm:text-lg font-bold text-[#18181B] dark:text-[#F5F4EF]">
                      {activeProject.name}
                    </h2>
                    <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-[#0F766E]/10 dark:bg-[#2DD4BF]/15 text-[#0F766E] dark:text-[#2DD4BF]">
                      {activeProject.primaryLanguage} · {activeProject.framework}
                    </span>
                  </div>
                  <p className="text-xs text-[#52525B] dark:text-[#A1A8B0] mt-1">
                    {activeProject.totalFiles} fichiers ·{' '}
                    {formatBytes(activeProject.totalBytes)}
                    {activeProject.prototypes.length > 0
                      ? ` · ${activeProject.prototypes.length} captures de prototype incluses dans le ZIP`
                      : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleDownloadZip()}
                    disabled={isZipping}
                    className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-60 cursor-pointer"
                  >
                    {isZipping ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Archive className="w-4 h-4" />
                    )}
                    Télécharger le dossier complet (.zip)
                  </button>
                  <button
                    type="button"
                    onClick={() => setStage('deploy')}
                    className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#DCDAD1] dark:border-[#2C353C] bg-[#FAF9F6] dark:bg-[#1A2126] text-[#18181B] dark:text-[#F1F0EA] hover:border-[#0F766E] cursor-pointer"
                  >
                    <Rocket className="w-3.5 h-3.5" />
                    Déployer sur GitHub
                  </button>
                </div>
              </div>

              {/* Architecture + Commands summary */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#151B1F] border border-[#E4E2DA] dark:border-[#262F35] p-4 space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#0F766E] dark:text-[#2DD4BF] flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5" />
                    Architecture &amp; organisation
                  </h3>
                  <p className="text-xs sm:text-sm text-[#3F3F46] dark:text-[#D4D4D8] whitespace-pre-line leading-relaxed">
                    {activeProject.architectureSummary || activeProject.description}
                  </p>
                </div>

                <div className="lg:col-span-5 rounded-2xl bg-[#101518] text-[#E4E4E7] border border-[#242D33] p-4 space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#2DD4BF] flex items-center gap-1.5">
                    <Terminal className="w-3.5 h-3.5" />
                    Installation &amp; exécution
                  </h3>
                  <div className="font-mono text-xs space-y-1.5 overflow-x-auto">
                    {[
                      ...activeProject.setupCommands,
                      ...activeProject.runCommands,
                    ].map((cmd, idx) => (
                      <div
                        key={idx}
                        className="px-2.5 py-1.5 rounded-lg bg-white/5 text-[#E2E8F0]"
                      >
                        $ {cmd}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* File Tree + Code Editor */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* File explorer */}
                <div className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#151B1F] border border-[#E4E2DA] dark:border-[#262F35] p-3 flex flex-col max-h-[540px]">
                  <div className="flex items-center justify-between gap-2 pb-2.5 mb-2 border-b border-[#E5E3DB] dark:border-[#262F35]">
                    <span className="text-xs font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                      Fichiers du projet ({activeProject.files.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowNewFileInput((v) => !v)}
                      className="text-[11px] font-medium inline-flex items-center gap-1 text-[#0F766E] dark:text-[#2DD4BF] hover:underline cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      Ajouter
                    </button>
                  </div>

                  {showNewFileInput && (
                    <div className="flex gap-1.5 mb-2">
                      <input
                        type="text"
                        value={newFilePath}
                        onChange={(e) => setNewFilePath(e.target.value)}
                        placeholder="ex: src/utils/helper.ts"
                        className="flex-1 min-w-0 text-xs px-2.5 py-1.5 rounded-lg bg-[#FAF9F6] dark:bg-[#101518] border border-[#DCDAD1] dark:border-[#2C353C]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleCreateNewFile()}
                        className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-[#0F766E] text-white cursor-pointer"
                      >
                        Créer
                      </button>
                    </div>
                  )}

                  <div className="overflow-y-auto space-y-1 flex-1 pr-1">
                    {activeProject.files.map((file) => {
                      const active = file.path === selectedFilePath;
                      return (
                        <button
                          key={file.path}
                          type="button"
                          onClick={() => {
                            setSelectedFilePath(file.path);
                            setFileDraftContent(file.content);
                          }}
                          className={`w-full text-left px-2.5 py-2 rounded-xl text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#0F766E]/10 dark:bg-[#2DD4BF]/15 text-[#0F766E] dark:text-[#5EEAD4] font-semibold'
                              : 'text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-[#F6F6F3] dark:hover:bg-[#1B2227]'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            <FileCode2 className="w-3.5 h-3.5 shrink-0 opacity-75" />
                            <span className="font-mono truncate">{file.path}</span>
                          </span>
                          <span className="text-[10px] opacity-65 shrink-0">
                            {formatBytes(file.sizeBytes)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Code Editor */}
                <div className="lg:col-span-8 rounded-2xl bg-[#0F1417] border border-[#242D33] overflow-hidden flex flex-col min-h-[420px] max-h-[540px]">
                  <div className="px-3.5 py-2.5 bg-[#151C21] border-b border-[#242D33] flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-xs text-[#F1F5F9] truncate block">
                        {selectedFilePath || 'Sélectionnez un fichier'}
                      </span>
                      {activeFile?.description && (
                        <span className="text-[11px] text-[#94A3B8] truncate block">
                          {activeFile.description}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(fileDraftContent);
                            setCopiedFile(true);
                            window.setTimeout(() => setCopiedFile(false), 1400);
                          } catch {
                            // ignore
                          }
                        }}
                        className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg bg-white/10 text-[#E2E8F0] hover:bg-white/15 inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedFile ? (
                          <Check className="w-3 h-3 text-[#2DD4BF]" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        {copiedFile ? 'Copié' : 'Copier'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSaveFile()}
                        disabled={!fileHasChanges || isSavingFile}
                        className="px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-45 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Save className="w-3 h-3" />
                        {isSavingFile ? 'Sauvegarde...' : 'Enregistrer'}
                      </button>
                    </div>
                  </div>
                  <textarea
                    value={fileDraftContent}
                    onChange={(e) => setFileDraftContent(e.target.value)}
                    spellCheck={false}
                    className="flex-1 w-full p-4 bg-[#0F1417] text-[#E2E8F0] font-mono text-xs leading-relaxed resize-none focus:outline-none"
                  />
                </div>
              </div>

              {/* Iterative AI Refactor Box */}
              <div className="rounded-2xl bg-white dark:bg-[#151B1F] border border-[#E4E2DA] dark:border-[#262F35] p-4 space-y-2.5">
                <label
                  htmlFor="studio-iterate"
                  className="block text-xs font-semibold text-[#18181B] dark:text-[#F5F4EF]"
                >
                  Faire évoluer ce projet avec Sora (ajout de fonctionnalités,
                  tests, refactoring, migration de langage...)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="studio-iterate"
                    type="text"
                    value={iterateInstruction}
                    onChange={(e) => setIterateInstruction(e.target.value)}
                    placeholder="Ex. : Ajoute une authentification JWT, un Dockerfile multi-étapes et des tests d'intégration..."
                    className="flex-1 min-h-[42px] rounded-xl bg-[#FAF9F6] dark:bg-[#101518] border border-[#DCDAD1] dark:border-[#2C353C] px-3.5 py-2 text-sm text-[#18181B] dark:text-[#F5F4EF]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleIterateProject()}
                    disabled={isIterating || iterateInstruction.trim().length < 3}
                    className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-55 shrink-0 cursor-pointer"
                  >
                    {isIterating ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    {isIterating ? 'Mise à jour...' : 'Appliquer avec Sora'}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-2xl border border-dashed border-[#D6D4CA] dark:border-[#2C353C] bg-white/60 dark:bg-[#151B1F]/60 p-8 text-center space-y-2">
              <Code2 className="w-8 h-8 mx-auto text-[#0F766E] dark:text-[#2DD4BF] opacity-80" />
              <h3 className="text-sm font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                Aucun projet généré sélectionné
              </h3>
              <p className="text-xs text-[#6B6B73] dark:text-[#9CA3AF] max-w-md mx-auto">
                Décrivez votre projet ci-dessus et cliquez sur « 2. Coder le
                projet complet + ZIP », ou demandez directement à Sora dans la
                discussion.
              </p>
            </div>
          )}
        </section>
      )}

      {/* STAGE 3: DÉPLOIEMENT VERS LE COMPTE GITHUB DE BABACAR */}
      {stage === 'deploy' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: GitHub Account Connection */}
          <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#151B1F] border border-[#E4E2DA] dark:border-[#262F35] p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="w-10 h-10 rounded-xl bg-[#18181B] dark:bg-[#F5F4EF] text-white dark:text-[#18181B] flex items-center justify-center shrink-0">
                <FolderGit2 className="w-5 h-5" />
              </span>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-[#18181B] dark:text-[#F5F4EF]">
                  Compte GitHub de Babacar
                </h2>
                <p className="text-xs text-[#6B6B73] dark:text-[#9CA3AF]">
                  Connexion OAuth sécurisée pour créer et pousser vos dépôts
                </p>
              </div>
            </div>

            {githubStatus?.connected && githubStatus.user ? (
              <div className="rounded-xl bg-[#FAF9F6] dark:bg-[#101518] border border-[#E4E2DA] dark:border-[#262F35] p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {githubStatus.user.avatarUrl && (
                    <img
                      src={githubStatus.user.avatarUrl}
                      alt={githubStatus.user.login}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full border border-[#DCDAD1] dark:border-[#2C353C] shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#18181B] dark:text-[#F5F4EF] truncate">
                      {githubStatus.user.name || githubStatus.user.login}
                    </p>
                    <a
                      href={githubStatus.user.htmlUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-[#0F766E] dark:text-[#2DD4BF] hover:underline inline-flex items-center gap-1"
                    >
                      @{githubStatus.user.login}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDisconnectGitHub()}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#DCDAD1] dark:border-[#2C353C] text-[#52525B] dark:text-[#A1A8B0] hover:text-red-600 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Déconnecter
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => void handleConnectGitHub()}
                  disabled={isConnectingGitHub}
                  className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-xl bg-[#18181B] dark:bg-[#F5F4EF] text-white dark:text-[#18181B] hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer"
                >
                  {isConnectingGitHub ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FolderGit2 className="w-4 h-4" />
                  )}
                  {isConnectingGitHub
                    ? 'Connexion en cours...'
                    : 'Connecter mon compte GitHub'}
                </button>

                {githubStatus?.configured && (
                  <button
                    type="button"
                    onClick={() => setShowCallbackHelp((v) => !v)}
                    className="w-full text-[11.5px] font-medium text-[#0F766E] dark:text-[#2DD4BF] hover:underline text-left cursor-pointer"
                  >
                    {showCallbackHelp || callbackMismatch
                      ? 'Masquer l’URL de callback GitHub'
                      : 'Erreur redirect_uri ? Voir l’URL de callback exacte'}
                  </button>
                )}

                {(!githubStatus?.configured || showCallbackHelp || callbackMismatch) && (
                  <div className="rounded-xl bg-[#FAF9F6] dark:bg-[#101518] border border-[#E4E2DA] dark:border-[#262F35] p-3.5 space-y-2 text-xs text-[#52525B] dark:text-[#A1A8B0]">
                    <p className="font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                      Configuration OAuth GitHub (URL exacte attendue) :
                    </p>
                    {callbackMismatch && (
                      <p className="rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-200">
                        L’URL envoyée par le serveur (<code className="font-mono">{serverCallbackUrl}</code>) ne correspond pas à l’adresse actuelle (<code className="font-mono">{browserCallbackUrl}</code>). Vérifiez <code className="font-mono">APP_URL</code> sur le serveur ou ouvrez l’application sur l’URL enregistrée dans GitHub.
                      </p>
                    )}
                    <ol className="list-decimal pl-4 space-y-1.5">
                      <li>
                        Ouvrez votre OAuth App sur{' '}
                        <a
                          href="https://github.com/settings/developers"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-mono text-[#0F766E] dark:text-[#2DD4BF] hover:underline inline-flex items-center gap-0.5"
                        >
                          github.com/settings/developers
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </li>
                      <li>
                        Collez cette <strong>Authorization callback URL</strong> exacte (GitHub n’accepte qu’une seule URL par OAuth App) :
                        <div className="mt-1 flex items-center gap-1.5">
                          <code className="flex-1 px-2 py-1 rounded bg-white dark:bg-[#161C20] border border-[#DCDAD1] dark:border-[#2C353C] text-[11px] truncate">
                            {displayCallbackUrl}
                          </code>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(
                                  displayCallbackUrl
                                );
                                setCopiedCallback(true);
                                window.setTimeout(
                                  () => setCopiedCallback(false),
                                  1400
                                );
                              } catch {
                                // ignore
                              }
                            }}
                            className="px-2 py-1 rounded border border-[#DCDAD1] dark:border-[#2C353C] text-[11px] cursor-pointer shrink-0"
                          >
                            {copiedCallback ? 'Copié' : 'Copier'}
                          </button>
                        </div>
                      </li>
                      {!githubStatus?.configured && (
                        <li>
                          Ajoutez <code className="font-mono">GITHUB_CLIENT_ID</code>{' '}
                          et <code className="font-mono">GITHUB_CLIENT_SECRET</code>{' '}
                          dans <strong>Settings &gt; Secrets</strong>.
                        </li>
                      )}
                    </ol>
                  </div>
                )}
              </div>
            )}

            {githubError && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
              >
                {githubError}
              </div>
            )}
          </div>

          {/* Right: Repository Deployment Form */}
          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#151B1F] border border-[#E4E2DA] dark:border-[#262F35] p-5 space-y-4">
            <h2 className="text-sm sm:text-base font-bold text-[#18181B] dark:text-[#F5F4EF]">
              Déployer le projet sur GitHub
            </h2>

            {!activeProject ? (
              <p className="text-xs text-[#6B6B73] dark:text-[#9CA3AF]">
                Générez ou sélectionnez d’abord un projet dans le Studio Code
                pour le déployer sur le compte GitHub de Babacar.
              </p>
            ) : (
              <div className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="gh-repo-name"
                      className="block text-xs font-semibold text-[#3F3F46] dark:text-[#D4D4D8] mb-1"
                    >
                      Nom du dépôt GitHub
                    </label>
                    <input
                      id="gh-repo-name"
                      type="text"
                      value={repoName}
                      onChange={(e) => setRepoName(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl bg-[#FAF9F6] dark:bg-[#101518] border border-[#DCDAD1] dark:border-[#2C353C] px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="gh-branch"
                      className="block text-xs font-semibold text-[#3F3F46] dark:text-[#D4D4D8] mb-1"
                    >
                      Branche cible
                    </label>
                    <input
                      id="gh-branch"
                      type="text"
                      value={branchName}
                      onChange={(e) => setBranchName(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl bg-[#FAF9F6] dark:bg-[#101518] border border-[#DCDAD1] dark:border-[#2C353C] px-3 py-2 text-sm font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="gh-desc"
                    className="block text-xs font-semibold text-[#3F3F46] dark:text-[#D4D4D8] mb-1"
                  >
                    Description du dépôt
                  </label>
                  <input
                    id="gh-desc"
                    type="text"
                    value={repoDescription}
                    onChange={(e) => setRepoDescription(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl bg-[#FAF9F6] dark:bg-[#101518] border border-[#DCDAD1] dark:border-[#2C353C] px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="gh-commit"
                    className="block text-xs font-semibold text-[#3F3F46] dark:text-[#D4D4D8] mb-1"
                  >
                    Message de commit
                  </label>
                  <input
                    id="gh-commit"
                    type="text"
                    value={commitMessage}
                    onChange={(e) => setCommitMessage(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl bg-[#FAF9F6] dark:bg-[#101518] border border-[#DCDAD1] dark:border-[#2C353C] px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex flex-wrap gap-4 pt-1 text-xs text-[#3F3F46] dark:text-[#D4D4D8]">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={repoPrivate}
                      onChange={(e) => setRepoPrivate(e.target.checked)}
                      className="accent-[#0F766E]"
                    />
                    Dépôt privé
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includePrototypesInDeploy}
                      onChange={(e) =>
                        setIncludePrototypesInDeploy(e.target.checked)
                      }
                      className="accent-[#0F766E]"
                    />
                    Inclure les captures de prototype (`prototypes/`)
                  </label>
                  {hasRootHtml && !repoPrivate && (
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={enableGitHubPages}
                        onChange={(e) => setEnableGitHubPages(e.target.checked)}
                        className="accent-[#0F766E]"
                      />
                      Activer GitHub Pages automatiquement
                    </label>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => void handleDeployToGitHub()}
                    disabled={!githubStatus?.connected || isDeploying}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-50 cursor-pointer"
                  >
                    {isDeploying ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Rocket className="w-4 h-4" />
                    )}
                    {isDeploying
                      ? 'Déploiement sur GitHub...'
                      : 'Pousser tout le projet sur GitHub'}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleDownloadZip()}
                    disabled={isZipping}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl border border-[#DCDAD1] dark:border-[#2C353C] text-[#18181B] dark:text-[#F1F0EA] hover:border-[#0F766E] cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Télécharger aussi le ZIP
                  </button>
                </div>

                {activeProject.githubDeployment && (
                  <div className="mt-3 rounded-xl bg-[#0F766E]/10 dark:bg-[#2DD4BF]/10 border border-[#0F766E]/25 p-3.5 space-y-1.5 text-xs">
                    <p className="font-semibold text-[#0F766E] dark:text-[#5EEAD4]">
                      Dernier déploiement réussi sur GitHub
                    </p>
                    <p className="text-[#3F3F46] dark:text-[#D4D4D8]">
                      Dépôt :{' '}
                      <a
                        href={activeProject.githubDeployment.repoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold underline inline-flex items-center gap-1"
                      >
                        {activeProject.githubDeployment.owner}/
                        {activeProject.githubDeployment.repoName}
                        <ExternalLink className="w-3 h-3" />
                      </a>{' '}
                      · Branche{' '}
                      <code className="font-mono">
                        {activeProject.githubDeployment.branch}
                      </code>{' '}
                      · Commit{' '}
                      <code className="font-mono">
                        {activeProject.githubDeployment.commitSha.slice(0, 7)}
                      </code>
                    </p>
                    {activeProject.githubDeployment.pagesUrl && (
                      <p className="text-[#3F3F46] dark:text-[#D4D4D8]">
                        GitHub Pages :{' '}
                        <a
                          href={activeProject.githubDeployment.pagesUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold underline"
                        >
                          {activeProject.githubDeployment.pagesUrl}
                        </a>
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
