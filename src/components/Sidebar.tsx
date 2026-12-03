import React, { useState, useMemo } from 'react';
import {
  Headphones,
  Radio,
  Plus,
  Tag,
  Search,
  X,
  CheckCircle2,
  RotateCcw,
  Sparkles,
  Trash2,
  GraduationCap,
  Newspaper,
  Podcast,
  Mic,
  PenLine,
  Target,
} from 'lucide-react';
import type { CefrLevel, SourceCategory } from '../types/listening';
import {
  LEVEL_BADGE_STYLE,
  SOURCE_CATEGORY_META,
  getSourceDisplayInfo,
} from '../types/listening';
import { useListeningStore, mergeAllTracks } from '../store/useListeningStore';
import { ImportModal } from './ImportModal';
import { SourceBadge } from './SourceBadge';

const LEVELS: Array<CefrLevel | 'ALL'> = ['ALL', 'A1', 'A2', 'B1', 'B2', 'C1', 'TestDaF'];
const CATEGORY_ORDER: SourceCategory[] = ['exam', 'news', 'podcast', 'authentic', 'custom'];

const CATEGORY_ICON: Record<SourceCategory, React.FC<{ className?: string; strokeWidth?: number | string }>> = {
  exam: GraduationCap,
  news: Newspaper,
  podcast: Podcast,
  authentic: Mic,
  custom: PenLine,
};

