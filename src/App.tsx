import React, { lazy, Suspense, useState, useEffect, useRef } from 'react';
import { canGoBackInApp, ensureAppNavigationRoot, getAppNavigationDepth, getAppNavigationSnapshotValue, isAppNavigationState, markCurrentAppNavigation, pushAppNavigation, pushAppNavigationSnapshot, goBackInApp, replaceAppNavigationRoute } from './utils/appNavigationHistory';
import { AlertOctagon, ArrowRight, CheckCircle2 } from 'lucide-react';
import { CatalogueProvider, useCatalogue } from './context/CatalogueContext';
import { ThemeProvider } from './theme/ThemeProvider';
import { CustomerAuthProvider, useCustomerAuth } from './context/CustomerAuthContext';
import { WishlistProvider } from './context/WishlistContext';
import { DocumentViewerProvider } from './context/DocumentViewerContext';
import { Header } from './components/Header';
import { PageDesignEditorHost } from './components/PageDesignEditorHost';
import { Footer } from './components/Footer';
import { WhatsAppFloatingButton } from './components/WhatsAppFloatingButton';
import { CustomOrderFloatingModal } from './components/CustomOrderFloatingModal';
import { BackgroundActionNotice } from './components/BackgroundActionNotice';
import { MobileBottomNav } from './components/MobileBottomNav';
import { EnquiryModal } from './components/EnquiryModal';
import { ProductGalleryModal } from './components/ProductGalleryModal';
import { WishlistDrawer } from './components/WishlistDrawer';
import { OfflineIndicator } from './components/OfflineIndicator';
import { LOGIN_SUCCESS_MESSAGE } from './utils/authMessages';
import { useGlobalModalScrollLock } from './hooks/useGlobalModalScrollLock';
import { useGlobalModalHistoryBack } from './hooks/useGlobalModalHistoryBack';
import { PullToRefresh } from './components/PullToRefresh';
import { StartupExperience } from './components/StartupExperience';
import { registerBackgroundRefresh } from './utils/appDataRefresh';
import { SelectPopupHandler } from './components/common/SelectPopupHandler';
import { openNotificationTarget } from './utils/notificationNavigation';

// Public & Catalogue Pages
import { HomePage } from './pages/HomePage';
import { ProductsPage } from './pages/ProductsPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { CategoriesPage } from './pages/CategoriesPage';
import { AboutPage } from './pages/AboutPage';
import { ContactPage } from './pages/ContactPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { TermsPage } from './pages/TermsPage';

// CRM & Auth Pages
import { AuthPortal } from './components/auth/AuthPortal';
import { StaffProfileSettingsSection } from './components/dashboard/StaffProfileSettingsSection';

import { AdminLayout } from './pages/admin/AdminLayout';

const CustomerDashboardPage = lazy(() => import('./pages/CustomerDashboardPage').then(module => ({ default: module.CustomerDashboardPage })));
const SalesRepDashboardPage = lazy(() => import('./pages/SalesRepDashboardPage').then(module => ({ default: module.SalesRepDashboardPage })));
const AccountingDashboardPage = lazy(() => import('./pages/AccountingDashboardPage').then(module => ({ default: module.AccountingDashboardPage })));
const MountingPcbPartyDashboardPage = lazy(() => import('./pages/MountingPcbPartyDashboardPage').then(module => ({ default: module.MountingPcbPartyDashboardPage })));
const FactoryManagerDashboardPage = lazy(() => import('./pages/FactoryManagerDashboardPage').then(module => ({ default: module.FactoryManagerDashboardPage })));
const StoreKeeperDashboardPage = lazy(() => import('./pages/StoreKeeperDashboardPage').then(module => ({ default: module.StoreKeeperDashboardPage })));
const ProductionManagerDashboardPage = lazy(() => import('./pages/ProductionManagerDashboardPage').then(module => ({ default: module.ProductionManagerDashboardPage })));
const CrmManagementTab = lazy(() => import('./components/admin/CrmManagementTab').then(module => ({ default: module.CrmManagementTab })));
const AdminOrderRequestsTab = lazy(() => import('./components/admin/AdminOrderRequestsTab').then(module => ({ default: module.AdminOrderRequestsTab })));
const AdminMemberManagementTab = lazy(() => import('./components/admin/AdminMemberManagementTab').then(module => ({ default: module.AdminMemberManagementTab })));
const AdminHistoryCleanerTab = lazy(() => import('./components/admin/AdminHistoryCleanerTab').then(module => ({ default: module.AdminHistoryCleanerTab })));
const OrderDetailHistoryPage = lazy(() => import('./pages/OrderDetailHistoryPage').then(module => ({ default: module.OrderDetailHistoryPage })));
const UniversalOrderSearchPage = lazy(() => import('./pages/UniversalOrderSearchPage').then(module => ({ default: module.UniversalOrderSearchPage })));
const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage').then(module => ({ default: module.AdminDashboardPage })));
const AdminProductsPage = lazy(() => import('./pages/admin/AdminProductsPage').then(module => ({ default: module.AdminProductsPage })));
const AdminCategoriesPage = lazy(() => import('./pages/admin/AdminCategoriesPage').then(module => ({ default: module.AdminCategoriesPage })));
const AdminEnquiriesPage = lazy(() => import('./pages/admin/AdminEnquiriesPage').then(module => ({ default: module.AdminEnquiriesPage })));
const AdminSettingsPage = lazy(() => import('./pages/admin/AdminSettingsPage').then(module => ({ default: module.AdminSettingsPage })));
const AdminItemSuggestionTaxSettingsPage = lazy(() => import('./pages/admin/AdminItemSuggestionTaxSettingsPage').then(module => ({ default: module.AdminItemSuggestionTaxSettingsPage })));
const AdminLightingSimulatorTab = lazy(() => import('./pages/admin/AdminLightingSimulatorTab').then(module => ({ default: module.AdminLightingSimulatorTab })));
const CatalogueStudio = lazy(() => import('./components/admin/CatalogueStudio').then(module => ({ default: module.CatalogueStudio })));

