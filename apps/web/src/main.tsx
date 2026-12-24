import { lazy, StrictMode, Suspense, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { AuthProvider, PublicOnly, RequireAuth, useAuth } from "./auth/auth";
import { AuthLayout, PageTransition } from "./auth/AuthLayout";
import { ForgotPage, LoginPage, ResetPage, SignupPage, VerifyPage } from "./auth/pages";
import { ErrorBoundary } from "./components/error-boundary";
import "./globals.css";

const App = lazy(() => import("./App").then((m) => ({ default: m.App })));
const LandingPage = lazy(() => import("./LandingPage").then((m) => ({ default: m.LandingPage })));
const AccountLayout = lazy(() => import("./account/pages").then((m) => ({ default: m.AccountLayout })));
const ProfilePage = lazy(() => import("./account/pages").then((m) => ({ default: m.ProfilePage })));
const SettingsPage = lazy(() => import("./account/pages").then((m) => ({ default: m.SettingsPage })));

function LoadingDot() {
  return (
    <div className="grid h-full place-items-center bg-background">
      <span className="wordmark-dot animate-pulse" aria-label="Loading" />
    </div>
  );
}

function Home() {
  const { status } = useAuth();
  if (status === "loading") return <LoadingDot />;
  if (status === "signed-in") return <Navigate to="/app" replace />;
  return (
    <Suspense fallback={<LoadingDot />}>
      <PageTransition>
        <LandingPage />
      </PageTransition>
    </Suspense>
  );
}

function Auth({ children, publicOnly = true }: { children: ReactNode; publicOnly?: boolean }) {
  const page = (
    <PageTransition>
      <AuthLayout>{children}</AuthLayout>
    </PageTransition>
  );
  return publicOnly ? <PublicOnly>{page}</PublicOnly> : page;
}

function Account({ children }: { children: ReactNode }) {
  return (
    <RequireAuth>
      <Suspense fallback={<LoadingDot />}>
        <PageTransition>
          <AccountLayout>{children}</AccountLayout>
        </PageTransition>
      </Suspense>
    </RequireAuth>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("missing #root");
createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Auth><LoginPage /></Auth>} />
            <Route path="/signup" element={<Auth><SignupPage /></Auth>} />
            <Route path="/forgot" element={<Auth><ForgotPage /></Auth>} />
            <Route path="/reset" element={<Auth publicOnly={false}><ResetPage /></Auth>} />
            <Route path="/verify" element={<Auth publicOnly={false}><VerifyPage /></Auth>} />
            <Route
              path="/app"
              element={
                <RequireAuth>
                  <Suspense fallback={<LoadingDot />}>
                    <PageTransition>
                      <App />
                    </PageTransition>
                  </Suspense>
                </RequireAuth>
              }
            />
            <Route path="/profile" element={<Account><ProfilePage /></Account>} />
            <Route path="/settings" element={<Account><SettingsPage /></Account>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
);
