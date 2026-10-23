import { Image } from "react-native";

// Static catalogue for the Kwik Kart demo build. Images are bundled assets resolved to a URI
// string, because the screens render every image as { uri }.
const asset = (mod) => Image.resolveAssetSource(mod).uri;

const IMG = {
  fruitsVeg: asset(require("../assets/catalog/fruits-vegetables.png")),
  dairy: asset(require("../assets/catalog/dairy-bread-eggs.png")),
  atta: asset(require("../assets/catalog/atta-rice-dal.png")),
  oil: asset(require("../assets/catalog/oil-ghee-masala.png")),
  dryFruits: asset(require("../assets/catalog/cereals-dry-fruits.png")),
  meat: asset(require("../assets/catalog/chicken-meat-fish.png")),
  chips: asset(require("../assets/catalog/chips-namkeens.png")),
  drinks: asset(require("../assets/catalog/drinks-juices.png")),
  iceCream: asset(require("../assets/catalog/ice-creams.png")),
  frozen: asset(require("../assets/catalog/instant-frozen-food.png")),
  bath: asset(require("../assets/catalog/bath-body.png")),
  hair: asset(require("../assets/catalog/hair-care.png")),
  skin: asset(require("../assets/catalog/skin-care.png")),
  oral: asset(require("../assets/catalog/oral-care.png")),
  makeup: asset(require("../assets/catalog/makeup.png")),
  fragrance: asset(require("../assets/catalog/fragrances.png")),
  tomato: asset(require("../assets/catalog/tomato.jpg")),
  onion: asset(require("../assets/catalog/onion.jpg")),
  potato: asset(require("../assets/catalog/potato.jpg")),
  chilli: asset(require("../assets/catalog/chilli.jpg")),
  milk: asset(require("../assets/catalog/cow-milk.jpg")),
  curd: asset(require("../assets/catalog/curd.jpg")),
};

export const STORE_ORG_ID = 1;

export const STORE = {
  id: STORE_ORG_ID,
  org_type: 7,
  org_name: "Kwik Kart",
  about: "Groceries, fresh produce and daily essentials delivered to your door.",
  banner_image: null,
  logo: null,
  address: "Tarnaka Main Road",
  city: "Hyderabad",
  state: "Telangana",
  pincode: "500017",
  latitude: "17.4300000",
  longitude: "78.5400000",
  contact_number: "9000000000",
  contact_email: "support@kwikkart.example",
  website: null,
  join_type: 1,
  is_verified: 1,
  module_keys: ["super_mart"],
  supermart: { access_enabled: true, cod_enabled: true, online_payment_enabled: false },
};

export const VENDORS = {
  1: { name: "Kwik Fresh", delivery_charge: 20 },
  2: { name: "Kwik Daily Needs", delivery_charge: 25 },
  3: { name: "Kwik Care", delivery_charge: 30 },
};

// Category promos drawn in code by BannerCarousel (no banner_image): gradient, copy, product
// cut-outs. Tapping one opens its category/sub-category.
export const BANNERS = [
  {
    id: 1,
    org_id: STORE_ORG_ID,
    banner_image: null,
    title: "Fresh Fruits\n& Vegetables",
    subtitle: "Handpicked every morning",
    cta: "Shop now",
    colors: ["#2E7D32", "#66BB6A"],
    images: [IMG.fruitsVeg],
    category_id: 1,
    category_name: "Grocery & Kitchen",
    subcategory_id: 11,
  },
  {
    id: 2,
    org_id: STORE_ORG_ID,
    banner_image: null,
    title: "Dairy, Bread\n& Eggs",
    subtitle: "Milk, curd, paneer & more",
    cta: "Shop now",
    colors: ["#1565C0", "#42A5F5"],
    images: [IMG.dairy],
    category_id: 1,
    category_name: "Grocery & Kitchen",
    subcategory_id: 12,
  },
  {
    id: 3,
    org_id: STORE_ORG_ID,
    banner_image: null,
    title: "Snacks &\nCool Drinks",
    subtitle: "Chips, namkeens & juices",
    cta: "Explore",
    colors: ["#E65100", "#FFA726"],
    images: [IMG.chips, IMG.drinks],
    category_id: 2,
    category_name: "Snacks & Drinks",
    subcategory_id: null,
  },
  {
    id: 4,
    org_id: STORE_ORG_ID,
    banner_image: null,
    title: "Beauty &\nPersonal Care",
    subtitle: "Skin, hair & bath essentials",
    cta: "Explore",
    colors: ["#AD1457", "#F06292"],
    images: [IMG.skin, IMG.makeup],
    category_id: 3,
    category_name: "Beauty & Personal Care",
    subcategory_id: null,
  },
];

