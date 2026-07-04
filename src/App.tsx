import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { Library } from './pages/Library';

export default function App() {
  return (
    <div className="app-shell h-screen w-screen flex bg-base-950 text-slate-100 overflow-hidden">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />
      <Sidebar />
      <div className="relative z-10 flex-1 flex flex-col min-w-0">
        <TopBar />
        <Library />
      </div>
    </div>
  );
}
