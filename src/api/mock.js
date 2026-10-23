import axios from "axios";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  STORE,
  STORE_ORG_ID,
  VENDORS,
  BANNERS,
  CATEGORIES,
  SUBCATEGORIES,
  PRODUCTS,
  DELIVERY_SLOTS,
  COUPONS,
} from "./mockData";

// Static-mode axios adapter: answers every endpoint the shopper screens call from in-memory
// data -- no network anywhere. Plugged in as axios's `adapter` (src/api/axios.js) so the
// request/response interceptors run exactly as they would against the real backend, and the
// response envelope ({ status, data | message }) matches it.
//
// The buyer's own data (profile, addresses, cart, wishlist, orders) is saved to AsyncStorage,
// so it survives an app restart. resetMockData() wipes it (Delete Account).

const STORAGE_KEY = "kwikkart-mock-db-v1";
const LATENCY_MS = 250;

const iso = (msAgo = 0) => new Date(Date.now() - msAgo).toISOString();
const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;

const DEMO_ADDRESS = {
  id: 1,
  user_id: 1,
  label: "Home",
  contact_name: "Kwik Kart Customer",
  contact_phone: "9876543210",
  house_no: "Flat 302, Green Residency",
  landmark: "Near Metro Station",
  address_line: "Flat 302, Green Residency, Near Metro Station, Tarnaka",
  city: "Hyderabad",
  state: "Telangana",
  pincode: "500017",
  latitude: "17.4278000",
  longitude: "78.5400000",
  is_default: 1,
};

function freshDb() {
  const db = {
    user: {
      id: 1,
      name: "Kwik Kart Customer",
      mobile: "9876543210",
      email: null,
      profile_image: null,
      language: "en",
      is_profile_complete: 1,
      role_preference: null,
    },
    addresses: [{ ...DEMO_ADDRESS, i_ts: iso(), u_ts: iso() }],
    cart: [], // { id, product_id, variant_id, qty }
    wishlist: [102, 107], // product ids, newest first
    parents: [], // parent orders, newest first
    reviews: {}, // vendor order id -> { rating, feedback }
    seq: { address: 2, cart: 1, parent: 1, order: 1, item: 1 },
  };
  // Two past orders so Orders isn't empty on first launch: one delivered, one cancelled.
  seedOrder(db, [[101, null, 2], [107, null, 1], [113, null, 1]], 6 * DAY, 5);
  seedOrder(db, [[146, null, 2]], 12 * DAY, 6);
  return db;
}

// Initialised further down, once every helper freshDb() seeds orders with is defined.
let db;

function save() {
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(db)).catch(() => {});
}

export function resetMockData() {
  db = freshDb();
  AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
}

// ---- helpers ----

const ok = (data) => ({ status: 200, data });
const msg = (message, status = 200, extra = {}) => ({ status, message, ...extra });
const money = (n) => Math.round(Number(n) * 100) / 100;

const productById = (id) => PRODUCTS.find((p) => p.id === Number(id));
const subById = (id) => SUBCATEGORIES.find((s) => s.id === id);
const catById = (id) => CATEGORIES.find((c) => c.id === id);

// Every product is deliverable to the demo location.
const SERVICEABLE = { is_serviceable: 1, serviceability: "ok", distance_km: 2.4 };

// Same columns the backend's list rows carry (no description/variants/images).
function listRow(p, extra = {}) {
  const { images, variants, description, manufacturer_details, expiry_date, ...row } = p;
  return { ...row, ...SERVICEABLE, ...extra };
}

function unitPrice(item) {
  const p = productById(item.product_id);
  const v = item.variant_id ? p.variants.find((x) => x.id === item.variant_id) : null;
  return v ? v.price : p.price;
}

