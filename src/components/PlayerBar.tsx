import React, { useState, useEffect, useRef } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Repeat,
  EyeOff,
  FileText,
  Languages,
  PenTool,
  Sparkles,
  Radio,
  Timer,
  ChevronUp,
  ChevronDown,
  ExternalLink,
} from 'lucide-react';
import type { DisplayMode, ListeningTrack, SentenceSegment } from '../types/listening';
import { LEVEL_BADGE_STYLE } from '../types/listening';
import type { AudioPlayerControls } from '../hooks/useAudioPlayer';
import { useListeningStore } from '../store/useListeningStore';
import { SourceBadge } from './SourceBadge';

interface PlayerBarProps {
  track: ListeningTrack;
  player: AudioPlayerControls;
}

const SPEED_OPTIONS = [0.8, 0.9, 1.0, 1.2, 1.5];
const PAUSE_OPTIONS = [0, 2, 4];

const MODE_OPTIONS: Array<{
  mode: DisplayMode;
  label: string;
  icon: React.FC<{ className?: string; strokeWidth?: number | string }>;
}> = [
  { mode: 'blind', label: '盲听', icon: EyeOff },
  { mode: 'de_only', label: '纯德', icon: FileText },
  { mode: 'bilingual', label: '中德', icon: Languages },
  { mode: 'dictation', label: '听写', icon: PenTool },
];

function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface SegmentStripProps {
  segments: SentenceSegment[];
  activeIndex: number;
  onSelect: (index: number) => void;
  showNumbers?: boolean;
}

