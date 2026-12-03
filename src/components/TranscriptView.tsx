import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Volume2,
  Eye,
  EyeOff,
  RotateCcw,
  CheckCircle2,
  Sparkles,
  Keyboard,
  Star,
  Mic,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Play,
  ExternalLink,
  Loader2,
  Tag,
  Target,
  Headphones,
} from 'lucide-react';
import type { ListeningTrack, SentenceSegment } from '../types/listening';
import { LEVEL_BADGE_STYLE } from '../types/listening';
import { type AudioPlayerControls, speakGermanWord } from '../hooks/useAudioPlayer';
import { useListeningStore } from '../store/useListeningStore';
import { SourceBadge } from './SourceBadge';

interface TranscriptViewProps {
  track: ListeningTrack;
  player: AudioPlayerControls;
  isLoadingDetail?: boolean;
  isSidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  isVocabOpen?: boolean;
  onToggleVocab?: () => void;
}

const GERMAN_CHARS = ['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'];
const TOKEN_SPLIT_REGEX = /([A-Za-zÄÖÜäöüß]+(?:-[A-Za-zÄÖÜäöüß]+)*)/g;
const WORD_TOKEN_TEST = /^[A-Za-zÄÖÜäöüß]+(?:-[A-Za-zÄÖÜäöüß]+)*$/;

function normalizeUmlaut(str: string): string {
  return str
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/Ä/g, 'Ae')
    .replace(/Ö/g, 'Oe')
    .replace(/Ü/g, 'Ue')
    .replace(/ß/g, 'ss');
}

function isGermanWordMatch(input: string, target: string): boolean {
  const cleanInput = input.trim();
  if (!cleanInput) return false;
  if (cleanInput === target) return true;
  return normalizeUmlaut(cleanInput) === normalizeUmlaut(target);
}

function isGermanLettersMatchIgnoringCase(input: string, target: string): boolean {
  const cleanInput = input.trim().toLowerCase();
  if (!cleanInput) return false;
  const cleanTarget = target.toLowerCase();
  return (
    cleanInput === cleanTarget ||
    normalizeUmlaut(cleanInput) === normalizeUmlaut(cleanTarget)
  );
}

function matchesClozeToken(token: string, clozeWords: string[]): boolean {
  if (clozeWords.includes(token)) return true;
  if (token.includes('-')) {
    return clozeWords.some((cw) => cw.toLowerCase() === token.toLowerCase());
  }
  return false;
}

