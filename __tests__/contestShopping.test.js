// A store-created contest keeps its own cart: the app-side half (ecommerceSlice.activeContest + tryAtHome scope).
jest.mock('../src/api/endpoints/ecommerce', () => ({ getCart: jest.fn(), addToCart: jest.fn() }));
jest.mock('../src/api/endpoints/auth', () => ({}));
import { configureStore, combineReducers } from '@reduxjs/toolkit';
import * as api from '../src/api/endpoints/ecommerce';
import auth, { setActiveOrg, logout } from '../src/store/slices/authSlice';
import { contestCartOrg } from '../src/features/dress2impress/contestCart';
import ecommerce, { addToCartThunk, enterContest, exitContest, fetchCart, selectShopOrgId } from '../src/store/slices/ecommerceSlice';
import tryAtHome, { addTryAtHomeItem, clearTryAtHome, toQuoteItems, tryLinesOf } from '../src/store/slices/tryAtHomeSlice';

const A = { id: 29, orgId: 984, title: 'A' };
const B = { id: 30, orgId: 984, title: 'B' }; // same store as A
const make = () => configureStore({ reducer: combineReducers({ auth, ecommerce, tryAtHome }) });
const cartOf = (name) => ({ data: { items: [{ id: name, qty: 1 }], items_total: 1 } });
const ids = (s) => s.getState().ecommerce.cart.items.map((i) => i.id);

beforeEach(() => jest.clearAllMocks());

describe('exhibition contest cart', () => {
  it('opens the cart of the store the item went into, not the store browsed last', async () => {
    const s = make();
    api.getCart.mockImplementation((org) => Promise.resolve(cartOf(`${org}`)));
    api.addToCart.mockResolvedValue({});
    await s.dispatch(fetchCart(979));
    await s.dispatch(addToCartThunk({ product_id: 1, qty: 1, cart_org_id: 976 }));
    expect(ids(s)).toEqual(['976']);
    expect(api.addToCart).toHaveBeenCalledWith({ product_id: 1, qty: 1 }); // the hint stays in the app
    await s.dispatch(addToCartThunk({ product_id: 2, qty: 1 })); // no hint: the open cart, as before
    expect(ids(s)).toEqual(['976']);
  });

  it('picks which stall store cart the Cart tab shows', () => {
    const items = [{ id: 1, vendor_id: 510, org_id: 976 }, { id: 2, vendor_id: 600, org_id: 977 }, { id: 3, vendor_id: 9, org_id: 979 }];
    expect(contestCartOrg(items, [510, 600], 979)).toBe(977); // last added; the unrelated store is ignored
    expect(contestCartOrg(items, [510, 600], 976)).toBe(976); // already open and not empty
    expect(contestCartOrg(items, [700], 979)).toBeNull();
  });
});

describe('contest shopping', () => {
  it('asks for the cart of the open contest, and the normal one outside', async () => {
    const s = make();
    api.getCart.mockImplementation((org, extra) => Promise.resolve(cartOf(`${org}/${extra.contest_id || 0}`)));
    await s.dispatch(fetchCart(500));
    expect(ids(s)).toEqual(['500/0']);
    s.dispatch(enterContest(A));
    expect(ids(s)).toEqual([]); // the normal cart never shows inside the contest
    expect(selectShopOrgId(s.getState())).toBe(984);
    await s.dispatch(fetchCart());
    expect(ids(s)).toEqual(['984/29']);
    s.dispatch(enterContest(B)); // same store, other contest
    expect(ids(s)).toEqual([]);
    await s.dispatch(fetchCart());
    expect(ids(s)).toEqual(['984/30']);
    s.dispatch(exitContest(30));
    expect(ids(s)).toEqual([]);
    await s.dispatch(fetchCart());
    expect(ids(s)).toEqual(['500/0']); // back to the store that was open before
  });

  it('drops an answer that arrives after switching context', async () => {
    const s = make();
    let answer;
    api.getCart.mockImplementation(() => new Promise((r) => { answer = r; }));
    s.dispatch(enterContest(A));
    const late = s.dispatch(fetchCart());
    s.dispatch(exitContest(29));
    answer(cartOf('contest item'));
    await late;
    expect(ids(s)).toEqual([]);
  });

  it('leaving an old contest does not close the one opened since', () => {
    const s = make();
    s.dispatch(enterContest(A));
    s.dispatch(enterContest(B));
    s.dispatch(exitContest(29));
    expect(s.getState().ecommerce.activeContest.id).toBe(30);
  });

  it('switching store or logging out closes the contest', () => {
    const s = make();
    s.dispatch(enterContest(A));
    s.dispatch(setActiveOrg(7));
    expect(s.getState().ecommerce.activeContest).toBe(null);
    s.dispatch(enterContest(A));
    s.dispatch(logout());
    expect(s.getState().ecommerce.activeContest).toBe(null);
  });

  it('shows a contest\'s Try & Buy lines in its store too, never in another store or contest', () => {
    const s = make();
    const line = { productId: 1, vendorId: 5, orgId: 984, name: 'Dress' };
    s.dispatch(setActiveOrg(984));
    s.dispatch(addTryAtHomeItem({ ...line, scope: 29 }));
    s.dispatch(addTryAtHomeItem(line)); // added again in the store: the same line grows
    expect(tryLinesOf(s.getState()).map((l) => [l.scope, l.quantity])).toEqual([[29, 2]]);
    s.dispatch(addTryAtHomeItem({ ...line, scope: 30 }));
    expect(toQuoteItems(tryLinesOf(s.getState()))).toEqual([{ product_id: 1, variant_id: null, color: null, qty: 3 }]);
    s.dispatch(enterContest(A));
    expect(tryLinesOf(s.getState()).map((l) => l.scope)).toEqual([29]);
    s.dispatch(exitContest(29));
    s.dispatch(setActiveOrg(7));
    expect(tryLinesOf(s.getState())).toEqual([]);
  });

  it('keeps the Try & Buy list of each contest apart', () => {
    const s = make();
    const line = { productId: 1, vendorId: 5, name: 'Dress' };
    s.dispatch(addTryAtHomeItem(line));
    s.dispatch(addTryAtHomeItem({ ...line, scope: 29 }));
    expect(tryLinesOf(s.getState())).toHaveLength(1);
    s.dispatch(enterContest(A));
    expect(tryLinesOf(s.getState())[0].scope).toBe(29);
    s.dispatch(clearTryAtHome(29));
    expect(tryLinesOf(s.getState())).toHaveLength(0);
    s.dispatch(exitContest(29));
    expect(tryLinesOf(s.getState())).toHaveLength(1);
  });
});
