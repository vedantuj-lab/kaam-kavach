import { Routes, Route, Navigate } from "react-router-dom";
import { Show } from "@clerk/react";
import ClerkAuthProvider from "@/components/auth/ClerkAuthProvider";
import TokenBridge from "@/components/auth/TokenBridge";
import AppShell from "@/components/AppShell";
import { Toaster } from "@/components/ui/sonner";
import { I18nProvider } from "@/lib/i18n";
import { WorkspaceProvider } from "@/lib/workspace";
import Landing from "@/pages/Landing";
import AuthPage from "@/pages/AuthPage";
import Dashboard from "@/pages/Dashboard";
import Documents from "@/pages/Documents";
import Ledger from "@/pages/Ledger";
import Reconciliation from "@/pages/Reconciliation";
import Analytics from "@/pages/Analytics";
import Passport from "@/pages/Passport";
import Assistant from "@/pages/Assistant";
import Profile from "@/pages/Profile";
import Privacy from "@/pages/Privacy";
import Verify from "@/pages/Verify";

function Protected() {
  return (
    <>
      <Show when="signed-in"><AppShell /></Show>
      <Show when="signed-out"><Navigate to="/sign-in" replace /></Show>
    </>
  );
}

// One <Route> per page in src/pages; BrowserRouter already wraps this in main.tsx.
export default function App() {
  return (
    <I18nProvider>
      <WorkspaceProvider>
        <ClerkAuthProvider>
          <TokenBridge>
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route path="/sign-in/*" element={<AuthPage mode="sign-in" />} />
              <Route path="/sign-up/*" element={<AuthPage mode="sign-up" />} />
              <Route path="/verify/:pid" element={<Verify />} />
              <Route path="/app" element={<Protected />}>
                <Route index element={<Dashboard />} />
                <Route path="documents" element={<Documents />} />
                <Route path="ledger" element={<Ledger />} />
                <Route path="reconciliation" element={<Reconciliation />} />
                <Route path="analytics" element={<Analytics />} />
                <Route path="passport" element={<Passport />} />
                <Route path="assistant" element={<Assistant />} />
                <Route path="profile" element={<Profile />} />
                <Route path="privacy" element={<Privacy />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </TokenBridge>
        </ClerkAuthProvider>
        <Toaster richColors />
      </WorkspaceProvider>
    </I18nProvider>
  );
}
