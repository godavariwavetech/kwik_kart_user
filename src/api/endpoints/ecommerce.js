import api from "../axios";
import { reconcilePayments } from "./payments";

export const listBanners = (orgId) => api.get("/ecommerce/banners", { params: { org_id: orgId } });
// departmentId optional (product structure, 2026-11-04): narrows to one Department's categories.
// storeTypeId optional (2026-11-06): only categories Master Data assigns to that store type.
export const listCategories = (orgId, departmentId, storeTypeId) =>
  api.get("/ecommerce/categories", {
    params: {
      org_id: orgId,
      ...(departmentId ? { department_id: departmentId } : {}),
      ...(storeTypeId ? { store_type_id: storeTypeId } : {}),
    },
  });
// store_types_t (Kirana, Supermarket...) for the Create Store form.
export const listStoreTypes = () => api.get("/ecommerce/store-types");
// Departments assigned to a store type in Master Data (2026-11-06; vertical-wide for a store type
// with nothing tagged yet). Empty when none -- the product forms then fall back to the flat list.
export const listDepartments = (storeTypeId) =>
  api.get("/ecommerce/departments", { params: { store_type_id: storeTypeId } });
// Extra per-category "Catalog Details" fields: [{ attr_key, label, data_type, options, placeholder, is_required }].
export const listCategoryAttributes = (categoryId) =>
  api.get("/ecommerce/category-attributes", { params: { category_id: categoryId } });
// Same fields for a Department (its vertical's fixed set) -- shown before a Category is picked.
export const listDepartmentAttributes = (departmentId) =>
  api.get("/ecommerce/category-attributes", { params: { department_id: departmentId } });
// categoryId optional: omitted returns every sub-category. storeTypeId optional (2026-11-06): only
// subcategories Master Data assigns to that store type.
export const listSubcategories = (categoryId, orgId, storeTypeId) =>
  api.get("/ecommerce/subcategories", {
    params: {
      ...(categoryId ? { category_id: categoryId } : {}),
      org_id: orgId,
      ...(storeTypeId ? { store_type_id: storeTypeId } : {}),
    },
  });
// AI shopping-list scan (OpenAI vision via our backend; the key never ships in the app).
// image: base64 without the data: prefix. -> { is_shopping_list, language, raw_text, items[] }
export const scanShoppingList = (image, mime = "image/jpeg") =>
  api.post("/ecommerce/ai/scan-list", { image, mime }, { timeout: 60000 });
// AI dress look: dress photo -> { title, primary_color, other_colors, fabric, work, occasion,
// description, search_query, image (base64 jpeg of a model wearing it) | null, image_error }.
// Generating the model photo takes ~20-40 s, hence the long timeout.
export const dressLook = (image, mime = "image/jpeg") =>
  api.post("/ecommerce/ai/dress-look", { image, mime }, { timeout: 150000 });
// AI Product Test screen (separate from Add Product): photo + category fields -> name,
// description, brand, primary_color, attributes{key: value}.
export const productAutofill = (body) =>
  api.post("/ecommerce/ai/product-autofill", body, { timeout: 60000 });
// Photoroom Test screen: { image, mime } -> { department_id, category_id, subcategory_id, path, confidence }.
export const detectCategory = (body) =>
  api.post("/ecommerce/ai/detect-category", body, { timeout: 60000 });
// Product photo -> { image: base64 jpeg of a model wearing it } (~30 s).
export const modelPhoto = (body) =>
  api.post("/ecommerce/ai/model-photo", body, { timeout: 150000 });
// Virtual try-on (test): { person_image, person_mime, product_image, product_mime, product_name,
// color } -> { image: base64 jpeg of the shopper wearing the product } (~30-60 s).
export const virtualTryOn = (body) =>
  api.post("/ecommerce/ai/try-on", body, { timeout: 180000 });
// Product detailing infographic (test): { image, mime, name, worn_as, color, details, sizes[] } -> { image: base64 jpeg } (~40-60 s).
export const productDetailing = (body) =>
  api.post("/ecommerce/ai/product-detailing", body, { timeout: 180000 });
