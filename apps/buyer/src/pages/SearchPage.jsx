import React, { useState, useEffect } from 'react';
import { Link, useParams, useSearchParams, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { SlidersHorizontal, X } from 'lucide-react';
import { CATEGORY_FILTER_LABELS, DEPARTMENTS } from '@cartnest/shared';
import { apiRequest } from '../lib/api.js';
import { useStorefront } from '../context/StorefrontContext.jsx';
import { ProductCard } from '../components/ProductCard.jsx';
import styles from './SearchPage.module.css';

export function SearchPage({ fixedCollection = '', fixedSort = '', pageTitle = '' }) {
  const { slug: routeSlug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const { pinCode, t } = useStorefront();
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const isBrandRoute = location.pathname.startsWith('/brands/');
  const isDeptRoute = location.pathname.startsWith('/department/');

  const effectiveDept = isDeptRoute ? routeSlug : searchParams.get('department') || '';
  const effectiveBrand = isBrandRoute ? routeSlug : searchParams.get('brand') || '';
  const effectiveCollection = fixedCollection || searchParams.get('collection') || '';
  const q = searchParams.get('q') || '';
  const sort = searchParams.get('sort') || fixedSort || 'featured';
  const page = Number(searchParams.get('page') || 1);
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const minDiscount = searchParams.get('minDiscount') || '';
  const minRating = searchParams.get('minRating') || '';
  const inStockOnly = searchParams.get('inStockOnly') === 'true';
  const membershipOnly = searchParams.get('membershipOnly') === 'true';

  // Build dynamic query string for API
  const apiParams = new URLSearchParams();
  if (q) apiParams.set('q', q);
  if (effectiveDept) apiParams.set('department', effectiveDept);
  if (effectiveBrand) apiParams.set('brand', effectiveBrand);
  if (effectiveCollection) apiParams.set('collection', effectiveCollection);
  if (minPrice) apiParams.set('minPrice', minPrice);
  if (maxPrice) apiParams.set('maxPrice', maxPrice);
  if (minDiscount) apiParams.set('minDiscount', minDiscount);
  if (minRating) apiParams.set('minRating', minRating);
  if (inStockOnly) apiParams.set('inStockOnly', 'true');
  if (membershipOnly) apiParams.set('membershipOnly', 'true');
  apiParams.set('sort', sort);
  apiParams.set('page', String(page));
  apiParams.set('pinCode', pinCode);

  for (const [k, v] of searchParams.entries()) {
    if (!['q', 'department', 'brand', 'collection', 'minPrice', 'maxPrice', 'minDiscount', 'minRating', 'inStockOnly', 'membershipOnly', 'sort', 'page'].includes(k)) {
      apiParams.set(k, v);
    }
  }

  const query = useQuery({
    queryKey: ['catalog-search', apiParams.toString()],
    queryFn: () => apiRequest(`/catalog/products?${apiParams.toString()}`)
  });

  // Restore scroll position on Browser Back
  useEffect(() => {
    const key = `cn_scroll_${location.pathname}${location.search}`;
    const saved = sessionStorage.getItem(key);
    if (saved && query.data) {
      window.scrollTo(0, Number(saved));
    }
    const onScroll = () => {
      sessionStorage.setItem(key, String(window.scrollY));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [location.pathname, location.search, query.data]);

  function setFilterParam(key, val) {
    const next = new URLSearchParams(searchParams);
    if (!val) next.delete(key);
    else next.set(key, String(val));
    next.set('page', '1');
    setSearchParams(next);
  }

  function clearAllFilters() {
    const next = new URLSearchParams();
    if (q) next.set('q', q);
    setSearchParams(next);
  }

  const deptMeta = DEPARTMENTS.find((d) => d.slug === effectiveDept);
  const data = query.data;
  const facets = data?.facets || { brands: [], departments: [], attributes: {} };

  const renderFacetsBody = () => (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong style={{ fontSize: 15 }}>{t('search.filters')}</strong>
        <button
          type="button"
          onClick={clearAllFilters}
          style={{ background: 'none', border: 'none', color: '#007185', cursor: 'pointer', fontSize: 12, fontWeight: 600 }}
        >
          {t('search.clearFilters')}
        </button>
      </div>

      {/* Departments */}
      {!isDeptRoute && facets.departments?.length > 0 && (
        <div className={styles.facetGroup}>
          <h3 className={styles.facetTitle}>Department</h3>
          {facets.departments.map((d) => (
            <button
              key={d.slug}
              type="button"
              className={`${styles.facetOption} ${effectiveDept === d.slug ? styles.facetOptionActive : ''}`}
              onClick={() => setFilterParam('department', effectiveDept === d.slug ? '' : d.slug)}
            >
              <span>{d.name}</span>
              <span style={{ color: '#565959', fontSize: 12 }}>({d.count})</span>
            </button>
          ))}
        </div>
      )}

      {/* Category-Adaptive Attribute Filters (e.g. RAM, Storage, Network, Size, Capacity) */}
      {Object.entries(facets.attributes || {}).map(([attrKey, values]) => (
        <div key={attrKey} className={styles.facetGroup}>
          <h3 className={styles.facetTitle}>{CATEGORY_FILTER_LABELS[attrKey] || attrKey}</h3>
          {values.map((opt) => {
            const active = searchParams.get(attrKey) === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                className={`${styles.facetOption} ${active ? styles.facetOptionActive : ''}`}
                onClick={() => setFilterParam(attrKey, active ? '' : opt.value)}
              >
                <span>{opt.value}</span>
                <span style={{ color: '#565959', fontSize: 12 }}>({opt.count})</span>
              </button>
            );
          })}
        </div>
      ))}

      {/* Brands */}
      {!isBrandRoute && facets.brands?.length > 0 && (
        <div className={styles.facetGroup}>
          <h3 className={styles.facetTitle}>Brands</h3>
          {facets.brands.slice(0, 8).map((b) => (
            <button
              key={b.slug}
              type="button"
              className={`${styles.facetOption} ${effectiveBrand === b.slug ? styles.facetOptionActive : ''}`}
              onClick={() => setFilterParam('brand', effectiveBrand === b.slug ? '' : b.slug)}
            >
              <span>{b.name}</span>
              <span style={{ color: '#565959', fontSize: 12 }}>({b.count})</span>
            </button>
          ))}
        </div>
      )}

      {/* Price Tiers */}
      <div className={styles.facetGroup}>
        <h3 className={styles.facetTitle}>Price (INR)</h3>
        {[
          { label: 'Under ₹499', min: '', max: '49900' },
          { label: '₹500 – ₹2,000', min: '50000', max: '200000' },
          { label: '₹2,000 – ₹15,000', min: '200000', max: '1500000' },
          { label: '₹15,000 – ₹40,000', min: '1500000', max: '4000000' },
          { label: 'Over ₹40,000', min: '4000000', max: '' }
        ].map((tier) => {
          const active = minPrice === tier.min && maxPrice === tier.max;
          return (
            <button
              key={tier.label}
              type="button"
              className={`${styles.facetOption} ${active ? styles.facetOptionActive : ''}`}
              onClick={() => {
                const next = new URLSearchParams(searchParams);
                if (active) {
                  next.delete('minPrice');
                  next.delete('maxPrice');
                } else {
                  if (tier.min) next.set('minPrice', tier.min); else next.delete('minPrice');
                  if (tier.max) next.set('maxPrice', tier.max); else next.delete('maxPrice');
                }
                next.set('page', '1');
                setSearchParams(next);
              }}
            >
              <span>{tier.label}</span>
            </button>
          );
        })}
      </div>

      {/* Discount & Rating & Availability */}
      <div className={styles.facetGroup}>
        <h3 className={styles.facetTitle}>Discount & Rating</h3>
        {[10, 25, 40].map((d) => (
          <button
            key={d}
            type="button"
            className={`${styles.facetOption} ${Number(minDiscount) === d ? styles.facetOptionActive : ''}`}
            onClick={() => setFilterParam('minDiscount', Number(minDiscount) === d ? '' : d)}
          >
            <span>{d}% Off or more</span>
          </button>
        ))}
        {[4, 3].map((r) => (
          <button
            key={r}
            type="button"
            className={`${styles.facetOption} ${Number(minRating) === r ? styles.facetOptionActive : ''}`}
            onClick={() => setFilterParam('minRating', Number(minRating) === r ? '' : r)}
          >
            <span>{'★'.repeat(r)}{'☆'.repeat(5 - r)} & Up</span>
          </button>
        ))}
      </div>

      <div className={styles.facetGroup}>
        <h3 className={styles.facetTitle}>Availability & Plus</h3>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, marginBottom: 6, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(e) => setFilterParam('inStockOnly', e.target.checked ? 'true' : '')}
          />
          <span>Exclude Out of Stock</span>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={membershipOnly}
            onChange={(e) => setFilterParam('membershipOnly', e.target.checked ? 'true' : '')}
          />
          <span>CartNest Plus Eligible</span>
        </label>
      </div>
    </>
  );

  const headingLabel =
    pageTitle ||
    (deptMeta ? deptMeta.name : effectiveBrand ? `Brand: ${effectiveBrand}` : q ? `${t('search.resultsFor')} "${q}"` : 'All Marketplace Products');

  return (
    <div className={styles.searchLayout}>
      <nav className={styles.breadcrumbs} aria-label="Breadcrumb">
        <Link to="/">Home</Link>
        <span>›</span>
        {deptMeta ? <strong>{deptMeta.name}</strong> : <strong>{headingLabel}</strong>}
      </nav>

      <div className={styles.topMetaBar}>
        <div>
          <strong style={{ fontSize: 15 }}>{headingLabel}</strong>
          {data && (
            <span style={{ color: '#565959', fontSize: 13, marginLeft: 10 }}>
              {data.total === 0
                ? '0 results'
                : `${(data.page - 1) * data.limit + 1}–${Math.min(data.page * data.limit, data.total)} of ${data.total} results`}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            className={`cn-btn cn-btn-secondary ${styles.mobileFilterBtn}`}
            style={{ padding: '6px 12px' }}
            onClick={() => setMobileFiltersOpen(true)}
          >
            <SlidersHorizontal size={14} /> {t('search.filters')}
          </button>

          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
            <span>{t('search.sortBy')}:</span>
            <select
              value={sort}
              onChange={(e) => setFilterParam('sort', e.target.value)}
              style={{ padding: '5px 8px', borderRadius: 6, border: '1px solid #cbd5e1', background: '#f8fafc' }}
            >
              <option value="featured">{t('search.sortFeatured')}</option>
              <option value="price_asc">{t('search.sortPriceAsc')}</option>
              <option value="price_desc">{t('search.sortPriceDesc')}</option>
              <option value="rating">{t('search.sortRating')}</option>
              <option value="newest">{t('search.sortNewest')}</option>
              <option value="discount">{t('search.sortDiscount')}</option>
            </select>
          </label>
        </div>
      </div>

      <div className={styles.mainGrid}>
        <aside className={`${styles.sidebar} ${styles.sidebarDesktop}`} aria-label="Search Filters">
          {renderFacetsBody()}
        </aside>

        <section>
          {query.isLoading ? (
            <div className="cn-card" style={{ padding: 36, textAlign: 'center' }}>{t('common.loading')}</div>
          ) : query.isError ? (
            <div className="cn-card" style={{ padding: 36, textAlign: 'center' }}>
              <p>Error loading results: {query.error.message}</p>
              <button type="button" className="cn-btn cn-btn-primary" onClick={() => query.refetch()}>{t('common.retry')}</button>
            </div>
          ) : data.items.length === 0 ? (
            <div className="cn-card" style={{ padding: 32, textAlign: 'center' }}>
              <h2 style={{ marginTop: 0 }}>{t('search.noResults')}</h2>
              <p style={{ color: '#565959' }}>{t('search.tryRemoving')}</p>
              <button type="button" className="cn-btn cn-btn-primary" onClick={clearAllFilters}>
                {t('search.clearFilters')}
              </button>
              {data.suggestions?.length > 0 && (
                <div style={{ marginTop: 22, textAlign: 'left' }}>
                  <h3>Popular Picks on CartNest</h3>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 10 }}>
                    {data.suggestions.map((s) => (
                      <Link key={s.id} to={`/product/${s.slug}`} className="cn-card" style={{ color: '#0f1111' }}>
                        <img src={s.mediaUrls?.[0]} alt={s.title} style={{ width: '100%', height: 110, objectFit: 'contain' }} />
                        <div style={{ fontSize: 13, fontWeight: 600, marginTop: 6 }}>{s.title}</div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className={styles.resultsGrid}>
                {data.items.map((item) => (
                  <ProductCard key={item.id} product={item} />
                ))}
              </div>

              {data.totalPages > 1 && (
                <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 20 }}>
                  <button
                    type="button"
                    className="cn-btn cn-btn-secondary"
                    disabled={data.page <= 1}
                    onClick={() => setFilterParam('page', data.page - 1)}
                  >
                    Previous
                  </button>
                  <span style={{ alignSelf: 'center', fontSize: 13, fontWeight: 600 }}>
                    Page {data.page} of {data.totalPages}
                  </span>
                  <button
                    type="button"
                    className="cn-btn cn-btn-secondary"
                    disabled={data.page >= data.totalPages}
                    onClick={() => setFilterParam('page', data.page + 1)}
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* Mobile Slide-In Filter Drawer */}
      {mobileFiltersOpen && (
        <div
          className={styles.drawerOverlay}
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Search Filters"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileFiltersOpen(false);
          }}
        >
          <div className={styles.drawerContent}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
              <strong>{t('search.filters')}</strong>
              <button type="button" onClick={() => setMobileFiltersOpen(false)} aria-label="Close filters" style={{ background: 'none', border: 'none' }}>
                <X size={20} />
              </button>
            </div>
            <div className={styles.sidebar} style={{ border: 'none', padding: 0 }}>
              {renderFacetsBody()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
