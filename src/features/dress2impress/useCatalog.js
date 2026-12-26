import { useCallback, useEffect, useState } from 'react';
import * as contestApi from '../../api/endpoints/fashionContestCustomer';
import * as discoverApi from '../../api/endpoints/discover';
import { ctxOf } from './d2i';

// The stalls (vendors) and products a contest runs with -- the existing GET /my/fashion-contests/:id/products.
// An exhibition contest needs the visitor to be a member of the exhibition: a public one is joined first
// (idempotent), the same step Discovery Home's "Open Contest" takes.
// enabled: true = full access (joins an open exhibition first); 'preview' = a read-only look at a public contest's
// collection for a visitor who has not joined; false = nothing is loaded.
export default function useCatalog(contest, enabled = true) {
  const [state, setState] = useState({ loading: true, error: null, products: [], vendors: [] });
  const load = useCallback(async () => {
    // Not joined yet: nothing is loaded (and nothing is joined behind the visitor's back).
    if (!enabled) { setState({ loading: false, error: null, products: [], vendors: [] }); return; }
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const { id, orgId, exhibitionId } = ctxOf(contest);
      if (enabled === 'preview') {
        const pv = await contestApi.listProducts(id, orgId, true);
        setState({ loading: false, error: null, products: pv.data?.products || [], vendors: pv.data?.vendors || [] });
        return;
      }
      if (exhibitionId && contest.action !== 'open' && contest.access_type === 'public') await discoverApi.joinExhibition(exhibitionId).catch(() => {});
      let res;
      try {
        res = await contestApi.listProducts(id, orgId);
      } catch (e) {
        // Not a member yet (e.g. the join above was refused): try once more after a join, then give up.
        if (!exhibitionId) throw e;
        await discoverApi.joinExhibition(exhibitionId);
        res = await contestApi.listProducts(id, orgId);
      }
      setState({ loading: false, error: null, products: res.data?.products || [], vendors: res.data?.vendors || [] });
    } catch (e) {
      setState({ loading: false, error: e.message || 'Could not load the collection', products: [], vendors: [] });
    }
  }, [contest, enabled]);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}

export const money = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : '';
};

// sort: 'new' | 'low' | 'high'
export const sortProducts = (rows, sort) => {
  if (sort === 'low') return [...rows].sort((a, b) => Number(a.price) - Number(b.price));
  if (sort === 'high') return [...rows].sort((a, b) => Number(b.price) - Number(a.price));
  return rows;
};
