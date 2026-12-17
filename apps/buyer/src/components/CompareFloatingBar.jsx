import React from 'react';
import { Link } from 'react-router-dom';
import { Scale, X } from 'lucide-react';
import { useStorefront } from '../context/StorefrontContext.jsx';

export function CompareFloatingBar() {
  const { compareSlugs, clearCompare } = useStorefront();
  if (compareSlugs.length === 0) return null;

  return (
    <div
      style={{
        position: 'fixed',
        bottom: 64,
        left: 16,
        zIndex: 900,
        background: '#131921',
        color: '#ffffff',
        padding: '10px 14px',
        borderRadius: 10,
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        boxShadow: '0 8px 24px rgba(0,0,0,0.3)'
      }}
    >
      <Scale size={18} color="#ffd814" />
      <span style={{ fontSize: 13, fontWeight: 600 }}>{compareSlugs.length} item(s) to compare</span>
      <Link to="/compare" className="cn-btn cn-btn-primary" style={{ padding: '5px 12px', fontSize: 12 }}>
        Compare Now
      </Link>
      <button
        type="button"
        onClick={clearCompare}
        aria-label="Clear compare list"
        style={{ background: 'none', border: 'none', color: '#cbd5e1', cursor: 'pointer' }}
      >
        <X size={16} />
      </button>
    </div>
  );
}
