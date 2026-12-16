import React, { useEffect } from 'react';
import { ApiKeyModal } from './components/ApiKeyModal';
import { LeftControlDock } from './components/LeftControlDock';
import { MolecularAtlasModal } from './components/MolecularAtlasModal';
import { OdysseyTourBanner } from './components/OdysseyTourBanner';
import { RightIntelligenceDeck } from './components/RightIntelligenceDeck';
import { SequenceTrackDock } from './components/SequenceTrackDock';
import { TopCommandBar } from './components/TopCommandBar';
import { Viewport3D } from './components/Viewport3D';
import { useOdysseyStore } from './store/useOdysseyStore';

export const App: React.FC = () => {
  const bootFromUrlOrDefault = useOdysseyStore((s) => s.bootFromUrlOrDefault);

  useEffect(() => {
    bootFromUrlOrDefault();
  }, [bootFromUrlOrDefault]);

  // Responsive narrow-viewport auto-collapse so split-screen tabs always keep a generous 3D viewport
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1150px)');
    const handleViewportChange = (e: MediaQueryListEvent | MediaQueryList) => {
      if (e.matches) {
        useOdysseyStore.getState().setLeftDockCollapsed(true);
      }
    };
    handleViewportChange(mq);
    mq.addEventListener('change', handleViewportChange);
    return () => mq.removeEventListener('change', handleViewportChange);
  }, []);

  // Global scientist keyboard shortcuts (ignored when typing inside inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const s = useOdysseyStore.getState();
      switch (e.key) {
        case 'a':
        case 'A':
          s.setAtlasOpen(!s.isAtlasOpen);
          break;
        case 'l':
        case 'L':
          s.focusBoundLigand();
          break;
        case 's':
        case 'S':
          s.toggleSuperposition();
          break;
        case 'r':
        case 'R':
          s.resetCameraView();
          break;
        case 'm':
        case 'M':
          s.toggleMeasureMode();
          break;
        case 'd':
        case 'D':
          s.setThermalDisorder(!s.thermalDisorder);
          break;
        case 'b':
        case 'B':
          s.setShow3DLabels(!s.show3DLabels);
          break;
        case 'v':
        case 'V':
          s.setShowVariantMarkers(!s.showVariantMarkers);
          break;
        case ' ':
          e.preventDefault();
          s.setAutoRotate(!s.autoRotate);
          break;
        case '?':
          s.setShortcutsOpen(!s.isShortcutsOpen);
          break;
        case 'Escape':
          if (s.isAtlasOpen) s.setAtlasOpen(false);
          if (s.isShortcutsOpen) s.setShortcutsOpen(false);
          if (s.isApiKeyModalOpen) s.setApiKeyModalOpen(false);
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#030712] text-slate-100">
      <Viewport3D />
      <TopCommandBar />
      <LeftControlDock />
      <RightIntelligenceDeck />
      <OdysseyTourBanner />
      <SequenceTrackDock />
      <MolecularAtlasModal />
      <ApiKeyModal />
    </main>
  );
};

export default App;
