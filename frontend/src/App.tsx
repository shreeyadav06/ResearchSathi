import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { ResearchProvider } from "./context/ResearchContext";
import { ProtectedRoute } from "./components/auth/ProtectedRoute";
import { LandingPage } from "./pages/LandingPage";
import { AuthPage } from "./pages/AuthPage";
import { ProjectSelector } from "./pages/ProjectSelector";
import { OnboardingWizard } from "./pages/OnboardingWizard";
import { AppShell } from "./components/layout/AppShell";

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Landing & Authentication */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<AuthPage initialMode="login" />} />
          <Route path="/signup" element={<AuthPage initialMode="signup" />} />

          {/* Protected Scholarly Routes */}
          <Route element={<ProtectedRoute />}>
            <Route path="/onboarding" element={<OnboardingWizard />} />
            <Route path="/projects" element={<ProjectSelector />} />
            <Route
              path="/workspace/:projectId"
              element={
                <ResearchProvider>
                  <AppShell />
                </ResearchProvider>
              }
            />
            {/* Backward compatibility for direct /workspace path */}
            <Route
              path="/workspace"
              element={
                <ResearchProvider>
                  <AppShell />
                </ResearchProvider>
              }
            />
          </Route>

          {/* 404 Catch-All Redirect */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
