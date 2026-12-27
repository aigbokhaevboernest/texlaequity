import { lazy, Suspense } from "react";
import { MotionConfig } from "framer-motion";
import PublicLayout from "./components/PublicLayout";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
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
const Referrals = lazy(() => import("./pages/dashboard/Referrals"));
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

        {/* Dashboard (DashboardLayout redirects guests to /login) */}
        <Route path="/dashboard" element={<DashboardLayout><Overview /></DashboardLayout>} />
        <Route path="/dashboard/deposit" element={<DashboardLayout><Deposit /></DashboardLayout>} />
        <Route path="/dashboard/buy-crypto" element={<DashboardLayout><BuyCrypto /></DashboardLayout>} />
        <Route path="/dashboard/withdraw" element={<DashboardLayout><Withdraw /></DashboardLayout>} />
        <Route path="/dashboard/transactions" element={<DashboardLayout><Transactions /></DashboardLayout>} />
        <Route path="/dashboard/copy-experts" element={<DashboardLayout><CopyExperts /></DashboardLayout>} />
        <Route path="/dashboard/plans" element={<DashboardLayout><Plans /></DashboardLayout>} />
        <Route path="/dashboard/kyc" element={<DashboardLayout><Kyc /></DashboardLayout>} />
        <Route path="/dashboard/cars" element={<DashboardLayout><Cars /></DashboardLayout>} />
        <Route path="/dashboard/referrals" element={<DashboardLayout><Referrals /></DashboardLayout>} />
        <Route path="/dashboard/help" element={<DashboardLayout><Help /></DashboardLayout>} />
        <Route path="/dashboard/settings" element={<DashboardLayout><DashSettings /></DashboardLayout>} />
        <Route path="/dashboard/connect-wallet" element={<DashboardLayout><ConnectWallet /></DashboardLayout>} />
        <Route path="/dashboard/tesla-stock" element={<DashboardLayout><TeslaStock /></DashboardLayout>} />
        <Route path="/dashboard/cybercab" element={<DashboardLayout><Cybercab /></DashboardLayout>} />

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
