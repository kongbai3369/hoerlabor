import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Library, Headphones, BookMarked, Film } from 'lucide-react';
import { mergeAllTracks, useListeningStore } from './store/useListeningStore';
import { useAudioPlayer } from './hooks/useAudioPlayer';
import { Sidebar } from './components/Sidebar';
import { TranscriptView } from './components/TranscriptView';
import { VocabPanel } from './components/VocabPanel';
import { PlayerBar } from './components/PlayerBar';
import { NicosWegPage } from './components/nicos-weg/NicosWegPage';

type AppView = 'listening' | 'nicos-weg';

function getViewFromHash(): AppView {
  if (typeof window !== 'undefined' && window.location.hash.startsWith('#/nicos-weg')) {
    return 'nicos-weg';
  }
  return 'listening';
}

export const App: React.FC = () => {
  const {
    currentTrackId,
    customTracks,
    remoteCatalog,
    loadedTrackDetails,
    loadingTrackId,
    savedVocab,
    loadRemoteCatalog,
    ensureTrackDetail,
  } = useListeningStore();
  const [activeView, setActiveView] = useState<AppView>(getViewFromHash);
  const [mobilePane, setMobilePane] = useState<'tracks' | 'listen' | 'vocab'>('listen');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isVocabOpen, setIsVocabOpen] = useState(true);

  useEffect(() => {
    const onHashChange = () => setActiveView(getViewFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    void loadRemoteCatalog();
  }, [loadRemoteCatalog]);

  const allTracks = useMemo(
    () => mergeAllTracks(customTracks, remoteCatalog, loadedTrackDetails),
    [customTracks, remoteCatalog, loadedTrackDetails]
  );

  const currentTrack = useMemo(() => {
    return allTracks.find((t) => t.id === currentTrackId) || allTracks[0];
  }, [allTracks, currentTrackId]);

  useEffect(() => {
    if (currentTrack?.id) {
      void ensureTrackDetail(currentTrack.id);
    }
  }, [currentTrack?.id, ensureTrackDetail]);

  const player = useAudioPlayer(currentTrack);

  const switchView = useCallback(
    (nextView: AppView) => {
      if (nextView === 'nicos-weg') {
        player.pause();
        if (window.location.hash !== '#/nicos-weg') {
          window.location.hash = '#/nicos-weg';
        }
      } else if (window.location.hash.startsWith('#/nicos-weg')) {
        window.location.hash = '#/';
      }
      setActiveView(nextView);
    },
    [player]
  );

  useEffect(() => {
    if (activeView !== 'listening') return;
    const handleKeyDown = (e: KeyboardEvent) => {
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
        player.togglePlay();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        player.prevSegment();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        player.nextSegment();
      } else if (e.code === 'KeyL') {
        e.preventDefault();
        player.toggleLoopSentence();
      } else {
        const digitMatch = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
        if (digitMatch) {
          const idx = Number(digitMatch[1]) - 1;
          if (idx < currentTrack.segments.length) {
            e.preventDefault();
            player.playSegment(idx, 'single');
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeView, currentTrack.segments.length, player]);

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col paper-canvas text-[#1C1917] selection:bg-[#E8F1F2] selection:text-[#0F4C5C] font-sans">
      {/* 桌面端顶部模块切换栏 · 居中悬浮胶囊 (Fluid Island) */}
      <header className="hidden lg:grid grid-cols-3 items-center px-5 h-13 shrink-0 bg-[#FAF8F4]/92 backdrop-blur-md border-b border-[#E5E0D5]/90 z-30">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-[#0F4C5C] text-[#FAF8F4] flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_2px_6px_rgba(15,76,92,0.25)]">
            <Headphones className="w-3.5 h-3.5" strokeWidth={1.9} />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-editorial text-[16px] font-semibold text-[#1C1917] tracking-tight">
              HörLabor
            </span>
            <span className="text-[11px] font-medium text-[#78716C] tracking-wide">
              德语精听室
            </span>
          </div>
        </div>

        <div className="flex justify-center">
          <div
            className="inline-flex items-center gap-1 bg-[#EFECE5] p-1 rounded-full border border-[#E5E0D5] shadow-[inset_0_1px_2px_rgba(28,25,23,0.05)]"
            role="navigation"
            aria-label="主模块切换"
          >
            <button
              type="button"
              data-testid="nav-listening"
              onClick={() => switchView('listening')}
              aria-current={activeView === 'listening' ? 'page' : undefined}
              className={`px-3.5 py-1 rounded-full text-xs font-semibold cursor-pointer transition-all duration-200 ease-editorial flex items-center gap-1.5 active:scale-[0.97] ${
                activeView === 'listening'
                  ? 'bg-white text-[#0F4C5C] shadow-[0_1px_3px_rgba(28,25,23,0.09),0_0_0_1px_rgba(28,25,23,0.04)]'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              <Headphones className="w-3.5 h-3.5" strokeWidth={1.75} />
              精听训练
            </button>
            <button
              type="button"
              data-testid="nav-nicos-weg"
              onClick={() => switchView('nicos-weg')}
              aria-current={activeView === 'nicos-weg' ? 'page' : undefined}
              className={`px-3.5 py-1 rounded-full text-xs font-semibold cursor-pointer transition-all duration-200 ease-editorial flex items-center gap-1.5 active:scale-[0.97] ${
                activeView === 'nicos-weg'
                  ? 'bg-white text-[#0F4C5C] shadow-[0_1px_3px_rgba(28,25,23,0.09),0_0_0_1px_rgba(28,25,23,0.04)]'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              <Film className="w-3.5 h-3.5" strokeWidth={1.75} />
              Nicos Weg
            </button>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 text-[11px] text-[#78716C] tabular-nums">
          <span className="px-2.5 py-1 rounded-full bg-[#EFECE5]/80 border border-[#E5E0D5]/80 font-medium text-[#57534E]">
            CEFR A1–C1 · TestDaF
          </span>
        </div>
      </header>

      {activeView === 'nicos-weg' ? (
        <NicosWegPage />
      ) : (
        <>
          {/* 主体三栏：桌面端支持切换侧栏展开折叠，移动端按标签切换 */}
          <div className="flex-1 flex overflow-hidden relative">
            <div
              className={`${
                mobilePane === 'tracks' ? 'flex w-full' : 'hidden'
              } ${isSidebarOpen ? 'lg:flex lg:w-72 xl:w-84' : 'lg:hidden'} h-full shrink-0`}
            >
              <Sidebar onSelectTrack={() => setMobilePane('listen')} />
            </div>

            <div
              className={`${
                mobilePane === 'listen' ? 'flex flex-1' : 'hidden'
              } lg:flex lg:flex-1 h-full min-w-0`}
            >
              <TranscriptView
                key={currentTrack.id}
                track={currentTrack}
                player={player}
                isLoadingDetail={loadingTrackId === currentTrack.id}
                isSidebarOpen={isSidebarOpen}
                onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
                isVocabOpen={isVocabOpen}
                onToggleVocab={() => setIsVocabOpen((prev) => !prev)}
              />
            </div>

            <div
              className={`${
                mobilePane === 'vocab' ? 'flex w-full' : 'hidden'
              } ${isVocabOpen ? 'lg:flex lg:w-72 xl:w-80' : 'lg:hidden'} h-full shrink-0`}
            >
              <VocabPanel
                track={currentTrack}
                activeSegmentIndex={player.activeSegmentIndex}
              />
            </div>
          </div>

          {/* 底部播放条：桌面端为居中悬浮胶囊，移动端为 56px 迷你条 */}
          <PlayerBar track={currentTrack} player={player} />
        </>
      )}

      {/* 移动端原生风格底部导航栏 */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 h-[calc(3.5rem+env(safe-area-inset-bottom,0px))] pb-[env(safe-area-inset-bottom,0px)] bg-[#FAF8F4]/95 backdrop-blur-md border-t border-[#E5E0D5] z-40 select-none flex items-center justify-around px-3 shadow-[0_-4px_16px_rgba(28,25,23,0.05)]">
        <button
          onClick={() => {
            switchView('listening');
            setMobilePane('tracks');
          }}
          className={`flex-1 flex flex-col items-center justify-center gap-1 py-1 transition-colors duration-180 ease-editorial cursor-pointer active:scale-[0.96] ${
            activeView === 'listening' && mobilePane === 'tracks'
              ? 'text-[#0F4C5C] font-semibold'
              : 'text-[#78716C] hover:text-[#1C1917] font-medium'
          }`}
        >
          <div className="relative">
            <Library className="w-5 h-5" strokeWidth={1.75} />
            <span className="absolute -top-1 -right-2.5 bg-[#EFECE5] text-[#57534E] text-[9px] font-semibold tabular-nums px-1 rounded-full border border-[#D6CFC2]">
              {allTracks.length}
            </span>
          </div>
          <span className="text-[10px] leading-none">曲库</span>
        </button>

        <button
          data-testid="mobile-nav-listening"
          onClick={() => {
            switchView('listening');
            setMobilePane('listen');
          }}
          className={`flex-1 flex flex-col items-center justify-center gap-1 py-1 transition-colors duration-180 ease-editorial cursor-pointer active:scale-[0.96] ${
            activeView === 'listening' && mobilePane === 'listen'
              ? 'text-[#0F4C5C] font-semibold'
              : 'text-[#78716C] hover:text-[#1C1917] font-medium'
          }`}
        >
          <Headphones className="w-5 h-5" strokeWidth={1.75} />
          <span className="text-[10px] leading-none">精听</span>
        </button>

        <button
          onClick={() => {
            switchView('listening');
            setMobilePane('vocab');
          }}
          className={`flex-1 flex flex-col items-center justify-center gap-1 py-1 transition-colors duration-180 ease-editorial cursor-pointer active:scale-[0.96] ${
            activeView === 'listening' && mobilePane === 'vocab'
              ? 'text-[#0F4C5C] font-semibold'
              : 'text-[#78716C] hover:text-[#1C1917] font-medium'
          }`}
        >
          <div className="relative">
            <BookMarked className="w-5 h-5" strokeWidth={1.75} />
            {savedVocab.length > 0 && (
              <span className="absolute -top-1 -right-2 bg-[#C85A32] text-white text-[9px] font-semibold tabular-nums px-1 rounded-full">
                {savedVocab.length}
              </span>
            )}
          </div>
          <span className="text-[10px] leading-none">核心词</span>
        </button>

        <button
          data-testid="mobile-nav-nicos-weg"
          onClick={() => switchView('nicos-weg')}
          className={`flex-1 flex flex-col items-center justify-center gap-1 py-1 transition-colors duration-180 ease-editorial cursor-pointer active:scale-[0.96] ${
            activeView === 'nicos-weg'
              ? 'text-[#0F4C5C] font-semibold'
              : 'text-[#78716C] hover:text-[#1C1917] font-medium'
          }`}
        >
          <Film className="w-5 h-5" strokeWidth={1.75} />
          <span className="text-[10px] leading-none">Nicos Weg</span>
        </button>
      </nav>
    </div>
  );
};

export default App;
