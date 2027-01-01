import * as vendorPortalApi from "../api/endpoints/vendorPortal";
import * as notificationsApi from "../api/endpoints/notifications";
import { rememberSellerStore, sellerOfStore, storeOfSeller } from "../api/axios";
import { mapOrder } from "../features/ecommerce/screens/vendor/vendorMock";
import { SHOW_SELLER_ADMIN_VIEW } from "../features/ecommerce/featureFlags";

// Push types that open a seller or store-admin screen.
const SELLER_ADMIN_TYPES = new Set([
  "NEW_ORDER_ADMIN", "SELLER_REQUEST", "SUBSCRIPTION_HALTED", "SUBSCRIPTION_RENEWED",
  "TRY_BUY_REQUEST", "TRY_BUY_SLOT_REMINDER", "STORE_REOPENED", "SELLER_NOTIFICATION",
]);

// Where a tapped push opens (2026-12-08). lib/push.js delivers the push's `data` from every app state
// (foreground, background, killed); RootNavigator holds it until the signed-in stack is ready,
// switches to the push's store when it names one (storeOfTap), then calls openTap. Every push type
// the backend sends to this app is listed here, with the screen the app already uses for it; a
// type not listed opens the app as before. All ids arrive as strings and are checked first -- a
// missing or bad id opens the list the item would be in, never a broken screen.

const idOf = (v) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
};

// The seller's own order updates (backend utils/push.js notifyNewOrder, deliveryCtrl,
// deliveryBoysCtrl, jobs/deliveryOfferExpiry) -- all carry order_id (ecommerce_orders_t.id).
const SELLER_ORDER = new Set([
  "NEW_ORDER_VENDOR",
  "DELIVERY_ACCEPTED",
  "DELIVERY_REJECTED",
  "DELIVERY_EXPIRED",
  "DELIVERY_WITHDRAWN",
]);

// Pushes about one store: that store becomes the selected one before the screen opens, so the
// seller/admin screens (and the seller requests, see api/axios.js) work on the right store.
const STORE_SCOPED = new Set([
  "NEW_ORDER_VENDOR",
  "NEW_ORDER_ADMIN",
  "SELLER_REQUEST",
  "SUBSCRIPTION_HALTED",
  "SUBSCRIPTION_RENEWED",
  "SELLER_NOTIFICATION",
]);

const KNOWN = new Set([
  ...SELLER_ORDER,
  ...STORE_SCOPED,
  "ORG_NOTIFICATION",
  "FASHION_CONTEST_VOTE",
  "TRY_BUY_REQUEST",
  "TRY_BUY_SLOT_REMINDER",
  "TRY_BUY_STATUS",
  "TRY_BUY_SHARE",
  "STORE_REOPENED",
  "CHAT_MESSAGE",
]);

export function isRoutableTap(d) {
  if (!d || !KNOWN.has(d.type)) return false;
  // These two open one item and have no list to fall back to.
  if (d.type === "ORG_NOTIFICATION") return !!idOf(d.recipient_id);
  if (d.type === "FASHION_CONTEST_VOTE") return !!(idOf(d.contest_id) && idOf(d.org_id));
  if (d.type === "CHAT_MESSAGE") return !!idOf(d.chat_id);
  return true;
}

// The store a tap belongs to, or null (stays on the selected store).
export function storeOfTap(d) {
  if (STORE_SCOPED.has(d.type)) return idOf(d.org_id);
  if (d.type === "STORE_REOPENED") return storeOfSeller(d.vendor_id) || null;
  return null;
}

// The seller id for the selected store: known once /my/vendor has been read for it, else read now
// (which also remembers it for every later seller request).
async function sellerFor(orgId) {
  const known = sellerOfStore(orgId);
  if (known || !orgId) return known;
  try {
    const res = await vendorPortalApi.myVendor(orgId);
    return res?.data?.vendor?.id;
  } catch (e) {
    return undefined;
  }
}

// The seller's order screen takes the order row itself, so the order is read first.
async function openSellerOrder(nav, orderId, orgId) {
  const id = idOf(orderId);
  if (!id) return nav.navigate("VendorOrders");
  await sellerFor(orgId);
  try {
    const res = await vendorPortalApi.myOrderDetail(id);
    const order = res?.data?.order;
    if (!order) throw new Error("order not found");
    nav.navigate("VendorOrderTracking", { order: mapOrder(order) });
  } catch (e) {
    nav.navigate("VendorOrders");
  }
}

