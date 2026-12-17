export const DEPARTMENTS = [
  {
    slug: 'mobiles',
    name: 'Mobiles & Tablets',
    shortName: 'Mobiles',
    icon: 'Smartphone',
    gstBps: 1800,
    filterKeys: ['ram', 'storage', 'network', 'battery'],
    tileColor: '#e8f4fd'
  },
  {
    slug: 'computers',
    name: 'Computers & Accessories',
    shortName: 'Computers',
    icon: 'Laptop',
    gstBps: 1800,
    filterKeys: ['processor', 'ram', 'storage'],
    tileColor: '#eef2ff'
  },
  {
    slug: 'electronics',
    name: 'Electronics & Audio',
    shortName: 'Electronics',
    icon: 'Headphones',
    gstBps: 1800,
    filterKeys: ['connectivity', 'warranty'],
    tileColor: '#f3e8ff'
  },
  {
    slug: 'appliances',
    name: 'Large & Home Appliances',
    shortName: 'Appliances',
    icon: 'Refrigerator',
    gstBps: 1800,
    filterKeys: ['capacity', 'energyRating'],
    tileColor: '#ecfeff'
  },
  {
    slug: 'fashion',
    name: 'Fashion & Apparel',
    shortName: 'Fashion',
    icon: 'Shirt',
    gstBps: 1200,
    filterKeys: ['size', 'fit', 'colour', 'fabric'],
    tileColor: '#fdf2f8'
  },
  {
    slug: 'footwear',
    name: 'Footwear & Sneakers',
    shortName: 'Footwear',
    icon: 'Footprints',
    gstBps: 1200,
    filterKeys: ['ukSize', 'material', 'colour'],
    tileColor: '#fff7ed'
  },
  {
    slug: 'beauty',
    name: 'Beauty & Personal Care',
    shortName: 'Beauty',
    icon: 'Sparkles',
    gstBps: 1800,
    filterKeys: ['skinType', 'formulation'],
    tileColor: '#fef2f2'
  },
  {
    slug: 'home-kitchen',
    name: 'Home & Kitchen',
    shortName: 'Home & Kitchen',
    icon: 'UtensilsCrossed',
    gstBps: 1200,
    filterKeys: ['material', 'capacity', 'colour'],
    tileColor: '#fefce8'
  },
  {
    slug: 'furniture',
    name: 'Furniture & Decor',
    shortName: 'Furniture',
    icon: 'Armchair',
    gstBps: 1800,
    filterKeys: ['material', 'assembly', 'colour'],
    tileColor: '#f5f5f4'
  },
  {
    slug: 'grocery',
    name: 'Grocery & Gourmet (Fresh)',
    shortName: 'Grocery',
    icon: 'ShoppingBasket',
    gstBps: 500,
    filterKeys: ['packSize', 'dietType'],
    tileColor: '#f0fdf4'
  },
  {
    slug: 'books',
    name: 'Books & Stationery',
    shortName: 'Books',
    icon: 'BookOpen',
    gstBps: 0,
    filterKeys: ['format', 'language'],
    tileColor: '#eff6ff'
  },
  {
    slug: 'toys',
    name: 'Toys & Games',
    shortName: 'Toys',
    icon: 'Gamepad2',
    gstBps: 1200,
    filterKeys: ['ageGroup', 'material'],
    tileColor: '#fdf4ff'
  },
  {
    slug: 'baby',
    name: 'Baby Products',
    shortName: 'Baby',
    icon: 'Baby',
    gstBps: 1200,
    filterKeys: ['ageGroup', 'packSize'],
    tileColor: '#fff1f2'
  },
  {
    slug: 'sports',
    name: 'Sports & Fitness',
    shortName: 'Sports',
    icon: 'Dumbbell',
    gstBps: 1200,
    filterKeys: ['sportType', 'weight'],
    tileColor: '#ecfdf5'
  },
  {
    slug: 'automotive',
    name: 'Car & Motorbike',
    shortName: 'Automotive',
    icon: 'Car',
    gstBps: 1800,
    filterKeys: ['vehicleType', 'compatibility'],
    tileColor: '#f1f5f9'
  },
  {
    slug: 'tools',
    name: 'Tools & Home Improvement',
    shortName: 'Tools',
    icon: 'Wrench',
    gstBps: 1800,
    filterKeys: ['powerSource', 'warranty'],
    tileColor: '#fffbeb'
  },
  {
    slug: 'pets',
    name: 'Pet Supplies',
    shortName: 'Pets',
    icon: 'PawPrint',
    gstBps: 1200,
    filterKeys: ['petType', 'packSize'],
    tileColor: '#fafaf9'
  },
  {
    slug: 'jewellery',
    name: 'Jewellery & Watches',
    shortName: 'Jewellery',
    icon: 'Gem',
    gstBps: 300,
    filterKeys: ['metalType', 'occasion'],
    tileColor: '#fffbeb'
  },
  {
    slug: 'luggage',
    name: 'Luggage & Travel Bags',
    shortName: 'Luggage',
    icon: 'Briefcase',
    gstBps: 1800,
    filterKeys: ['size', 'material', 'colour'],
    tileColor: '#f0f9ff'
  },
  {
    slug: 'office-supplies',
    name: 'Office & Industrial',
    shortName: 'Office Supplies',
    icon: 'Printer',
    gstBps: 1800,
    filterKeys: ['packSize', 'colour'],
    tileColor: '#f8fafc'
  }
];

export const SPECIAL_COLLECTION_HUBS = [
  { slug: 'custom-products', title: 'Custom & Made-to-Order', badge: 'Personalised', description: 'Engraved gifts, custom print apparel and tailored home goods' },
  { slug: 'clearance', title: 'Clearance & Open-Box Store', badge: 'Up to 65% Off', description: 'Last-unit markdowns verified by CartNest Quality Check' },
  { slug: 'local-makers', title: 'CartNest Karigar · Local Makers', badge: 'Artisan India', description: 'Handcrafted ceramics, khadi textiles and regional crafts directly from Indian artisans' },
  { slug: 'new-brands', title: 'Launchpad · Emerging D2C Brands', badge: 'New on CartNest', description: 'Fresh Indian D2C innovations across tech, clean beauty and gourmet food' },
  { slug: 'wholesale', title: 'CartNest Business & Wholesale', badge: 'GST Invoice + Bulk', description: 'Tiered bulk pricing and GST tax credit invoices for registered businesses' }
];

export const CATEGORY_FILTER_LABELS = {
  ram: 'RAM',
  storage: 'Storage Capacity',
  network: 'Cellular Network',
  battery: 'Battery',
  processor: 'Processor',
  connectivity: 'Connectivity',
  warranty: 'Warranty',
  capacity: 'Capacity',
  energyRating: 'BEE Energy Rating',
  size: 'Size',
  fit: 'Fit',
  colour: 'Colour',
  fabric: 'Fabric / Material',
  ukSize: 'Shoe Size (UK)',
  material: 'Material',
  skinType: 'Skin Type',
  formulation: 'Formulation',
  assembly: 'Assembly',
  packSize: 'Pack Size',
  dietType: 'Dietary Preference',
  format: 'Format',
  language: 'Language',
  ageGroup: 'Age Group',
  sportType: 'Activity',
  weight: 'Weight',
  vehicleType: 'Vehicle Type',
  compatibility: 'Compatibility',
  powerSource: 'Power Source',
  petType: 'Pet Type',
  metalType: 'Metal / Plating',
  occasion: 'Occasion'
};
