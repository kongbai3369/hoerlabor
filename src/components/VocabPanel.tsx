import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Download,
  Copy,
  Check,
  BookMarked,
  Layers,
  Volume2,
  ExternalLink,
  BookOpen,
  EyeOff,
  Eye,
} from 'lucide-react';
import type { ListeningTrack, VocabItem } from '../types/listening';
import { useListeningStore } from '../store/useListeningStore';
import { speakGermanWord } from '../hooks/useAudioPlayer';

interface VocabPanelProps {
  track: ListeningTrack;
  activeSegmentIndex: number;
}

function getGenderBadge(word: string): {
  article: string | null;
  rest: string;
  colorClass: string;
} {
  if (word.startsWith('der ')) {
    return {
      article: 'der',
      rest: word.slice(4),
      colorClass: 'bg-[#EAF1F6] text-[#1D5B79] border-[#C1D7E6]',
    };
  }
  if (word.startsWith('die ')) {
    return {
      article: 'die',
      rest: word.slice(4),
      colorClass: 'bg-[#FCF0EE] text-[#A63D55] border-[#ECCAC5]',
    };
  }
  if (word.startsWith('das ')) {
    return {
      article: 'das',
      rest: word.slice(4),
      colorClass: 'bg-[#ECF5F0] text-[#245C46] border-[#C5DFD0]',
    };
  }
  return { article: null, rest: word, colorClass: '' };
}