function cartRow(item) {
  const p = productById(item.product_id);
  const v = item.variant_id ? p.variants.find((x) => x.id === item.variant_id) : null;
  return {
    id: item.id,
    product_id: p.id,
    variant_id: item.variant_id || null,
    qty: item.qty,
    vendor_id: p.vendor_id,
    org_id: STORE_ORG_ID,
    name: p.name,
    weight_label: p.weight_label,
    product_price: p.price,
    mrp: p.mrp,
    stock_qty: p.stock_qty,
    is_available: 1,
    product_deleted: 0,
    variant_available: v ? 1 : null,
    variant_active: v ? 1 : null,
    variant_deleted: v ? 0 : null,
    variant_name: v ? v.name : null,
    variant_price: v ? v.price : null,
    variant_mrp: v ? v.mrp : null,
    vendor_name: p.vendor_name,
    vendor_delivery_charge: VENDORS[p.vendor_id].delivery_charge,
    vendor_free_delivery: 0,
    delivery_radius_km: p.delivery_radius_km,
    image_url: p.image_url,
    max_qty: p.stock_qty,
    stock_status: item.qty > p.stock_qty ? "insufficient" : "ok",
    ...SERVICEABLE,
  };
}

const FREE_DELIVERY_ABOVE = 499;

// Per-vendor split of a set of cart items, the way checkout will create the orders.
function splitByVendor(items) {
  const byVendor = {};
  for (const it of items) {
    const p = productById(it.product_id);
    const v = (byVendor[p.vendor_id] ||= {
      vendor_id: p.vendor_id,
      vendor_name: p.vendor_name,
      item_count: 0,
      items_total: 0,
      items: [],
    });
    v.item_count += it.qty;
    v.items_total = money(v.items_total + unitPrice(it) * it.qty);
    v.items.push(it);
  }
  return Object.values(byVendor).map((v) => ({
    ...v,
    delivery_charge: v.items_total >= FREE_DELIVERY_ABOVE ? 0 : VENDORS[v.vendor_id].delivery_charge,
  }));
}

function cartPayload() {
  const items = db.cart.map(cartRow);
  const vendors = splitByVendor(db.cart).map(({ items: _items, ...v }) => v);
  const itemsTotal = money(items.reduce((s, it) => s + (it.variant_price ?? it.product_price) * it.qty, 0));
  const deliveryTotal = vendors.reduce((s, v) => s + v.delivery_charge, 0);
  return {
    items,
    items_total: itemsTotal,
    vendors,
    delivery_total: deliveryTotal,
    grand_total: money(itemsTotal + deliveryTotal),
    address_location_missing: false,
  };
}

function couponDiscount(code, amount) {
  const c = COUPONS[String(code || "").trim().toUpperCase()];
  if (!c) return { error: msg("invalid or expired coupon", 404) };
  if (amount < c.min) return { error: msg(`minimum order amount is ${c.min.toFixed(2)}`, 400) };
  const raw = c.type === "flat" ? c.value : (amount * c.value) / 100;
  return { discount: money(Math.min(raw, c.max ?? raw, amount)) };
}

// ---- orders ----

// Demo progression: a new order moves one step along every couple of minutes, so tracking has
// something to show. Cancelled (6) and seeded orders keep their fixed status.
const STEP_KEYS = ["placed_at", "confirmed_at", "packed_at", "out_for_delivery_at", "delivered_at"];
const STEP_MINUTES = [0, 1, 3, 6, 10];

function liveStatus(vo) {
  if (vo.status === 6 || vo.fixed) return vo;
  const placed = new Date(vo.placed_at).getTime();
  const elapsed = (Date.now() - placed) / MIN;
  let status = 1;
  const stamps = {};
  STEP_MINUTES.forEach((m, i) => {
    if (elapsed >= m) {
      status = i + 1;
      stamps[STEP_KEYS[i]] = new Date(placed + m * MIN).toISOString();
    } else {
      stamps[STEP_KEYS[i]] = null;
    }
  });
  return { ...vo, ...stamps, status };
}

