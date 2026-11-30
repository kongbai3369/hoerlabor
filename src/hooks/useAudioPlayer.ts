import { useState, useEffect, useRef, useCallback } from 'react';
import type { ListeningTrack, EngineMode } from '../types/listening';
import { useListeningStore } from '../store/useListeningStore';
import { resolveAudioUrl } from '../utils/audioUrl';

export type PlaybackMode = 'single' | 'continuous';

export interface AudioPlayerControls {
  engineMode: EngineMode;
  isPlaying: boolean;
  isShadowingPause: boolean;
  activeSegmentIndex: number;
  currentTime: number;
  duration: number;
  playbackRate: number;
  isLoopingSentence: boolean;
  playbackMode: PlaybackMode;
  setPlaybackMode: (mode: PlaybackMode) => void;
  togglePlaybackMode: () => void;
  playSegment: (index: number, mode?: PlaybackMode) => void;
  togglePlay: () => void;
  pause: () => void;
  seekToSegment: (index: number, autoPlay?: boolean, mode?: PlaybackMode) => void;
  seekToTime: (time: number) => void;
  nextSegment: () => void;
  prevSegment: () => void;
  setPlaybackRate: (rate: number) => void;
  toggleLoopSentence: () => void;
}

import { BUNDLED_WORD_AUDIO } from '../data/bundledWordAudio';

// 德语母语发音缓存与单例并发音频控制 (全端统一使用 Edge-TTS Katja 高保真发音)
const wordAudioCache = new Map<string, string>();
let extraWordAudioMap: Record<string, string> | null = null;
let extraWordMapPromise: Promise<void> | null = null;
let sharedWordAudio: HTMLAudioElement | null = null;

function ensureExtraWordMapLoaded(): Promise<void> {
  if (extraWordAudioMap !== null) return Promise.resolve();
  if (extraWordMapPromise) return extraWordMapPromise;
  extraWordMapPromise = fetch('/data/wordAudioMap.json')
    .then((res) => (res.ok ? res.json() : {}))
    .then((data: unknown) => {
      extraWordAudioMap =
        data && typeof data === 'object' && !Array.isArray(data)
          ? (data as Record<string, string>)
          : {};
    })
    .catch(() => {
      extraWordAudioMap = {};
    });
  return extraWordMapPromise;
}

function getSharedWordAudio(): HTMLAudioElement {
  if (!sharedWordAudio && typeof Audio !== 'undefined') {
    sharedWordAudio = new Audio();
    sharedWordAudio.preload = 'auto';
  }
  return sharedWordAudio!;
}

// 移动端 Safari / WebKit 触控预热解锁（消除手势激活延迟与 Autoplay 拦截）
if (typeof window !== 'undefined') {
  const primeWordAudio = () => {
    try {
      const audio = getSharedWordAudio();
      if (audio && audio.paused && !audio.src) {
        audio.src = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
        audio.load();
      }
      void ensureExtraWordMapLoaded();
    } catch {
      // ignore
    }
  };
  window.addEventListener('touchstart', primeWordAudio, { passive: true, once: true });
  window.addEventListener('pointerdown', primeWordAudio, { passive: true, once: true });
}

