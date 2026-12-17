import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const MEDIA_ROOT = path.resolve(__dirname, '../storage/media');

const DEPT_PALETTES = {
  mobiles: ['#0f172a', '#1d4ed8', '#38bdf8'],
  computers: ['#1e1b4b', '#4338ca', '#818cf8'],
  electronics: ['#18181b', '#7c3aed', '#c084fc'],
  appliances: ['#083344', '#0891b2', '#67e8f9'],
  fashion: ['#500724', '#be185d', '#f472b6'],
  footwear: ['#431407', '#c2410c', '#fb923c'],
  beauty: ['#4c0519', '#e11d48', '#fda4af'],
  'home-kitchen': ['#422006', '#ca8a04', '#fde047'],
  furniture: ['#292524', '#78716c', '#d6d3d1'],
  grocery: ['#052e16', '#15803d', '#86efac'],
  books: ['#172554', '#1d4ed8', '#93c5fd'],
  toys: ['#4a044e', '#a21caf', '#f0abfc'],
  baby: ['#4c0519', '#db2777', '#fbcfe8'],
  sports: ['#064e3b', '#059669', '#6ee7b7'],
  automotive: ['#0f172a', '#334155', '#94a3b8'],
  tools: ['#451a03', '#d97706', '#fcd34d'],
  pets: ['#1c1917', '#b45309', '#fdba74'],
  jewellery: ['#422006', '#a16207', '#fef08a'],
  luggage: ['#0c4a6e', '#0284c7', '#7dd3fc'],
  'office-supplies': ['#1e293b', '#475569', '#cbd5e1']
};