// Resolve hash routes before the first React paint. Otherwise a refresh starts
// with the public homepage and only switches to the dashboard after useEffect,
// briefly exposing the live catalogue to authenticated staff.
function getInitialViewFromHash(): string {
  if (typeof window === 'undefined') return 'home';

  const hash = window.location.hash.replace(/^#/, '').trim();
  if (!hash) return 'home';
  if (hash.startsWith('notification/')) {
    const dashboard = hash.slice('notification/'.length).split('?')[0];
    if (dashboard === 'customer-dashboard') return 'customer-dashboard';
    if (dashboard === 'rep-dashboard') return 'rep-dashboard';
    if (dashboard === 'sales-head-dashboard') return 'sales-head-dashboard';
    if (dashboard === 'factory-manager') return 'factory-manager';
    if (dashboard === 'store-keeper') return 'store-keeper';
    if (dashboard === 'production-manager') return 'production-manager';
    if (dashboard === 'accounting-dashboard') return 'accounting-dashboard';
    if (dashboard === 'mounting-pcb-party-dashboard') return 'mounting-pcb-party-dashboard';
    if (dashboard === 'admin') return 'admin-panel';
  }
  if (hash.startsWith('order-detail/')) return 'order-detail';
  if (hash.startsWith('product/')) return 'product-detail';

  const hashRoutes: Record<string, string> = {
    home: 'home',
    products: 'products',
    categories: 'categories',
    about: 'about',
    contact: 'contact',
    privacy: 'privacy',
    terms: 'home',
    admin: 'admin-panel',
    auth: 'auth',
    login: 'auth',
    register: 'auth',
    'customer-dashboard': 'customer-dashboard',
    account: 'customer-dashboard',
    'sales-head-dashboard': 'sales-head-dashboard',
    'rep-dashboard': 'rep-dashboard',
    'seller-crm': 'rep-dashboard',
    'factory-manager': 'factory-manager',
    'factory-dashboard': 'factory-manager',
    factory: 'factory-manager',
    'store-keeper': 'store-keeper',
    'production-manager': 'production-manager',
    'accounting-dashboard': 'accounting-dashboard',
    'mounting-pcb-party-dashboard': 'mounting-pcb-party-dashboard',
    accounting: 'accounting-dashboard',
    'order-search': 'order-search',
    'search-orders': 'order-search',
  };

  return hashRoutes[hash] || 'home';
}

const LIVE_SITE_ROUTE_STORAGE_KEY = 'hoc_live_site_return_route_v1';
const ORDER_DETAIL_RETURN_STORAGE_KEY = 'hoc_order_detail_return_scroll_v1';
const LIVE_SITE_ROUTE_VIEWS = new Set(['home', 'products', 'categories', 'about', 'contact', 'privacy', 'terms', 'product-detail']);
const DASHBOARD_ROUTE_VIEWS = new Set([
  'admin-panel', 'customer-dashboard', 'sales-head-dashboard', 'rep-dashboard',
  'accounting-dashboard', 'mounting-pcb-party-dashboard', 'factory-manager', 'store-keeper', 'production-manager', 'factory-dashboard'
]);

function readSavedLiveSiteRoute(): { view: string; slug?: string; scrollY: number } | null {
  if (typeof window === 'undefined') return null;
  try {
    const saved = JSON.parse(sessionStorage.getItem(LIVE_SITE_ROUTE_STORAGE_KEY) || 'null');
    if (!saved || !LIVE_SITE_ROUTE_VIEWS.has(saved.view) || !Number.isFinite(saved.savedAt)) return null;
    if (Date.now() - saved.savedAt > 12 * 60 * 60 * 1000) return null;
    return { view: saved.view, slug: typeof saved.slug === 'string' ? saved.slug : undefined, scrollY: Number.isFinite(saved.scrollY) ? Math.max(0, saved.scrollY) : 0 };
  } catch {
    return null;
  }
}

function saveLiveSiteRoute(view: string, slug?: string): void {
  if (typeof window === 'undefined' || !LIVE_SITE_ROUTE_VIEWS.has(view)) return;
  try {
    sessionStorage.setItem(LIVE_SITE_ROUTE_STORAGE_KEY, JSON.stringify({ view, slug, scrollY: window.scrollY, savedAt: Date.now() }));
  } catch {
    // Navigation should still work when browser storage is unavailable.
  }
}

function CatalogueAppContent() {
  useGlobalModalScrollLock();
  useGlobalModalHistoryBack();
  const { 
    products, 
    settings, 
    settingsLoaded,
    startupDataReady,
    isAdminAuthenticated, 
    adminUser,
    setActiveCategoryFilter,
    activeGalleryProduct,
    activeGalleryIndex,
    closeGallery
  } = useCatalogue();

  const { 
    currentUser, 
    currentRep, 
    memberUser,
    memberRole,
    role, 
    isAuthenticated, 
    isCustomerAuthenticated,
    isRepAuthenticated,
    isMemberAuthenticated,
    isLoading: isAuthLoading,
    isAuthModalOpen,
    openAuthModal,
    closeAuthModal,
    authModalInitialTab
  } = useCustomerAuth();

  const [currentView, setCurrentView] = useState<string>(getInitialViewFromHash);
  const [activeProductSlug, setActiveProductSlug] = useState<string>('');
  const [activeOrderId, setActiveOrderId] = useState<string>('');
  const [adminDashboardPreview, setAdminDashboardPreview] = useState<{ view: string; identity: any; identityKind: 'member' | 'customer' | null } | null>(null);
  const [adminActiveTab, setAdminActiveTab] = useState<string>(() => getAppNavigationSnapshotValue('hocAdminTab', 'dashboard', ['dashboard', 'members', 'order_requests', 'accounting_hub', 'factory_production_pipeline', 'production_manager_pipeline', 'store_keeper_pipeline', 'crm', 'order_search', 'history_cleaner', 'products', 'categories', 'enquiries', 'settings', 'item_suggestions', 'lighting_simulator', 'catalogue_studio', 'profile_settings', 'design_studio'] as const));
  const isMainAdmin = Boolean(isAdminAuthenticated && ['SUPER_ADMIN', 'MAIN_ADMIN', 'ADMIN'].includes(String(adminUser?.role || '').toUpperCase()));
  useEffect(() => {
    const rawKey = currentView === 'admin-panel' ? `admin-${adminActiveTab}` : currentView;
    const pageKey = rawKey.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 100);
    const startupRoute = adminDashboardPreview?.identityKind === 'customer' ? 'customer-dashboard' : currentView;
    document.documentElement.dataset.hocCurrentView = startupRoute;
    document.documentElement.dataset.pageDesignKey = pageKey || 'home';
    window.dispatchEvent(new CustomEvent('hoc:page-design-key', { detail: pageKey || 'home' }));
  }, [currentView, adminActiveTab, adminDashboardPreview]);
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const navigationDepthRef = useRef(0);
  const isPopstateRef = useRef(false);

  useEffect(() => {
    if (!settingsLoaded || !startupDataReady || isAuthLoading) return;
    document.documentElement.dataset.hocAppReady = 'true';
    window.dispatchEvent(new Event('hoc-app-ready'));
  }, [settingsLoaded, startupDataReady, isAuthLoading]);

  useEffect(() => {
    navigationDepthRef.current = ensureAppNavigationRoot(currentView);
    const state = window.history.state;
    if (currentView === 'admin-panel' && isAppNavigationState(state) && typeof state.hocAdminTab !== 'string') {
      window.history.replaceState({ ...state, hocAdminTab: adminActiveTab }, '', window.location.href);
    }
  }, [currentView, adminActiveTab]);

  // Restore the dashboard scroll position after closing an order history page.
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(ORDER_DETAIL_RETURN_STORAGE_KEY) || 'null');
      if (!saved || saved.view !== currentView || currentView === 'order-detail' || !Number.isFinite(saved.savedAt)) return;
      if (Date.now() - saved.savedAt > 30 * 60 * 1000) {
        sessionStorage.removeItem(ORDER_DETAIL_RETURN_STORAGE_KEY);
        return;
      }
      sessionStorage.removeItem(ORDER_DETAIL_RETURN_STORAGE_KEY);
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          window.scrollTo({ top: Math.max(0, Number(saved.scrollY) || 0), behavior: 'auto' });
          const adminMain = document.querySelector<HTMLElement>('#admin-layout > main');
          if (adminMain && Number.isFinite(saved.adminScrollTop)) {
            adminMain.scrollTop = Math.max(0, Number(saved.adminScrollTop) || 0);
          }
          const opMain = document.querySelector<HTMLElement>('#operational-dashboard-layout > main');
          if (opMain && Number.isFinite(saved.opScrollTop)) {
            opMain.scrollTop = Math.max(0, Number(saved.opScrollTop) || 0);
          }
        });
      });
    } catch {
      sessionStorage.removeItem(ORDER_DETAIL_RETURN_STORAGE_KEY);
    }
  }, [currentView]);

  // Desktop gets an in-app Back control. Mobile uses the browser/device Back gesture.
  useEffect(() => {
    if (currentView === 'home' || currentView === 'order-detail') return;
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', 'Go back one page');
    button.setAttribute('data-theme-floating-back', 'true');
    button.title = 'Go back one page';
    button.className = 'fixed left-[17rem] top-3 z-[80] hidden md:inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold shadow-md backdrop-blur disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer';
    button.innerHTML = '<span aria-hidden="true">←</span><span>Back</span>';
    const sync = () => { button.disabled = !canGoBackInApp(); };
    const onClick = () => { goBackInApp(); };
    button.addEventListener('click', onClick);
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);
    window.addEventListener('hoc-app-navigation-change', sync);
    document.body.appendChild(button);
    sync();
    return () => {
      button.removeEventListener('click', onClick);
      window.removeEventListener('popstate', sync);
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('hoc-app-navigation-change', sync);
      button.remove();
    };
  }, [currentView]);

  // Parse URL hash on mount and listen for browser/device Back navigation
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace('#', '').trim();

      if (hash.startsWith('notification/')) {
        const dashboard = hash.slice('notification/'.length).split('?')[0];
        const viewByDashboard: Record<string, string> = {
          'customer-dashboard': 'customer-dashboard',
          'rep-dashboard': 'rep-dashboard',
          'sales-head-dashboard': 'sales-head-dashboard',
          'factory-manager': 'factory-manager',
          'store-keeper': 'store-keeper',
          'production-manager': 'production-manager',
          'accounting-dashboard': 'accounting-dashboard',
          'mounting-pcb-party-dashboard': 'mounting-pcb-party-dashboard',
          admin: 'admin-panel'
        };
        const targetView = viewByDashboard[dashboard];
        if (targetView) {
          if (dashboard === 'admin') {
            const params = new URLSearchParams(hash.split('?')[1] || '');
            const category = params.get('category');
            setAdminActiveTab(params.has('orderId') ? 'crm' : category === 'inquiries' ? 'enquiries' : 'dashboard');
          }
          setCurrentView(targetView);
          return;
        }
      }
      
      // If logged in as operational staff, prevent landing on live public website
      if (isMemberAuthenticated && memberUser) {
        if (memberRole === 'FACTORY_MANAGER') {
          if (!hash || hash === 'home' || hash === 'products' || hash === 'categories' || hash === 'about' || hash === 'contact' || hash === 'privacy' || hash === 'terms') {
            setCurrentView('factory-manager');
            return;
          }
        } else if (memberRole === 'STORE_KEEPER_WAREHOUSE') {
          if (!hash || hash === 'home' || hash === 'products' || hash === 'categories' || hash === 'about' || hash === 'contact' || hash === 'privacy' || hash === 'terms') {
            setCurrentView('store-keeper');
            return;
          }
        } else if (memberRole === 'PRODUCTION_TEAM') {
          if (!hash || hash === 'home' || hash === 'products' || hash === 'categories' || hash === 'about' || hash === 'contact' || hash === 'privacy' || hash === 'terms') {
            setCurrentView('production-manager');
            return;
          }
        } else if (memberRole === 'ACCOUNTING') {
          if (!hash || hash === 'home' || hash === 'products' || hash === 'categories' || hash === 'about' || hash === 'contact' || hash === 'privacy' || hash === 'terms') {
            setCurrentView('accounting-dashboard');
            return;
          }
        } else if (memberRole === 'PCB_JOB_WORK_PARTY') {
          if (!hash || hash === 'home' || hash === 'products' || hash === 'categories' || hash === 'about' || hash === 'contact' || hash === 'privacy' || hash === 'terms') {
            setCurrentView('mounting-pcb-party-dashboard');
            return;
          }
        }
      }

      if (!hash) {
        setCurrentView('home');
        return;
      }

      if (hash.startsWith('order-detail/')) {
        const rawOrderId = hash.replace('order-detail/', '');
        let oid = rawOrderId;
        try { oid = decodeURIComponent(rawOrderId); } catch { /* Preserve legacy malformed hashes. */ }
        setActiveOrderId(oid);
        setCurrentView('order-detail');
      } else if (hash.startsWith('product/')) {
        const slug = hash.replace('product/', '');
        setActiveProductSlug(slug);
        setCurrentView('product-detail');
      } else if (hash === 'products') {
        setCurrentView('products');
      } else if (hash === 'categories') {
        setCurrentView('categories');
      } else if (hash === 'about') {
        setCurrentView('about');
      } else if (hash === 'contact') {
        setCurrentView('contact');
      } else if (hash === 'privacy') {
        setCurrentView('privacy');
      } else if (hash === 'admin') {
        const storedAdminToken = localStorage.getItem('hoc_admin_token');
        const storedAdminUser = localStorage.getItem('hoc_admin_user');
        const isAuthed = isAdminAuthenticated || (Boolean(storedAdminToken) && Boolean(storedAdminUser));
        if (isAuthed) {
          setCurrentView('admin-panel');
        } else {
          setCurrentView('home');
          openAuthModal('login');
        }
      } else if (hash === 'auth' || hash === 'login' || hash === 'register') {
        setCurrentView('auth');
      } else if (hash === 'customer-dashboard' || hash === 'account') {
        setCurrentView('customer-dashboard');
      } else if (hash === 'sales-head-dashboard') {
        setCurrentView('sales-head-dashboard');
      } else if (hash === 'rep-dashboard' || hash === 'seller-crm') {
        setCurrentView('rep-dashboard');
      } else if (hash === 'factory-manager') {
        setCurrentView('factory-manager');
      } else if (hash === 'store-keeper') {
        setCurrentView('store-keeper');
      } else if (hash === 'production-manager') {
        setCurrentView('production-manager');
      } else if (hash === 'accounting-dashboard' || hash === 'accounting') {
        setCurrentView('accounting-dashboard');
      } else if (hash === 'mounting-pcb-party-dashboard') {
        setCurrentView('mounting-pcb-party-dashboard');
      } else if (hash === 'order-search' || hash === 'search-orders') {
        setCurrentView('order-search');
      } else if (hash === 'factory-dashboard' || hash === 'factory') {
        if (memberRole === 'STORE_KEEPER_WAREHOUSE') {
          setCurrentView('store-keeper');
          window.location.hash = 'store-keeper';
        } else if (memberRole === 'PRODUCTION_TEAM') {
          setCurrentView('production-manager');
          window.location.hash = 'production-manager';
        } else {
          setCurrentView('factory-manager');
          window.location.hash = 'factory-manager';
        }
      }
    };

    const handleHashChangeEvent = () => {
      if (!isPopstateRef.current) {
        const nextHash = window.location.hash.replace(/^#/, '').trim();
        if (nextHash.startsWith('order-detail/')) {
          const previousState = window.history.state;
          const sourceView = isAppNavigationState(previousState) && typeof previousState.hocView === 'string'
            ? previousState.hocView
            : currentView;
          try {
            const adminMain = document.querySelector<HTMLElement>('#admin-layout > main');
            const opMain = document.querySelector<HTMLElement>('#operational-dashboard-layout > main');
            sessionStorage.setItem('hoc_prev_return_view', sourceView);
            sessionStorage.setItem(ORDER_DETAIL_RETURN_STORAGE_KEY, JSON.stringify({
              view: sourceView,
              scrollY: window.scrollY,
              adminScrollTop: adminMain ? adminMain.scrollTop : 0,
              opScrollTop: opMain ? opMain.scrollTop : 0,
              savedAt: Date.now()
            }));
          } catch {}
        }
        const currentDepth = getAppNavigationDepth(window.history.state);
        navigationDepthRef.current = markCurrentAppNavigation(
          nextHash || 'home',
          Math.max(currentDepth, navigationDepthRef.current) + 1
        );
      }
      handleHashChange();
    };

    const handlePopState = () => {
      const state = window.history.state;
      navigationDepthRef.current = getAppNavigationDepth(state);
      if (isAppNavigationState(state) && typeof state.hocAdminTab === 'string') setAdminActiveTab(state.hocAdminTab);
      isPopstateRef.current = true;
      handleHashChange();
      window.setTimeout(() => { isPopstateRef.current = false; }, 0);
    };
    handleHashChange();
    window.addEventListener('hashchange', handleHashChangeEvent);
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('hashchange', handleHashChangeEvent);
      window.removeEventListener('popstate', handlePopState);
    };
  }, [isAdminAuthenticated, isRepAuthenticated, isMemberAuthenticated, memberUser, role, memberRole]);

  // Enforce Member Role Auto-Redirect to Respective Dashboard upon Login
  useEffect(() => {
    if (!isMemberAuthenticated || !memberUser) return;
    const hash = window.location.hash.replace('#', '').trim();
    if (memberRole === 'FACTORY_MANAGER') {
      if (!hash || hash === 'home' || hash === 'auth' || hash === 'login') {
        setCurrentView('factory-manager');
        window.location.hash = 'factory-manager';
      }
    } else if (memberRole === 'STORE_KEEPER_WAREHOUSE') {
      if (!hash || hash === 'home' || hash === 'auth' || hash === 'login') {
        setCurrentView('store-keeper');
        window.location.hash = 'store-keeper';
      }
    } else if (memberRole === 'PRODUCTION_TEAM') {
      if (!hash || hash === 'home' || hash === 'auth' || hash === 'login') {
        setCurrentView('production-manager');
        window.location.hash = 'production-manager';
      }
    } else if (memberRole === 'ACCOUNTING') {
      if (!hash || hash === 'home' || hash === 'auth' || hash === 'login') {
        setCurrentView('accounting-dashboard');
        window.location.hash = 'accounting-dashboard';
      }
    } else if (memberRole === 'PCB_JOB_WORK_PARTY') {
      if (!hash || hash === 'home' || hash === 'auth' || hash === 'login') {
        setCurrentView('mounting-pcb-party-dashboard');
        window.location.hash = 'mounting-pcb-party-dashboard';
      }
    }
  }, [isMemberAuthenticated, memberUser, isRepAuthenticated, role, memberRole]);

  const handleAdminTabChange = (tab: string) => {
    if (tab !== adminActiveTab) {
      navigationDepthRef.current = pushAppNavigationSnapshot({ hocView: 'admin-panel', hocAdminTab: tab });
    }
    setAdminActiveTab(tab);
  };

  // Record each in-app route in browser history so Back restores the previous app screen.
  const navigateTo = (view: string, slug?: string, options: { replaceHistory?: boolean } = {}) => {
    let restoreLiveScrollY: number | null = null;
    // Remember the current public route and scroll position when entering a
    // dashboard so returning to the live site does not always start at Home.
    if (DASHBOARD_ROUTE_VIEWS.has(view) && LIVE_SITE_ROUTE_VIEWS.has(currentView)) {
      saveLiveSiteRoute(currentView, currentView === 'product-detail' ? activeProductSlug : undefined);
    }
    if (view === 'home' && DASHBOARD_ROUTE_VIEWS.has(currentView)) {
      const savedRoute = readSavedLiveSiteRoute();
      if (savedRoute) {
        view = savedRoute.view;
        slug = savedRoute.slug;
        restoreLiveScrollY = savedRoute.scrollY;
      }
    }
    if ((view === 'order-detail' || view === 'order-search') && currentView !== 'order-detail' && currentView !== 'order-search') {
      try {
        sessionStorage.setItem('hoc_prev_return_view', currentView);
        if (view === 'order-detail') {
          const adminMain = document.querySelector<HTMLElement>('#admin-layout > main');
          const opMain = document.querySelector<HTMLElement>('#operational-dashboard-layout > main');
          sessionStorage.setItem(ORDER_DETAIL_RETURN_STORAGE_KEY, JSON.stringify({
            view: currentView,
            scrollY: window.scrollY,
            adminScrollTop: adminMain ? adminMain.scrollTop : 0,
            opScrollTop: opMain ? opMain.scrollTop : 0,
            savedAt: Date.now()
          }));
        }
      } catch {}
    }
    let routeHash = '';
    if (view === 'order-detail' && slug) {
      setActiveOrderId(slug);
      routeHash = `order-detail/${slug}`;
    } else if (view === 'product-detail' && slug) {
      setActiveProductSlug(slug);
      routeHash = `product/${slug}`;
    } else if (view === 'admin-panel') {
      routeHash = 'admin';
    } else if (view !== 'home') {
      routeHash = view;
    }
    const destination = new URL(window.location.href);
    destination.hash = routeHash;
    if (destination.href !== window.location.href) {
      navigationDepthRef.current = options.replaceHistory
        ? replaceAppNavigationRoute(view, destination.href)
        : pushAppNavigation(view, destination.href, view === 'order-detail' ? { hocOrderId: slug } : {});
    }
    setCurrentView(view);
    if (restoreLiveScrollY !== null) {
      window.requestAnimationFrame(() => window.scrollTo({ top: restoreLiveScrollY!, behavior: 'auto' }));
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const closeOrderDetailToOrigin = () => {
    const returnView = () => {
      try {
        const saved = sessionStorage.getItem('hoc_prev_return_view');
        if (saved && saved !== 'order-detail') return saved;
      } catch {}
      if (memberRole === 'FACTORY_MANAGER') return 'factory-manager';
      if (memberRole === 'STORE_KEEPER_WAREHOUSE') return 'store-keeper';
      if (memberRole === 'PRODUCTION_TEAM') return 'production-manager';
      if (memberRole === 'ACCOUNTING') return 'accounting-dashboard';
      if (memberRole === 'SALES_HEAD') return 'sales-head-dashboard';
      if (memberRole === 'SALES_REPRESENTATIVE' || isRepAuthenticated || role === 'sales_rep') return 'rep-dashboard';
      if (memberRole === 'MAIN_ADMIN' || isAdminAuthenticated || Boolean(localStorage.getItem('hoc_admin_token'))) return 'admin-panel';
      if (isCustomerAuthenticated) return 'customer-dashboard';
      return 'home';
    };

    const restoreOrigin = () => {
      const destinationView = returnView();
      try { sessionStorage.removeItem('hoc_prev_return_view'); } catch {}
      navigateTo(destinationView, undefined, { replaceHistory: true });
    };

    if (!canGoBackInApp() || !goBackInApp()) {
      restoreOrigin();
      return;
    }

    let skippedDetailEntries = 0;
    const settleReturn = () => {
      const currentHash = window.location.hash.replace(/^#/, '');
      if (!currentHash.startsWith('order-detail/')) {
        try { sessionStorage.removeItem('hoc_prev_return_view'); } catch {}
        return;
      }

      skippedDetailEntries += 1;
      if (skippedDetailEntries < 5 && canGoBackInApp() && goBackInApp()) {
        window.setTimeout(settleReturn, 120);
        return;
      }

      // The history stack can contain duplicate order-detail entries. If so,
      // replace the stuck detail route with the saved origin so one close tap
      // still returns to the dashboard and its existing search/scroll state.
      restoreOrigin();
    };
    window.setTimeout(settleReturn, 120);
  };

  const handleOpenProduct = (slugOrId: string) => {
    navigateTo('product-detail', slugOrId);
  };

  useEffect(() => {
    const onAdminDashboardPreview = (event: Event) => {
      if (!isMainAdmin) return;
      const detail = (event as CustomEvent).detail || {};
      setAdminDashboardPreview({ view: String(detail.view || ''), identity: detail.identity || null, identityKind: detail.identityKind || null });
    };
    const returnToStudio = () => {
      if (!isMainAdmin) return;
      setAdminDashboardPreview(null);
      setAdminActiveTab('design_studio');
      navigateTo('admin-panel');
    };
    window.addEventListener('hoc:design-return-studio', returnToStudio);
    window.addEventListener('hoc:admin-dashboard-preview', onAdminDashboardPreview);
    return () => {
      window.removeEventListener('hoc:design-return-studio', returnToStudio);
      window.removeEventListener('hoc:admin-dashboard-preview', onAdminDashboardPreview);
    };
  }, [isMainAdmin, navigateTo]);

  // Dynamic Document Title
  useEffect(() => {
    if (currentView === 'product-detail' && activeProductSlug) {
      const p = products.find(prod => prod.slug === activeProductSlug || prod.id === activeProductSlug);
      if (p) {
        document.title = `${p.modelNumber} - ${p.name} | ${settings.companyName}`;
        return;
      }
    } else if (currentView === 'products') {
      document.title = `Catalogue Collection | ${settings.companyName}`;
      return;
    } else if (currentView === 'categories') {
      document.title = `Lighting Categories | ${settings.companyName}`;
      return;
    } else if (currentView === 'customer-dashboard') {
      document.title = `Customer Trade Dashboard | ${settings.companyName}`;
      return;
    } else if (currentView === 'rep-dashboard') {
      document.title = `${memberRole === 'SALES_HEAD' ? 'Sales Head CRM' : 'Sales Representative CRM'} | ${settings.companyName}`;
      return;
    } else if (currentView === 'factory-manager') {
      document.title = `Factory Operations Head | ${settings.companyName}`;
      return;
    } else if (currentView === 'store-keeper') {
      document.title = `Warehouse & Store Keeper Hub | ${settings.companyName}`;
      return;
    } else if (currentView === 'production-manager') {
      document.title = `Production Assembly Hub | ${settings.companyName}`;
      return;
    } else if (currentView === 'accounting-dashboard') {
      document.title = `Accounting & Billing Hub | ${settings.companyName}`;
      return;
    } else if (currentView === 'mounting-pcb-party-dashboard') {
      document.title = `PCB Job-work Dashboard | ${settings.companyName}`;
      return;
    } else if (currentView === 'auth') {
      document.title = `Sign In | ${settings.companyName}`;
      return;
    } else if (currentView === 'admin-panel') {
      document.title = `CMS Admin Panel | ${settings.companyName}`;
      return;
    }
    document.title = `${settings.companyName} | ${settings.tagline}`;
  }, [currentView, activeProductSlug, products, settings]);

  // Initial Auth Loading Screen
  if (isAuthLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white space-y-4">
        <div className="w-12 h-12 border-3 border-amber-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs text-slate-400 font-mono tracking-wider">
          VERIFYING SECURE B2B ACCESS...
        </p>
      </div>
    );
  }

  // 1. Admin Panel Routing
  if (currentView === 'admin-panel') {
    const storedAdminToken = localStorage.getItem('hoc_admin_token');
    const storedAdminUser = localStorage.getItem('hoc_admin_user');
    const isAuthed = isAdminAuthenticated || (Boolean(storedAdminToken) && Boolean(storedAdminUser));
    if (!isAuthed) {
      return (
        <AuthPortal
          onClose={() => navigateTo('home')}
          onAuthSuccess={(roleFromAuth) => {
            if (roleFromAuth === 'admin' || roleFromAuth === 'MAIN_ADMIN') {
              navigateTo('admin-panel');
            } else if (roleFromAuth === 'SALES_HEAD') {
              navigateTo('sales-head-dashboard');
            } else if (roleFromAuth === 'sales_rep' || roleFromAuth === 'SALES_REPRESENTATIVE') {
              navigateTo('rep-dashboard');
            } else if (roleFromAuth === 'PCB_JOB_WORK_PARTY') {
              navigateTo('mounting-pcb-party-dashboard');
            } else if (roleFromAuth === 'ACCOUNTING') {
              navigateTo('accounting-dashboard');
            } else if (roleFromAuth === 'FACTORY_MANAGER') {
              navigateTo('factory-manager');
            } else if (roleFromAuth === 'STORE_KEEPER_WAREHOUSE') {
              navigateTo('store-keeper');
            } else if (roleFromAuth === 'PRODUCTION_TEAM') {
              navigateTo('production-manager');
            } else if (roleFromAuth === 'customer' || roleFromAuth === 'CUSTOMER') {
              navigateTo('home');
            }
          }}
        />
      );
    }

    return (
      <AdminLayout
        activeTab={adminActiveTab}
        setActiveTab={handleAdminTabChange}
        onExitAdmin={() => navigateTo('home')}
        onOpenPage={navigateTo}
      >
        {adminActiveTab === 'dashboard' && (
          <AdminDashboardPage
            setActiveTab={handleAdminTabChange}
            hideTopHeader
          />
        )}
        {adminActiveTab === 'members' && <AdminMemberManagementTab />}
        {adminActiveTab === 'order_requests' && <AdminOrderRequestsTab />}
        {adminActiveTab === 'accounting_hub' && <AccountingDashboardPage setCurrentView={navigateTo} embeddedInAdmin={true} />}
        {adminActiveTab === 'factory_production_pipeline' && <FactoryManagerDashboardPage setCurrentView={navigateTo} embeddedInAdmin={true} />}
        {adminActiveTab === 'production_manager_pipeline' && <ProductionManagerDashboardPage setCurrentView={navigateTo} embeddedInAdmin={true} />}
        {adminActiveTab === 'store_keeper_pipeline' && <StoreKeeperDashboardPage setCurrentView={navigateTo} embeddedInAdmin={true} />}
        {adminActiveTab === 'crm' && <CrmManagementTab />}
        {adminActiveTab === 'order_search' && <UniversalOrderSearchPage setCurrentView={navigateTo} onBack={() => handleAdminTabChange('dashboard')} staffRole="MAIN_ADMIN" />}
        {adminActiveTab === 'history_cleaner' && <AdminHistoryCleanerTab />}
        {adminActiveTab === 'products' && (
          <AdminProductsPage
            isAddModalOpenInitially={isAddModalOpen}
            onModalClosed={() => setIsAddModalOpen(false)}
          />
        )}
        {adminActiveTab === 'categories' && <AdminCategoriesPage />}
        {adminActiveTab === 'enquiries' && <AdminEnquiriesPage />}
        {adminActiveTab === 'settings' && <AdminSettingsPage />}
        {adminActiveTab === 'item_suggestions' && <AdminItemSuggestionTaxSettingsPage />}
        {adminActiveTab === 'lighting_simulator' && <AdminLightingSimulatorTab />}
        {adminActiveTab === 'catalogue_studio' && <CatalogueStudio />}
        {adminActiveTab === 'profile_settings' && <StaffProfileSettingsSection roleName="System Administrator" />}
      </AdminLayout>
    );
  }

  // 2. Auth Portal View (Login / Register / Forgot Password)
  if (currentView === 'auth') {
    return (
      <AuthPortal
        onClose={() => navigateTo('home')}
        onAuthSuccess={(roleFromAuth) => {
          if (roleFromAuth === 'PCB_JOB_WORK_PARTY') {
            navigateTo('mounting-pcb-party-dashboard');
          } else if (roleFromAuth === 'ACCOUNTING') {
            navigateTo('accounting-dashboard');
          } else if (roleFromAuth === 'FACTORY_MANAGER') {
            navigateTo('factory-manager');
          } else if (roleFromAuth === 'STORE_KEEPER_WAREHOUSE') {
            navigateTo('store-keeper');
          } else if (roleFromAuth === 'PRODUCTION_TEAM') {
            navigateTo('production-manager');
          } else if (roleFromAuth === 'MAIN_ADMIN' || roleFromAuth === 'admin') {
            navigateTo('admin-panel');
          } else if (roleFromAuth === 'SALES_HEAD') {
            navigateTo('sales-head-dashboard');
          } else if (roleFromAuth === 'SALES_REPRESENTATIVE' || roleFromAuth === 'sales_rep') {
            navigateTo('rep-dashboard');
          } else if (roleFromAuth === 'customer' || roleFromAuth === 'CUSTOMER') {
            navigateTo('home');
          } else {
            navigateTo('home');
          }
        }}
      />
    );
  }

  // 3. Customer Dashboard View
  if (currentView === 'customer-dashboard') {
    if ((!isCustomerAuthenticated || !currentUser) && !isMainAdmin) {
      return (
        <AuthPortal
          initialTab="login"
          onClose={() => navigateTo('home')}
          onAuthSuccess={() => navigateTo('customer-dashboard')}
        />
      );
    }
    return <CustomerDashboardPage key={adminDashboardPreview?.view === currentView ? adminDashboardPreview.identity?.id || 'admin-preview' : 'customer-self'} setCurrentView={navigateTo} overrideCustomer={adminDashboardPreview?.view === currentView && adminDashboardPreview.identityKind === 'customer' ? adminDashboardPreview.identity : undefined} />;
  }

  // Sales Head Team Dashboard (role-gated; Sales Rep route remains unchanged)
  if (currentView === 'sales-head-dashboard') {
    if ((!isMemberAuthenticated || memberRole !== 'SALES_HEAD') && !isMainAdmin) {
      return <AuthPortal initialTab="member_login" onClose={() => navigateTo('home')} onAuthSuccess={() => navigateTo('sales-head-dashboard')} />;
    }
    return <SalesRepDashboardPage key={adminDashboardPreview?.view === currentView ? adminDashboardPreview.identity?.id || 'admin-preview-head' : 'sales-head-self'} setCurrentView={navigateTo} overrideSalesRep={adminDashboardPreview?.view === currentView && adminDashboardPreview.identityKind === 'member' ? adminDashboardPreview.identity : undefined} isSalesHead />;
  }

  // 4. Sales Representative CRM Dashboard View
  if (currentView === 'rep-dashboard') {
    if (isMainAdmin) return <SalesRepDashboardPage key={adminDashboardPreview?.view === currentView ? adminDashboardPreview.identity?.id || 'admin-preview-rep' : 'admin-rep'} setCurrentView={navigateTo} overrideSalesRep={adminDashboardPreview?.view === currentView && adminDashboardPreview.identityKind === 'member' ? adminDashboardPreview.identity : undefined} />;
    if (memberRole === 'SALES_HEAD' && isMemberAuthenticated) {
      return <SalesRepDashboardPage setCurrentView={navigateTo} isSalesHead />;
    }
    if (!isRepAuthenticated || !currentRep) {
      return (
        <AuthPortal
          initialTab="member_login"
          onClose={() => navigateTo('home')}
          onAuthSuccess={() => navigateTo('rep-dashboard')}
        />
      );
    }
    return <SalesRepDashboardPage setCurrentView={navigateTo} />;
  }

  // 5. Accounting & PI Dashboard View (Strictly Gated)
  if (currentView === 'accounting-dashboard') {
    const isAccountingOrAdmin = (isMemberAuthenticated && (memberRole === 'ACCOUNTING' || memberRole === 'MAIN_ADMIN')) || isAdminAuthenticated;
    if (!isAccountingOrAdmin) {
      return (
        <AuthPortal
          initialTab="member_login"
          onClose={() => navigateTo('home')}
          onAuthSuccess={() => navigateTo('accounting-dashboard')}
        />
      );
    }
    return <AccountingDashboardPage setCurrentView={navigateTo} />;
  }

  // PCB job-work party dashboard (isolated from all staff and accounting dashboards).
  if (currentView === 'mounting-pcb-party-dashboard') {
    if ((!isMemberAuthenticated || memberRole !== 'PCB_JOB_WORK_PARTY') && !isMainAdmin) {
      return <AuthPortal initialTab="member_login" onClose={() => navigateTo('home')} onAuthSuccess={() => navigateTo('mounting-pcb-party-dashboard')} />;
    }
    return <MountingPcbPartyDashboardPage key={adminDashboardPreview?.view === currentView ? adminDashboardPreview.identity?.id || 'admin-preview-pcb' : 'pcb-self'} setCurrentView={navigateTo} adminPreviewPartyId={adminDashboardPreview?.view === currentView && adminDashboardPreview.identityKind === 'member' ? String(adminDashboardPreview.identity?.id || '') : undefined} />;
  }

  // 6. Factory Manager Operational Dashboard View (Strictly Gated)
  if (currentView === 'factory-manager') {
    const isFMOrAdmin = (isMemberAuthenticated && (memberRole === 'FACTORY_MANAGER' || memberRole === 'MAIN_ADMIN')) || isAdminAuthenticated;
    if (!isFMOrAdmin) {
      return (
        <AuthPortal
          initialTab="member_login"
          onClose={() => navigateTo('home')}
          onAuthSuccess={() => navigateTo('factory-manager')}
        />
      );
    }
    return <FactoryManagerDashboardPage setCurrentView={navigateTo} />;
  }

  // 7. Store Keeper Operational Dashboard View (Strictly Gated)
  if (currentView === 'store-keeper') {
    const isSKOrAdmin = (isMemberAuthenticated && (memberRole === 'STORE_KEEPER_WAREHOUSE' || memberRole === 'MAIN_ADMIN')) || isAdminAuthenticated;
    if (!isSKOrAdmin) {
      return (
        <AuthPortal
          initialTab="member_login"
          onClose={() => navigateTo('home')}
          onAuthSuccess={() => navigateTo('store-keeper')}
        />
      );
    }
    return <StoreKeeperDashboardPage setCurrentView={navigateTo} />;
  }

  // 8. Production Manager Operational Dashboard View (Strictly Gated)
  if (currentView === 'production-manager') {
    const isPMOrAdmin = (isMemberAuthenticated && (memberRole === 'PRODUCTION_TEAM' || memberRole === 'MAIN_ADMIN')) || isAdminAuthenticated;
    if (!isPMOrAdmin) {
      return (
        <AuthPortal
          initialTab="member_login"
          onClose={() => navigateTo('home')}
          onAuthSuccess={() => navigateTo('production-manager')}
        />
      );
    }
    return <ProductionManagerDashboardPage setCurrentView={navigateTo} />;
  }

  // 9. Legacy / General Factory Operations Dashboard View - permanently routed to modern dedicated dashboards
  if (currentView === 'factory-dashboard') {
    const isFactoryStaff = (isMemberAuthenticated && (memberRole === 'FACTORY_MANAGER' || memberRole === 'STORE_KEEPER_WAREHOUSE' || memberRole === 'PRODUCTION_TEAM' || memberRole === 'MAIN_ADMIN')) || isAdminAuthenticated;
    if (!isFactoryStaff) {
      return (
        <AuthPortal
          initialTab="member_login"
          onClose={() => navigateTo('home')}
          onAuthSuccess={() => navigateTo('factory-dashboard')}
        />
      );
    }
    if (memberRole === 'STORE_KEEPER_WAREHOUSE') {
      return <StoreKeeperDashboardPage setCurrentView={navigateTo} />;
    } else if (memberRole === 'PRODUCTION_TEAM') {
      return <ProductionManagerDashboardPage setCurrentView={navigateTo} />;
    }
    return <FactoryManagerDashboardPage setCurrentView={navigateTo} />;
  }

  // 10. Dedicated Full-Screen Order Detail & Audited Timeline Page
  if (currentView === 'order-detail' && activeOrderId) {
    const isOrderAuthed = isAuthenticated || isAdminAuthenticated || isMemberAuthenticated || isCustomerAuthenticated || isRepAuthenticated || Boolean(localStorage.getItem('hoc_admin_token'));
    if (!isOrderAuthed) {
      return (
        <AuthPortal
          initialTab="login"
          onClose={() => navigateTo('home')}
          onAuthSuccess={() => navigateTo('order-detail', activeOrderId)}
        />
      );
    }
    return (
      <OrderDetailHistoryPage
        orderId={activeOrderId}
        onBack={closeOrderDetailToOrigin}
        setCurrentView={navigateTo}
      />
    );
  }

  // 11. Explicit Auth Portal Page (when user clicks Sign In/Register)
  if (currentView === 'auth' || currentView === 'login') {
    return (
      <AuthPortal
        onClose={() => navigateTo('home')}
        onAuthSuccess={(roleFromAuth) => {
          if (roleFromAuth === 'ACCOUNTING') {
            navigateTo('accounting-dashboard');
          } else if (roleFromAuth === 'FACTORY_MANAGER') {
            navigateTo('factory-manager');
          } else if (roleFromAuth === 'STORE_KEEPER_WAREHOUSE') {
            navigateTo('store-keeper');
          } else if (roleFromAuth === 'PRODUCTION_TEAM') {
            navigateTo('production-manager');
          } else if (roleFromAuth === 'MAIN_ADMIN' || roleFromAuth === 'admin') {
            navigateTo('admin-panel');
          } else if (roleFromAuth === 'SALES_HEAD') {
            navigateTo('sales-head-dashboard');
          } else if (roleFromAuth === 'SALES_REPRESENTATIVE' || roleFromAuth === 'sales_rep') {
            navigateTo('rep-dashboard');
          } else if (roleFromAuth === 'customer' || roleFromAuth === 'CUSTOMER') {
            navigateTo('home');
          } else {
            navigateTo('home');
          }
        }}
      />
    );
  }

  // 12. Universal Order Search (Accessible for all 6 Staff Roles: Admin, Sales Rep, Factory Manager, Accounting, Production, Storekeeper)
  if (currentView === 'order-search' || currentView === 'search-orders') {
    const isStaffAuthed = isAdminAuthenticated || isRepAuthenticated || isMemberAuthenticated;
    if (!isStaffAuthed) {
      return (
        <AuthPortal
          initialTab="member_login"
          onClose={() => navigateTo('home')}
          onAuthSuccess={() => navigateTo('order-search')}
        />
      );
    }
    return (
      <UniversalOrderSearchPage
        setCurrentView={navigateTo}
        onBack={() => {
          const prevView = typeof window !== 'undefined' ? sessionStorage.getItem('hoc_prev_return_view') : null;
          if (prevView && prevView !== 'order-detail' && prevView !== 'order-search') {
            sessionStorage.removeItem('hoc_prev_return_view');
            navigateTo(prevView);
            return;
          }
          if (memberRole === 'FACTORY_MANAGER') {
            navigateTo('factory-manager');
          } else if (memberRole === 'STORE_KEEPER_WAREHOUSE') {
            navigateTo('store-keeper');
          } else if (memberRole === 'PRODUCTION_TEAM') {
            navigateTo('production-manager');
          } else if (memberRole === 'ACCOUNTING') {
            navigateTo('accounting-dashboard');
          } else if (memberRole === 'SALES_HEAD') {
            navigateTo('sales-head-dashboard');
          } else if (memberRole === 'SALES_REPRESENTATIVE' || isRepAuthenticated || role === 'sales_rep') {
            navigateTo('rep-dashboard');
          } else if (isAdminAuthenticated || Boolean(localStorage.getItem('hoc_admin_token'))) {
            navigateTo('admin-panel');
          } else {
            navigateTo('home');
          }
        }}
        staffRole={memberRole || (isRepAuthenticated ? 'SALES_REPRESENTATIVE' : 'MAIN_ADMIN')}
        staffName={memberUser?.name || currentRep?.name || 'Staff Member'}
      />
    );
  }

  // Operational Staff Access Restriction:
  // Factory Head, Production Manager, Store Keeper, and Accounting Department have no access to live public website.
  if (memberRole === 'FACTORY_MANAGER') {
    return <FactoryManagerDashboardPage setCurrentView={navigateTo} />;
  }
  if (memberRole === 'STORE_KEEPER_WAREHOUSE') {
    return <StoreKeeperDashboardPage setCurrentView={navigateTo} />;
  }
  if (memberRole === 'PRODUCTION_TEAM') {
    return <ProductionManagerDashboardPage setCurrentView={navigateTo} />;
  }
  if (memberRole === 'ACCOUNTING') {
    return <AccountingDashboardPage setCurrentView={navigateTo} />;
  }

  // 6. Public Website & Catalogue Layout (Public Browsing Enabled)
  return (
    <div data-theme-scope="public" className="min-h-screen bg-[var(--theme-canvas)] flex flex-col font-sans text-[var(--theme-body)] selection:bg-amber-500 selection:text-slate-950 pb-16 md:pb-0">
      {/* Header with Account & Rep Status */}
      <Header
        currentView={currentView}
        setCurrentView={navigateTo}
        onOpenProduct={handleOpenProduct}
      />

      {/* Main Public Content */}
      <main data-theme-surface-level="1" className="flex-1">
        {currentView === 'home' && (
          <HomePage
            onOpenProduct={handleOpenProduct}
            setCurrentView={navigateTo}
          />
        )}

        {currentView === 'products' && (
          <ProductsPage
            onOpenProduct={handleOpenProduct}
            setCurrentView={navigateTo}
          />
        )}

        {currentView === 'product-detail' && activeProductSlug && (
          <ProductDetailPage
            slugOrId={activeProductSlug}
            onBack={() => navigateTo('products')}
            onOpenProduct={handleOpenProduct}
            setCurrentView={navigateTo}
          />
        )}

        {currentView === 'categories' && (
          <CategoriesPage
            setCurrentView={navigateTo}
            onOpenProduct={handleOpenProduct}
          />
        )}

        {currentView === 'about' && (
          <AboutPage
            setCurrentView={navigateTo}
          />
        )}

        {currentView === 'contact' && (
          <ContactPage />
        )}

        {currentView === 'privacy' && (
          <PrivacyPage />
        )}

        {currentView === 'terms' && (
          <TermsPage />
        )}
      </main>

      {/* Footer */}
      <Footer
        setCurrentView={navigateTo}
      />

      {/* Interactive Global Elements */}
      <WhatsAppFloatingButton />
      <CustomOrderFloatingModal />
      <BackgroundActionNotice />
      <MobileBottomNav
        currentView={currentView}
        setCurrentView={navigateTo}
      />
      <EnquiryModal />
      {activeGalleryProduct && (
        <ProductGalleryModal
          product={activeGalleryProduct}
          initialIndex={activeGalleryIndex}
          onClose={closeGallery}
        />
      )}

      {/* Offline Status Alert */}
      <OfflineIndicator />

      {/* Global Product Wishlist Drawer */}
      <WishlistDrawer onOpenProduct={handleOpenProduct} />

      {/* Gated Action Auth Modal */}
      {isAuthModalOpen && (
        <AuthPortal
          initialTab={authModalInitialTab || 'login'}
          onClose={closeAuthModal}
          onAuthSuccess={(authRole) => {
            closeAuthModal();
            if (authRole === 'SALES_HEAD') {
              navigateTo('sales-head-dashboard');
            } else if (authRole === 'sales_rep' || authRole === 'SALES_REPRESENTATIVE') {
              navigateTo('rep-dashboard');
            } else if (authRole === 'admin' || authRole === 'MAIN_ADMIN') {
              navigateTo('admin-panel');
            } else if (authRole === 'ACCOUNTING') {
              navigateTo('accounting-dashboard');
            } else if (authRole === 'PCB_JOB_WORK_PARTY') {
              navigateTo('mounting-pcb-party-dashboard');
            } else if (authRole === 'FACTORY_MANAGER') {
              navigateTo('factory-manager');
            } else if (authRole === 'STORE_KEEPER_WAREHOUSE') {
              navigateTo('store-keeper');
            } else if (authRole === 'PRODUCTION_TEAM') {
              navigateTo('production-manager');
            } else if (authRole === 'customer' || authRole === 'CUSTOMER') {
              navigateTo('home');
            }
          }}
        />
      )}
    </div>
  );
}

function AlertsOverlayWrapper({ children }: { children: React.ReactNode }) {
  const { memberRole } = useCustomerAuth();
  const { isAdminAuthenticated } = useCatalogue();
  const [activeAlerts, setActiveAlerts] = useState<any[]>([]);
  const [isAcknowledging, setIsAcknowledging] = useState<boolean>(false);
  const [loginSuccessToast, setLoginSuccessToast] = useState(false);

  useEffect(() => {
    let toastTimer: number | undefined;
    const showLoginSuccessToast = () => {
      if (toastTimer) window.clearTimeout(toastTimer);
      setLoginSuccessToast(true);
      toastTimer = window.setTimeout(() => setLoginSuccessToast(false), 3000);
    };
    window.addEventListener('hoc-login-success', showLoginSuccessToast);
    return () => {
      window.removeEventListener('hoc-login-success', showLoginSuccessToast);
      if (toastTimer) window.clearTimeout(toastTimer);
    };
  }, []);

  useEffect(() => {
    // Determine current user's role for fetching alerts
    const roleForAlerts = memberRole || (isAdminAuthenticated ? 'MAIN_ADMIN' : '');
    if (!roleForAlerts) {
      setActiveAlerts([]);
      return;
    }

    const fetchAlerts = async () => {
      try {
        const res = await fetch(`/api/admin/alerts?role=${roleForAlerts}`);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) {
            setActiveAlerts(data);
          }
        }
      } catch (err) {
        // Suppress transient network polling warnings gracefully
        console.log('[DashboardAlerts] Standby / background poll status.');
      }
    };

    // Initial fetch
    fetchAlerts();

    const stopAlertRefresh = registerBackgroundRefresh(() => fetchAlerts(), 15000);
    return stopAlertRefresh;
  }, [memberRole, isAdminAuthenticated]);

  const handleAcknowledgeAlert = async (alert: any) => {
    const roleForAlerts = memberRole || (isAdminAuthenticated ? 'MAIN_ADMIN' : '');
    setIsAcknowledging(true);
    try {
      const res = await fetch(`/api/admin/alerts/${alert.id}/acknowledge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: roleForAlerts })
      });
      if (res.ok) {
        const payload = await res.json().catch(() => ({}));
        const acknowledged = payload?.alert || alert;
        setActiveAlerts(prev => prev.filter(a => a.id !== alert.id));
        openNotificationTarget({
          role: roleForAlerts,
          title: acknowledged.eventType === 'ORDER_CANCELLED' ? 'Order cancelled' : 'Order modified',
          type: acknowledged.eventType === 'ORDER_CANCELLED' ? 'cancellation' : 'order',
          orderId: acknowledged.orderId || alert.orderId,
          masterOrderId: acknowledged.orderId || alert.masterOrderId || alert.orderId,
          targetStage: acknowledged.targetStage || alert.targetStage,
          targetDivision: acknowledged.targetDivision || alert.targetDivision,
          targetDepartment: acknowledged.targetDepartment || alert.targetDepartment
        });
      }
    } catch (err) {
      console.error('Failed to acknowledge alert:', err);
    } finally {
      setIsAcknowledging(false);
    }
  };

  const currentAlert = activeAlerts[0];

  useEffect(() => {
    if (!currentAlert?.id || typeof window === 'undefined') return;
    const AudioContextConstructor = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextConstructor) return;
    const context = new AudioContextConstructor();
    let toneIndex = 0;
    const playSirenTone = () => {
      if (context.state === 'suspended') void context.resume().catch(() => {});
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sawtooth';
      oscillator.frequency.setValueAtTime(toneIndex++ % 2 === 0 ? 740 : 980, context.currentTime);
      gain.gain.setValueAtTime(0.045, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.22);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.23);
    };
    playSirenTone();
    const timer = window.setInterval(playSirenTone, 500);
    return () => {
      window.clearInterval(timer);
      void context.close().catch(() => {});
    };
  }, [currentAlert?.id]);


  return (
    <>
      {children}
      {loginSuccessToast && (
        <div role="status" aria-live="polite" className="fixed right-4 top-4 z-[100001] flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-900 shadow-xl">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          <span>{LOGIN_SUCCESS_MESSAGE}</span>
        </div>
      )}
      {currentAlert && (
        <div className="fixed inset-0 z-[99999] bg-red-950/95 backdrop-blur-md flex flex-col items-center justify-center overflow-y-auto p-4 text-center">
          <div className="max-w-md w-full bg-slate-900 border border-red-500/50 rounded-3xl p-8 shadow-2xl flex flex-col items-center space-y-6 animate-in fade-in zoom-in-95 duration-200">
            {/* Big warning pulsing circle */}
            <div className="w-20 h-20 rounded-full bg-red-950/80 flex items-center justify-center text-red-500 animate-pulse border-2 border-red-500/80">
              <AlertOctagon className="w-10 h-10" />
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl sm:text-3xl font-black text-red-500 tracking-wider uppercase">
                {currentAlert.eventType === 'ORDER_CANCELLED' ? 'Order Cancelled Notice!' : 'Order Changed Notice!'}
              </h2>
            </div>

            <div className="max-w-md w-full space-y-2 rounded-xl border border-red-900 bg-slate-950 p-4 text-left text-sm text-slate-200">
              <p className="font-mono">Order ID: <strong className="text-white">#{currentAlert.masterOrderId || currentAlert.orderId}</strong></p>
              {(currentAlert.customerShopName || currentAlert.customerName) && <p>Customer: <strong className="text-white">{currentAlert.customerShopName || currentAlert.customerName}</strong></p>}
              {currentAlert.updatedBy && <p>Changed by: <strong className="text-white">{currentAlert.updatedBy}</strong></p>}
              {currentAlert.targetDepartment && <p>Active stage: <strong className="text-white">{currentAlert.targetDepartment}</strong></p>}
              {Array.isArray(currentAlert.details) && <ul className="max-h-48 space-y-1 overflow-y-auto border-t border-red-900 pt-2 text-xs">{currentAlert.details.map((detail: string, index: number) => <li key={`${index}-${detail}`}>{detail}</li>)}</ul>}
              {!Array.isArray(currentAlert.details) && <p className="border-t border-red-900 pt-2 text-xs">{currentAlert.message || 'Please inspect the order before continuing work.'}</p>}
            </div>

            <div className="text-xs font-semibold leading-relaxed text-red-100">Review the order changes, then press OK to continue to its active dashboard stage.</div>

            <button
              type="button"
              onClick={() => handleAcknowledgeAlert(currentAlert)}
              disabled={isAcknowledging}
              className="w-full py-4 bg-red-600 hover:bg-red-700 disabled:bg-red-800 text-white font-black text-sm tracking-widest rounded-2xl shadow-lg transition-all transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer flex items-center justify-center gap-2"
            >
              {isAcknowledging ? (
                <span>ACKNOWLEDGING...</span>
              ) : (
                <>
                  <span>OK, ACCEPT & REVIEW</span>
                  <ArrowRight className="w-4 h-4 animate-bounce-horizontal" />
                </>
              )}
            </button>
          </div>
        </div>
      )}
      <SelectPopupHandler />
    </>
  );
}

export default function App() {
  return (
    <CatalogueProvider>
      <ThemeProvider>
        <CustomerAuthProvider>
          <StartupExperience>
            <WishlistProvider>
              <DocumentViewerProvider>
                <AlertsOverlayWrapper>
                  <PullToRefresh>
                    <PageDesignEditorHost>
                      <Suspense fallback={<div role="status" className="p-6 text-center text-sm">Loading page…</div>}>
                        <CatalogueAppContent />
                      </Suspense>
                    </PageDesignEditorHost>
                  </PullToRefresh>
                </AlertsOverlayWrapper>
              </DocumentViewerProvider>
            </WishlistProvider>
          </StartupExperience>
        </CustomerAuthProvider>
      </ThemeProvider>
    </CatalogueProvider>
  );
}