interface SidebarProps {
  onSelectTrack?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ onSelectTrack }) => {
  const {
    selectedLevel,
    setSelectedLevel,
    selectedSourceCategory,
    setSelectedSourceCategory,
    selectedSource,
    setSelectedSource,
    searchQuery,
    setSearchQuery,
    onlyUncompleted,
    setOnlyUncompleted,
    resetFilters,
    currentTrackId,
    setCurrentTrackId,
    customTracks,
    deleteCustomTrack,
    remoteCatalog,
    isCatalogLoaded,
    loadedTrackDetails,
    completedTrackIds,
    dictationScores,
  } = useListeningStore();

  const [isImportOpen, setIsImportOpen] = useState(false);
  const [selectedTopic, setSelectedTopic] = useState<string>('ALL');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const allTracks = useMemo(
    () => mergeAllTracks(customTracks, remoteCatalog, loadedTrackDetails),
    [customTracks, remoteCatalog, loadedTrackDetails]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<SourceCategory, number> = {
      exam: 0,
      news: 0,
      podcast: 0,
      authentic: 0,
      custom: 0,
    };
    allTracks.forEach((t) => {
      const cat = t.sourceCategory || getSourceDisplayInfo(t).category;
      counts[cat] = (counts[cat] || 0) + 1;
    });
    return counts;
  }, [allTracks]);

  const activeCategories = useMemo(
    () => CATEGORY_ORDER.filter((cat) => categoryCounts[cat] > 0),
    [categoryCounts]
  );

  const availableSources = useMemo(() => {
    const map = new Map<string, number>();
    allTracks.forEach((t) => {
      const cat = t.sourceCategory || getSourceDisplayInfo(t).category;
      if (selectedSourceCategory !== 'ALL' && cat !== selectedSourceCategory) return;
      map.set(t.source, (map.get(t.source) || 0) + 1);
    });
    return Array.from(map.entries());
  }, [allTracks, selectedSourceCategory]);

  const topics = useMemo(() => {
    const set = new Set<string>();
    allTracks.forEach((t) => {
      if (t.topic) set.add(t.topic);
    });
    return Array.from(set);
  }, [allTracks]);

  const filteredTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allTracks.filter((track) => {
      const cat = track.sourceCategory || getSourceDisplayInfo(track).category;
      const matchCategory = selectedSourceCategory === 'ALL' || cat === selectedSourceCategory;
      const matchSource = selectedSource === 'ALL' || track.source === selectedSource;
      const matchLevel = selectedLevel === 'ALL' || track.level === selectedLevel;
      const matchTopic = selectedTopic === 'ALL' || track.topic === selectedTopic;
      const matchUncompleted = !onlyUncompleted || !completedTrackIds.includes(track.id);
      const matchQuery =
        !q ||
        track.title.toLowerCase().includes(q) ||
        track.topic.toLowerCase().includes(q) ||
        track.source.toLowerCase().includes(q) ||
        (track.taskSection || '').toLowerCase().includes(q);
      return (
        matchCategory &&
        matchSource &&
        matchLevel &&
        matchTopic &&
        matchUncompleted &&
        matchQuery
      );
    });
  }, [
    allTracks,
    selectedSourceCategory,
    selectedSource,
    selectedLevel,
    selectedTopic,
    onlyUncompleted,
    completedTrackIds,
    searchQuery,
  ]);

  const handleResetAll = () => {
    resetFilters();
    setSelectedTopic('ALL');
  };

  return (
    <aside className="w-full lg:w-72 xl:w-84 bg-[#FAF8F4] border-r border-[#E5E0D5] flex flex-col h-full select-none shrink-0">
      {/* 顶部语料库概览与自定义导入入口 */}
      <div className="px-4 py-3.5 border-b border-[#E5E0D5]/80 flex items-center justify-between gap-3 bg-[#FAF8F4]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="lg:hidden w-8 h-8 rounded-lg bg-[#0F4C5C] flex items-center justify-center text-[#FAF8F4] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] shrink-0">
            <Headphones className="w-4 h-4" strokeWidth={1.8} />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-semibold text-[#1C1917] tracking-tight flex items-center gap-2 flex-wrap">
              <span className="font-editorial text-[15px] truncate">HörLabor 语料库</span>
              <span className="text-[10px] font-semibold tabular-nums px-2 py-0.5 rounded-full bg-[#ECF5F0] text-[#245C46] border border-[#C5DFD0] shrink-0">
                {completedTrackIds.length}/{isCatalogLoaded ? allTracks.length : '…'} 已练
              </span>
            </h1>
            <p className="text-[11px] text-[#78716C] font-normal truncate mt-0.5">
              真题 · 慢速新闻 · 播客 · 母语原声
            </p>
          </div>
        </div>

        <button
          onClick={() => setIsImportOpen(true)}
          title="导入自定义德语语料"
          className="p-2 rounded-xl bg-white hover:bg-[#E8F1F2] text-[#0F4C5C] border border-[#D6CFC2] hover:border-[#0F4C5C]/40 transition-all duration-180 ease-editorial cursor-pointer shadow-[0_1px_2px_rgba(28,25,23,0.04)] active:scale-[0.96] shrink-0"
        >
          <Plus className="w-4 h-4" strokeWidth={1.85} />
        </button>
      </div>

      {/* 关键词搜索 + 未学筛选栏 */}
      <div className="px-3 pt-2.5 pb-2 border-b border-[#E5E0D5]/60 bg-[#FAF8F4] flex items-center gap-2">
        <div className="relative flex-1">
          <Search
            className="w-3.5 h-3.5 text-[#78716C] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.75}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜标题、考点、来源…"
            className="w-full pl-8 pr-6 py-1.5 rounded-xl bg-[#EFECE5]/75 border border-[#E5E0D5] text-xs text-[#1C1917] placeholder:text-[#78716C] focus:bg-white focus:border-[#0F4C5C]/50 focus:ring-2 focus:ring-[#0F4C5C]/10 focus:outline-none transition-all duration-180 ease-editorial"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              aria-label="清空搜索"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-[#78716C] hover:text-[#1C1917] cursor-pointer"
            >
              <X className="w-3 h-3" strokeWidth={1.75} />
            </button>
          )}
        </div>

        <button
          onClick={() => setOnlyUncompleted(!onlyUncompleted)}
          title="仅显示尚未听完练习的篇目"
          className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border transition-all duration-180 ease-editorial cursor-pointer whitespace-nowrap active:scale-[0.97] ${
            onlyUncompleted
              ? 'bg-[#ECF5F0] border-[#B6D7C5] text-[#245C46]'
              : 'bg-white border-[#E5E0D5] text-[#57534E] hover:bg-[#EFECE5]/60 hover:text-[#1C1917]'
          }`}
        >
          只看未学
        </button>
      </div>

      {/* 动态内容分类筛选 */}
      <div className="px-3 py-2 border-b border-[#E5E0D5]/70 bg-[#F6F4EF]/75 space-y-1.5">
        <div className="relative">
          <div className="flex items-center gap-1.5 overflow-x-auto lg:flex-wrap lg:overflow-visible pb-0.5 pr-5 lg:pr-0 scrollbar-none">
            <button
              onClick={() => setSelectedSourceCategory('ALL')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold tabular-nums transition-all duration-180 ease-editorial cursor-pointer whitespace-nowrap shrink-0 active:scale-[0.97] ${
                selectedSourceCategory === 'ALL'
                  ? 'bg-[#0F4C5C] text-white shadow-[0_1px_3px_rgba(15,76,92,0.28)]'
                  : 'bg-white text-[#57534E] hover:text-[#1C1917] border border-[#E5E0D5]'
              }`}
            >
              全部 ({isCatalogLoaded ? allTracks.length : '…'})
            </button>
            {activeCategories.map((cat) => {
              const meta = SOURCE_CATEGORY_META[cat];
              const Icon = CATEGORY_ICON[cat];
              const active = selectedSourceCategory === cat;
              return (
                <button
                  key={cat}
                  onClick={() => setSelectedSourceCategory(cat)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all duration-180 ease-editorial cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1 active:scale-[0.97] ${
                    active
                      ? 'bg-[#0F4C5C] text-white shadow-[0_1px_3px_rgba(15,76,92,0.28)]'
                      : 'bg-white text-[#57534E] hover:text-[#1C1917] border border-[#E5E0D5]'
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" strokeWidth={1.75} />
                  <span>{meta.label}</span>
                  <span
                    className={`text-[10px] tabular-nums ${
                      active ? 'text-white/75' : 'text-[#78716C]'
                    }`}
                  >
                    {categoryCounts[cat]}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="lg:hidden pointer-events-none absolute right-0 top-0 bottom-0 w-6 bg-gradient-to-l from-[#F6F4EF] to-transparent" />
        </div>

        {/* 二级具体站点过滤胶囊 */}
        {availableSources.length > 1 && (
          <div className="relative">
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5 pr-6 scrollbar-none">
              <button
                onClick={() => setSelectedSource('ALL')}
                className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors duration-160 cursor-pointer whitespace-nowrap ${
                  selectedSource === 'ALL'
                    ? 'bg-[#1C1917] text-[#FAF8F4] font-semibold'
                    : 'bg-[#EFECE5] text-[#57534E] hover:bg-[#E5E0D5]'
                }`}
              >
                全站点
              </button>
              {availableSources.map(([srcName, cnt]) => {
                const info = getSourceDisplayInfo({ source: srcName });
                const active = selectedSource === srcName;
                return (
                  <button
                    key={srcName}
                    onClick={() => setSelectedSource(srcName)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors duration-160 cursor-pointer whitespace-nowrap inline-flex items-center gap-1 ${
                      active
                        ? 'bg-[#E8F1F2] text-[#0F4C5C] border border-[#B9D3D8] font-semibold'
                        : 'bg-white text-[#57534E] border border-[#E5E0D5] hover:bg-[#EFECE5]/60'
                    }`}
                  >
                    <span>{info.shortLabel}</span>
                    <span className="text-[10px] opacity-70 tabular-nums">{cnt}</span>
                  </button>
                );
              })}
            </div>
            <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-6 bg-gradient-to-l from-[#F6F4EF] to-transparent" />
          </div>
        )}
      </div>

      {/* 欧标等级筛选栏 */}
      <div className="px-3 py-2 border-b border-[#E5E0D5]/70 bg-[#FAF8F4]">
        <div className="grid grid-cols-4 gap-1.5">
          {LEVELS.map((lvl) => {
            const active = selectedLevel === lvl;
            const isTestDaf = lvl === 'TestDaF';
            const count =
              lvl === 'ALL'
                ? allTracks.length
                : allTracks.filter((t) => t.level === lvl).length;
            return (
              <button
                key={lvl}
                onClick={() => setSelectedLevel(lvl)}
                className={`py-1 px-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-all duration-180 ease-editorial text-center cursor-pointer flex items-center justify-center gap-1 active:scale-[0.97] ${
                  isTestDaf ? 'col-span-2' : 'col-span-1'
                } ${
                  active
                    ? 'bg-[#0F4C5C] text-white shadow-[0_1px_3px_rgba(15,76,92,0.25)]'
                    : 'bg-white text-[#57534E] hover:text-[#1C1917] hover:bg-[#EFECE5]/50 border border-[#E5E0D5]'
                }`}
              >
                <span>
                  {lvl === 'ALL' ? (
                    <>
                      全部<span className="hidden xl:inline">等级</span>
                    </>
                  ) : (
                    lvl
                  )}
                </span>
                <span
                  className={`text-[10px] tabular-nums font-normal ${
                    active ? 'text-white/75' : 'text-[#78716C]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 主题标签分类栏 */}
      <div className="px-3 py-2 border-b border-[#E5E0D5]/70 bg-[#FAF8F4]">
        <div className="relative">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 pr-6 scrollbar-none text-xs">
            <Tag className="w-3.5 h-3.5 text-[#78716C] shrink-0" strokeWidth={1.75} />
            <button
              onClick={() => setSelectedTopic('ALL')}
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors duration-160 cursor-pointer ${
                selectedTopic === 'ALL'
                  ? 'bg-[#1C1917] text-[#FAF8F4] font-semibold'
                  : 'bg-[#EFECE5] text-[#57534E] hover:bg-[#E5E0D5]'
              }`}
            >
              全部主题
            </button>
            {topics.map((t) => (
              <button
                key={t}
                onClick={() => setSelectedTopic(t)}
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors duration-160 cursor-pointer ${
                  selectedTopic === t
                    ? 'bg-[#0F4C5C] text-white font-semibold'
                    : 'bg-[#EFECE5] text-[#57534E] hover:bg-[#E5E0D5]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-7 bg-gradient-to-l from-[#FAF8F4] to-transparent" />
        </div>
      </div>

      {/* 曲目列表 */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5 pb-[calc(9rem+env(safe-area-inset-bottom,0px))] lg:pb-3">
        {filteredTracks.length === 0 ? (
          <div className="text-center py-10 px-4 space-y-3">
            <p className="text-[#78716C] text-sm">当前筛选条件下暂无匹配曲目</p>
            <button
              onClick={handleResetAll}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#E8F1F2] text-[#0F4C5C] hover:bg-[#D8E7E9] border border-[#B9D3D8] text-xs font-semibold cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>重置所有筛选</span>
            </button>
          </div>
        ) : (
          filteredTracks.map((track) => {
            const isSelected = track.id === currentTrackId;
            const isCompleted = completedTrackIds.includes(track.id);
            const score = dictationScores[track.id];
            const segCount = track.segmentCount ?? track.segments?.length ?? 0;

            return (
              <button
                key={track.id}
                onClick={() => {
                  setCurrentTrackId(track.id);
                  onSelectTrack?.();
                }}
                className={`w-full text-left p-3.5 rounded-xl cursor-pointer relative overflow-hidden ${
                  isSelected ? 'bezel-card-active' : 'bezel-card'
                }`}
              >
                {isSelected && (
                  <div className="absolute left-0 top-2.5 bottom-2.5 w-1 bg-[#0F4C5C] rounded-r-full" />
                )}

                {/* 顶栏：分级 + 动态来源 + 主题 */}
                <div className="flex items-center justify-between gap-1.5 mb-2 flex-wrap">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md border shrink-0 ${
                        LEVEL_BADGE_STYLE[track.level]
                      }`}
                    >
                      {track.level}
                    </span>
                    <SourceBadge track={track} compact />
                  </div>

                  <span className="text-[10px] text-[#57534E] font-medium bg-[#EFECE5]/80 px-1.5 py-0.5 rounded-md border border-[#E5E0D5] truncate max-w-[110px]">
                    {track.topic}
                  </span>
                </div>

                {/* 标题 + 完成打卡、自定义删除 */}
                <div className="flex items-start justify-between gap-1.5 mb-1.5">
                  <h3
                    className={`text-[13.5px] leading-snug line-clamp-1 ${
                      isSelected ? 'text-[#0F4C5C] font-bold' : 'text-[#1C1917] font-semibold'
                    }`}
                  >
                    {track.title}
                  </h3>
                  <div className="flex items-center gap-1 shrink-0 mt-0.5">
                    {track.id.startsWith('custom-') && (
                      <span
                        role="button"
                        tabIndex={0}
                        title={confirmDeleteId === track.id ? '再次点击确认删除' : '删除此导入曲目'}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (confirmDeleteId === track.id) {
                            deleteCustomTrack(track.id);
                            setConfirmDeleteId(null);
                          } else {
                            setConfirmDeleteId(track.id);
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            e.stopPropagation();
                            if (confirmDeleteId === track.id) {
                              deleteCustomTrack(track.id);
                              setConfirmDeleteId(null);
                            } else {
                              setConfirmDeleteId(track.id);
                            }
                          }
                        }}
                        onMouseLeave={() => {
                          if (confirmDeleteId === track.id) setConfirmDeleteId(null);
                        }}
                        className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-semibold transition-colors cursor-pointer ${
                          confirmDeleteId === track.id
                            ? 'bg-[#B9382C] text-white'
                            : 'text-[#78716C] hover:text-[#B9382C] hover:bg-[#FDF1F0]'
                        }`}
                      >
                        <Trash2 className="w-3 h-3" strokeWidth={1.75} />
                        {confirmDeleteId === track.id && <span>确认?</span>}
                      </span>
                    )}
                    {isCompleted && (
                      <span title="已完成精听">
                        <CheckCircle2 className="w-4 h-4 text-[#2E6F56]" strokeWidth={1.9} />
                      </span>
                    )}
                  </div>
                </div>

                {/* 考点 / 栏目副标签 */}
                {track.taskSection && (
                  <div className="mb-2 flex items-center gap-1.5 flex-wrap">
                    <span
                      title={track.taskSection}
                      className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-[#F4EEF4] text-[#6D3B6E] border border-[#DCC8DD] truncate max-w-full"
                    >
                      <Target className="w-2.5 h-2.5 shrink-0" strokeWidth={1.9} />
                      <span className="truncate">{track.taskSection}</span>
                    </span>
                    {score && score.total > 0 && (
                      <span className="text-[10px] font-mono tabular-nums font-semibold px-1.5 py-0.5 rounded-md bg-[#ECF5F0] text-[#245C46] border border-[#C5DFD0]">
                        听写 {score.correct}/{score.total}
                      </span>
                    )}
                  </div>
                )}

                {/* 底栏：音频模式 + 句数 + 时长 */}
                <div className="flex items-center justify-between text-xs text-[#78716C] pt-2 border-t border-[#EFECE5]">
                  {track.audioUrl ? (
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#2E6F56] font-medium tabular-nums">
                      <Radio className="w-3 h-3" strokeWidth={1.8} />
                      <span>
                        原声音频 ({track.duration ? `${Math.floor(track.duration)}s` : 'MP3'})
                      </span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#9A4B16] font-medium">
                      <Sparkles className="w-3 h-3" strokeWidth={1.8} />
                      <span>TTS 文本驱动</span>
                    </span>
                  )}
                  <span className="shrink-0 text-[#78716C] font-medium text-[11px] tabular-nums">
                    {segCount} 句精听
                  </span>
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* 底部快捷键提示 */}
      <div className="hidden lg:block px-4 py-3 border-t border-[#E5E0D5] bg-[#F6F4EF]/90 text-[11px] text-[#78716C] space-y-1.5 pb-28 select-none">
        <div className="flex justify-between items-center">
          <span>单句自由点播</span>
          <div className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 bg-white border border-[#D6CFC2] rounded-md text-[#1C1917] font-mono text-[10px] shadow-[0_1px_0_#D6CFC2]">
              1~9
            </kbd>
            <span className="text-[#A8A29E]">/</span>
            <kbd className="px-1.5 py-0.5 bg-white border border-[#D6CFC2] rounded-md text-[#1C1917] font-mono text-[10px] shadow-[0_1px_0_#D6CFC2]">
              ← / →
            </kbd>
          </div>
        </div>
        <div className="flex justify-between items-center">
          <span>播放 / 暂停</span>
          <kbd className="px-1.5 py-0.5 bg-white border border-[#D6CFC2] rounded-md text-[#1C1917] font-mono text-[10px] shadow-[0_1px_0_#D6CFC2]">
            Space
          </kbd>
        </div>
        <div className="flex justify-between items-center">
          <span>单句循环开关</span>
          <kbd className="px-1.5 py-0.5 bg-white border border-[#D6CFC2] rounded-md text-[#1C1917] font-mono text-[10px] shadow-[0_1px_0_#D6CFC2]">
            L
          </kbd>
        </div>
      </div>

      <ImportModal isOpen={isImportOpen} onClose={() => setIsImportOpen(false)} />
    </aside>
  );
};
