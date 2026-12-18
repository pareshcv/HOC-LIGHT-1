import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { Product, WishlistItem } from '../types';
import { useCustomerAuth } from './CustomerAuthContext';
import { Check, ShoppingCart, X } from 'lucide-react';
import { safeLocalStorage } from '../utils/safeStorage';

export interface WishlistAddOptions {
  supplyMode?: 'finished' | 'skd' | 'housing';
  supplyPrefix?: string;
  quantity?: number;
  configSummary?: string;
  formattedLine?: string;
  selectedWattage?: string;
  selectedShape?: string;
  selectedBodyColor?: string;
  selectedReflector?: string;
  selectedCct?: string;
  selectedDriver?: string;
  customUnit?: string;
}

export interface CartTargetCustomer {
  id?: string;
  shopName: string;
  contactName?: string;
  city: string;
  mobile: string;
  isRegistered?: boolean;
}

export interface CartToastState {
  id: number;
  message: string;
}

interface WishlistContextType {
  wishlist: WishlistItem[];
  wishlistCount: number;
  targetCustomer: CartTargetCustomer | null;
  setTargetCustomer: (customer: CartTargetCustomer | null) => void;
  addToWishlist: (product: Product, options?: WishlistAddOptions) => boolean;
  addMultipleToWishlist: (items: Array<{ product: Product; options?: WishlistAddOptions }>) => boolean;
  removeFromWishlist: (productId: string) => void;
  updateWishlistItemQuantity: (productId: string, quantity: number) => void;
  adjustWishlistItemQuantity: (productId: string, delta: number) => void;
  toggleWishlist: (product: Product, options?: WishlistAddOptions) => boolean;
  isInWishlist: (productId: string) => boolean;
  clearWishlist: () => void;
  isWishlistOpen: boolean;
  openWishlist: () => void;
  closeWishlist: () => void;
  cartToast: CartToastState | null;
  showCartToast: (message?: string) => void;
  hideCartToast: () => void;
}

const WishlistContext = createContext<WishlistContextType | undefined>(undefined);

