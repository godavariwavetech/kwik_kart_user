import { useState } from 'react';
import * as vendorsApi from '../../api/endpoints/vendors';
import { showToast } from './toast';
import { reopenLabel } from './storeStatus';
import { SHOW_STORE_REOPEN } from './featureFlags';

// The seller's store Active/Inactive switch (2026-11-30), shared by every screen that shows it
// (store owner's Home, seller Home, Seller Details, the admin's seller page). Switching ON reopens
// straight away; switching OFF opens StoreCloseSheet to pick when the store opens again, and only
// then saves. editReopen() reopens the sheet to change that time while closed.
//
//   const store = useStoreSwitch(vendor, setVendor);
//   <Switch value={store.isOpen} onValueChange={store.setOpen} />
//   <StoreCloseSheet {...store.sheetProps} />
export default function useStoreSwitch(vendor, setVendor) {
  const [sheet, setSheet] = useState(null); // null | 'close' | 'edit'
  const [saving, setSaving] = useState(false);
  const isOpen = vendor ? Number(vendor.status) === 1 : true;

  const setOpen = (next) => {
    if (!vendor || saving) return;
    if (!next) {
      // Reopen time hidden for now: close straight away, no time picker.
      if (!SHOW_STORE_REOPEN) {
        confirm(null);
        return;
      }
      setSheet('close');
      return;
    }
    const before = { status: vendor.status, reopen_at: vendor.reopen_at };
    setVendor((v) => ({ ...v, status: 1, reopen_at: null }));
    vendorsApi
      .updateStatus(vendor.id, 1)
      .then(() => showToast('Store is Active. Customers can order again.'))
      .catch((e) => {
        setVendor((v) => ({ ...v, ...before }));
        showToast(e.message);
      });
  };

  const confirm = async (reopenAt) => {
    if (!vendor) return;
    setSaving(true);
    try {
      const res = await vendorsApi.updateStatus(vendor.id, 2, reopenAt);
      const saved = res?.data?.reopen_at !== undefined ? res.data.reopen_at : reopenAt ? reopenAt.toISOString() : null;
      setVendor((v) => ({ ...v, status: 2, reopen_at: saved }));
      setSheet(null);
      const label = reopenLabel(saved);
      showToast(label ? `Store is Inactive. ${label}.` : 'Store is Inactive.');
    } catch (e) {
      showToast(e.message);
    } finally {
      setSaving(false);
    }
  };

  return {
    isOpen,
    setOpen,
    toggle: () => setOpen(!isOpen),
    editReopen: () => SHOW_STORE_REOPEN && vendor && setSheet('edit'),
    sheetProps: {
      visible: !!sheet,
      mode: sheet || 'close',
      reopenAt: vendor?.reopen_at || null,
      openTime: vendor?.open_time || null,
      saving,
      onConfirm: confirm,
      onClose: () => !saving && setSheet(null),
    },
  };
}
