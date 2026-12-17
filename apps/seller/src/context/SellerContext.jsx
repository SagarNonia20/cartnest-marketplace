import React, { createContext, useContext, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { sellerApi, setSellerCsrf } from '../lib/api.js';

const SellerContext = createContext(null);

export function SellerProvider({ children }) {
  const queryClient = useQueryClient();
  const [toast, setToast] = useState(null);

  const authQuery = useQuery({
    queryKey: ['seller-auth'],
    queryFn: async () => {
      const data = await sellerApi('/auth/seller/me');
      if (data.csrfToken) setSellerCsrf(data.csrfToken);
      return data;
    },
    staleTime: 30000
  });

  const showToast = (message, type = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  return (
    <SellerContext.Provider
      value={{
        user: authQuery.data?.authenticated ? authQuery.data.user : null,
        seller: authQuery.data?.seller || null,
        authLoading: authQuery.isLoading,
        refetchAuth: () => queryClient.invalidateQueries({ queryKey: ['seller-auth'] }),
        showToast
      }}
    >
      {children}
      {toast && (
        <div role="status" style={{ position: 'fixed', bottom: 20, right: 20, zIndex: 9999, background: toast.type === 'warn' ? '#b91c1c' : '#0f172a', color: '#fff', padding: '10px 16px', borderRadius: 8, fontWeight: 600 }}>
          {toast.message}
        </div>
      )}
    </SellerContext.Provider>
  );
}

export function useSeller() {
  return useContext(SellerContext);
}
