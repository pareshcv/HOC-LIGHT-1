import React, { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from 'react';
import { Product, Category, WebsiteSettings, EnquiryRecord, AdminUser } from '../types';
import { initialProducts, initialCategories, initialSettings } from '../data/catalogueData';
import { safeLocalStorage, safeSessionStorage } from '../utils/safeStorage';
import { onManualAppRefresh, publishDatabaseRevision } from '../utils/appDataRefresh';

interface CatalogueContextType {
  products: Product[];
  categories: Category[];
  setCategories: React.Dispatch<React.SetStateAction<Category[]>>;
  settings: WebsiteSettings;
  enquiries: EnquiryRecord[];
  adminUser: AdminUser | null;
  isAdminAuthenticated: boolean;
  loading: boolean;
  settingsLoaded: boolean;
  settingsRemoteLoaded: boolean;
  startupDataReady: boolean;
  
  // Product Operations
  addProduct: (product: Partial<Product>) => Promise<Product>;
  updateProduct: (idOrProduct: string | Product, updates?: Partial<Product>) => Promise<Product>;
  deleteProduct: (id: string) => Promise<boolean>;
  duplicateProduct: (id: string) => Promise<Product>;
  toggleProductStatus: (id: string) => Promise<Product>;
  reorderProducts: (orderedIds: string[]) => Promise<boolean>;
  clearAllProductConfigurations: () => Promise<void>;
  
  // Category Operations
  addCategory: (category: Partial<Category>) => Promise<Category>;
  updateCategory: (id: string, updates: Partial<Category>) => Promise<Category>;
  deleteCategory: (id: string) => Promise<boolean>;
  
  // Settings Operations
  updateSettings: (newSettings: Partial<WebsiteSettings>) => Promise<WebsiteSettings>;
  
  // Enquiry Operations
  recordEnquiry: (enquiry: Partial<EnquiryRecord>) => Promise<EnquiryRecord>;
  updateEnquiryStatus: (id: string, status: 'pending' | 'contacted' | 'converted') => Promise<void>;
  deleteEnquiry: (id: string) => Promise<boolean>;
  
  // Admin Auth
  loginAdmin: (password: string, email: string) => Promise<boolean>;
  logoutAdmin: () => Promise<void>;
  updateAdminPassword: (currentPassword: string, newPassword: string, email?: string) => Promise<boolean>;
  requestResetOtp: (email?: string) => Promise<{ success: boolean; maskedMobile?: string; whatsappUrl?: string; otpCode?: string; error?: string }>;
  verifyOtpAndResetPassword: (otp: string, newPassword: string) => Promise<{ success: boolean; error?: string }>;

  // Global Enquiry Modal State
  isEnquiryModalOpen: boolean;
  selectedEnquiryProduct: Product | null;
  selectedVariantText: string;
  openEnquiryModal: (product?: Product | null, variantText?: string) => void;
  closeEnquiryModal: () => void;

  // Global Product Gallery Modal State
  activeGalleryProduct: Product | null;
  activeGalleryIndex: number;
  openGallery: (product: Product, initialIndex?: number) => void;
  closeGallery: () => void;

  // Search & Navigation
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  activeCategoryFilter: string;
  setActiveCategoryFilter: (catId: string) => void;
  activeDivisionFilter: 'all' | 'finished' | 'skd';
  setActiveDivisionFilter: (div: 'all' | 'finished' | 'skd') => void;
}

const CatalogueContext = createContext<CatalogueContextType | undefined>(undefined);

export const CatalogueProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  // Catalog records come only from the configured API/database. Browser storage
  // can be stale across deployments and must not act as a second catalogue.
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const categoryVersionsRef = useRef<Record<string, string>>({});

  const [settings, setSettings] = useState<WebsiteSettings>(() => {
    let base = initialSettings;
    try {
      const saved = safeLocalStorage.getItem('hoc_settings');
      if (saved) {
        base = { ...initialSettings, ...JSON.parse(saved) }; 
      }
    } catch (e) {
      console.warn('CatalogueContext settings state init fallback:', e);
    }
    if (base.hocDivisionPoint1 === '36 Catalogue Models ready for rapid project dispatch') {
      base.hocDivisionPoint1 = 'Complete Catalogue Models ready for rapid project dispatch';
    }
    if (base.heroExploreBtnText === 'Explore All 36+ Products') {
      base.heroExploreBtnText = 'Explore All Products';
    }
    const shortTemplate = 'Hello!  Lacto Enterprise,\n\nI am interested in your Products \n\nPlease share your Products catelogue.\n\nThank you.';
    if (!base.whatsappTemplate || base.whatsappTemplate.includes('I am interested in inquiry for:') || base.whatsappTemplate.includes('Hello HOC Light & Lacto Enterprise')) {
      base.whatsappTemplate = shortTemplate;
    }
    const CURRENT_LAYOUT_VERSION = 3;
    if (!base.homepageLayoutVersion || base.homepageLayoutVersion < CURRENT_LAYOUT_VERSION) {
      base.homepageLayoutVersion = CURRENT_LAYOUT_VERSION;
      base.homeShowHero = true;
      base.homeShowHeroCarousel = true;
      base.homeShowCategories = false;
      base.homeShowFeaturedProducts = true;

      base.homeShowDualBrand = false;
      base.homeShowHocCard = false;
      base.homeShowLactoCard = false;
      base.homeShowAdvantage = false;
      base.homeShowB2BBanner = false;
      base.showWhyChooseSection = false;
      base.showTransportCallout = false;
      base.footerShowValueHighlights = false;
      base.homeShowHeroThumbnails = false;
      safeLocalStorage.setItem('hoc_settings', JSON.stringify(base));
    }
    return base;
  });

  const [enquiries, setEnquiries] = useState<EnquiryRecord[]>(() => {
    try {
      const adminToken = safeLocalStorage.getItem('hoc_admin_token') || safeSessionStorage.getItem('hoc_admin_token');
      if (!adminToken) return [];
      const saved = safeLocalStorage.getItem('hoc_enquiries');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {
      console.warn('CatalogueContext enquiries state init fallback:', e);
    }
    return [];
  });

  const [adminUser, setAdminUser] = useState<AdminUser | null>(() => {
    try {
      const token = safeLocalStorage.getItem('hoc_admin_token');
      const user = safeLocalStorage.getItem('hoc_admin_user');
      if (token && user) {
        return JSON.parse(user);
      }
    } catch (e) {
      console.warn('CatalogueContext adminUser state init fallback:', e);
    }
    return null;
  });

  const [loading, setLoading] = useState(false);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [settingsRemoteLoaded, setSettingsRemoteLoaded] = useState(false);
  const [startupDataReady, setStartupDataReady] = useState(false);
  const [isEnquiryModalOpen, setIsEnquiryModalOpen] = useState(false);
  const [selectedEnquiryProduct, setSelectedEnquiryProduct] = useState<Product | null>(null);
  const [selectedVariantText, setSelectedVariantText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategoryFilter, setActiveCategoryFilter] = useState('all');
  const [activeDivisionFilter, setActiveDivisionFilter] = useState<'all' | 'finished' | 'skd'>('all');

  // Product Gallery Modal State
  const [activeGalleryProduct, setActiveGalleryProduct] = useState<Product | null>(null);
  const [activeGalleryIndex, setActiveGalleryIndex] = useState<number>(0);

  const lastKnownRevisionRef = React.useRef<number>(0);
  const lastKnownRevisionAtRef = React.useRef<string>('');

  // Fetch remote data from server
  const remoteDataRequestRef = React.useRef<Promise<void> | null>(null);
  const settingsMutationVersionRef = React.useRef(0);

  const fetchRemoteData = useCallback(() => {
    if (remoteDataRequestRef.current) return remoteDataRequestRef.current;

    const requestSettingsVersion = settingsMutationVersionRef.current;
    const request = (async () => {
        try {
          const adminToken = safeLocalStorage.getItem('hoc_admin_token') || safeSessionStorage.getItem('hoc_admin_token');
          const authHeaders: Record<string, string> = adminToken ? { 'Authorization': `Bearer ${adminToken}` } : {};

          const settingsFetchOptions: RequestInit = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
            ? { signal: AbortSignal.timeout(10000) }
            : {};
          const settingsPromise = fetch('/api/settings', settingsFetchOptions)
            .then(response => response.ok ? response.json() : null)
            .then(remoteSettings => {
              if (!remoteSettings) return;
              const normalizedSettings = { ...remoteSettings };
              if (normalizedSettings.hocDivisionPoint1 === '36 Catalogue Models ready for rapid project dispatch') {
                normalizedSettings.hocDivisionPoint1 = 'Complete Catalogue Models ready for rapid project dispatch';
              }
              if (normalizedSettings.heroExploreBtnText === 'Explore All 36+ Products') {
                normalizedSettings.heroExploreBtnText = 'Explore All Products';
              }
              if (!normalizedSettings.whatsappTemplate || normalizedSettings.whatsappTemplate.includes('I am interested in inquiry for:') || normalizedSettings.whatsappTemplate.includes('Hello HOC Light & Lacto Enterprise')) {
                normalizedSettings.whatsappTemplate = 'Hello!  Lacto Enterprise,\\n\\nI am interested in your Products \\n\\nPlease share your Products catelogue.\\n\\nThank you.';
              }
              if (requestSettingsVersion !== settingsMutationVersionRef.current) return;
              setSettings(normalizedSettings);
              setSettingsRemoteLoaded(true);
              safeLocalStorage.setItem('hoc_settings', JSON.stringify(normalizedSettings));
            })
            .catch(err => console.warn('Website settings unavailable; safe theme fallback will be used:', err))
            .finally(() => { setSettingsLoaded(true); setSettingsRemoteLoaded(true); });

          const [prodRes, catRes] = await Promise.allSettled([
            fetch('/api/products', { headers: authHeaders }).then(r => r.ok ? r.json() : null),
            fetch('/api/categories').then(async r => {
              const data = r.ok ? await r.json() : null;
              try { categoryVersionsRef.current = JSON.parse(r.headers.get('X-Catalogue-Version-Map') || '{}'); } catch { categoryVersionsRef.current = {}; }
              return data;
            })
          ]);

          if (prodRes.status === 'fulfilled' && prodRes.value && prodRes.value.length > 0) {
            setProducts(prodRes.value);
            safeLocalStorage.setItem('hoc_products', JSON.stringify(prodRes.value));
          }
          if (catRes.status === 'fulfilled' && catRes.value && catRes.value.length > 0) {
            setCategories(catRes.value);
            safeLocalStorage.setItem('hoc_categories', JSON.stringify(catRes.value));
          }
          setStartupDataReady(true);
          // Enquiries are only needed by Admin summaries and the enquiry pages.
          // Their full response can be large, so start that read after the
          // catalogue has rendered instead of making it block app readiness.
          window.setTimeout(() => {
            const enquiriesRequest = adminToken
              ? fetch('/api/enquiries', { headers: authHeaders }).then(r => r.ok ? r.json() : [])
              : Promise.resolve([]);
            void enquiriesRequest.then(remoteEnquiries => {
              if (!remoteEnquiries) return;
              setEnquiries(remoteEnquiries);
              safeLocalStorage.setItem('hoc_enquiries', JSON.stringify(remoteEnquiries));
            }).catch(err => console.warn('Enquiries are not available yet; the current screen remains usable:', err));
          }, 0);
          // Keep the shared request in flight until settings also settles.
          await settingsPromise;
        } catch (err) {
          console.warn('API sync fallback to local store:', err);
          setSettingsLoaded(true);
          setSettingsRemoteLoaded(true);
          setStartupDataReady(true);
        }
    })();
    const trackedRequest = request.finally(() => {
      if (remoteDataRequestRef.current === trackedRequest) remoteDataRequestRef.current = null;
    });
    remoteDataRequestRef.current = trackedRequest;
    return trackedRequest;
  }, []);

  // Initial load
  useEffect(() => {
    fetchRemoteData();
  }, [fetchRemoteData]);

  // A user pull-to-refresh refreshes shared catalogue state without reloading the app shell.
  useEffect(() => onManualAppRefresh(() => { void fetchRemoteData(); }), [fetchRemoteData]);

  // Use targeted revision events for active synchronization and retain a slower
  // revision poll as recovery when the event stream is unavailable.
  useEffect(() => {
    let checking = false;
    let disposed = false;
    const checkDbVersion = async () => {
      if (checking || disposed) return;
      checking = true;
      try {
        const res = await fetch('/api/db-version', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          const revisionAt = String(data.lastModified || '');
          const serverRestarted = Boolean(revisionAt && lastKnownRevisionAtRef.current
            && revisionAt > lastKnownRevisionAtRef.current);
          if (Number.isFinite(data.revision) && (serverRestarted || data.revision > lastKnownRevisionRef.current)) {
            const previousRevision = lastKnownRevisionRef.current;
            lastKnownRevisionRef.current = data.revision;
            if (revisionAt) lastKnownRevisionAtRef.current = revisionAt;
            if (previousRevision > 0) {
              await fetchRemoteData();
              publishDatabaseRevision(data.revision, revisionAt);
            }
          }
        }
      } catch {
        // Network failures are transient; keep the current screen and try next interval.
      } finally {
        checking = false;
      }
    };

    const onDatabaseRevision = (event: Event) => {
      if (disposed) return;
      const detail = (event as CustomEvent<{ revision?: number; lastModified?: string; domains?: string[] }>).detail;
      const revision = Number(detail?.revision);
      const previousRevision = lastKnownRevisionRef.current;
      const revisionAt = String(detail?.lastModified || '');
      const serverRestarted = Boolean(revisionAt && lastKnownRevisionAtRef.current
        && revisionAt > lastKnownRevisionAtRef.current);
      if (Number.isFinite(revision)) {
        if (previousRevision > 0 && !serverRestarted && revision <= previousRevision) return;
        lastKnownRevisionRef.current = revision;
        if (revisionAt) lastKnownRevisionAtRef.current = revisionAt;
      }
      const domains = detail?.domains;
      if (Array.isArray(domains) && !domains.includes('global')
        && !domains.some(domain => ['catalogue', 'enquiries', 'settings'].includes(domain))) return;
      if (previousRevision > 0) void fetchRemoteData();
    };

    window.addEventListener('hoc-database-revision', onDatabaseRevision);
    void checkDbVersion();
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void checkDbVersion();
    }, 30000);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void checkDbVersion();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      disposed = true;
      window.clearInterval(interval);
      window.removeEventListener('hoc-database-revision', onDatabaseRevision);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [fetchRemoteData]);

  // Save to safeLocalStorage whenever local states update
  useEffect(() => {
    safeLocalStorage.setItem('hoc_products', JSON.stringify(products));
  }, [products]);

  useEffect(() => {
    safeLocalStorage.setItem('hoc_categories', JSON.stringify(categories));
  }, [categories]);

  useEffect(() => {
    safeLocalStorage.setItem('hoc_settings', JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    safeLocalStorage.setItem('hoc_enquiries', JSON.stringify(enquiries));
  }, [enquiries]);

  // Global Enquiry Modal
  const openEnquiryModal = useCallback((product?: Product | null, variantText?: string) => {
    setSelectedEnquiryProduct(product || null);
    setSelectedVariantText(variantText || '');
    setIsEnquiryModalOpen(true);
  }, []);

  const closeEnquiryModal = useCallback(() => {
    setIsEnquiryModalOpen(false);
    setSelectedEnquiryProduct(null);
    setSelectedVariantText('');
  }, []);

  // Global Product Gallery Modal
  const openGallery = useCallback((product: Product, initialIndex: number = 0) => {
    setActiveGalleryProduct(product);
    setActiveGalleryIndex(initialIndex);
  }, []);

  const closeGallery = useCallback(() => {
    setActiveGalleryProduct(null);
    setActiveGalleryIndex(0);
  }, []);

  // Product Actions
  const addProduct = async (productData: Partial<Product>): Promise<Product> => {
    const newProd: Product = {
      id: productData.id || `prod-${Date.now()}`,
      modelNumber: productData.modelNumber || 'NEW-MODEL',
      name: productData.name || 'New Luminaire',
      slug: productData.slug || `new-luminaire-${Date.now()}`,
      categoryId: productData.categoryId || (categories[0]?.id || 'cat-cob'),
      categoryName: categories.find(c => c.id === productData.categoryId)?.name || 'COB Lights',
      shortDescription: productData.shortDescription || '',
      description: productData.description || '',
      mainImage: productData.mainImage || '',
      images: productData.images || [],
      status: productData.status || 'active',
      featured: productData.featured || false,
      displayOrder: products.length + 1,
      wattage: productData.wattage || '',
      cct: productData.cct || '',
      shape: productData.shape || 'Round',
      ledType: productData.ledType || 'COB Chip',
      bodyColor: productData.bodyColor || '',
      reflectorColor: productData.reflectorColor || '',
      beamAngle: productData.beamAngle || '36°',
      cri: productData.cri || '≥ 80',
      driverOption: productData.driverOption || '',
      brightness: productData.brightness || '130 Lumens Per Watt',
      bodyMaterial: productData.bodyMaterial || 'Aluminium Die-Casting',
      variants: productData.variants || [],
      variantColumns: productData.variantColumns || [],
      specifications: productData.specifications || [],
      features: productData.features || [],
      viewsCount: 0,
      enquiriesCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setProducts(prev => [newProd, ...prev]);

    try {
      const res = await fetch('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newProd)
      });
      if (res.ok) {
        const saved: Product = await res.json();
        setProducts(prev => {
          const next = prev.map(p => p.id === newProd.id ? saved : p);
          try { localStorage.setItem('hoc_products', JSON.stringify(next)); } catch (e) {}
          return next;
        });
        return saved;
      }
    } catch (e) {
      console.warn('Saved product locally');
    }

    return newProd;
  };

  const updateProduct = async (idOrProduct: string | Product, updates?: Partial<Product>): Promise<Product> => {
    const id = typeof idOrProduct === 'string' ? idOrProduct : idOrProduct.id;
    const diff = typeof idOrProduct === 'string' ? (updates || {}) : idOrProduct;
    const expectedUpdatedAt = products.find(product => product.id === id)?.updatedAt;

    let updatedProduct: Product | undefined;
    setProducts(prev => prev.map(p => {
      if (p.id === id) {
        updatedProduct = { ...p, ...diff, updatedAt: new Date().toISOString() };
        return updatedProduct;
      }
      return p;
    }));

    try {
      const res = await fetch(`/api/products/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...(expectedUpdatedAt ? { 'If-Match': `"${expectedUpdatedAt}"` } : {}) },
        body: JSON.stringify(diff)
      });
      if (res.status === 409) {
        const refreshed = await fetch('/api/products').then(response => response.ok ? response.json() : null);
        if (refreshed) setProducts(refreshed);
        const conflict = new Error('Product changed since it was loaded. Refresh and retry.');
        (conflict as any).status = 409;
        throw conflict;
      }
      if (res.ok) {
        const saved: Product = await res.json();
        setProducts(prev => {
          const next = prev.map(p => p.id === id ? saved : p);
          try { localStorage.setItem('hoc_products', JSON.stringify(next)); } catch (e) {}
          return next;
        });
        return saved;
      }
    } catch (e) {
      if ((e as any)?.status === 409) throw e;
      console.warn('Updated product locally');
    }

    return updatedProduct || (diff as Product);
  };

  const deleteProduct = async (id: string): Promise<boolean> => {
    const expectedUpdatedAt = products.find(product => product.id === id)?.updatedAt;
    setProducts(prev => prev.filter(p => p.id !== id));
    try {
      const response = await fetch(`/api/products/${id}`, { method: 'DELETE', headers: expectedUpdatedAt ? { 'If-Match': `"${expectedUpdatedAt}"` } : {} });
      if (response.status === 409) {
        const refreshed = await fetch('/api/products').then(result => result.ok ? result.json() : null);
        if (refreshed) setProducts(refreshed);
        return false;
      }
    } catch (e) {
      console.warn('Deleted product locally');
    }
    return true;
  };

  const duplicateProduct = async (id: string): Promise<Product> => {
    const target = products.find(p => p.id === id);
    if (!target) throw new Error('Product not found');

    const copy: Product = {
      ...JSON.parse(JSON.stringify(target)),
      id: `prod-${Date.now()}`,
      name: `${target.name} (Copy)`,
      slug: `${target.slug}-copy-${Date.now().toString().slice(-4)}`,
      displayOrder: products.length + 1,
      viewsCount: 0,
      enquiriesCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    setProducts(prev => [...prev, copy]);

    try {
      await fetch(`/api/products/${id}/duplicate`, { method: 'POST' });
    } catch (e) {
      console.warn('Duplicated product locally');
    }

    return copy;
  };

  const toggleProductStatus = async (id: string): Promise<Product> => {
    const target = products.find(p => p.id === id);
    const newStatus = target?.status === 'active' ? 'hidden' : 'active';
    return updateProduct(id, { status: newStatus });
  };

  const reorderProducts = async (orderedIds: string[]): Promise<boolean> => {
    setProducts(prev => {
      const copy = [...prev];
      copy.sort((a, b) => {
        const indexA = orderedIds.indexOf(a.id);
        const indexB = orderedIds.indexOf(b.id);
        if (indexA === -1 || indexB === -1) return 0;
        return indexA - indexB;
      });
      return copy.map((item, idx) => ({ ...item, displayOrder: idx + 1 }));
    });

    try {
      await fetch('/api/products/reorder', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderedIds })
      });
    } catch (e) {
      console.warn('Reordered locally');
    }

    return true;
  };

  const clearAllProductConfigurations = async (): Promise<void> => {
    const updated = products.map(p => ({
      ...p,
      shape: '',
      bodyColor: '',
      reflectorColor: '',
      wattage: '',
      cct: '',
      driverOption: '',
      availableShapes: [],
      availableBodyColors: [],
      availableReflectorColors: [],
      availableWattages: [],
      availableCcts: [],
      availableDrivers: [],
      variants: Array.isArray(p.variants) ? p.variants.map(v => ({ ...v, watt: '' })) : [],
      specifications: Array.isArray(p.specifications) ? p.specifications.filter(s => {
        const name = (s.name || '').trim().toLowerCase();
        return !['shape', 'body color', 'reflector color', 'reflector', 'wattage', 'voltage', 'cct', 'driver option', 'driver', 'led driver', 'led color'].includes(name);
      }) : []
    }));
    setProducts(updated);
    if (typeof window !== 'undefined') {
      localStorage.setItem('hoc_products', JSON.stringify(updated));
    }
    try {
      await fetch('/api/products/clear-configurations', { method: 'POST' });
    } catch (e) {
      console.warn('Failed to post clear-configurations to server:', e);
    }
  };

  // Category Actions
  const addCategory = async (catData: Partial<Category>): Promise<Category> => {
    const newCat: Category = {
      id: catData.id || `cat-${Date.now()}`,
      name: catData.name || 'New Category',
      slug: catData.slug || `category-${Date.now()}`,
      description: catData.description || '',
      displayOrder: categories.length + 1,
    };

    setCategories(prev => [...prev, newCat]);
    try {
      const response = await fetch('/api/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newCat)
      });
      const version = response.headers.get('ETag')?.replace(/^"|"$/g, '');
      if (version) categoryVersionsRef.current[newCat.id] = version;
    } catch (e) {
      console.warn('Saved category locally');
    }
    return newCat;
  };

  const updateCategory = async (id: string, updates: Partial<Category>): Promise<Category> => {
    const expectedVersion = categoryVersionsRef.current[id];
    let updated: Category | undefined;
    setCategories(prev => prev.map(c => {
      if (c.id === id) {
        updated = { ...c, ...updates };
        return updated;
      }
      return c;
    }));

    try {
      const response = await fetch(`/api/categories/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...(expectedVersion ? { 'If-Match': `"${expectedVersion}"` } : {}) },
        body: JSON.stringify(updates)
      });
      if (response.status === 409) {
        const refreshed = await fetch('/api/categories').then(result => result.ok ? result.json() : null);
        if (refreshed) setCategories(refreshed);
        const conflict = new Error('Category changed since it was loaded. Refresh and retry.');
        (conflict as any).status = 409;
        throw conflict;
      }
      if (response.ok) {
        const saved: Category = await response.json();
        const version = response.headers.get('ETag')?.replace(/^"|"$/g, '');
        if (version) categoryVersionsRef.current[id] = version;
        setCategories(prev => prev.map(category => category.id === id ? saved : category));
        return saved;
      }
    } catch (e) {
      if ((e as any)?.status === 409) throw e;
      console.warn('Updated category locally');
    }

    return updated || (updates as Category);
  };

  const deleteCategory = async (id: string): Promise<boolean> => {
    setCategories(prev => prev.filter(c => c.id !== id));
    try {
      const expectedVersion = categoryVersionsRef.current[id];
      const response = await fetch(`/api/categories/${id}`, { method: 'DELETE', headers: expectedVersion ? { 'If-Match': `"${expectedVersion}"` } : {} });
      if (response.status === 409) {
        const refreshed = await fetch('/api/categories').then(result => result.ok ? result.json() : null);
        if (refreshed) setCategories(refreshed);
        return false;
      }
      if (response.ok) delete categoryVersionsRef.current[id];
    } catch (e) {
      console.warn('Deleted category locally');
    }
    return true;
  };

  // Settings Actions
  const updateSettings = async (newSettings: Partial<WebsiteSettings>): Promise<WebsiteSettings> => {
    const mutationVersion = ++settingsMutationVersionRef.current;
    try {
      const token = safeLocalStorage.getItem('hoc_admin_token') || safeLocalStorage.getItem('hoc_member_token') || '';
      const response = await fetch('/api/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}`, 'x-auth-token': token } : {})
        },
        body: JSON.stringify(newSettings)
      });
      if (response.status === 204) {
        throw new Error('Settings were not saved.');
      }
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result.message || result.error || `Settings save failed (HTTP ${response.status}).`);
      }
      const savedSettings: WebsiteSettings = { ...settings, ...newSettings, ...(result && typeof result === 'object' ? result as Partial<WebsiteSettings> : {}) };
      if (mutationVersion === settingsMutationVersionRef.current) {
        setSettings(savedSettings);
        setSettingsLoaded(true);
        setSettingsRemoteLoaded(true);
        safeLocalStorage.setItem('hoc_settings', JSON.stringify(savedSettings));
      }
      return savedSettings;
    } catch (e) {
      console.error('Settings were not saved to the server:', e);
      throw e;
    }
  };

  // Enquiry Actions
  const recordEnquiry = async (enqData: Partial<EnquiryRecord>): Promise<EnquiryRecord> => {
    const newEnquiry: EnquiryRecord = {
      id: `enq-${Date.now()}`,
      productName: enqData.productName || 'General Catalogue Inquiry',
      modelNumber: enqData.modelNumber || 'HOC-GENERAL',
      productId: enqData.productId,
      selectedVariant: enqData.selectedVariant,
      customerName: enqData.customerName || 'B2B Client',
      customerPhone: enqData.customerPhone || '',
      customerEmail: enqData.customerEmail || '',
      companyName: enqData.companyName || '',
      city: enqData.city || '',
      message: enqData.message || '',
      date: new Date().toLocaleDateString('en-GB'),
      time: new Date().toLocaleTimeString('en-GB'),
      createdAt: new Date().toISOString(),
      source: enqData.source || 'Website Catalogue',
      device: typeof navigator !== 'undefined' && /Mobi|Android/i.test(navigator.userAgent) ? 'Mobile' : 'Desktop',
      status: 'pending'
    };

    setEnquiries(prev => [newEnquiry, ...prev]);

    // increment enquiriesCount on product
    if (newEnquiry.productId) {
      setProducts(prev => prev.map(p => {
        if (p.id === newEnquiry.productId) {
          return { ...p, enquiriesCount: (p.enquiriesCount || 0) + 1 };
        }
        return p;
      }));
    }

    try {
      await fetch('/api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newEnquiry)
      });
    } catch (e) {
      console.warn('Recorded enquiry locally');
    }

    return newEnquiry;
  };

  const updateEnquiryStatus = async (id: string, status: 'pending' | 'contacted' | 'converted'): Promise<void> => {
    setEnquiries(prev => prev.map(e => e.id === id ? { ...e, status } : e));
    try {
      await fetch(`/api/enquiries/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
    } catch (e) {
      console.warn('Updated enquiry status locally');
    }
  };

  const deleteEnquiry = async (id: string): Promise<boolean> => {
    const targetId = String(id).trim();
    try {
      const response = await fetch(`/api/enquiries/${encodeURIComponent(targetId)}`, { method: 'DELETE' });
      if (!response.ok) return false;
      setEnquiries(prev => {
        const updated = prev.filter(e => String(e.id).trim() !== targetId && e.id !== id);
        try {
          localStorage.setItem('hoc_enquiries', JSON.stringify(updated));
        } catch (err) {}
        return updated;
      });
      return true;
    } catch (e) {
      console.warn('Could not remove inquiry');
      return false;
    }
  };

  // Administrator login always uses the configured account identifier.
  const loginAdmin = async (password: string, emailOrMobile: string): Promise<boolean> => {
    const cleanPass = password?.trim() || '';
    const cleanIdentifier = emailOrMobile?.trim() || '';

    if (!cleanIdentifier || !cleanPass) {
      return false;
    }

    try {
      const accessWindow = await fetch('/api/auth/login-window', { cache: 'no-store' });
      if (accessWindow.status === 204) return false;
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: cleanIdentifier, email: cleanIdentifier, password: cleanPass })
      });

      if (res.ok) {
        const data = await res.json();
        setAdminUser(data.user);
        
        // Securely purge all customer, sales rep, and staff member authentication tokens on the device
        localStorage.removeItem('hoc_customer_token');
        localStorage.removeItem('hoc_customer_user');
        localStorage.removeItem('hoc_customer_rep');
        localStorage.removeItem('hoc_rep_token');
        localStorage.removeItem('hoc_rep_user');
        localStorage.removeItem('hoc_member_token');
        localStorage.removeItem('hoc_member_user');
        localStorage.removeItem('hoc_member_role');
        sessionStorage.removeItem('hoc_customer_token');
        sessionStorage.removeItem('hoc_customer_user');
        sessionStorage.removeItem('hoc_customer_rep');
        sessionStorage.removeItem('hoc_rep_token');
        sessionStorage.removeItem('hoc_rep_user');

        localStorage.setItem('hoc_admin_token', data.token);
        localStorage.setItem('hoc_admin_user', JSON.stringify(data.user));
        setTimeout(() => { fetchRemoteData(); }, 50);
        return true;
      }

      return false;
    } catch (e) {
      console.warn('Administrator authentication service is unavailable.');
      return false;
    }

    return false;
  };

  const logoutAdmin = async () => {
    const token = safeLocalStorage.getItem('hoc_admin_token') || safeSessionStorage.getItem('hoc_admin_token');
    if (token) {
      try {
        const response = await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'x-auth-token': token }
        });
        if (!response.ok) { window.dispatchEvent(new CustomEvent('hoc:session-unavailable')); return; }
      } catch {
        window.dispatchEvent(new CustomEvent('hoc:session-unavailable'));
        return;
      }
    }
    setAdminUser(null);
    setEnquiries([]);
    safeLocalStorage.removeItem('hoc_enquiries');
    localStorage.removeItem('hoc_admin_token');
    localStorage.removeItem('hoc_admin_user');
    localStorage.removeItem('hoc_customer_token');
    localStorage.removeItem('hoc_customer_user');
    localStorage.removeItem('hoc_customer_rep');
    localStorage.removeItem('hoc_rep_token');
    localStorage.removeItem('hoc_rep_user');
    localStorage.removeItem('hoc_member_token');
    localStorage.removeItem('hoc_member_user');
    localStorage.removeItem('hoc_member_role');
    sessionStorage.removeItem('hoc_customer_token');
    sessionStorage.removeItem('hoc_customer_user');
    sessionStorage.removeItem('hoc_customer_rep');
    sessionStorage.removeItem('hoc_rep_token');
    sessionStorage.removeItem('hoc_rep_user');
    sessionStorage.removeItem('hoc_admin_token');
    sessionStorage.removeItem('hoc_admin_user');
    sessionStorage.removeItem('hoc_member_token');
    sessionStorage.removeItem('hoc_member_user');
    sessionStorage.removeItem('hoc_member_role');
    window.location.hash = '';
    setTimeout(() => {
      fetchRemoteData();
    }, 50);
  };

  const updateAdminPassword = async (currentPassword: string, newPassword: string, email?: string): Promise<boolean> => {
    try {
      const token = localStorage.getItem('hoc_admin_token') || sessionStorage.getItem('hoc_admin_token') || '';
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/auth/profile', {
        method: 'PUT',
        headers,
        body: JSON.stringify({ currentPassword, newPassword, email })
      });
      if (res.ok) {
        return true;
      }
      return false;
    } catch (e) {
      console.error('Failed to update admin password on server:', e);
      return false;
    }
  };

  const requestResetOtp = async (email = 'admin@hoclighting.com'): Promise<{ success: boolean; maskedMobile?: string; whatsappUrl?: string; error?: string }> => {
    try {
      const res = await fetch('/api/auth/admin/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, identifier: email })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        return {
          success: true,
          maskedMobile: data.maskedMobile,
          whatsappUrl: data.whatsappUrl
        };
      }
      return { success: false, error: data.error || 'Failed to request OTP.' };
    } catch (e) {
      return { success: false, error: 'Network error while requesting OTP.' };
    }
  };

  const verifyOtpAndResetPassword = async (otp: string, newPassword: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/auth/admin/verify-otp-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ otp, newPassword })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        return { success: true };
      }
      return { success: false, error: data.error || 'Invalid or expired OTP code.' };
    } catch (e) {
      return { success: false, error: 'Network error while verifying OTP.' };
    }
  };

  return (
    <CatalogueContext.Provider
      value={{
        products,
        categories,
        setCategories,
        settings,
        enquiries,
        adminUser,
        isAdminAuthenticated: !!adminUser,
        loading,
        settingsLoaded,
        settingsRemoteLoaded,
        startupDataReady,
        addProduct,
        updateProduct,
        deleteProduct,
        duplicateProduct,
        toggleProductStatus,
        reorderProducts,
        clearAllProductConfigurations,
        addCategory,
        updateCategory,
        deleteCategory,
        updateSettings,
        recordEnquiry,
        updateEnquiryStatus,
        deleteEnquiry,
        loginAdmin,
        logoutAdmin,
        updateAdminPassword,
        requestResetOtp,
        verifyOtpAndResetPassword,
        isEnquiryModalOpen,
        selectedEnquiryProduct,
        selectedVariantText,
        openEnquiryModal,
        closeEnquiryModal,
        activeGalleryProduct,
        activeGalleryIndex,
        openGallery,
        closeGallery,
        searchQuery,
        setSearchQuery,
        activeCategoryFilter,
        setActiveCategoryFilter,
        activeDivisionFilter,
        setActiveDivisionFilter,
      }}
    >
      {children}
    </CatalogueContext.Provider>
  );
};

export const useCatalogue = () => {
  const context = useContext(CatalogueContext);
  if (!context) {
    throw new Error('useCatalogue must be used within a CatalogueProvider');
  }
  return context;
};