export const CATEGORIES = [
  { id: 1, name: "Grocery & Kitchen", icon: "basket-outline", image_url: IMG.fruitsVeg, tint_color: "#E8F5E9", order_by: 1 },
  { id: 2, name: "Snacks & Drinks", icon: "fast-food-outline", image_url: IMG.chips, tint_color: "#FFF3E0", order_by: 2 },
  { id: 3, name: "Beauty & Personal Care", icon: "sparkles-outline", image_url: IMG.skin, tint_color: "#FCE4EC", order_by: 3 },
];

// [id, category_id, name, image, tint, vendor_id]
const SUBS = [
  [11, 1, "Fruits & Vegetables", IMG.fruitsVeg, "#E8F5E9", 1],
  [12, 1, "Dairy, Bread & Eggs", IMG.dairy, "#E3F2FD", 1],
  [13, 1, "Atta, Rice & Dal", IMG.atta, "#FFF8E1", 2],
  [14, 1, "Oil, Ghee & Masala", IMG.oil, "#FFF3E0", 2],
  [15, 1, "Dry Fruits & Cereals", IMG.dryFruits, "#EFEBE9", 2],
  [16, 1, "Chicken, Meat & Fish", IMG.meat, "#FFEBEE", 1],
  [21, 2, "Chips & Namkeens", IMG.chips, "#FFF8E1", 2],
  [22, 2, "Drinks & Juices", IMG.drinks, "#E0F7FA", 2],
  [23, 2, "Ice Creams", IMG.iceCream, "#F3E5F5", 2],
  [24, 2, "Instant & Frozen Food", IMG.frozen, "#E8EAF6", 2],
  [31, 3, "Bath & Body", IMG.bath, "#E0F2F1", 3],
  [32, 3, "Hair Care", IMG.hair, "#F1F8E9", 3],
  [33, 3, "Skin Care", IMG.skin, "#FCE4EC", 3],
  [34, 3, "Oral Care", IMG.oral, "#E3F2FD", 3],
  [35, 3, "Makeup", IMG.makeup, "#FBE9E7", 3],
  [36, 3, "Fragrances", IMG.fragrance, "#EDE7F6", 3],
];

export const SUBCATEGORIES = SUBS.map(([id, category_id, name, image_url, tint_color], i) => ({
  id,
  category_id,
  name,
  icon: null,
  image_url,
  tint_color,
  order_by: i + 1,
}));

