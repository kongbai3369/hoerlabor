import { useCallback, useEffect, useRef, useState } from 'react';
import type { NicosCue } from '../types/nicosWeg';

/** 单句播放时的目标区间。seekPending=true 表示 seek 尚未真正落到句首，期间不做句尾判定。 */
interface CueWindow {
  index: number;
  start: number;
  end: number;
  seekPending: boolean;
}

const STATE_SYNC_INTERVAL_MS = 120;
const SEEK_LANDED_TOLERANCE = 0.5;

export interface NicosWegPlayer {
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  singleCueIndex: number | null;
  loopCue: boolean;
  setLoopCue: (value: boolean) => void;
  togglePlay: () => void;
  pause: () => void;
  playCue: (index: number) => void;
  seekTo: (time: number) => void;
  applyRate: (rate: number) => void;
  /** 切换清晰度前记下当前位置与播放状态，新源加载后自动恢复 */
  rememberPositionForSourceSwap: () => void;
  videoHandlers: {
    onLoadedMetadata: () => void;
    onPlay: () => void;
    onPause: () => void;
    onEnded: () => void;
    onSeeked: () => void;
    onTimeUpdate: () => void;
    onDurationChange: () => void;
    onEmptied: () => void;
  };
}

export function useNicosWegPlayer(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  cues: NicosCue[],
  rate: number,
  onEnded?: () => void,
  onPlayError?: () => void
): NicosWegPlayer {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [singleCueIndex, setSingleCueIndex] = useState<number | null>(null);
  const [loopCue, setLoopCueState] = useState(false);

  const cuesRef = useRef(cues);
  const rateRef = useRef(rate);
  const loopRef = useRef(false);
  const windowRef = useRef<CueWindow | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastSyncRef = useRef(0);
  const restoreRef = useRef<{ time: number; resume: boolean } | null>(null);
  const onEndedRef = useRef(onEnded);
  const onPlayErrorRef = useRef(onPlayError);

  useEffect(() => {
    cuesRef.current = cues;
    onEndedRef.current = onEnded;
    onPlayErrorRef.current = onPlayError;
  });

  const clearCueWindow = useCallback(() => {
    windowRef.current = null;
    setSingleCueIndex(null);
  }, []);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  /** 每帧检查句尾；界面时间按节流同步，避免 60fps 重渲染整份字幕 */
  const checkCueBoundary = useCallback(() => {
    const v = videoRef.current;
    const w = windowRef.current;
    if (!v || !w) return;
    const now = v.currentTime;

    if (w.seekPending) {
      if (!v.seeking && Math.abs(now - w.start) < SEEK_LANDED_TOLERANCE) {
        w.seekPending = false;
      } else {
        return;
      }
    }

    if (now >= w.end - 0.02) {
      if (loopRef.current) {
        w.seekPending = true;
        v.currentTime = w.start;
        return;
      }
      v.pause();
      windowRef.current = null;
      setSingleCueIndex(null);
      setCurrentTime(now);
    }
  }, [videoRef]);

  const startLoop = useCallback(() => {
    stopLoop();
    const tick = (ts: number) => {
      const v = videoRef.current;
      if (!v || v.paused) {
        rafRef.current = null;
        return;
      }
      checkCueBoundary();
      if (ts - lastSyncRef.current >= STATE_SYNC_INTERVAL_MS) {
        lastSyncRef.current = ts;
        setCurrentTime(v.currentTime);
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [checkCueBoundary, stopLoop, videoRef]);

  useEffect(() => stopLoop, [stopLoop]);

  const applyRate = useCallback((next: number) => {
    rateRef.current = next;
    const v = videoRef.current;
    if (!v) return;
    v.defaultPlaybackRate = next;
    v.playbackRate = next;
  }, [videoRef]);

  // 持久化的速率变化（含首次挂载与刷新后恢复）直接作用到 <video>
  useEffect(() => {
    applyRate(rate);
  }, [applyRate, rate]);

  const safePlay = useCallback((v: HTMLVideoElement) => {
    if (v.error) {
      setIsPlaying(false);
      onPlayErrorRef.current?.();
      return;
    }
    v.playbackRate = rateRef.current;
    const p = v.play();
    if (p !== undefined) {
      p.catch((err: unknown) => {
        setIsPlaying(false);
        const name = err instanceof Error ? err.name : '';
        if (name !== 'AbortError') {
          onPlayErrorRef.current?.();
        }
      });
    }
  }, []);

  const playCue = useCallback(
    (index: number) => {
      const v = videoRef.current;
      const cue = cuesRef.current[index];
      if (!v || !cue) return;
      // 先停掉当前播放，再登记新的句子窗口，最后 seek + play（均在同一次手势内）
      v.pause();
      windowRef.current = {
        index,
        start: cue.startTime,
        end: cue.endTime,
        seekPending: true,
      };
      setSingleCueIndex(index);
      try {
        v.currentTime = cue.startTime;
      } catch {
        // 元数据未就绪时浏览器会把它当作起播位置
      }
      setCurrentTime(cue.startTime);
      safePlay(v);
    },
    [safePlay, videoRef]
  );

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      clearCueWindow();
      if (v.ended) v.currentTime = 0;
      safePlay(v);
    } else {
      v.pause();
    }
  }, [clearCueWindow, safePlay, videoRef]);

  const pause = useCallback(() => {
    const v = videoRef.current;
    v?.pause();
  }, [videoRef]);

  const seekTo = useCallback(
    (time: number) => {
      const v = videoRef.current;
      if (!v || !Number.isFinite(time)) return;
      clearCueWindow();
      v.currentTime = Math.max(0, time);
      setCurrentTime(v.currentTime);
    },
    [clearCueWindow, videoRef]
  );

  const setLoopCue = useCallback((value: boolean) => {
    loopRef.current = value;
    setLoopCueState(value);
  }, []);

  const rememberPositionForSourceSwap = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    restoreRef.current = { time: v.currentTime, resume: !v.paused };
    clearCueWindow();
  }, [clearCueWindow, videoRef]);

  const videoHandlers = {
    onLoadedMetadata: () => {
      const v = videoRef.current;
      if (!v) return;
      v.defaultPlaybackRate = rateRef.current;
      v.playbackRate = rateRef.current;
      setDuration(Number.isFinite(v.duration) ? v.duration : 0);
      const restore = restoreRef.current;
      if (restore) {
        restoreRef.current = null;
        v.currentTime = Math.min(restore.time, v.duration || restore.time);
        setCurrentTime(v.currentTime);
        if (restore.resume) safePlay(v);
      }
    },
    onDurationChange: () => {
      const v = videoRef.current;
      if (v && Number.isFinite(v.duration)) setDuration(v.duration);
    },
    onEmptied: () => {
      // 换集 / 换清晰度：旧源被丢弃，复位播放状态
      setIsPlaying(false);
      stopLoop();
      windowRef.current = null;
      setSingleCueIndex(null);
      if (!restoreRef.current) {
        setCurrentTime(0);
        setDuration(0);
      }
    },
    onPlay: () => {
      setIsPlaying(true);
      startLoop();
    },
    onPause: () => {
      setIsPlaying(false);
      stopLoop();
      const v = videoRef.current;
      if (v) setCurrentTime(v.currentTime);
    },
    onEnded: () => {
      setIsPlaying(false);
      stopLoop();
      clearCueWindow();
      onEndedRef.current?.();
    },
    onSeeked: () => {
      const v = videoRef.current;
      if (!v) return;
      setCurrentTime(v.currentTime);
      const w = windowRef.current;
      if (w && w.seekPending && Math.abs(v.currentTime - w.start) < SEEK_LANDED_TOLERANCE) {
        w.seekPending = false;
      }
    },
    onTimeUpdate: () => {
      // RAF 在后台标签页会被节流，timeupdate 作为句尾判定的兜底
      checkCueBoundary();
      const v = videoRef.current;
      if (v && v.paused) setCurrentTime(v.currentTime);
    },
  };

  return {
    isPlaying,
    currentTime,
    duration,
    singleCueIndex,
    loopCue,
    setLoopCue,
    togglePlay,
    pause,
    playCue,
    seekTo,
    applyRate,
    rememberPositionForSourceSwap,
    videoHandlers,
  };
}
