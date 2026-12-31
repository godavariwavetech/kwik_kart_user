jest.mock("../src/api/endpoints/vendorPortal", () => ({ myVendor: jest.fn(), myOrderDetail: jest.fn() }));
jest.mock("../src/api/endpoints/notifications", () => ({ markRead: jest.fn(() => Promise.resolve()) }));
jest.mock("../src/api/axios", () => ({
  rememberSellerStore: jest.fn(),
  sellerOfStore: jest.fn(),
  storeOfSeller: jest.fn(),
}));

const vendorPortalApi = require("../src/api/endpoints/vendorPortal");
const notificationsApi = require("../src/api/endpoints/notifications");
const axios = require("../src/api/axios");
const { isRoutableTap, storeOfTap, openTap } = require("../src/navigation/notificationTap");

const nav = () => ({ navigate: jest.fn() });

beforeEach(() => jest.clearAllMocks());

describe("isRoutableTap", () => {
  test("accepts every push type the backend sends to this app", () => {
    [
      "NEW_ORDER_VENDOR", "NEW_ORDER_ADMIN", "DELIVERY_ACCEPTED", "DELIVERY_REJECTED", "DELIVERY_EXPIRED",
      "DELIVERY_WITHDRAWN", "SELLER_REQUEST", "SUBSCRIPTION_HALTED", "SUBSCRIPTION_RENEWED", "SELLER_NOTIFICATION",
      "TRY_BUY_REQUEST", "TRY_BUY_SLOT_REMINDER", "TRY_BUY_STATUS", "TRY_BUY_SHARE", "STORE_REOPENED",
    ].forEach((type) => expect(isRoutableTap({ type })).toBe(true));
    expect(isRoutableTap({ type: "ORG_NOTIFICATION", recipient_id: "7" })).toBe(true);
    expect(isRoutableTap({ type: "FASHION_CONTEST_VOTE", contest_id: "3", org_id: "9" })).toBe(true);
  });

  test("rejects unknown types, empty data and items without a usable id", () => {
    expect(isRoutableTap(null)).toBe(false);
    expect(isRoutableTap({})).toBe(false);
    expect(isRoutableTap({ type: "SOMETHING_NEW" })).toBe(false);
    expect(isRoutableTap({ type: "ORG_NOTIFICATION", recipient_id: "" })).toBe(false);
    expect(isRoutableTap({ type: "ORG_NOTIFICATION", recipient_id: "abc" })).toBe(false);
    expect(isRoutableTap({ type: "FASHION_CONTEST_VOTE", contest_id: "3" })).toBe(false);
  });
});

describe("storeOfTap", () => {
  test("store-scoped pushes name their store", () => {
    expect(storeOfTap({ type: "NEW_ORDER_VENDOR", org_id: "365" })).toBe(365);
    expect(storeOfTap({ type: "NEW_ORDER_ADMIN", org_id: "12" })).toBe(12);
    expect(storeOfTap({ type: "SELLER_NOTIFICATION", org_id: "" })).toBe(null);
    expect(storeOfTap({ type: "ORG_NOTIFICATION", org_id: "12", recipient_id: "1" })).toBe(null);
  });

  test("store reopened finds the store from the seller id when known", () => {
    axios.storeOfSeller.mockReturnValueOnce(365);
    expect(storeOfTap({ type: "STORE_REOPENED", vendor_id: "309" })).toBe(365);
    expect(storeOfTap({ type: "STORE_REOPENED", vendor_id: "309" })).toBe(null);
  });
});

