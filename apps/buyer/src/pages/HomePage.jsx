import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { useStorefront } from '../context/StorefrontContext.jsx';
import { ProductCard } from '../components/ProductCard.jsx';
import { formatINR } from '@cartnest/shared';
import styles from './HomePage.module.css';

export function HomePage() {
  const { pinCode, recentSlugs, t } = useStorefront();
  const [slideIdx, setSlideIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef(null);

  const homeQuery = useQuery({
    queryKey: ['storefront-home', pinCode, recentSlugs.slice(0, 6).join(',')],
    queryFn: () =>
      apiRequest(
        `/storefront/home?pinCode=${encodeURIComponent(pinCode)}&recent=${encodeURIComponent(recentSlugs.slice(0, 6).join(','))}`
      )
  });

  const data = homeQuery.data;
  const totalSlides = 1 + (data?.fullBanners?.length || 0);

  useEffect(() => {
    if (paused || totalSlides <= 1) return undefined;
    const timer = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % totalSlides);
    }, 6000);
    return () => clearInterval(timer);
  }, [paused, totalSlides]);

  if (homeQuery.isLoading) {
    return (
      <div className={styles.homeWrap}>
        <div className="cn-card" style={{ padding: 32, textAlign: 'center' }}>{t('common.loading')}</div>
      </div>
    );
  }

  if (homeQuery.isError) {
    return (
      <div className={styles.homeWrap}>
        <div className="cn-card" style={{ textAlign: 'center', padding: 32 }}>
          <p>Failed to load storefront: {homeQuery.error.message}</p>
          <button type="button" className="cn-btn cn-btn-primary" onClick={() => homeQuery.refetch()}>
            {t('common.retry')}
          </button>
        </div>
      </div>
    );
  }

  const heroPanels = data.heroPanels || [];
  const fullBanners = data.fullBanners || [];
  const shoppingCards = data.shoppingCards || [];
  const rows = data.rows || {};

  const cardTileItems = [
    rows.dealsUnder499?.slice(0, 4) || [],
    rows.appliancesCard?.slice(0, 4) || rows.trending?.slice(0, 4) || [],
    rows.localMakersCard?.slice(0, 4) || rows.limitedTimeOffers?.slice(0, 4) || [],
    rows.computersCard?.slice(0, 4) || rows.recommended?.slice(0, 4) || []
  ];

  function handleTouchStart(e) {
    touchStartX.current = e.touches[0].clientX;
  }

  function handleTouchEnd(e) {
    if (touchStartX.current === null) return;
    const diff = touchStartX.current - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 40) {
      setSlideIdx((prev) => (diff > 0 ? (prev + 1) % totalSlides : (prev - 1 + totalSlides) % totalSlides));
    }
    touchStartX.current = null;
  }

  return (
    <div className={styles.homeWrap}>
      {/* Top 4-Panel Carousel + Full-Width Campaign Support */}
      <section
        className={styles.carouselRegion}
        aria-label="Featured Marketplace Campaigns"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div className={styles.carouselControls}>
          <button
            type="button"
            className={styles.ctrlBtn}
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? t('home.playCarousel') : t('home.pauseCarousel')}
          >
            {paused ? <Play size={14} /> : <Pause size={14} />}
            <span>{paused ? t('home.playCarousel') : t('home.pauseCarousel')}</span>
          </button>
          <button
            type="button"
            className={styles.ctrlBtn}
            onClick={() => setSlideIdx((prev) => (prev - 1 + totalSlides) % totalSlides)}
            aria-label={t('home.prevSlide')}
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            className={styles.ctrlBtn}
            onClick={() => setSlideIdx((prev) => (prev + 1) % totalSlides)}
            aria-label={t('home.nextSlide')}
          >
            <ChevronRight size={16} />
          </button>
        </div>

        {slideIdx === 0 ? (
          <div className={styles.panelGrid4}>
            {heroPanels.map((panel) => (
              <Link
                key={panel.id}
                to={panel.linkUrl}
                className={styles.offerPanel}
                style={{
                  background: `linear-gradient(155deg, ${panel.themeColor || '#1d4ed8'}, #0f172a)`
                }}
              >
                <div>
                  <span className={styles.panelBadge}>{panel.badgeText || 'OFFER'}</span>
                  <h2 className={styles.panelTitle}>{panel.title}</h2>
                  <p className={styles.panelSub}>{panel.subtitle}</p>
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 10 }}>
                  <span className={styles.panelCta}>{t('home.shopNow')} →</span>
                  <img
                    src={panel.imageUrl}
                    alt={panel.title}
                    style={{ width: 96, height: 54, objectFit: 'cover', borderRadius: 6, border: '1px solid rgba(255,255,255,0.25)' }}
                  />
                </div>
              </Link>
            ))}
          </div>
        ) : (
          (() => {
            const banner = fullBanners[slideIdx - 1] || fullBanners[0];
            if (!banner) return null;
            return (
              <Link to={banner.linkUrl} className={styles.fullBannerSlide}>
                <span className={styles.panelBadge}>{banner.badgeText}</span>
                <h2 style={{ fontSize: 32, margin: '12px 0 8px' }}>{banner.title}</h2>
                <p style={{ fontSize: 16, maxWidth: 680, color: '#e2e8f0' }}>{banner.subtitle}</p>
                <span className="cn-btn cn-btn-primary" style={{ marginTop: 12 }}>
                  {t('home.exploreMore')} →
                </span>
              </Link>
            );
          })()
        )}
      </section>

      {/* Four White 2x2 Shopping Cards */}
      <section className={styles.cards4Row} aria-label="Curated shopping collections">
        {shoppingCards.map((card, cIdx) => (
          <div key={card.id} className={styles.whiteCard}>
            <div>
              <h2 className={styles.whiteCardTitle}>{card.title}</h2>
              <div className={styles.tile2x2}>
                {(cardTileItems[cIdx] || []).map((item) => (
                  <Link key={item.id} to={`/product/${item.slug}`} className={styles.tileLink}>
                    <img src={item.imageUrl} alt={item.title} loading="lazy" className={styles.tileImg} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 600 }}>
                      {item.title}
                    </span>
                    <span style={{ color: '#cc0c39', fontWeight: 700, fontSize: 11 }}>
                      {formatINR(item.pricePaise)}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
            <Link to={card.linkUrl} style={{ marginTop: 12, fontSize: 13, fontWeight: 600 }}>
              {t('home.seeAllDeals')}
            </Link>
          </div>
        ))}
      </section>

      {/* 20 Departments Quick Strip */}
      <section className={styles.sectionBox} aria-label="All 20 Departments">
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>Shop by Department (All 20 Categories)</h2>
          <Link to="/departments">View Directory & Special Hubs</Link>
        </div>
        <div className={styles.deptStrip}>
          {(data.departments || []).map((dept) => (
            <Link key={dept.id} to={`/department/${dept.slug}`} className={styles.deptPill}>
              {dept.shortName}
            </Link>
          ))}
        </div>
      </section>

      {/* Product Row: Deals Under ₹499 */}
      <ProductRow title={t('home.dealsUnder499')} link="/search?maxPrice=49900&sort=discount" items={rows.dealsUnder499} />

      {/* Product Row: Trending across India */}
      <ProductRow title={t('home.trendingProducts')} link="/bestsellers" items={rows.trending} />

      {/* Product Row: Limited-Time Offers */}
      <ProductRow title={t('home.limitedTimeOffers')} link="/deals" items={rows.limitedTimeOffers} />

      {/* Product Row: Recommended */}
      <ProductRow title={t('home.recommended')} link="/search?sort=rating" items={rows.recommended} />

      {/* Product Row: Recently Viewed / Pick up where you left off */}
      <ProductRow title={t('home.recentlyViewed')} link="/search" items={rows.recentlyViewed} />

      {/* Product Row: Continue Shopping */}
      <ProductRow title={t('home.continueShopping')} link="/new-releases" items={rows.continueShopping} />

      {/* Product Row: Buy Again */}
      <ProductRow title={t('home.buyAgain')} link="/orders" items={rows.buyAgain} />

      {/* Product Row: Frequently Bought Together */}
      <ProductRow title={t('home.frequentlyBought')} link="/department/electronics" items={rows.frequentlyBoughtTogether} />
    </div>
  );
}

function ProductRow({ title, link, items = [] }) {
  if (!items || items.length === 0) return null;
  return (
    <section className={styles.sectionBox}>
      <div className={styles.sectionHeader}>
        <h2 className={styles.sectionTitle}>{title}</h2>
        <Link to={link} style={{ fontSize: 13, fontWeight: 600 }}>See more</Link>
      </div>
      <div className={styles.rowScroller}>
        {items.map((item) => (
          <ProductCard key={item.id} product={item} />
        ))}
      </div>
    </section>
  );
}
