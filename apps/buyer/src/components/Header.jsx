import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  MapPin, Search, ShoppingCart, Menu, X, ChevronDown, Mic, Camera,
  Sparkles, Home, Grid, Tag, User, ChevronRight
} from 'lucide-react';
import { DEPARTMENTS, SPECIAL_COLLECTION_HUBS, formatINR, isValidPinCode } from '@cartnest/shared';
import { useStorefront } from '../context/StorefrontContext.jsx';
import { apiRequest } from '../lib/api.js';
import { CartNestLogo } from './CartNestLogo.jsx';
import styles from './Header.module.css';

export function Header() {
  const {
    t,
    locale,
    setLocale,
    languages,
    pinCode,
    updatePinCode,
    pinInfo,
    user,
    cart,
    recentSearches,
    recordSearchTerm,
    setAssistantOpen,
    refetchAuth,
    showToast
  } = useStorefront();

  const navigate = useNavigate();
  const location = useLocation();

  const [query, setQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState('');
  const [acResults, setAcResults] = useState(null);
  const [acOpen, setAcOpen] = useState(false);
  const [activeAcIndex, setActiveAcIndex] = useState(-1);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinDraft, setPinDraft] = useState(pinCode);
  const [pinError, setPinError] = useState('');

  const [visualSearchOpen, setVisualSearchOpen] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState('');

  const searchWrapRef = useRef(null);
  const accountRef = useRef(null);

  useEffect(() => {
    setAcOpen(false);
    setAccountOpen(false);
    setDrawerOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setAcOpen(false);
        setAccountOpen(false);
        setDrawerOpen(false);
        setPinModalOpen(false);
        setVisualSearchOpen(false);
      }
    };
    const onClickOutside = (e) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target)) {
        setAcOpen(false);
      }
      if (accountRef.current && !accountRef.current.contains(e.target)) {
        setAccountOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, []);

  // Debounced autocomplete fetch
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setAcResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiRequest(
          `/catalog/autocomplete?q=${encodeURIComponent(trimmed)}&department=${encodeURIComponent(selectedDept)}`
        );
        setAcResults(res);
        setActiveAcIndex(-1);
      } catch {
        setAcResults(null);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [query, selectedDept]);

  const flatAcOptions = [];
  if (acResults) {
    acResults.products?.forEach((p) => flatAcOptions.push({ type: 'product', label: p.title, url: `/product/${p.slug}`, item: p }));
    acResults.brands?.forEach((b) => flatAcOptions.push({ type: 'brand', label: b.name, url: `/brands/${b.slug}` }));
    acResults.departments?.forEach((d) => flatAcOptions.push({ type: 'dept', label: d.name, url: `/department/${d.slug}` }));
  } else if (recentSearches.length > 0 && acOpen) {
    recentSearches.forEach((term) => flatAcOptions.push({ type: 'recent', label: term, url: `/search?q=${encodeURIComponent(term)}` }));
  }

  function submitSearch(e) {
    e?.preventDefault();
    const qTrim = query.trim();
    if (qTrim) recordSearchTerm(qTrim);
    const params = new URLSearchParams();
    if (qTrim) params.set('q', qTrim);
    if (selectedDept) params.set('department', selectedDept);
    setAcOpen(false);
    navigate(`/search?${params.toString()}`);
  }

  function handleSearchKeyDown(e) {
    if (!acOpen || flatAcOptions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveAcIndex((prev) => (prev + 1) % flatAcOptions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveAcIndex((prev) => (prev <= 0 ? flatAcOptions.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && activeAcIndex >= 0) {
      e.preventDefault();
      const picked = flatAcOptions[activeAcIndex];
      setAcOpen(false);
      navigate(picked.url);
    }
  }

  function handleVoiceSearch() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast('Voice recognition unavailable in this browser; type your query or try the Assistant.', 'warn');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = locale === 'hi' ? 'hi-IN' : 'en-IN';
    rec.onresult = (event) => {
      const spoken = event.results[0][0].transcript;
      setQuery(spoken);
      recordSearchTerm(spoken);
      navigate(`/search?q=${encodeURIComponent(spoken)}`);
    };
    rec.start();
  }

  function handlePinSubmit(e) {
    e.preventDefault();
    if (!isValidPinCode(pinDraft)) {
      setPinError('Enter a valid 6-digit Indian PIN code (e.g. 560100).');
      return;
    }
    setPinError('');
    updatePinCode(pinDraft.trim());
    setPinModalOpen(false);
    showToast(`Delivery PIN updated to ${pinDraft.trim()}`, 'success');
  }

  async function handleLogout() {
    await apiRequest('/auth/buyer/logout', { method: 'POST' });
    await refetchAuth();
    setAccountOpen(false);
    navigate('/');
  }

  const renderSearchForm = (isMobile = false) => (
    <form className={styles.searchForm} onSubmit={submitSearch} role="search" aria-label="Marketplace product search">
      {!isMobile && (
        <select
          aria-label="Search department"
          className={styles.deptSelect}
          value={selectedDept}
          onChange={(e) => setSelectedDept(e.target.value)}
        >
          <option value="">{t('header.allDepartments')}</option>
          {DEPARTMENTS.map((d) => (
            <option key={d.slug} value={d.slug}>{d.shortName}</option>
          ))}
        </select>
      )}
      <input
        type="search"
        className={styles.searchInput}
        placeholder={t('header.searchPlaceholder')}
        value={query}
        onFocus={() => setAcOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setAcOpen(true);
        }}
        onKeyDown={handleSearchKeyDown}
        aria-label="Search CartNest products"
        aria-autocomplete="list"
      />
      <button type="button" className={styles.searchActionIcon} onClick={() => setVisualSearchOpen(true)} title="Barcode / Image Search" aria-label="Barcode or image search">
        <Camera size={17} />
      </button>
      <button type="button" className={styles.searchActionIcon} onClick={handleVoiceSearch} title="Voice Search" aria-label="Voice search">
        <Mic size={17} />
      </button>
      <button type="submit" className={styles.searchSubmit} aria-label={t('header.searchSubmit')}>
        <Search size={19} />
      </button>
    </form>
  );

  return (
    <>
      <header className={styles.headerRoot}>
        <div className={styles.rowTop}>
          <button
            type="button"
            className={styles.subLink}
            onClick={() => setDrawerOpen(true)}
            aria-label="Open all departments menu"
            style={{ padding: '6px' }}
          >
            <Menu size={20} />
          </button>

          <Link to="/" className={styles.logoLink} aria-label="CartNest Home">
            <CartNestLogo />
          </Link>

          <button
            type="button"
            className={styles.locBtn}
            onClick={() => {
              setPinDraft(pinCode);
              setPinModalOpen(true);
            }}
          >
            <MapPin size={18} />
            <span>
              <span className={styles.locLabel}>{t('header.deliverTo')} {pinInfo?.city || 'India'}</span>
              <span className={styles.locValue}>{pinCode} · {t('header.updateLocation')}</span>
            </span>
          </button>

          <div className={styles.searchWrap} ref={searchWrapRef}>
            {renderSearchForm(false)}
            {acOpen && flatAcOptions.length > 0 && (
              <div className={styles.autocompleteMenu} role="listbox">
                {!acResults && recentSearches.length > 0 && (
                  <div className={styles.acSectionTitle}>Recent Searches</div>
                )}
                {acResults?.products?.length > 0 && (
                  <div className={styles.acSectionTitle}>Products</div>
                )}
                {flatAcOptions.map((opt, idx) => (
                  <button
                    key={`${opt.type}-${idx}`}
                    type="button"
                    role="option"
                    aria-selected={idx === activeAcIndex}
                    className={`${styles.acItem} ${idx === activeAcIndex ? styles.acItemActive : ''}`}
                    onClick={() => {
                      setAcOpen(false);
                      navigate(opt.url);
                    }}
                  >
                    {opt.item?.imageUrl ? (
                      <img src={opt.item.imageUrl} alt="" className={styles.acThumb} />
                    ) : (
                      <Search size={15} color="#64748b" />
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {opt.label}
                      </div>
                      {opt.item && (
                        <div style={{ fontSize: 12, color: '#565959' }}>
                          in {opt.item.departmentName} · <strong>{formatINR(opt.item.pricePaise)}</strong>
                        </div>
                      )}
                      {opt.type === 'brand' && <div style={{ fontSize: 11, color: '#007185' }}>Brand Storefront</div>}
                      {opt.type === 'dept' && <div style={{ fontSize: 11, color: '#007185' }}>Department</div>}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <select
            aria-label="Select UI language"
            className={styles.langSelect}
            value={locale}
            onChange={(e) => setLocale(e.target.value)}
          >
            {languages.map((lang) => (
              <option key={lang.code} value={lang.code} disabled={!lang.enabled}>
                {lang.code.toUpperCase()} ({lang.nativeLabel}){!lang.enabled ? ' - Soon' : ''}
              </option>
            ))}
          </select>

          <div className={styles.navTool} ref={accountRef}>
            <button
              type="button"
              onClick={() => setAccountOpen((o) => !o)}
              style={{ background: 'transparent', border: 'none', color: 'inherit', textAlign: 'left', cursor: 'pointer', padding: 0 }}
              aria-expanded={accountOpen}
            >
              <span className={styles.toolSub}>
                {user ? `${t('header.helloUser')}, ${user.fullName.split(' ')[0]}` : t('header.helloSignIn')}
              </span>
              <span className={styles.toolMain}>
                {t('header.accountLists')} <ChevronDown size={14} />
              </span>
            </button>

            {accountOpen && (
              <div className={styles.accountMenu}>
                {!user ? (
                  <div style={{ textAlign: 'center', marginBottom: 8 }}>
                    <Link to="/login" className="cn-btn cn-btn-primary" style={{ width: '100%' }}>Sign in</Link>
                    <div style={{ fontSize: 12, marginTop: 6 }}>
                      New customer? <Link to="/register">Start here.</Link>
                    </div>
                  </div>
                ) : (
                  <div style={{ fontSize: 13 }}>
                    <strong>{user.fullName}</strong>
                    <div style={{ color: '#565959', fontSize: 12 }}>{user.email}</div>
                  </div>
                )}
                <div className={styles.accountMenuGrid}>
                  <Link to="/account" className={styles.accountMenuLink}>Your Account & Profile</Link>
                  <Link to="/orders" className={styles.accountMenuLink}>Your Orders & Returns</Link>
                  <Link to="/wishlists" className={styles.accountMenuLink}>Your Wish Lists</Link>
                  <Link to="/membership" className={styles.accountMenuLink}>CartNest Plus Membership</Link>
                  <Link to="/subscriptions" className={styles.accountMenuLink}>Subscribe & Save Deliveries</Link>
                  <Link to="/gift-cards" className={styles.accountMenuLink}>CartNest Pay & Gift Cards</Link>
                  <Link to="/business" className={styles.accountMenuLink}>CartNest Business (GST)</Link>
                  <Link to="/dev/inbox" className={styles.accountMenuLink}>Dev OTP & Email Inbox</Link>
                  {user && (
                    <button
                      type="button"
                      onClick={handleLogout}
                      style={{ textAlign: 'left', background: 'transparent', border: 'none', color: '#cc0c39', padding: '6px 0', cursor: 'pointer', fontWeight: 700 }}
                    >
                      Sign Out
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <Link to="/orders" className={`${styles.navTool} ${styles.returnsLink}`}>
            <span className={styles.toolSub}>{t('header.returns')}</span>
            <span className={styles.toolMain}>{t('header.orders')}</span>
          </Link>

          <Link to="/cart" className={styles.cartLink} aria-label={`Shopping cart with ${cart.itemCount || 0} items`}>
            <ShoppingCart size={22} />
            <span className={styles.cartBadge}>{cart.itemCount || 0}</span>
            <span className={styles.toolMain}>{t('header.cart')}</span>
          </Link>
        </div>

        {/* Mobile Search + Delivery Strip */}
        <div className={styles.mobileSearchBarRow}>
          {renderSearchForm(true)}
        </div>
        <button
          type="button"
          className={styles.mobileDeliveryStrip}
          onClick={() => {
            setPinDraft(pinCode);
            setPinModalOpen(true);
          }}
        >
          <MapPin size={14} />
          <span>{t('header.deliverTo')} {pinInfo?.city || 'India'} {pinCode} · {t('header.updateLocation')}</span>
        </button>

        {/* Row 2 Secondary Sub-Nav */}
        <nav className={styles.rowSub} aria-label="Primary departments and offers">
          <div className={styles.rowSubInner}>
            <button type="button" className={styles.subLink} onClick={() => setDrawerOpen(true)}>
              <Menu size={16} /> <strong>{t('header.allMenu')}</strong>
            </button>
            <Link to="/deals" className={styles.subLink}>{t('nav.deals')}</Link>
            <Link to="/coupons" className={styles.subLink}>{t('nav.coupons')}</Link>
            <Link to="/bestsellers" className={styles.subLink}>{t('nav.bestsellers')}</Link>
            <Link to="/new-releases" className={styles.subLink}>{t('nav.newReleases')}</Link>
            <Link to="/department/mobiles" className={styles.subLink}>{t('nav.mobiles')}</Link>
            <Link to="/department/electronics" className={styles.subLink}>{t('nav.electronics')}</Link>
            <Link to="/department/fashion" className={styles.subLink}>{t('nav.fashion')}</Link>
            <Link to="/grocery" className={styles.subLink}>{t('nav.grocery')}</Link>
            <Link to="/department/home-kitchen" className={styles.subLink}>{t('nav.homeKitchen')}</Link>
            <Link to="/membership" className={styles.subLink}>{t('nav.membership')}</Link>
            <Link to="/services" className={styles.subLink}>Pay & Travel</Link>
            <Link to="/support" className={styles.subLink}>{t('nav.customerService')}</Link>
            <button type="button" className={styles.subLink} onClick={() => setAssistantOpen(true)}>
              <Sparkles size={14} color="#ffd814" /> Assistant
            </button>
            <a href="http://localhost:5174" target="_blank" rel="noreferrer" className={`${styles.subLink} ${styles.sellerCta}`}>
              {t('nav.sellOnCartNest')}
            </a>
          </div>
        </nav>
      </header>

      {/* Mobile Fixed Bottom Navigation */}
      <nav className={styles.mobileBottomNav} aria-label="Mobile navigation">
        <Link to="/" className={`${styles.bottomNavItem} ${location.pathname === '/' ? styles.bottomNavItemActive : ''}`}>
          <Home size={19} />
          <span>Home</span>
        </Link>
        <button type="button" className={styles.bottomNavItem} onClick={() => setDrawerOpen(true)}>
          <Grid size={19} />
          <span>Categories</span>
        </button>
        <Link to="/deals" className={`${styles.bottomNavItem} ${location.pathname === '/deals' ? styles.bottomNavItemActive : ''}`}>
          <Tag size={19} />
          <span>Deals</span>
        </Link>
        <Link to="/cart" className={`${styles.bottomNavItem} ${location.pathname === '/cart' ? styles.bottomNavItemActive : ''}`}>
          <ShoppingCart size={19} />
          <span>Cart ({cart.itemCount || 0})</span>
        </Link>
        <Link to={user ? '/account' : '/login'} className={`${styles.bottomNavItem} ${location.pathname.startsWith('/account') ? styles.bottomNavItemActive : ''}`}>
          <User size={19} />
          <span>{user ? 'You' : 'Sign in'}</span>
        </Link>
      </nav>

      {/* All Departments Slide-Out Drawer */}
      {drawerOpen && (
        <div
          className={styles.drawerBackdrop}
          role="dialog"
          aria-modal="true"
          aria-label="All Departments Navigation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <div className={styles.drawerPanel}>
            <div className={styles.drawerHeader}>
              <span>{user ? `Hello, ${user.fullName}` : 'Hello, Sign in to CartNest'}</span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close departments menu"
                style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}
              >
                <X size={22} />
              </button>
            </div>

            <div className={styles.drawerSection}>
              <div className={styles.drawerTitle}>Trending & Stores</div>
              <Link to="/deals" className={styles.drawerItem}>Today&apos;s Deals <ChevronRight size={16} /></Link>
              <Link to="/bestsellers" className={styles.drawerItem}>Bestsellers <ChevronRight size={16} /></Link>
              <Link to="/new-releases" className={styles.drawerItem}>New Releases <ChevronRight size={16} /></Link>
              <Link to="/coupons" className={styles.drawerItem}>Coupons & Bank Offers <ChevronRight size={16} /></Link>
              {SPECIAL_COLLECTION_HUBS.map((hub) => (
                <Link key={hub.slug} to={`/${hub.slug === 'wholesale' ? 'business' : hub.slug}`} className={styles.drawerItem}>
                  {hub.title} <ChevronRight size={16} />
                </Link>
              ))}
            </div>

            <div className={styles.drawerSection}>
              <div className={styles.drawerTitle}>Shop By Department (20)</div>
              {DEPARTMENTS.map((d) => (
                <Link key={d.slug} to={`/department/${d.slug}`} className={styles.drawerItem}>
                  {d.name} <ChevronRight size={16} />
                </Link>
              ))}
            </div>

            <div className={styles.drawerSection}>
              <div className={styles.drawerTitle}>Programs, Portals & Help</div>
              <Link to="/services" className={styles.drawerItem}>Recharges, Bills & Travel (Sandbox) <ChevronRight size={16} /></Link>
              <Link to="/membership" className={styles.drawerItem}>CartNest Plus <ChevronRight size={16} /></Link>
              <a href="http://localhost:5174" target="_blank" rel="noreferrer" className={styles.drawerItem}>Sell on CartNest (Seller Portal) <ChevronRight size={16} /></a>
              <a href="http://localhost:5175" target="_blank" rel="noreferrer" className={styles.drawerItem}>Admin Console <ChevronRight size={16} /></a>
              <Link to="/support" className={styles.drawerItem}>Customer Service <ChevronRight size={16} /></Link>
            </div>
          </div>
        </div>
      )}

      {/* Delivery Location PIN Modal */}
      {pinModalOpen && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-label="Choose your delivery location"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPinModalOpen(false);
          }}
        >
          <div className={styles.modalBox}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>Choose your location</h2>
              <button type="button" onClick={() => setPinModalOpen(false)} aria-label="Close modal" style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>
            <p style={{ fontSize: 13, color: '#565959', marginTop: 0 }}>
              Delivery options, seller offers and speeds depend on your Indian 6-digit PIN code.
            </p>
            <form onSubmit={handlePinSubmit} style={{ display: 'flex', gap: 8 }}>
              <input
                type="text"
                maxLength={6}
                value={pinDraft}
                onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, ''))}
                placeholder="e.g. 560100"
                style={{ flex: 1, padding: '8px 10px', border: '1px solid #94a3b8', borderRadius: 6 }}
                aria-label="6-digit PIN code"
              />
              <button type="submit" className="cn-btn cn-btn-primary">{t('common.apply')}</button>
            </form>
            {pinError && <div style={{ color: '#cc0c39', fontSize: 12, marginTop: 6 }}>{pinError}</div>}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 12 }}>
              {['560100', '400001', '110001', '700001', '600001', '302001'].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  className="cn-btn cn-btn-secondary"
                  style={{ padding: '4px 10px', fontSize: 12 }}
                  onClick={() => {
                    updatePinCode(sample);
                    setPinModalOpen(false);
                  }}
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Barcode / Image Visual Search Modal */}
      {visualSearchOpen && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-label="Barcode and visual product search"
          onClick={(e) => {
            if (e.target === e.currentTarget) setVisualSearchOpen(false);
          }}
        >
          <div className={styles.modalBox}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h2 style={{ margin: 0, fontSize: 17 }}>Barcode & Image Search</h2>
              <button type="button" onClick={() => setVisualSearchOpen(false)} aria-label="Close visual search" style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>
            <p style={{ fontSize: 13, color: '#565959' }}>
              Enter an EAN/SKU barcode (e.g. <code>AST-NOVA-128-BLU</code>) or upload a product image to match catalogue items locally.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setVisualSearchOpen(false);
                navigate(`/search?q=${encodeURIComponent(barcodeInput || 'AstraPhone')}`);
              }}
              style={{ display: 'grid', gap: 10 }}
            >
              <input
                type="text"
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                placeholder="Paste SKU or 13-digit barcode..."
                style={{ padding: '8px 10px', border: '1px solid #94a3b8', borderRadius: 6 }}
              />
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    const guessedKeyword = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
                    setBarcodeInput(guessedKeyword);
                  }
                }}
              />
              <button type="submit" className="cn-btn cn-btn-primary">Search Matching Products</button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
