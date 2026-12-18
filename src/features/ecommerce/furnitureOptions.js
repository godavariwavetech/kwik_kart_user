// Furniture product form (2026-12-19) -- same rules as the Super Admin dashboard's Add/Edit Product
// and the backend (kwikkart_backend docs/specs/2026-12-16-furniture-rent-api.md, utils/variantFields.js,
// utils/rental.js). Shared by ProductFormAdmin and VendorProductFormScreen.
//
// Option rows: a category whose Catalog Details include `dimensions` (Furniture) gets option rows
// instead of "quantity options" -- each row is a complete item:
//   Colour | Photo | Size | Dimensions | Price | MRP | Stock
// Row 1 (Default) is the product itself: weight_label = Size, price / mrp / stock_qty, its photos =
// the product images, attributes.colors = Colour, attributes.dimensions = Dimensions.
// Rows 2+ are variants[] with color / dimensions / image_url.
//
// Rental Pricing: when "Available on Rent" (attributes.rent_option) is ticked, the grid of
// tenure -> monthly rent + refundable deposit, saved separately after the product
// (PUT /my/vendor/products/:id/rental-plans).

export const OPTION_ROWS_ATTR_KEY = 'dimensions';
export const ROW1_COLOUR_KEY = 'colors';
export const RENT_ATTR_KEY = 'rent_option';

export const MAX_OPTIONS = 10; // rows 2+ (same cap as quantity options)
export const MAX_COLOR = 40;
export const MAX_DIMENSIONS = 60;
export const MAX_PLANS = 8;
export const MAX_TENURE = 36;

export const isOptionRowsMode = (attributeDefs) =>
  (attributeDefs || []).some((def) => def.attr_key === OPTION_ROWS_ATTR_KEY);

export const hasRentField = (attributeDefs) => (attributeDefs || []).some((def) => def.attr_key === RENT_ATTR_KEY);

const str = (v) => (v === null || v === undefined ? '' : String(v));

export const emptyOption = () => ({ color: '', image: null, name: '', dimensions: '', price: '', mrp: '', stock_qty: '0' });

// A saved variant (GET product -> variants[]) as an option row.
export const optionFromVariant = (v) => ({
  id: v.id,
  color: str(v.color),
  image: v.image_url || null,
  name: str(v.name),
  dimensions: str(v.dimensions),
  price: str(v.price),
  mrp: v.mrp != null ? str(v.mrp) : '',
  stock_qty: v.stock_qty != null ? str(v.stock_qty) : '0',
});

// Rows 2+ -> variants[] for the save payload. Returns { variants } or { error }. A row with
// nothing filled in is skipped. image_url: an https URL (kept), a data: URI (uploaded server-side)
// or null (no own photo -- the product photo is shown).
export function optionsPayload(options) {
  const variants = [];
  for (const [i, o] of options.entries()) {
    const filled =
      o.name.trim() || o.color.trim() || o.dimensions.trim() || o.image || o.price !== '' || o.mrp !== '' ||
      (o.stock_qty !== '' && Number(o.stock_qty) !== 0);
    if (!filled) continue;
    const n = i + 2; // row 1 is the default
    const price = Number(o.price);
    const mrp = o.mrp.trim() === '' ? null : Number(o.mrp);
    const stock = o.stock_qty.trim() === '' ? 0 : Number(o.stock_qty);
    if (!o.name.trim()) return { error: `Enter the size for option ${n}` };
    if (!o.price.trim() || !Number.isFinite(price) || price <= 0) return { error: `Enter a valid price for option ${n}` };
    if (mrp !== null && (!Number.isFinite(mrp) || mrp < price)) return { error: `MRP must be at least the price for option ${n}` };
    if (!Number.isInteger(stock) || stock < 0) return { error: `Stock must be 0 or more for option ${n}` };
    variants.push({
      name: o.name.trim(),
      price,
      mrp,
      stock_qty: stock,
      color: o.color.trim() || null,
      dimensions: o.dimensions.trim() || null,
      image_url: o.image || null,
    });
  }
  if (variants.length > MAX_OPTIONS) return { error: `You can add up to ${MAX_OPTIONS} more options` };
  return { variants };
}

// Row 1's colour / dimensions merged into the Catalog Details being saved.
export function withRow1Attributes(attributes, row1) {
  const out = { ...attributes };
  const color = row1.color.trim();
  const dimensions = row1.dimensions.trim();
  if (color) out[ROW1_COLOUR_KEY] = color;
  else delete out[ROW1_COLOUR_KEY];
  if (dimensions) out[OPTION_ROWS_ATTR_KEY] = dimensions;
  else delete out[OPTION_ROWS_ATTR_KEY];
  return out;
}

export const row1FromAttributes = (attributes) => ({
  color: str(attributes?.[ROW1_COLOUR_KEY]),
  dimensions: str(attributes?.[OPTION_ROWS_ATTR_KEY]),
});

// ---- Rental Pricing ----

export const emptyPlan = () => ({ tenure_months: '', monthly_rent: '', deposit: '', is_active: true });

export const planFromServer = (p) => ({
  id: p.id,
  tenure_months: str(p.tenure_months),
  monthly_rent: str(p.monthly_rent),
  deposit: str(p.deposit),
  is_active: p.is_active === undefined ? true : !!Number(p.is_active),
});

// Grid -> rental_plans[] (server rules: tenure 1-36, unique, rent > 0, deposit >= 0, max 8).
// Returns { plans } or { error }. Empty rows are skipped.
export function plansPayload(rows) {
  const plans = [];
  const seen = new Set();
  for (const [i, r] of rows.entries()) {
    if (!r.tenure_months.trim() && !r.monthly_rent.trim() && !r.deposit.trim()) continue;
    const n = i + 1;
    const tenure = Number(r.tenure_months);
    const rent = Number(r.monthly_rent);
    const deposit = r.deposit.trim() === '' ? 0 : Number(r.deposit);
    if (!Number.isInteger(tenure) || tenure < 1 || tenure > MAX_TENURE) {
      return { error: `Rental plan ${n}: tenure must be 1 to ${MAX_TENURE} months` };
    }
    if (seen.has(tenure)) return { error: `Rental plan ${n}: ${tenure} months is already listed` };
    seen.add(tenure);
    if (!Number.isFinite(rent) || rent <= 0) return { error: `Rental plan ${n}: enter the monthly rent` };
    if (!Number.isFinite(deposit) || deposit < 0) return { error: `Rental plan ${n}: deposit must be 0 or more` };
    plans.push({ tenure_months: tenure, monthly_rent: rent, deposit, is_active: r.is_active ? 1 : 0 });
  }
  if (plans.length > MAX_PLANS) return { error: `You can add up to ${MAX_PLANS} rental plans` };
  return { plans };
}
