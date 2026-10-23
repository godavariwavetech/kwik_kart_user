import { showToast as showAppToast, confirm as appConfirm } from "../../utils/toast";
import { ECOM } from "./palette";

// Every toast in the ecommerce module wears the brand green (client, 2026-09-29) instead of the
// app-wide ink pill. Same signature as utils/toast, so ecommerce screens import from here
// instead; a caller's own opts still win.
export const showToast = (msg, opts) => showAppToast(msg, { backgroundColor: ECOM.primary, ...opts });

// Same idea for confirm() dialogs (2026-10-01) -- the confirm button otherwise defaults to the
// app-wide maroon (Overlays.jsx's colors.primary), which read as Utsav-themed on seller-facing
// popups like "Mark this order as delivered?". destructive ones (Reject, etc.) still show red
// regardless -- Overlays.jsx's dialog.destructive check runs after accentColor.
export const confirm = (opts) => appConfirm({ accentColor: ECOM.primary, ...opts });
