import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { Library } from './pages/Library';
import { NewReleases } from './pages/NewReleases';
import { useEffect } from 'react';
import { useGameStore } from './stores/gameStore';

export default function App() {
  const bindPlaytimeEvents = useGameStore((state) => state.bindPlaytimeEvents);
  const view = useGameStore((state) => state.view);

  useEffect(() => {
    return bindPlaytimeEvents();
  }, [bindPlaytimeEvents]);

  return (
    <div className="app-shell h-screen w-screen flex bg-base-950 text-slate-100 overflow-hidden">
      <Sidebar />
      <div className="relative z-10 flex-1 flex flex-col min-w-0">
        {view === 'releases' ? (
          <NewReleases />
        ) : (
          <>
            <TopBar />
            <Library />
          </>
        )}
      </div>
    </div>
  );
}
