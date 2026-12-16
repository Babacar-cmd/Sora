import { useCallback, useEffect, useState } from 'react';
import type {
  ChatMessage,
  MemoryCategory,
  MemoryItem,
  MemoryMutationEvent,
} from '../types/sora';

const MEMORY_ITEMS_KEY = 'sora_memory_items_v1';
const MEMORY_ENABLED_KEY = 'sora_memory_enabled_v1';
const MESSAGES_KEY = 'sora_active_messages_v1';
const VOICE_PREF_KEY = 'sora_voice_pref_v1';

const SENSITIVE_PATTERN =
  /(mot de passe|password|code pin|carte bancaire|cvv|iban|numéro de sécurité sociale|api[_ -]?key|secret[_ -]?key)/i;

export function useSoraMemory() {
  const [memoryEnabled, setMemoryEnabledState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(MEMORY_ENABLED_KEY);
      return saved === 'true';
    } catch {
      return false;
    }
  });

  const [memories, setMemories] = useState<MemoryItem[]>(() => {
    try {
      const raw = localStorage.getItem(MEMORY_ITEMS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [selectedVoice, setSelectedVoiceState] = useState<string>(() => {
    try {
      localStorage.setItem(VOICE_PREF_KEY, 'fr-fr-csagent-3');
    } catch {
      // ignore
    }
    return 'fr-fr-csagent-3';
  });

  useEffect(() => {
    try {
      localStorage.setItem(MEMORY_ENABLED_KEY, String(memoryEnabled));
    } catch {
      // ignore storage quota errors
    }
  }, [memoryEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem(MEMORY_ITEMS_KEY, JSON.stringify(memories));
    } catch {
      // ignore storage quota errors
    }
  }, [memories]);

  const setSelectedVoice = useCallback((_voiceId: string) => {
    setSelectedVoiceState('fr-fr-csagent-3');
    try {
      localStorage.setItem(VOICE_PREF_KEY, 'fr-fr-csagent-3');
    } catch {
      // ignore
    }
  }, []);

  const setMemoryEnabled = useCallback((enabled: boolean) => {
    setMemoryEnabledState(enabled);
  }, []);

  const addMemory = useCallback(
    (category: MemoryCategory, content: string, source: 'user' | 'sora' = 'user') => {
      const clean = content.trim();
      if (!clean || SENSITIVE_PATTERN.test(clean)) {
        return { ok: false, reason: 'Contenu vide ou sensible refusé.' };
      }
      const item: MemoryItem = {
        id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        category,
        content: clean,
        updatedAt: Date.now(),
        source,
      };
      setMemories((prev) => [item, ...prev]);
      return { ok: true, item };
    },
    []
  );

  const updateMemory = useCallback(
    (id: string, content: string, category?: MemoryCategory) => {
      const clean = content.trim();
      if (!clean || SENSITIVE_PATTERN.test(clean)) return false;
      setMemories((prev) =>
        prev.map((m) =>
          m.id === id
            ? {
                ...m,
                content: clean,
                category: category ?? m.category,
                updatedAt: Date.now(),
              }
            : m
        )
      );
      return true;
    },
    []
  );

  const deleteMemory = useCallback((id: string) => {
    setMemories((prev) => prev.filter((m) => m.id !== id));
  }, []);

  const clearAllMemories = useCallback(() => {
    setMemories([]);
  }, []);

  const applyMemoryMutation = useCallback((ev: MemoryMutationEvent) => {
    if (ev.action === 'save' && ev.content) {
      if (SENSITIVE_PATTERN.test(ev.content)) return;
      const newItem: MemoryItem = {
        id: ev.id || `mem-${Date.now()}`,
        category: ev.category || 'notes',
        content: ev.content.trim(),
        updatedAt: Date.now(),
        source: 'sora',
      };
      setMemories((prev) => {
        if (prev.some((m) => m.id === newItem.id || m.content.toLowerCase() === newItem.content.toLowerCase())) {
          return prev;
        }
        return [newItem, ...prev];
      });
    } else if (ev.action === 'update' && ev.id && ev.content) {
      if (SENSITIVE_PATTERN.test(ev.content)) return;
      setMemories((prev) =>
        prev.map((m) =>
          m.id === ev.id
            ? {
                ...m,
                content: ev.content!.trim(),
                category: ev.category ?? m.category,
                updatedAt: Date.now(),
              }
            : m
        )
      );
    } else if (ev.action === 'delete' && ev.id) {
      setMemories((prev) => prev.filter((m) => m.id !== ev.id));
    }
  }, []);

  return {
    memoryEnabled,
    setMemoryEnabled,
    memories,
    addMemory,
    updateMemory,
    deleteMemory,
    clearAllMemories,
    applyMemoryMutation,
    selectedVoice,
    setSelectedVoice,
  };
}

export function loadSavedMessages(): ChatMessage[] {
  try {
    const raw = localStorage.getItem(MESSAGES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function persistMessages(messages: ChatMessage[]) {
  try {
    const toStore = messages
      .filter((m) => !m.isStreaming)
      .slice(-80)
      .map((m) =>
        m.codeProject
          ? {
              ...m,
              codeProject: {
                ...m.codeProject,
                files: m.codeProject.files.map((f) => ({
                  ...f,
                  content: '',
                })),
              },
            }
          : m
      );
    localStorage.setItem(MESSAGES_KEY, JSON.stringify(toStore));
  } catch {
    // ignore storage errors
  }
}
