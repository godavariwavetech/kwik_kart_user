import { configureStore, combineReducers } from '@reduxjs/toolkit';
import { persistReducer, persistStore, createMigrate } from 'redux-persist';
import tryAtHomeReducer, {
  addTryAtHomeItem,
  updateTryAtHomeQty,
  updateTryAtHomeVariant,
  removeTryAtHomeItem,
  removeTryAtHomeLines,
  selectTryAtHomeCount,
  toQuoteItems,
  migrateTryAtHomeV1,
  TRY_AT_HOME,
  TRY_AT_HOME_MAX_QTY,
} from '../src/store/slices/tryAtHomeSlice';
import ecommerceReducer, { fetchCart } from '../src/store/slices/ecommerceSlice';
import {
  validateTryBuy,
  toTryBuySettings,
  initTryBuyValue,
} from '../src/features/ecommerce/tryBuyConfig';

jest.mock('../src/api/endpoints/ecommerce', () => ({}));

// Two real-shaped products from two sellers (ids as the server sends them).
const SHIRT = {
  productId: 101, vendorId: 11, vendorName: 'Fashion Store A', orgId: 5, name: 'Cotton Shirt', price: 899, mrp: 1299,
  sizeOptions: [{ id: 1001, name: 'M' }, { id: 1002, name: 'L' }], colors: ['Blue', 'White'],
};
const DRESS = {
  productId: 202, vendorId: 22, vendorName: 'Fashion Store B', orgId: 5, name: 'Floral Dress', price: 1499,
  sizeOptions: [{ id: 2001, name: 'S' }], colors: ['Pink'],
};
const line = (p, variantId, color) => ({
  ...p, variantId, variantName: p.sizeOptions.find((o) => o.id === variantId)?.name ?? null, color,
});

const makeStore = () =>
  configureStore({
    reducer: combineReducers({ ecommerce: ecommerceReducer, tryAtHome: tryAtHomeReducer }),
    middleware: (gdm) => gdm({ serializableCheck: false }),
  });

