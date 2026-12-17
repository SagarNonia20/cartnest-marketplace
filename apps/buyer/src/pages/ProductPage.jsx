import React, { useState, useEffect, useRef } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Share2, ShieldCheck, Truck, RotateCcw, FileText, MapPin,
  Maximize2, PlayCircle, Bell, Heart, Scale, ThumbsUp, Flag, X
} from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { formatINR, calcDiscountPercent, formatISTDate, isValidPinCode } from '@cartnest/shared';
import { apiRequest } from '../lib/api.js';
import { useStorefront } from '../context/StorefrontContext.jsx';
import { ProductCard } from '../components/ProductCard.jsx';
import styles from './ProductPage.module.css';

export function ProductPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { pinCode, updatePinCode, recordProductView, addToCart, toggleCompare, compareSlugs, user, showToast, t } = useStorefront();

  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [selectedOfferId, setSelectedOfferId] = useState('');
  const [activeMediaIdx, setActiveMediaIdx] = useState(0);
  const [videoMode, setVideoMode] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [qty, setQty] = useState(1);
  const [pinDraft, setPinDraft] = useState(pinCode);

  const [reviewSort, setReviewSort] = useState('recent');
  const [reviewRatingFilter, setReviewRatingFilter] = useState(0);
  const [reviewForm, setReviewForm] = useState({ rating: 5, title: '', body: '' });
  const [questionText, setQuestionText] = useState('');
  const touchStartX = useRef(null);

  const pdpQuery = useQuery({
    queryKey: ['product-detail', slug, pinCode],
    queryFn: () => apiRequest(`/catalog/products/${slug}?pinCode=${encodeURIComponent(pinCode)}`)
  });

  const product = pdpQuery.data?.product;

  useEffect(() => {
    if (product?.slug) {
      recordProductView(product.slug);
      document.title = `${product.title} — CartNest.in`;
    }
  }, [product?.slug, product?.title, recordProductView]);

  useEffect(() => {
    if (product?.variants?.length) {
      const def = product.defaultVariant || product.variants[0];
      setSelectedVariantId(def.id);
      setSelectedOfferId(def.featuredOffer?.id || def.offers?.[0]?.id || '');
      setActiveMediaIdx(0);
      setVideoMode(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id]);

  if (pdpQuery.isLoading) {
    return <div className={styles.pdpWrap} style={{ padding: 48, textAlign: 'center' }}>{t('common.loading')}</div>;
  }

  if (pdpQuery.isError || !product) {
    return (
      <div className={styles.pdpWrap} style={{ padding: 48, textAlign: 'center' }}>
        <h1>Product not found</h1>
        <p>{pdpQuery.error?.message || 'This listing may have been removed.'}</p>
        <Link to="/" className="cn-btn cn-btn-primary">Back to Homepage</Link>
      </div>
    );
  }

  const activeVariant = product.variants.find((v) => v.id === selectedVariantId) || product.variants[0];
  const offers = activeVariant?.offers || [];
  const activeOffer = offers.find((o) => o.id === selectedOfferId) || activeVariant?.featuredOffer || offers[0];
  const availableStock = activeOffer ? Math.max(0, activeOffer.stockQty - activeOffer.reservedQty) : 0;

  const mediaGallery = Array.from(new Set([activeVariant?.imageUrl, ...(product.mediaUrls || [])].filter(Boolean)));
  const currentImg = mediaGallery[activeMediaIdx] || mediaGallery[0];
  const discountPct = activeOffer ? calcDiscountPercent(activeOffer.mrpPaise, activeOffer.pricePaise) : 0;
  const pinInfo = product.pinInfo;

  function selectVariant(v) {
    setSelectedVariantId(v.id);
    setSelectedOfferId(v.featuredOffer?.id || v.offers?.[0]?.id || '');
    setActiveMediaIdx(0);
    setVideoMode(false);
    setQty(1);
  }

  async function handleAddCart() {
    if (!activeOffer) return;
    try {
      await addToCart({ offerId: activeOffer.id, quantity: qty });
    } catch (err) {
      showToast(err.message, 'warn');
    }
  }

  function handleBuyNow() {
    if (!activeOffer) return;
    navigate(`/checkout?mode=buy-now&offerId=${encodeURIComponent(activeOffer.id)}&qty=${qty}`);
  }

  async function handleAlert(alertType) {
    if (!user) return navigate('/login');
    await apiRequest('/alerts', {
      method: 'POST',
      body: {
        productId: product.id,
        variantId: activeVariant.id,
        alertType,
        targetPricePaise: alertType === 'PRICE_DROP' ? Math.round((activeOffer?.pricePaise || 10000) * 0.9) : undefined
      }
    });
    showToast(alertType === 'PRICE_DROP' ? 'Price-drop alert enabled' : 'Back-in-stock alert enabled', 'success');
  }

  async function handleWishlistAdd() {
    if (!user) return navigate('/login');
    const wls = await apiRequest('/wishlists');
    let wlId = wls.wishlists?.[0]?.id;
    if (!wlId) {
      const created = await apiRequest('/wishlists', { method: 'POST', body: { name: 'Saved Items', privacy: 'PRIVATE' } });
      wlId = created.wishlist.id;
    }
    await apiRequest(`/wishlists/${wlId}/items`, {
      method: 'POST',
      body: { productId: product.id, variantId: activeVariant?.id }
    });
    showToast('Added to Wish List', 'success');
  }

  async function submitReview(e) {
    e.preventDefault();
    if (!user) return navigate('/login');
    try {
      await apiRequest(`/products/${product.id}/reviews`, {
        method: 'POST',
        body: reviewForm
      });
      setReviewForm({ rating: 5, title: '', body: '' });
      showToast('Review submitted!', 'success');
      queryClient.invalidateQueries({ queryKey: ['product-detail', slug] });
    } catch (err) {
      showToast(err.message, 'warn');
    }
  }

  async function submitQuestion(e) {
    e.preventDefault();
    if (!user) return navigate('/login');
    if (!questionText.trim()) return;
    await apiRequest(`/products/${product.id}/questions`, {
      method: 'POST',
      body: { question: questionText }
    });
    setQuestionText('');
    showToast('Question posted to sellers & buyers', 'success');
    queryClient.invalidateQueries({ queryKey: ['product-detail', slug] });
  }

  const priceChartData = (activeVariant?.priceHistory || []).map((pt) => ({
    date: formatISTDate(pt.recordedAt, { day: 'numeric', month: 'short' }),
    price: Math.round(pt.lowestPricePaise / 100)
  }));

  const sortedReviews = [...(product.reviews || [])]
    .filter((r) => (reviewRatingFilter ? r.rating === reviewRatingFilter : true))
    .sort((a, b) => (reviewSort === 'helpful' ? b.helpfulCount - a.helpfulCount : new Date(b.createdAt) - new Date(a.createdAt)));

  // JSON-LD Product Structured Data
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.title,
    sku: activeVariant?.skuCode,
    brand: { '@type': 'Brand', name: product.brand.name },
    offers: activeOffer
      ? {
          '@type': 'Offer',
          priceCurrency: 'INR',
          price: (activeOffer.pricePaise / 100).toFixed(2),
          availability: availableStock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock'
        }
      : undefined
  };

  return (
    <div className={styles.pdpWrap}>
      <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>

      <nav className={styles.breadcrumbs} aria-label="Breadcrumb">
        <Link to="/">Home</Link>
        <span>›</span>
        <Link to={`/department/${product.department.slug}`}>{product.department.name}</Link>
        <span>›</span>
        <Link to={`/brands/${product.brand.slug}`}>{product.brand.name}</Link>
        <span>›</span>
        <span>{product.title}</span>
      </nav>

      {product.approvalStatus === 'RECALLED' && (
        <div role="alert" style={{ background: '#fef2f2', border: '1px solid #dc2626', color: '#991b1b', padding: 12, borderRadius: 8, marginBottom: 14 }}>
          <strong>Safety Recall Notice:</strong> {product.recallNotice || 'This item has been recalled by marketplace safety compliance and cannot be purchased.'}
        </div>
      )}

      <div className={styles.pdpGrid3}>
        {/* Left Column: Thumbnail Rail + Zoomable Main Gallery + Video */}
        <div className={styles.galleryCol}>
          <div className={styles.thumbRail}>
            {mediaGallery.map((url, idx) => (
              <button
                key={url}
                type="button"
                className={`${styles.thumbBtn} ${!videoMode && activeMediaIdx === idx ? styles.thumbBtnActive : ''}`}
                onClick={() => {
                  setVideoMode(false);
                  setActiveMediaIdx(idx);
                }}
                aria-label={`View product image ${idx + 1}`}
              >
                <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
              </button>
            ))}
            {product.videoUrl && (
              <button
                type="button"
                className={`${styles.thumbBtn} ${videoMode ? styles.thumbBtnActive : ''}`}
                onClick={() => setVideoMode(true)}
                aria-label="Preview product video"
              >
                <PlayCircle size={26} color="#007185" style={{ margin: 'auto' }} />
              </button>
            )}
          </div>

          <div>
            <div
              className={styles.mainStage}
              onTouchStart={(e) => { touchStartX.current = e.touches[0].clientX; }}
              onTouchEnd={(e) => {
                if (touchStartX.current === null) return;
                const diff = touchStartX.current - e.changedTouches[0].clientX;
                if (Math.abs(diff) > 36) {
                  setActiveMediaIdx((i) => (diff > 0 ? (i + 1) % mediaGallery.length : (i - 1 + mediaGallery.length) % mediaGallery.length));
                }
                touchStartX.current = null;
              }}
            >
              {videoMode ? (
                <div style={{ padding: 24, textAlign: 'center' }}>
                  <PlayCircle size={56} color="#007185" style={{ margin: '0 auto 12px' }} />
                  <strong>Interactive Product Walkthrough (Local Studio Preview)</strong>
                  <p style={{ fontSize: 13, color: '#565959' }}>Inspecting {product.title} ({activeVariant?.title})</p>
                </div>
              ) : (
                <img
                  src={currentImg}
                  alt={product.title}
                  className={`${styles.mainImg} ${zoomed ? styles.mainImgZoomed : ''}`}
                  onClick={() => setZoomed((z) => !z)}
                />
              )}
              <button
                type="button"
                onClick={() => setFullscreenOpen(true)}
                aria-label="Open fullscreen product view"
                style={{ position: 'absolute', bottom: 10, right: 10, background: 'rgba(255,255,255,0.9)', border: '1px solid #cbd5e1', borderRadius: 6, padding: 6, cursor: 'pointer' }}
              >
                <Maximize2 size={16} />
              </button>
            </div>
            <div style={{ textAlign: 'center', fontSize: 12, color: '#565959', marginTop: 6 }}>
              Click image to zoom · Swipe on mobile · Tap maximize for full view
            </div>
          </div>
        </div>

        {/* Center Column: Product Specs, Variant Selector, Offers & Q&A */}
        <div>
          <h1 style={{ fontSize: 22, margin: '0 0 6px', lineHeight: 1.3 }}>{product.title}</h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', fontSize: 13 }}>
            <Link to={`/brands/${product.brand.slug}`}>Visit the {product.brand.name} Store</Link>
            <span>|</span>
            <span>★ {product.avgRating} ({product.reviewCount} ratings)</span>
            <span>·</span>
            <span style={{ color: '#565959' }}>{product.soldCount30d}+ bought in past month</span>
          </div>

          <hr style={{ border: 0, borderTop: '1px solid #e2e8f0', margin: '12px 0' }} />

          {activeOffer ? (
            <div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                {discountPct > 0 && <span style={{ color: '#cc0c39', fontSize: 24, fontWeight: 500 }}>-{discountPct}%</span>}
                <span style={{ fontSize: 28, fontWeight: 700 }}>{formatINR(activeOffer.pricePaise)}</span>
              </div>
              {activeOffer.mrpPaise > activeOffer.pricePaise && (
                <div style={{ fontSize: 13, color: '#565959' }}>
                  {t('product.mrp')}: <span style={{ textDecoration: 'line-through' }}>{formatINR(activeOffer.mrpPaise)}</span>
                </div>
              )}
              <div style={{ fontSize: 13, marginTop: 4 }}>{t('product.inclusiveTaxes')} · GST {(product.gstRateBps / 100).toFixed(0)}% included</div>
              {activeOffer.bulkPricePaise && (
                <div style={{ fontSize: 12, color: '#007185', marginTop: 4, fontWeight: 600 }}>
                  Business Bulk Price: {formatINR(activeOffer.bulkPricePaise)} / unit on {activeOffer.bulkMinQty}+ units
                </div>
              )}
            </div>
          ) : (
            <div style={{ color: '#b12704', fontWeight: 700 }}>No active seller offers currently available.</div>
          )}

          {/* Variant Selector */}
          <div style={{ marginTop: 14 }}>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>
              Selected Configuration: <span style={{ fontWeight: 500 }}>{activeVariant?.title}</span> (SKU: <code>{activeVariant?.skuCode}</code>)
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {product.variants.map((v) => {
                const isPicked = v.id === activeVariant?.id;
                const price = v.featuredOffer?.pricePaise || v.mrpPaise;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => selectVariant(v)}
                    style={{
                      padding: '8px 12px',
                      borderRadius: 8,
                      border: isPicked ? '2px solid #e77600' : '1px solid #cbd5e1',
                      background: isPicked ? '#fef8f2' : '#ffffff',
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <div style={{ fontSize: 13, fontWeight: 700 }}>{v.title}</div>
                    <div style={{ fontSize: 12, color: '#565959' }}>{formatINR(price)}</div>
                  </button>
                );
              })}
            </div>
            {['fashion', 'footwear'].includes(product.department.slug) && (
              <button
                type="button"
                onClick={() => setSizeGuideOpen(true)}
                style={{ marginTop: 8, background: 'none', border: 'none', color: '#007185', cursor: 'pointer', padding: 0, fontSize: 13, fontWeight: 600 }}
              >
                View Indian Size Guide
              </button>
            )}
          </div>

          <div className={styles.trustStrip}>
            <div><RotateCcw size={20} style={{ margin: '0 auto 4px' }} /><div>{product.returnWindowDays}-Day Returnable</div></div>
            <div><Truck size={20} style={{ margin: '0 auto 4px' }} /><div>{product.codEligible ? 'Pay on Delivery' : 'Prepaid Only'}</div></div>
            <div><ShieldCheck size={20} style={{ margin: '0 auto 4px' }} /><div>{product.warrantySummary}</div></div>
            <div><FileText size={20} style={{ margin: '0 auto 4px' }} /><div>GST Invoice Included</div></div>
          </div>

          <h2 style={{ fontSize: 16, margin: '14px 0 8px' }}>About this item</h2>
          <ul style={{ paddingLeft: 18, margin: '0 0 14px', display: 'grid', gap: 6, fontSize: 13.5 }}>
            {(product.bulletPoints || []).map((b, i) => <li key={i}>{b}</li>)}
          </ul>
          <p style={{ fontSize: 13.5, color: '#334155' }}>{product.description}</p>

          <h3 style={{ fontSize: 15, margin: '16px 0 8px' }}>Technical Specifications</h3>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <tbody>
              {Object.entries({ ...(product.specs || {}), ...(activeVariant?.attributes || {}) }).map(([k, v]) => (
                <tr key={k}>
                  <th style={{ textAlign: 'left', padding: '7px 10px', background: '#f8fafc', border: '1px solid #e2e8f0', width: '38%' }}>{k}</th>
                  <td style={{ padding: '7px 10px', border: '1px solid #e2e8f0' }}>{String(v)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Price History Chart */}
          {priceChartData.length > 0 && (
            <div style={{ marginTop: 18 }}>
              <h3 style={{ fontSize: 15, marginBottom: 8 }}>Price History ({activeVariant?.title})</h3>
              <div style={{ height: 170, border: '1px solid #e2e8f0', borderRadius: 8, padding: 8 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={priceChartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" fontSize={11} />
                    <YAxis fontSize={11} />
                    <Tooltip formatter={(val) => `₹${val.toLocaleString('en-IN')}`} />
                    <Area type="monotone" dataKey="price" stroke="#007185" fill="#cffafe" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Product Q&A */}
          <div style={{ marginTop: 22 }}>
            <h3 style={{ fontSize: 16, marginBottom: 8 }}>{t('product.qa')}</h3>
            <form onSubmit={submitQuestion} style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <input
                type="text"
                value={questionText}
                onChange={(e) => setQuestionText(e.target.value)}
                placeholder="Have a question? Ask verified buyers or the seller..."
                style={{ flex: 1, padding: '7px 10px', border: '1px solid #cbd5e1', borderRadius: 6 }}
              />
              <button type="submit" className="cn-btn cn-btn-secondary">Ask</button>
            </form>
            {(product.questions || []).map((q) => (
              <div key={q.id} style={{ padding: '10px 0', borderTop: '1px solid #e2e8f0', fontSize: 13 }}>
                <div><strong>Q:</strong> {q.question}</div>
                {q.answer && <div style={{ marginTop: 4, color: '#334155' }}><strong>A:</strong> {q.answer} <span style={{ color: '#565959', fontSize: 11 }}>({q.answeredBy})</span></div>}
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: Sticky Purchase Panel (Buy Box) + Alternate Sellers */}
        <aside className={styles.buyBox} aria-label="Purchase options">
          {activeOffer ? (
            <>
              <div style={{ fontSize: 24, fontWeight: 700 }}>{formatINR(activeOffer.pricePaise)}</div>
              <div style={{ fontSize: 12, color: '#007600', fontWeight: 700 }}>
                {pinInfo?.isServiceable
                  ? `FREE delivery in ${activeOffer.deliveryDays || pinInfo.standardDays} day(s) to ${pinInfo.city} (${pinInfo.pinCode})`
                  : pinInfo?.message || 'Check PIN serviceability below'}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (isValidPinCode(pinDraft)) updatePinCode(pinDraft);
                  else showToast('Enter valid 6-digit PIN', 'warn');
                }}
                style={{ display: 'flex', gap: 6, alignItems: 'center' }}
              >
                <MapPin size={15} color="#007185" />
                <input
                  type="text"
                  maxLength={6}
                  value={pinDraft}
                  onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, ''))}
                  aria-label="Delivery PIN code"
                  style={{ width: 92, padding: '4px 8px', border: '1px solid #cbd5e1', borderRadius: 4, fontSize: 12 }}
                />
                <button type="submit" className="cn-btn cn-btn-secondary" style={{ padding: '4px 10px', fontSize: 12 }}>
                  Check
                </button>
              </form>

              <div style={{ fontSize: 15, fontWeight: 700, color: availableStock > 0 ? '#007600' : '#b12704' }}>
                {availableStock === 0 ? t('product.outOfStock') : availableStock <= 3 ? t('product.onlyLeft', { count: availableStock }) : t('product.inStock')}
              </div>

              <div style={{ fontSize: 12.5, color: '#565959' }}>
                <div>{t('product.fulfilledBy')}: <strong>{activeOffer.fulfillmentType}</strong></div>
                <div>
                  {t('product.soldBy')}:{' '}
                  <Link to={`/seller/${activeOffer.sellerSlug}`}>
                    <strong>{activeOffer.sellerName}</strong>
                  </Link>{' '}
                  (★ {activeOffer.sellerRating})
                </div>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                <span>Qty:</span>
                <select
                  value={qty}
                  onChange={(e) => setQty(Number(e.target.value))}
                  disabled={availableStock === 0}
                  style={{ padding: '5px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }}
                >
                  {Array.from({ length: Math.min(10, Math.max(1, availableStock)) }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                className="cn-btn cn-btn-primary"
                disabled={availableStock === 0 || !pinInfo?.isServiceable || product.approvalStatus === 'RECALLED'}
                onClick={handleAddCart}
              >
                {t('product.addToCart')}
              </button>

              <button
                type="button"
                className="cn-btn cn-btn-buy"
                disabled={availableStock === 0 || !pinInfo?.isServiceable || product.approvalStatus === 'RECALLED'}
                onClick={handleBuyNow}
              >
                {t('product.buyNow')}
              </button>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                <button type="button" className="cn-btn cn-btn-secondary" style={{ fontSize: 12, padding: '6px 8px' }} onClick={handleWishlistAdd}>
                  <Heart size={13} /> Save
                </button>
                <button type="button" className="cn-btn cn-btn-secondary" style={{ fontSize: 12, padding: '6px 8px' }} onClick={() => toggleCompare(product.slug)}>
                  <Scale size={13} /> {compareSlugs.includes(product.slug) ? 'Compared' : 'Compare'}
                </button>
                <button type="button" className="cn-btn cn-btn-secondary" style={{ fontSize: 12, padding: '6px 8px' }} onClick={() => handleAlert(availableStock === 0 ? 'BACK_IN_STOCK' : 'PRICE_DROP')}>
                  <Bell size={13} /> {availableStock === 0 ? 'Stock Alert' : 'Deal Alert'}
                </button>
                <button
                  type="button"
                  className="cn-btn cn-btn-secondary"
                  style={{ fontSize: 12, padding: '6px 8px' }}
                  onClick={() => {
                    navigator.clipboard?.writeText(window.location.href);
                    showToast('Product link copied!', 'success');
                  }}
                >
                  <Share2 size={13} /> Share
                </button>
              </div>

              {/* Other Sellers on CartNest (Transparent Featured Offer Override) */}
              {offers.length > 1 && (
                <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 10, marginTop: 4 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>
                    {t('product.otherSellers')} ({offers.length})
                  </div>
                  {offers.map((offer) => {
                    const isPicked = offer.id === activeOffer.id;
                    return (
                      <div key={offer.id} className={`${styles.sellerCard} ${isPicked ? styles.sellerCardActive : ''}`}>
                        <div>
                          <div style={{ fontWeight: 700 }}>{formatINR(offer.pricePaise)}</div>
                          <div style={{ fontSize: 11.5, color: '#565959' }}>
                            {offer.sellerName} (★ {offer.sellerRating}) · {offer.deliveryDays}d
                          </div>
                        </div>
                        <button
                          type="button"
                          className="cn-btn cn-btn-secondary"
                          style={{ padding: '4px 10px', fontSize: 12 }}
                          onClick={() => setSelectedOfferId(offer.id)}
                        >
                          {isPicked ? 'Selected' : 'Pick Offer'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <div style={{ color: '#b12704', fontWeight: 600 }}>Currently unavailable from sellers.</div>
          )}
        </aside>
      </div>

      {/* Below the fold: Related Products */}
      {pdpQuery.data?.relatedProducts?.length > 0 && (
        <section style={{ marginTop: 30, paddingTop: 18, borderTop: '1px solid #e2e8f0' }}>
          <h2 style={{ fontSize: 18, marginBottom: 12 }}>Products related to this item</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 12 }}>
            {pdpQuery.data.relatedProducts.map((rp) => (
              <ProductCard key={rp.id} product={rp} />
            ))}
          </div>
        </section>
      )}

      {/* Below the fold: Verified-Purchase Reviews + Distribution */}
      <section className={styles.reviewsLayout} aria-label="Customer Reviews">
        <div>
          <h2 style={{ fontSize: 18, marginTop: 0 }}>{t('product.reviews')}</h2>
          <div style={{ fontSize: 16, fontWeight: 700 }}>★ {product.avgRating} out of 5</div>
          <div style={{ fontSize: 12, color: '#565959', marginBottom: 12 }}>
            {product.reviewStats?.totalStored || 0} stored verified/community reviews
          </div>
          {[5, 4, 3, 2, 1].map((star) => {
            const count = product.reviewStats?.distribution?.[star] || 0;
            const total = Math.max(1, product.reviewStats?.totalStored || 1);
            const pct = Math.round((count / total) * 100);
            return (
              <button
                key={star}
                type="button"
                onClick={() => setReviewRatingFilter((cur) => (cur === star ? 0 : star))}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  width: '100%',
                  background: 'none',
                  border: 'none',
                  padding: '4px 0',
                  cursor: 'pointer',
                  fontSize: 13
                }}
              >
                <span style={{ width: 46, textAlign: 'left', color: '#007185' }}>{star} star</span>
                <div style={{ flex: 1, height: 14, background: '#f1f5f9', borderRadius: 4, overflow: 'hidden', border: '1px solid #cbd5e1' }}>
                  <div style={{ width: `${pct}%`, height: '100%', background: '#ffa41c' }} />
                </div>
                <span style={{ width: 38, textAlign: 'right', color: '#565959' }}>{pct}%</span>
              </button>
            );
          })}

          <form onSubmit={submitReview} style={{ marginTop: 20, padding: 14, border: '1px solid #e2e8f0', borderRadius: 8, display: 'grid', gap: 8 }}>
            <strong style={{ fontSize: 14 }}>Write a Customer Review</strong>
            <label style={{ fontSize: 12 }}>
              Rating:
              <select value={reviewForm.rating} onChange={(e) => setReviewForm({ ...reviewForm, rating: Number(e.target.value) })} style={{ marginLeft: 8 }}>
                {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} Stars</option>)}
              </select>
            </label>
            <input
              type="text"
              required
              placeholder="Review headline"
              value={reviewForm.title}
              onChange={(e) => setReviewForm({ ...reviewForm, title: e.target.value })}
              style={{ padding: '7px 9px', border: '1px solid #cbd5e1', borderRadius: 6 }}
            />
            <textarea
              required
              rows={3}
              placeholder="Share your experience with quality, packaging & delivery..."
              value={reviewForm.body}
              onChange={(e) => setReviewForm({ ...reviewForm, body: e.target.value })}
              style={{ padding: '7px 9px', border: '1px solid #cbd5e1', borderRadius: 6 }}
            />
            <button type="submit" className="cn-btn cn-btn-primary">Submit Review</button>
          </form>
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <strong>Top Reviews</strong>
            <select value={reviewSort} onChange={(e) => setReviewSort(e.target.value)} style={{ padding: '5px 8px', borderRadius: 6 }}>
              <option value="recent">Most Recent</option>
              <option value="helpful">Most Helpful</option>
            </select>
          </div>
          {sortedReviews.length === 0 ? (
            <p style={{ color: '#565959' }}>No reviews match this filter yet.</p>
          ) : (
            <div style={{ display: 'grid', gap: 14 }}>
              {sortedReviews.map((rev) => (
                <article key={rev.id} style={{ borderBottom: '1px solid #e2e8f0', paddingBottom: 12 }}>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{rev.user?.fullName || 'CartNest Customer'}</div>
                  <div style={{ fontSize: 13, margin: '3px 0' }}>
                    <span style={{ color: '#de7921' }}>{'★'.repeat(rev.rating)}</span>{' '}
                    <strong>{rev.title}</strong>
                  </div>
                  <div style={{ fontSize: 12, color: '#565959', marginBottom: 6 }}>
                    Reviewed on {formatISTDate(rev.createdAt)}
                    {rev.isVerifiedPurchase && (
                      <span style={{ color: '#c45500', fontWeight: 700, marginLeft: 8 }}>{t('product.verifiedPurchase')}</span>
                    )}
                  </div>
                  <p style={{ margin: '0 0 8px', fontSize: 13.5 }}>{rev.body}</p>
                  {rev.sellerReply && (
                    <div style={{ background: '#f8fafc', borderLeft: '3px solid #007185', padding: '8px 12px', fontSize: 12.5, marginBottom: 8 }}>
                      <strong>Seller Response:</strong> {rev.sellerReply}
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: 10, fontSize: 12 }}>
                    <button
                      type="button"
                      className="cn-btn cn-btn-secondary"
                      style={{ padding: '4px 10px', fontSize: 11.5 }}
                      onClick={async () => {
                        await apiRequest(`/reviews/${rev.id}/helpful`, { method: 'POST' });
                        queryClient.invalidateQueries({ queryKey: ['product-detail', slug] });
                      }}
                    >
                      <ThumbsUp size={12} /> Helpful ({rev.helpfulCount})
                    </button>
                    <button
                      type="button"
                      style={{ background: 'none', border: 'none', color: '#565959', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      onClick={async () => {
                        if (!user) return navigate('/login');
                        await apiRequest(`/reviews/${rev.id}/report`, { method: 'POST' });
                        showToast('Review flagged for moderation', 'info');
                      }}
                    >
                      <Flag size={12} /> Report
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Mobile Sticky Bottom Purchase Actions */}
      {activeOffer && (
        <div className={styles.mobileStickyBuy}>
          <button type="button" className="cn-btn cn-btn-primary" style={{ flex: 1 }} disabled={availableStock === 0} onClick={handleAddCart}>
            {t('product.addToCart')}
          </button>
          <button type="button" className="cn-btn cn-btn-buy" style={{ flex: 1 }} disabled={availableStock === 0} onClick={handleBuyNow}>
            {t('product.buyNow')}
          </button>
        </div>
      )}

      {/* Fullscreen Lightbox */}
      {fullscreenOpen && (
        <div
          role="dialog"
          aria-modal="true"
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.88)', zIndex: 1400, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}
          onClick={() => setFullscreenOpen(false)}
        >
          <button type="button" aria-label="Close fullscreen" style={{ position: 'absolute', top: 18, right: 18, background: '#fff', border: 'none', borderRadius: 999, padding: 8, cursor: 'pointer' }}>
            <X size={20} />
          </button>
          <img src={currentImg} alt={product.title} style={{ maxHeight: '88vh', maxWidth: '90vw', background: '#fff', borderRadius: 10, padding: 12 }} />
        </div>
      )}

      {/* Size Guide Modal */}
      {sizeGuideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', zIndex: 1400, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
          onClick={() => setSizeGuideOpen(false)}
        >
          <div className="cn-card" style={{ width: 'min(480px, 100%)' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Indian Standard Size Chart</h3>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead><tr><th style={{ border: '1px solid #cbd5e1', padding: 6 }}>Size / UK</th><th style={{ border: '1px solid #cbd5e1', padding: 6 }}>Chest (in) / Foot (cm)</th></tr></thead>
              <tbody>
                <tr><td style={{ border: '1px solid #cbd5e1', padding: 6 }}>M / UK 7</td><td style={{ border: '1px solid #cbd5e1', padding: 6 }}>38–40 in / 25.4 cm</td></tr>
                <tr><td style={{ border: '1px solid #cbd5e1', padding: 6 }}>L / UK 8</td><td style={{ border: '1px solid #cbd5e1', padding: 6 }}>40–42 in / 26.2 cm</td></tr>
                <tr><td style={{ border: '1px solid #cbd5e1', padding: 6 }}>XL / UK 9</td><td style={{ border: '1px solid #cbd5e1', padding: 6 }}>42–44 in / 27.1 cm</td></tr>
              </tbody>
            </table>
            <button type="button" className="cn-btn cn-btn-primary" style={{ marginTop: 12 }} onClick={() => setSizeGuideOpen(false)}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
