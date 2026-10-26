import ReactNativeBlobUtil from "react-native-blob-util";
import api from "../../api/axios";
import { store } from "../../store";
import { invoicePath } from "../../api/endpoints/ecommerce";

// Same shape as donations/receipt.js's downloadReceipt -- the backend buffers the whole PDF and
// sends a real Content-Length for the same react-native-blob-util/Android reason documented
// there (donationsCtrl.receipt / ecommerceCtrl.downloadInvoice).
export async function downloadInvoice(
  orderId,
  orderNumber,
  { blob = ReactNativeBlobUtil, client = api, getToken = () => store.getState()?.auth?.token } = {},
) {
  const url = client.defaults.baseURL + invoicePath(orderId);
  const token = getToken();
  const dest = `${blob.fs.dirs.CacheDir}/invoice-${orderNumber || orderId}.pdf`;
  const res = await blob.config({ path: dest }).fetch("GET", url, { Authorization: `Bearer ${token}` });
  if (res.respInfo.status !== 200) throw new Error("Invoice download failed");
  await blob.android.actionViewIntent(dest, "application/pdf");
  return dest;
}
