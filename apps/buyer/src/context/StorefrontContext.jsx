import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest, setMemoryCsrfToken } from '../lib/api.js';
import { translate, isLanguageEnabled, getLanguageCatalog } from '@cartnest/shared';

const StorefrontContext = createContext(null);

export function StorefrontProvider({ children }) {
  const queryClient = useQueryClient();

  const [locale, setLocaleState] = useState(() => {
    const saved = localStorage.getItem('cn_locale') || 'en';
    return isLanguageEnabled(saved) ? saved : 'en';
  });

  const [pinCode, setPinCodeState] = useState(() => localStorage.getItem('cn_pin') || '560100');
  const [recentSlugs, setRecentSlugs] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('cn_recent_products') || '[]');
    } catch {
      return [];
    }
  });
  const [recentSearches, setRecentSearches] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('cn_recent_searches') || '[]');
    } catch {
      return [];
    }
  });
  const [compareSlugs, setCompareSlugs] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('cn_compare_slugs') || '[]');
    } catch {
      return [];
    }
  });
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [toastMsg, setToastMsg] = useState(null);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const showToast = useCallback((message, type = 'info') => {
    setToastMsg({ id: Date.now(), message, type });
    setTimeout(() => {
      setToastMsg((cur) => (cur && Date.now() - cur.id >= 3300 ? null : cur));
    }, 3500);
  }, []);

  const authQuery = useQuery({
    queryKey: ['buyer-auth'],
    queryFn: async () => {
      const data = await apiRequest('/auth/buyer/me');
      if (data.csrfToken) setMemoryCsrfToken(data.csrfToken);
      return data;
    },
    staleTime: 60000
  });

  const user = authQuery.data?.authenticated ? authQuery.data.user : null;

  useEffect(() => {
    if (user?.deliveryPinCode && !localStorage.getItem('cn_pin_manual')) {
      setPinCodeState(user.deliveryPinCode);
    }
    if (user?.locale && isLanguageEnabled(user.locale)) {
      setLocaleState(user.locale);
    }
  }, [user]);

  const cartQuery = useQuery({
    queryKey: ['buyer-cart', pinCode, user?.id || 'guest'],
    queryFn: () => apiRequest(`/cart?pinCode=${encodeURIComponent(pinCode)}`),
    staleTime: 10000
  });

  const serviceabilityQuery = useQuery({
    queryKey: ['pin-serviceability', pinCode],
    queryFn: () => apiRequest(`/serviceability?pinCode=${encodeURIComponent(pinCode)}`),
    staleTime: 120000
  });

  const setLocale = useCallback(
    async (next) => {
      if (!isLanguageEnabled(next)) return;
      setLocaleState(next);
      localStorage.setItem('cn_locale', next);
      if (user) {
        await apiRequest('/account/profile', { method: 'PATCH', body: { locale: next } }).catch(() => {});
      }
    },
    [user]
  );

  const updatePinCode = useCallback(
    async (nextPin) => {
      setPinCodeState(nextPin);
      localStorage.setItem('cn_pin', nextPin);
      localStorage.setItem('cn_pin_manual', '1');
      if (user && /^[1-9][0-9]{5}$/.test(nextPin)) {
        await apiRequest('/account/profile', { method: 'PATCH', body: { deliveryPinCode: nextPin } }).catch(() => {});
      }
      queryClient.invalidateQueries({ queryKey: ['buyer-cart'] });
    },
    [user, queryClient]
  );

  const recordProductView = useCallback((slug) => {
    setRecentSlugs((prev) => {
      const next = [slug, ...prev.filter((s) => s !== slug)].slice(0, 10);
      localStorage.setItem('cn_recent_products', JSON.stringify(next));
      return next;
    });
  }, []);

  const recordSearchTerm = useCallback((term) => {
    const clean = term.trim();
    if (!clean) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((s) => s.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
      localStorage.setItem('cn_recent_searches', JSON.stringify(next));
      return next;
    });
  }, []);

  const toggleCompare = useCallback(
    (slug) => {
      setCompareSlugs((prev) => {
        if (prev.includes(slug)) {
          const next = prev.filter((s) => s !== slug);
          localStorage.setItem('cn_compare_slugs', JSON.stringify(next));
          return next;
        }
        if (prev.length >= 4) {
          showToast('You can compare up to 4 products side by side.', 'warn');
          return prev;
        }
        const next = [...prev, slug];
        localStorage.setItem('cn_compare_slugs', JSON.stringify(next));
        showToast('Added to Compare tray.', 'success');
        return next;
      });
    },
    [showToast]
  );

  const addToCart = useCallback(
    async ({ offerId, quantity = 1, isGift = false, giftMessage = '' }) => {
      const res = await apiRequest('/cart/items', {
        method: 'POST',
        body: { offerId, quantity, isGift, giftMessage }
      });
      queryClient.setQueryData(['buyer-cart', pinCode, user?.id || 'guest'], res);
      showToast('Added to Cart', 'success');
      return res;
    },
    [pinCode, user?.id, queryClient, showToast]
  );

  const t = useCallback((key, vars) => translate(locale, key, vars), [locale]);

  const value = {
    locale,
    setLocale,
    languages: getLanguageCatalog(),
    t,
    pinCode,
    updatePinCode,
    pinInfo: serviceabilityQuery.data,
    user,
    authLoading: authQuery.isLoading,
    refetchAuth: () => queryClient.invalidateQueries({ queryKey: ['buyer-auth'] }),
    cart: cartQuery.data || { activeItems: [], savedItems: [], itemCount: 0, selectedSubtotalPaise: 0 },
    refetchCart: () => queryClient.invalidateQueries({ queryKey: ['buyer-cart'] }),
    addToCart,
    recentSlugs,
    recordProductView,
    recentSearches,
    recordSearchTerm,
    compareSlugs,
    toggleCompare,
    clearCompare: () => {
      setCompareSlugs([]);
      localStorage.setItem('cn_compare_slugs', '[]');
    },
    assistantOpen,
    setAssistantOpen,
    isOnline,
    showToast
  };

  return (
    <StorefrontContext.Provider value={value}>
      {!isOnline && (
        <div role="alert" style={{ background: '#b12704', color: '#fff', textAlign: 'center', padding: '6px 12px', fontSize: 13 }}>
          {t('common.offline')}
        </div>
      )}
      {children}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: 'fixed',
            bottom: 72,
            right: 20,
            zIndex: 9999,
            background: toastMsg.type === 'warn' ? '#b12704' : '#131921',
            color: '#fff',
            padding: '10px 18px',
            borderRadius: 8,
            boxShadow: '0 6px 20px rgba(0,0,0,0.28)',
            fontWeight: 600,
            fontSize: 13
          }}
        >
          {toastMsg.message}
        </div>
      )}
    </StorefrontContext.Provider>
  );
}

export function useStorefront() {
  const ctx = useContext(StorefrontContext);
  if (!ctx) throw new Error('useStorefront must be used inside StorefrontProvider');
  return ctx;
}
