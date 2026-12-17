import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { X, Sparkles, Send } from 'lucide-react';
import { formatINR } from '@cartnest/shared';
import { useStorefront } from '../context/StorefrontContext.jsx';
import { apiRequest } from '../lib/api.js';

export function AssistantDrawer() {
  const { assistantOpen, setAssistantOpen, pinCode } = useStorefront();
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'Namaste! Ask me to compare products, find deals under ₹499 or ₹20,000, or check live specs. Every answer uses live CartNest catalog prices & ratings.'
    }
  ]);

  if (!assistantOpen) return null;

  async function sendQuery(e) {
    e.preventDefault();
    const q = prompt.trim();
    if (!q || loading) return;
    setMessages((m) => [...m, { role: 'user', text: q }]);
    setPrompt('');
    setLoading(true);
    try {
      const priceMatch = q.match(/(?:under|below|<)\s*₹?\s*(\d{3,6})/i);
      const res = await apiRequest('/assistant/query', {
        method: 'POST',
        body: {
          prompt: q,
          maxPriceRupees: priceMatch ? Number(priceMatch[1]) : undefined,
          pinCode
        }
      });
      setMessages((m) => [...m, { role: 'assistant', text: res.answer, products: res.products }]);
    } catch (err) {
      setMessages((m) => [...m, { role: 'assistant', text: `Unable to search catalog: ${err.message}` }]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <aside
      role="dialog"
      aria-label="CartNest Shopping Assistant"
      style={{
        position: 'fixed',
        right: 16,
        bottom: 72,
        width: 'min(410px, calc(100vw - 32px))',
        height: 'min(540px, 75vh)',
        background: '#ffffff',
        border: '1px solid #cbd5e1',
        borderRadius: 12,
        boxShadow: '0 16px 40px rgba(15, 23, 42, 0.28)',
        zIndex: 1300,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden'
      }}
    >
      <div style={{ background: '#131921', color: '#fff', padding: '12px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
          <Sparkles size={18} color="#ffd814" />
          <span>CartNest Grounded Assistant</span>
        </div>
        <button type="button" onClick={() => setAssistantOpen(false)} aria-label="Close shopping assistant" style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }}>
          <X size={18} />
        </button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'grid', gap: 10, alignContent: 'start', background: '#f8fafc' }}>
        {messages.map((msg, idx) => (
          <div
            key={idx}
            style={{
              justifySelf: msg.role === 'user' ? 'end' : 'start',
              maxWidth: '92%',
              background: msg.role === 'user' ? '#131921' : '#ffffff',
              color: msg.role === 'user' ? '#ffffff' : '#0f1111',
              border: msg.role === 'user' ? 'none' : '1px solid #e2e8f0',
              borderRadius: 10,
              padding: '9px 12px',
              fontSize: 13,
              whiteSpace: 'pre-wrap'
            }}
          >
            <div>{msg.text}</div>
            {msg.products?.length > 0 && (
              <div style={{ display: 'grid', gap: 6, marginTop: 8 }}>
                {msg.products.map((p) => (
                  <Link
                    key={p.id}
                    to={p.url}
                    onClick={() => setAssistantOpen(false)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: 6,
                      borderRadius: 6,
                      border: '1px solid #e2e8f0',
                      background: '#f8fafc',
                      color: '#0f1111'
                    }}
                  >
                    <img src={p.imageUrl} alt="" style={{ width: 38, height: 38, objectFit: 'contain' }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.title}</div>
                      <div style={{ fontSize: 12, color: '#007600', fontWeight: 700 }}>{formatINR(p.pricePaise)} · ★ {p.avgRating}</div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      <form onSubmit={sendQuery} style={{ display: 'flex', gap: 6, padding: 10, borderTop: '1px solid #e2e8f0', background: '#fff' }}>
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="e.g. Compare 5G smartphones under 25000"
          style={{ flex: 1, padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: 6 }}
        />
        <button type="submit" className="cn-btn cn-btn-primary" disabled={loading} aria-label="Send assistant query">
          <Send size={15} />
        </button>
      </form>
    </aside>
  );
}