function createOrder(dbRef, cartItems, { addressId, slotId, couponCode, instructions, paymentMethod, msAgo = 0 }) {
  const address = dbRef.addresses.find((a) => a.id === addressId) || dbRef.addresses[0];
  const vendors = splitByVendor(cartItems);
  const itemsTotal = money(vendors.reduce((s, v) => s + v.items_total, 0));
  const discount = couponCode ? couponDiscount(couponCode, itemsTotal).discount || 0 : 0;
  const deliveryTotal = vendors.reduce((s, v) => s + v.delivery_charge, 0);
  const parentId = dbRef.seq.parent++;
  const number = `KK${String(Date.now() - msAgo).slice(-8)}${parentId}`;
  const placedAt = iso(msAgo);

  const vendorOrders = vendors.map((v, i) => {
    // The coupon is shared across vendors in proportion to their subtotal.
    const share = itemsTotal ? money((discount * v.items_total) / itemsTotal) : 0;
    const id = dbRef.seq.order++;
    return {
      id,
      parent_order_id: parentId,
      order_number: vendors.length > 1 ? `${number}-${i + 1}` : number,
      vendor_id: v.vendor_id,
      vendor_name: v.vendor_name,
      status: 1,
      items_total: v.items_total,
      discount_amount: share,
      delivery_charge: v.delivery_charge,
      handling_charge: 0,
      grand_total: money(v.items_total - share + v.delivery_charge),
      payment_method: paymentMethod,
      delivery_slot_id: slotId,
      instructions: instructions || null,
      placed_at: placedAt,
      confirmed_at: null,
      packed_at: null,
      out_for_delivery_at: null,
      delivered_at: null,
      cancelled_at: null,
      delivery_partner_name: "Ravi Kumar",
      delivery_partner_phone: "9000012345",
      items: v.items.map((it) => {
        const p = productById(it.product_id);
        const variant = it.variant_id ? p.variants.find((x) => x.id === it.variant_id) : null;
        const unit = variant ? variant.price : p.price;
        return {
          id: dbRef.seq.item++,
          order_id: id,
          product_id: p.id,
          variant_id: it.variant_id || null,
          vendor_id: p.vendor_id,
          product_name: variant ? `${p.name} - ${variant.name}` : p.name,
          weight_label: variant ? variant.name : p.weight_label,
          image_url: p.image_url,
          unit_price: unit,
          mrp: p.mrp,
          variant_mrp: variant ? variant.mrp : null,
          qty: it.qty,
          line_total: money(unit * it.qty),
        };
      }),
    };
  });

  const parent = {
    id: parentId,
    order_number: number,
    user_id: 1,
    org_id: STORE_ORG_ID,
    address_id: address.id,
    address: { ...address },
    delivery_slot_id: slotId,
    instructions: instructions || null,
    items_total: itemsTotal,
    discount_amount: discount,
    delivery_charge: deliveryTotal,
    handling_charge: 0,
    grand_total: money(itemsTotal - discount + deliveryTotal),
    payment_method: paymentMethod,
    payment_status: 1,
    placed_at: placedAt,
    vendor_orders: vendorOrders,
  };
  dbRef.parents.unshift(parent);
  return parent;
}

// A past order frozen at `status` (5 delivered / 6 cancelled).
function seedOrder(dbRef, lines, msAgo, status) {
  const items = lines.map(([product_id, variant_id, qty]) => ({ product_id, variant_id, qty }));
  const parent = createOrder(dbRef, items, { addressId: 1, slotId: 2, paymentMethod: "cod", msAgo });
  const placed = Date.now() - msAgo;
  parent.payment_status = status === 5 ? 2 : 3;
  parent.vendor_orders = parent.vendor_orders.map((vo) => ({
    ...vo,
    fixed: true,
    status,
    confirmed_at: new Date(placed + 5 * MIN).toISOString(),
    packed_at: status === 5 ? new Date(placed + 20 * MIN).toISOString() : null,
    out_for_delivery_at: status === 5 ? new Date(placed + 40 * MIN).toISOString() : null,
    delivered_at: status === 5 ? new Date(placed + 70 * MIN).toISOString() : null,
    cancelled_at: status === 6 ? new Date(placed + 15 * MIN).toISOString() : null,
  }));
}

