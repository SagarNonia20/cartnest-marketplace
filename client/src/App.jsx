import React from 'react';
import { ShoppingBag } from 'lucide-react';
import './styles/App.css';

function App() {
  return (
    <div className="app-container">
      <header className="app-header">
        <div className="brand">
          <ShoppingBag size={36} aria-label="ShopSphere Logo" />
          <h1 className="brand-title">ShopSphere</h1>
        </div>
        <p className="tagline">Multi-Category E-Commerce Marketplace</p>
      </header>

      <main className="app-content">
        <div className="status-card">
          <span className="status-badge">Phase 01 Active</span>
          <h2>Project Architecture Initialized</h2>
          <p>
            Vite + React frontend environment is configured with React Router DOM,
            TanStack Query, Axios, Lucide React, React Hot Toast, React Hook Form, and Zod.
          </p>
        </div>
      </main>
    </div>
  );
}

export default App;

