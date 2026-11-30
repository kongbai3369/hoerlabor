export type NicosLevel = 'A1' | 'A2' | 'B1';

export const NICOS_LEVELS: NicosLevel[] = ['A1', 'A2', 'B1'];

/** bilingual = 德语 + 中文；de_only = 仅德语；blind = 盲听（隐藏全部文本） */
export type NicosTextMode = 'bilingual' | 'de_only' | 'blind';

export type NicosQuality = 'sd' | 'hd';

export interface NicosEpisodeSummary {
  id: string;
  dwId: number;
  level: NicosLevel;
  episodeNumber: number;
  unit: string;
  title: string;
  duration: number;
  mp4Url: string;
  hdMp4Url: string | null;
  hlsUrl: string | null;
  posterUrl: string | null;
  dwUrl: string;
  cueCount: number;
}

export interface NicosCatalog {
  version: number;
  generatedAt: string;
  levels: Record<NicosLevel, { totalEpisodes: number; excludedTextOnly: string[] }>;
  episodes: NicosEpisodeSummary[];
}

export interface NicosCue {
  id: string;
  index: number;
  startTime: number;
  endTime: number;
  german: string;
  chinese: string;
}

export interface NicosEpisodeDetail {
  id: string;
  dwId: number;
  level: NicosLevel;
  episodeNumber: number;
  title: string;
  cues: NicosCue[];
}
