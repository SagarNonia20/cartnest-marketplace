import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, Heart, Scale, X, Check } from 'lucide-react';
import { formatINR } from '@cartnest/shared';
import { useStorefront } from '../context/StorefrontContext.jsx';
import { apiRequest } from '../lib/api.js';
import styles from './ProductCard.module.css';

export function ProductCard({ product }) {
  const { addToCart, toggleCompare, compareSlugs, user, showToast, t } = useStorefront();
  const navigate = useNavigate();

  const [modalMode, setModalMode] = useState(null); // null | 'quick' | 'variant'
  const [pickedVariantId, setPickedVariantId] = useState(product.defaultVariantId || product.variants?.[0]?.id);
  const [adding, setAdding] = useState(false);

  const isCompared = compareSlugs.includes(product.slug);
  const hasMultipleVariants = (product.variants?.length || 0) > 1;
  const activeVariant = product.variants?.find((v) => v.id === pickedVariantId) || product.variants?.[0];

  async function handleAddAction() {
    if (hasMultipleVariants && modalMode !== 'variant' && modalMode !== 'quick') {
      setModalMode('variant');
      return;
    }
    const offerId = activeVariant?.defaultOfferId || product.defaultOfferId;
    if (!offerId) {
      navigate(`/product/${product.slug}`);
      return;
    }
    try {
      setAdding(true);
      await addToCart({ offerId, quantity: 1 });
      setModalMode(null);
    } catch (err) {
      showToast(err.message, 'warn');
    } finally {
      setAdding(false);
    }
  }

  async function handleSaveWishlist() {
    if (!user) {
      navigate('/login');
      return;
    }
    try {
      const wls = await apiRequest('/wishlists');
      let targetId = wls.wishlists?.[0]?.id;
      if (!targetId) {
        const created = await apiRequest('/wishlists', { method: 'POST', body: { name: 'Saved Items', privacy: 'PRIVATE' } });
        targetId = created.wishlist.id;
      }
      await apiRequest(`/wishlists/${targetId}/items`, {
        method: 'POST',
        body: { productId: product.id, variantId: activeVariant?.id || null }
      });
      showToast('Saved to Wish List', 'success');
    } catch (err) {
      showToast(err.message, 'warn');
    }
  }

  const starsCount = Math.round(product.avgRating || 4);

  return (
    <>
      <article className={styles.card}>
        <div>
          <div className={styles.mediaBox}>
            <Link to={`/product/${product.slug}`} style={{ width: '100%', height: '100%' }}>
              <img
                src={product.imageUrl}
                alt={product.title}
                loading="lazy"
                className={styles.mediaImg}
              />
            </Link>
            {product.isSponsored && <span className={styles.sponsoredTag}>{t('search.sponsored')}</span>}
            <div className={styles.quickActions}>
              <button
                type="button"
                className={styles.iconBtn}
                title={t('product.quickView')}
                aria-label={`Quick view ${product.title}`}
                onClick={() => setModalMode('quick')}
              >
                <Eye size={14} />
              </button>
              <button
                type="button"
                className={`${styles.iconBtn} ${isCompared ? styles.iconBtnActive : ''}`}
                title={t('product.compare')}
                aria-label={`Compare ${product.title}`}
                onClick={() => toggleCompare(product.slug)}
              >
                {isCompared ? <Check size={14} /> : <Scale size={14} />}
              </button>
              <button
                type="button"
                className={styles.iconBtn}
                title={t('product.saveToList')}
                aria-label={`Save ${product.title} to wishlist`}
                onClick={handleSaveWishlist}
              >
                <Heart size={14} />
              </button>
            </div>
          </div>

          <div style={{ marginTop: 8 }}>
            <div className={styles.brandText}>{product.brand?.name}</div>
            <Link to={`/product/${product.slug}`} className={styles.titleLink}>
              {product.title}
            </Link>
          </div>

          <div className={styles.ratingRow} style={{ marginTop: 4 }}>
            <span className={styles.stars} aria-label={`${product.avgRating} out of 5 stars`}>
              {'★'.repeat(starsCount)}{'☆'.repeat(5 - starsCount)}
            </span>
            <span>({product.reviewCount})</span>
            {product.soldCount30d > 200 && (
              <span style={{ color: '#565959', fontSize: 11 }}>· {product.soldCount30d}+ bought</span>
            )}
          </div>

          <div className={styles.priceRow} style={{ marginTop: 6 }}>
            <span className={styles.sellingPrice}>{formatINR(product.pricePaise)}</span>
            {product.mrpPaise > product.pricePaise && (
              <>
                <span className={styles.mrpPrice}>{formatINR(product.mrpPaise)}</span>
                <span className={styles.discountTag}>-{product.discountPercent}%</span>
              </>
            )}
          </div>

          {product.offerTerms && <div className={styles.metaText}>{product.offerTerms}</div>}

          <div className={styles.metaText} style={{ marginTop: 3 }}>
            {product.deliveryDays ? `Get it in ${product.deliveryDays} day(s)` : 'Check PIN on product page'}
          </div>

          {product.stockAvailable === 0 ? (
            <div className={styles.stockLow}>{t('product.outOfStock')}</div>
          ) : product.stockAvailable <= 3 ? (
            <div className={styles.stockLow}>{t('product.onlyLeft', { count: product.stockAvailable })}</div>
          ) : (
            <div className={styles.stockOk}>{t('product.inStock')}</div>
          )}
        </div>

        <div className={styles.actionsRow}>
          <button
            type="button"
            className="cn-btn cn-btn-primary"
            style={{ flex: 1, padding: '7px 10px', fontSize: 12 }}
            disabled={adding || product.stockAvailable === 0}
            onClick={handleAddAction}
          >
            {hasMultipleVariants ? 'Choose Variant & Add' : t('product.addToCart')}
          </button>
        </div>
      </article>

      {/* Quick View or Variant Selection Modal */}
      {modalMode && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-label={modalMode === 'variant' ? 'Select product variant' : 'Product Quick View'}
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalMode(null);
          }}
        >
          <div className={styles.modalCard}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <h3 style={{ margin: 0, fontSize: 17 }}>{product.title}</h3>
              <button type="button" onClick={() => setModalMode(null)} aria-label="Close modal" style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '180px 1fr', gap: 16, marginTop: 14 }}>
              <img
                src={activeVariant?.imageUrl || product.imageUrl}
                alt={product.title}
                style={{ width: '100%', height: 180, objectFit: 'contain', background: '#f8fafc', borderRadius: 8 }}
              />
              <div>
                <div style={{ fontSize: 22, fontWeight: 700 }}>
                  {formatINR(activeVariant?.pricePaise || product.pricePaise)}
                </div>
                <div style={{ fontSize: 12, color: '#565959', marginBottom: 10 }}>
                  SKU: <code>{activeVariant?.skuCode}</code> · Sold by {product.sellerName}
                </div>

                {product.variants?.length > 0 && (
                  <div style={{ marginBottom: 12 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Select Variant:</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {product.variants.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setPickedVariantId(v.id)}
                          style={{
                            padding: '6px 10px',
                            borderRadius: 6,
                            border: v.id === activeVariant?.id ? '2px solid #e77600' : '1px solid #cbd5e1',
                            background: v.id === activeVariant?.id ? '#fef8f2' : '#ffffff',
                            cursor: 'pointer',
                            fontSize: 12,
                            fontWeight: 600
                          }}
                        >
                          {v.title} · {formatINR(v.pricePaise)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="cn-btn cn-btn-primary"
                    disabled={adding || (activeVariant?.stockAvailable ?? product.stockAvailable) === 0}
                    onClick={handleAddAction}
                  >
                    {adding ? 'Adding...' : t('product.addToCart')}
                  </button>
                  <Link to={`/product/${product.slug}`} className="cn-btn cn-btn-secondary">
                    Full Product Details
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