export const VocabPanel: React.FC<VocabPanelProps> = ({
  track,
  activeSegmentIndex,
}) => {
  const { savedVocab, toggleSaveVocab, isVocabQuizMode, setVocabQuizMode } = useListeningStore();
  const [activeTab, setActiveTab] = useState<'track' | 'saved'>('track');
  const [copied, setCopied] = useState(false);
  const isQuizMode = isVocabQuizMode;
  const setIsQuizMode = (updater: boolean | ((prev: boolean) => boolean)) => {
    const next = typeof updater === 'function' ? updater(isVocabQuizMode) : updater;
    setVocabQuizMode(next);
  };
  const [revealedQuizWords, setRevealedQuizWords] = useState<Record<string, boolean>>({});
  const activeItemRef = useRef<HTMLDivElement | null>(null);

  const trackVocabList = useMemo(() => {
    const map = new Map<string, { item: VocabItem; isCurrentSentence: boolean }>();
    track.segments.forEach((seg, idx) => {
      seg.vocab?.forEach((v) => {
        const key = v.word.trim().toLowerCase();
        const existing = map.get(key);
        const isCurrent = idx === activeSegmentIndex;
        if (existing) {
          if (isCurrent) existing.isCurrentSentence = true;
        } else {
          map.set(key, { item: v, isCurrentSentence: isCurrent });
        }
      });
    });
    return Array.from(map.values());
  }, [track.segments, activeSegmentIndex]);

  const displayList: Array<{ item: VocabItem; isCurrentSentence: boolean }> =
    activeTab === 'track'
      ? trackVocabList
      : savedVocab.map((item) => ({ item, isCurrentSentence: false }));

  useEffect(() => {
    if (activeTab === 'track' && activeItemRef.current) {
      activeItemRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [activeSegmentIndex, activeTab]);

  const toggleRevealWord = (word: string) => {
    setRevealedQuizWords((prev) => ({ ...prev, [word]: !prev[word] }));
  };

  const buildAnkiTsv = () => {
    const sourceItems =
      activeTab === 'saved' && savedVocab.length > 0
        ? savedVocab
        : trackVocabList.map((x) => x.item);

    return sourceItems
      .map((v) => {
        const pluralInfo = v.plural ? ` (Pl. ${v.plural})` : '';
        const front = `<b>${v.word}</b>${pluralInfo}<br><span style="color:#57534E">${v.exampleDe}</span>`;
        const back = `[${v.pos}] <b>${v.meaning}</b><br><span style="color:#78716C">${v.exampleZh}</span>`;
        return `${front}\t${back}`;
      })
      .join('\n');
  };

  const handleCopyAnkiTsv = async () => {
    const tsv = buildAnkiTsv();
    if (!tsv) return;
    await navigator.clipboard.writeText(tsv);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadAnkiTsv = () => {
    const tsv = buildAnkiTsv();
    if (!tsv) return;
    const blob = new Blob([tsv], { type: 'text/tab-separated-values;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `anki-deutsch-${track.level}-${track.id}.tsv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <aside className="w-full lg:w-72 xl:w-80 bg-[#FAF8F4] border-l border-[#E5E0D5] flex flex-col h-full shrink-0 select-none">
      {/* 顶部词汇标签 */}
      <div className="p-3 border-b border-[#E5E0D5]/80 bg-[#FAF8F4]">
        <div className="grid grid-cols-2 gap-1 bg-[#EFECE5] p-1 rounded-xl border border-[#E5E0D5]/80">
          <button
            onClick={() => setActiveTab('track')}
            className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold tabular-nums inline-flex items-center justify-center gap-1.5 transition-all duration-180 ease-editorial cursor-pointer active:scale-[0.98] ${
              activeTab === 'track'
                ? 'bg-white text-[#0F4C5C] shadow-[0_1px_3px_rgba(28,25,23,0.08)]'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>本篇核心词 ({trackVocabList.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('saved')}
            className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold tabular-nums inline-flex items-center justify-center gap-1.5 transition-all duration-180 ease-editorial cursor-pointer active:scale-[0.98] ${
              activeTab === 'saved'
                ? 'bg-white text-[#0F4C5C] shadow-[0_1px_3px_rgba(28,25,23,0.08)]'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            <BookMarked className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>生词本 ({savedVocab.length})</span>
          </button>
        </div>
      </div>

      {/* 词性与自测回忆开关 */}
      <div className="px-3.5 py-2 bg-[#F6F4EF]/85 border-b border-[#E5E0D5]/70 flex items-center justify-between text-[11px] text-[#78716C] font-medium gap-2">
        <button
          onClick={() => {
            setIsQuizMode((prev) => !prev);
            setRevealedQuizWords({});
          }}
          title="遮住中文释义，点词条进行闪卡自测回忆"
          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold transition-all duration-180 ease-editorial cursor-pointer active:scale-[0.97] ${
            isQuizMode
              ? 'bg-[#FBF3E6] border-[#EBD2AD] text-[#9A4B16]'
              : 'bg-white border-[#E5E0D5] text-[#57534E] hover:text-[#1C1917]'
          }`}
        >
          {isQuizMode ? (
            <EyeOff className="w-3 h-3" strokeWidth={1.75} />
          ) : (
            <Eye className="w-3 h-3" strokeWidth={1.75} />
          )}
          <span>{isQuizMode ? '自测模式: 开' : '自测遮义'}</span>
        </button>

        <div className="flex items-center gap-2 shrink-0 text-[11px]">
          <span className="text-[#1D5B79] font-semibold">der</span>
          <span className="text-[#A63D55] font-semibold">die</span>
          <span className="text-[#245C46] font-semibold">das</span>
          <span className="text-[#A8A29E]">· Katja</span>
        </div>
      </div>

      {/* 词汇列表 */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {displayList.length === 0 ? (
          <div className="text-center py-12 text-[#78716C] text-xs leading-relaxed px-4">
            {activeTab === 'saved'
              ? '生词本为空，点击卡片右上角书签即可收藏并随时导出至 Anki'
              : '本篇暂无挂载核心词（可在正文中开启“点词查音”随时点击查读）'}
          </div>
        ) : (
          displayList.map(({ item, isCurrentSentence }, itemIdx) => {
            const isSaved = savedVocab.some((v) => v.word === item.word);
            const { article, rest, colorClass } = getGenderBadge(item.word);
            const pureLookupWord = rest.replace(/\s*\(\+.*\)/g, '').trim();
            const forvoUrl = `https://de.forvo.com/word/${encodeURIComponent(pureLookupWord)}/#de`;
            const isHidden = isQuizMode && !revealedQuizWords[item.word];

            return (
              <div
                key={`${item.word}-${itemIdx}`}
                ref={isCurrentSentence ? activeItemRef : null}
                onClick={() => {
                  if (isQuizMode) toggleRevealWord(item.word);
                }}
                className={`p-3.5 rounded-xl ${isQuizMode ? 'cursor-pointer' : ''} ${
                  isCurrentSentence ? 'bezel-card-active' : 'bezel-card'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center flex-wrap gap-1.5">
                    {article && (
                      <span
                        className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-md border ${colorClass}`}
                      >
                        {article}
                      </span>
                    )}
                    <span className="text-[14px] font-semibold text-[#1C1917]">{rest}</span>
                    {item.plural && (
                      <span className="text-[11px] text-[#78716C] font-mono">
                        (Pl. {item.plural})
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        void speakGermanWord(item.word);
                      }}
                      title="播放微软 Katja 标准德语发音"
                      className="p-1.5 rounded-lg text-[#78716C] hover:text-[#0F4C5C] hover:bg-[#E8F1F2] transition-colors cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </button>

                    <a
                      href={`https://de.wiktionary.org/wiki/${encodeURIComponent(pureLookupWord)}`}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      title="在德语维基词典查看词条变位与释义"
                      className="p-1.5 rounded-lg text-[#78716C] hover:text-[#1D5B79] hover:bg-[#EAF1F6] transition-colors"
                    >
                      <BookOpen className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </a>

                    <a
                      href={forvoUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      title="在 Forvo 中听更多母语者发音"
                      className="p-1.5 rounded-lg text-[#78716C] hover:text-[#9A4B16] hover:bg-[#FBF3E6] transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </a>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSaveVocab(item);
                      }}
                      title={isSaved ? '从生词本移除' : '加入生词本'}
                      className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                        isSaved
                          ? 'text-[#C85A32] hover:text-[#A24923]'
                          : 'text-[#78716C] hover:text-[#1C1917] hover:bg-[#EFECE5]'
                      }`}
                    >
                      <Bookmark
                        className="w-3.5 h-3.5"
                        strokeWidth={1.75}
                        fill={isSaved ? 'currentColor' : 'none'}
                      />
                    </button>
                  </div>
                </div>

                <div
                  className={`mt-2 flex items-center gap-2 transition-opacity duration-200 ${
                    isHidden ? 'blur-sm select-none opacity-60' : ''
                  }`}
                >
                  <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[#EFECE5] text-[#57534E] font-medium">
                    {item.pos}
                  </span>
                  <span className="text-xs font-semibold text-[#0F4C5C]">
                    {item.meaning}
                  </span>
                </div>

                <div className="mt-2.5 pt-2 border-t border-[#EFECE5] text-xs space-y-1">
                  <p className="text-[#44403C] italic font-editorial text-[13px] leading-snug">
                    {item.exampleDe}
                  </p>
                  <p
                    className={`text-[#78716C] leading-relaxed transition-opacity duration-200 ${
                      isHidden ? 'blur-sm select-none opacity-50' : ''
                    }`}
                  >
                    {item.exampleZh}
                  </p>
                  {isHidden && (
                    <p className="text-[10px] text-[#9A4B16] font-medium">
                      点击此卡核对中文释义
                    </p>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* 底部 Anki 导出区 */}
      <div className="p-3.5 border-t border-[#E5E0D5] bg-[#F6F4EF]/95 space-y-2 pb-[calc(9rem+env(safe-area-inset-bottom,0px))] lg:pb-28 select-none">
        <div className="text-[11px] text-[#78716C] flex items-center justify-between font-medium">
          <span>Anki 制表符导出 (FSRS)</span>
          <span className="text-[#0F4C5C] font-semibold">
            {activeTab === 'saved' && savedVocab.length > 0 ? '导出生词' : '导出本篇'}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={handleCopyAnkiTsv}
            disabled={displayList.length === 0}
            className="py-2 px-3 rounded-xl bg-white hover:bg-[#EFECE5]/70 border border-[#D6CFC2] disabled:opacity-40 text-xs font-medium text-[#1C1917] inline-flex items-center justify-center gap-1.5 transition-all duration-180 ease-editorial cursor-pointer active:scale-[0.97]"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#2E6F56]" strokeWidth={2} />
                <span className="text-[#2E6F56] font-semibold">已复制 TSV</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>复制 TSV</span>
              </>
            )}
          </button>

          <button
            onClick={handleDownloadAnkiTsv}
            disabled={displayList.length === 0}
            className="py-2 px-3 rounded-xl bg-[#0F4C5C] hover:bg-[#0B3B48] disabled:opacity-40 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 transition-all duration-180 ease-editorial cursor-pointer shadow-[0_2px_6px_rgba(15,76,92,0.22)] active:scale-[0.97]"
          >
            <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>下载 .tsv</span>
          </button>
        </div>
      </div>
    </aside>
  );
};
