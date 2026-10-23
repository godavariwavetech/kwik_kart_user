import api from "../axios";

export const listBanners = (orgId) => api.get("/ecommerce/banners", { params: { org_id: orgId } });
export const listCategories = (orgId) => api.get("/ecommerce/categories", { params: { org_id: orgId } });
// categoryId optional: omitted returns every sub-category.
export const listSubcategories = (categoryId, orgId) =>
  api.get("/ecommerce/subcategories", { params: { ...(categoryId ? { category_id: categoryId } : {}), org_id: orgId } });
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
export const listWishlist = (orgId, loc) =>
  api.get("/ecommerce/wishlist", { params: { org_id: orgId, ...(loc || {}) } });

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

export const listDeliverySlots = () => api.get("/ecommerce/delivery-slots");
export const validateCoupon = (code, orderAmount) =>
  api.post("/ecommerce/coupons/validate", { code, order_amount: orderAmount });

export const placeOrder = (payload) => api.post("/ecommerce/orders", payload);
// orgId optional -- omitted returns every org's orders, passed scopes to that org only.
export const listMyOrders = (orgId) => api.get("/ecommerce/orders", { params: { org_id: orgId } });
export const getOrderDetail = (id) => api.get(`/ecommerce/orders/${id}`);
// One checkout (parent order) with every vendor order under it — multi-vendor, 2026-09-29.
export const getParentOrderDetail = (id) => api.get(`/ecommerce/parent-orders/${id}`);
export const submitReview = (id, rating, feedback) =>
  api.post(`/ecommerce/orders/${id}/review`, { rating, feedback });
