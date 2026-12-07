// Out of Stock (2026-12) -- distinct from "Not Deliverable" (components/NotServiceableBadge).
// Listing / detail rows carry the product's stock_qty (null = stock not tracked, never "out").
// The server stays the authority: addToCart / updateCartItem refuse with out_of_stock /
// insufficient_stock, and the cart + placeOrder re-check -- this only keeps the button honest.
export const OUT_OF_STOCK_LABEL = "Out of Stock";

export const isOutOfStock = (p) =>
  !!p && p.stock_qty != null && Number(p.stock_qty) <= 0;

// True when one more unit than `qty` would exceed the (listing's) stock.
export const atStockLimit = (p, qty) =>
  !!p && p.stock_qty != null && Number(qty) >= Number(p.stock_qty);