// [subcategory_id, name, brand, weight_label, price, mrp, image?, extra?]
// extra: { variants: [[name, price, mrp]], bulk: true, rating: [avg, count] }
const ITEMS = [
  [11, "Fresh Tomato", "Farm Fresh", "1 kg", 32, 40, IMG.tomato, { variants: [["500 g", 18, 22], ["2 kg", 60, 80]] }],
  [11, "Onion", "Farm Fresh", "1 kg", 38, 45, IMG.onion, { variants: [["2 kg", 72, 90], ["5 kg", 170, 225]] }],
  [11, "Potato", "Farm Fresh", "1 kg", 30, 36, IMG.potato, { variants: [["2 kg", 58, 72], ["5 kg", 140, 180]] }],
  [11, "Green Chilli", "Farm Fresh", "250 g", 15, 20, IMG.chilli],
  [11, "Banana Robusta", "Farm Fresh", "6 pcs", 42, 50],
  [11, "Fresh Vegetables Bulk Pack", "Farm Fresh", "10 kg", 520, 650, IMG.tomato, { bulk: true }],
  [12, "Cow Milk", "Kwik Dairy", "500 ml", 30, 32, IMG.milk, { variants: [["1 L", 58, 64]] }],
  [12, "Fresh Curd", "Kwik Dairy", "400 g", 35, 40, IMG.curd, { variants: [["1 kg", 80, 95]] }],
  [12, "Brown Bread", "Bake House", "400 g", 45, 50],
  [12, "Farm Eggs", "Happy Hens", "6 pcs", 48, 54, null, { variants: [["12 pcs", 92, 108], ["30 pcs", 220, 270]] }],
  [12, "Paneer", "Kwik Dairy", "200 g", 85, 95],
  [12, "Milk Bulk Crate", "Kwik Dairy", "24 x 500 ml", 690, 768, IMG.milk, { bulk: true }],
  [13, "Whole Wheat Atta", "Golden Harvest", "5 kg", 245, 290, null, { variants: [["10 kg", 470, 560]] }],
  [13, "Sona Masoori Rice", "Golden Harvest", "5 kg", 360, 420, null, { variants: [["10 kg", 700, 830], ["25 kg", 1690, 2050]] }],
  [13, "Toor Dal", "Golden Harvest", "1 kg", 165, 190],
  [13, "Moong Dal", "Golden Harvest", "1 kg", 140, 160],
  [13, "Basmati Rice Bulk Bag", "Golden Harvest", "25 kg", 2450, 2990, null, { bulk: true }],
  [14, "Sunflower Oil", "Sun Gold", "1 L", 155, 180, null, { variants: [["5 L", 740, 880]] }],
  [14, "Pure Cow Ghee", "Kwik Dairy", "500 ml", 340, 380],
  [14, "Turmeric Powder", "Spice Route", "200 g", 52, 65],
  [14, "Red Chilli Powder", "Spice Route", "200 g", 68, 80],
  [14, "Garam Masala", "Spice Route", "100 g", 72, 85],
  [15, "California Almonds", "Nutty Gold", "250 g", 260, 320],
  [15, "Cashew Nuts W320", "Nutty Gold", "250 g", 285, 340],
  [15, "Corn Flakes", "Morning Crunch", "475 g", 175, 199],
  [15, "Rolled Oats", "Morning Crunch", "1 kg", 199, 240],
  [16, "Chicken Curry Cut", "Kwik Meats", "500 g", 165, 190],
  [16, "Chicken Boneless", "Kwik Meats", "450 g", 245, 280],
  [16, "Rohu Fish Curry Cut", "Kwik Meats", "500 g", 210, 240],
  [21, "Classic Salted Chips", "Crispy Co", "52 g", 20, 20, null, { variants: [["115 g", 50, 50]] }],
  [21, "Masala Peanuts", "Crispy Co", "200 g", 55, 60],
  [21, "Aloo Bhujia", "Crispy Co", "400 g", 99, 115],
  [21, "Mixture Namkeen", "Crispy Co", "350 g", 85, 95],
  [21, "Party Snacks Bulk Box", "Crispy Co", "24 packs", 420, 480, null, { bulk: true }],
  [22, "Mango Juice", "Fruity Fresh", "1 L", 99, 110],
  [22, "Orange Juice", "Fruity Fresh", "1 L", 115, 130],
  [22, "Cola Soft Drink", "Fizz", "750 ml", 40, 45, null, { variants: [["2 L", 95, 99]] }],
  [22, "Packaged Drinking Water", "Pure Drop", "1 L", 20, 20, null, { variants: [["12 x 1 L", 220, 240]] }],
  [22, "Water Bottles Bulk Case", "Pure Drop", "24 x 1 L", 380, 480, null, { bulk: true }],
  [23, "Vanilla Ice Cream Tub", "Chill Bay", "700 ml", 180, 210],
  [23, "Chocolate Cone", "Chill Bay", "110 ml", 50, 55],
  [23, "Mango Kulfi", "Chill Bay", "4 pcs", 120, 140],
  [24, "Instant Noodles", "Quick Bite", "4 x 70 g", 56, 60],
  [24, "Frozen Green Peas", "Quick Bite", "500 g", 95, 110],
  [24, "Veg Momos", "Quick Bite", "10 pcs", 120, 140],
  [24, "French Fries", "Quick Bite", "420 g", 110, 130],
  [31, "Neem Bathing Soap", "Pure Leaf", "4 x 100 g", 140, 160],
  [31, "Body Wash Aloe", "Pure Leaf", "250 ml", 199, 240],
  [31, "Hand Wash Refill", "Pure Leaf", "750 ml", 99, 125],
  [32, "Herbal Shampoo", "Silk Strand", "340 ml", 245, 290],
  [32, "Coconut Hair Oil", "Silk Strand", "300 ml", 135, 150],
  [32, "Hair Conditioner", "Silk Strand", "180 ml", 199, 230],
  [33, "Daily Face Wash", "Glow Lab", "100 ml", 149, 175],
  [33, "Moisturising Lotion", "Glow Lab", "200 ml", 225, 260],
  [33, "Sunscreen SPF 50", "Glow Lab", "50 g", 349, 399],
  [34, "Toothpaste Fresh Gel", "Bright Smile", "150 g", 95, 110],
  [34, "Soft Toothbrush", "Bright Smile", "Pack of 4", 99, 120],
  [34, "Mouthwash Mint", "Bright Smile", "250 ml", 135, 155],
  [35, "Matte Lipstick", "Hue Studio", "4.2 g", 299, 349],
  [35, "Kajal Pencil", "Hue Studio", "0.35 g", 149, 175],
  [36, "Body Deodorant", "Aura", "150 ml", 199, 249],
  [36, "Eau de Parfum", "Aura", "100 ml", 599, 799],
];

