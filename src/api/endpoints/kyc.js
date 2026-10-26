import api from "../axios";

// Backend: utsav_backend/public_app/routes/kyc.js
// Design + decisions: utsav_backend/docs/specs/2026-07-22-kyc-design.md

// doc_type legend mirrors kyc_records_t. PAN, Aadhaar (individual) and Bank (org collecting
// account, penny-drop) ship in v1; GST/UPI have no app surface yet.
export const DOC_TYPE = { PAN: 1, AADHAAR: 2, BANK: 4 };
// status legend mirrors kyc_records_t: 1 pending, 2 verified, 3 failed, 4 manual review.
export const KYC_STATUS = { PENDING: 1, VERIFIED: 2, FAILED: 3, MANUAL: 4 };

// Uploads one proof and returns { file_ref }. The proof is not linked to anything until
// submit() runs, so abandoning the wizard leaves an unreferenced file, not a half record.
export const uploadDocument = (image, docSide = 1) =>
  api.post("/kyc/documents", { image, doc_side: docSide });

// The wizard collects all three steps and posts once, at Review & Submit.
export const submit = (payload) => api.post("/kyc/submit", payload);

// Entity collecting-account verification (KYC trigger 1): { event_id, bank_account,
// ifsc_code, beneficiary_name }. Verified server-side via penny-drop.
//
// The client's 15s default is wrong for this one call: a penny-drop is a real IMPS credit
// and the backend holds the request until the bank answers. At 15s the app gave up on
// verifications that went on to succeed server-side, so the admin was told it failed while
// the record was written VERIFIED. Sits just above the backend's own 90s ceiling so the
// server's answer — verified, refused, or timed out — is always what the screen reacts to.
export const submitOrgBank = (payload) =>
  api.post("/kyc/org-bank", payload, { timeout: 95000 });

// The org's collecting account as it stands — masked number, holder and status. Replacing a
// verified one requires `replace: true` on submitOrgBank, so a campaign publish can never
// overwrite it by accident.
export const getOrgBank = (eventId) => api.get("/kyc/org-bank", { params: { event_id: eventId } });

export const getMine = () => api.get("/kyc/me");
