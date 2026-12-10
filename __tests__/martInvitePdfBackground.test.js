jest.mock("react-native-html-to-pdf", () => ({ generatePDF: jest.fn() }), { virtual: true });

const { shareMartInvitePdf } = require("../src/features/ecommerce/shareMartInvitePdf");
const { MART_INVITE_BG } = require("../src/features/ecommerce/martInviteBackground");

const FASHION_BG = "https://s3.example/invite-backgrounds/fashion.png";
const GADGETS_BG = "https://s3.example/invite-backgrounds/gadgets.png";

// One poster: the background/size/logo loaders and the PDF printer are injected, the HTML captured.
async function poster({ storeName, code, backgroundUrl, sizes = {}, failing = [] }) {
  let printed = null;
  await shareMartInvitePdf({
    storeName,
    code,
    joinUrl: `https://api.kwikkart.in/invite/mart/${code}`,
    backgroundUrl,
    message: "join",
    loadImage: async (url) => {
      if (failing.includes(url)) throw new Error("load failed");
      return `data:image/png;base64,${url.split("/").pop()}`;
    },
    getImageSize: async (url) => sizes[url] || { width: 700, height: 1500 },
    generatePdf: async (opts) => {
      printed = opts;
      return { filePath: "/tmp/Kwik Kart.pdf" };
    },
    shareFile: async () => {},
  });
  return printed;
}

test("each store's PDF uses its own background, store name and QR", async () => {
  const fashion = await poster({
    storeName: "Fashion Garments", code: "FASH01", backgroundUrl: FASHION_BG,
    sizes: { [FASHION_BG]: { width: 704, height: 1527 } },
  });
  const gadgets = await poster({
    storeName: "Gadgets", code: "GADG02", backgroundUrl: GADGETS_BG,
    sizes: { [GADGETS_BG]: { width: 768, height: 1376 } },
  });

  expect(fashion.html).toContain("data:image/png;base64,fashion.png");
  expect(fashion.html).not.toContain("gadgets.png");
  expect(fashion.html).toContain("Fashion Garments");
  expect(fashion.html).toContain("FASH01");
  expect(gadgets.html).toContain("data:image/png;base64,gadgets.png");
  expect(gadgets.html).not.toContain("fashion.png");
  expect(gadgets.html).toContain("Gadgets");
  expect(gadgets.html).toContain("GADG02");
  // The QR codes differ (each encodes its own join link).
  const qr = (h) => h.slice(h.indexOf('<div class="qr">'), h.indexOf('<p class="code">'));
  expect(qr(fashion.html)).not.toEqual(qr(gadgets.html));
  // The page takes each background's own proportions.
  expect(fashion.height).toBe(Math.round((612 * 1527) / 704));
  expect(gadgets.height).toBe(Math.round((612 * 1376) / 768));
});

test("a store with no uploaded background, or one that can't load, gets the built-in poster", async () => {
  const none = await poster({ storeName: "suma", code: "SUMA03", backgroundUrl: null });
  expect(none.html).toContain(MART_INVITE_BG.uri.slice(0, 60));
  expect(none.height).toBe(Math.round((612 * MART_INVITE_BG.height) / MART_INVITE_BG.width));

  const broken = await poster({ storeName: "Gadgets", code: "GADG02", backgroundUrl: GADGETS_BG, failing: [GADGETS_BG] });
  expect(broken.html).toContain(MART_INVITE_BG.uri.slice(0, 60));
  expect(broken.html).toContain("GADG02");
});
