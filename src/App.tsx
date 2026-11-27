import React, { useState } from 'react';
import { SidebarLayout } from './components/layout/SidebarLayout';
import { RushwiseProvider, useRushwise } from './context/RushwiseContext';
import { DataExplorerPage } from './pages/DataExplorerPage';
import { DemandForecastPage } from './pages/DemandForecastPage';
import { KitchenPlannerPage } from './pages/KitchenPlannerPage';
import { LandingPage } from './pages/LandingPage';
import { MenuIntelligencePage } from './pages/MenuIntelligencePage';
import { OverviewPage } from './pages/OverviewPage';
import { RiskAlertsPage } from './pages/RiskAlertsPage';
import { SimulationLabPage } from './pages/SimulationLabPage';
import { PageId } from './types/rushwise';

const RushwiseRouter: React.FC = () => {
  const { activePage, setActivePage, loading, error, dataset } = useRushwise();
  const [showLanding, setShowLanding] = useState(true);

  if (loading && !dataset) {
    return (
      <div className="min-h-screen texture-espresso text-[#F5EFE6] flex items-center justify-center">
        <div className="bg-[#1B100A] border border-[#4D3424] rounded-sm px-7 py-6 text-center space-y-2 shadow-lg">
          <div className="w-6 h-6 border-2 border-[#DFC2A0] border-t-transparent rounded-full animate-spin mx-auto" />
          <div className="font-editorial text-base font-bold text-[#FFFFFF]">
            Preparing RUSHWISE Kitchen Ledger...
          </div>
          <div className="text-xs text-[#C8A682]">Loading bundled CSV datasets & portable RF models</div>
        </div>
      </div>
    );
  }

  if (error && !dataset) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] text-[#1E130D] flex items-center justify-center p-4">
        <div className="texture-paper border border-[#7A2E1D] rounded-sm p-6 max-w-md text-center space-y-2">
          <div className="font-editorial text-base font-bold text-[#7A2E1D]">Dataset Initialization Error</div>
          <p className="text-xs text-[#4E3728]">{error}</p>
        </div>
      </div>
    );
  }

  if (showLanding) {
    return (
      <LandingPage
        onEnterApp={(targetPage?: PageId) => {
          if (targetPage) setActivePage(targetPage);
          setShowLanding(false);
        }}
      />
    );
  }

  return (
    <SidebarLayout onGoCover={() => setShowLanding(true)}>
      {activePage === 'overview' && <OverviewPage />}
      {activePage === 'forecast' && <DemandForecastPage />}
      {activePage === 'menu' && <MenuIntelligencePage />}
      {activePage === 'kitchen' && <KitchenPlannerPage />}
      {activePage === 'risks' && <RiskAlertsPage />}
      {activePage === 'simulation' && <SimulationLabPage />}
      {activePage === 'data' && <DataExplorerPage />}
    </SidebarLayout>
  );
};

export function App() {
  return (
    <RushwiseProvider>
      <RushwiseRouter />
    </RushwiseProvider>
  );
}

export default App;
