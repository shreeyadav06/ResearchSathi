import React from "react";
import { ResearchProvider } from "./context/ResearchContext";
import { AppShell } from "./components/layout/AppShell";

export const App: React.FC = () => {
  return (
    <ResearchProvider>
      <AppShell />
    </ResearchProvider>
  );
};

export default App;