// OpenAI spend (test): -> { days, currency, total, items: [{ line_item, amount }], raw } (needs an Admin key on the server).
export const openaiCosts = (days = 7) =>
  api.get("/ecommerce/ai/openai-costs", { params: { days }, timeout: 40000 });
// Photoroom (test): { image, mime, mode: 'white'|'scene', prompt? } -> { image: base64 jpeg 1000x1000 }.
export const photoroomProductPhoto = (body) =>
  api.post("/ecommerce/ai/photoroom", body, { timeout: 120000 });
// Photoroom Virtual Try-On (test): same body as virtualTryOn -> { image: base64 jpeg }.
export const photoroomTryOn = (body) =>
  api.post("/ecommerce/ai/photoroom-try-on", body, { timeout: 180000 });
// The sellers of a store the caller belongs to. params: { org_id, q?, page?, limit? (max 50) }
export const searchVendors = (params) => api.get("/ecommerce/vendors", { params });
export const searchProducts = (params) =>
  api.get("/ecommerce/products", { params }).then((response) => {
    console.log("[Ecommerce] Product list data:", response.data?.products);
    return response;
  });
// params: { lat, lng } -- the buyer's location, so the response carries delivery serviceability
// (is_serviceable / serviceability / distance_km / delivery_radius_km, 2026-10-03).
export const getProduct = (id, params) =>
  api.get(`/ecommerce/products/${id}`, { params }).then((response) => {
    console.log("[Ecommerce] Product detail data:", response.data?.product);
    return response;
  });
export const listSimilarProducts = (id, params) => api.get(`/ecommerce/products/${id}/similar`, { params });

export const addWishlist = (productId) => api.post(`/ecommerce/wishlist/${productId}`);
export const removeWishlist = (productId) => api.delete(`/ecommerce/wishlist/${productId}`);
// orgId optional -- omitted returns every org's saved items, passed scopes to that org only.
// loc: { lat, lng } -> each item carries delivery serviceability (2026-10-05).
// exhibitionId (Exhibition Mode): only saved products from that exhibition's stalls (each carries exhibition_stall_id).
export const listWishlist = (orgId, loc, exhibitionId) =>
  api.get("/ecommerce/wishlist", { params: { ...(exhibitionId ? { exhibition_id: exhibitionId } : { org_id: orgId }), ...(loc || {}) } });

// Carts are per org — org_id picks which one (omitted = every org's items, the old behaviour).
// extra: { address_id } (checkout: judge delivery against that address) or { lat, lng } (browsing).
export const getCart = (orgId, extra) => api.get("/ecommerce/cart", { params: { org_id: orgId, ...(extra || {}) } });
export const addToCart = (payload) => api.post("/ecommerce/cart", payload);
export const updateCartItem = (itemId, qty) => api.put(`/ecommerce/cart/${itemId}`, { qty });
export const deleteCartItem = (itemId) => api.delete(`/ecommerce/cart/${itemId}`);
export const clearCart = (orgId) => api.delete("/ecommerce/cart", { params: { org_id: orgId } });

export const listAddresses = () => api.get("/ecommerce/addresses");
export const createAddress = (fields) => api.post("/ecommerce/addresses", fields);
export const updateAddress = (id, fields) => api.put(`/ecommerce/addresses/${id}`, fields);
export const deleteAddress = (id) => api.delete(`/ecommerce/addresses/${id}`);

// Create Your Store draft (2026-10-05) -- saved after every onboarding step, one per user.
// save body: { step, data, logo?, banner_image? } (a newly picked image goes top-level so the
// backend's media middleware uploads it); returns { draft: { step, data, updated_at } }.
export const getStoreDraft = () => api.get("/ecommerce/store-draft");
export const saveStoreDraft = (body) => api.put("/ecommerce/store-draft", body);
export const deleteStoreDraft = () => api.delete("/ecommerce/store-draft");