function escapeXml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function renderCategorySilhouette(deptSlug, accent, dark, light, seedIdx) {
  const shift = (seedIdx % 5) * 4;
  switch (deptSlug) {
    case 'mobiles':
      return `
        <rect x="132" y="48" width="136" height="244" rx="22" fill="${dark}" stroke="${light}" stroke-width="4"/>
        <rect x="142" y="64" width="116" height="210" rx="14" fill="url(#screenGrad)"/>
        <circle cx="200" cy="56" r="3" fill="#94a3b8"/>
        <rect x="146" y="72" width="46" height="46" rx="12" fill="#0f172a" opacity="0.85"/>
        <circle cx="160" cy="86" r="7" fill="${light}"/>
        <circle cx="178" cy="86" r="7" fill="${accent}"/>
        <circle cx="169" cy="103" r="6" fill="#e2e8f0"/>
        <path d="M152 ${210 - shift} Q200 ${150 + shift} 248 ${190 + shift} L248 260 L152 260 Z" fill="${light}" opacity="0.35"/>
      `;
    case 'computers':
      return `
        <rect x="74" y="76" width="252" height="158" rx="10" fill="${dark}" stroke="${light}" stroke-width="4"/>
        <rect x="86" y="88" width="228" height="134" rx="4" fill="url(#screenGrad)"/>
        <path d="M52 238 L348 238 L334 256 L66 256 Z" fill="#cbd5e1" stroke="${dark}" stroke-width="2"/>
        <rect x="168" y="242" width="64" height="6" rx="3" fill="#64748b"/>
        <circle cx="200" cy="154" r="${28 + (seedIdx % 8)}" fill="${light}" opacity="0.35"/>
      `;
    case 'electronics':
      return `
        <path d="M115 188 C115 102, 285 102, 285 188" fill="none" stroke="${dark}" stroke-width="18" stroke-linecap="round"/>
        <path d="M122 184 C122 112, 278 112, 278 184" fill="none" stroke="${light}" stroke-width="5" stroke-linecap="round"/>
        <rect x="96" y="168" width="38" height="72" rx="18" fill="${accent}" stroke="${dark}" stroke-width="3"/>
        <rect x="266" y="168" width="38" height="72" rx="18" fill="${accent}" stroke="${dark}" stroke-width="3"/>
        <circle cx="115" cy="204" r="10" fill="${light}" opacity="0.6"/>
        <circle cx="285" cy="204" r="10" fill="${light}" opacity="0.6"/>
      `;
    case 'appliances':
      return `
        <rect x="122" y="52" width="156" height="232" rx="14" fill="#f8fafc" stroke="${dark}" stroke-width="4"/>
        <line x1="122" y1="138" x2="278" y2="138" stroke="${dark}" stroke-width="3"/>
        <rect x="248" y="76" width="8" height="44" rx="4" fill="${accent}"/>
        <rect x="248" y="156" width="8" height="66" rx="4" fill="${accent}"/>
        <rect x="142" y="72" width="54" height="22" rx="4" fill="${dark}"/>
        <circle cx="169" cy="83" r="5" fill="${light}"/>
      `;
    case 'fashion':
      return `
        <path d="M150 64 L190 76 L210 76 L250 64 L298 112 L270 144 L250 124 L250 264 L150 264 L150 124 L130 144 L102 112 Z" fill="${accent}" stroke="${dark}" stroke-width="4"/>
        <path d="M180 68 Q200 94 220 68" fill="none" stroke="${light}" stroke-width="4"/>
        <line x1="200" y1="86" x2="200" y2="152" stroke="${light}" stroke-width="3" stroke-dasharray="6 4"/>
      `;
    case 'footwear':
      return `
        <path d="M84 218 Q92 150 156 154 L208 116 L244 162 Q294 170 318 206 L318 232 L84 232 Z" fill="${accent}" stroke="${dark}" stroke-width="4"/>
        <rect x="82" y="224" width="240" height="22" rx="10" fill="#ffffff" stroke="${dark}" stroke-width="3"/>
        <path d="M134 188 L210 154" stroke="${light}" stroke-width="6" stroke-linecap="round"/>
        <path d="M144 202 L222 168" stroke="${light}" stroke-width="5" stroke-linecap="round"/>
      `;
    case 'beauty':
      return `
        <rect x="168" y="64" width="64" height="44" rx="8" fill="${dark}"/>
        <rect x="182" y="48" width="36" height="20" rx="4" fill="${light}"/>
        <rect x="140" y="106" width="120" height="162" rx="20" fill="${accent}" stroke="${dark}" stroke-width="4"/>
        <rect x="156" y="138" width="88" height="84" rx="10" fill="#ffffff" opacity="0.92"/>
        <circle cx="200" cy="180" r="20" fill="${light}"/>
      `;
    case 'home-kitchen':
      return `
        <ellipse cx="200" cy="154" rx="92" ry="26" fill="${dark}"/>
        <path d="M108 154 Q108 248 200 248 Q292 248 292 154 Z" fill="${accent}" stroke="${dark}" stroke-width="4"/>
        <path d="M84 150 Q66 150 66 168 Q66 184 96 182" fill="none" stroke="${dark}" stroke-width="8" stroke-linecap="round"/>
        <path d="M316 150 Q334 150 334 168 Q334 184 304 182" fill="none" stroke="${dark}" stroke-width="8" stroke-linecap="round"/>
      `;
    case 'furniture':
      return `
        <rect x="116" y="74" width="168" height="104" rx="14" fill="${accent}" stroke="${dark}" stroke-width="4"/>
        <rect x="96" y="162" width="208" height="34" rx="10" fill="${light}" stroke="${dark}" stroke-width="4"/>
        <rect x="116" y="196" width="16" height="72" rx="4" fill="${dark}"/>
        <rect x="268" y="196" width="16" height="72" rx="4" fill="${dark}"/>
      `;
    case 'grocery':
      return `
        <path d="M126 94 L274 94 L290 264 L110 264 Z" fill="#fef3c7" stroke="${dark}" stroke-width="4"/>
        <rect x="142" y="128" width="116" height="96" rx="12" fill="${accent}"/>
        <circle cx="200" cy="176" r="28" fill="#ffffff"/>
        <path d="M188 176 Q200 156 214 176 Q200 196 188 176 Z" fill="${dark}"/>
      `;
    case 'books':
      return `
        <rect x="114" y="64" width="172" height="218" rx="8" fill="${accent}" stroke="${dark}" stroke-width="4"/>
        <rect x="114" y="64" width="24" height="218" rx="4" fill="${dark}"/>
        <rect x="156" y="102" width="108" height="58" rx="6" fill="#ffffff" opacity="0.9"/>
        <line x1="168" y1="188" x2="252" y2="188" stroke="${light}" stroke-width="5"/>
        <line x1="168" y1="208" x2="236" y2="208" stroke="${light}" stroke-width="5"/>
      `;
    case 'jewellery':
      return `
        <circle cx="200" cy="176" r="68" fill="none" stroke="${accent}" stroke-width="10"/>
        <polygon points="200,82 224,116 200,148 176,116" fill="${light}" stroke="${dark}" stroke-width="3"/>
        <circle cx="200" cy="116" r="10" fill="#ffffff"/>
      `;
    case 'luggage':
      return `
        <rect x="166" y="48" width="68" height="44" rx="8" fill="none" stroke="${dark}" stroke-width="8"/>
        <rect x="122" y="88" width="156" height="176" rx="22" fill="${accent}" stroke="${dark}" stroke-width="4"/>
        <line x1="158" y1="108" x2="158" y2="244" stroke="${light}" stroke-width="5" stroke-linecap="round"/>
        <line x1="200" y1="108" x2="200" y2="244" stroke="${light}" stroke-width="5" stroke-linecap="round"/>
        <line x1="242" y1="108" x2="242" y2="244" stroke="${light}" stroke-width="5" stroke-linecap="round"/>
        <circle cx="148" cy="274" r="10" fill="${dark}"/>
        <circle cx="252" cy="274" r="10" fill="${dark}"/>
      `;
    default:
      return `
        <rect x="106" y="82" width="188" height="168" rx="24" fill="${accent}" stroke="${dark}" stroke-width="4"/>
        <circle cx="200" cy="166" r="54" fill="#ffffff" opacity="0.24"/>
        <rect x="148" y="136" width="104" height="60" rx="12" fill="#ffffff" opacity="0.9"/>
        <circle cx="200" cy="166" r="16" fill="${dark}"/>
      `;
  }
}

