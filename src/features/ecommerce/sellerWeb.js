import { Linking } from 'react-native';
import { claimDueReminder } from './qrShareReminder';
import { SELLER_WEB_HANDOFF_URL } from '../../config/config';
import * as vendorsApi from '../../api/endpoints/vendors';

// "Add products on the web" (2026-10-17) -- opens the seller web version already logged in as
// this user, on this vendor's store. The app's own JWT never goes in the URL: the backend mints
// a random one-time code (POST /vendors/:id/web-handoff, 60s, single use, only for a vendor this
// login owns) and the web page swaps it for its own session. A leaked link is dead within a
// minute or after one use; opening the plain URL without a code just shows the web login.

export const sellerWebUrl = (code) => `${SELLER_WEB_HANDOFF_URL}?code=${encodeURIComponent(code)}`;

// Throws (with the server's message) if the code can't be minted or no browser opens it.
export async function openSellerWeb(vendorId) {
  const res = await vendorsApi.webHandoff(vendorId);
  await Linking.openURL(sellerWebUrl(res.data.code));
}

// Admin Home's "you can also add products on the web" popup -- on the QR reminder's schedule
// (days 1, 3, 5 and 7 of the admin's first week with the store, qrShareReminder.js), each slot
// once per admin per store on this device. Day 1 is right after creating the store. v2: v1 was
// a single once-ever flag.
const PREFIX = 'sellerWebPrompt.v2';

// true = show it now (already recorded as shown); false = not due / shown already.
export async function claimWebPrompt({ userId, orgId, joinedAt, now = new Date() }) {
  return (await claimDueReminder({ userId, orgId, joinedAt, now, prefix: PREFIX })) != null;
}