function findVendorOrder(id) {
  for (const parent of db.parents) {
    const vo = parent.vendor_orders.find((o) => o.id === Number(id));
    if (vo) return { parent, vo: liveStatus(vo) };
  }
  return null;
}

// ---- routes ----

const ROUTES = [
  // auth
  ["post", "/auth/send_otp", ({ body }) =>
    /^[6-9]\d{9}$/.test(String(body.mobile || "")) ? msg("otp sent") : msg("invalid mobile number", 400)],
  ["post", "/auth/verify_otp", ({ body }) => {
    if (!/^\d{4}$/.test(String(body.otp || ""))) return msg("invalid mobile or otp", 400);
    db.user = { ...db.user, mobile: String(body.mobile) };
    save();
    return ok({ token: `static-demo-token-${Date.now()}`, user: { ...db.user } });
  }],
  ["get", "/auth/me", () => ok({ user: { ...db.user } })],
  ["put", "/auth/profile", ({ body }) => {
    const fields = ["name", "email", "profile_image", "language"].filter((k) => body[k] !== undefined);
    if (!fields.length) return msg("no updatable fields provided", 400);
    fields.forEach((k) => (db.user[k] = body[k] === "" ? null : body[k]));
    save();
    return ok({ user: { ...db.user } });
  }],
  ["post", "/auth/complete_profile", ({ body }) => {
    if (!String(body.name || "").trim()) return msg("name is required", 400);
    db.user = { ...db.user, name: body.name.trim(), email: body.email || null, is_profile_complete: 1 };
    save();
    return ok({ user: { ...db.user } });
  }],

  // store
  ["get", "/my/orgs", () =>
    ok({ orgs: [{ ...STORE, membership_status: 2, joined_at: iso(30 * DAY), role_key: "member", role_name: "Member" }] })],
  ["get", "/orgs/:id", () => ok({ org: STORE, timings: [], gallery: [], member_count: 1, membership: { status: 2, role_id: 4 }, is_saved: false })],

  // catalogue
  ["get", "/ecommerce/banners", () => ok({ banners: BANNERS })],
  ["get", "/ecommerce/categories", () => ok({ categories: CATEGORIES, store_unavailable: false })],
  ["get", "/ecommerce/subcategories", ({ query }) =>
    ok({
      subcategories: query.category_id
        ? SUBCATEGORIES.filter((s) => s.category_id === Number(query.category_id))
        : SUBCATEGORIES,
    })],
  ["get", "/ecommerce/products", ({ query }) => {
    const words = String(query.q || "").toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
    const bulkOnly = String(query.bulk_only) === "1";
    let list = PRODUCTS.filter((p) => (bulkOnly ? p.is_bulk_only : !p.is_bulk_only));
    if (query.category_id) list = list.filter((p) => p.category_id === Number(query.category_id));
    if (query.subcategory_id) list = list.filter((p) => p.subcategory_id === Number(query.subcategory_id));
    if (query.vendor_id) list = list.filter((p) => p.vendor_id === Number(query.vendor_id));
    if (words.length) {
      list = list.filter((p) => {
        const hay = [p.name, p.brand, p.vendor_name, catById(p.category_id)?.name, subById(p.subcategory_id)?.name]
          .join(" ")
          .toLowerCase();
        return words.every((w) => hay.includes(w));
      });
    }
    const limit = Math.min(Number(query.limit) || 20, 50);
    const page = Math.max(Number(query.page) || 1, 1);
    const rows = list
      .slice((page - 1) * limit, page * limit)
      .map((p) => listRow(p, { is_wishlisted: db.wishlist.includes(p.id) ? 1 : 0, seller_count: 1 }));
    return ok({ products: rows });
  }],
  ["get", "/ecommerce/products/:id/similar", () => ok({ products: [] })],
  ["get", "/ecommerce/products/:id", ({ params }) => {
    const p = productById(params.id);
    if (!p) return msg("product not found", 404);
    return ok({ product: { ...p, highlights: [], ...SERVICEABLE, is_wishlisted: db.wishlist.includes(p.id) } });
  }],

  // wishlist
  ["get", "/ecommerce/wishlist", () =>
    ok({ products: db.wishlist.map(productById).filter(Boolean).map((p) => listRow(p)) })],
  ["post", "/ecommerce/wishlist/:id", ({ params }) => {
    const id = Number(params.id);
    if (!db.wishlist.includes(id)) db.wishlist.unshift(id);
    save();
    return msg("added");
  }],
  ["delete", "/ecommerce/wishlist/:id", ({ params }) => {
    db.wishlist = db.wishlist.filter((x) => x !== Number(params.id));
    save();
    return msg("removed");
  }],

  // cart
  ["get", "/ecommerce/cart", () => ok(cartPayload())],
  ["post", "/ecommerce/cart", ({ body }) => {
    const p = productById(body.product_id);
    if (!p) return msg("invalid product", 400);
    const variantId = body.variant_id ? Number(body.variant_id) : null;
    if (variantId && !p.variants.some((v) => v.id === variantId)) return msg("invalid variant", 400);
    const qty = Math.max(Number(body.qty) || 1, 1);
    const existing = db.cart.find((it) => it.product_id === p.id && (it.variant_id || null) === variantId);
    const inCart = existing ? existing.qty : 0;
    if (inCart + qty > p.stock_qty) {
      return msg(`Only ${p.stock_qty} items are available in stock.`, 400, {
        code: "insufficient_stock",
        available: p.stock_qty,
        in_cart: inCart,
      });
    }
    if (existing) existing.qty += qty;
    else db.cart.push({ id: db.seq.cart++, product_id: p.id, variant_id: variantId, qty });
    save();
    return msg("added");
  }],
  ["put", "/ecommerce/cart/:id", ({ params, body }) => {
    const item = db.cart.find((it) => it.id === Number(params.id));
    if (!item) return msg("cart item not found", 404);
    const qty = Number(body.qty) || 0;
    if (qty <= 0) {
      db.cart = db.cart.filter((it) => it !== item);
    } else {
      const max = productById(item.product_id).stock_qty;
      if (qty > max) {
        return msg(`Only ${max} items are available in stock.`, 400, { code: "insufficient_stock", available: max });
      }
      item.qty = qty;
    }
    save();
    return msg("updated");
  }],
  ["delete", "/ecommerce/cart/:id", ({ params }) => {
    db.cart = db.cart.filter((it) => it.id !== Number(params.id));
    save();
    return msg("removed");
  }],
  ["delete", "/ecommerce/cart", () => {
    db.cart = [];
    save();
    return msg("cleared");
  }],

  // addresses
  ["get", "/ecommerce/addresses", () =>
    ok({ addresses: [...db.addresses].sort((a, b) => b.is_default - a.is_default || b.id - a.id) })],
  ["post", "/ecommerce/addresses", ({ body }) => {
    const bad = validateAddress(body);
    if (bad) return bad;
    const id = db.seq.address++;
    applyDefault(body.is_default || !db.addresses.length);
    db.addresses.push(addressFrom(body, { id, user_id: 1, i_ts: iso() }, !db.addresses.length));
    save();
    return ok({ id });
  }],
  ["put", "/ecommerce/addresses/:id", ({ params, body }) => {
    const i = db.addresses.findIndex((a) => a.id === Number(params.id));
    if (i < 0) return msg("address not found", 404);
    const bad = validateAddress(body);
    if (bad) return bad;
    applyDefault(body.is_default);
    db.addresses[i] = addressFrom(body, db.addresses[i], false);
    if (!db.addresses.some((a) => a.is_default)) db.addresses[0].is_default = 1;
    save();
    return msg("updated");
  }],
  ["delete", "/ecommerce/addresses/:id", ({ params }) => {
    const removed = db.addresses.find((a) => a.id === Number(params.id));
    db.addresses = db.addresses.filter((a) => a !== removed);
    if (removed?.is_default && db.addresses.length) db.addresses[0].is_default = 1;
    save();
    return msg("deleted");
  }],

  // checkout
  ["get", "/ecommerce/delivery-slots", () => ok({ slots: DELIVERY_SLOTS })],
  ["post", "/ecommerce/coupons/validate", ({ body }) => {
    const r = couponDiscount(body.code, Number(body.order_amount) || 0);
    return r.error || ok({ discount_amount: r.discount, code: String(body.code).toUpperCase() });
  }],
  ["post", "/ecommerce/orders", ({ body }) => {
    if (!body.address_id) return msg("address_id required", 400);
    if (!db.addresses.some((a) => a.id === Number(body.address_id))) return msg("invalid address", 400);
    if (!db.cart.length) return msg("cart is empty", 400);
    if (body.payment_method === "online") return msg("Online Payment is not available for this store.", 400);
    const parent = createOrder(db, db.cart, {
      addressId: Number(body.address_id),
      slotId: Number(body.delivery_slot_id) || null,
      couponCode: body.coupon_code,
      instructions: body.instructions,
      paymentMethod: "cod",
    });
    db.cart = [];
    save();
    const first = parent.vendor_orders[0];
    return ok({
      parent_order_id: parent.id,
      parent_order_number: parent.order_number,
      grand_total: parent.grand_total,
      order_id: first.id,
      order_number: first.order_number,
      orders: parent.vendor_orders.map((vo) => ({
        order_id: vo.id,
        order_number: vo.order_number,
        grand_total: vo.grand_total,
        vendor_id: vo.vendor_id,
      })),
    });
  }],

  // orders
  ["get", "/ecommerce/orders", () =>
    ok({
      orders: db.parents.map((parent) => {
        const vos = parent.vendor_orders.map(liveStatus);
        const statuses = [...new Set(vos.map((vo) => vo.status))];
        return {
          id: vos[0].id,
          parent_order_id: parent.id,
          order_number: parent.order_number,
          grand_total: parent.grand_total,
          payment_status: parent.payment_status,
          placed_at: parent.placed_at,
          image_url: vos[0].items[0]?.image_url || null,
          item_count: vos.reduce((s, vo) => s + vo.items.reduce((n, it) => n + it.qty, 0), 0),
          status: statuses.length === 1 ? statuses[0] : null,
          vendor_count: vos.length,
          vendors: vos.map((vo) => ({
            order_id: vo.id,
            order_number: vo.order_number,
            vendor_id: vo.vendor_id,
            vendor_name: vo.vendor_name,
            status: vo.status,
            grand_total: vo.grand_total,
            item_count: vo.items.reduce((n, it) => n + it.qty, 0),
          })),
        };
      }),
    })],
  ["get", "/ecommerce/orders/:id", ({ params }) => {
    const found = findVendorOrder(params.id);
    if (!found) return msg("order not found", 404);
    const { parent, vo } = found;
    const review = db.reviews[vo.id];
    return ok({
      order: {
        ...vo,
        user_id: 1,
        org_id: STORE_ORG_ID,
        address_id: parent.address_id,
        address: parent.address,
        review: review ? { id: vo.id, order_id: vo.id, user_id: 1, ...review } : null,
      },
    });
  }],
  ["get", "/ecommerce/parent-orders/:id", ({ params }) => {
    const parent = db.parents.find((p) => p.id === Number(params.id));
    if (!parent) return msg("order not found", 404);
    return ok({ order: { ...parent, vendor_orders: parent.vendor_orders.map(liveStatus) } });
  }],
  ["post", "/ecommerce/orders/:id/review", ({ params, body }) => {
    const found = findVendorOrder(params.id);
    if (!found) return msg("order not found", 404);
    if (found.vo.status !== 5) return msg("order is not delivered yet", 400);
    const rating = Number(body.rating);
    if (!(rating >= 1 && rating <= 5)) return msg("rating must be 1-5", 400);
    db.reviews[found.vo.id] = { rating, feedback: String(body.feedback || "").slice(0, 1000) || null };
    save();
    return msg("thank you for your feedback");
  }],
];

