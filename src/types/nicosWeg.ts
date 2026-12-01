export type NicosLevel = 'A1' | 'A2' | 'B1';

export const NICOS_LEVELS: NicosLevel[] = ['A1', 'A2', 'B1'];

/** bilingual = 德语 + 中文；de_only = 仅德语；blind = 盲听（隐藏全部文本）；liaison = 口语连读专项练习 */
export type NicosTextMode = 'bilingual' | 'de_only' | 'blind' | 'liaison';

export type NicosLiaisonType = 'linking' | 'contraction' | 'elision' | 'assimilation' | 'reduction';

export interface NicosLiaison {
  /** 原句中发生连读/弱读/缩略的精确连续子串 */
  phrase: string;
  /** 口语实际听感连读拆解（含简明音标或连读拼写） */
  spoken: string;
  /** 连读/弱读类型 */
  type: NicosLiaisonType;
  /** 简明中文发音提示 */
  note: string;
}

export interface NicosRhythm {
  /** 句中重读的内容词 */
  stressed: string[];
  /** 句末语调方向 */
  contour: '↘' | '↗';
  /** 简明节奏与重音提示 */
  note: string;
}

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
  liaisons?: NicosLiaison[];
  rhythm?: NicosRhythm;
}

export interface NicosEpisodeDetail {
  id: string;
  dwId: number;
  level: NicosLevel;
  episodeNumber: number;
  title: string;
  cues: NicosCue[];
}
