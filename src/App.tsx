import React, { useEffect } from 'react';
import { ApiKeyModal } from './components/ApiKeyModal';
import { LeftControlDock } from './components/LeftControlDock';
import { OdysseyTourBanner } from './components/OdysseyTourBanner';
import { RightIntelligenceDeck } from './components/RightIntelligenceDeck';
import { SequenceTrackDock } from './components/SequenceTrackDock';
import { TopCommandBar } from './components/TopCommandBar';
import { Viewport3D } from './components/Viewport3D';
import { DEFAULT_MISSION_ID } from './data/missions';
import { useOdysseyStore } from './store/useOdysseyStore';

export const App: React.FC = () => {
  const loadMission = useOdysseyStore((s) => s.loadMission);

  useEffect(() => {
    loadMission(DEFAULT_MISSION_ID);
  }, [loadMission]);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#030712] text-slate-100">
      <Viewport3D />
      <TopCommandBar />
      <LeftControlDock />
      <RightIntelligenceDeck />
      <OdysseyTourBanner />
      <SequenceTrackDock />
      <ApiKeyModal />
    </main>
  );
};

export default App;
