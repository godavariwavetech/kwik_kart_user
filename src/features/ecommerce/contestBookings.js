import AsyncStorage from "@react-native-async-storage/async-storage";
import { store } from "../../store";
import * as tryBuyApi from "../../api/endpoints/tryBuy";
import * as contestApi from "../../api/endpoints/fashionContestCustomer";

// Try & Buy bookings made from a Fashion Contest (2026-12). No contest entry exists yet at that point:
// the entry is only saved later, once the customer has the product, with their name, photo and
// caption together. Until then this remembers which booking (Try & Buy request) was made for which
// contest + product, per account, so the contest screens can show its progress and offer the
// photo upload once it is delivered.
//   { requestId, contestId, orgId, title, productId, productName, vendorId, at }
const keyOf = () => `contestTryBuyBookings:${store.getState()?.auth?.user?.id || "anon"}`;

async function readAll() {
  try {
    const raw = await AsyncStorage.getItem(keyOf());
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch (e) {
    return [];
  }
}
const writeAll = (list) => AsyncStorage.setItem(keyOf(), JSON.stringify(list)).catch(() => {});

export async function listBookings(contestId) {
  return (await readAll()).filter((b) => Number(b.contestId) === Number(contestId));
}

export async function addBookings(items) {
  const all = await readAll();
  const next = all.filter((b) => !items.some((i) => Number(i.requestId) === Number(b.requestId) && Number(i.productId) === Number(b.productId)));
  await writeAll(next.concat(items.map((i) => ({ ...i, at: Date.now() }))));
}

export async function removeBooking(requestId, productId) {
  const all = await readAll();
  await writeAll(all.filter((b) => !(Number(b.requestId) === Number(requestId) && Number(b.productId) === Number(productId))));
}

// This contest's bookings whose Try & Buy request is still alive (not cancelled or declined), with
// the requests by id (status + order_status, for delivery). Falls back to the stored list offline.
export async function activeBookings(contestId) {
  const stored = await listBookings(contestId);
  let requests = {};
  try {
    const r = await tryBuyApi.listRequests();
    requests = Object.fromEntries((r.data.requests || []).map((x) => [x.id, x]));
  } catch (e) {
    return { bookings: stored, requests };
  }
  const bookings = stored.filter((b) => {
    const rq = requests[b.requestId];
    return !rq || (rq.status !== "cancelled" && rq.status !== "rejected");
  });
  return { bookings, requests };
}

// Bookings made before they were remembered on this phone (or on another phone): find this
// contest's products among the customer's live Try & Buy requests at the contest's store, by product
// id (or name when the request lines carry none), and remember them like fresh bookings.
export async function discoverBookings(contestId, orgId, title) {
  try {
    const [pr, rq] = await Promise.all([contestApi.listProducts(contestId, orgId), tryBuyApi.listRequests()]);
    const products = pr.data.products || [];
    const known = await listBookings(contestId);
    const found = [];
    (rq.data.requests || []).forEach((r) => {
      if (r.status === 'cancelled' || r.status === 'rejected') return;
      if (orgId && r.org_id != null && Number(r.org_id) !== Number(orgId)) return;
      (r.items || []).forEach((it) => {
        const p = products.find((x) => (it.product_id != null ? Number(x.id) === Number(it.product_id) : x.name === it.product_name));
        if (!p || known.some((k) => Number(k.requestId) === Number(r.id) && Number(k.productId) === Number(p.id))) return;
        if (found.some((f) => f.requestId === r.id && f.productId === p.id)) return;
        found.push({ requestId: r.id, contestId, orgId, title, productId: p.id, productName: p.name, vendorId: p.vendor_id });
      });
    });
    if (found.length) await addBookings(found);
    return found.length;
  } catch (e) {
    return 0;
  }
}