export const listDeliverySlots = () => api.get("/ecommerce/delivery-slots");
export const validateCoupon = (code, orderAmount) =>
  api.post("/ecommerce/coupons/validate", { code, order_amount: orderAmount });
// Seller coupons in the cart (2026-11-19): every seller in the cart with their coupons (and why
// one doesn't apply), and the bill priced by the server for the coupons the buyer picked.
export const listCartCoupons = (orgId) => api.get("/ecommerce/cart/coupons", { params: { org_id: orgId } });
export const previewCartCoupons = (orgId, sellerCoupons, couponCode) =>
  api.post("/ecommerce/cart/coupons/preview", {
    org_id: orgId,
    seller_coupons: sellerCoupons,
    coupon_code: couponCode || undefined,
  });

export const placeOrder = (payload) => api.post("/ecommerce/orders", payload);
// orgId optional -- omitted returns every org's orders, passed scopes to that org only.
// exhibitionId (Exhibition Mode): only the orders placed in that exhibition, whatever store (stall) they were with.
export const listMyOrders = (orgId, exhibitionId) =>
  api.get("/ecommerce/orders", { params: exhibitionId ? { exhibition_id: exhibitionId } : { org_id: orgId } });
export const getOrderDetail = (id) => api.get(`/ecommerce/orders/${id}`);
// One checkout (parent order) with every vendor order under it — multi-vendor, 2026-09-29.
export const getParentOrderDetail = (id) => api.get(`/ecommerce/parent-orders/${id}`);
// Online checkout whose Razorpay sheet was closed/failed: cancels it, returns its stock and puts
// the items back in the cart -- unless Razorpay shows it paid ({ paid }) or still in progress
// ({ in_progress }); final (the last try) releases a payment that never got past 'created'.
export const releaseUnpaidOrder = (parentId, final = false) =>
  api.post(`/ecommerce/parent-orders/${parentId}/release`, { final });
// Wallet coins (2026-10-22): { balance_coins, coin_value, balance_amount, transactions[] }.
export const getWallet = () => api.get("/ecommerce/wallet");
export const submitReview = (id, rating, feedback) =>
  api.post(`/ecommerce/orders/${id}/review`, { rating, feedback });
// For downloadInvoice (features/ecommerce/invoice.js) -- same path-helper convention as
// donations.js's receiptPath, a raw path rather than an `api.get` since the PDF is fetched
// through react-native-blob-util, not axios.
export const invoicePath = (id) => `/ecommerce/orders/${id}/invoice`;
// Super Mart subscription plans with their feature bullets. audience: 1 store admin, 2 vendor.
export const listSubscriptionPlans = (audience = 1) =>
  api.get("/ecommerce/subscription-plans", { params: { audience } });
// Buy a plan for a store (store admin only). Paid plans return { rzp_order_id, key_id, amount } for
// Razorpay checkout, confirmed through payments.confirmPayment; a trial comes back already active.
export const startSubscription = (orgId, planId, autoRenew) =>
  api.post("/ecommerce/subscriptions", { org_id: orgId, plan_id: planId, auto_renew: autoRenew });
// The store's free trial / plan state: { state: 'trial'|'trial_ended'|'active', trial, subscription }.
// Turn auto-renew off (cancels the Razorpay mandate; the paid period still runs to its end).
export const setAutoRenew = (orgId, autoRenew) =>
  api.post("/ecommerce/subscriptions/auto-renew", { org_id: orgId, auto_renew: autoRenew });
export const getSubscriptionStatus = (orgId) =>
  api.get("/ecommerce/subscriptions/status", { params: { org_id: orgId } });

// Status after a reconcile sweep (2026-10-14): a plan paid for but never confirmed -- the app was
// killed in the UPI app, or checkout returned an error after capture -- is activated first, so the
// screens never show "trial ended" for a store that has paid. Reconcile failing is ignored.
export const getSubscriptionStatusFresh = async (orgId) => {
  await reconcilePayments().catch(() => {});
  return getSubscriptionStatus(orgId);
};
