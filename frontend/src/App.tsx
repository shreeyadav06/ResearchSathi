import React from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { AuthProvider } from "./context/AuthContext";
import { ResearchProvider } from "./context/ResearchContext";
import { ProtectedRoute } from "./components/auth/ProtectedRoute";
import { LandingPage } from "./pages/LandingPage";
import { AuthPage } from "./pages/AuthPage";
import { ProjectSelector } from "./pages/ProjectSelector";
import { OnboardingWizard } from "./pages/OnboardingWizard";
import { AppShell } from "./components/layout/AppShell";
import { SmoothScrollProvider } from "./components/common/SmoothScrollProvider";

const PageTransitionWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <motion.div
    initial={{ opacity: 0, y: 8 }}
    animate={{ opacity: 1, y: 0 }}
    exit={{ opacity: 0, y: -6 }}
    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
    style={{ width: "100%", minHeight: "100%" }}
  >
    {children}
  </motion.div>
);

const AnimatedRoutes: React.FC = () => {
  const location = useLocation();

  return (
    <SmoothScrollProvider>
      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname.startsWith("/workspace") ? "workspace" : location.pathname}>
          {/* Public Landing & Authentication */}
          <Route path="/" element={<PageTransitionWrapper><LandingPage /></PageTransitionWrapper>} />
          <Route path="/login" element={<PageTransitionWrapper><AuthPage initialMode="login" /></PageTransitionWrapper>} />
          <Route path="/signup" element={<PageTransitionWrapper><AuthPage initialMode="signup" /></PageTransitionWrapper>} />

          {/* Protected Scholarly Routes */}
          <Route element={<ProtectedRoute />}>
            <Route path="/onboarding" element={<PageTransitionWrapper><OnboardingWizard /></PageTransitionWrapper>} />
            <Route path="/projects" element={<PageTransitionWrapper><ProjectSelector /></PageTransitionWrapper>} />
            
            {/* Active Workspace by Project ID */}
            <Route
              path="/workspace/:projectId"
              element={
                <ResearchProvider>
                  <AppShell />
                </ResearchProvider>
              }
            />
            {/* Direct /workspace fallback */}
            <Route
              path="/workspace"
              element={
                <ResearchProvider>
                  <AppShell />
                </ResearchProvider>
              }
            />

            {/* Dedicated Academic Workspace Pages */}
            <Route
              path="/split-academic-workspace"
              element={
                <ResearchProvider>
                  <PageTransitionWrapper>
                    <AppShell />
                  </PageTransitionWrapper>
                </ResearchProvider>
              }
            />
            <Route
              path="/active-document-assistant"
              element={
                <ResearchProvider>
                  <PageTransitionWrapper>
                    <AppShell />
                  </PageTransitionWrapper>
                </ResearchProvider>
              }
            />
            <Route
              path="/cross-lingual-model-evaluation"
              element={
                <ResearchProvider>
                  <PageTransitionWrapper>
                    <AppShell />
                  </PageTransitionWrapper>
                </ResearchProvider>
              }
            />
            <Route
              path="/extracted-prisma-tasks"
              element={
                <ResearchProvider>
                  <PageTransitionWrapper>
                    <AppShell />
                  </PageTransitionWrapper>
                </ResearchProvider>
              }
            />
            <Route
              path="/session-history"
              element={
                <ResearchProvider>
                  <PageTransitionWrapper>
                    <AppShell />
                  </PageTransitionWrapper>
                </ResearchProvider>
              }
            />
            <Route
              path="/corpus-search"
              element={
                <ResearchProvider>
                  <PageTransitionWrapper>
                    <AppShell />
                  </PageTransitionWrapper>
                </ResearchProvider>
              }
            />
          </Route>

          {/* 404 Catch-All Redirect */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AnimatePresence>
    </SmoothScrollProvider>
  );
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AnimatedRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
