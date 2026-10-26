import ReactNativeBlobUtil from 'react-native-blob-util';
import { pick, types, errorCodes, isErrorWithCode } from '@react-native-documents/picker';
import api from '../../../../api/axios';
import { store } from '../../../../store';

// Same download mechanism as donations/receipt.js (ReactNativeBlobUtil, manual Authorization
// header since this bypasses the `api` axios instance's interceptor) -- the backend buffers the
// whole file and sends a real Content-Length for the same reason documented there.
export async function downloadProductsExcel({ blob = ReactNativeBlobUtil, client = api } = {}) {
  const url = client.defaults.baseURL + '/my/vendor/products/export';
  const token = store.getState()?.auth?.token;
  const dest = `${blob.fs.dirs.CacheDir}/my-products-${Date.now()}.xlsx`;
  const res = await blob.config({ path: dest }).fetch('GET', url, { Authorization: `Bearer ${token}` });
  if (res.respInfo.status !== 200) throw new Error('Export failed');
  await blob.android.actionViewIntent(
    dest,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
  return dest;
}

// Opens the OS document picker restricted to Excel files. Returns null if the vendor
// backs out (picker throws a cancellation error, not a real failure).
export async function pickProductsExcel() {
  try {
    const [file] = await pick({ type: [types.xlsx, types.xls] });
    return file; // { uri, name, type, size }
  } catch (e) {
    if (isErrorWithCode(e) && e.code === errorCodes.OPERATION_CANCELED) return null;
    throw e;
  }
}

// POST multipart/form-data — the `api` instance's own interceptor attaches the Bearer token,
// same as every other authenticated call in the app.
export async function uploadProductsExcel(file, { client = api } = {}) {
  const form = new FormData();
  form.append('file', {
    uri: file.uri,
    name: file.name || 'products.xlsx',
    type: file.type || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const res = await client.post('/my/vendor/products/import', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data; // { total, success, failed: [{row, product_id, reason}] }
}
