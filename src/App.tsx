import { lazy, Suspense } from "react";
import { MotionConfig } from "framer-motion";
import PublicLayout from "./components/PublicLayout";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Outlet, Route, Routes, useLocation } from "react-router-dom";
const TeslaStock = lazy(() => import("./pages/dashboard/TeslaStock"));
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Index from "./pages/Index.tsx";
const NotFound = lazy(() => import("./pages/NotFound"));
import Login from "./pages/Login.tsx";
import Signup from "./pages/Signup.tsx";
const VerifyEmail = lazy(() => import("./pages/VerifyEmail"));
const Inventory = lazy(() => import("./pages/Inventory"));
const FaqPage = lazy(() => import("./pages/Faq"));
const Terms = lazy(() => import("./pages/Terms"));
const Policies = lazy(() => import("./pages/Policies"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
import DashboardLayout from "./components/dashboard/DashboardLayout";
import Overview from "./pages/dashboard/Overview";
const Deposit = lazy(() => import("./pages/dashboard/Deposit"));
const BuyCrypto = lazy(() => import("./pages/dashboard/BuyCrypto"));
const Withdraw = lazy(() => import("./pages/dashboard/Withdraw"));
const Transactions = lazy(() => import("./pages/dashboard/Transactions"));
const CopyExperts = lazy(() => import("./pages/dashboard/CopyExperts"));
const Plans = lazy(() => import("./pages/dashboard/Plans"));
const Kyc = lazy(() => import("./pages/dashboard/Kyc"));
const Cars = lazy(() => import("./pages/dashboard/Cars"));
const Help = lazy(() => import("./pages/dashboard/Help"));
const DashSettings = lazy(() => import("./pages/dashboard/Settings"));
import { AuthProvider, useAuth } from "./hooks/useAuth";
import { useAutoLogout } from "./hooks/useAutoLogout";
import { ProfileProvider } from "./contexts/ProfileContext";
const ConnectWallet = lazy(() => import("./pages/dashboard/ConnectWallet"));
import ErrorBoundary from "./components/ErrorBoundary";
import PageTransition from "./components/PageTransition";
import SplashScreen from "./components/SplashScreen";
import ThemeBridge from "./components/ThemeBridge";
import LanguageSwitcher from "./components/LanguageSwitcher";
const Cybercab = lazy(() => import("./pages/dashboard/Cybercab"));
import GuestOnly from "./components/GuestOnly";
const ExploreProduct = lazy(() => import("./pages/ExploreProduct"));
const ExploreAll = lazy(() => import("./pages/ExploreAll"));

const queryClient = new QueryClient();

/**
 * Single, app-wide idle-logout controller. Mounted once (not per dashboard
 * page) so route changes never remount it or reset the idle clock.
 */
const AutoLogoutBridge = () => {
  const { user, loading } = useAuth();
  useAutoLogout(!!user, loading);
  return null;
};

const DashboardShell = () => (
  <DashboardLayout>
    <Suspense fallback={<div className="min-h-[60vh]" />}>
      <Outlet />
    </Suspense>
  </DashboardLayout>
);

const AppRoutes = () => {
  const location = useLocation();

  return (
    <PageTransition>
      <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <Routes location={location}>
        {/* Public pages: logged-in users are redirected to /dashboard (replace) */}
        <Route element={<GuestOnly />}>
          <Route element={<PublicLayout />}>
            <Route path="/" element={<Index />} />
            <Route path="/inventory" element={<Inventory />} />
            <Route path="/faq" element={<FaqPage />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/policies" element={<Policies />} />
          </Route>
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
        </Route>

        {/* Must stay OUTSIDE GuestOnly: a password-recovery link creates a
            session, and guarding it would bounce the user to /dashboard
            before they can set a new password. */}
        <Route path="/reset-password" element={<ResetPassword />} />

        {/* Needs a logged-in user, so it must stay OUTSIDE GuestOnly. */}
        <Route path="/verify-email" element={<VerifyEmail />} />

        {/* Explore all products. Outside GuestOnly so logged-in users can open it,
            inside PublicLayout for the site header/footer. */}
        <Route element={<PublicLayout />}>
          <Route path="/explore" element={<ExploreAll />} />
        </Route>

        {/* Dashboard: ONE persistent layout, so the header and logo never remount
            (and never flicker) when moving between dashboard pages. DashboardLayout
            redirects guests to /login. */}
        <Route element={<DashboardShell />}>
          <Route path="/dashboard" element={<Overview />} />
          <Route path="/dashboard/deposit" element={<Deposit />} />
          <Route path="/dashboard/buy-crypto" element={<BuyCrypto />} />
          <Route path="/dashboard/withdraw" element={<Withdraw />} />
          <Route path="/dashboard/transactions" element={<Transactions />} />
          <Route path="/dashboard/copy-experts" element={<CopyExperts />} />
          <Route path="/dashboard/plans" element={<Plans />} />
          <Route path="/dashboard/kyc" element={<Kyc />} />
          <Route path="/dashboard/cars" element={<Cars />} />
          <Route path="/dashboard/help" element={<Help />} />
          <Route path="/dashboard/settings" element={<DashSettings />} />
          <Route path="/dashboard/connect-wallet" element={<ConnectWallet />} />
          <Route path="/dashboard/tesla-stock" element={<TeslaStock />} />
          <Route path="/dashboard/cybercab" element={<Cybercab />} />
        </Route>

        {/* Product detail page. Kept outside GuestOnly so logged-in users can open it. */}
        <Route path="/explore/:id" element={<ExploreProduct />} />

        <Route path="*" element={<NotFound />} />
      </Routes>
      </Suspense>
    </PageTransition>
  );
};

const App = () => (
  <SplashScreen>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <MotionConfig reducedMotion="user">
        <BrowserRouter>
          <AuthProvider>
            <ProfileProvider>
              <ErrorBoundary>
                <AutoLogoutBridge />
                <ThemeBridge />
                <AppRoutes />
                {/* Mounted once here (not per-page) so it persists — floating,
                    bottom-left — across every route instead of just Login/Signup. */}
                <LanguageSwitcher />
              </ErrorBoundary>
            </ProfileProvider>
          </AuthProvider>
        </BrowserRouter>
        </MotionConfig>
      </TooltipProvider>
    </QueryClientProvider>
  </SplashScreen>
);

export default App;
