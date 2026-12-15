import { useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  MEMORY_CATEGORY_LABELS,
  type MemoryCategory,
  type MemoryItem,
} from '../types/sora';

interface MemoryPanelProps {
  memoryEnabled: boolean;
  onToggleMemory: (enabled: boolean) => void;
  memories: MemoryItem[];
  onAddMemory: (category: MemoryCategory, content: string) => { ok: boolean; reason?: string };
  onUpdateMemory: (id: string, content: string, category?: MemoryCategory) => boolean;
  onDeleteMemory: (id: string) => void;
  onClearAll: () => void;
  compact?: boolean;
}

const CATEGORIES: MemoryCategory[] = [
  'preferences',
  'projects',
  'topics',
  'decisions',
  'notes',
];

export function MemoryPanel({
  memoryEnabled,
  onToggleMemory,
  memories,
  onAddMemory,
  onUpdateMemory,
  onDeleteMemory,
  onClearAll,
  compact = false,
}: MemoryPanelProps) {
  const [filter, setFilter] = useState<'all' | MemoryCategory>('all');
  const [newContent, setNewContent] = useState('');
  const [newCategory, setNewCategory] = useState<MemoryCategory>('notes');
  const [formError, setFormError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered =
    filter === 'all'
      ? memories
      : memories.filter((m) => m.category === filter);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const res = onAddMemory(newCategory, newContent);
    if (!res.ok) {
      setFormError(res.reason || 'Impossible d’enregistrer cette information.');
      return;
    }
    setNewContent('');
  };

  const startEdit = (item: MemoryItem) => {
    setEditingId(item.id);
    setEditingText(item.content);
  };

  const saveEdit = (id: string) => {
    if (onUpdateMemory(id, editingText)) {
      setEditingId(null);
      setEditingText('');
    }
  };

  const formatDate = (ts: number) =>
    new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));

  return (
    <div className={compact ? 'flex flex-col h-full' : 'max-w-4xl xl:max-w-5xl mx-auto py-5 sm:py-8 px-3.5 sm:px-6 pb-safe'}>
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-[#E6E5DF] dark:border-[#242C32]">
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-semibold text-[#18181B] dark:text-[#F5F4EF]">
            Mémoire conversationnelle
          </h2>
          <p className="mt-1 text-sm text-[#52525B] dark:text-[#A1A8B0] max-w-xl">
            Avec votre accord, Sora retient vos préférences, projets et décisions utiles. Aucune donnée sensible n’est jamais conservée.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onToggleMemory(!memoryEnabled)}
          aria-pressed={memoryEnabled}
          className={`w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            memoryEnabled
              ? 'bg-[#0F766E] text-white border-[#0F766E] hover:bg-[#115E59]'
              : 'bg-white dark:bg-[#161B1F] text-[#18181B] dark:text-[#F1F0EA] border-[#D4D4CE] dark:border-[#2A3339] hover:bg-[#EFEFE9] dark:hover:bg-[#1E252B]'
          }`}
        >
          {memoryEnabled ? 'Mémoire autorisée' : 'Autoriser la mémoire'}
        </button>
      </div>

      {!memoryEnabled && (
        <div className="mt-4 p-4 rounded-lg bg-[#EFEFE9] dark:bg-[#171D22] border border-[#E2E1DA] dark:border-[#273036] text-sm text-[#3F3F46] dark:text-[#CBD5E1]">
          La mémoire est actuellement en pause. Vous pouvez consulter ou supprimer vos notes existantes, ou autoriser Sora à mémoriser de nouveaux éléments quand vous le souhaitez.
        </div>
      )}

      <form onSubmit={handleAdd} className="mt-5 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2">
          <select
            aria-label="Catégorie"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value as MemoryCategory)}
            className="min-h-[44px] sm:min-h-0 px-3 py-2 text-base sm:text-sm bg-white dark:bg-[#161B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 dark:focus:ring-[#2DD4BF]/30"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {MEMORY_CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            placeholder="Ajouter une information à retenir..."
            className="min-h-[44px] sm:min-h-0 flex-1 px-3 py-2 text-base sm:text-sm bg-white dark:bg-[#161B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] placeholder:text-[#71717A] dark:placeholder:text-[#7E8790] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 dark:focus:ring-[#2DD4BF]/30"
          />

          <button
            type="submit"
            className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-[#18181B] dark:bg-[#0F766E] text-white hover:bg-[#27272A] dark:hover:bg-[#115E59] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Ajouter</span>
          </button>
        </div>
        {formError && (
          <p className="text-xs text-[#B91C1C] dark:text-[#FCA5A5]" role="alert">
            {formError}
          </p>
        )}
      </form>

      <div className="mt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#EFEFE9] dark:bg-[#161B1F] rounded-lg overflow-x-auto no-scrollbar max-w-full">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`min-h-[40px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filter === 'all'
                ? 'bg-white dark:bg-[#232B31] text-[#18181B] dark:text-white shadow-xs'
                : 'text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-white'
            }`}
          >
            Tout ({memories.length})
          </button>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilter(cat)}
              className={`min-h-[40px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === cat
                  ? 'bg-white dark:bg-[#232B31] text-[#18181B] dark:text-white shadow-xs'
                  : 'text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-white'
              }`}
            >
              {cat === 'preferences'
                ? 'Préférences'
                : cat === 'projects'
                ? 'Projets'
                : cat === 'topics'
                ? 'Sujets'
                : cat === 'decisions'
                ? 'Décisions'
                : 'Notes'}
            </button>
          ))}
        </div>

        {memories.length > 0 && (
          <div className="self-end sm:self-auto shrink-0">
            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="min-h-[40px] sm:min-h-0 px-2 text-xs font-medium text-[#71717A] dark:text-[#9CA3AF] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5] transition-colors cursor-pointer"
              >
                Tout effacer
              </button>
            ) : (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[#52525B] dark:text-[#A1A8B0]">Confirmer ?</span>
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                  }}
                  className="min-h-[40px] sm:min-h-0 px-2 font-medium text-[#B91C1C] dark:text-[#FCA5A5] hover:underline cursor-pointer"
                >
                  Effacer
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="min-h-[40px] sm:min-h-0 px-2 text-[#52525B] dark:text-[#A1A8B0] hover:underline cursor-pointer"
                >
                  Annuler
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="mt-4 divide-y divide-[#E6E5DF] dark:divide-[#222A30] border-t border-[#E6E5DF] dark:border-[#222A30]">
        {filtered.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#71717A] dark:text-[#9CA3AF]">
            Aucune information mémorisée dans cette catégorie.
          </div>
        ) : (
          filtered.map((item) => (
            <div key={item.id} className="py-3.5 flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#71717A] dark:text-[#9CA3AF]">
                  <span className="font-medium text-[#0F766E] dark:text-[#2DD4BF]">
                    {MEMORY_CATEGORY_LABELS[item.category]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{formatDate(item.updatedAt)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{item.source === 'sora' ? 'Noté par Sora' : 'Ajouté par vous'}</span>
                </div>

                {editingId === item.id ? (
                  <div className="mt-2 flex items-center gap-1.5 sm:gap-2">
                    <input
                      type="text"
                      value={editingText}
                      onChange={(e) => setEditingText(e.target.value)}
                      className="min-h-[44px] sm:min-h-0 flex-1 min-w-0 px-2.5 py-1.5 text-base sm:text-sm bg-white dark:bg-[#161B1F] border border-[#0F766E] dark:border-[#2DD4BF] rounded-md text-[#18181B] dark:text-[#F1F0EA] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => saveEdit(item.id)}
                      aria-label="Enregistrer"
                      className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2 text-[#0F766E] dark:text-[#2DD4BF] hover:bg-[#EFEFE9] dark:hover:bg-[#1E252B] rounded-md cursor-pointer shrink-0"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      aria-label="Annuler"
                      className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2 text-[#71717A] dark:text-[#9CA3AF] hover:bg-[#EFEFE9] dark:hover:bg-[#1E252B] rounded-md cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <p className="mt-1 text-sm text-[#18181B] dark:text-[#F1F0EA] leading-relaxed break-words">
                    {item.content}
                  </p>
                )}
              </div>

              {editingId !== item.id && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEdit(item)}
                    aria-label="Modifier cette information"
                    className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2 text-[#71717A] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-white hover:bg-[#EFEFE9] dark:hover:bg-[#1E252B] rounded-md transition-colors cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteMemory(item.id)}
                    aria-label="Supprimer cette information"
                    className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2 text-[#71717A] dark:text-[#9CA3AF] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5] hover:bg-[#EFEFE9] dark:hover:bg-[#2C1618] rounded-md transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
