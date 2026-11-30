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
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-slate-50 text-slate-900 selection:bg-indigo-100 selection:text-indigo-900 font-sans">
      {/* 桌面端顶部模块切换栏 */}
      <header className="hidden lg:flex items-center justify-between px-4 h-11 shrink-0 bg-white border-b border-slate-200">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
          <Headphones className="w-4 h-4 text-indigo-600" />
          <span>HörLabor 德语精听室</span>
        </div>
        <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg" role="navigation" aria-label="主模块切换">
          <button
            type="button"
            data-testid="nav-listening"
            onClick={() => switchView('listening')}
            aria-current={activeView === 'listening' ? 'page' : undefined}
            className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer transition flex items-center gap-1.5 ${
              activeView === 'listening'
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Headphones className="w-3.5 h-3.5" />
            精听训练
          </button>
          <button
            type="button"
            data-testid="nav-nicos-weg"
            onClick={() => switchView('nicos-weg')}
            aria-current={activeView === 'nicos-weg' ? 'page' : undefined}
            className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer transition flex items-center gap-1.5 ${
              activeView === 'nicos-weg'
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            Nicos Weg
          </button>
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
              } ${isSidebarOpen ? 'lg:flex lg:w-88' : 'lg:hidden'} h-full shrink-0`}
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
              } ${isVocabOpen ? 'lg:flex lg:w-80' : 'lg:hidden'} h-full shrink-0`}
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

      {/* 移动端原生 iOS 风格底部导航栏 */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 h-[calc(3.5rem+env(safe-area-inset-bottom,0px))] pb-[env(safe-area-inset-bottom,0px)] bg-white/95 backdrop-blur-md border-t border-slate-200/90 z-40 select-none flex items-center justify-around px-3 shadow-[0_-2px_12px_rgba(15,23,42,0.04)]">
        <button
          onClick={() => {
            switchView('listening');
            setMobilePane('tracks');
          }}
          className={`flex-1 flex flex-col items-center justify-center gap-1 py-1 transition cursor-pointer ${
            activeView === 'listening' && mobilePane === 'tracks'
              ? 'text-indigo-600 font-bold'
              : 'text-slate-400 hover:text-slate-600 font-medium'
          }`}
        >
          <div className="relative">
            <Library className="w-5 h-5" />
            <span className="absolute -top-1 -right-2 bg-slate-100 text-slate-500 text-[9px] font-bold px-1 rounded-full border border-slate-200">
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
          className={`flex-1 flex flex-col items-center justify-center gap-1 py-1 transition cursor-pointer ${
            activeView === 'listening' && mobilePane === 'listen'
              ? 'text-indigo-600 font-bold'
              : 'text-slate-400 hover:text-slate-600 font-medium'
          }`}
        >
          <Headphones className="w-5 h-5" />
          <span className="text-[10px] leading-none">精听</span>
        </button>

        <button
          onClick={() => {
            switchView('listening');
            setMobilePane('vocab');
          }}
          className={`flex-1 flex flex-col items-center justify-center gap-1 py-1 transition cursor-pointer ${
            activeView === 'listening' && mobilePane === 'vocab'
              ? 'text-indigo-600 font-bold'
              : 'text-slate-400 hover:text-slate-600 font-medium'
          }`}
        >
          <div className="relative">
            <BookMarked className="w-5 h-5" />
            {savedVocab.length > 0 && (
              <span className="absolute -top-1 -right-2 bg-amber-500 text-white text-[9px] font-bold px-1 rounded-full">
                {savedVocab.length}
              </span>
            )}
          </div>
          <span className="text-[10px] leading-none">核心词</span>
        </button>

        <button
          data-testid="mobile-nav-nicos-weg"
          onClick={() => switchView('nicos-weg')}
          className={`flex-1 flex flex-col items-center justify-center gap-1 py-1 transition cursor-pointer ${
            activeView === 'nicos-weg'
              ? 'text-indigo-600 font-bold'
              : 'text-slate-400 hover:text-slate-600 font-medium'
          }`}
        >
          <Film className="w-5 h-5" />
          <span className="text-[10px] leading-none">Nicos Weg</span>
        </button>
      </nav>
    </div>
  );
};

export default App;
