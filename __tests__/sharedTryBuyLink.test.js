// Shared Try & Buy links (2026-11-17): lib/deepLink.linkFromUrl must read every form a friend
// can arrive with -- the landing page URL, the app's own scheme, and the Play Store referrer.
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(() => Promise.resolve(null)),
  setItem: jest.fn(() => Promise.resolve()),
  removeItem: jest.fn(() => Promise.resolve()),
}));
jest.mock('react-native', () => ({
  Linking: { getInitialURL: jest.fn(), addEventListener: jest.fn() },
  NativeModules: {},
  Platform: { OS: 'android' },
}));
jest.mock('../src/features/onboarding/screens/JoinUtsavScreen', () => ({
  normalizeCode: (raw) => String(raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10),
}));
jest.mock('../src/config/config', () => ({ PLAY_PACKAGE: 'com.kwikkart.user' }));

const { linkFromUrl } = require('../src/lib/deepLink');

describe('shared Try & Buy links', () => {
  it('reads the landing page URL', () => {
    expect(linkFromUrl('https://api.kwikkart.in/invite/trybuy/7kq2mxp4')).toEqual({ kind: 'trybuy', code: '7KQ2MXP4' });
  });
  it('reads the app scheme opened by the landing page', () => {
    expect(linkFromUrl('utsav://trybuy/7KQ2MXP4')).toEqual({ kind: 'trybuy', code: '7KQ2MXP4' });
  });
  it('reads the Play Store referrer', () => {
    expect(
      linkFromUrl('https://play.google.com/store/apps/details?id=com.kwikkart.user&referrer=trybuy_code%3D7KQ2MXP4'),
    ).toEqual({ kind: 'trybuy', code: '7KQ2MXP4' });
  });
  it('still reads Super Mart links', () => {
    expect(linkFromUrl('https://api.kwikkart.in/invite/mart/ABC123')).toEqual({ kind: 'mart', code: 'ABC123' });
    expect(
      linkFromUrl('https://play.google.com/store/apps/details?id=com.kwikkart.user&referrer=mart_code%3DABC123'),
    ).toEqual({ kind: 'mart', code: 'ABC123' });
  });
});
