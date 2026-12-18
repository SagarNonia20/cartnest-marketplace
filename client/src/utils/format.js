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
  { label: 'Smartphone (iPhone 13 Pro)', value: '/images/products/p01.webp' },
  { label: 'Wireless Headphones (AirPods Max)', value: '/images/products/p02.webp' },
  { label: 'Smartwatch (Apple Watch)', value: '/images/products/p04.webp' },
  { label: 'Laptop (MacBook Pro 14)', value: '/images/products/p05.webp' },
  { label: 'Smart Speaker (Echo Plus)', value: '/images/products/p08.webp' },
  { label: 'Tablet (iPad mini)', value: '/images/products/p09.webp' },
  { label: 'Wireless Earbuds (AirPods)', value: '/images/products/p14.webp' },
  { label: 'Cotton Check Shirt', value: '/images/products/p16.webp' },
  { label: 'Sneakers (Air Jordan 1)', value: '/images/products/p20.webp' },
  { label: 'Leather Analog Watch', value: '/images/products/p23.webp' },
  { label: 'Women Tote Handbag', value: '/images/products/p25.webp' },
  { label: 'Wayfarer Sunglasses', value: '/images/products/p28.webp' },
  { label: 'Countertop Blender', value: '/images/products/p29.webp' },
  { label: 'Carbon Steel Wok', value: '/images/products/p30.webp' },
  { label: 'Microwave Oven', value: '/images/products/p32.webp' },
  { label: 'Table Lamp', value: '/images/products/p40.webp' },
  { label: 'Programming Book (Clean Code)', value: '/images/products/p41.jpg' },
  { label: 'Web Dev Book (Learning React)', value: '/images/products/p43.jpg' }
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
