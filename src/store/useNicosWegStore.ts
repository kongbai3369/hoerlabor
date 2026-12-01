import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  NicosCatalog,
  NicosLevel,
  NicosQuality,
  NicosTextMode,
} from '../types/nicosWeg';

export const NICOS_MIN_RATE = 0.5;
export const NICOS_MAX_RATE = 2.0;

export function clampNicosRate(rate: number): number {
  if (!Number.isFinite(rate)) return 1;
  return Math.min(NICOS_MAX_RATE, Math.max(NICOS_MIN_RATE, Math.round(rate * 100) / 100));
}

interface NicosWegState {
  // 持久化偏好
  level: NicosLevel;
  textMode: NicosTextMode;
  playbackRate: number;
  quality: NicosQuality;
  currentEpisodeId: string | null;
  completedEpisodes: string[];
  practicedLiaisonKeys: string[];
  liaisonOnlyFilter: boolean;

  // 运行时目录（不持久化）
  catalog: NicosCatalog | null;
  catalogStatus: 'idle' | 'loading' | 'ready' | 'error';

  setLevel: (level: NicosLevel) => void;
  setTextMode: (mode: NicosTextMode) => void;
  setPlaybackRate: (rate: number) => void;
  setQuality: (quality: NicosQuality) => void;
  setCurrentEpisodeId: (id: string) => void;
  markCompleted: (id: string) => void;
  togglePracticedLiaison: (key: string) => void;
  setLiaisonOnlyFilter: (value: boolean) => void;
  loadCatalog: () => Promise<void>;
}

export const useNicosWegStore = create<NicosWegState>()(
  persist(
    (set, get) => ({
      level: 'A1',
      textMode: 'bilingual',
      playbackRate: 1,
      quality: 'sd',
      currentEpisodeId: null,
      completedEpisodes: [],
      practicedLiaisonKeys: [],
      liaisonOnlyFilter: true,

      catalog: null,
      catalogStatus: 'idle',

      setLevel: (level) => set({ level }),
      setTextMode: (textMode) => set({ textMode }),
      setPlaybackRate: (rate) => set({ playbackRate: clampNicosRate(rate) }),
      setQuality: (quality) => set({ quality }),
      setCurrentEpisodeId: (currentEpisodeId) => set({ currentEpisodeId }),
      markCompleted: (id) => {
        if (get().completedEpisodes.includes(id)) return;
        set({ completedEpisodes: [...get().completedEpisodes, id] });
      },
      togglePracticedLiaison: (key) => {
        const cur = get().practicedLiaisonKeys;
        set({
          practicedLiaisonKeys: cur.includes(key)
            ? cur.filter((k) => k !== key)
            : [...cur, key],
        });
      },
      setLiaisonOnlyFilter: (liaisonOnlyFilter) => set({ liaisonOnlyFilter }),

      loadCatalog: async () => {
        const status = get().catalogStatus;
        if (status === 'loading' || status === 'ready') return;
        set({ catalogStatus: 'loading' });
        try {
          const res = await fetch('/data/nicos-weg/catalog.json');
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const catalog = (await res.json()) as NicosCatalog;
          set({ catalog, catalogStatus: 'ready' });
        } catch {
          set({ catalogStatus: 'error' });
        }
      },
    }),
    {
      name: 'nicos-weg-storage-v1',
      partialize: (state) => ({
        level: state.level,
        textMode: state.textMode,
        playbackRate: state.playbackRate,
        quality: state.quality,
        currentEpisodeId: state.currentEpisodeId,
        completedEpisodes: state.completedEpisodes,
        practicedLiaisonKeys: state.practicedLiaisonKeys,
        liaisonOnlyFilter: state.liaisonOnlyFilter,
      }),
    }
  )
);
