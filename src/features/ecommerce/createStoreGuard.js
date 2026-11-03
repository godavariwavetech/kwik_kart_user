import { Alert } from 'react-native';
import * as orgsApi from '../../api/endpoints/orgs';

// One Super Mart store per mobile number (client, 2026-11-02) -- the store's own number, i.e.
// the owner phone entered on Create Your Store's step 2. One login may set up stores for other
// shop owners (2026-11-03), so this is checked on that step, not when opening the form. The
// backend enforces it too (POST /orgs -> 409 STORE_EXISTS); this tells the user up front.

export function showStoreExists(store, onClose) {
  Alert.alert(
    'Store already exists',
    store?.org_name
      ? `A store "${store.org_name}" is already registered with this mobile number, so you can't create another store with it. Please use a different number.`
      : "A store is already registered with this mobile number, so you can't create another store with it. Please use a different number.",
    [{ text: 'OK', onPress: onClose }],
    { cancelable: false },
  );
}

// The store already registered with `mobile`, or null. Throws only when the check itself
// couldn't run (offline / older backend) -- callers let the create call decide then (409).
export async function storeForNumber(mobile) {
  const res = await orgsApi.storeByNumber(mobile);
  return res.data?.store || null;
}