const SegmentStrip: React.FC<SegmentStripProps> = ({
  segments,
  activeIndex,
  onSelect,
  showNumbers = false,
}) => {
  if (segments.length === 0) return null;
  const isDense = segments.length > 6;

  if (!isDense) {
    return (
      <div className="flex items-center gap-1.5 py-0.5">
        {segments.map((seg, idx) => {
          const isCurrent = idx === activeIndex;
          const isPassed = idx < activeIndex;
          return (
            <button
              key={seg.id}
              onClick={() => onSelect(idx)}
              title={`跳至第 ${idx + 1} 句`}
              className={`${
                showNumbers ? 'h-3.5 text-[10px] font-semibold tabular-nums' : 'h-1.5'
              } flex-1 rounded-full transition-all duration-180 ease-editorial cursor-pointer flex items-center justify-center ${
                isCurrent
                  ? 'bg-[#0F4C5C] text-white ring-2 ring-[#0F4C5C]/25'
                  : isPassed
                  ? 'bg-[#A6C7CE] text-[#0B3B48] hover:bg-[#8BB6BF]'
                  : 'bg-[#E2DDD3] text-[#57534E] hover:bg-[#D3CCC0]'
              }`}
            >
              {showNumbers ? idx + 1 : null}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1 overflow-x-auto pb-0.5 scrollbar-none py-0.5">
      {segments.map((seg, idx) => {
        const isCurrent = idx === activeIndex;
        const isPassed = idx < activeIndex;
        return (
          <button
            key={seg.id}
            onClick={() => onSelect(idx)}
            title={`跳至第 ${idx + 1} 句`}
            className={`shrink-0 min-w-6 h-5 px-1.5 rounded-md text-[10px] font-semibold tabular-nums transition-all duration-180 ease-editorial cursor-pointer flex items-center justify-center ${
              isCurrent
                ? 'bg-[#0F4C5C] text-white shadow-[0_1px_3px_rgba(15,76,92,0.28)]'
                : isPassed
                ? 'bg-[#E8F1F2] text-[#0F4C5C] hover:bg-[#D5E6E9]'
                : 'bg-[#EFECE5] text-[#78716C] hover:bg-[#E5E0D5]'
            }`}
          >
            {idx + 1}
          </button>
        );
      })}
    </div>
  );
};

export const PlayerBar: React.FC<PlayerBarProps> = ({ track, player }) => {
  const { displayMode, setDisplayMode, autoPauseSeconds, setAutoPauseSeconds } =
    useListeningStore();
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const totalSegments = Math.max(track.segments.length, 1);

  const cycleAutoPause = () => {
    const nextIdx = (PAUSE_OPTIONS.indexOf(autoPauseSeconds) + 1) % PAUSE_OPTIONS.length;
    setAutoPauseSeconds(PAUSE_OPTIONS[nextIdx]);
  };

  const progressPercent =
    player.duration > 0
      ? Math.min(100, Math.max(0, (player.currentTime / player.duration) * 100))
      : ((player.activeSegmentIndex + 1) / totalSegments) * 100;

  const touchStartY = useRef<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartY.current === null) return;
    const deltaY = e.changedTouches[0].clientY - touchStartY.current;
    if (deltaY > 60) {
      setIsDrawerOpen(false);
    }
    touchStartY.current = null;
  };

  useEffect(() => {
    if (!isDrawerOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDrawerOpen]);

  return (
    <>
      {/* 桌面端悬浮胶囊播放器 (Fluid Island) */}
      <footer className="hidden lg:flex flex-wrap xl:flex-nowrap fixed bottom-4 left-1/2 -translate-x-1/2 w-[96%] max-w-[1080px] fluid-island backdrop-blur-md rounded-2xl z-40 px-3.5 xl:px-4 py-2.5 select-none items-center justify-center xl:justify-between gap-x-3 gap-y-2">
        {/* 左侧进度区 */}
        <div className="w-52 xl:w-60 flex flex-col justify-center gap-1.5 shrink-0">
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#44403C] truncate">
              {player.engineMode === 'tts' ? (
                <>
                  <Sparkles className="w-3.5 h-3.5 text-[#C85A32] shrink-0" strokeWidth={1.75} />
                  <span className="font-semibold text-[#1C1917]">TTS 逐句驱动</span>
                </>
              ) : (
                <>
                  <Radio className="w-3.5 h-3.5 text-[#2E6F56] shrink-0" strokeWidth={1.75} />
                  <span className="font-semibold text-[#1C1917] tabular-nums whitespace-nowrap">
                    <span className="hidden xl:inline">原声音频 · </span>第 {player.activeSegmentIndex + 1}/{totalSegments} 句
                  </span>
                  {track.originalAudioUrl && (
                    <a
                      href={track.originalAudioUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center text-[10px] text-[#245C46] hover:text-[#1B4535] underline decoration-dotted ml-1 font-medium shrink-0"
                      title="打开原始音频链接"
                    >
                      原链
                    </a>
                  )}
                </>
              )}
            </span>

            {player.engineMode === 'tts' ? (
              <span className="text-[#0F4C5C] font-semibold tabular-nums text-xs shrink-0">
                第 {player.activeSegmentIndex + 1} / {totalSegments} 句
              </span>
            ) : (
              <span className="text-[#57534E] font-mono tabular-nums font-medium text-[11px] shrink-0">
                {formatSeconds(player.currentTime)} / {formatSeconds(player.duration)}
              </span>
            )}
          </div>

          <SegmentStrip
            segments={track.segments}
            activeIndex={player.activeSegmentIndex}
            onSelect={(idx) => player.seekToSegment(idx, true)}
          />

          {player.engineMode === 'audio' && (
            <input
              type="range"
              min={0}
              max={player.duration || 100}
              step={0.05}
              value={player.currentTime}
              onChange={(e) => player.seekToTime(parseFloat(e.target.value))}
              className="w-full h-1.5 rounded-lg cursor-pointer"
            />
          )}
        </div>

        {/* 中部播放与复读控制 */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={player.prevSegment}
            disabled={player.activeSegmentIndex <= 0}
            title="上一句 (←)"
            className="p-2 rounded-xl bg-white text-[#44403C] hover:bg-[#EFECE5] hover:text-[#1C1917] disabled:opacity-35 transition-all duration-180 ease-editorial cursor-pointer border border-[#E5E0D5] active:scale-[0.95] shrink-0"
          >
            <SkipBack className="w-4 h-4" strokeWidth={1.75} />
          </button>

          <button
            onClick={player.togglePlay}
            title="播放 / 暂停 (Space)"
            className="w-10 h-10 rounded-full bg-[#0F4C5C] hover:bg-[#0B3B48] text-[#FAF8F4] flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_6px_16px_-4px_rgba(15,76,92,0.45)] transition-all duration-180 ease-editorial cursor-pointer hover:scale-[1.03] active:scale-[0.96] shrink-0"
          >
            {player.isPlaying ? (
              <Pause className="w-4 h-4" strokeWidth={2} />
            ) : (
              <Play className="w-4 h-4 ml-0.5 fill-current" strokeWidth={1.75} />
            )}
          </button>

          <button
            onClick={player.nextSegment}
            disabled={player.activeSegmentIndex >= track.segments.length - 1}
            title="下一句 (→)"
            className="p-2 rounded-xl bg-white text-[#44403C] hover:bg-[#EFECE5] hover:text-[#1C1917] disabled:opacity-35 transition-all duration-180 ease-editorial cursor-pointer border border-[#E5E0D5] active:scale-[0.95] shrink-0"
          >
            <SkipForward className="w-4 h-4" strokeWidth={1.75} />
          </button>

          <button
            onClick={player.toggleLoopSentence}
            title="单句无限循环 (快捷键: L)"
            className={`px-2.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 inline-flex items-center gap-1 border transition-all duration-180 ease-editorial cursor-pointer active:scale-[0.96] ${
              player.isLoopingSentence
                ? 'bg-amber-50 border-amber-300/90 text-amber-900 font-semibold'
                : 'bg-white border-[#E5E0D5] text-[#57534E] hover:bg-[#EFECE5]/70 hover:text-[#1C1917]'
            }`}
          >
            <Repeat className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
            <span>单句循环</span>
          </button>

          <button
            onClick={player.togglePlaybackMode}
            title={
              player.playbackMode === 'single'
                ? '当前：单句精听（播完当前句即停）'
                : '当前：连续播放（自动按顺序播放后续句子）'
            }
            className={`px-2.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 inline-flex items-center gap-1 border transition-all duration-180 ease-editorial cursor-pointer active:scale-[0.96] ${
              player.playbackMode === 'single'
                ? 'bg-[#E8F1F2] border-[#B9D3D8] text-[#0F4C5C] font-semibold'
                : 'bg-white border-[#E5E0D5] text-[#57534E] hover:bg-[#EFECE5]/70 hover:text-[#1C1917]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-[#0F4C5C] shrink-0" strokeWidth={1.75} />
            <span>{player.playbackMode === 'single' ? '单句精听' : '连续连播'}</span>
          </button>

          <button
            onClick={cycleAutoPause}
            title="切换句间留白停顿秒数（0s / 2s / 4s）"
            className={`px-2.5 py-1.5 rounded-xl text-xs font-medium tabular-nums whitespace-nowrap shrink-0 inline-flex items-center gap-1 border transition-all duration-180 ease-editorial cursor-pointer active:scale-[0.96] ${
              autoPauseSeconds > 0
                ? 'bg-[#ECF5F0] border-[#C5DFD0] text-[#245C46] font-semibold'
                : 'bg-white border-[#E5E0D5] text-[#57534E] hover:bg-[#EFECE5]/70 hover:text-[#1C1917]'
            }`}
          >
            <Timer className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
            <span>{autoPauseSeconds > 0 ? `跟读停 ${autoPauseSeconds}s` : '连播无停顿'}</span>
          </button>
        </div>

        {/* 右侧倍速与四态模式 */}
        <div className="flex items-center gap-1.5 shrink-0 justify-end">
          <div className="flex items-center bg-[#EFECE5] p-0.5 rounded-xl border border-[#E5E0D5]">
            {SPEED_OPTIONS.map((rate) => {
              const active = Math.abs(player.playbackRate - rate) < 0.01;
              return (
                <button
                  key={rate}
                  onClick={() => player.setPlaybackRate(rate)}
                  className={`px-1.5 py-1 rounded-lg text-[11px] font-mono tabular-nums whitespace-nowrap transition-all duration-160 ease-editorial cursor-pointer ${
                    active
                      ? 'bg-[#0F4C5C] text-white font-semibold shadow-[0_1px_3px_rgba(15,76,92,0.28)]'
                      : 'text-[#57534E] hover:text-[#1C1917] hover:bg-white/70'
                  }`}
                >
                  {rate}x
                </button>
              );
            })}
          </div>

          <div className="flex items-center bg-[#EFECE5] p-0.5 rounded-xl border border-[#E5E0D5]">
            {MODE_OPTIONS.map(({ mode, label, icon: Icon }) => {
              const active = displayMode === mode;
              return (
                <button
                  key={mode}
                  onClick={() => setDisplayMode(mode)}
                  className={`px-2 py-1 rounded-lg text-xs font-medium whitespace-nowrap inline-flex items-center gap-1 transition-all duration-160 ease-editorial cursor-pointer ${
                    active
                      ? 'bg-[#0F4C5C] text-white font-semibold shadow-[0_1px_3px_rgba(15,76,92,0.28)]'
                      : 'text-[#57534E] hover:text-[#1C1917] hover:bg-white/70'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </footer>

      {/* 移动端紧凑型 56px 迷你播放条 */}
      <div className="lg:hidden fixed bottom-[calc(3.5rem+env(safe-area-inset-bottom,0px))] left-0 right-0 h-14 bg-[#FAF8F4]/95 backdrop-blur-md border-t border-[#E5E0D5] shadow-[0_-4px_14px_rgba(28,25,23,0.06)] z-30 select-none">
        <div className="absolute top-0 left-0 right-0 h-[2.5px] bg-[#EFECE5] overflow-hidden">
          <div
            className="h-full bg-[#0F4C5C] transition-[width] duration-150 ease-out"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <div className="h-full px-3 flex items-center justify-between gap-2">
          <button
            onClick={() => setIsDrawerOpen(true)}
            className="flex-1 flex items-center gap-2.5 min-w-0 text-left cursor-pointer group py-1"
          >
            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold tabular-nums bg-[#E8F1F2] text-[#0F4C5C] border border-[#B9D3D8] shrink-0">
              {player.activeSegmentIndex + 1}/{totalSegments}
            </span>

            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#1C1917] truncate leading-tight">
                {track.title}
              </p>
              <p className="text-[10px] text-[#78716C] font-medium tabular-nums truncate flex items-center gap-1 mt-0.5">
                <span className="text-[#0F4C5C] font-semibold">{track.level}</span>
                <span>·</span>
                <span>
                  {player.engineMode === 'audio'
                    ? `${formatSeconds(player.currentTime)} / ${formatSeconds(player.duration)}`
                    : `第 ${player.activeSegmentIndex + 1} 句`}
                </span>
                {player.isLoopingSentence && (
                  <span className="text-[#C85A32] font-semibold">· 循环</span>
                )}
                {autoPauseSeconds > 0 && (
                  <span className="text-[#2E6F56] font-semibold">· 停{autoPauseSeconds}s</span>
                )}
              </p>
            </div>

            <ChevronUp className="w-4 h-4 text-[#78716C] group-hover:text-[#0F4C5C] shrink-0 transition-colors" strokeWidth={1.75} />
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={player.prevSegment}
              disabled={player.activeSegmentIndex <= 0}
              aria-label="上一句"
              className="p-1.5 rounded-lg text-[#57534E] hover:text-[#1C1917] disabled:opacity-30 active:scale-95 transition-colors cursor-pointer"
            >
              <SkipBack className="w-4 h-4" strokeWidth={1.75} />
            </button>

            <button
              onClick={player.togglePlay}
              aria-label={player.isPlaying ? '暂停' : '播放'}
              className="w-9 h-9 rounded-full bg-[#0F4C5C] text-[#FAF8F4] flex items-center justify-center shadow-[0_2px_8px_rgba(15,76,92,0.3)] active:scale-95 transition-transform cursor-pointer"
            >
              {player.isPlaying ? (
                <Pause className="w-4 h-4" strokeWidth={2} />
              ) : (
                <Play className="w-4 h-4 ml-0.5 fill-current" strokeWidth={1.75} />
              )}
            </button>

            <button
              onClick={player.nextSegment}
              disabled={player.activeSegmentIndex >= track.segments.length - 1}
              aria-label="下一句"
              className="p-1.5 rounded-lg text-[#57534E] hover:text-[#1C1917] disabled:opacity-30 active:scale-95 transition-colors cursor-pointer"
            >
              <SkipForward className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </div>

      {/* 移动端上滑控制抽屉 */}
      {isDrawerOpen && (
        <>
          <div
            className="lg:hidden fixed inset-0 bg-[#1C1917]/50 backdrop-blur-xs z-50 transition-opacity animate-fade-in"
            onClick={() => setIsDrawerOpen(false)}
          />

          <div
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className="lg:hidden fixed inset-x-0 bottom-0 max-h-[85vh] bg-[#FAF8F4] rounded-t-3xl shadow-2xl z-50 border-t border-[#E5E0D5] flex flex-col p-5 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] overflow-y-auto animate-slide-up select-none"
          >
            <div
              className="w-12 h-1.5 bg-[#D6CFC2] hover:bg-[#B8AFA0] rounded-full mx-auto mb-4 cursor-pointer transition-colors"
              onClick={() => setIsDrawerOpen(false)}
            />

            <div className="flex items-start justify-between gap-3 mb-4 pb-3 border-b border-[#E5E0D5]">
              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                  <span
                    className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border ${
                      LEVEL_BADGE_STYLE[track.level]
                    }`}
                  >
                    {track.level}
                  </span>
                  <SourceBadge track={track} compact />
                  <span className="text-xs text-[#0F4C5C] font-semibold">{track.topic}</span>
                  {track.originalAudioUrl && (
                    <a
                      href={track.originalAudioUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] text-[#245C46] bg-[#ECF5F0] border border-[#C5DFD0] px-2 py-0.5 rounded-full font-medium"
                    >
                      <Radio className="w-3 h-3 text-[#2E6F56]" strokeWidth={1.75} />
                      <span>官方原链</span>
                      <ExternalLink className="w-2.5 h-2.5" strokeWidth={1.75} />
                    </a>
                  )}
                </div>
                <h3 className="font-editorial text-lg font-semibold text-[#1C1917] leading-snug">
                  {track.title}
                </h3>
              </div>

              <button
                onClick={() => setIsDrawerOpen(false)}
                className="p-1.5 rounded-full bg-[#EFECE5] hover:bg-[#E5E0D5] text-[#57534E] hover:text-[#1C1917] transition-colors cursor-pointer shrink-0"
              >
                <ChevronDown className="w-5 h-5" strokeWidth={1.75} />
              </button>
            </div>

            <div className="mb-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className="text-[#0F4C5C] font-semibold">
                  第 {player.activeSegmentIndex + 1} / {totalSegments} 句
                </span>
                {player.engineMode === 'audio' ? (
                  <span className="text-[#57534E] font-mono font-medium">
                    {formatSeconds(player.currentTime)} / {formatSeconds(player.duration)}
                  </span>
                ) : (
                  <span className="text-[#78716C] font-semibold text-xs">TTS 逐句</span>
                )}
              </div>

              <SegmentStrip
                segments={track.segments}
                activeIndex={player.activeSegmentIndex}
                onSelect={(idx) => player.seekToSegment(idx, true)}
                showNumbers
              />

              {player.engineMode === 'audio' && (
                <input
                  type="range"
                  min={0}
                  max={player.duration || 100}
                  step={0.05}
                  value={player.currentTime}
                  onChange={(e) => player.seekToTime(parseFloat(e.target.value))}
                  className="w-full h-2 rounded-lg cursor-pointer"
                />
              )}
            </div>

            <div className="flex items-center justify-center gap-5 mb-5">
              <button
                onClick={player.prevSegment}
                disabled={player.activeSegmentIndex <= 0}
                className="p-3.5 rounded-2xl bg-white text-[#44403C] hover:bg-[#EFECE5] disabled:opacity-30 active:scale-95 transition-all cursor-pointer border border-[#E5E0D5]"
              >
                <SkipBack className="w-6 h-6" strokeWidth={1.75} />
              </button>

              <button
                onClick={player.togglePlay}
                className="w-16 h-16 rounded-full bg-[#0F4C5C] text-[#FAF8F4] flex items-center justify-center shadow-[0_8px_22px_-4px_rgba(15,76,92,0.45)] active:scale-95 transition-transform cursor-pointer"
              >
                {player.isPlaying ? (
                  <Pause className="w-7 h-7" strokeWidth={2} />
                ) : (
                  <Play className="w-7 h-7 ml-1 fill-current" strokeWidth={1.75} />
                )}
              </button>

              <button
                onClick={player.nextSegment}
                disabled={player.activeSegmentIndex >= track.segments.length - 1}
                className="p-3.5 rounded-2xl bg-white text-[#44403C] hover:bg-[#EFECE5] disabled:opacity-30 active:scale-95 transition-all cursor-pointer border border-[#E5E0D5]"
              >
                <SkipForward className="w-6 h-6" strokeWidth={1.75} />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 mb-5">
              <button
                onClick={player.toggleLoopSentence}
                className={`py-2.5 px-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1 border transition-all cursor-pointer active:scale-[0.97] ${
                  player.isLoopingSentence
                    ? 'bg-[#FBF3E6] border-[#EBD2AD] text-[#9A4B16]'
                    : 'bg-white border-[#E5E0D5] text-[#44403C] hover:bg-[#EFECE5]/60'
                }`}
              >
                <Repeat className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{player.isLoopingSentence ? '循环: 开' : '循环: 关'}</span>
              </button>

              <button
                onClick={player.togglePlaybackMode}
                className={`py-2.5 px-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1 border transition-all cursor-pointer active:scale-[0.97] ${
                  player.playbackMode === 'single'
                    ? 'bg-[#E8F1F2] border-[#B9D3D8] text-[#0F4C5C]'
                    : 'bg-white border-[#E5E0D5] text-[#44403C] hover:bg-[#EFECE5]/60'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-[#0F4C5C]" strokeWidth={1.75} />
                <span>{player.playbackMode === 'single' ? '单句精听' : '连续播放'}</span>
              </button>

              <button
                onClick={cycleAutoPause}
                className={`py-2.5 px-2 rounded-xl text-xs font-semibold tabular-nums inline-flex items-center justify-center gap-1 border transition-all cursor-pointer active:scale-[0.97] ${
                  autoPauseSeconds > 0
                    ? 'bg-[#ECF5F0] border-[#C5DFD0] text-[#245C46]'
                    : 'bg-white border-[#E5E0D5] text-[#44403C] hover:bg-[#EFECE5]/60'
                }`}
              >
                <Timer className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{autoPauseSeconds > 0 ? `停顿 ${autoPauseSeconds}s` : '停顿: 关'}</span>
              </button>
            </div>

            <div className="mb-5">
              <label className="text-xs font-semibold text-[#78716C] mb-1.5 block">
                播放倍速
              </label>
              <div className="grid grid-cols-5 gap-1.5 bg-[#EFECE5] p-1 rounded-xl border border-[#E5E0D5]">
                {SPEED_OPTIONS.map((rate) => {
                  const active = Math.abs(player.playbackRate - rate) < 0.01;
                  return (
                    <button
                      key={rate}
                      onClick={() => player.setPlaybackRate(rate)}
                      className={`py-1.5 rounded-lg text-xs font-mono tabular-nums font-semibold transition-all cursor-pointer ${
                        active
                          ? 'bg-[#0F4C5C] text-white shadow-[0_1px_3px_rgba(15,76,92,0.28)]'
                          : 'text-[#57534E] hover:text-[#1C1917] hover:bg-white/70'
                      }`}
                    >
                      {rate}x
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-[#78716C] mb-1.5 block">
                字幕与训练模式
              </label>
              <div className="grid grid-cols-4 gap-1.5 bg-[#EFECE5] p-1 rounded-xl border border-[#E5E0D5]">
                {MODE_OPTIONS.map(({ mode, label, icon: Icon }) => {
                  const active = displayMode === mode;
                  return (
                    <button
                      key={mode}
                      onClick={() => setDisplayMode(mode)}
                      className={`py-1.5 px-1 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 transition-all cursor-pointer ${
                        active
                          ? 'bg-[#0F4C5C] text-white shadow-[0_1px_3px_rgba(15,76,92,0.28)]'
                          : 'text-[#57534E] hover:text-[#1C1917] hover:bg-white/70'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" strokeWidth={1.75} />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
};