function validateAddress(b) {
  if (!String(b.contact_name || "").trim()) return msg("contact_name required", 400);
  if (!/^\d{10}$/.test(String(b.contact_phone || ""))) return msg("contact_phone must be 10 digits", 400);
  if (!String(b.address_line || "").trim()) return msg("address_line required", 400);
  if (!String(b.city || "").trim()) return msg("city required", 400);
  if (!String(b.state || "").trim()) return msg("state required", 400);
  if (!/^\d{6}$/.test(String(b.pincode || ""))) return msg("pincode must be 6 digits", 400);
  return null;
}

function applyDefault(isDefault) {
  if (isDefault) db.addresses.forEach((a) => (a.is_default = 0));
}

function addressFrom(b, base, forceDefault) {
  return {
    ...base,
    label: b.label || "Home",
    contact_name: b.contact_name,
    contact_phone: b.contact_phone,
    house_no: b.house_no || null,
    landmark: b.landmark || null,
    address_line: b.address_line,
    city: b.city,
    state: b.state,
    pincode: b.pincode,
    latitude: b.latitude ?? base.latitude ?? DEMO_ADDRESS.latitude,
    longitude: b.longitude ?? base.longitude ?? DEMO_ADDRESS.longitude,
    is_default: forceDefault || b.is_default ? 1 : 0,
    u_ts: iso(),
  };
}

