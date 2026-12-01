import React from 'react';
import { Check, Gauge, Play, Repeat1, Sparkles } from 'lucide-react';
import type { NicosLiaison, NicosLiaisonType, NicosRhythm } from '../../types/nicosWeg';

export const LIAISON_TYPE_META: Record<
  NicosLiaisonType,
  { label: string; badgeClass: string; highlightClass: string }
> = {
  linking: {
    label: '跨词连音',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
    highlightClass: 'border-b-2 border-violet-500 bg-violet-100/70 text-violet-950',
  },
  contraction: {
    label: '缩略融合',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    highlightClass: 'border-b-2 border-amber-500 bg-amber-100/70 text-amber-950',
  },
  elision: {
    label: '弱读吞音',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    highlightClass: 'border-b-2 border-rose-500 bg-rose-100/70 text-rose-950',
  },
  assimilation: {
    label: '同化连缀',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
    highlightClass: 'border-b-2 border-teal-500 bg-teal-100/70 text-teal-950',
  },
  reduction: {
    label: '弱化缩读',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    highlightClass: 'border-b-2 border-sky-500 bg-sky-100/70 text-sky-950',
  },
};

/**
 * 将德语原句按 liaisons 的精确子串高亮切分，保持文本字符完全一致（不插入额外字符）。
 */
export function renderGermanWithLiaisons(
  german: string,
  liaisons: NicosLiaison[] | undefined
): React.ReactNode {
  if (!liaisons || liaisons.length === 0) return german;

  const ranges: { start: number; end: number; item: NicosLiaison }[] = [];
  for (const item of liaisons) {
    if (!item.phrase) continue;
    const idx = german.indexOf(item.phrase);
    if (idx === -1) continue;
    const end = idx + item.phrase.length;
    const overlaps = ranges.some((r) => !(end <= r.start || idx >= r.end));
    if (!overlaps) {
      ranges.push({ start: idx, end, item });
    }
  }
  if (ranges.length === 0) return german;

  ranges.sort((a, b) => a.start - b.start);
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  ranges.forEach((r, idx) => {
    if (r.start > cursor) {
      parts.push(german.slice(cursor, r.start));
    }
    const meta = LIAISON_TYPE_META[r.item.type];
    parts.push(
      <span
        key={`${r.start}-${idx}`}
        title={`${meta.label}：${r.item.spoken}`}
        className={`rounded-xs px-0.5 font-medium ${meta.highlightClass}`}
      >
        {german.slice(r.start, r.end)}
      </span>
    );
    cursor = r.end;
  });
  if (cursor < german.length) {
    parts.push(german.slice(cursor));
  }
  return parts;
}

interface LiaisonCardPanelProps {
  liaisons: NicosLiaison[];
  rhythm?: NicosRhythm;
  isPracticed: boolean;
  isLoopingThisCue: boolean;
  onPlayNormal: () => void;
  onPlaySlow: () => void;
  onPlayLoop: () => void;
  onTogglePracticed: () => void;
}

export const LiaisonCardPanel: React.FC<LiaisonCardPanelProps> = ({
  liaisons,
  rhythm,
  isPracticed,
  isLoopingThisCue,
  onPlayNormal,
  onPlaySlow,
  onPlayLoop,
  onTogglePracticed,
}) => {
  return (
    <div className="mt-2 rounded-lg border border-violet-200/80 bg-violet-50/40 p-2.5 space-y-2">
      {liaisons.length > 0 ? (
        <div className="space-y-1.5">
          {liaisons.map((item, idx) => {
            const meta = LIAISON_TYPE_META[item.type];
            return (
              <div
                key={`${item.phrase}-${idx}`}
                className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs"
              >
                <span
                  className={`shrink-0 inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-bold ${meta.badgeClass}`}
                >
                  {meta.label}
                </span>
                <span className="font-semibold text-slate-800">{item.phrase}</span>
                <span className="text-slate-400">→</span>
                <span className="font-mono text-[11px] font-semibold text-violet-800 bg-white px-1.5 py-0.5 rounded border border-violet-200">
                  {item.spoken}
                </span>
                <span className="text-[11px] text-slate-600">{item.note}</span>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-[11px] text-slate-400 flex items-center gap-1">
          <Sparkles className="w-3 h-3" /> 本句吐字相对清晰，可对照原速与慢速听辨重音节奏
        </p>
      )}

      {rhythm && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-violet-200/50 text-[11px]">
          <span className="shrink-0 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold text-[10px]">
            {rhythm.contour} {rhythm.contour === '↗' ? '疑问升调' : '陈述降调'}
          </span>
          {rhythm.stressed.length > 0 && (
            <span className="text-slate-700">
              重音词：
              <span className="font-semibold text-slate-900">
                {rhythm.stressed.join(' · ')}
              </span>
            </span>
          )}
          <span className="text-slate-500">{rhythm.note}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-violet-200/60">
        <button
          type="button"
          onClick={onPlaySlow}
          title="以 0.75x 慢速播放此句原声，听清连读细节"
          className="h-6 px-2 rounded-md text-[11px] font-semibold bg-white border border-slate-200 text-slate-700 hover:border-violet-400 hover:text-violet-700 flex items-center gap-1 cursor-pointer"
        >
          <Gauge className="w-3 h-3" /> 0.75x 慢听
        </button>
        <button
          type="button"
          onClick={onPlayNormal}
          title="以 1.0x 原速播放此句"
          className="h-6 px-2 rounded-md text-[11px] font-semibold bg-white border border-slate-200 text-slate-700 hover:border-indigo-400 hover:text-indigo-700 flex items-center gap-1 cursor-pointer"
        >
          <Play className="w-3 h-3" /> 1.0x 原速
        </button>
        <button
          type="button"
          onClick={onPlayLoop}
          title="单句循环播放此句，方便开口跟读模仿"
          className={`h-6 px-2 rounded-md text-[11px] font-semibold border flex items-center gap-1 cursor-pointer ${
            isLoopingThisCue
              ? 'bg-amber-500 text-white border-amber-500'
              : 'bg-white border-slate-200 text-slate-700 hover:border-amber-400 hover:text-amber-700'
          }`}
        >
          <Repeat1 className="w-3 h-3" /> 循环跟读
        </button>
        <button
          type="button"
          onClick={onTogglePracticed}
          aria-pressed={isPracticed}
          className={`ml-auto h-6 px-2 rounded-md text-[11px] font-semibold border flex items-center gap-1 cursor-pointer ${
            isPracticed
              ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
              : 'bg-white text-slate-500 border-slate-200 hover:border-emerald-300 hover:text-emerald-700'
          }`}
        >
          <Check className="w-3 h-3" /> {isPracticed ? '已练' : '打卡'}
        </button>
      </div>
    </div>
  );
};