// Seller alerts (notifications_t target 4): no inbox screen in the app, so the alert opens what it
// is about. action_type values: backend utils/notificationRules.js (scenario 1).
async function openSellerNotification(nav, d, orgId) {
  const rid = idOf(d.recipient_id);
  if (rid) notificationsApi.markRead(rid).catch(() => {});
  switch (d.action_type) {
    case "order":
      return openSellerOrder(nav, d.action_id, orgId);
    case "products":
    case "product_edit":
      return nav.navigate("VendorProducts");
    case "coupons":
      return nav.navigate("VendorCoupons");
    case "payouts":
      return nav.navigate("VendorAccounts");
    case "contest":
      return nav.navigate("VendorContests", { orgId });
    case "subscription":
      return nav.navigate("SubscriptionPlans", { orgId });
    case "settings":
      return nav.navigate("VendorProfile", { orgId });
    default:
      return nav.navigate("VendorHome", orgId ? { orgId } : undefined);
  }
}

// nav: the navigation container ref. orgId: the selected store (already switched by RootNavigator).
export async function openTap(nav, d, orgId) {
  // Customer-only build (featureFlags.js): seller/admin pushes just open the app, never a seller or admin screen.
  if (!SHOW_SELLER_ADMIN_VIEW && (SELLER_ORDER.has(d.type) || SELLER_ADMIN_TYPES.has(d.type))) return undefined;
  if (SELLER_ORDER.has(d.type)) {
    if (d.type === "NEW_ORDER_VENDOR") rememberSellerStore(idOf(d.org_id), idOf(d.vendor_id));
    return openSellerOrder(nav, d.order_id, orgId);
  }
  switch (d.type) {
    case "CHAT_MESSAGE":
      // `audience` says which side of the chat this push was for (absent = the customer).
      return nav.navigate("ChatThread", {
        chatId: idOf(d.chat_id),
        vendorId: idOf(d.vendor_id),
        ...(d.audience === "seller" || d.audience === "admin" ? { as: d.audience } : {}),
      });
    case "ORG_NOTIFICATION":
      return nav.navigate("MyNotificationDetail", { id: idOf(d.recipient_id) });
    case "FASHION_CONTEST_VOTE":
      // The scoreboard shows the user's entry with its updated votes and rank.
      return nav.navigate("UserContestLeaderboard", {
        orgId: idOf(d.org_id),
        id: idOf(d.contest_id),
        title: d.contest_title || undefined,
      });
    case "NEW_ORDER_ADMIN": {
      // A single-seller checkout names the order; several open the store's order list.
      const storeId = idOf(d.org_id);
      const orderId = idOf(d.order_id);
      if (!storeId) return undefined;
      return orderId
        ? nav.navigate("EcommerceAdminOrderDetails", { orgId: storeId, orderId })
        : nav.navigate("EcommerceAdminOrders", { orgId: storeId });
    }
    case "SELLER_REQUEST":
      if (!orgId) return undefined;
      return nav.navigate("EcommerceAdmin", {
        orgId,
        screen: "StoreAdminVendors",
        params: { orgId, filter: "pending" },
      });
    case "SUBSCRIPTION_HALTED":
    case "SUBSCRIPTION_RENEWED":
      if (!orgId) return undefined;
      return nav.navigate("SubscriptionPlans", { orgId });
    case "TRY_BUY_REQUEST":
    case "TRY_BUY_SLOT_REMINDER": {
      const vendorId = await sellerFor(orgId);
      return vendorId ? nav.navigate("VendorTryBuyRequests", { vendorId }) : nav.navigate("VendorHome");
    }
    case "TRY_BUY_STATUS":
      return nav.navigate("EcommerceTryBuyRequests");
    case "TRY_BUY_SHARE": {
      const shareId = idOf(d.share_id);
      return shareId ? nav.navigate("SharedTryBuyCart", { shareId }) : nav.navigate("EcommerceTryBuyRequests");
    }
    case "STORE_REOPENED":
      return nav.navigate("VendorHome", orgId ? { orgId } : undefined);
    case "SELLER_NOTIFICATION":
      return openSellerNotification(nav, d, orgId);
    default:
      return undefined;
  }
}
