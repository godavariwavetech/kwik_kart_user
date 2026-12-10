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

// One Try & Buy booking (request + product) belongs to ONE contest. Older builds "discovered" the
// same booking under every contest whose products overlap, so it showed progress in all of them:
// keep a single copy -- one made from the cart over a discovered one, then the earliest.
function dedupe(list) {
  const rank = (b) => (b.tagged ? -1 : b.discovered ? 1 : 0); // server-confirmed contest wins
  const best = new Map();
  list.forEach((b) => {
    const k = `${b.requestId}:${b.productId}`;
    const cur = best.get(k);
    if (!cur || rank(b) < rank(cur) || (rank(b) === rank(cur) && (b.at || 0) < (cur.at || 0))) best.set(k, b);
  });
  return list.filter((b) => best.get(`${b.requestId}:${b.productId}`) === b);
}

async function readAll() {
  try {
    const raw = await AsyncStorage.getItem(keyOf());
    const list = raw ? JSON.parse(raw) : [];
    return dedupe(Array.isArray(list) ? list : []);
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
  const next = all.filter((b) => !items.some((i) => Number(i.requestId) === Number(b.requestId) && Number(i.productId) === Number(b.productId) && Number(i.contestId) === Number(b.contestId)));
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
    // Skip a booking already remembered for ANY contest (it was made for that one).
    const known = await readAll();
    const found = [];
    (rq.data.requests || []).forEach((r) => {
      if (r.status === 'cancelled' || r.status === 'rejected') return;
      if (orgId && r.org_id != null && Number(r.org_id) !== Number(orgId)) return;
      // The server remembers which contest a booking was made for: trust it. Only older bookings
      // (no contest_id) fall back to matching by product.
      if (r.contest_id != null && Number(r.contest_id) !== Number(contestId)) return;
      (r.items || []).forEach((it) => {
        const p = products.find((x) => (it.product_id != null ? Number(x.id) === Number(it.product_id) : x.name === it.product_name));
        const tagged = r.contest_id != null;
        if (!p || known.some((k) => Number(k.requestId) === Number(r.id) && Number(k.productId) === Number(p.id) && (!tagged || (k.tagged && Number(k.contestId) === Number(contestId))))) return;
        if (found.some((f) => f.requestId === r.id && f.productId === p.id)) return;
        found.push({ requestId: r.id, contestId, orgId, title, productId: p.id, productName: p.name, vendorId: p.vendor_id, discovered: true, tagged });
      });
    });
    if (found.length) await addBookings(found);
    return found.length;
  } catch (e) {
    return 0;
  }
}