export const TranscriptView: React.FC<TranscriptViewProps> = ({
  track,
  player,
  isLoadingDetail = false,
  isSidebarOpen = true,
  onToggleSidebar,
  isVocabOpen = true,
  onToggleVocab,
}) => {
  const {
    displayMode,
    dictationInputs,
    starredSegmentIds,
    completedTrackIds,
    isWordLookupActive,
    isDictationCheckMode,
    setDictationCheckMode,
    toggleWordLookup,
    toggleStarSegment,
    markTrackCompleted,
    toggleTrackCompleted,
    saveDictationScore,
    setDictationInput,
    clearTrackDictation,
  } = useListeningStore();

  const [peekedSegments, setPeekedSegments] = useState<Record<string, boolean>>({});
  const [showAnswerHints, setShowAnswerHints] = useState(false);
  const [onlyStarred, setOnlyStarred] = useState(false);
  const [focusedInputKey, setFocusedInputKey] = useState<string | null>(null);
  const [lookupNotice, setLookupNotice] = useState<string | null>(null);
  const [dictationCheckedTracks, setDictationCheckedTracks] = useState<Record<string, boolean>>({});
  const [confirmClearDictation, setConfirmClearDictation] = useState(false);

  const segmentRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const activeEl = segmentRefs.current[player.activeSegmentIndex];
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [player.activeSegmentIndex, track.id]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const handleWordSpeak = async (word: string) => {
    const status = await speakGermanWord(word);
    if (status === 'missing') {
      setLookupNotice(`「${word}」暂未入库，建议在联网更新字库后点读`);
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = window.setTimeout(() => setLookupNotice(null), 2400);
    }
  };

  const togglePeekSegment = (segId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setPeekedSegments((prev) => ({ ...prev, [segId]: !prev[segId] }));
  };

  const handleInsertGermanChar = (char: string) => {
    if (!focusedInputKey) return;
    const inputEl = inputRefs.current[focusedInputKey];
    const currentVal = dictationInputs[focusedInputKey] || '';

    if (inputEl && typeof inputEl.selectionStart === 'number') {
      const start = inputEl.selectionStart;
      const end = inputEl.selectionEnd ?? start;
      const nextVal = currentVal.slice(0, start) + char + currentVal.slice(end);
      setDictationInput(focusedInputKey, nextVal);
      const nextCaret = start + char.length;
      requestAnimationFrame(() => {
        inputEl.focus();
        inputEl.setSelectionRange(nextCaret, nextCaret);
      });
    } else {
      setDictationInput(focusedInputKey, currentVal + char);
      if (inputEl) inputEl.focus();
    }
  };

  const allBlankKeys = useMemo(() => {
    const keys: string[] = [];
    track.segments.forEach((seg) => {
      const tokens = seg.german.split(TOKEN_SPLIT_REGEX);
      tokens.forEach((token, tokenIdx) => {
        if (matchesClozeToken(token, seg.clozeWords)) {
          keys.push(`${track.id}:${seg.id}:${tokenIdx}`);
        }
      });
    });
    return keys;
  }, [track]);

  const handleKeyDownCloze = (
    currentKey: string,
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const currIndex = allBlankKeys.indexOf(currentKey);
      if (currIndex !== -1 && currIndex + 1 < allBlankKeys.length) {
        const nextKey = allBlankKeys[currIndex + 1];
        inputRefs.current[nextKey]?.focus();
      }
    }
  };

  const { totalBlanks, correctBlanks } = useMemo(() => {
    let total = 0;
    let correct = 0;

    track.segments.forEach((seg) => {
      const tokens = seg.german.split(TOKEN_SPLIT_REGEX);
      tokens.forEach((token, tokenIdx) => {
        if (matchesClozeToken(token, seg.clozeWords)) {
          total += 1;
          const key = `${track.id}:${seg.id}:${tokenIdx}`;
          const val = dictationInputs[key] || '';
          if (isGermanWordMatch(val, token)) {
            correct += 1;
          }
        }
      });
    });

    return { totalBlanks: total, correctBlanks: correct };
  }, [dictationInputs, track.id, track.segments]);

  const isDictationPendingCheck =
    isDictationCheckMode && !dictationCheckedTracks[track.id];

  const filledBlanksCount = useMemo(
    () => allBlankKeys.filter((k) => Boolean(dictationInputs[k]?.trim())).length,
    [allBlankKeys, dictationInputs]
  );

  useEffect(() => {
    if (displayMode === 'dictation' && totalBlanks > 0) {
      const hasAnyInput = allBlankKeys.some((k) => Boolean(dictationInputs[k]?.trim()));
      if (hasAnyInput) {
        saveDictationScore(track.id, correctBlanks, totalBlanks);
        if (correctBlanks === totalBlanks) {
          markTrackCompleted(track.id);
        }
      }
    }
  }, [
    allBlankKeys,
    correctBlanks,
    dictationInputs,
    displayMode,
    markTrackCompleted,
    saveDictationScore,
    totalBlanks,
    track.id,
  ]);

  const trackStarredCount = track.segments.filter((s) =>
    starredSegmentIds.includes(s.id)
  ).length;
  const isTrackCompleted = completedTrackIds.includes(track.id);

  const renderGermanSentence = (seg: SentenceSegment, isActive: boolean) => {
    const tokens = seg.german.split(TOKEN_SPLIT_REGEX);

    if (displayMode !== 'dictation') {
      return (
        <p
          className={`text-[18px] sm:text-[20px] leading-[1.82] tracking-[-0.005em] transition-colors duration-200 ${
            isActive ? 'text-[#1C1917] font-semibold' : 'text-[#292524] font-medium'
          }`}
        >
          {tokens.map((token, idx) => {
            const isWord = WORD_TOKEN_TEST.test(token);
            const isKeyword = matchesClozeToken(token, seg.clozeWords);

            if (!isWord) {
              return <React.Fragment key={idx}>{token}</React.Fragment>;
            }

            if (isWordLookupActive) {
              return (
                <span
                  key={idx}
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleWordSpeak(token);
                  }}
                  title={`点击听微软 Katja 标准德语发音: ${token}`}
                  className={`rounded-md px-1 py-0.5 transition-colors duration-150 cursor-pointer bg-[#E8F1F2]/75 hover:bg-[#D5E6E9] text-[#0B3B48] underline decoration-[#0F4C5C]/40 decoration-dotted underline-offset-4 ${
                    isKeyword ? 'font-bold decoration-[#0F4C5C] decoration-solid' : ''
                  }`}
                >
                  {token}
                </span>
              );
            }

            return (
              <span
                key={idx}
                className={`rounded-md px-0.5 py-0.5 transition-colors ${
                  isKeyword
                    ? 'underline decoration-[#C85A32]/65 decoration-2 underline-offset-[5px] text-[#1C1917] font-semibold'
                    : ''
                }`}
              >
                {token}
              </span>
            );
          })}
        </p>
      );
    }

    return (
      <div className="text-[19px] font-medium leading-[2.1] text-[#292524] flex flex-wrap items-baseline gap-y-2">
        {tokens.map((token, tokenIdx) => {
          if (!matchesClozeToken(token, seg.clozeWords)) {
            return (
              <span key={tokenIdx} className="whitespace-pre-wrap">
                {token}
              </span>
            );
          }

          const inputKey = `${track.id}:${seg.id}:${tokenIdx}`;
          const userVal = dictationInputs[inputKey] || '';
          const isCorrect = isGermanWordMatch(userVal, token);
          const isCaseOnlyDiff =
            !isCorrect && isGermanLettersMatchIgnoringCase(userVal, token);
          const showJudgement = !isDictationPendingCheck;
          const widthCh = Math.max(token.length + 3, 8);

          return (
            <span
              key={tokenIdx}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex flex-col items-center mx-1 align-baseline"
            >
              <span className="relative inline-flex items-center">
                <input
                  ref={(el) => {
                    inputRefs.current[inputKey] = el;
                  }}
                  type="text"
                  value={userVal}
                  onFocus={() => setFocusedInputKey(inputKey)}
                  onChange={(e) => {
                    setDictationInput(inputKey, e.target.value);
                    if (isDictationCheckMode && dictationCheckedTracks[track.id]) {
                      setDictationCheckedTracks((prev) => ({ ...prev, [track.id]: false }));
                    }
                  }}
                  onKeyDown={(e) => handleKeyDownCloze(inputKey, e)}
                  placeholder={'_'.repeat(token.length)}
                  style={{ width: `${widthCh}ch` }}
                  className={`px-2.5 py-1 text-[15px] font-mono rounded-lg border outline-none transition-all duration-180 ease-editorial text-center ${
                    showJudgement && isCorrect
                      ? 'bg-[#ECF5F0] border-[#2E6F56] text-[#245C46] font-bold ring-1 ring-[#2E6F56]/20'
                      : showJudgement && isCaseOnlyDiff
                      ? 'bg-[#FBF3E6] border-[#C87D28] text-[#9A4B16] font-semibold ring-1 ring-[#C87D28]/25'
                      : showJudgement && userVal.length > 0
                      ? 'bg-[#FDF1F0] border-[#D98279] text-[#9C3B30] font-medium'
                      : 'bg-[#FAF8F4] border-[#D6CFC2] text-[#1C1917] focus:bg-white focus:border-[#0F4C5C] focus:ring-2 focus:ring-[#0F4C5C]/15'
                  }`}
                />
                {showJudgement && isCorrect && (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 ml-1 shrink-0" strokeWidth={2} />
                )}
              </span>
              {showJudgement && isCaseOnlyDiff && !showAnswerHints && (
                <span className="text-[11px] text-[#9A4B16] font-medium mt-0.5">
                  拼写正确 · 注意大小写
                </span>
              )}
              {showAnswerHints && !(showJudgement && isCorrect) && (
                <span className="text-xs text-[#9A4B16] font-mono mt-1 font-semibold">
                  答案: {token}
                </span>
              )}
            </span>
          );
        })}
      </div>
    );
  };

  return (
    <main className="flex-1 flex flex-col h-full paper-canvas overflow-hidden relative">
      <header className="px-4 py-3.5 sm:px-6 sm:py-4 border-b border-[#E5E0D5]/90 bg-[#FAF8F4]/92 backdrop-blur-md flex flex-wrap items-center justify-between gap-3 shrink-0 z-10">
        <div className="flex items-center gap-3 min-w-0">
          {onToggleSidebar && (
            <button
              onClick={onToggleSidebar}
              title={isSidebarOpen ? '收起曲库侧栏' : '展开曲库侧栏'}
              className="hidden lg:flex p-1.5 rounded-lg text-[#57534E] hover:text-[#1C1917] hover:bg-[#EFECE5] border border-[#E5E0D5] bg-white transition-all duration-180 ease-editorial cursor-pointer active:scale-[0.96] shrink-0"
            >
              {isSidebarOpen ? (
                <PanelLeftClose className="w-4 h-4" strokeWidth={1.75} />
              ) : (
                <PanelLeftOpen className="w-4 h-4" strokeWidth={1.75} />
              )}
            </button>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 mb-1.5 flex-wrap">
              <span
                className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border ${
                  LEVEL_BADGE_STYLE[track.level]
                }`}
              >
                {track.level}
              </span>
              <SourceBadge track={track} />
              <span className="inline-flex items-center gap-1 text-[11px] bg-[#EFECE5] text-[#44403C] px-2 py-0.5 rounded-full border border-[#E5E0D5] font-medium">
                <Tag className="w-3 h-3 text-[#78716C]" strokeWidth={1.75} />
                <span>{track.topic}</span>
              </span>
              {track.taskSection && (
                <span
                  title={track.taskSection}
                  className="inline-flex items-center gap-1 text-[11px] bg-[#F4EEF4] text-[#6D3B6E] border border-[#DCC8DD] px-2 py-0.5 rounded-full font-medium"
                >
                  <Target className="w-3 h-3 shrink-0" strokeWidth={1.75} />
                  <span>{track.taskSection}</span>
                </span>
              )}
              <span className="inline-flex items-center gap-1 text-[11px] text-[#245C46] font-medium tabular-nums bg-[#ECF5F0] border border-[#C5DFD0] px-2 py-0.5 rounded-full">
                <Headphones className="w-3 h-3 shrink-0" strokeWidth={1.75} />
                <span>{track.audioUrl ? '德语原声' : 'TTS 驱动'} · {track.segments.length} 句</span>
              </span>
              <button
                type="button"
                onClick={() => toggleTrackCompleted(track.id)}
                title={isTrackCompleted ? '点击取消已练标记' : '手动标记本篇为已练'}
                className={`inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-full font-semibold border transition-all duration-180 ease-editorial cursor-pointer active:scale-[0.97] ${
                  isTrackCompleted
                    ? 'text-[#245C46] bg-[#ECF5F0] border-[#B6D7C5] hover:bg-[#DFEFE6]'
                    : 'text-[#57534E] bg-white border-[#D6CFC2] hover:border-[#2E6F56] hover:text-[#245C46]'
                }`}
              >
                <CheckCircle2 className="w-3 h-3" strokeWidth={1.9} />
                <span>{isTrackCompleted ? '已精听' : '标记已练'}</span>
              </button>
              {track.originalPageUrl && (
                <a
                  href={track.originalPageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-[#57534E] hover:text-[#0F4C5C] bg-white hover:bg-[#E8F1F2] border border-[#E5E0D5] px-2 py-0.5 rounded-full transition-colors font-medium"
                  title="查看原始出处网页"
                >
                  <span>原文出处</span>
                  <ExternalLink className="w-2.5 h-2.5" strokeWidth={1.75} />
                </a>
              )}
            </div>
            <h2 className="font-editorial text-lg md:text-[21px] font-semibold text-[#1C1917] leading-snug line-clamp-2">
              {track.title}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* 点词查音模式切换按钮 */}
          <button
            onClick={toggleWordLookup}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-all duration-180 ease-editorial cursor-pointer active:scale-[0.97] ${
              isWordLookupActive
                ? 'bg-[#0F4C5C] border-[#0F4C5C] text-white shadow-[0_2px_6px_rgba(15,76,92,0.25)]'
                : 'bg-white border-[#D6CFC2] text-[#44403C] hover:text-[#1C1917] hover:bg-[#EFECE5]/60'
            }`}
            title={
              isWordLookupActive
                ? '点词查音已开启：点击单词听微软 Katja 标准德语发音（点击关闭，恢复卡片播放整句原声）'
                : '点词查音已关闭：轻触卡片直接播放原声（点击开启微软 Katja 单字点读）'
            }
          >
            <Volume2 className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{isWordLookupActive ? '点词查音: 开' : '点词查音'}</span>
          </button>

          {/* 星标难句筛选按钮 */}
          <button
            onClick={() => setOnlyStarred((prev) => !prev)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold tabular-nums inline-flex items-center gap-1.5 border transition-all duration-180 ease-editorial cursor-pointer active:scale-[0.97] ${
              onlyStarred
                ? 'bg-[#FBF3E6] border-[#EBD2AD] text-[#9A4B16]'
                : 'bg-white border-[#D6CFC2] text-[#44403C] hover:text-[#1C1917] hover:bg-[#EFECE5]/60'
            }`}
          >
            <Star
              className="w-3.5 h-3.5 text-[#C85A32]"
              strokeWidth={1.75}
              fill={onlyStarred ? 'currentColor' : 'none'}
            />
            <span>难句本 ({trackStarredCount})</span>
          </button>

          {displayMode === 'dictation' && (
            <div className="flex items-center gap-2 bg-[#EFECE5] border border-[#D6CFC2] px-2.5 py-1.5 rounded-xl">
              <div className="flex items-center gap-1 border-r border-[#D6CFC2] pr-2">
                <Keyboard className="w-3.5 h-3.5 text-[#78716C] mr-0.5 hidden sm:inline" strokeWidth={1.75} />
                {GERMAN_CHARS.map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleInsertGermanChar(ch);
                    }}
                    onTouchStart={(e) => {
                      e.preventDefault();
                      handleInsertGermanChar(ch);
                    }}
                    className="w-6 h-6 rounded-md bg-white hover:bg-[#0F4C5C] hover:text-white border border-[#D6CFC2] text-[#1C1917] text-xs font-mono font-semibold transition-colors cursor-pointer active:scale-95"
                  >
                    {ch}
                  </button>
                ))}
              </div>

              <div className="text-xs text-[#57534E] font-medium tabular-nums">
                {isDictationPendingCheck ? (
                  <span className="font-bold text-[#1C1917]">
                    已填 {filledBlanksCount}/{totalBlanks}
                  </span>
                ) : (
                  <span className="font-bold text-[#2E6F56]">
                    {correctBlanks}/{totalBlanks}
                  </span>
                )}
              </div>

              {isDictationCheckMode && (
                <button
                  type="button"
                  onClick={() =>
                    setDictationCheckedTracks((prev) => ({
                      ...prev,
                      [track.id]: !prev[track.id],
                    }))
                  }
                  className="px-2.5 py-0.5 rounded-md bg-[#0F4C5C] hover:bg-[#0B3B48] text-xs text-white font-semibold transition-colors cursor-pointer"
                >
                  {isDictationPendingCheck ? '核对' : '隐藏判分'}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  const next = !isDictationCheckMode;
                  setDictationCheckMode(next);
                  setDictationCheckedTracks((prev) => ({ ...prev, [track.id]: false }));
                }}
                title={
                  isDictationCheckMode
                    ? '当前为交卷核对模式（点击切回即时判分）'
                    : '当前为即时判分模式（点击切换为交卷后再核对）'
                }
                className={`px-2 py-0.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer ${
                  isDictationCheckMode
                    ? 'bg-[#E8F1F2] border-[#B9D3D8] text-[#0F4C5C]'
                    : 'bg-white border-[#D6CFC2] hover:bg-[#FAF8F4] text-[#57534E]'
                }`}
              >
                {isDictationCheckMode ? '交卷核对' : '即时判分'}
              </button>

              <button
                onClick={() => setShowAnswerHints((prev) => !prev)}
                className="px-2 py-0.5 rounded-md bg-white border border-[#D6CFC2] hover:bg-[#FBF3E6] text-xs text-[#9A4B16] font-semibold transition-colors cursor-pointer"
              >
                {showAnswerHints ? '隐藏' : '答案'}
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!confirmClearDictation && filledBlanksCount > 0) {
                    setConfirmClearDictation(true);
                    return;
                  }
                  clearTrackDictation(track.id);
                  setDictationCheckedTracks((prev) => ({ ...prev, [track.id]: false }));
                  setConfirmClearDictation(false);
                }}
                onMouseLeave={() => {
                  if (confirmClearDictation) setConfirmClearDictation(false);
                }}
                title="清空本篇听写记录"
                className={`inline-flex items-center gap-1 px-1.5 py-1 rounded-md border text-xs font-semibold transition-colors cursor-pointer ${
                  confirmClearDictation
                    ? 'bg-[#B9382C] border-[#B9382C] text-white'
                    : 'bg-white border-[#D6CFC2] hover:bg-[#FDF1F0] hover:text-[#B9382C] hover:border-[#ECCAC5] text-[#57534E]'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
                {confirmClearDictation && <span>确认清空?</span>}
              </button>
            </div>
          )}

          {onToggleVocab && (
            <button
              onClick={onToggleVocab}
              title={isVocabOpen ? '收起生词抽屉' : '展开生词抽屉'}
              className="hidden lg:flex p-1.5 rounded-lg text-[#57534E] hover:text-[#1C1917] hover:bg-[#EFECE5] border border-[#E5E0D5] bg-white transition-all duration-180 ease-editorial cursor-pointer active:scale-[0.96]"
            >
              {isVocabOpen ? (
                <PanelRightClose className="w-4 h-4" strokeWidth={1.75} />
              ) : (
                <PanelRightOpen className="w-4 h-4" strokeWidth={1.75} />
              )}
            </button>
          )}
        </div>
      </header>

      {/* 点词查音模式开启时的提示条 */}
      {isWordLookupActive && (
        <div className="bg-[#E8F1F2] border-b border-[#B9D3D8] px-5 py-2 flex items-center justify-between text-xs text-[#0B3B48] shrink-0 select-none gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Volume2 className="w-4 h-4 text-[#0F4C5C] shrink-0 animate-pulse" strokeWidth={1.85} />
            <span className="font-medium truncate">
              {lookupNotice ||
                '点词查音已开启：轻触文中任意单词即可播放微软 Katja 标准德语发音；点击句首序号可单独精听该句。'}
            </span>
          </div>
          <button
            onClick={toggleWordLookup}
            className="text-xs font-semibold text-[#0F4C5C] hover:text-[#0B3B48] bg-white border border-[#B9D3D8] px-2.5 py-0.5 rounded-full shrink-0 cursor-pointer"
          >
            退出查词
          </button>
        </div>
      )}

      {/* 句子卡片流：居中阅读栏宽，双层微光边框 + 留足底部悬浮播放器安全区 */}
      <div className="flex-1 overflow-y-auto px-3.5 sm:px-6 md:px-10 py-6 sm:py-8 pb-[calc(11.5rem+env(safe-area-inset-bottom,0px))] md:pb-44">
        <div className="max-w-3xl mx-auto space-y-4">
          {isLoadingDetail && track.segments.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-24 text-[#78716C] gap-3">
              <Loader2 className="w-6 h-6 animate-spin text-[#0F4C5C]" strokeWidth={1.75} />
              <span className="text-sm font-medium">正在加载本篇精听文稿与时间轴…</span>
            </div>
          ) : (
            track.segments.map((seg, idx) => {
              const isStarred = starredSegmentIds.includes(seg.id);
              if (onlyStarred && !isStarred) return null;

              const isActive = idx === player.activeSegmentIndex;
              const isBlind = displayMode === 'blind' && !peekedSegments[seg.id];

              return (
                <div
                  key={seg.id}
                  ref={(el) => {
                    segmentRefs.current[idx] = el;
                  }}
                  onClick={() => player.seekToSegment(idx, true)}
                  className={`group relative rounded-2xl p-5 sm:p-6 md:p-7 cursor-pointer overflow-hidden ${
                    isActive ? 'bezel-card-active' : 'bezel-card'
                  }`}
                >
                  {/* 激活句左侧普鲁士青导轨 */}
                  {isActive && (
                    <div className="absolute left-0 top-4 bottom-4 w-[3.5px] bg-[#0F4C5C] rounded-r-full" />
                  )}

                  <div className="flex items-center justify-between mb-3.5">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          player.playSegment(idx, 'single');
                        }}
                        title={`点击立即精听第 ${idx + 1} 句（播完即停，不改变当前连播设置）`}
                        className={`w-7 h-7 rounded-full text-xs font-semibold tabular-nums flex items-center justify-center transition-all duration-180 ease-editorial cursor-pointer active:scale-[0.94] ${
                          isActive
                            ? 'bg-[#0F4C5C] text-white shadow-[0_2px_8px_rgba(15,76,92,0.3)]'
                            : 'bg-[#EFECE5] text-[#57534E] hover:bg-[#0F4C5C] hover:text-white'
                        }`}
                      >
                        {isActive ? (
                          player.isPlaying ? (
                            <Volume2 className="w-3.5 h-3.5 animate-pulse" strokeWidth={1.9} />
                          ) : (
                            <Play className="w-3.5 h-3.5 fill-current ml-0.5" strokeWidth={1.75} />
                          )
                        ) : (
                          idx + 1
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          player.playSegment(idx, 'single');
                        }}
                        title={`单独精听第 ${idx + 1} 句`}
                        className={`inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full font-semibold whitespace-nowrap shrink-0 transition-all duration-180 ease-editorial cursor-pointer active:scale-[0.96] ${
                          isActive
                            ? 'bg-[#E8F1F2] text-[#0F4C5C] border border-[#B9D3D8]'
                            : 'bg-[#F6F4EF] hover:bg-[#E8F1F2] text-[#57534E] hover:text-[#0F4C5C] border border-[#E5E0D5]'
                        }`}
                      >
                        <Play className="w-2.5 h-2.5 fill-current shrink-0" />
                        <span>播此句</span>
                      </button>

                      {isActive && !player.isShadowingPause && (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap shrink-0 text-[#0F4C5C] bg-[#E8F1F2]/90 px-2.5 py-0.5 rounded-full border border-[#B9D3D8]">
                          <Volume2 className="w-3 h-3 animate-pulse text-[#0F4C5C] shrink-0" strokeWidth={1.9} />
                          <span className="hidden sm:inline">
                            {player.isLoopingSentence
                              ? '单句循环精听中'
                              : isWordLookupActive
                              ? '当前朗读句 · 点词查音中'
                              : player.playbackMode === 'single'
                              ? '单句精听中 · 播完即停'
                              : '连续原声播放中'}
                          </span>
                          <span className="sm:hidden">
                            {player.isLoopingSentence
                              ? '单句循环'
                              : isWordLookupActive
                              ? '点词查音'
                              : player.playbackMode === 'single'
                              ? '单句精听'
                              : '原声朗读'}
                          </span>
                        </span>
                      )}

                      {isActive && player.isShadowingPause && (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#245C46] bg-[#ECF5F0] px-2.5 py-0.5 rounded-full border border-[#C5DFD0]">
                          <Mic className="w-3 h-3 animate-bounce text-[#2E6F56]" strokeWidth={1.9} />
                          <span>请开口跟读复述...</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {displayMode === 'blind' && (
                        <button
                          onClick={(e) => togglePeekSegment(seg.id, e)}
                          className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full bg-[#EFECE5] hover:bg-[#E5E0D5] text-[#44403C] border border-[#D6CFC2] font-medium transition-colors cursor-pointer"
                        >
                          {peekedSegments[seg.id] ? (
                            <>
                              <EyeOff className="w-3 h-3 text-[#57534E]" strokeWidth={1.75} />
                              <span>遮罩</span>
                            </>
                          ) : (
                            <>
                              <Eye className="w-3 h-3 text-[#57534E]" strokeWidth={1.75} />
                              <span>核对</span>
                            </>
                          )}
                        </button>
                      )}

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleStarSegment(seg.id);
                        }}
                        title={isStarred ? '取消难句星标' : '标记为重点难句'}
                        className={`p-1.5 rounded-lg transition-all duration-180 ease-editorial cursor-pointer active:scale-[0.94] ${
                          isStarred
                            ? 'text-[#C85A32] bg-[#FBF3E6] hover:bg-[#F6E6CE]'
                            : 'text-[#A8A29E] hover:text-[#C85A32] hover:bg-[#EFECE5]/70'
                        }`}
                      >
                        <Star
                          className="w-4 h-4"
                          strokeWidth={1.75}
                          fill={isStarred ? 'currentColor' : 'none'}
                        />
                      </button>
                    </div>
                  </div>

                  <div
                    className={`transition-opacity duration-200 ${
                      isBlind ? 'blur-md select-none opacity-45' : ''
                    }`}
                  >
                    {renderGermanSentence(seg, isActive)}

                    {(displayMode === 'bilingual' ||
                      (displayMode === 'blind' && peekedSegments[seg.id]) ||
                      displayMode === 'dictation') && (
                      <p className="mt-3 text-[14px] text-[#57534E] leading-relaxed font-normal">
                        {seg.chinese}
                      </p>
                    )}
                  </div>

                  {isBlind && (
                    <div className="mt-3.5 inline-flex items-center justify-between gap-3 text-xs text-[#9A4B16] bg-[#FBF3E6] px-3.5 py-2 rounded-xl border border-[#EBD2AD] font-medium w-full sm:w-auto">
                      <div className="flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#C85A32] shrink-0" strokeWidth={1.75} />
                        <span>盲听训练中：点击卡片可重新听句</span>
                      </div>
                      <button
                        onClick={(e) => togglePeekSegment(seg.id, e)}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white hover:bg-[#F6E6CE] text-[#9A4B16] border border-[#EBD2AD] font-semibold transition-colors cursor-pointer text-[11px]"
                      >
                        <Eye className="w-3 h-3 text-[#9A4B16]" strokeWidth={1.75} />
                        <span>核对原文</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}

          {onlyStarred && trackStarredCount === 0 && (
            <div className="text-center py-16 text-[#78716C] text-sm">
              本篇暂无星标难句，点击句子右上角星标即可加入难句本。
            </div>
          )}
        </div>
      </div>
    </main>
  );
};
