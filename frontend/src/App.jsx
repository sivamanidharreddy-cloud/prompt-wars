import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import Layout from "./components/Layout";
import LandingPage from "./pages/LandingPage";
import AuthPage from "./pages/AuthPage";
import DashboardPage from "./pages/DashboardPage";
import DiscoveryCenterPage from "./pages/DiscoveryCenterPage";
import ReportLostPage from "./pages/ReportLostPage";
import ReportFoundPage from "./pages/ReportFoundPage";
import MatchesPage from "./pages/MatchesPage";
import DetectiveChatPage from "./pages/DetectiveChatPage";
import VerificationPage from "./pages/VerificationPage";
import RecoveryTrackingPage from "./pages/RecoveryTrackingPage";
import NotificationsPage from "./pages/NotificationsPage";
import AITestingLabPage from "./pages/AITestingLabPage";
import ProfilePage from "./pages/ProfilePage";
import AdminDashboardPage from "./pages/AdminDashboardPage";

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/dashboard" element={<Layout><DashboardPage /></Layout>} />
          <Route path="/discovery" element={<Layout><DiscoveryCenterPage /></Layout>} />
          <Route path="/report-lost" element={<Layout><ReportLostPage /></Layout>} />
          <Route path="/report-found" element={<Layout><ReportFoundPage /></Layout>} />
          <Route path="/matches" element={<Layout><MatchesPage /></Layout>} />
          <Route path="/detective" element={<Layout><DetectiveChatPage /></Layout>} />
          <Route path="/verification" element={<Layout><VerificationPage /></Layout>} />
          <Route path="/recovery" element={<Layout><RecoveryTrackingPage /></Layout>} />
          <Route path="/notifications" element={<Layout><NotificationsPage /></Layout>} />
          <Route path="/ai-lab" element={<Layout><AITestingLabPage /></Layout>} />
          <Route path="/profile" element={<Layout><ProfilePage /></Layout>} />
          <Route path="/admin" element={<Layout><AdminDashboardPage /></Layout>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
