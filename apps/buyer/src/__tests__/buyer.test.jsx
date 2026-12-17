import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StorefrontProvider } from '../context/StorefrontContext.jsx';
import { Header } from '../components/Header.jsx';
import { ProductCard } from '../components/ProductCard.jsx';

describe('Buyer UI components (RTL)', () => {
  beforeEach(() => {
    localStorage.clear();
    globalThis.fetch = vi.fn((url) => {
      if (String(url).includes('/auth/buyer/me')) {
        return Promise.resolve(new Response(JSON.stringify({ success: true, authenticated: false, user: null })));
      }
      if (String(url).includes('/cart')) {
        return Promise.resolve(new Response(JSON.stringify({ success: true, activeItems: [], savedItems: [], itemCount: 2 })));
      }
      if (String(url).includes('/serviceability')) {
        return Promise.resolve(new Response(JSON.stringify({ success: true, pinCode: '560100', city: 'Bengaluru', isServiceable: true })));
      }
      return Promise.resolve(new Response(JSON.stringify({ success: true })));
    });
  });

  function wrap(ui) {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <StorefrontProvider>{ui}</StorefrontProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );
  }

  it('renders Header with CartNest logo, live cart count, and switches language between English & Hindi (disabling incomplete regional packs)', async () => {
    wrap(<Header />);
    expect(screen.getByText('CartNest')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('2')).toBeInTheDocument();
    });

    const langSelect = screen.getByLabelText('Select UI language');
    const bnOption = Array.from(langSelect.options).find((o) => o.value === 'bn');
    expect(bnOption.disabled).toBe(true);

    fireEvent.change(langSelect, { target: { value: 'hi' } });
    await waitFor(() => {
      expect(screen.getByText("आज की डील्स")).toBeInTheDocument();
    });
  });

  it('opens variant picker modal when adding a multi-variant product from ProductCard', async () => {
    const multiVariantProduct = {
      id: 'p1',
      slug: 'astraphone-nova-5g',
      title: 'AstraPhone Nova 5G',
      brand: { name: 'AstraPhone' },
      imageUrl: '/media/products/astraphone-nova-5g.svg',
      avgRating: 4.5,
      reviewCount: 428,
      soldCount30d: 1420,
      pricePaise: 1899900,
      mrpPaise: 2499900,
      discountPercent: 24,
      stockAvailable: 12,
      deliveryDays: 1,
      isSponsored: true,
      sellerName: 'Dakshin Tech Retail',
      defaultVariantId: 'v1',
      defaultOfferId: 'o1',
      variants: [
        { id: 'v1', title: '128 GB', skuCode: 'AST-128', pricePaise: 1899900, defaultOfferId: 'o1', stockAvailable: 12 },
        { id: 'v2', title: '256 GB', skuCode: 'AST-256', pricePaise: 2249900, defaultOfferId: 'o2', stockAvailable: 8 }
      ]
    };

    wrap(<ProductCard product={multiVariantProduct} />);
    expect(screen.getByText('Sponsored')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Choose Variant & Add'));
    expect(await screen.findByRole('dialog', { name: 'Select product variant' })).toBeInTheDocument();
    expect(screen.getByText(/256 GB/)).toBeInTheDocument();
  });
});