describe('tryAtHomeSlice', () => {
  it('adds a TRY_AT_HOME line keeping seller, size option and colour', () => {
    const s = makeStore();
    s.dispatch(addTryAtHomeItem(line(SHIRT, 1001, 'Blue')));
    expect(s.getState().tryAtHome.items[0]).toMatchObject({
      lineId: '101|1001|Blue', productId: 101, variantId: 1001, variantName: 'M', color: 'Blue',
      vendorId: 11, vendorName: 'Fashion Store A', quantity: 1, fulfillmentType: TRY_AT_HOME,
    });
  });

  it('refuses a duplicate of the same product + size + colour', () => {
    const s = makeStore();
    s.dispatch(addTryAtHomeItem(line(SHIRT, 1001, 'Blue')));
    s.dispatch(addTryAtHomeItem(line(SHIRT, 1001, 'Blue')));
    expect(s.getState().tryAtHome.items).toHaveLength(1);
    expect(s.getState().tryAtHome.lastAddResult).toBe('duplicate');
  });

  it('keeps different sizes / colours as separate lines; holds several sellers', () => {
    const s = makeStore();
    s.dispatch(addTryAtHomeItem(line(SHIRT, 1001, 'Blue')));
    s.dispatch(addTryAtHomeItem(line(SHIRT, 1002, 'Blue')));
    s.dispatch(addTryAtHomeItem(line(SHIRT, 1001, 'White')));
    s.dispatch(addTryAtHomeItem(line(DRESS, 2001, 'Pink')));
    expect(s.getState().tryAtHome.items).toHaveLength(4);
    expect(new Set(s.getState().tryAtHome.items.map((i) => i.vendorId)).size).toBe(2);
  });

  it('a product without sizes or colours is one line with nulls', () => {
    const s = makeStore();
    s.dispatch(addTryAtHomeItem({ ...SHIRT, sizeOptions: [], colors: [], variantId: null, color: null }));
    expect(s.getState().tryAtHome.items[0].lineId).toBe('101||');
  });

  it('quantity within bounds; 0 removes the line', () => {
    const s = makeStore();
    s.dispatch(addTryAtHomeItem(line(SHIRT, 1001, 'Blue')));
    const lineId = s.getState().tryAtHome.items[0].lineId;
    s.dispatch(updateTryAtHomeQty({ lineId, quantity: 3 }));
    expect(selectTryAtHomeCount(s.getState())).toBe(3);
    s.dispatch(updateTryAtHomeQty({ lineId, quantity: 99 }));
    expect(s.getState().tryAtHome.items[0].quantity).toBe(TRY_AT_HOME_MAX_QTY);
    s.dispatch(updateTryAtHomeQty({ lineId, quantity: 0 }));
    expect(s.getState().tryAtHome.items).toHaveLength(0);
  });

  it('changes size/colour, renaming the size and merging into an identical line', () => {
    const s = makeStore();
    s.dispatch(addTryAtHomeItem(line(SHIRT, 1001, 'Blue')));
    s.dispatch(addTryAtHomeItem(line(SHIRT, 1002, 'White')));
    s.dispatch(updateTryAtHomeVariant({ lineId: '101|1001|Blue', variantId: 1002 }));
    expect(s.getState().tryAtHome.items[0]).toMatchObject({ lineId: '101|1002|Blue', variantName: 'L' });
    s.dispatch(updateTryAtHomeVariant({ lineId: '101|1002|Blue', color: 'White' }));
    expect(s.getState().tryAtHome.items).toHaveLength(1);
    expect(s.getState().tryAtHome.items[0].quantity).toBe(2);
  });

  it('removes one line, or exactly the lines that were requested', () => {
    const s = makeStore();
    s.dispatch(addTryAtHomeItem(line(SHIRT, 1001, 'Blue')));
    s.dispatch(addTryAtHomeItem(line(DRESS, 2001, 'Pink')));
    s.dispatch(addTryAtHomeItem(line(SHIRT, 1002, 'White')));
    s.dispatch(removeTryAtHomeItem('101|1001|Blue'));
    expect(s.getState().tryAtHome.items).toHaveLength(2);
    s.dispatch(removeTryAtHomeLines(['202|2001|Pink']));
    expect(s.getState().tryAtHome.items.map((i) => i.lineId)).toEqual(['101|1002|White']);
  });

  it('sends only ids, colour and qty to the server', () => {
    const s = makeStore();
    s.dispatch(addTryAtHomeItem(line(SHIRT, 1001, 'Blue')));
    expect(toQuoteItems(s.getState().tryAtHome.items)).toEqual([
      { product_id: 101, variant_id: 1001, color: 'Blue', qty: 1 },
    ]);
  });

  it('clears on logout', () => {
    const s = makeStore();
    s.dispatch(addTryAtHomeItem(line(SHIRT, 1001, 'Blue')));
    s.dispatch({ type: 'auth/logout' });
    expect(s.getState().tryAtHome.items).toHaveLength(0);
  });
});

describe('normal cart and Try & Buy cart are independent', () => {
  const serverCart = { items: [{ id: 7, product_id: 101, qty: 2 }], items_total: 1798, vendors: [], delivery_total: 0, grand_total: 1798 };

  it('a server cart refresh never touches the Try & Buy list', () => {
    const s = makeStore();
    s.dispatch(addTryAtHomeItem(line(SHIRT, 1001, 'Blue')));
    const before = s.getState().tryAtHome;
    s.dispatch({ type: fetchCart.pending.type, meta: { arg: 99 } });
    s.dispatch({ type: fetchCart.fulfilled.type, payload: serverCart, meta: {} });
    expect(s.getState().tryAtHome).toBe(before);
  });

  it('the same product in both carts; Try & Buy changes never touch the normal cart', () => {
    const s = makeStore();
    s.dispatch({ type: fetchCart.fulfilled.type, payload: serverCart, meta: {} });
    const cartBefore = s.getState().ecommerce;
    s.dispatch(addTryAtHomeItem(line(SHIRT, 1001, 'Blue'))); // product 101 is also in the normal cart
    s.dispatch(removeTryAtHomeItem('101|1001|Blue'));
    expect(s.getState().ecommerce).toBe(cartBefore);
  });
});

