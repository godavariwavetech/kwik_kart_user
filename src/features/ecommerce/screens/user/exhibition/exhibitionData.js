// UI-only placeholder data for Exhibition Mode. Replace with the API once the endpoints exist.
import { INVITE_BASE_URL } from '../../../../../config/config';
export const EXHIBITION_STATUS = {
  live: { label: 'Live now', color: '#4E7D5B', bg: '#EAF1EA' },
  upcoming: { label: 'Upcoming', color: '#8C5A69', bg: '#F1E3E7' },
  ended: { label: 'Ended', color: '#7D6F70', bg: '#EEE4D6' },
};

export const MOCK_EXHIBITIONS = [
  {
    id: 1,
    name: 'Kwikkart Summer Expo 2027',
    venue: 'Hitex Exhibition Center, Hyderabad',
    dates: '12 Jan - 15 Jan 2027',
    status: 'upcoming',
    stalls: 48,
    visitors: 1240,
    code: 'EXPO27',
    organizer: 'Kwikkart Events',
  },
  {
    id: 2,
    name: 'Handloom & Craft Fair',
    venue: 'Shilparamam, Madhapur',
    dates: '09 Dec - 20 Dec 2026',
    status: 'live',
    stalls: 72,
    visitors: 5310,
    code: 'CRAFT26',
    organizer: 'Telangana Handicrafts',
  },
  {
    id: 3,
    name: 'Wedding Fashion Showcase',
    venue: 'Novotel Convention Centre',
    dates: '02 Feb - 04 Feb 2027',
    status: 'upcoming',
    stalls: 30,
    visitors: 410,
    code: 'WEDFASH',
    organizer: 'Bridal Guild',
  },
  {
    id: 4,
    name: 'Diwali Shopping Festival',
    venue: 'Gachibowli Stadium Grounds',
    dates: '20 Oct - 24 Oct 2026',
    status: 'ended',
    stalls: 95,
    visitors: 12480,
    code: 'DIWALI26',
    organizer: 'City Traders Association',
  },
];

// What each exhibition lets its visitors use. The Exhibition Admin switches these on or off, so
// every visitor screen reads them instead of assuming a feature is available.
export const FEATURE_LABELS = {
  virtualTryOn: 'Virtual Try-On',
  stallRequests: 'Sellers can request stalls',
  orders: 'Order from stalls',
};

export const EXHIBITION_FEATURES = {
  1: { virtualTryOn: true, stallRequests: true, orders: true },
  2: { virtualTryOn: false, stallRequests: true, orders: true }, // Try-On off: shows the locked state
  3: { virtualTryOn: true, stallRequests: false, orders: false },
  4: { virtualTryOn: true, stallRequests: false, orders: false },
};

export const featuresOf = (exhibitionId) =>
  EXHIBITION_FEATURES[exhibitionId] || { virtualTryOn: false, stallRequests: false, orders: false };

const STALL_TEMPLATES = [
  { name: 'Lakshmi Sarees', type: 'Sarees', tryOn: true, mine: true, icon: 'shirt-outline', products: ['Silk saree', 'Cotton saree', 'Banarasi saree', 'Festive Lehenga'] },
  { name: 'Sole Mates', type: 'Footwear', tryOn: false, icon: 'footsteps-outline', products: ['Leather Sandals', 'Running Shoes', 'Kolhapuri Chappals'] },
  { name: 'Gold & Glow', type: 'Jewellery', tryOn: true, icon: 'diamond-outline', products: ['Jhumka Earrings', 'Temple Necklace', 'Bangles Set', 'Nose Pin'] },
  { name: 'Home Nest', type: 'Home & Decor', tryOn: false, icon: 'home-outline', products: ['Cane Lamp', 'Wall Hanging', 'Cushion Covers'] },
  { name: 'Spice Route', type: 'Food', tryOn: false, icon: 'restaurant-outline', products: ['Mango Pickle', 'Millet Cookies', 'Masala Pack'] },
  { name: 'Bridal Boutique', type: 'Clothing', tryOn: true, icon: 'shirt-outline', products: ['Bridal Saree', 'Sherwani', 'Dupatta'] },
];

// Approved stalls of an exhibition (mock). Real data: the stalls the Exhibition Admin approved.
export function stallsOf(exhibitionId) {
  const count = { 1: 6, 2: 5, 3: 4, 4: 6 }[exhibitionId] || 4;
  return STALL_TEMPLATES.slice(0, count).map((t, i) => ({
    id: `${exhibitionId}-${i + 1}`,
    exhibitionId,
    stallNo: `A-${String(i + 1).padStart(2, '0')}`,
    name: t.name,
    type: t.type,
    icon: t.icon,
    tryOn: t.tryOn, // this store's products support Virtual Try-On
    mine: !!t.mine, // the signed-in person's own approved stall (demo)
    products: t.products.map((p, j) => ({
      id: `${exhibitionId}-${i + 1}-${j + 1}`,
      name: p,
      price: 299 + ((i * 7 + j * 13) % 9) * 150,
      tryOn: t.tryOn,
    })),
  }));
}

// ---- Admin / seller side (static) ----
export const STORE_TYPES = ['Sarees', 'Clothing', 'Jewellery', 'Footwear', 'Home & Decor', 'Food', 'Electronics', 'Other'];

// Stall requests waiting for the Exhibition Admin. status: pending | approved | rejected
export const MOCK_REQUESTS = [
  { id: 'r1', shop: 'Lakshmi Sarees', type: 'Sarees', owner: 'Lakshmi Devi', phone: '98480 12345', note: 'Handloom sarees from Pochampally, 40+ designs.', status: 'pending' },
  { id: 'r2', shop: 'Raj Jewellers', type: 'Jewellery', owner: 'Rajesh Kumar', phone: '99890 54321', note: 'Silver and artificial jewellery.', status: 'pending' },
  { id: 'r3', shop: 'Step Up Footwear', type: 'Footwear', owner: 'Anil Reddy', phone: '90000 11122', note: 'Kolhapuri and leather sandals.', status: 'pending' },
];

export const ADMIN_STATS = { stalls: 24, pending: 5, items: 310 };

// What a seller's dashboard offers depends on the stall's store type (set by KwikKart).
export function aiToolsFor(storeType) {
  const t = String(storeType || '').toLowerCase();
  if (t === 'sarees' || t === 'clothing') return ['AI product details', 'Virtual Try-On', 'Fashion Contest'];
  if (t === 'jewellery') return ['AI product details'];
  return [];
}

// The signed-in person's own stall in the demo exhibition (what the Seller view shows).
export const MY_STALL = {
  stallNo: '12',
  shop: 'Lakshmi Sarees',
  type: 'Sarees',
  products: [
    { id: 'p1', name: 'Silk saree', price: 2499 },
    { id: 'p2', name: 'Cotton saree', price: 899 },
    { id: 'p3', name: 'Banarasi saree', price: 3999 },
  ],
};

export const shareLinkOf = (x) => `${INVITE_BASE_URL}/exhibition/${x.code}`;
