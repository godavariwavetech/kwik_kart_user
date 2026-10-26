import api from "../axios";

// Super Mart Vendor-code join — uapi/public_app/controllers/martInvitesCtrl.js. The store
// admin's User code goes through roles.redeem instead; the backend refuses either code on the
// other path ("This code is valid for Users only." / "...Vendors only.").

// Checks a Vendor code before the registration form: { org_id, org_name, already_vendor, vendor_id }.
export const validateVendorCode = (code) => api.post("/mart/vendor-invites/validate", { code });

// Registers the caller as an (approved) vendor of the code's store. The store and the mobile
// number come from the code and the login server-side — only business details are sent.
export const joinAsVendor = (code, data) =>
  api.post("/mart/vendor-invites/join", { code, ...data });