function toAsciiSlug(word: string): string {
  return word
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * 德语单词/核心词即点即读（全端统一使用微软 Edge-TTS Katja 高保真音色）：
 * 1. 优先从 BUNDLED_WORD_AUDIO 与异步 wordAudioMap 获取
 * 2. 尝试本地静态 /audio/words/{slug}.mp3 及外链 CDN 解析地址
 * 3. 若词库尚未收录，返回 'missing' 供界面友好提示，绝不静默误导或回退到机械合成音
 */
export async function speakGermanWord(wordText: string): Promise<'katja' | 'missing'> {
  await ensureExtraWordMapLoaded();

  const audio = getSharedWordAudio();
  if (audio) {
    try {
      audio.pause();
      audio.currentTime = 0;
    } catch {
      // ignore
    }
  }

  // 提取核心词形（去除冠词 der/die/das/sich 及标点、语法注解）
  const clean = wordText
    .replace(/^(der|die|das|sich|den|dem|des|ein|eine)\s+/i, '')
    .replace(/\s*\(\+.*\)/g, '')
    .replace(/[.,!?;:()„“”"'/]/g, '')
    .trim();

  if (!clean) return 'missing';

  const lower = clean.toLowerCase();
  const cached = wordAudioCache.get(lower);
  if (cached) {
    try {
      audio.src = cached;
      await audio.play();
      return 'katja';
    } catch {
      wordAudioCache.delete(lower);
    }
  }

  const slug = toAsciiSlug(lower);
  const headword = clean.split(/\s+/)[0];
  const headwordLower = headword.toLowerCase();
  const headwordSlug = toAsciiSlug(headwordLower);

  const mergedDict = extraWordAudioMap || {};
  const dictUrl =
    mergedDict[lower] ||
    mergedDict[slug] ||
    BUNDLED_WORD_AUDIO[lower] ||
    BUNDLED_WORD_AUDIO[clean] ||
    BUNDLED_WORD_AUDIO[headwordLower] ||
    BUNDLED_WORD_AUDIO[headword] ||
    BUNDLED_WORD_AUDIO[slug] ||
    BUNDLED_WORD_AUDIO[headwordSlug];

  const rawCandidates = [
    dictUrl,
    `/audio/words/${slug}.mp3`,
    `/audio/words/${headwordSlug}.mp3`,
  ].filter(Boolean) as string[];

  const candidateUrls: string[] = [];
  rawCandidates.forEach((raw) => {
    if (!candidateUrls.includes(raw)) candidateUrls.push(raw);
    const resolved = resolveAudioUrl(raw);
    if (resolved && !candidateUrls.includes(resolved)) candidateUrls.push(resolved);
  });

  for (const url of candidateUrls) {
    try {
      audio.src = url;
      const playPromise = audio.play();
      if (playPromise !== undefined) {
        await playPromise;
        wordAudioCache.set(lower, url);
        return 'katja';
      }
    } catch {
      // try next
    }
  }

  return 'missing';
}

export function useAudioPlayer(track: ListeningTrack): AudioPlayerControls {
  const engineMode: EngineMode = track.audioUrl ? 'audio' : 'tts';
  const { autoPauseSeconds, markTrackCompleted } = useListeningStore();

  const [isPlaying, setIsPlaying] = useState(false);
  const [isShadowingPause, setIsShadowingPause] = useState(false);
  const [activeSegmentIndex, setActiveSegmentIndex] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState<number>(track.duration ?? 0);
  const [playbackRate, setPlaybackRateState] = useState(1.0);
  const [isLoopingSentence, setIsLoopingSentence] = useState(false);
  const [playbackMode, setPlaybackModeState] = useState<PlaybackMode>('single');
  const [prevTrackId, setPrevTrackId] = useState(track.id);

  const trackRef = useRef(track);
  const markTrackCompletedRef = useRef(markTrackCompleted);

  const playbackModeRef = useRef<PlaybackMode>('single');
  const oneShotModeRef = useRef<PlaybackMode | null>(null);
  const isSeekingRef = useRef(false);
  const seekSessionIdRef = useRef(0);
  const seekFallbackTimerRef = useRef<number | null>(null);
  const pendingSeekCleanupRef = useRef<(() => void) | null>(null);
  const suppressPauseSyncRef = useRef(false);
  const suppressPauseTimerRef = useRef<number | null>(null);

  const setPlaybackMode = useCallback((mode: PlaybackMode) => {
    oneShotModeRef.current = null;
    playbackModeRef.current = mode;
    setPlaybackModeState(mode);
  }, []);

  const togglePlaybackMode = useCallback(() => {
    oneShotModeRef.current = null;
    const next: PlaybackMode = playbackModeRef.current === 'single' ? 'continuous' : 'single';
    playbackModeRef.current = next;
    setPlaybackModeState(next);
  }, []);

  if (prevTrackId !== track.id) {
    setPrevTrackId(track.id);
    setIsPlaying(false);
    setIsShadowingPause(false);
    setActiveSegmentIndex(0);
    setCurrentTime(0);
    setDuration(track.duration ?? 0);
  }

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const activeIndexRef = useRef(0);
  const isLoopingRef = useRef(false);
  const playbackRateRef = useRef(1.0);
  const isPlayingRef = useRef(false);
  const isShadowingPauseRef = useRef(false);
  const autoPauseRef = useRef(autoPauseSeconds);
  const pauseTimerRef = useRef<number | null>(null);

  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const ttsSessionIdRef = useRef(0);
  const ttsLoopTimerRef = useRef<number | null>(null);

  const startRafLoopRef = useRef<() => void>(() => {});
  const speakSegmentByIndexRef = useRef<(index: number) => void>(() => {});
  const handleAudioProgressRef = useRef<(audio: HTMLAudioElement) => boolean>(() => false);

  useEffect(() => {
    autoPauseRef.current = autoPauseSeconds;
  }, [autoPauseSeconds]);

  const syncActiveIndex = useCallback((index: number) => {
    activeIndexRef.current = index;
    setActiveSegmentIndex(index);
  }, []);

  const clearShadowingTimer = useCallback(() => {
    if (pauseTimerRef.current !== null) {
      window.clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
    isShadowingPauseRef.current = false;
    setIsShadowingPause(false);
  }, []);

  const stopRaf = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  const cancelPendingSeek = useCallback(() => {
    seekSessionIdRef.current += 1;
    if (seekFallbackTimerRef.current !== null) {
      window.clearTimeout(seekFallbackTimerRef.current);
      seekFallbackTimerRef.current = null;
    }
    if (pendingSeekCleanupRef.current) {
      pendingSeekCleanupRef.current();
      pendingSeekCleanupRef.current = null;
    }
    isSeekingRef.current = false;
  }, []);

  const pauseAudioInternally = useCallback((audio: HTMLAudioElement | null) => {
    if (!audio || audio.paused) return;
    if (suppressPauseTimerRef.current !== null) {
      window.clearTimeout(suppressPauseTimerRef.current);
      suppressPauseTimerRef.current = null;
    }
    suppressPauseSyncRef.current = true;
    try {
      audio.pause();
    } finally {
      // HTMLAudioElement.pause() queues an async 'pause' event task in browsers;
      // keep the guard active across the current task turn so internal pauses are not treated as external pauses.
      suppressPauseTimerRef.current = window.setTimeout(() => {
        suppressPauseSyncRef.current = false;
        suppressPauseTimerRef.current = null;
      }, 50);
    }
  }, []);

  const stopTts = useCallback(() => {
    ttsSessionIdRef.current += 1;
    if (ttsLoopTimerRef.current !== null) {
      window.clearTimeout(ttsLoopTimerRef.current);
      ttsLoopTimerRef.current = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    utteranceRef.current = null;
  }, []);

  const playWithSessionGuard = useCallback(
    (audio: HTMLAudioElement, sessionId: number) => {
      const isAbortError = (err: unknown): boolean => {
        if (err instanceof DOMException && err.name === 'AbortError') return true;
        return (
          typeof err === 'object' &&
          err !== null &&
          'name' in err &&
          (err as { name?: unknown }).name === 'AbortError'
        );
      };

      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            if (sessionId !== seekSessionIdRef.current || !isPlayingRef.current) return;
            if (!isSeekingRef.current && !audio.seeking) {
              startRafLoopRef.current();
            }
          })
          .catch((err: unknown) => {
            if (sessionId !== seekSessionIdRef.current) return;
            if (isAbortError(err)) return;
            console.warn('Audio playback prevented on mobile gesture:', err);
            cancelPendingSeek();
            setIsPlaying(false);
            isPlayingRef.current = false;
          });
      } else if (sessionId === seekSessionIdRef.current && isPlayingRef.current) {
        if (!isSeekingRef.current && !audio.seeking) {
          startRafLoopRef.current();
        }
      }
    },
    [cancelPendingSeek]
  );

  const performSeek = useCallback(
    (
      audio: HTMLAudioElement,
      targetTime: number,
      sessionId: number,
      onSettled?: () => void
    ) => {
      if (sessionId !== seekSessionIdRef.current) return;

      const executeSeek = () => {
        if (sessionId !== seekSessionIdRef.current) return;

        const rawTarget = Number.isFinite(targetTime) ? Math.max(0, targetTime) : 0;
        const safeTarget =
          Number.isFinite(audio.duration) && audio.duration > 0
            ? Math.max(0, Math.min(rawTarget, audio.duration))
            : rawTarget;

        const needsSeek = Math.abs(audio.currentTime - safeTarget) > 0.01;
        if (!needsSeek) {
          isSeekingRef.current = false;
          setCurrentTime(safeTarget);
          onSettled?.();
          return;
        }

        isSeekingRef.current = true;

        const cleanupSeekWaiters = () => {
          audio.removeEventListener('seeked', handleSeeked);
          if (seekFallbackTimerRef.current !== null) {
            window.clearTimeout(seekFallbackTimerRef.current);
            seekFallbackTimerRef.current = null;
          }
          if (pendingSeekCleanupRef.current === cleanupSeekWaiters) {
            pendingSeekCleanupRef.current = null;
          }
        };

        const finishSeek = () => {
          if (sessionId !== seekSessionIdRef.current) {
            cleanupSeekWaiters();
            return;
          }
          cleanupSeekWaiters();
          isSeekingRef.current = false;
          setCurrentTime(audio.currentTime);
          onSettled?.();
        };

        const handleSeeked = () => {
          finishSeek();
        };

        const scheduleFallbackCheck = (delayMs: number) => {
          if (seekFallbackTimerRef.current !== null) {
            window.clearTimeout(seekFallbackTimerRef.current);
          }
          seekFallbackTimerRef.current = window.setTimeout(() => {
            seekFallbackTimerRef.current = null;
            if (sessionId !== seekSessionIdRef.current) {
              cleanupSeekWaiters();
              return;
            }
            if (audio.seeking) {
              scheduleFallbackCheck(500);
              return;
            }
            finishSeek();
          }, delayMs);
        };

        pendingSeekCleanupRef.current = cleanupSeekWaiters;
        audio.addEventListener('seeked', handleSeeked);
        scheduleFallbackCheck(1200);

        try {
          audio.currentTime = safeTarget;
          setCurrentTime(safeTarget);
        } catch {
          cleanupSeekWaiters();
          isSeekingRef.current = false;
          onSettled?.();
        }
      };

      if (audio.readyState >= 1) {
        executeSeek();
      } else {
        isSeekingRef.current = true;
        const rawTarget = Number.isFinite(targetTime) ? Math.max(0, targetTime) : 0;
        setCurrentTime(rawTarget);

        const cleanupMetadataWaiter = () => {
          audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
          if (pendingSeekCleanupRef.current === cleanupMetadataWaiter) {
            pendingSeekCleanupRef.current = null;
          }
        };

        const handleLoadedMetadata = () => {
          cleanupMetadataWaiter();
          if (sessionId !== seekSessionIdRef.current) return;
          // Do NOT call audio.pause() here: initial synchronous play() may still be pending for gesture unlock
          executeSeek();
        };

        pendingSeekCleanupRef.current = cleanupMetadataWaiter;
        audio.addEventListener('loadedmetadata', handleLoadedMetadata);
      }
    },
    []
  );

  const handleAudioProgress = useCallback(
    (audio: HTMLAudioElement): boolean => {
      const now = audio.currentTime;
      setCurrentTime(now);

      const { segments, id: trackId } = trackRef.current;
      const currentSeg = segments[activeIndexRef.current];

      if (
        isLoopingRef.current &&
        currentSeg &&
        currentSeg.startTime !== null &&
        currentSeg.endTime !== null
      ) {
        if (now >= currentSeg.endTime - 0.015) {
          cancelPendingSeek();
          const sessionId = seekSessionIdRef.current;
          performSeek(audio, currentSeg.startTime, sessionId, () => {
            if (sessionId !== seekSessionIdRef.current || !isPlayingRef.current) return;
            if (audio.paused) {
              playWithSessionGuard(audio, sessionId);
            }
            startRafLoopRef.current();
          });
          return true;
        }
      } else if (
        (oneShotModeRef.current ?? playbackModeRef.current) === 'single' &&
        currentSeg &&
        currentSeg.endTime !== null &&
        now >= currentSeg.endTime - 0.02
      ) {
        // 单句精听或「播此句」单次点播：句尾立即硬暂停并复位至句首，不破坏用户的全局连播开关
        oneShotModeRef.current = null;
        cancelPendingSeek();
        pauseAudioInternally(audio);
        stopRaf();
        if (currentSeg.startTime !== null) {
          try {
            audio.currentTime = currentSeg.startTime;
          } catch {
            // ignore
          }
          setCurrentTime(currentSeg.startTime);
        }
        if (activeIndexRef.current >= segments.length - 1) {
          markTrackCompletedRef.current(trackId);
        }
        setIsPlaying(false);
        isPlayingRef.current = false;
        return false;
      } else if (
        autoPauseRef.current > 0 &&
        currentSeg &&
        currentSeg.endTime !== null &&
        now >= currentSeg.endTime - 0.02
      ) {
        // 触发句间跟读留白停顿
        const nextIdx = activeIndexRef.current + 1;
        if (nextIdx < segments.length) {
          isShadowingPauseRef.current = true;
          pauseAudioInternally(audio);
          stopRaf();
          setIsShadowingPause(true);
          pauseTimerRef.current = window.setTimeout(() => {
            pauseTimerRef.current = null;
            isShadowingPauseRef.current = false;
            setIsShadowingPause(false);
            const activeAudio = audioRef.current;
            if (!isPlayingRef.current || !activeAudio) return;

            const latestSegments = trackRef.current.segments;
            if (nextIdx >= latestSegments.length) return;

            cancelPendingSeek();
            const sessionId = seekSessionIdRef.current;
            syncActiveIndex(nextIdx);
            const nextSeg = latestSegments[nextIdx];
            if (nextSeg && nextSeg.startTime !== null) {
              performSeek(activeAudio, nextSeg.startTime, sessionId, () => {
                if (sessionId !== seekSessionIdRef.current || !isPlayingRef.current) return;
                if (activeAudio.paused) {
                  playWithSessionGuard(activeAudio, sessionId);
                }
                startRafLoopRef.current();
              });
            } else {
              startRafLoopRef.current();
            }
            if (activeAudio.paused) {
              playWithSessionGuard(activeAudio, sessionId);
            }
          }, autoPauseRef.current * 1000);
          return false;
        }
      } else {
        const matchedIdx = segments.findIndex(
          (seg) =>
            seg.startTime !== null &&
            seg.endTime !== null &&
            now >= seg.startTime &&
            now < seg.endTime
        );
        if (matchedIdx !== -1 && matchedIdx !== activeIndexRef.current) {
          syncActiveIndex(matchedIdx);
        }
      }

      return true;
    },
    [cancelPendingSeek, pauseAudioInternally, performSeek, playWithSessionGuard, stopRaf, syncActiveIndex]
  );

  const startRafLoop = useCallback(() => {
    stopRaf();

    const tick = () => {
      const audio = audioRef.current;
      if (!audio || !isPlayingRef.current) {
        rafIdRef.current = null;
        return;
      }

      if (isSeekingRef.current || audio.seeking || audio.paused) {
        rafIdRef.current = requestAnimationFrame(tick);
        return;
      }

      const shouldContinue = handleAudioProgressRef.current(audio);
      if (shouldContinue && isPlayingRef.current) {
        rafIdRef.current = requestAnimationFrame(tick);
      } else {
        rafIdRef.current = null;
      }
    };

    rafIdRef.current = requestAnimationFrame(tick);
  }, [stopRaf]);

  const speakSegmentByIndex = useCallback(
    (index: number) => {
      if (!('speechSynthesis' in window)) return;
      const currentTrack = trackRef.current;
      const targetSeg = currentTrack.segments[index];
      if (!targetSeg) {
        setIsPlaying(false);
        isPlayingRef.current = false;
        return;
      }

      stopTts();
      const currentSessionId = ttsSessionIdRef.current;

      const utterance = new SpeechSynthesisUtterance(targetSeg.german);
      utterance.lang = 'de-DE';
      utterance.rate = playbackRateRef.current;

      const voices = window.speechSynthesis.getVoices();
      const deVoice =
        voices.find((v) => v.lang === 'de-DE' && v.name.includes('Natural')) ||
        voices.find((v) => v.lang === 'de-DE') ||
        voices.find((v) => v.lang.startsWith('de'));
      if (deVoice) utterance.voice = deVoice;

      utterance.onend = () => {
        if (currentSessionId !== ttsSessionIdRef.current || !isPlayingRef.current) {
          return;
        }

        const latestTrack = trackRef.current;
        if (
          (oneShotModeRef.current ?? playbackModeRef.current) === 'single' &&
          !isLoopingRef.current
        ) {
          oneShotModeRef.current = null;
          if (index >= latestTrack.segments.length - 1) {
            markTrackCompletedRef.current(latestTrack.id);
          }
          setIsPlaying(false);
          isPlayingRef.current = false;
          return;
        }

        const delayMs = isLoopingRef.current
          ? 300
          : autoPauseRef.current > 0
          ? autoPauseRef.current * 1000
          : 150;

        if (autoPauseRef.current > 0 && !isLoopingRef.current) {
          isShadowingPauseRef.current = true;
          setIsShadowingPause(true);
        }

        ttsLoopTimerRef.current = window.setTimeout(() => {
          ttsLoopTimerRef.current = null;
          isShadowingPauseRef.current = false;
          setIsShadowingPause(false);
          if (currentSessionId !== ttsSessionIdRef.current || !isPlayingRef.current) return;

          const activeTrack = trackRef.current;
          if (isLoopingRef.current) {
            speakSegmentByIndexRef.current(index);
          } else {
            const nextIdx = index + 1;
            if (nextIdx < activeTrack.segments.length) {
              syncActiveIndex(nextIdx);
              speakSegmentByIndexRef.current(nextIdx);
            } else {
              oneShotModeRef.current = null;
              markTrackCompletedRef.current(activeTrack.id);
              setIsPlaying(false);
              isPlayingRef.current = false;
            }
          }
        }, delayMs);
      };

      utterance.onerror = () => {
        if (currentSessionId !== ttsSessionIdRef.current) return;
        setIsPlaying(false);
        isPlayingRef.current = false;
      };

      utteranceRef.current = utterance;
      window.speechSynthesis.speak(utterance);
    },
    [stopTts, syncActiveIndex]
  );

  useEffect(() => {
    trackRef.current = track;
    markTrackCompletedRef.current = markTrackCompleted;
    startRafLoopRef.current = startRafLoop;
    speakSegmentByIndexRef.current = speakSegmentByIndex;
    handleAudioProgressRef.current = handleAudioProgress;
  });

  useEffect(() => {
    cancelPendingSeek();
    stopRaf();
    stopTts();
    if (pauseTimerRef.current !== null) {
      window.clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
    if (suppressPauseTimerRef.current !== null) {
      window.clearTimeout(suppressPauseTimerRef.current);
      suppressPauseTimerRef.current = null;
    }
    suppressPauseSyncRef.current = false;
    isShadowingPauseRef.current = false;
    oneShotModeRef.current = null;
    isPlayingRef.current = false;
    activeIndexRef.current = 0;

    if (audioRef.current) {
      pauseAudioInternally(audioRef.current);
      audioRef.current.removeAttribute('src');
      try {
        audioRef.current.load();
      } catch {
        // ignore
      }
      audioRef.current = null;
    }

    if (track.audioUrl) {
      const finalUrl = resolveAudioUrl(track.audioUrl);
      const audio = new Audio(finalUrl);
      audio.preload = 'auto';
      // 移动端 WebKit 允许原生行内播放，避免全屏或被静音拦截
      // @ts-expect-error - playsInline is WebKit standard on iOS Safari
      audio.playsInline = true;
      audio.setAttribute('playsinline', 'true');
      audio.setAttribute('webkit-playsinline', 'true');
      audio.preservesPitch = true;
      audio.playbackRate = playbackRateRef.current;

      try {
        audio.load();
      } catch {
        // 部分测试环境可能没有 load 方法
      }

      const handleLoadedMetadata = () => {
        setDuration(
          Number.isFinite(audio.duration) && audio.duration > 0
            ? audio.duration
            : (trackRef.current.duration ?? 0)
        );
      };

      const handlePlaying = () => {
        if (isPlayingRef.current) {
          startRafLoopRef.current();
        }
      };

      const handlePause = () => {
        if (
          suppressPauseSyncRef.current ||
          !audio.paused ||
          audio.ended ||
          isSeekingRef.current ||
          audio.seeking ||
          isShadowingPauseRef.current
        ) {
          return;
        }
        if (isPlayingRef.current) {
          isPlayingRef.current = false;
          setIsPlaying(false);
          stopRaf();
          clearShadowingTimer();
          oneShotModeRef.current = null;
        }
      };

      const handleTimeUpdate = () => {
        if (!isPlayingRef.current || audio.paused || isSeekingRef.current || audio.seeking) {
          return;
        }
        handleAudioProgressRef.current(audio);
      };

      const handleEnded = () => {
        stopRaf();
        cancelPendingSeek();
        clearShadowingTimer();

        const currentTrack = trackRef.current;
        const currentSeg = currentTrack.segments[activeIndexRef.current];
        if (isLoopingRef.current && currentSeg && currentSeg.startTime !== null) {
          const sessionId = seekSessionIdRef.current;
          setIsPlaying(true);
          isPlayingRef.current = true;
          performSeek(audio, currentSeg.startTime, sessionId, () => {
            if (sessionId !== seekSessionIdRef.current || !isPlayingRef.current) return;
            if (audio.paused) {
              playWithSessionGuard(audio, sessionId);
            }
            startRafLoopRef.current();
          });
          if (audio.paused) {
            playWithSessionGuard(audio, sessionId);
          }
          return;
        }

        oneShotModeRef.current = null;
        setIsPlaying(false);
        isPlayingRef.current = false;
        markTrackCompletedRef.current(currentTrack.id);
      };

      const handleError = () => {
        cancelPendingSeek();
        stopRaf();
        clearShadowingTimer();
        oneShotModeRef.current = null;
        setIsPlaying(false);
        isPlayingRef.current = false;
      };

      // 针对移动端 WebKit / iOS Safari 的首次触控预热解锁
      const unlockAudio = () => {
        if (audio.paused && audio.readyState === 0) {
          try {
            audio.load();
          } catch {
            // ignore
          }
        }
      };

      window.addEventListener('touchstart', unlockAudio, { passive: true, once: true });
      window.addEventListener('pointerdown', unlockAudio, { passive: true, once: true });

      audio.addEventListener('loadedmetadata', handleLoadedMetadata);
      audio.addEventListener('playing', handlePlaying);
      audio.addEventListener('pause', handlePause);
      audio.addEventListener('timeupdate', handleTimeUpdate);
      audio.addEventListener('ended', handleEnded);
      audio.addEventListener('error', handleError);
      audioRef.current = audio;

      return () => {
        cancelPendingSeek();
        stopRaf();
        clearShadowingTimer();
        if (suppressPauseTimerRef.current !== null) {
          window.clearTimeout(suppressPauseTimerRef.current);
          suppressPauseTimerRef.current = null;
        }
        suppressPauseSyncRef.current = false;

        window.removeEventListener('touchstart', unlockAudio);
        window.removeEventListener('pointerdown', unlockAudio);
        audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
        audio.removeEventListener('playing', handlePlaying);
        audio.removeEventListener('pause', handlePause);
        audio.removeEventListener('timeupdate', handleTimeUpdate);
        audio.removeEventListener('ended', handleEnded);
        audio.removeEventListener('error', handleError);

        pauseAudioInternally(audio);
        audio.removeAttribute('src');
        try {
          audio.load();
        } catch {
          // ignore
        }
        if (audioRef.current === audio) {
          audioRef.current = null;
        }
      };
    } else {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.getVoices();
      }
      return () => {
        cancelPendingSeek();
        stopTts();
        clearShadowingTimer();
      };
    }
  }, [
    track.id,
    track.audioUrl,
    cancelPendingSeek,
    clearShadowingTimer,
    pauseAudioInternally,
    performSeek,
    playWithSessionGuard,
    stopRaf,
    stopTts,
  ]);

  const pause = useCallback(() => {
    cancelPendingSeek();
    clearShadowingTimer();
    oneShotModeRef.current = null;
    setIsPlaying(false);
    isPlayingRef.current = false;
    if (engineMode === 'audio') {
      pauseAudioInternally(audioRef.current);
      stopRaf();
    } else {
      stopTts();
    }
  }, [cancelPendingSeek, clearShadowingTimer, engineMode, pauseAudioInternally, stopRaf, stopTts]);

  const seekToSegment = useCallback(
    (index: number, autoPlay = true, mode?: PlaybackMode) => {
      const segments = trackRef.current.segments;
      if (segments.length === 0) return;

      cancelPendingSeek();
      const sessionId = seekSessionIdRef.current;
      clearShadowingTimer();
      oneShotModeRef.current = mode ?? null;

      const safeIndex = Math.max(0, Math.min(index, segments.length - 1));
      syncActiveIndex(safeIndex);

      if (engineMode === 'audio') {
        const audio = audioRef.current;
        const targetSeg = segments[safeIndex];
        if (audio && targetSeg) {
          const targetTime = targetSeg.startTime ?? 0;
          pauseAudioInternally(audio);
          stopRaf();

          setIsPlaying(autoPlay);
          isPlayingRef.current = autoPlay;

          performSeek(audio, targetTime, sessionId, () => {
            if (sessionId !== seekSessionIdRef.current) return;
            if (isPlayingRef.current) {
              if (audio.paused) {
                playWithSessionGuard(audio, sessionId);
              }
              startRafLoopRef.current();
            }
          });

          if (autoPlay && audio.paused) {
            // Invoke play() synchronously within the user gesture handler for mobile activation
            playWithSessionGuard(audio, sessionId);
          }
          if (autoPlay && !isSeekingRef.current && !audio.seeking) {
            startRafLoopRef.current();
          }
        }
      } else {
        if (autoPlay) {
          setIsPlaying(true);
          isPlayingRef.current = true;
          speakSegmentByIndex(safeIndex);
        } else {
          stopTts();
          setIsPlaying(false);
          isPlayingRef.current = false;
        }
      }
    },
    [
      cancelPendingSeek,
      clearShadowingTimer,
      engineMode,
      pauseAudioInternally,
      performSeek,
      playWithSessionGuard,
      speakSegmentByIndex,
      stopRaf,
      stopTts,
      syncActiveIndex,
    ]
  );

  const playSegment = useCallback(
    (index: number, mode: PlaybackMode = 'single') => {
      seekToSegment(index, true, mode);
    },
    [seekToSegment]
  );

  const togglePlay = useCallback(() => {
    const segments = trackRef.current.segments;
    if (segments.length === 0) return;

    if (isPlayingRef.current) {
      pause();
    } else {
      oneShotModeRef.current = null;
      clearShadowingTimer();
      cancelPendingSeek();
      const sessionId = seekSessionIdRef.current;

      setIsPlaying(true);
      isPlayingRef.current = true;

      if (engineMode === 'audio') {
        const audio = audioRef.current;
        if (audio) {
          const currentSeg = segments[activeIndexRef.current];
          const needsStartSeek =
            currentSeg !== undefined &&
            currentSeg.startTime !== null &&
            (audio.readyState === 0 ||
              audio.currentTime < currentSeg.startTime - 0.02 ||
              (currentSeg.endTime !== null && audio.currentTime >= currentSeg.endTime - 0.02));

          if (needsStartSeek && currentSeg.startTime !== null) {
            pauseAudioInternally(audio);
            stopRaf();
            performSeek(audio, currentSeg.startTime, sessionId, () => {
              if (sessionId !== seekSessionIdRef.current || !isPlayingRef.current) return;
              if (audio.paused) {
                playWithSessionGuard(audio, sessionId);
              }
              startRafLoopRef.current();
            });
          }

          if (audio.paused) {
            playWithSessionGuard(audio, sessionId);
          }
          if (!isSeekingRef.current && !audio.seeking) {
            startRafLoopRef.current();
          }
        }
      } else {
        speakSegmentByIndex(activeIndexRef.current);
      }
    }
  }, [
    cancelPendingSeek,
    clearShadowingTimer,
    engineMode,
    pause,
    pauseAudioInternally,
    performSeek,
    playWithSessionGuard,
    speakSegmentByIndex,
    stopRaf,
  ]);

  const seekToTime = useCallback(
    (time: number) => {
      clearShadowingTimer();
      oneShotModeRef.current = null;
      if (engineMode !== 'audio' || !audioRef.current) return;

      const audio = audioRef.current;
      cancelPendingSeek();
      const sessionId = seekSessionIdRef.current;

      const matchedIdx = trackRef.current.segments.findIndex(
        (seg) =>
          seg.startTime !== null &&
          seg.endTime !== null &&
          time >= seg.startTime &&
          time < seg.endTime
      );
      if (matchedIdx !== -1) {
        syncActiveIndex(matchedIdx);
      }

      const wasPlaying = isPlayingRef.current;
      if (wasPlaying) {
        pauseAudioInternally(audio);
        stopRaf();
      }

      performSeek(audio, time, sessionId, () => {
        if (sessionId !== seekSessionIdRef.current) return;
        if (isPlayingRef.current) {
          if (audio.paused) {
            playWithSessionGuard(audio, sessionId);
          }
          startRafLoopRef.current();
        }
      });

      if (wasPlaying && audio.paused) {
        playWithSessionGuard(audio, sessionId);
      }
    },
    [
      cancelPendingSeek,
      clearShadowingTimer,
      engineMode,
      pauseAudioInternally,
      performSeek,
      playWithSessionGuard,
      stopRaf,
      syncActiveIndex,
    ]
  );

  const nextSegment = useCallback(() => {
    if (activeIndexRef.current + 1 < trackRef.current.segments.length) {
      seekToSegment(activeIndexRef.current + 1, isPlayingRef.current);
    }
  }, [seekToSegment]);

  const prevSegment = useCallback(() => {
    if (activeIndexRef.current - 1 >= 0) {
      seekToSegment(activeIndexRef.current - 1, isPlayingRef.current);
    }
  }, [seekToSegment]);

  const setPlaybackRate = useCallback(
    (rate: number) => {
      playbackRateRef.current = rate;
      setPlaybackRateState(rate);

      if (engineMode === 'audio' && audioRef.current) {
        audioRef.current.playbackRate = rate;
      } else if (engineMode === 'tts' && isPlayingRef.current) {
        speakSegmentByIndex(activeIndexRef.current);
      }
    },
    [engineMode, speakSegmentByIndex]
  );

  const toggleLoopSentence = useCallback(() => {
    setIsLoopingSentence((prev) => {
      const next = !prev;
      isLoopingRef.current = next;
      return next;
    });
  }, []);

  const mediaHandlersRef = useRef({
    togglePlay: () => {},
    pause: () => {},
    prevSegment: () => {},
    nextSegment: () => {},
  });

  useEffect(() => {
    mediaHandlersRef.current = {
      togglePlay,
      pause,
      prevSegment,
      nextSegment,
    };
  }, [nextSegment, pause, prevSegment, togglePlay]);

  // 注册系统级 Media Session 按键控制（仅在挂载时绑定一次，通过 ref 调用最新方法）
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler('play', () => {
        if (!isPlayingRef.current) mediaHandlersRef.current.togglePlay();
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        if (isPlayingRef.current) mediaHandlersRef.current.pause();
      });
      navigator.mediaSession.setActionHandler('previoustrack', () => {
        mediaHandlersRef.current.prevSegment();
      });
      navigator.mediaSession.setActionHandler('nexttrack', () => {
        mediaHandlersRef.current.nextSegment();
      });
    } catch {
      // ignore unsupported handlers
    }
    return () => {
      try {
        navigator.mediaSession.setActionHandler('play', null);
        navigator.mediaSession.setActionHandler('pause', null);
        navigator.mediaSession.setActionHandler('previoustrack', null);
        navigator.mediaSession.setActionHandler('nexttrack', null);
      } catch {
        // ignore unsupported handlers
      }
    };
  }, []);

  // 更新系统级 Media Session 元数据与播放状态
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    if (typeof MediaMetadata === 'undefined') return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: `${track.title} (第 ${activeSegmentIndex + 1}/${Math.max(track.segments.length, 1)} 句)`,
        artist: track.source,
        album: `${track.level} · ${track.topic}`,
      });
    } catch {
      // ignore unsupported metadata
    }
  }, [activeSegmentIndex, track.level, track.segments.length, track.source, track.title, track.topic]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
    } catch {
      // ignore unsupported playbackState
    }
  }, [isPlaying]);

  const effectiveDuration = duration > 0 ? duration : (track.duration ?? 0);

  return {
    engineMode,
    isPlaying,
    isShadowingPause,
    activeSegmentIndex,
    currentTime,
    duration: effectiveDuration,
    playbackRate,
    isLoopingSentence,
    playbackMode,
    setPlaybackMode,
    togglePlaybackMode,
    playSegment,
    togglePlay,
    pause,
    seekToSegment,
    seekToTime,
    nextSegment,
    prevSegment,
    setPlaybackRate,
    toggleLoopSentence,
  };
}
