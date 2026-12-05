// Release switches for features that are built but not shipped yet. Flip a flag to true to bring
// the feature's UI back -- no other code changes needed.
//   SHOW_STORE_REOPEN          Store Active/Inactive "reopening time": the picker sheet, the
//                              "Opens again ..." text for customers and sellers. (The plain
//                              Active/Inactive switch itself stays.)
//   SHOW_ACROSS_INDIA          "Within Delivery Radius / Across India" choice on the store and
//                              seller forms (forms keep the radius input only).
//   SHOW_DELIVERY_CHARGE_EDIT  Seller's "Edit Delivery Charges" button.
export const SHOW_STORE_REOPEN = false;
export const SHOW_ACROSS_INDIA = false;
export const SHOW_DELIVERY_CHARGE_EDIT = false;