export const WishlistProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, salesRepUser, isAuthenticated, openAuthModal, role } = useCustomerAuth();
  const [wishlist, setWishlist] = useState<WishlistItem[]>([]);
  const [targetCustomer, setTargetCustomerState] = useState<CartTargetCustomer | null>(null);
  const [isWishlistOpen, setIsWishlistOpen] = useState(false);
  const [cartToast, setCartToast] = useState<CartToastState | null>(null);
  const toastTimerRef = useRef<any>(null);

  const hideCartToast = () => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setCartToast(null);
  };

  const showCartToast = (message: string = 'Your item added in cart') => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setCartToast({ id: Date.now(), message });
    toastTimerRef.current = setTimeout(() => {
      setCartToast(null);
      toastTimerRef.current = null;
    }, 3000);
  };

  // Storage key is scoped to logged in user so each user has their private wishlist
  const isRepOrAdmin = Boolean(salesRepUser || role === 'sales_rep' || role === 'admin');
  const userKey = currentUser 
    ? `hoc_wishlist_cust_${currentUser.id}` 
    : (salesRepUser ? `hoc_wishlist_rep_${salesRepUser.id}` : (isRepOrAdmin ? 'hoc_wishlist_admin' : 'hoc_wishlist_guest'));

  const targetCustomerKey = `${userKey}_target_cust`;

  useEffect(() => {
    try {
      const stored = safeLocalStorage.getItem(userKey);
      const parsed = stored ? JSON.parse(stored) : [];
      const savedItems = Array.isArray(parsed) ? parsed : [];
      setWishlist(savedItems);
      if (savedItems.length === 0) {
        safeLocalStorage.removeItem(targetCustomerKey);
        setTargetCustomerState(null);
      }
    } catch (e) {
      console.error('Error loading wishlist from storage:', e);
      setWishlist([]);
    }

    try {
      const storedTarget = safeLocalStorage.getItem(targetCustomerKey);
      if (storedTarget) {
        const parsedItems = JSON.parse(safeLocalStorage.getItem(userKey) || '[]');
        if (Array.isArray(parsedItems) && parsedItems.length > 0) setTargetCustomerState(JSON.parse(storedTarget));
        else { safeLocalStorage.removeItem(targetCustomerKey); setTargetCustomerState(null); }
      } else {
        setTargetCustomerState(null);
      }
    } catch (e) {
      console.error('Error loading target customer from storage:', e);
      setTargetCustomerState(null);
    }
  }, [userKey, targetCustomerKey]);

  const saveWishlist = (items: WishlistItem[]) => {
    setWishlist(items);
    try {
      localStorage.setItem(userKey, JSON.stringify(items));
      if (items.length === 0) {
        localStorage.removeItem(targetCustomerKey);
        setTargetCustomerState(null);
      }
    } catch (e) {
      console.error('Error saving wishlist:', e);
    }
  };

  const setTargetCustomer = (cust: CartTargetCustomer | null) => {
    setTargetCustomerState(cust);
    try {
      if (cust) {
        localStorage.setItem(targetCustomerKey, JSON.stringify(cust));
      } else {
        localStorage.removeItem(targetCustomerKey);
      }
    } catch (e) {
      console.error('Error saving target customer:', e);
    }
  };

  const isInWishlist = (productId: string): boolean => {
    return wishlist.some(p => p.id === productId || p.wishlistId === productId);
  };

  const addToWishlist = (product: Product, options?: WishlistAddOptions): boolean => {
    const isSpecialRole = Boolean(salesRepUser || role === 'sales_rep' || role === 'admin');
    
    // Check if user is authenticated (Customer, Sales Rep, or Admin)
    if (!isAuthenticated && !currentUser && !isSpecialRole) {
      openAuthModal('login');
      return false;
    }

    const supplyMode = options?.supplyMode || (product.hasFinishedLight !== false ? 'finished' : (product.hasSkdKit ? 'skd' : 'housing'));
    const supplyPrefix = options?.supplyPrefix || (supplyMode === 'skd' ? 'SKD' : (supplyMode === 'housing' ? 'Housing' : 'Finish'));
    const orderQuantity = typeof options?.quantity === 'number' && !isNaN(options.quantity) && options.quantity > 0
      ? Math.round(options.quantity)
      : (parseInt(String(options?.quantity || '1').replace(/[^0-9]/g, ''), 10) || 1);

    const cleanWatt = options?.selectedWattage?.trim() || (product.wattage ? product.wattage.split(/[\/,]/)[0].trim() : '');
    const cleanShape = options?.selectedShape?.trim() || (product.shape ? product.shape.split(/[\/,]/)[0].trim() : '');
    const cleanBody = options?.selectedBodyColor?.trim() || (product.bodyColor ? product.bodyColor.split(/[\/,]/)[0].trim() : '');
    const cleanReflector = options?.selectedReflector?.trim() || (product.reflectorColor ? product.reflectorColor.split(/[\/,]/)[0].trim() : '');
    const cleanCct = options?.selectedCct?.trim() || (product.cct ? product.cct.split(/[\/,]/)[0].trim() : '');
    const cleanDriver = options?.selectedDriver?.trim() || (product.driverOption ? product.driverOption.split(/[\/,]/)[0].trim() : '');

    let configSummary = options?.configSummary?.trim();
    if (!configSummary) {
      configSummary = [cleanWatt, cleanShape, cleanBody, cleanReflector, cleanCct, cleanDriver].filter(Boolean).join(' · ');
    } else {
      configSummary = configSummary.replace(/•?\s*\d+\s*(?:pcs|pieces)/gi, '').trim();
    }

    const itemUnit = options?.customUnit || 'Pcs';
    const formattedLine = options?.formattedLine || `${supplyPrefix} - ${product.modelNumber} - ${product.name} - ${configSummary} (${orderQuantity} ${itemUnit})`;
    const isCustom = product.id.startsWith('custom-') || product.categoryId === 'custom-factory-order';
    const uniqueWishlistId = isCustom
      ? `${product.id}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`
      : `${product.id}_${supplyMode}_${configSummary.replace(/[^a-zA-Z0-9]/g, '_')}`;

    // If an identical item already exists (and is not custom), update its quantity instead of duplicate
    const existingIndex = isCustom ? -1 : wishlist.findIndex(p => p.wishlistId === uniqueWishlistId || (p.id === product.id && p.supplyMode === supplyMode && p.configSummary === configSummary));
    if (existingIndex >= 0) {
      const updated = [...wishlist];
      const currentQty = updated[existingIndex].orderQuantity || 1;
      updated[existingIndex] = {
        ...updated[existingIndex],
        orderQuantity: currentQty + orderQuantity,
        formattedLine,
        selectedWattage: cleanWatt,
        selectedShape: cleanShape,
        selectedBodyColor: cleanBody,
        selectedReflector: cleanReflector,
        selectedCct: cleanCct,
        selectedDriver: cleanDriver,
        customUnit: options?.customUnit || updated[existingIndex].customUnit || 'Pcs'
      };
      saveWishlist(updated);
      showCartToast('Your item added in cart');
      return true;
    }

    const itemToStore: WishlistItem = {
      ...product,
      wattage: cleanWatt || product.wattage,
      shape: cleanShape || product.shape,
      cct: cleanCct || product.cct,
      bodyColor: cleanBody || product.bodyColor,
      reflectorColor: cleanReflector || product.reflectorColor,
      driverOption: cleanDriver || product.driverOption,
      selectedWattage: cleanWatt,
      selectedShape: cleanShape,
      selectedBodyColor: cleanBody,
      selectedReflector: cleanReflector,
      selectedCct: cleanCct,
      selectedDriver: cleanDriver,
      customUnit: options?.customUnit || 'Pcs',
      wishlistId: uniqueWishlistId,
      supplyMode,
      supplyPrefix,
      supplyType: supplyPrefix,
      itemType: supplyPrefix,
      orderQuantity,
      configSummary,
      formattedLine
    };

    const updated = [itemToStore, ...wishlist];
    saveWishlist(updated);
    showCartToast('Your item added in cart');
    return true;
  };

  const addMultipleToWishlist = (itemsToAdd: Array<{ product: Product; options?: WishlistAddOptions }>): boolean => {
    const isSpecialRole = Boolean(salesRepUser || role === 'sales_rep' || role === 'admin');
    if (!isAuthenticated && !currentUser && !isSpecialRole) {
      openAuthModal('login');
      return false;
    }

    if (!itemsToAdd || itemsToAdd.length === 0) return false;

    setWishlist(prevWishlist => {
      let currentList = [...prevWishlist];

      for (const { product, options } of itemsToAdd) {
        const supplyMode = options?.supplyMode || (product.hasFinishedLight !== false ? 'finished' : (product.hasSkdKit ? 'skd' : 'housing'));
        const supplyPrefix = options?.supplyPrefix || (supplyMode === 'skd' ? 'SKD' : (supplyMode === 'housing' ? 'Housing' : 'Finish'));
        const orderQuantity = typeof options?.quantity === 'number' && !isNaN(options.quantity) && options.quantity > 0
          ? Math.round(options.quantity)
          : (parseInt(String(options?.quantity || '1').replace(/[^0-9]/g, ''), 10) || 1);

        const cleanWatt = options?.selectedWattage?.trim() || (product.wattage ? product.wattage.split(/[\/,]/)[0].trim() : '');
        const cleanShape = options?.selectedShape?.trim() || (product.shape ? product.shape.split(/[\/,]/)[0].trim() : '');
        const cleanBody = options?.selectedBodyColor?.trim() || (product.bodyColor ? product.bodyColor.split(/[\/,]/)[0].trim() : '');
        const cleanReflector = options?.selectedReflector?.trim() || (product.reflectorColor ? product.reflectorColor.split(/[\/,]/)[0].trim() : '');
        const cleanCct = options?.selectedCct?.trim() || (product.cct ? product.cct.split(/[\/,]/)[0].trim() : '');
        const cleanDriver = options?.selectedDriver?.trim() || (product.driverOption ? product.driverOption.split(/[\/,]/)[0].trim() : '');

        let configSummary = options?.configSummary?.trim();
        if (!configSummary) {
          configSummary = [cleanWatt, cleanShape, cleanBody, cleanReflector, cleanCct, cleanDriver].filter(Boolean).join(' · ');
        } else {
          configSummary = configSummary.replace(/•?\s*\d+\s*(?:pcs|pieces)/gi, '').trim();
        }

        const itemUnit = options?.customUnit || 'Pcs';
        const formattedLine = options?.formattedLine || `${supplyPrefix} - ${product.modelNumber} - ${product.name} - ${configSummary} (${orderQuantity} ${itemUnit})`;
        // For custom products, guarantee unique wishlistId so rows never merge
        const isCustom = product.id.startsWith('custom-') || product.categoryId === 'custom-factory-order';
        const uniqueWishlistId = isCustom
          ? `${product.id}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`
          : `${product.id}_${supplyMode}_${configSummary.replace(/[^a-zA-Z0-9]/g, '_')}`;

        const itemToStore: WishlistItem = {
          ...product,
          wattage: cleanWatt || product.wattage,
          shape: cleanShape || product.shape,
          cct: cleanCct || product.cct,
          bodyColor: cleanBody || product.bodyColor,
          reflectorColor: cleanReflector || product.reflectorColor,
          driverOption: cleanDriver || product.driverOption,
          selectedWattage: cleanWatt,
          selectedShape: cleanShape,
          selectedBodyColor: cleanBody,
          selectedReflector: cleanReflector,
          selectedCct: cleanCct,
          selectedDriver: cleanDriver,
          customUnit: options?.customUnit || 'Pcs',
          wishlistId: uniqueWishlistId,
          supplyMode,
          supplyPrefix,
          orderQuantity,
          configSummary,
          formattedLine
        };

        currentList = [itemToStore, ...currentList];
      }

      try {
        localStorage.setItem(userKey, JSON.stringify(currentList));
      } catch (e) {
        console.error('Error saving wishlist:', e);
      }
      return currentList;
    });

    showCartToast('Your item added in cart');
    return true;
  };

  const removeFromWishlist = (productId: string) => {
    const updated = wishlist.filter(p => p.id !== productId && p.wishlistId !== productId);
    saveWishlist(updated);
  };

  const updateWishlistItemQuantity = (productId: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromWishlist(productId);
      return;
    }
    setWishlist(prev => {
      const updated = prev.map(item => {
        if (item.id === productId || item.wishlistId === productId) {
          return { ...item, orderQuantity: quantity };
        }
        return item;
      });
      try {
        localStorage.setItem(userKey, JSON.stringify(updated));
      } catch (e) {
        console.error('Error saving wishlist:', e);
      }
      return updated;
    });
  };

  const adjustWishlistItemQuantity = (productId: string, delta: number) => {
    setWishlist(prev => {
      const updated = prev.map(item => {
        if (item.id === productId || item.wishlistId === productId) {
          const currentQty = typeof item.orderQuantity === 'number' && !isNaN(item.orderQuantity) && item.orderQuantity > 0
            ? item.orderQuantity
            : (parseInt(String(item.orderQuantity || '1').replace(/[^0-9]/g, ''), 10) || 1);
          const newQty = Math.max(1, currentQty + delta);
          return { ...item, orderQuantity: newQty };
        }
        return item;
      });
      try {
        localStorage.setItem(userKey, JSON.stringify(updated));
      } catch (e) {
        console.error('Error saving wishlist:', e);
      }
      return updated;
    });
  };

  const toggleWishlist = (product: Product, options?: WishlistAddOptions): boolean => {
    const isSpecialRole = Boolean(salesRepUser || role === 'sales_rep' || role === 'admin');
    if (!isAuthenticated && !currentUser && !isSpecialRole) {
      openAuthModal('login');
      return false;
    }

    // If options are provided with a specific configuration/quantity, always add/update item in cart
    if (options && (options.configSummary || options.selectedWattage || options.quantity)) {
      return addToWishlist(product, options);
    }

    if (isInWishlist(product.id)) {
      removeFromWishlist(product.id);
      return false;
    } else {
      addToWishlist(product, options);
      return true;
    }
  };

  const clearWishlist = () => {
    saveWishlist([]);
    setTargetCustomer(null);
  };

  const openWishlist = () => setIsWishlistOpen(true);
  const closeWishlist = () => setIsWishlistOpen(false);

  return (
    <WishlistContext.Provider
      value={{
        wishlist,
        wishlistCount: wishlist.length,
        targetCustomer,
        setTargetCustomer,
        addToWishlist,
        addMultipleToWishlist,
        removeFromWishlist,
        updateWishlistItemQuantity,
        adjustWishlistItemQuantity,
        toggleWishlist,
        isInWishlist,
        clearWishlist,
        isWishlistOpen,
        openWishlist,
        closeWishlist,
        cartToast,
        showCartToast,
        hideCartToast
      }}
    >
      {children}

      {/* Floating 3-Second Added-to-Cart Toast Notification with View Cart Action */}
      {cartToast && (
        <div 
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[9999] max-w-md w-[92%] sm:w-auto bg-slate-950/95 text-white px-4 py-3 rounded-2xl shadow-2xl border border-emerald-500/50 backdrop-blur-md flex items-center justify-between gap-3.5 animate-in fade-in slide-in-from-bottom-3 duration-200"
          role="status"
          aria-live="polite"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/40 shadow-xs">
              <Check className="w-4 h-4 stroke-[2.5]" />
            </div>
            <span className="text-xs sm:text-sm font-bold text-slate-100 truncate">
              {cartToast.message || 'Your item added in cart'}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                hideCartToast();
                openWishlist();
              }}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black transition-all cursor-pointer shadow-xs active:scale-95 flex items-center gap-1.5"
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              <span>View Cart</span>
            </button>
            <button
              type="button"
              onClick={hideCartToast}
              className="p-1 text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer"
              aria-label="Close notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </WishlistContext.Provider>
  );
};

export const useWishlist = (): WishlistContextType => {
  const context = useContext(WishlistContext);
  if (!context) {
    throw new Error('useWishlist must be used within a WishlistProvider');
  }
  return context;
};
