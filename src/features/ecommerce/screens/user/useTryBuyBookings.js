import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { activeBookings, discoverBookings } from '../../contestBookings';

// The customer's Try & Buy bookings for one contest that have no entry yet, shaped like entries so
// EntryProgress can draw them (status 'awaiting_photo'), plus the Try & Buy requests by id (delivery
// state). `mine` = the scoreboard's own entries; a booking disappears once its entry exists.
export function useTryBuyBookings(contestId, mine, orgId, title) {
  const [state, setState] = useState({ bookings: [], requests: {} });
  const hasTryEntry = (mine || []).some((m) => m.source_module === 'try_and_buy');

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      discoverBookings(contestId, orgId, title).then(() => activeBookings(contestId)).then((r) => {
        if (!alive) return;
        // Entries already made also need the request map (their delivery step).
        if (r.bookings.length || hasTryEntry) setState(r);
        else setState({ bookings: [], requests: {} });
      });
      return () => {
        alive = false;
      };
    }, [contestId, hasTryEntry, orgId, title]),
  );

  const pending = useMemo(
    () =>
      state.bookings
        // One row per product: skip a product that already has an entry (whichever booking it came
        // from) and keep only the newest booking of a product booked more than once.
        .filter((b) => !(mine || []).some((m) => Number(m.product_id) === Number(b.productId)))
        .sort((a, b) => b.requestId - a.requestId)
        .filter((b, i, arr) => arr.findIndex((x) => Number(x.productId) === Number(b.productId)) === i)
        .map((b) => ({
          entry_id: `b${b.requestId}-${b.productId}`,
          source_module: 'try_and_buy',
          status: 'awaiting_photo',
          product_name: b.productName,
          source_ref_id: b.requestId,
          product_id: b.productId,
          vendorId: b.vendorId,
          booking: true,
        })),
    [state, mine],
  );
  return { pending, requests: state.requests };
}

export const isDelivered = (req) => !!req && req.status === 'accepted' && req.order_status === 5;