// ---- db init ----

// Must run after the helpers above: seeding the demo orders calls productById, splitByVendor
// etc., which are const/let and not yet initialised earlier in the module.
db = freshDb();

const ready = AsyncStorage.getItem(STORAGE_KEY)
  .then((raw) => {
    if (raw) db = { ...freshDb(), ...JSON.parse(raw) };
  })
  .catch(() => {});

// ---- adapter ----

const COMPILED = ROUTES.map(([method, path, handler]) => {
  const keys = [];
  const re = new RegExp(
    "^" + path.replace(/:(\w+)/g, (_, k) => (keys.push(k), "([^/]+)")) + "/?$",
  );
  return { method, re, keys, handler };
});

function matchRoute(method, url) {
  for (const r of COMPILED) {
    if (r.method !== method) continue;
    const m = r.re.exec(url);
    if (m) return { handler: r.handler, params: Object.fromEntries(r.keys.map((k, i) => [k, m[i + 1]])) };
  }
  return null;
}

function cleanUrl(url = "", baseURL = "") {
  let u = url.startsWith(baseURL) ? url.slice(baseURL.length) : url;
  u = u.split("?")[0];
  return u.startsWith("/") ? u : `/${u}`;
}

function parseBody(data) {
  if (!data) return {};
  if (typeof data === "string") {
    try {
      return JSON.parse(data);
    } catch (e) {
      return {};
    }
  }
  return data;
}

export async function mockAdapter(config) {
  await ready;
  await new Promise((r) => setTimeout(r, LATENCY_MS));
  const method = (config.method || "get").toLowerCase();
  const url = cleanUrl(config.url, config.baseURL);
  const match = matchRoute(method, url);
  const body = match ? parseBody(config.data) : {};
  const query = config.params || {};
  const envelope = match
    ? match.handler({ params: match.params, body, query })
    : { status: 404, message: "not found" };

  const response = { data: envelope, status: envelope.status, statusText: "", headers: {}, config };
  if (envelope.status >= 200 && envelope.status < 300) return response;
  return Promise.reject(
    new axios.AxiosError(
      `Request failed with status code ${envelope.status}`,
      envelope.status >= 400 && envelope.status < 500
        ? axios.AxiosError.ERR_BAD_REQUEST
        : axios.AxiosError.ERR_BAD_RESPONSE,
      config,
      null,
      response,
    ),
  );
}
