import Updates from '@/pages/Updates';
import { PlatformAccessProvider } from '@/contexts/PlatformAccessContext';
import {WorldRuntimeProvider,useWorldRuntime} from '@/contexts/WorldRuntimeContext';
import {Map as WorldMapIcon} from 'lucide-react';
import {Link as WorldMapLink} from 'react-router-dom';
import {NotificationsProvider} from '@/contexts/NotificationsContext';
import { InvitationsProvider } from '@/contexts/InvitationsContext';
import { PopupQueueProvider } from '@/contexts/PopupQueueContext';
import { isEmbeddedPhone } from '@/lib/embeddedPhone';
import StateEnterpriseManagement from '@/components/business/StateEnterpriseManagement';
import StockExchange from '@/pages/services/StockExchange';
import NationalHealth from '@/pages/services/NationalHealth';
import CitizenPhone from '@/components/CitizenPhone';
import MyWork from '@/pages/services/MyWork';
import CompanyPage from '@/pages/services/CompanyPage';
import { CitizenNeedsProvider } from '@/contexts/CitizenNeedsContext';
import AdminDevelopmentBanner from '@/components/admin/AdminDevelopmentBanner';
import PresidentialFormationGuide from '@/components/PresidentialFormationGuide';
import ParliamentVotingStartPopup from '@/components/parliament/ParliamentVotingStartPopup';
import CitizenNeedsHUD from '@/components/CitizenNeedsHUD';
import NationalCitizenCommerce from '@/pages/services/NationalCitizenCommerce';
import React from 'react';
import { Routes, Route, useLocation, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { CartProvider } from '@/contexts/CartContext';
import Navbar from '@/components/layout/Navbar';
import Home from '@/pages/Home';
import Login from '@/pages/Login';
import Register from '@/pages/Register';
import AuthCallback from '@/pages/AuthCallback';
import About from '@/pages/About';
import AccountDeletion from '@/pages/AccountDeletion';
import Support from '@/pages/Support';
import Terms from '@/pages/Terms';
import Privacy from '@/pages/Privacy';
import Services from '@/pages/Services';
import Bank from '@/pages/services/Bank';
import Business from '@/pages/services/Business';
import DIC from '@/pages/services/DIC';
import Library from '@/pages/services/Library';
import DigitalArchive from '@/pages/services/DigitalArchive';
import Footer from '@/components/layout/Footer';
import FAQ from '@/pages/FAQ';
import ForgotPassword from '@/pages/ForgotPassword';
import UpdatePassword from '@/pages/UpdatePassword';
import ScrollRestoration from '@/components/ScrollRestoration';
import Community from '@/pages/Community';
import News from '@/pages/News';
import Article from '@/pages/Article';
import Documentation from '@/pages/Documentation';
import ErrorPage from '@/pages/ErrorPage';
import SupportUs from '@/pages/SupportUs';
import Plans from '@/pages/Plans';
import UnderConstruction from '@/pages/UnderConstruction';
import ComingSoon from '@/pages/ComingSoon';
import MaintenanceMode from '@/pages/MaintenanceMode';
import { AnimatePresence } from 'framer-motion';
import Dashboard from '@/pages/Dashboard';
import IntegratedCitizenDashboard from '@/components/dashboard/IntegratedCitizenDashboard';
import Settings from '@/pages/Settings';
import ProtectedRoute from '@/components/ProtectedRoute';
import ServiceProtectedRoute from '@/components/ServiceProtectedRoute';
import AdminDashboardPage from '@/pages/admin/AdminDashboard';
import AdminProtectedRoute from '@/components/admin/AdminProtectedRoute';
import PartyMembershipWelcome from '@/components/parties/PartyMembershipWelcome';
import WelcomeTutorial from '@/components/WelcomeTutorial';
import CitizenOnboardingGate from '@/components/CitizenOnboardingGate';
import CitizenOnboarding from '@/pages/CitizenOnboarding';
import CookieConsent from '@/components/CookieConsent';
import TutorialPage from '@/pages/TutorialPage';
import DonationPage from '@/pages/DonationPage';
import CountryInfo from '@/pages/CountryInfo';
import ParticlesBackground from '@/components/ParticlesBackground';
import BetaAccessWall from '@/pages/BetaAccessWall';
import ScrollToTop from '@/components/ScrollToTop';
import DailyCheckInPopup from '@/components/DailyCheckInPopup';
import BusinessBalancePopup from '@/components/BusinessBalancePopup';
import ElectionOfficeAwardPopup from '@/components/ElectionOfficeAwardPopup';
import SalaryPaymentPopup from '@/components/SalaryPaymentPopup';
import ViceCandidacyDecisionPopup from '@/components/ViceCandidacyDecisionPopup';
import UserActivityTracker from '@/components/UserActivityTracker';
import { InternetSpeedProvider } from '@/contexts/InternetSpeedContext';

import SocialX from '@/pages/services/SocialX';
import XFeed from '@/components/social-x/XFeed';
import XProfile from '@/pages/services/x/Profile';
import XNotifications from '@/pages/services/x/Notifications';
import XMessages from '@/pages/services/x/Messages';
import XSearch from '@/pages/services/x/Search';
import PostDetails from '@/pages/services/x/PostDetails';


// Governance Imports
import Elections from '@/pages/services/Elections';
import PoliticalParties from '@/pages/services/PoliticalParties';
import PartyPage from '@/pages/services/PartyPage';
import Justice from '@/pages/services/Justice';
import Parliament from '@/pages/services/Parliament';
import { useTheme } from '@/contexts/ThemeContext';


// Service Imports
import RoleDashboard from '@/pages/dashboards/RoleDashboard';
import AGIES from '@/pages/services/AGIES';
import ArmedForces from '@/pages/services/ArmedForces';
import ArmedForcesPanel from '@/pages/services/ArmedForcesPanel';
import { AGIESSharedReport } from '@/pages/services/AGIESPanel';
import ServiceAccess from '@/components/ServiceAccess';
import RoleProtectedRoute from '@/components/RoleProtectedRoute';
import ParliamentPanel from '@/pages/services/ParliamentPanel';
import Prison from '@/pages/services/Prison';
import Internet from '@/pages/services/Internet';
import Electricity from '@/pages/services/Electricity';
import Water from '@/pages/services/Water';
import PhoneService from '@/pages/services/PhoneService';
import Rent from '@/pages/services/Rent';
import Maintenance from '@/pages/services/Maintenance';
import Gas from '@/pages/services/Gas';
import Education from '@/pages/services/Education';
import InventoryPage from '@/pages/services/InventoryPage';
import ProductDetails from '@/pages/services/ProductDetails';
import PrisonRouteGuard from '@/components/PrisonRouteGuard';
import { isPrisonSentenceActive } from '@/lib/prison';
import { PARLIAMENT_PANEL_ROLES } from '@/lib/parliament';
import ServiceAvailabilityGate from '@/components/ServiceAvailabilityGate';
import EntrepreneurPortal from '@/pages/services/EntrepreneurPortal';
import CompetitionPortal from '@/features/competitions/CompetitionPortal';
import Economy from '@/pages/services/Economy';
import GlobalSiteAvailabilityGate from '@/components/GlobalSiteAvailabilityGate';
import PwaInstallPrompt from '@/components/PwaInstallPrompt';
import NativeRuntime from '@/components/NativeRuntime';

const MainLayout = ({ children }) => {
  const location = useLocation();
  const { user } = useAuth();
  const enterpriseSector = ({'/services/bank':'Banco Nacional','/services/internet':'Internet','/services/phone':'Telefonia','/services/electricity':'Energia Elétrica','/services/water':'Água','/services/gas':'Gás'})[location.pathname];
  const enterpriseService = ({'/services/national-housing':'national_housing','/services/national-market':'national_market'})[location.pathname];
  const isXPage = location.pathname.startsWith('/services/x');
  const isAuthCallback = location.pathname === '/auth/callback';
  const isCitizenOnboarding = location.pathname === '/registro-cidadania';
  const isLockedPrisonPage =
    isPrisonSentenceActive(user) && location.pathname === '/services/prison';

  if (isEmbeddedPhone()) return <main className="phone-app min-w-0">{(enterpriseSector||enterpriseService)&&<div className="px-4 pt-4"><StateEnterpriseManagement sector={enterpriseSector} serviceKey={enterpriseService}/></div>}<AdminDevelopmentBanner/>{children}</main>;

  if (isAuthCallback || isCitizenOnboarding || isLockedPrisonPage) {
    return <><AdminDevelopmentBanner/>{children}</>;
  }

  return (
    <>
      <Navbar />
      <main className={isXPage ? "pt-20 w-full" : "pt-20"}>
        {(enterpriseSector||enterpriseService)&&<div className="mx-auto max-w-6xl px-4 pt-4"><StateEnterpriseManagement sector={enterpriseSector} serviceKey={enterpriseService}/></div>}
        {children}
      </main>
      {!isXPage && <Footer disableTopSpacing={location.pathname === '/'} />}
      {!isXPage && (
        <div
          aria-hidden="true"
          className="h-[calc(4.75rem+env(safe-area-inset-bottom))] md:hidden"
        />
      )}
      <ScrollToTop><AdminDevelopmentBanner stacked /></ScrollToTop><CitizenNeedsHUD /><CitizenPhone />{user?.onboarding_completed&&<WorldMapLink to="/world-map" aria-label="Abrir Mapa Mundial" title="Mapa Mundial" className="fixed bottom-[9.25rem] left-5 z-40 hidden h-12 w-12 items-center justify-center rounded-full border-4 border-background bg-indigo-700 text-white shadow-lg focus-visible:ring-2 focus-visible:ring-ring md:flex"><WorldMapIcon className="h-6 w-6"/></WorldMapLink>}
    </>
  );
};

const ManagedServiceRoute = ({ serviceKey, children }) => (
  <ServiceProtectedRoute>
    <ServiceAvailabilityGate serviceKey={serviceKey}>
      {children}
    </ServiceAvailabilityGate>
  </ServiceProtectedRoute>
);

function App() {
  const location = useLocation();
  const { theme } = useTheme();
  const isAuthCallback = location.pathname === '/auth/callback';

  return (
    <WorldRuntimeProvider><AuthProvider><PlatformAccessProvider>
      <AppShell location={location} theme={theme} isAuthCallback={isAuthCallback} />
    </PlatformAccessProvider></AuthProvider></WorldRuntimeProvider>
  );
}

const WorldMap=React.lazy(()=>import('@/pages/WorldMap'));

const AppShell = ({ location, theme, isAuthCallback }) => {
  const runtime = useWorldRuntime();
  const { user } = useAuth();
  const rolePool = Array.isArray(user?.effective_roles)
    ? user.effective_roles
    : [user?.role].filter(Boolean);
  const isAdmin = user?.is_platform_admin || rolePool.includes('Admin') || user?.role === 'Admin';
  const isCitizenOnboarding = location.pathname === '/registro-cidadania';
  const onboardingRequired = Boolean(user && user.onboarding_completed === false);
  // Keep existing carts until the first actual world reset; publishing the
  // reset machinery alone must not discard the current player's cart.
  const citizenScope = user ? `${user.id}:${user.citizen_id || 'pending'}${runtime?.enforce_generation ? `:${runtime.generation_id}` : ''}` : 'visitor';
  const routeTransitionKey = location.pathname.startsWith('/services/x')
    ? '/services/x'
    : location.pathname.startsWith('/admin-dashboard')
      ? '/admin-dashboard'
      : location.pathname;

  return (
    <NotificationsProvider key={citizenScope}><CitizenNeedsProvider key={citizenScope}><PopupQueueProvider key={citizenScope}><InvitationsProvider><CartProvider key={citizenScope} storageKey={`govrp_cart:${citizenScope}`}>
    <GlobalSiteAvailabilityGate pathname={location.pathname} isAdmin={isAdmin}>
      <div className={`${theme} min-h-screen bg-background text-foreground custom-scrollbar`}>
        <NativeRuntime />
        {!isAuthCallback && <ParticlesBackground />}
        <div className="relative z-10">
          <PrisonRouteGuard>
            <InternetSpeedProvider>
            <CitizenOnboardingGate>
            <MainLayout>
              <ScrollRestoration />
              {!isAuthCallback && !isCitizenOnboarding && user?.onboarding_completed && <><WelcomeTutorial /><PartyMembershipWelcome /></>}
              <AnimatePresence mode="wait">
                <Routes location={location} key={routeTransitionKey}>
                <Route path="/" element={<Home />} />
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/auth/callback" element={<AuthCallback />} />
                <Route path="/registro-cidadania" element={<ProtectedRoute><CitizenOnboarding /></ProtectedRoute>} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/update-password" element={<UpdatePassword />} />
                <Route path="/about" element={<About />} />
                <Route path="/world-map" element={<ServiceProtectedRoute><React.Suspense fallback={<p className="p-6" role="status">Carregando mapa…</p>}><WorldMap/></React.Suspense></ServiceProtectedRoute>}/>
                <Route path="/country-info" element={<CountryInfo />} />
                <Route path="/contact" element={<Navigate to="/support" replace />} />
                <Route path="/account-deletion" element={<AccountDeletion />} />
                <Route path="/support" element={<Support />} />
                <Route path="/terms" element={<Terms />} />
                <Route path="/privacy" element={<Privacy />} />
                <Route path="/faq" element={<FAQ />} />
                <Route path="/donation" element={<DonationPage />} />
                <Route path="/support-us" element={<SupportUs />} />
                <Route path="/planos" element={<Plans />} />
                <Route path="/community" element={<Community />} />
                <Route path="/news" element={<ServiceProtectedRoute><News /></ServiceProtectedRoute>} />
                <Route path="/news/:articleId" element={<ServiceProtectedRoute><Article /></ServiceProtectedRoute>} />
                <Route path="/docs" element={<Documentation />} />
                <Route path="/tutorial" element={<TutorialPage />} />
                <Route path="/under-construction" element={<UnderConstruction />} />
                <Route path="/coming-soon" element={<ComingSoon />} />
                <Route path="/updates" element={<Updates/>} />
                <Route path="/maintenance" element={<MaintenanceMode />} />
                <Route path="/beta-access" element={<BetaAccessWall />} />

                <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
                <Route path="/dashboard/citizen" element={<ProtectedRoute><IntegratedCitizenDashboard /></ProtectedRoute>} />
                <Route path="/role-dashboard" element={<ProtectedRoute><RoleDashboard /></ProtectedRoute>} />
                <Route path="/dashboard/president" element={<RoleProtectedRoute roles={['Presidente', 'Admin']}><RoleDashboard forcedRole="Presidente" /></RoleProtectedRoute>} />
                <Route path="/dashboard/bank-management" element={<RoleProtectedRoute roles={['Presidente do Banco Nacional', 'Admin']}><RoleDashboard forcedRole="Presidente do Banco Nacional" /></RoleProtectedRoute>} />
                <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />

                <Route path="/services" element={<ServiceProtectedRoute><Services /></ServiceProtectedRoute>} />
                <Route path="/services/justice" element={<ManagedServiceRoute serviceKey="/services/justice"><Justice /></ManagedServiceRoute>} />
                <Route path="/services/national-market" element={<ManagedServiceRoute serviceKey="/services/national-market"><NationalCitizenCommerce /></ManagedServiceRoute>} />
                <Route path="/services/national-housing" element={<ManagedServiceRoute serviceKey="/services/national-housing"><NationalCitizenCommerce housing /></ManagedServiceRoute>} />
                <Route path="/services/bank" element={<ManagedServiceRoute serviceKey="/services/bank"><Bank /></ManagedServiceRoute>} />
                <Route path="/services/business" element={<ManagedServiceRoute serviceKey="/services/business"><Business /></ManagedServiceRoute>} />
                <Route path="/services/business/product/:productId" element={<ManagedServiceRoute serviceKey="/services/business"><ProductDetails /></ManagedServiceRoute>} />
                <Route path="/services/stock-exchange" element={<ManagedServiceRoute serviceKey="/services/stock-exchange"><StockExchange /></ManagedServiceRoute>} />
                <Route path="/services/health" element={<ManagedServiceRoute serviceKey="/services/health"><NationalHealth /></ManagedServiceRoute>} />
                <Route path="/services/my-work" element={<ManagedServiceRoute serviceKey="/services/my-work"><MyWork /></ManagedServiceRoute>} /><Route path="/services/companies/:id" element={<ProtectedRoute><CompanyPage /></ProtectedRoute>} /><Route path="/services/inventory" element={<ProtectedRoute><Navigate to="/dashboard/citizen?tab=inventory" replace /></ProtectedRoute>} />
                <Route path="/services/dic" element={<ManagedServiceRoute serviceKey="/services/dic"><DIC /></ManagedServiceRoute>} />
                <Route path="/services/prison" element={<ManagedServiceRoute serviceKey="/services/prison"><Prison /></ManagedServiceRoute>} />
                <Route path="/services/entrepreneur-portal" element={<ManagedServiceRoute serviceKey="/services/entrepreneur-portal"><EntrepreneurPortal /></ManagedServiceRoute>} />
                <Route path="/services/public-competitions" element={<ManagedServiceRoute serviceKey="/services/public-competitions"><CompetitionPortal /></ManagedServiceRoute>} />
                <Route path="/services/public-competitions/:id" element={<ManagedServiceRoute serviceKey="/services/public-competitions"><CompetitionPortal /></ManagedServiceRoute>} />
                <Route path="/services/economy" element={<ManagedServiceRoute serviceKey="/services/economy"><Economy /></ManagedServiceRoute>} />

                <Route path="/services/x" element={<ManagedServiceRoute serviceKey="/services/x"><SocialX /></ManagedServiceRoute>}>
                    <Route index element={<Navigate to="feed" replace />} />
                    <Route path="feed" element={<XFeed />} />
                    <Route path="post/:postId" element={<PostDetails />} />
                    <Route path="notifications" element={<XNotifications />} />
                    <Route path="messages" element={<XMessages />} />
                    <Route path="messages/:conversationId" element={<XMessages />} />
                    <Route path="search" element={<XSearch />} />
                    <Route path="profile/:handle" element={<XProfile />} />
                </Route>

                <Route path="/services/elections" element={<ManagedServiceRoute serviceKey="/services/elections"><Elections /></ManagedServiceRoute>} />

                <Route path="/services/political-parties" element={<ManagedServiceRoute serviceKey="/services/political-parties"><PoliticalParties /></ManagedServiceRoute>} />
                <Route path="/services/political-parties/:partyId" element={<ManagedServiceRoute serviceKey="/services/political-parties"><PartyPage /></ManagedServiceRoute>} />

                <Route path="/services/parliament" element={<ManagedServiceRoute serviceKey="/services/parliament"><ServiceAccess requiredRoles={PARLIAMENT_PANEL_ROLES} citizenPath="/services/parliament/citizen" panelPath="/services/parliament/panel" /></ManagedServiceRoute>} />
                <Route path="/services/parliament/citizen" element={<ManagedServiceRoute serviceKey="/services/parliament"><Parliament /></ManagedServiceRoute>} />
                <Route path="/services/parliament/panel" element={<ManagedServiceRoute serviceKey="/services/parliament"><RoleProtectedRoute roles={PARLIAMENT_PANEL_ROLES}><ParliamentPanel /></RoleProtectedRoute></ManagedServiceRoute>} />

                <Route path="/services/penal-system/*" element={<Navigate to="/services/justice" replace />} />
                <Route path="/services/police/*" element={<Navigate to="/services/justice" replace />} />

                <Route path="/services/agies" element={<ManagedServiceRoute serviceKey="/services/agies"><AGIES /></ManagedServiceRoute>} />
                <Route path="/services/agies/reports/:reportId" element={<ManagedServiceRoute serviceKey="/services/agies"><AGIESSharedReport /></ManagedServiceRoute>} />
                <Route path="/services/agies/citizen" element={<ManagedServiceRoute serviceKey="/services/agies"><AGIES /></ManagedServiceRoute>} />
                <Route path="/services/agies/panel" element={<ManagedServiceRoute serviceKey="/services/agies"><AGIES /></ManagedServiceRoute>} />

                <Route path="/services/armed-forces" element={<ManagedServiceRoute serviceKey="/services/armed-forces"><ServiceAccess requiredRoles={['Militar', 'Admin']} citizenPath="/services/armed-forces/citizen" panelPath="/services/armed-forces/panel" /></ManagedServiceRoute>} />
                <Route path="/services/armed-forces/citizen" element={<ManagedServiceRoute serviceKey="/services/armed-forces"><ArmedForces /></ManagedServiceRoute>} />
                <Route path="/services/armed-forces/panel" element={<ManagedServiceRoute serviceKey="/services/armed-forces"><RoleProtectedRoute roles={['Militar', 'Admin']}><ArmedForcesPanel /></RoleProtectedRoute></ManagedServiceRoute>} />

                <Route path="/services/library" element={<ManagedServiceRoute serviceKey="/services/library"><Library /></ManagedServiceRoute>} />
                <Route path="/services/digital-archive" element={<ManagedServiceRoute serviceKey="/services/digital-archive"><DigitalArchive /></ManagedServiceRoute>} />

                <Route path="/services/internet" element={<ManagedServiceRoute serviceKey="/services/internet"><Internet /></ManagedServiceRoute>} />
                <Route path="/services/electricity" element={<ManagedServiceRoute serviceKey="/services/electricity"><Electricity /></ManagedServiceRoute>} />
                <Route path="/services/water" element={<ManagedServiceRoute serviceKey="/services/water"><Water /></ManagedServiceRoute>} />
                <Route path="/services/phone" element={<ManagedServiceRoute serviceKey="/services/phone"><PhoneService /></ManagedServiceRoute>} />
                <Route path="/services/rent" element={<ManagedServiceRoute serviceKey="/services/rent"><Rent /></ManagedServiceRoute>} />
                <Route path="/services/maintenance" element={<ManagedServiceRoute serviceKey="/services/maintenance"><Maintenance /></ManagedServiceRoute>} />
                <Route path="/services/gas" element={<ManagedServiceRoute serviceKey="/services/gas"><Gas /></ManagedServiceRoute>} />
                <Route path="/services/education" element={<ManagedServiceRoute serviceKey="/services/education"><Education /></ManagedServiceRoute>} />

                <Route path="/admin-dashboard" element={<AdminProtectedRoute><AdminDashboardPage /></AdminProtectedRoute>} />
                <Route path="/admin-dashboard/:tab" element={<AdminProtectedRoute><AdminDashboardPage /></AdminProtectedRoute>} />

                <Route path="*" element={<ErrorPage />} />
                </Routes>
              </AnimatePresence>
            </MainLayout>
            </CitizenOnboardingGate>
            </InternetSpeedProvider>
          </PrisonRouteGuard>
          {!user?.is_admin_preview && !isEmbeddedPhone() && !isAuthCallback && !isCitizenOnboarding && !onboardingRequired && <UserActivityTracker />}
          {!isAuthCallback && <CookieConsent />}
          {!user?.is_admin_preview && !isEmbeddedPhone() && !isAuthCallback && !isCitizenOnboarding && !onboardingRequired && <PwaInstallPrompt />}
          {!user?.is_admin_preview && !isEmbeddedPhone() && !isAuthCallback && !isCitizenOnboarding && !onboardingRequired && <DailyCheckInPopup />}
          {!user?.is_admin_preview && !isEmbeddedPhone() && !isAuthCallback && !isCitizenOnboarding && !onboardingRequired && <SalaryPaymentPopup />}
          {!user?.is_admin_preview && !isEmbeddedPhone() && !isAuthCallback && !isCitizenOnboarding && !onboardingRequired && <BusinessBalancePopup />}
          {!user?.is_admin_preview && !isEmbeddedPhone() && !isAuthCallback && !isCitizenOnboarding && !onboardingRequired && <ViceCandidacyDecisionPopup />}
          {!user?.is_admin_preview && !isEmbeddedPhone() && !isAuthCallback && !isCitizenOnboarding && !onboardingRequired && <><ElectionOfficeAwardPopup /><PresidentialFormationGuide /><ParliamentVotingStartPopup /></>}
        </div>
      </div>
    </GlobalSiteAvailabilityGate>
    </CartProvider></InvitationsProvider></PopupQueueProvider></CitizenNeedsProvider></NotificationsProvider>
  );
};

export default App;