export function buildProductSvg({ slug, title, brandName, deptSlug, variantLabel = '', accentOverride, index = 0 }) {
  const [dark, baseAccent, light] = DEPT_PALETTES[deptSlug] || ['#131921', '#2563eb', '#93c5fd'];
  const accent = accentOverride || baseAccent;
  const shortTitle = title.length > 34 ? `${title.slice(0, 32)}…` : title;
  const silhouette = renderCategorySilhouette(deptSlug, accent, dark, light, index);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400" role="img" aria-label="${escapeXml(title)}">
  <defs>
    <radialGradient id="bgGlow" cx="50%" cy="42%" r="60%">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="72%" stop-color="#f8fafc"/>
      <stop offset="100%" stop-color="#e2e8f0"/>
    </radialGradient>
    <linearGradient id="screenGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${accent}"/>
      <stop offset="100%" stop-color="${dark}"/>
    </linearGradient>
    <filter id="dropShadow" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="10" stdDeviation="8" flood-color="#0f172a" flood-opacity="0.18"/>
    </filter>
  </defs>
  <rect width="400" height="400" fill="url(#bgGlow)"/>
  <ellipse cx="200" cy="296" rx="112" ry="18" fill="#0f172a" opacity="0.1"/>
  <g filter="url(#dropShadow)">
    ${silhouette}
  </g>
  <rect x="20" y="18" width="136" height="26" rx="13" fill="${dark}" opacity="0.9"/>
  <text x="88" y="35" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="11" font-weight="700" fill="#ffffff">${escapeXml(brandName.toUpperCase())}</text>
  ${variantLabel ? `<rect x="268" y="18" width="112" height="26" rx="13" fill="${light}" opacity="0.92"/><text x="324" y="35" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="11" font-weight="700" fill="${dark}">${escapeXml(variantLabel.slice(0, 15))}</text>` : ''}
  <rect x="16" y="328" width="368" height="54" rx="10" fill="#ffffff" opacity="0.92" stroke="#cbd5e1" stroke-width="1"/>
  <text x="200" y="351" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="700" fill="#0f172a">${escapeXml(shortTitle)}</text>
  <text x="200" y="370" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="11" fill="#475569">CartNest Verified Studio Asset · ${escapeXml(slug)}</text>
</svg>`;
}

export function buildBannerSvg({ slug, title, subtitle, badgeText, primaryColor, secondaryColor }) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 420" width="800" height="420" role="img" aria-label="${escapeXml(title)}">
  <defs>
    <linearGradient id="bannerGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${primaryColor}"/>
      <stop offset="100%" stop-color="${secondaryColor}"/>
    </linearGradient>
  </defs>
  <rect width="800" height="420" rx="18" fill="url(#bannerGrad)"/>
  <circle cx="660" cy="140" r="150" fill="#ffffff" opacity="0.12"/>
  <circle cx="710" cy="310" r="110" fill="#ffd814" opacity="0.18"/>
  <rect x="44" y="48" width="180" height="32" rx="16" fill="#ffd814"/>
  <text x="134" y="69" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="800" fill="#0f1111">${escapeXml(badgeText || 'FEATURED OFFER')}</text>
  <text x="44" y="152" font-family="system-ui, -apple-system, sans-serif" font-size="40" font-weight="800" fill="#ffffff">${escapeXml(title.slice(0, 32))}</text>
  <text x="44" y="205" font-family="system-ui, -apple-system, sans-serif" font-size="20" fill="#f1f5f9">${escapeXml((subtitle || '').slice(0, 62))}</text>
  <rect x="44" y="264" width="190" height="48" rx="24" fill="#ffffff"/>
  <text x="139" y="294" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="15" font-weight="700" fill="${primaryColor}">Shop Collection →</text>
  <text x="44" y="388" font-family="system-ui, -apple-system, sans-serif" font-size="12" fill="#e2e8f0" opacity="0.85">CartNest Original Campaign · ${escapeXml(slug)}</text>
</svg>`;
}

export function ensureMediaDir() {
  fs.mkdirSync(path.join(MEDIA_ROOT, 'products'), { recursive: true });
  fs.mkdirSync(path.join(MEDIA_ROOT, 'variants'), { recursive: true });
  fs.mkdirSync(path.join(MEDIA_ROOT, 'banners'), { recursive: true });
}
