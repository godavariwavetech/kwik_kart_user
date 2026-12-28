import { createSlice } from "@reduxjs/toolkit";

// Try & Buy cart (2026-11-11; dynamic since 2026-11-21): kept entirely apart from the normal
// shopping cart. Its own slice, not a field of ecommerceSlice, because ecommerce.cart is the
// server's cart and fetchCart() replaces it on every screen focus. Persisted under its own key
// (store/index.js). Holds only the customer's SELECTION -- product, size option, colour, qty.
// Prices, eligibility and delivery charges shown in the cart always come from the server's
// quote (api/endpoints/tryBuy.js), never from what was cached here.
//
// One line per product + size option + colour. Re-adding the same combination raises that
// line's quantity by one (lastAddResult 'increased'; 'max' when already at
// TRY_AT_HOME_MAX_QTY, 2026-11-13); a different size or colour is its own line.

export const TRY_AT_HOME = "TRY_AT_HOME";
export const TRY_AT_HOME_MAX_QTY = 5; // same bound the server checks (utils/tryBuy MAX_QTY)

// scope: the store contest the line was added inside (its own list there), 0 / none = the normal list.
export const lineIdOf = (productId, variantId, color, scope) =>
  `${productId}|${variantId ?? ""}|${color ?? ""}${scope ? `|c${scope}` : ""}`;

const initialState = {
  items: [],
  // 'added' | 'increased' | 'max' | null -- result of the most recent addTryAtHomeItem.
  lastAddResult: null,
};

const tryAtHomeSlice = createSlice({
  name: "tryAtHome",
  initialState,
  reducers: {
    // payload: { productId, variantId, variantName, color, vendorId, vendorName, orgId, name,
    //   brand, image, price, mrp, sizeOptions: [{ id, name }], colors: [string] }
    // price/mrp are display hints until the cart's quote loads.
    // contest (optional): { id, orgId, title } -- set only when the line was added from a Fashion
    // Contest's Try & Buy participation; the cart then continues into the contest entry after booking.
    addTryAtHomeItem(state, action) {
      const p = action.payload;
      const variantId = p.variantId ?? null;
      const color = p.color ?? null;
      const lineId = lineIdOf(p.productId, variantId, color, p.scope);
      // qty (optional, 2026-11-17): how many to add -- the selection sheet's quantity stepper.
      const addQty = Math.max(1, Math.round(Number(p.qty) || 1));
      const existing = state.items.find((it) => it.lineId === lineId);
      if (existing) {
        if (p.contest) existing.contest = p.contest;
        if (existing.quantity >= TRY_AT_HOME_MAX_QTY) {
          state.lastAddResult = "max";
          return;
        }
        existing.quantity = Math.min(existing.quantity + addQty, TRY_AT_HOME_MAX_QTY);
        state.lastAddResult = "increased";
        return;
      }
      state.items.push({
        lineId,
        productId: p.productId,
        variantId,
        variantName: p.variantName ?? null,
        color,
        vendorId: p.vendorId,
        vendorName: p.vendorName ?? null,
        orgId: p.orgId ?? null,
        name: p.name,
        brand: p.brand ?? null,
        image: p.image ?? null,
        price: Number(p.price) || 0,
        mrp: p.mrp != null && p.mrp !== "" ? Number(p.mrp) : null,
        sizeOptions: p.sizeOptions || [],
        colors: p.colors || [],
        quantity: Math.min(addQty, TRY_AT_HOME_MAX_QTY),
        fulfillmentType: TRY_AT_HOME,
        ...(p.contest ? { contest: p.contest } : {}),
        ...(p.scope ? { scope: p.scope } : {}),
        addedAt: Date.now(),
      });
      state.lastAddResult = "added";
    },
    updateTryAtHomeQty(state, action) {
      const { lineId, quantity } = action.payload;
      const it = state.items.find((x) => x.lineId === lineId);
      if (!it) return;
      const q = Math.round(Number(quantity));
      if (!(q >= 1)) {
        state.items = state.items.filter((x) => x.lineId !== lineId);
        return;
      }
      it.quantity = Math.min(q, TRY_AT_HOME_MAX_QTY);
    },
    // Change a line's size option and/or colour. If that combination already has its own line,
    // the two merge (quantities added, capped) so a selection never appears twice.
    updateTryAtHomeVariant(state, action) {
      const { lineId } = action.payload;
      const it = state.items.find((x) => x.lineId === lineId);
      if (!it) return;
      const variantId = "variantId" in action.payload ? action.payload.variantId : it.variantId;
      const color = "color" in action.payload ? action.payload.color : it.color;
      const nextId = lineIdOf(it.productId, variantId, color, it.scope);
      if (nextId === lineId) return;
      const existing = state.items.find((x) => x.lineId === nextId);
      if (existing) {
        existing.quantity = Math.min(existing.quantity + it.quantity, TRY_AT_HOME_MAX_QTY);
        state.items = state.items.filter((x) => x.lineId !== lineId);
        return;
      }
      it.variantId = variantId;
      it.variantName =
        "variantId" in action.payload
          ? it.sizeOptions.find((o) => o.id === variantId)?.name ?? it.variantName
          : it.variantName;
      it.color = color;
      it.lineId = nextId;
    },
    removeTryAtHomeItem(state, action) {
      state.items = state.items.filter((x) => x.lineId !== action.payload);
    },
    // After a request is created: drop exactly the lines that were sent.
    removeTryAtHomeLines(state, action) {
      const ids = new Set(action.payload);
      state.items = state.items.filter((x) => !ids.has(x.lineId));
    },
    // payload: the contest whose list to clear; none = the normal list. The other lists are untouched.
    clearTryAtHome(state, action) {
      state.items = state.items.filter((x) => (x.scope || 0) !== (action.payload || 0));
      state.lastAddResult = null;
    },
  },
  extraReducers: (builder) => {
    // A different account must not inherit this device's Try & Buy list (same as accessSlice).
    builder.addCase("auth/logout", () => initialState);
  },
});

// The list on screen: the open contest's own, or the normal one.
export const tryLinesOf = (s) =>
  (s.tryAtHome?.items || []).filter((it) => (it.scope || 0) === (s.ecommerce?.activeContest?.id || 0));

export const selectTryAtHomeCount = (s) =>
  tryLinesOf(s).reduce((n, it) => n + it.quantity, 0);

// The request/quote payload for a set of lines -- ids, colour and qty only.
export const toQuoteItems = (items) =>
  items.map((it) => ({
    product_id: it.productId,
    variant_id: it.variantId,
    color: it.color,
    qty: it.quantity,
  }));

// Persist migration (store/index.js, version 1): the static phase's mock lines ("FASHION001",
// size/colour strings) aren't real products and can't be quoted -- they're dropped. Every other
// persisted key is left untouched.
export const migrateTryAtHomeV1 = (state) => {
  if (!state || !state.tryAtHome) return state;
  const items = (state.tryAtHome.items || []).filter(
    (it) => Number.isInteger(it?.productId) && "variantId" in it,
  );
  return { ...state, tryAtHome: { ...initialState, items } };
};

export const {
  addTryAtHomeItem,
  updateTryAtHomeQty,
  updateTryAtHomeVariant,
  removeTryAtHomeItem,
  removeTryAtHomeLines,
  clearTryAtHome,
} = tryAtHomeSlice.actions;
export default tryAtHomeSlice.reducer;