describe('persistence', () => {
  const memoryStorage = () => {
    const data = {};
    return {
      getItem: (k) => Promise.resolve(data[k] ?? null),
      setItem: (k, v) => { data[k] = v; return Promise.resolve(); },
      removeItem: (k) => { delete data[k]; return Promise.resolve(); },
      data,
    };
  };
  const build = (storage) => {
    const store = configureStore({
      reducer: persistReducer(
        { key: 'root', storage, whitelist: ['ecommerce', 'tryAtHome'], version: 1, migrate: createMigrate({ 1: migrateTryAtHomeV1 }, { debug: false }) },
        combineReducers({ ecommerce: ecommerceReducer, tryAtHome: tryAtHomeReducer }),
      ),
      middleware: (gdm) => gdm({ serializableCheck: false }),
    });
    return new Promise((resolve) => {
      const persistor = persistStore(store, null, () => resolve({ store, persistor }));
    });
  };

  it('restores the Try & Buy list after a restart', async () => {
    const storage = memoryStorage();
    const a = await build(storage);
    a.store.dispatch(addTryAtHomeItem(line(DRESS, 2001, 'Pink')));
    await a.persistor.flush();
    const b = await build(storage);
    expect(b.store.getState().tryAtHome.items[0]).toMatchObject({ productId: 202, variantId: 2001, color: 'Pink' });
  });

  it('migration drops the static-phase mock lines and leaves other saved data alone', async () => {
    const storage = memoryStorage();
    storage.data['persist:root'] = JSON.stringify({
      ecommerce: JSON.stringify({ cartOrgId: 5 }),
      tryAtHome: JSON.stringify({ items: [{ lineId: 'FASHION001|M|Blue', productId: 'FASHION001', selectedSize: 'M', quantity: 1 }] }),
      _persist: JSON.stringify({ version: -1, rehydrated: true }),
    });
    const { store } = await build(storage);
    expect(store.getState().ecommerce.cartOrgId).toBe(5);
    expect(store.getState().tryAtHome.items).toEqual([]);
  });
});

describe('store Try & Buy configuration (Create / Edit Store)', () => {
  const depts = [
    { id: 7, name: 'Men', try_buy_supported: true, try_buy_label: 'Try & Buy', enabled: true, delivery_charge: 50 },
    { id: 8, name: 'Women', try_buy_supported: true, try_buy_label: 'Try & Buy', enabled: false, delivery_charge: null },
    { id: 1, name: 'Grocery & Kitchen', try_buy_supported: false },
  ];

  it('loads saved settings; unsupported departments are never offered', () => {
    expect(initTryBuyValue(depts)).toEqual({ 7: { enabled: true, charge: '50' }, 8: { enabled: false, charge: '' } });
  });

  it('enabled needs a valid non-negative charge', () => {
    expect(validateTryBuy(depts, { 7: { enabled: true, charge: '' } })).toMatch(/Enter the Try & Buy delivery charge for Men/);
    expect(validateTryBuy(depts, { 7: { enabled: true, charge: '1.234' } })).toMatch(/valid amount/);
    expect(validateTryBuy(depts, { 7: { enabled: true, charge: '0' } })).toBeNull();
    expect(validateTryBuy(depts, { 7: { enabled: true, charge: '50' }, 8: { enabled: false, charge: '' } })).toBeNull();
  });

  it('builds the save payload for supported departments only, with per-department charges', () => {
    expect(toTryBuySettings(depts, { 7: { enabled: true, charge: '40' }, 8: { enabled: true, charge: '60.5' } })).toEqual([
      { department_id: 7, enabled: true, delivery_charge: 40 },
      { department_id: 8, enabled: true, delivery_charge: 60.5 },
    ]);
  });
});
