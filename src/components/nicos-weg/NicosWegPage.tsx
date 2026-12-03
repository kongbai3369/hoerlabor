import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  Film,
  Loader2,
  Pause,
  Play,
  Repeat1,
  Search,
} from 'lucide-react';
import { clampNicosRate, NICOS_MAX_RATE, NICOS_MIN_RATE, useNicosWegStore } from '../../store/useNicosWegStore';
import { useNicosWegPlayer } from '../../hooks/useNicosWegPlayer';
import { NICOS_LEVELS } from '../../types/nicosWeg';
import type { NicosCue, NicosEpisodeDetail, NicosTextMode } from '../../types/nicosWeg';
import { LIAISON_TYPE_META, LiaisonCardPanel, renderGermanWithLiaisons } from './LiaisonBreakdown';

const TEXT_MODES: { mode: NicosTextMode; label: string; hint: string }[] = [
  { mode: 'bilingual', label: '中德双语', hint: '德语 + 中文翻译' },
  { mode: 'de_only', label: '仅德语', hint: '隐藏中文翻译' },
  { mode: 'blind', label: '盲听', hint: '隐藏全部文本' },
  { mode: 'liaison', label: '口语连读', hint: '依托原声练习日常德语连音、弱读与缩略' },
];

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function findActiveCue(cues: NicosCue[], t: number): number {
  let active = -1;
  for (let i = 0; i < cues.length; i++) {
    if (cues[i].startTime <= t + 0.05) active = i;
    else break;
  }
  return active;
}

interface DetailState {
  id: string | null;
  data: NicosEpisodeDetail | null;
  status: 'idle' | 'loading' | 'ready' | 'error';
}

