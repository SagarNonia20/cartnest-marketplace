// Formatting helpers and store constants for CartNest

export const STORE_NAME = 'CartNest';

export const CATEGORIES = [
  'All',
  'Electronics',
  'Fashion',
  'Home & Kitchen',
  'Books'
];

export const PRODUCT_IMAGE_OPTIONS = [
  { label: 'Smartphone', value: '/images/p1.svg' },
  { label: 'Earbuds', value: '/images/p2.svg' },
  { label: 'Headphones', value: '/images/p3.svg' },
  { label: 'Laptop Sleeve & Mat', value: '/images/p4.svg' },
  { label: 'Smartwatch', value: '/images/p5.svg' },
  { label: 'Power Bank', value: '/images/p6.svg' },
  { label: 'Linen Kurta', value: '/images/p7.svg' },
  { label: 'Running Shoes', value: '/images/p8.svg' },
  { label: 'Track Pants', value: '/images/p9.svg' },
  { label: 'Mixer Grinder', value: '/images/p10.svg' },
  { label: 'Cast Iron Kadai', value: '/images/p11.svg' },
  { label: 'Copper Water Bottle', value: '/images/p12.svg' },
  { label: 'Kitchen Pantry', value: '/images/p13.svg' },
  { label: 'Filter Coffee', value: '/images/p14.svg' },
  { label: 'Tech Book', value: '/images/p15.svg' },
  { label: 'Study Notebook', value: '/images/p16.svg' }
];

export const ORDER_STAGES = ['Placed', 'Packed', 'Shipped', 'Delivered'];

// Format a number in Indian Rupees (e.g., ₹18,999)
export function formatINR(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(Number(amount) || 0);
}

// Format MySQL timestamp into Indian date string
export function formatDate(dateString) {
  if (!dateString) return '';
  const parsed = new Date(dateString.replace(' ', 'T'));
  if (Number.isNaN(parsed.getTime())) return dateString;
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata'
  });
}