describe("openTap: orders", () => {
  test("seller new order opens that order, fetched for the named seller", async () => {
    vendorPortalApi.myOrderDetail.mockResolvedValue({ data: { order: { id: 55, status: 1, order_number: "KK55" } } });
    axios.sellerOfStore.mockReturnValue(309);
    const n = nav();
    await openTap(n, { type: "NEW_ORDER_VENDOR", order_id: "55", vendor_id: "309", org_id: "365" }, 365);
    expect(axios.rememberSellerStore).toHaveBeenCalledWith(365, 309);
    expect(vendorPortalApi.myOrderDetail).toHaveBeenCalledWith(55);
    expect(n.navigate).toHaveBeenCalledWith("VendorOrderTracking", {
      order: expect.objectContaining({ id: 55, order_number: "KK55", status: "new" }),
    });
  });

  test("a seller order that can't be read opens the order list", async () => {
    vendorPortalApi.myOrderDetail.mockRejectedValue(new Error("order not found"));
    axios.sellerOfStore.mockReturnValue(309);
    const n = nav();
    await openTap(n, { type: "DELIVERY_EXPIRED", order_id: "55" }, 365);
    expect(n.navigate).toHaveBeenCalledWith("VendorOrders");
  });

  test("a missing order id opens the order list without a request", async () => {
    const n = nav();
    await openTap(n, { type: "DELIVERY_WITHDRAWN", order_id: "" }, 365);
    expect(vendorPortalApi.myOrderDetail).not.toHaveBeenCalled();
    expect(n.navigate).toHaveBeenCalledWith("VendorOrders");
  });

  test("an unknown seller for the store is looked up first", async () => {
    axios.sellerOfStore.mockReturnValue(undefined);
    vendorPortalApi.myVendor.mockResolvedValue({ data: { vendor: { id: 309 } } });
    vendorPortalApi.myOrderDetail.mockResolvedValue({ data: { order: { id: 8, status: 2 } } });
    const n = nav();
    await openTap(n, { type: "DELIVERY_ACCEPTED", order_id: "8" }, 365);
    expect(vendorPortalApi.myVendor).toHaveBeenCalledWith(365);
    expect(n.navigate).toHaveBeenCalledWith("VendorOrderTracking", { order: expect.objectContaining({ id: 8, status: "accepted" }) });
  });

  test("admin new order opens the order, or the list for a multi-seller checkout", async () => {
    const n = nav();
    await openTap(n, { type: "NEW_ORDER_ADMIN", org_id: "12", order_id: "40" }, 12);
    expect(n.navigate).toHaveBeenLastCalledWith("EcommerceAdminOrderDetails", { orgId: 12, orderId: 40 });
    await openTap(n, { type: "NEW_ORDER_ADMIN", org_id: "12", order_id: "" }, 12);
    expect(n.navigate).toHaveBeenLastCalledWith("EcommerceAdminOrders", { orgId: 12 });
  });
});

describe("openTap: other types", () => {
  test("store notification and contest vote keep their screens", async () => {
    const n = nav();
    await openTap(n, { type: "ORG_NOTIFICATION", recipient_id: "7" }, null);
    expect(n.navigate).toHaveBeenLastCalledWith("MyNotificationDetail", { id: 7 });
    await openTap(n, { type: "FASHION_CONTEST_VOTE", org_id: "9", contest_id: "3", contest_title: "Look" }, null);
    expect(n.navigate).toHaveBeenLastCalledWith("UserContestLeaderboard", { orgId: 9, id: 3, title: "Look" });
  });

  test("admin, subscription and Try & Buy pushes", async () => {
    const n = nav();
    await openTap(n, { type: "SELLER_REQUEST", org_id: "12" }, 12);
    expect(n.navigate).toHaveBeenLastCalledWith("EcommerceAdmin", {
      orgId: 12, screen: "StoreAdminVendors", params: { orgId: 12, filter: "pending" },
    });
    await openTap(n, { type: "SUBSCRIPTION_HALTED", org_id: "12" }, 12);
    expect(n.navigate).toHaveBeenLastCalledWith("SubscriptionPlans", { orgId: 12 });
    await openTap(n, { type: "TRY_BUY_STATUS", request_id: "4" }, null);
    expect(n.navigate).toHaveBeenLastCalledWith("EcommerceTryBuyRequests");
    await openTap(n, { type: "TRY_BUY_SHARE", share_id: "21" }, null);
    expect(n.navigate).toHaveBeenLastCalledWith("SharedTryBuyCart", { shareId: 21 });
    axios.sellerOfStore.mockReturnValue(309);
    await openTap(n, { type: "TRY_BUY_REQUEST", request_id: "4" }, 365);
    expect(n.navigate).toHaveBeenLastCalledWith("VendorTryBuyRequests", { vendorId: 309 });
  });

  test("seller notifications open what they are about and are marked read", async () => {
    const n = nav();
    await openTap(n, { type: "SELLER_NOTIFICATION", org_id: "365", recipient_id: "90", action_type: "products" }, 365);
    expect(notificationsApi.markRead).toHaveBeenCalledWith(90);
    expect(n.navigate).toHaveBeenLastCalledWith("VendorProducts");
    await openTap(n, { type: "SELLER_NOTIFICATION", org_id: "365", recipient_id: "91", action_type: "" }, 365);
    expect(n.navigate).toHaveBeenLastCalledWith("VendorHome", { orgId: 365 });
  });
});

describe('openTap: chat', () => {
  it('opens the chat from the side the push was for', async () => {
    const nav = { navigate: jest.fn() };
    await openTap(nav, { type: 'CHAT_MESSAGE', chat_id: '11', vendor_id: '3', audience: 'customer' });
    expect(nav.navigate).toHaveBeenLastCalledWith('ChatThread', { chatId: 11, vendorId: 3 });
    await openTap(nav, { type: 'CHAT_MESSAGE', chat_id: '11', vendor_id: '3', audience: 'admin' });
    expect(nav.navigate).toHaveBeenLastCalledWith('ChatThread', { chatId: 11, vendorId: 3, as: 'admin' });
    await openTap(nav, { type: 'CHAT_MESSAGE', chat_id: '11', vendor_id: '3', audience: 'seller' });
    expect(nav.navigate).toHaveBeenLastCalledWith('ChatThread', { chatId: 11, vendorId: 3, as: 'seller' });
  });
});