export const NicosWegPage: React.FC = () => {
  const {
    catalog,
    catalogStatus,
    loadCatalog,
    level,
    setLevel,
    textMode,
    setTextMode,
    playbackRate,
    setPlaybackRate,
    quality,
    setQuality,
    currentEpisodeId,
    setCurrentEpisodeId,
    completedEpisodes,
    markCompleted,
    practicedLiaisonKeys,
    togglePracticedLiaison,
    liaisonOnlyFilter,
    setLiaisonOnlyFilter,
  } = useNicosWegStore();

  const [search, setSearch] = useState('');
  const [unit, setUnit] = useState('');
  const [detail, setDetail] = useState<DetailState>({ id: null, data: null, status: 'idle' });
  const [peeked, setPeeked] = useState<Set<number>>(() => new Set());
  const [videoError, setVideoError] = useState(false);
  const requestIdRef = useRef(0);
  const cueListRef = useRef<HTMLDivElement>(null);
  const episodeListRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const episodes = useMemo(() => catalog?.episodes ?? [], [catalog]);

  const currentEpisode = useMemo(
    () =>
      episodes.find((e) => e.id === currentEpisodeId) ??
      episodes.find((e) => e.level === level) ??
      episodes[0] ??
      null,
    [episodes, currentEpisodeId, level]
  );

  const loadDetail = useCallback(async (id: string) => {
    const requestId = ++requestIdRef.current;
    setDetail((prev) => ({ id, data: prev.id === id ? prev.data : null, status: 'loading' }));
    try {
      // no-store：每次选集都拿到最新字幕，也保证 200 响应（不会被 304 截断）
      const res = await fetch(`/data/nicos-weg/episodes/${id}.json`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as NicosEpisodeDetail;
      if (requestId !== requestIdRef.current) return;
      setDetail({ id, data, status: 'ready' });
    } catch {
      if (requestId !== requestIdRef.current) return;
      setDetail({ id, data: null, status: 'error' });
    }
  }, []);

  // 首次进入：自动载入上次观看（或当前等级第一集）的字幕
  const autoLoadedRef = useRef(false);
  useEffect(() => {
    if (autoLoadedRef.current || !currentEpisode) return;
    autoLoadedRef.current = true;
    void loadDetail(currentEpisode.id);
  }, [currentEpisode, loadDetail]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cues = useMemo(
    () => (detail.data && detail.id === currentEpisode?.id ? detail.data.cues : []),
    [detail, currentEpisode?.id]
  );

  const player = useNicosWegPlayer(
    videoRef,
    cues,
    playbackRate,
    () => {
      if (currentEpisode) markCompleted(currentEpisode.id);
    },
    () => setVideoError(true)
  );

  const videoSrc = currentEpisode
    ? quality === 'hd' && currentEpisode.hdMp4Url
      ? currentEpisode.hdMp4Url
      : currentEpisode.mp4Url
    : '';

  const selectEpisode = (id: string) => {
    player.pause();
    if (id !== currentEpisode?.id) {
      setVideoError(false);
    }
    setPeeked(new Set());
    setCurrentEpisodeId(id);
    void loadDetail(id);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      rootRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const changeRate = (rate: number) => {
    const next = clampNicosRate(rate);
    player.applyRate(next);
    setPlaybackRate(next);
  };

  const toggleQuality = () => {
    if (!currentEpisode?.hdMp4Url) return;
    player.rememberPositionForSourceSwap();
    setQuality(quality === 'hd' ? 'sd' : 'hd');
  };

  const changeTextMode = (mode: NicosTextMode) => {
    setTextMode(mode);
    setPeeked(new Set());
  };

  const levelEpisodes = useMemo(() => episodes.filter((e) => e.level === level), [episodes, level]);
  const units = useMemo(() => {
    const seen: string[] = [];
    levelEpisodes.forEach((e) => {
      if (!seen.includes(e.unit)) seen.push(e.unit);
    });
    return seen;
  }, [levelEpisodes]);

  const filteredEpisodes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return levelEpisodes.filter((e) => {
      if (unit && e.unit !== unit) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.unit.toLowerCase().includes(q) ||
        String(e.episodeNumber) === q
      );
    });
  }, [levelEpisodes, search, unit]);

  const activeIndex =
    player.singleCueIndex !== null ? player.singleCueIndex : findActiveCue(cues, player.currentTime);

  const liaisonCues = useMemo(
    () =>
      cues
        .map((cue, index) => ({ cue, index }))
        .filter(({ cue }) => (cue.liaisons?.length ?? 0) > 0),
    [cues]
  );

  const totalLiaisonPoints = useMemo(
    () => liaisonCues.reduce((sum, item) => sum + (item.cue.liaisons?.length ?? 0), 0),
    [liaisonCues]
  );

  const practicedInEpisode = useMemo(() => {
    if (!currentEpisode) return 0;
    return liaisonCues.filter(({ cue }) =>
      practicedLiaisonKeys.includes(`${currentEpisode.id}:${cue.id}`)
    ).length;
  }, [currentEpisode, liaisonCues, practicedLiaisonKeys]);

  const visibleCueItems = useMemo(() => {
    if (textMode === 'liaison' && liaisonOnlyFilter && liaisonCues.length > 0) {
      return liaisonCues;
    }
    return cues.map((cue, index) => ({ cue, index }));
  }, [textMode, liaisonOnlyFilter, liaisonCues, cues]);

  const playCueAtRate = (cueIndex: number, rate: number, loop?: boolean) => {
    changeRate(rate);
    if (typeof loop === 'boolean') {
      player.setLoopCue(loop);
    }
    player.playCue(cueIndex);
  };

  const playNextLiaisonCue = () => {
    if (liaisonCues.length === 0) return;
    const next = liaisonCues.find((item) => item.index > activeIndex) ?? liaisonCues[0];
    player.playCue(next.index);
  };

  // 整段播放时让当前句保持在字幕列表可视范围内
  useEffect(() => {
    if (!player.isPlaying || activeIndex < 0) return;
    const container = cueListRef.current;
    const el = container?.querySelector<HTMLElement>(`[data-cue-index="${activeIndex}"]`);
    if (!container || !el) return;
    if (container.scrollHeight <= container.clientHeight + 1) {
      // 移动端字幕列表随页面滚动：把当前句滚到视频下方的可视区
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.45 || rect.bottom > window.innerHeight - 70) {
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
      return;
    }
    const cTop = container.scrollTop;
    const cBottom = cTop + container.clientHeight;
    const eTop = el.getBoundingClientRect().top - container.getBoundingClientRect().top + cTop;
    const eBottom = eTop + el.offsetHeight;
    if (eTop < cTop || eBottom > cBottom) {
      container.scrollTo({ top: Math.max(0, eTop - container.clientHeight / 3), behavior: 'smooth' });
    }
  }, [activeIndex, player.isPlaying]);

  // 页面快捷键：空格 播放/暂停整段；← → 单句播放上一句 / 下一句
  const { togglePlay, playCue } = player;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.code === 'ArrowLeft' && cues.length > 0) {
        e.preventDefault();
        playCue(Math.max(0, activeIndex - 1));
      } else if (e.code === 'ArrowRight' && cues.length > 0) {
        e.preventDefault();
        playCue(Math.min(cues.length - 1, activeIndex + 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIndex, cues.length, playCue, togglePlay]);

  const levelCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    episodes.forEach((e) => {
      counts[e.level] = (counts[e.level] ?? 0) + 1;
    });
    return counts;
  }, [episodes]);

  const progressMax = player.duration > 0 ? player.duration : currentEpisode?.duration ?? 0;

  return (
    <div
      ref={rootRef}
      data-testid="nicos-weg-page"
      className="flex-1 min-h-0 flex flex-col lg:flex-row paper-canvas overflow-y-auto lg:overflow-hidden pb-[calc(3.5rem+env(safe-area-inset-bottom,0px))] lg:pb-0"
    >
      {/* 主区：视频 + 控制 + 字幕 */}
      <section className="order-1 lg:order-2 flex-1 min-w-0 flex flex-col lg:h-full">
        <div className="sticky top-0 z-20 bg-[#151412] lg:static">
          <div className="mx-auto w-full max-w-4xl">
            {currentEpisode ? (
              <video
                ref={videoRef}
                data-testid="nw-video"
                src={videoSrc}
                poster={currentEpisode.posterUrl ?? undefined}
                playsInline
                preload="metadata"
                className="w-full aspect-video max-h-[34vh] lg:max-h-[45vh] bg-[#151412] object-contain"
                onClick={() => player.togglePlay()}
                onError={() => setVideoError(true)}
                onLoadedData={() => setVideoError(false)}
                onLoadedMetadata={player.videoHandlers.onLoadedMetadata}
                onDurationChange={player.videoHandlers.onDurationChange}
                onEmptied={player.videoHandlers.onEmptied}
                onPlay={player.videoHandlers.onPlay}
                onPause={player.videoHandlers.onPause}
                onEnded={player.videoHandlers.onEnded}
                onSeeked={player.videoHandlers.onSeeked}
                onTimeUpdate={player.videoHandlers.onTimeUpdate}
              />
            ) : (
              <div className="w-full aspect-video max-h-[34vh] lg:max-h-[45vh] flex items-center justify-center text-[#A8A29E] text-sm">
                {catalogStatus === 'error' ? '剧集目录加载失败，请刷新重试' : (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" /> 正在加载 Nicos Weg 目录…
                  </span>
                )}
              </div>
            )}
          </div>

          {/* 主控制条：整段播放 + 进度 */}
          <div className="bg-[#FAF8F4] border-b border-[#E5E0D5] px-3 lg:px-5 py-2.5 flex items-center gap-2.5 lg:gap-3">
            <button
              type="button"
              data-testid="nw-play-toggle"
              onClick={player.togglePlay}
              disabled={!currentEpisode}
              aria-label={player.isPlaying ? '暂停' : '播放整段'}
              title={player.isPlaying ? '暂停' : '从当前位置连续播放整段'}
              className="shrink-0 h-9 px-3.5 rounded-full bg-[#0F4C5C] text-[#FAF8F4] text-xs font-semibold flex items-center gap-1.5 hover:bg-[#0B3B48] disabled:opacity-40 cursor-pointer shadow-[0_2px_6px_rgba(15,76,92,0.28)] transition-all active:scale-[0.97]"
            >
              {player.isPlaying ? (
                <Pause className="w-3.5 h-3.5" strokeWidth={2} />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current" strokeWidth={1.75} />
              )}
              <span className="hidden sm:inline">{player.isPlaying ? '暂停' : '播放整段'}</span>
            </button>
            <span className="text-[11px] font-mono tabular-nums text-[#78716C] w-10 text-right shrink-0">
              {formatTime(player.currentTime)}
            </span>
            <input
              type="range"
              data-testid="nw-seek-slider"
              aria-label="播放进度"
              min={0}
              max={progressMax || 0}
              step={0.1}
              value={Math.min(player.currentTime, progressMax || 0)}
              onChange={(e) => player.seekTo(Number(e.target.value))}
              className="flex-1 min-w-0 cursor-pointer"
            />
            <span className="text-[11px] font-mono tabular-nums text-[#78716C] w-10 shrink-0">
              {formatTime(progressMax)}
            </span>
          </div>
        </div>

        {/* 次控制条：速度 / 清晰度 / 文本模式 */}
        <div className="bg-[#FAF8F4]/95 border-b border-[#E5E0D5] px-3 lg:px-5 py-2 flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold text-[#78716C]">速度</span>
            <input
              type="range"
              data-testid="nw-speed-slider"
              aria-label="播放速度微调"
              min={NICOS_MIN_RATE}
              max={NICOS_MAX_RATE}
              step={0.05}
              value={playbackRate}
              onChange={(e) => changeRate(Number(e.target.value))}
              className="w-28 sm:w-32 cursor-pointer"
            />
            <span className="text-[11px] font-mono font-semibold tabular-nums text-[#0F4C5C] w-10">
              {playbackRate.toFixed(2)}x
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="nw-quality-toggle"
              onClick={toggleQuality}
              disabled={!currentEpisode?.hdMp4Url}
              title="切换标清 / 高清（标清更省流量）"
              className="h-7 px-2.5 rounded-lg text-[11px] font-mono font-semibold border border-[#D6CFC2] bg-white text-[#57534E] hover:border-[#0F4C5C] hover:text-[#0F4C5C] cursor-pointer disabled:opacity-40 transition-colors"
            >
              {quality === 'hd' ? 'HD' : 'SD'}
            </button>
            <button
              type="button"
              onClick={() => player.setLoopCue(!player.loopCue)}
              aria-pressed={player.loopCue}
              title="单句循环：播此句时反复播放该句"
              className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold border flex items-center gap-1 cursor-pointer transition-all active:scale-[0.97] ${
                player.loopCue
                  ? 'bg-[#C85A32] text-white border-[#C85A32]'
                  : 'bg-white border-[#D6CFC2] text-[#57534E] hover:border-[#C85A32] hover:text-[#9A4B16]'
              }`}
            >
              <Repeat1 className="w-3.5 h-3.5" strokeWidth={1.75} /> 单句循环
            </button>
          </div>

          <div className="flex items-center gap-1 bg-[#EFECE5] rounded-xl p-0.5 border border-[#E5E0D5]" role="group" aria-label="文本显示模式">
            {TEXT_MODES.map((m) => (
              <button
                key={m.mode}
                type="button"
                data-testid={`nw-mode-${m.mode}`}
                onClick={() => changeTextMode(m.mode)}
                aria-pressed={textMode === m.mode}
                title={m.hint}
                className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-all duration-180 ease-editorial ${
                  textMode === m.mode
                    ? 'bg-white text-[#0F4C5C] shadow-[0_1px_2px_rgba(28,25,23,0.08)]'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* 当前剧集标题 */}
        {currentEpisode && (
          <div className="border-b border-[#E5E0D5]/80 bg-[#F6F4EF]/85 shrink-0">
            <div className="px-4 lg:px-6 pt-3.5 pb-2.5 flex items-start justify-between gap-3 max-w-4xl w-full mx-auto">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold tabular-nums text-[#0F4C5C]">
                  Nicos Weg · {currentEpisode.level} · 第 {currentEpisode.episodeNumber} 集 · {currentEpisode.unit}
                </p>
                <h2 className="font-editorial text-lg lg:text-[21px] font-semibold text-[#1C1917] leading-snug truncate">
                  {currentEpisode.title}
                </h2>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => episodeListRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                  className="lg:hidden h-7 px-2.5 rounded-lg text-[11px] font-semibold border border-[#D6CFC2] bg-white text-[#44403C]"
                >
                  选集
                </button>
                <a
                  href={currentEpisode.dwUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="h-7 px-2.5 rounded-full text-[11px] font-semibold border border-[#E5E0D5] bg-white text-[#57534E] hover:text-[#0F4C5C] hover:border-[#B9D3D8] flex items-center gap-1 transition-colors"
                >
                  DW 原页 <ExternalLink className="w-3 h-3" strokeWidth={1.75} />
                </a>
              </div>
            </div>
          </div>
        )}

        {videoError && currentEpisode && (
          <div className="mx-4 lg:mx-6 mt-2 max-w-4xl lg:mx-auto rounded-xl border border-[#ECCAC5] bg-[#FDF1F0] px-3.5 py-2 text-xs text-[#9C3B30]">
            视频加载失败（可能是网络或 DW 视频服务暂时不可用）。可以试试切换 SD/HD，或打开 DW 原页观看。
          </div>
        )}

        {textMode === 'liaison' && currentEpisode && detail.status === 'ready' && (
          <div className="px-4 lg:px-6 mt-2 max-w-4xl w-full mx-auto">
            <div
              data-testid="nw-liaison-bar"
              className="rounded-xl border border-[#DCC8DD] bg-[#FAF6FA] px-3.5 py-2.5 space-y-2"
            >
              <div className="flex flex-wrap items-center gap-2 justify-between">
                <div className="flex items-center gap-2">
                  <AudioLines className="w-4 h-4 text-[#6D3B6E] shrink-0" strokeWidth={1.75} />
                  <span className="text-xs font-bold text-[#49224A]">口语连读专项练</span>
                  <span className="text-[11px] text-[#6D3B6E] tabular-nums">
                    {liaisonCues.length > 0
                      ? `本集 ${liaisonCues.length} 句 · ${totalLiaisonPoints} 处连读（已练 ${practicedInEpisode}/${liaisonCues.length}）`
                      : '本集台词较短，无明显连读点'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {liaisonCues.length > 0 && (
                    <button
                      type="button"
                      data-testid="nw-liaison-filter"
                      onClick={() => setLiaisonOnlyFilter(!liaisonOnlyFilter)}
                      aria-pressed={liaisonOnlyFilter}
                      className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold tabular-nums border cursor-pointer transition-colors ${
                        liaisonOnlyFilter
                          ? 'bg-[#6D3B6E] text-white border-[#6D3B6E]'
                          : 'bg-white text-[#57534E] border-[#D6CFC2] hover:border-[#6D3B6E]'
                      }`}
                    >
                      {liaisonOnlyFilter ? `只看连读句 (${liaisonCues.length})` : `全部台词 (${cues.length})`}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => changeRate(Math.abs(playbackRate - 0.75) < 0.01 ? 1.0 : 0.75)}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold tabular-nums border cursor-pointer transition-colors ${
                      Math.abs(playbackRate - 0.75) < 0.01
                        ? 'bg-[#0F4C5C] text-white border-[#0F4C5C]'
                        : 'bg-white text-[#57534E] border-[#D6CFC2] hover:border-[#0F4C5C]'
                    }`}
                  >
                    {Math.abs(playbackRate - 0.75) < 0.01 ? '0.75x 慢听中' : '切 0.75x 慢听'}
                  </button>
                  {liaisonCues.length > 0 && (
                    <button
                      type="button"
                      data-testid="nw-next-liaison"
                      onClick={playNextLiaisonCue}
                      className="h-7 px-2.5 rounded-lg text-[11px] font-semibold bg-white border border-[#DCC8DD] text-[#6D3B6E] hover:bg-[#F4EEF4] cursor-pointer flex items-center gap-1 transition-colors"
                    >
                      <Play className="w-3 h-3" strokeWidth={1.75} /> 下一连读句
                    </button>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[10px]">
                <span className="text-[#78716C]">日常德语 5 类机制：</span>
                {(['linking', 'contraction', 'elision', 'assimilation', 'reduction'] as const).map((t) => (
                  <span
                    key={t}
                    className={`px-1.5 py-0.5 rounded-md border font-semibold ${LIAISON_TYPE_META[t].badgeClass}`}
                  >
                    {LIAISON_TYPE_META[t].label}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 字幕列表 */}
        <div
          ref={cueListRef}
          className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto px-4 lg:px-6 py-3"
        >
          <div className="max-w-4xl mx-auto space-y-2.5">
            {detail.status === 'loading' && cues.length === 0 && (
              <div className="py-10 flex items-center justify-center gap-2 text-sm text-[#78716C]">
                <Loader2 className="w-4 h-4 animate-spin text-[#0F4C5C]" /> 正在加载字幕…
              </div>
            )}
            {detail.status === 'error' && (
              <div className="py-6 text-center text-sm text-[#9C3B30]">
                字幕加载失败。
                {currentEpisode && (
                  <button
                    type="button"
                    onClick={() => void loadDetail(currentEpisode.id)}
                    className="ml-2 underline cursor-pointer"
                  >
                    重试
                  </button>
                )}
              </div>
            )}
            {visibleCueItems.map(({ cue, index: i }) => {
              const isActive = i === activeIndex;
              const isSingle = player.singleCueIndex === i;
              const revealed = textMode !== 'blind' || peeked.has(i);
              const showZh =
                revealed &&
                (textMode === 'bilingual' ||
                  textMode === 'liaison' ||
                  (textMode === 'blind' && peeked.has(i)));
              const liaisons = cue.liaisons ?? [];
              const practiceKey = currentEpisode ? `${currentEpisode.id}:${cue.id}` : cue.id;
              const isPracticed = practicedLiaisonKeys.includes(practiceKey);
              return (
                <div
                  key={cue.id}
                  data-testid="nw-cue-card"
                  data-cue-index={i}
                  className={`rounded-xl px-4 py-3 flex gap-3.5 relative overflow-hidden ${
                    isActive ? 'bezel-card-active' : 'bezel-card'
                  }`}
                >
                  {isActive && (
                    <div className="absolute left-0 top-3 bottom-3 w-[3px] bg-[#0F4C5C] rounded-r-full" />
                  )}
                  <div className="flex flex-col items-center gap-1 shrink-0 pt-0.5">
                    <button
                      type="button"
                      data-testid="nw-cue-play"
                      onClick={() => player.playCue(i)}
                      aria-label="播此句"
                      title={`播此句（${formatTime(cue.startTime)}–${formatTime(cue.endTime)}）`}
                      className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-all duration-180 ease-editorial active:scale-[0.94] ${
                        isSingle && player.isPlaying
                          ? 'bg-[#0F4C5C] text-white shadow-[0_2px_6px_rgba(15,76,92,0.3)]'
                          : 'bg-[#EFECE5] text-[#57534E] hover:bg-[#E8F1F2] hover:text-[#0F4C5C]'
                      }`}
                    >
                      {isSingle && player.isPlaying ? (
                        <Pause className="w-3.5 h-3.5" strokeWidth={2} />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" strokeWidth={1.75} />
                      )}
                    </button>
                    <span className="text-[10px] font-mono tabular-nums text-[#A8A29E]">{i + 1}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    {revealed ? (
                      <p
                        data-testid="nw-cue-de"
                        className={`text-[16px] leading-relaxed ${
                          isActive ? 'text-[#1C1917] font-semibold' : 'text-[#292524] font-medium'
                        }`}
                      >
                        {textMode === 'liaison'
                          ? renderGermanWithLiaisons(cue.german, liaisons)
                          : cue.german}
                      </p>
                    ) : (
                      <div className="flex items-center gap-2 py-1">
                        <span className="h-3 rounded-full bg-[#E5E0D5] flex-1 max-w-[16rem]" aria-hidden="true" />
                        <span className="text-[11px] text-[#78716C]">盲听中</span>
                      </div>
                    )}
                    {showZh && (
                      <p data-testid="nw-cue-zh" className="mt-1 text-[13.5px] leading-relaxed text-[#57534E]">
                        {cue.chinese}
                      </p>
                    )}
                    {textMode === 'liaison' && (
                      <LiaisonCardPanel
                        liaisons={liaisons}
                        rhythm={cue.rhythm}
                        isPracticed={isPracticed}
                        isLoopingThisCue={isSingle && player.isPlaying && player.loopCue}
                        onPlayNormal={() => playCueAtRate(i, 1.0)}
                        onPlaySlow={() => playCueAtRate(i, 0.75)}
                        onPlayLoop={() => playCueAtRate(i, playbackRate, true)}
                        onTogglePracticed={() => togglePracticedLiaison(practiceKey)}
                      />
                    )}
                    <div className="mt-1.5 flex items-center gap-2">
                      <span className="text-[10px] font-mono tabular-nums text-[#A8A29E]">
                        {formatTime(cue.startTime)} – {formatTime(cue.endTime)}
                      </span>
                      {textMode !== 'liaison' && textMode !== 'blind' && liaisons.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            changeTextMode('liaison');
                            player.playCue(i);
                          }}
                          className="text-[10px] font-semibold text-[#6D3B6E] bg-[#F4EEF4] border border-[#DCC8DD] rounded-md px-1.5 py-0.5 hover:bg-[#EADCEA] flex items-center gap-1 cursor-pointer transition-colors"
                          title="切换到口语连读模式练习本句"
                        >
                          <AudioLines className="w-3 h-3" strokeWidth={1.75} /> {liaisons.length} 处连读
                        </button>
                      )}
                      {textMode === 'blind' && (
                        <button
                          type="button"
                          onClick={() =>
                            setPeeked((prev) => {
                              const next = new Set(prev);
                              if (next.has(i)) next.delete(i);
                              else next.add(i);
                              return next;
                            })
                          }
                          className="text-[10px] font-semibold text-[#0F4C5C] flex items-center gap-0.5 cursor-pointer"
                        >
                          <Eye className="w-3 h-3" strokeWidth={1.75} /> {peeked.has(i) ? '隐藏' : '显示'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
            {visibleCueItems.length > 0 && (
              <div className="flex items-center justify-center gap-2.5 py-4">
                <button
                  type="button"
                  onClick={() => {
                    const pos = visibleCueItems.findIndex((x) => x.index >= activeIndex);
                    const prevPos = pos <= 0 ? 0 : pos - 1;
                    player.playCue(visibleCueItems[prevPos].index);
                  }}
                  className="h-8 px-3.5 rounded-full border border-[#D6CFC2] bg-white hover:bg-[#EFECE5] text-xs font-medium text-[#44403C] flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.75} /> 上句
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = visibleCueItems.find((x) => x.index > activeIndex) ?? visibleCueItems[visibleCueItems.length - 1];
                    player.playCue(next.index);
                  }}
                  className="h-8 px-3.5 rounded-full border border-[#D6CFC2] bg-white hover:bg-[#EFECE5] text-xs font-medium text-[#44403C] flex items-center gap-1 cursor-pointer transition-colors"
                >
                  下句 <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 剧集浏览 */}
      <aside
        ref={episodeListRef}
        className="order-2 lg:order-1 w-full lg:w-80 shrink-0 flex flex-col border-t lg:border-t-0 lg:border-r border-[#E5E0D5] bg-[#FAF8F4] lg:h-full scroll-mt-0"
      >
        <div className="px-3.5 pt-3.5 pb-2.5 border-b border-[#E5E0D5]/80 space-y-2.5">
          <div className="flex items-center gap-2">
            <Film className="w-4 h-4 text-[#0F4C5C]" strokeWidth={1.75} />
            <h1 className="font-editorial text-[15px] font-semibold text-[#1C1917]">Nicos Weg 视频精听</h1>
            <span className="ml-auto text-[10px] font-medium text-[#78716C]">DW 德国之声</span>
          </div>
          <div className="grid grid-cols-3 gap-1 bg-[#EFECE5] rounded-xl p-1 border border-[#E5E0D5]" role="tablist" aria-label="等级">
            {NICOS_LEVELS.map((lv) => (
              <button
                key={lv}
                type="button"
                role="tab"
                data-testid={`nw-level-${lv}`}
                aria-selected={level === lv}
                onClick={() => {
                  setLevel(lv);
                  setUnit('');
                }}
                className={`h-7 rounded-lg text-xs font-semibold tabular-nums cursor-pointer transition-all duration-180 ease-editorial ${
                  level === lv
                    ? 'bg-white text-[#0F4C5C] shadow-[0_1px_2px_rgba(28,25,23,0.08)]'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                {lv} · {catalogStatus === 'loading' ? '…' : levelCounts[lv] ?? 0}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-[#78716C] absolute left-2.5 top-1/2 -translate-y-1/2"
              strokeWidth={1.75}
            />
            <input
              type="search"
              data-testid="nw-search-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索剧集标题 / 单元"
              className="w-full h-8 pl-8 pr-2 rounded-xl bg-white border border-[#E5E0D5] text-xs text-[#1C1917] placeholder:text-[#78716C] focus:outline-none focus:border-[#0F4C5C]/50 focus:ring-2 focus:ring-[#0F4C5C]/10 transition-all"
            />
          </div>
          <select
            data-testid="nw-unit-filter"
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            className="w-full h-8 px-2.5 rounded-xl border border-[#E5E0D5] text-xs text-[#1C1917] bg-white focus:outline-none focus:border-[#0F4C5C]/50 cursor-pointer"
          >
            <option value="">全部单元（{levelEpisodes.length} 集）</option>
            {units.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto p-2.5 space-y-1.5">
          {catalogStatus === 'loading' && (
            <div className="py-6 flex items-center justify-center gap-2 text-xs text-[#78716C]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F4C5C]" /> 加载中…
            </div>
          )}
          {catalogStatus === 'ready' && filteredEpisodes.length === 0 && (
            <p className="py-6 text-center text-xs text-[#78716C]">没有匹配的剧集</p>
          )}
          {filteredEpisodes.map((ep) => {
            const isCurrent = ep.id === currentEpisode?.id;
            const done = completedEpisodes.includes(ep.id);
            return (
              <button
                key={ep.id}
                type="button"
                data-testid="nw-episode-card"
                data-episode-id={ep.id}
                onClick={() => selectEpisode(ep.id)}
                aria-current={isCurrent ? 'true' : undefined}
                className={`w-full text-left rounded-xl px-2.5 py-2 flex items-start gap-2.5 cursor-pointer transition-all duration-180 ease-editorial ${
                  isCurrent
                    ? 'bg-white ring-1 ring-[#0F4C5C]/30 shadow-[0_2px_8px_-2px_rgba(15,76,92,0.12)]'
                    : 'hover:bg-[#EFECE5]/75'
                }`}
              >
                <span
                  className={`mt-0.5 shrink-0 w-7 h-7 rounded-lg text-[11px] font-mono font-semibold tabular-nums flex items-center justify-center ${
                    isCurrent ? 'bg-[#0F4C5C] text-white' : 'bg-[#EFECE5] text-[#57534E]'
                  }`}
                >
                  {ep.episodeNumber}
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={`block text-[13px] truncate ${
                      isCurrent ? 'font-bold text-[#0F4C5C]' : 'font-semibold text-[#1C1917]'
                    }`}
                  >
                    {ep.title}
                  </span>
                  <span className="block text-[10px] text-[#78716C] tabular-nums truncate mt-0.5">
                    {ep.unit} · {formatTime(ep.duration)} · {ep.cueCount} 句
                  </span>
                </span>
                {done && (
                  <CheckCircle2
                    className="w-4 h-4 text-[#2E6F56] shrink-0 mt-1"
                    strokeWidth={1.9}
                    aria-label="已看完"
                  />
                )}
              </button>
            );
          })}
        </div>
      </aside>
    </div>
  );
};

export default NicosWegPage;
