import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SellerProvider } from '../context/SellerContext.jsx';
import { SellerLandingPage } from '../pages/LandingAndAuth.jsx';

describe('Seller Central UI (RTL)', () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn(() => Promise.resolve(new Response(JSON.stringify({ authenticated: false, user: null }))));
  });

  it('renders merchant landing page with onboarding checklist and start selling CTA', () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <SellerProvider>
            <SellerLandingPage />
          </SellerProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );
    expect(screen.getByText(/Grow Your Indian Brand on CartNest Seller Central/i)).toBeInTheDocument();
    expect(screen.getByText(/7-Step Merchant Onboarding Checklist/i)).toBeInTheDocument();
    expect(screen.getByText(/Start Selling on CartNest/i)).toBeInTheDocument();
  });
});
