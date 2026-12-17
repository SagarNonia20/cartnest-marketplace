import React from 'react';
import { Link } from 'react-router-dom';
import { STORE_CONFIG } from '@cartnest/shared';
import { useStorefront } from '../context/StorefrontContext.jsx';
import { CartNestLogo } from './CartNestLogo.jsx';
import styles from './Footer.module.css';

export function Footer() {
  const { t } = useStorefront();

  return (
    <footer className={styles.footerWrap}>
      <button
        type="button"
        className={styles.backToTop}
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      >
        {t('footer.backToTop')}
      </button>

      <div className={styles.footerCols}>
        <div>
          <h3 className={styles.colTitle}>{t('footer.getToKnowUs')}</h3>
          <ul className={styles.colList}>
            <li><Link to="/info/about" className={styles.colLink}>About {STORE_CONFIG.storeName}</Link></li>
            <li><Link to="/local-makers" className={styles.colLink}>CartNest Karigar (Local Makers)</Link></li>
            <li><Link to="/new-brands" className={styles.colLink}>Launchpad New Brands</Link></li>
            <li><Link to="/sitemap" className={styles.colLink}>Site Directory & Sitemap</Link></li>
          </ul>
        </div>

        <div>
          <h3 className={styles.colTitle}>{t('footer.connectWithUs')}</h3>
          <ul className={styles.colList}>
            <li><Link to="/support" className={styles.colLink}>Help & Support Desk</Link></li>
            <li><Link to="/dev/inbox" className={styles.colLink}>Dev Email & OTP Inbox</Link></li>
            <li><Link to="/services" className={styles.colLink}>Recharges, Bills & Travel</Link></li>
            <li><Link to="/departments" className={styles.colLink}>All 20 Departments</Link></li>
          </ul>
        </div>

        <div>
          <h3 className={styles.colTitle}>{t('footer.makeMoneyWithUs')}</h3>
          <ul className={styles.colList}>
            <li><a href="http://localhost:5174" target="_blank" rel="noreferrer" className={styles.colLink}>Sell on {STORE_CONFIG.storeName}</a></li>
            <li><Link to="/business" className={styles.colLink}>CartNest Business Wholesale</Link></li>
            <li><Link to="/info/affiliate" className={styles.colLink}>{t('footer.affiliate')}</Link></li>
            <li><a href="http://localhost:5175" target="_blank" rel="noreferrer" className={styles.colLink}>Marketplace Admin Console</a></li>
          </ul>
        </div>

        <div>
          <h3 className={styles.colTitle}>{t('footer.letUsHelpUs')}</h3>
          <ul className={styles.colList}>
            <li><Link to="/account" className={styles.colLink}>Your Account</Link></li>
            <li><Link to="/orders" className={styles.colLink}>Returns & Order Tracking</Link></li>
            <li><Link to="/info/returns" className={styles.colLink}>100% Purchase Protection & Returns</Link></li>
            <li><Link to="/info/safety-notices" className={styles.colLink}>{t('footer.safety')}</Link></li>
          </ul>
        </div>
      </div>

      <div className={styles.footerBottom}>
        <div style={{ marginBottom: 12 }}>
          <CartNestLogo compact />
        </div>
        <div className={styles.legalLinks}>
          <Link to="/info/terms" className={styles.colLink}>{t('footer.terms')}</Link>
          <Link to="/info/privacy" className={styles.colLink}>{t('footer.privacy')}</Link>
          <Link to="/info/safety-notices" className={styles.colLink}>{t('footer.safety')}</Link>
          <a href="/api/v1/docs" target="_blank" rel="noreferrer" className={styles.colLink}>REST API v1 Docs</a>
        </div>
        <div>
          © {new Date().getFullYear()} {STORE_CONFIG.legalEntityName} · GSTIN: {STORE_CONFIG.gstin} · {STORE_CONFIG.registeredAddress}
        </div>
      </div>
    </footer>
  );
}
