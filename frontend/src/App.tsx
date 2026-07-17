import { TopBar } from './components/TopBar';
import { SlideRail } from './components/SlideRail';
import { Canvas } from './components/Canvas';
import { OutlinePanel } from './components/OutlinePanel';
import { DesignKitPanel } from './components/DesignKitPanel';
import './App.css';

export default function App() {
  return (
    <div className="app-shell">
      <TopBar />
      <div className="workspace">
        <SlideRail />
        <main className="stage">
          <Canvas />
        </main>
        <aside className="side">
          <OutlinePanel />
          <DesignKitPanel />
        </aside>
      </div>
    </div>
  );
}
