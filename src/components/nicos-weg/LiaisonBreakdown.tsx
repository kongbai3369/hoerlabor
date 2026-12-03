import React from 'react';
import { Check, Gauge, Play, Repeat1, Sparkles } from 'lucide-react';
import type { NicosLiaison, NicosLiaisonType, NicosRhythm } from '../../types/nicosWeg';

export const LIAISON_TYPE_META: Record<
  NicosLiaisonType,
  { label: string; badgeClass: string; highlightClass: string }
> = {
  linking: {
    label: '跨词连音',
    badgeClass: 'bg-[#F4EEF4] text-[#6D3B6E] border-[#DCC8DD]',
    highlightClass: 'border-b-2 border-[#6D3B6E] bg-[#F4EEF4]/90 text-[#49224A]',
  },
  contraction: {
    label: '缩略融合',
    badgeClass: 'bg-[#FBF3E6] text-[#9A4B16] border-[#EBD2AD]',
    highlightClass: 'border-b-2 border-[#C87D28] bg-[#FBF3E6]/90 text-[#6F340E]',
  },
  elision: {
    label: '弱读吞音',
    badgeClass: 'bg-[#FCF0EE] text-[#9C3B30] border-[#ECCAC5]',
    highlightClass: 'border-b-2 border-[#B9382C] bg-[#FCF0EE]/90 text-[#6E251E]',
  },
  assimilation: {
    label: '同化连缀',
    badgeClass: 'bg-[#E8F3F1] text-[#1D5E5C] border-[#BBDAD5]',
    highlightClass: 'border-b-2 border-[#257471] bg-[#E8F3F1]/90 text-[#144341]',
  },
  reduction: {
    label: '弱化缩读',
    badgeClass: 'bg-[#EAF1F6] text-[#1E5372] border-[#C1D7E6]',
    highlightClass: 'border-b-2 border-[#1E5372] bg-[#EAF1F6]/90 text-[#12364B]',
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
    <div className="mt-2.5 rounded-xl border border-[#DCC8DD]/90 bg-[#FAF6FA] p-3 space-y-2">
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
                  className={`shrink-0 inline-flex items-center px-1.5 py-0.5 rounded-md border text-[10px] font-semibold ${meta.badgeClass}`}
                >
                  {meta.label}
                </span>
                <span className="font-semibold text-[#1C1917]">{item.phrase}</span>
                <span className="text-[#A8A29E]">→</span>
                <span className="font-mono text-[11px] font-semibold text-[#6D3B6E] bg-white px-1.5 py-0.5 rounded-md border border-[#DCC8DD]">
                  {item.spoken}
                </span>
                <span className="text-[11px] text-[#57534E]">{item.note}</span>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-[11px] text-[#78716C] flex items-center gap-1">
          <Sparkles className="w-3 h-3" strokeWidth={1.75} /> 本句吐字相对清晰，可对照原速与慢速听辨重音节奏
        </p>
      )}

      {rhythm && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-[#E6D9E7] text-[11px]">
          <span className="shrink-0 px-1.5 py-0.5 rounded-md bg-[#E8F1F2] text-[#0F4C5C] border border-[#B9D3D8] font-semibold text-[10px]">
            {rhythm.contour} {rhythm.contour === '↗' ? '疑问升调' : '陈述降调'}
          </span>
          {rhythm.stressed.length > 0 && (
            <span className="text-[#44403C]">
              重音词：
              <span className="font-semibold text-[#1C1917]">
                {rhythm.stressed.join(' · ')}
              </span>
            </span>
          )}
          <span className="text-[#78716C]">{rhythm.note}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-[#E6D9E7]">
        <button
          type="button"
          onClick={onPlaySlow}
          title="以 0.75x 慢速播放此句原声，听清连读细节"
          className="h-6 px-2.5 rounded-lg text-[11px] font-semibold bg-white border border-[#D6CFC2] text-[#44403C] hover:border-[#6D3B6E] hover:text-[#6D3B6E] flex items-center gap-1 cursor-pointer transition-colors"
        >
          <Gauge className="w-3 h-3" strokeWidth={1.75} /> 0.75x 慢听
        </button>
        <button
          type="button"
          onClick={onPlayNormal}
          title="以 1.0x 原速播放此句"
          className="h-6 px-2.5 rounded-lg text-[11px] font-semibold bg-white border border-[#D6CFC2] text-[#44403C] hover:border-[#0F4C5C] hover:text-[#0F4C5C] flex items-center gap-1 cursor-pointer transition-colors"
        >
          <Play className="w-3 h-3" strokeWidth={1.75} /> 1.0x 原速
        </button>
        <button
          type="button"
          onClick={onPlayLoop}
          title="单句循环播放此句，方便开口跟读模仿"
          className={`h-6 px-2.5 rounded-lg text-[11px] font-semibold border flex items-center gap-1 cursor-pointer transition-colors ${
            isLoopingThisCue
              ? 'bg-[#C85A32] text-white border-[#C85A32]'
              : 'bg-white border-[#D6CFC2] text-[#44403C] hover:border-[#C85A32] hover:text-[#9A4B16]'
          }`}
        >
          <Repeat1 className="w-3 h-3" strokeWidth={1.75} /> 循环跟读
        </button>
        <button
          type="button"
          onClick={onTogglePracticed}
          aria-pressed={isPracticed}
          className={`ml-auto h-6 px-2.5 rounded-lg text-[11px] font-semibold border flex items-center gap-1 cursor-pointer transition-colors ${
            isPracticed
              ? 'bg-[#ECF5F0] text-[#245C46] border-[#B6D7C5]'
              : 'bg-white text-[#78716C] border-[#D6CFC2] hover:border-[#2E6F56] hover:text-[#245C46]'
          }`}
        >
          <Check className="w-3 h-3" strokeWidth={2} /> {isPracticed ? '已练' : '打卡'}
        </button>
      </div>
    </div>
  );
};