const subById = Object.fromEntries(SUBS.map((s) => [s[0], s]));

let variantSeq = 1000;
export const PRODUCTS = ITEMS.map(([subId, name, brand, weight, price, mrp, image, extra = {}], i) => {
  const id = 101 + i;
  const sub = subById[subId];
  const vendorId = sub[5];
  const img = image || sub[3];
  const rating = extra.rating || [(3.8 + ((i * 7) % 12) / 10).toFixed(1), 40 + ((i * 37) % 400)];
  const per100 = /(\d+)\s*(g|ml)$/i.exec(weight);
  return {
    id,
    vendor_id: vendorId,
    org_id: STORE_ORG_ID,
    category_id: sub[1],
    subcategory_id: subId,
    name,
    brand,
    product_code: `PRD${String(id).padStart(6, "0")}`,
    description: `${name} from ${brand}. Quality checked and packed fresh for your daily needs. Delivered quickly from your nearby Kwik Kart store.`,
    manufacturer_details: `${brand}, Hyderabad, Telangana, India`,
    expiry_date: subId === 11 || subId === 16 ? null : "2027-03-31",
    weight_label: weight,
    price,
    mrp,
    other_price_min: null,
    other_price_max: null,
    unit_price_label: per100 ? `₹${((price / Number(per100[1])) * 100).toFixed(1)}/100 ${per100[2]}` : null,
    rating_avg: String(rating[0]),
    rating_count: rating[1],
    is_bulk_only: extra.bulk ? 1 : 0,
    is_ad: 0,
    stock_qty: 50,
    is_available: 1,
    image_url: img,
    images: [{ id: id * 10, image_url: img }],
    variants: (extra.variants || []).map(([vName, vPrice, vMrp]) => ({
      id: ++variantSeq,
      name: vName,
      price: vPrice,
      mrp: vMrp,
      is_default: 0,
      is_available: 1,
    })),
    vendor_name: VENDORS[vendorId].name,
    delivery_radius_km: 10,
  };
});

export const DELIVERY_SLOTS = [
  { id: 1, label: "Express (30 mins)", start_time: null, end_time: null },
  { id: 2, label: "9 AM - 11 AM", start_time: "09:00:00", end_time: "11:00:00" },
  { id: 3, label: "12 PM - 2 PM", start_time: "12:00:00", end_time: "14:00:00" },
  { id: 4, label: "5 PM - 7 PM", start_time: "17:00:00", end_time: "19:00:00" },
];

// code -> { type: 'flat' | 'percent', value, min, max? }
export const COUPONS = {
  WELCOME50: { type: "flat", value: 50, min: 299 },
  KWIK10: { type: "percent", value: 10, min: 199, max: 100 },
};
