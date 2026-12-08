import QRCode from 'qrcode';
import { MART_INVITE_BG } from './martInviteBackground';

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

// The logo is inlined as a data URI rather than left as a remote URL: the PDF is printed as soon
// as the WebView reports the page loaded, and a slow S3 fetch would leave the circle empty.
// Any failure just falls back to the store's initial.
async function fetchAsDataUri(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`logo ${res.status}`);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

// "KwikKart" above the artwork's "Local shopping made easy." line, each letter in its colour from
// the logo (src/assets/playstore_icon_512x512.png; client, 2026-10-29).
const BRAND_WORDMARK = `<p class="brand">${[
  ['K', '#0e88f9'], ['w', '#42b928'], ['i', '#f9c80e'], ['k', '#fd841a'],
  ['K', '#f11259'], ['a', '#8a138f'], ['r', '#1fa6f0'], ['t', '#4dc031'],
]
  .map(([letter, color]) => `<span style="color:${color}">${letter}</span>`)
  .join('')}</p>`;

// The printable invitation (2026-10-08, client; new artwork 2026-10-15, 2026-10-29): the Kwik Kart
// poster (martInviteBackground.js) with the store's logo, name, a QR code of the join link and the
// join code printed into its blank centre -- between the feature-icon columns, above the produce --
// and the store's phone / email / website in the footer bar's three empty slots. Positions are % of
// the page so they follow the artwork. Scanning the QR opens the same
// https://api.kwikkart.in/invite/mart/<CODE> link the message carries (lib/share.js martInviteUrl),
// so it lands on JoinSupermart with the code filled in, or the Play Store without the app
// (deepLink.js).
export async function buildMartInviteHtml({
  storeName,
  category,
  logoUri,
  joinUrl,
  code,
  phone,
  email,
  website,
  background = MART_INVITE_BG,
}) {
  const qrSvg = await QRCode.toString(joinUrl, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' });
  const pageWidth = 612;
  const pageHeight = Math.round((pageWidth * background.height) / background.width);
  const logo = logoUri
    ? `<img class="logo" src="${esc(logoUri)}" />`
    : `<div class="logo initial">${esc(String(storeName).trim().charAt(0).toUpperCase() || 'S')}</div>`;
  const slot = (left, value) => (value ? `<div class="slot" style="left:${left}%">${esc(value)}</div>` : '');

  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@page{size:${pageWidth}pt ${pageHeight}pt;margin:0}
*{box-sizing:border-box}
html,body{margin:0;width:${pageWidth}pt;height:${pageHeight}pt;font-family:-apple-system,Roboto,'Helvetica Neue',Arial,sans-serif}
.page{position:relative;width:${pageWidth}pt;height:${pageHeight}pt;overflow:hidden;
  background:url("${esc(background.uri)}") center/100% 100% no-repeat;
  -webkit-print-color-adjust:exact;print-color-adjust:exact}
.center{position:absolute;left:23%;width:54%;top:40%;text-align:center}
.logo{display:block;width:54pt;height:54pt;margin:0 auto;border-radius:50%;border:3pt solid #fff;
  object-fit:cover;background:#fff;box-shadow:0 2pt 8pt rgba(0,0,0,.15)}
.initial{display:flex;align-items:center;justify-content:center;background:#10913a;color:#fff;font-size:24pt;font-weight:700}
.name{margin:6pt 0 0;font-size:19pt;font-weight:800;color:#1b4d2b;line-height:1.2}
.cat{margin:2pt 0 0;font-size:10.5pt;color:#5f6b62}
.qr{width:206pt;margin:10pt auto 0;padding:12pt;background:#fff;border-radius:16pt;
  border:2pt solid #cfe8d4;box-shadow:0 4pt 14pt rgba(16,145,58,.18)}
.qr svg{width:100%;height:auto;display:block}
.code{margin:10pt 0 0;font-size:11pt;color:#444}
.code b{font-size:15pt;color:#10913a;letter-spacing:2pt}
.tag{width:230pt;margin:6pt auto 0;font-size:11pt;font-weight:800;color:#1b4d2b;letter-spacing:.5pt;
  text-transform:uppercase;line-height:1.35}
.brand{position:absolute;left:0;right:0;top:15.6%;margin:0;text-align:center;font-size:32pt;font-weight:900;
  font-style:italic;letter-spacing:.5pt;line-height:1;text-shadow:0 1.5pt 0 rgba(0,0,0,.12)}
.slot{position:absolute;top:92.5%;width:21%;transform:translateY(-50%);font-size:8.5pt;font-weight:600;
  color:#1b4d2b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
</style></head><body><div class="page">
${BRAND_WORDMARK}
<div class="center">
${logo}
<p class="name">${esc(storeName)}</p>
${category ? `<p class="cat">${esc(category)}</p>` : ''}
<div class="qr">${qrSvg}</div>
<p class="code">Join code <b>${esc(code)}</b></p>
<p class="tag">Scan, Join, Shop.<br/>${esc(storeName)}</p>
</div>
${slot(14, phone)}${slot(45, email)}${slot(74.5, website)}
</div></body></html>`;
  return { html, pageWidth, pageHeight };
}

// The file name the poster is shared and saved under (client, 2026-10-29).
const PDF_NAME = 'Kwik Kart';

// The image's pixel size: the page takes the background's proportions (buildMartInviteHtml).
const imageSize = (uri) =>
  new Promise((resolve, reject) =>
    require('react-native').Image.getSize(uri, (width, height) => resolve({ width, height }), reject),
  );

// The store's own background (2026-12-08): its store type's upload (GET /orgs/:id
// org.invite_bg_image), inlined like the logo and sized from the image itself, since uploads
// differ in size. Only when the store has none, or it can't be loaded, does the built-in poster
// (MART_INVITE_BG) stand in -- a store with an upload never gets another store's background.
async function storeBackground(backgroundUrl, loadImage, getImageSize) {
  if (!backgroundUrl) return MART_INVITE_BG;
  try {
    const [uri, size] = await Promise.all([loadImage(backgroundUrl), getImageSize(backgroundUrl)]);
    if (!uri || !(size?.width > 0) || !(size?.height > 0)) return MART_INVITE_BG;
    return { uri, width: size.width, height: size.height };
  } catch (e) {
    return MART_INVITE_BG;
  }
}

// The invitation PDF on disk (cache dir) -- shared by shareMartInvitePdf and
// downloadMartInvitePdf, so both hand out exactly the same poster.
async function createMartInvitePdf({
  storeName,
  category,
  logoUrl,
  joinUrl,
  code,
  phone,
  email,
  website,
  backgroundUrl,
  generatePdf = require('react-native-html-to-pdf').generatePDF,
  loadImage = fetchAsDataUri,
  getImageSize = imageSize,
}) {
  let logoUri = null;
  if (logoUrl) logoUri = await loadImage(logoUrl).catch(() => null);
  const background = await storeBackground(backgroundUrl, loadImage, getImageSize);

  const { html, pageWidth, pageHeight } = await buildMartInviteHtml({
    storeName,
    category,
    logoUri,
    joinUrl,
    code,
    phone,
    email,
    website,
    background,
  });
  const { filePath } = await generatePdf({
    html,
    fileName: PDF_NAME,
    width: pageWidth,
    height: pageHeight,
    padding: 0,
    shouldPrintBackgrounds: true,
  });
  if (!filePath) throw new Error('Could not create invitation PDF');
  return filePath;
}

export async function shareMartInvitePdf({
  storeName,
  message,
  shareFile = require('react-native-share').default.open,
  ...rest
}) {
  const filePath = await createMartInvitePdf({ storeName, ...rest });
  await shareFile({
    title: PDF_NAME,
    url: filePath.startsWith('file://') ? filePath : `file://${filePath}`,
    type: 'application/pdf',
    message,
    failOnCancel: false,
  });
  return filePath;
}

// Download (2026-10-16, Admin Home QR reminder): the same PDF saved to the phone's Downloads
// (Android MediaStore -- no storage permission needed on Android 10+), then opened. Returns
// { saved, path }. On iOS, or if the save fails (old Android), it just opens the cache copy;
// the viewer's own Save/Download action covers the rest.
export async function downloadMartInvitePdf({
  blob = require('react-native-blob-util').default,
  platform = require('react-native').Platform,
  ...opts
}) {
  const filePath = await createMartInvitePdf(opts);
  const name = `${PDF_NAME}.pdf`;
  if (platform.OS === 'android') {
    let saved = null;
    try {
      saved = await blob.MediaCollection.copyToMediaStore(
        { name, parentFolder: '', mimeType: 'application/pdf' },
        'Download',
        filePath,
      );
    } catch (e) {
      saved = null;
    }
    await blob.android.actionViewIntent(saved || filePath, 'application/pdf').catch(() => {});
    return { saved: !!saved, path: saved || filePath };
  }
  await blob.ios.openDocument(filePath);
  return { saved: false, path: filePath };
}
