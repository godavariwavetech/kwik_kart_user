import React, { useCallback, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Switch,
  StatusBar,
  Dimensions,
  ActivityIndicator,
  Modal,
  Pressable,
  Share,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { format } from 'date-fns';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Skeleton from '../../../../components/ui/Skeleton';
import { t } from '../../../../i18n';
import { showToast } from '../../toast';
import * as vendorsApi from '../../../../api/endpoints/vendors';
import * as orgsApi from '../../../../api/endpoints/orgs';
import * as vendorPortalApi from '../../../../api/endpoints/vendorPortal';
import * as rolesApi from '../../../../api/endpoints/roles';
import * as ecommerceApi from '../../../../api/endpoints/ecommerce';
import * as staffApi from '../../../../api/endpoints/staff';
import useStoreAccess from '../../../../hooks/useStoreAccess';
import { useClothingStore } from '../../fashionContest';
import SubscriptionStatusCard from '../../components/SubscriptionStatusCard';
import QrReminderPopup from '../../components/QrReminderPopup';
import SellerWebPopup from '../../components/SellerWebPopup';
import { claimWebPrompt, openSellerWeb } from '../../sellerWeb';
import { martInviteUrl } from '../../../../lib/share';
import { shareMartInvitePdf, downloadMartInvitePdf } from '../../shareMartInvitePdf';
import { claimDueReminder } from '../../qrShareReminder';
import { resolveImage } from '../../imageUrl';
import ModeHeader from '../../components/ModeHeader';
import { openVendorDashboard } from '../../vendorFlow';
import { fmtTime } from '../vendor/vendorMock';
import { ECOM } from '../../palette';
import StoreCloseSheet from '../../components/StoreCloseSheet';
import useStoreSwitch from '../../useStoreSwitch';
import { sellerClosedLine } from '../../storeStatus';

const { width } = Dimensions.get('window');

const COLORS = {
  background: '#F9FAFB',
  cardBg: '#FFFFFF',
  textDark: '#1A1A1A',
  textLight: '#777777',
  border: '#ECEEF2',
  accentGreen: '#27AE60',
  pendingBadgeBg: '#FFEDE3',
  pendingBadgeText: '#F26E22',
};

// Value comes from the live summary (see buildSummaryStats/buildTriMetrics below); only the
// display chrome (icon/colors/label) is static here.
const SUMMARY_STATS_META = [
  { id: '1', key: 'total_vendors', label: 'Total Sellers', icon: 'storefront', iconColor: '#E05638', bg: '#FFF2EB' },
  { id: '2', key: 'total_products', label: 'Total Products', icon: 'cube', iconColor: '#2F80ED', bg: '#EBF4FF' },
  { id: '3', key: 'total_orders', label: 'Total Orders', icon: 'package-variant-closed', iconColor: '#9B51E0', bg: '#F5ECFF' },
  { id: '4', key: 'total_sales', label: 'Total Sales', icon: 'chart-line', iconColor: '#27AE60', bg: '#EAF8EE' },
];

const TRI_METRICS_META = [
  { id: '1', key: 'pending_approvals', icon: 'file-document-edit-outline', iconColor: '#E05638', borderColor: '#FFA39E', label: 'Pending Approvals' },
  { id: '2', key: 'active_vendors', icon: 'storefront-outline', iconColor: '#722ED1', borderColor: '#D3ADF7', label: 'Active Sellers' },
  { id: '3', key: 'customer_users', icon: 'account-group', iconColor: '#52C41A', borderColor: '#B7EB8F', label: 'Customer Users' },
];

// ₹12.45 L past a lakh, plain comma-grouped rupees below it — same convention the summary card
// design uses; counts (vendors/products/orders/approvals/users) are always plain comma-grouped.
const formatSales = (n) => {
  n = Number(n) || 0;
  return n >= 100000 ? `₹${(n / 100000).toFixed(2)} L` : `₹${n.toLocaleString('en-IN')}`;
};
const formatCount = (n) => (Number(n) || 0).toLocaleString('en-IN');

// One flat list, reflowed 2-per-row via flexWrap (2026-10-02, fix) -- this used to be two
// independent columns (LEFT_ACTIONS/RIGHT_ACTIONS) stacked separately, so hiding an item out
// of just one side (Offers & Promotions, Reports & Analytics, App Settings below) left that
// column shorter than the other and the remaining tiles stopped lining up beside each other.
// One list means that can't happen again regardless of how many items end up hidden.
// `module` (2026-11-02 staff roles): the tile shows for staff whose role can view that module;
// 'admin' = store owner only. The store admin sees every tile.
const QUICK_ACTIONS = [
  { id: '0', title: 'Manage Sellers', icon: 'account-group', iconColor: '#3F51B5', module: 'sellers' },
  { id: '1', title: 'Manage Products', icon: 'cube-outline', iconColor: '#800020', module: 'products' },
  // Hidden for now (client, 2026-09-29).
  // { id: '4', title: 'Manage Categories', icon: 'view-grid', iconColor: '#4C6EF5', module: 'categories' },
  { id: '5', title: 'View Orders', icon: 'truck-delivery-outline', iconColor: '#2E7D32', module: 'orders' },
  { id: '3', title: 'Banners & Campaigns', icon: 'bullhorn-outline', iconColor: '#00897B', module: 'banners' },
  // Delivery boys + staff permissions (2026-10-31) -- DeliveryBoysScreen / StaffAccessScreen.
  { id: '8', title: 'Delivery Boys', icon: 'moped-outline', iconColor: '#E05638', module: 'delivery_boys' },
  { id: '9', title: 'Staff & Access', icon: 'shield-account-outline', iconColor: '#722ED1', module: 'admin' },
  // Store notifications to customers (2026-11-06) -- StoreNotificationsScreen.
  { id: '10', title: 'Notifications', icon: 'bell-ring-outline', iconColor: '#F57C00', module: 'notifications' },
  // Fashion Contest (Clothing stores only, store owner) -- FashionContestsScreen.
  { id: '11', title: 'Fashion Contest', icon: 'trophy-outline', iconColor: '#C2185B', module: 'admin', clothingOnly: true },
  // Hidden for now (client, 2026-10-02) -- no screen behind it yet, was always a comingSoon stub.
  // { id: '2', title: 'Offers & Promotions', icon: 'tag-outline', iconColor: '#D32F2F' },
  // { id: '6', title: 'Reports & Analytics', icon: 'chart-box-outline', iconColor: '#F57C00' },
  // { id: '7', title: 'App Settings', icon: 'cog-outline', iconColor: '#1976D2' },
];

// roleKey is the roles_t role whose invite code the card shows -- Member for customers
// (redeemed on JoinSupermart). The Seller invite (roleKey 'vendor', redeemed on Become a
// Seller's registration form) is commented out below: it's no longer a body card, only the
// customer one is, now surfaced as the share icon in the header (ModeHeader's onShare) instead
// (2026-10-01, client). Re-enable by uncommenting the entry if sellers need their own invite UI
// again.
const INVITES = [
  {
    roleKey: 'member',
    label: 'User',
    title: 'User Invitation',
    sub: 'Customers enter this code to join your store and shop from all your sellers.',
    icon: 'account-plus-outline',
    shareMessage: (name, code) =>
      // The join link (lib/share.js martInviteUrl, 2026-10-30) opens Kwik Kart on Join Super
      // Mart with the code filled in, or the Play Store when it isn't installed. The typed code
      // stays for iPhones and for anyone the link doesn't reach.
      `Join *${name}* on Kwik Kart and shop from all our stores.\n\n` +
      `Tap to join:\n${martInviteUrl(code)}\n\n` +
      `Already have Kwik Kart? Open it → Join Store → enter join code *${code}*`,
  },
  // {
  //   roleKey: 'vendor',
  //   label: 'Seller',
  //   title: 'Seller Invitation',
  //   sub: 'Sellers enter this code to join your Super Mart as a seller and list their products.',
  //   icon: 'store-plus-outline',
  //   shareMessage: (name, code) =>
  //     `Sell on *${name}* with Super Mart.\n\n` +
  //     `Open the Super Mart app → tap ＋ → Become a Seller → Register → enter seller code *${code}*`,
  // },
];

// Loading placeholder laid out like the page below (store card, 2x2 summary, 3 metrics, quick
// actions in two columns, recent requests) and reusing its container styles, so nothing jumps
// when the summary lands. Heights match the rendered cards.
function AdminHomeSkeleton() {
  return (
    <View style={styles.scrollContent}>
      <Skeleton width="100%" height={100} radius={16} style={styles.skelShop} />
      <View style={styles.summaryGrid}>
        {SUMMARY_STATS_META.map((m) => (
          <Skeleton key={m.id} width={(width - 42) / 2} height={60} radius={14} />
        ))}
      </View>
      <View style={styles.triGrid}>
        {TRI_METRICS_META.map((m) => (
          <Skeleton key={m.id} height={96} radius={12} style={styles.skelFlex} />
        ))}
      </View>
      <View style={styles.sectionHeaderRow}>
        <Skeleton width={110} height={18} />
        <Skeleton width={100} height={14} />
      </View>
      <View style={styles.actionsGrid}>
        {QUICK_ACTIONS.map((a) => (
          <Skeleton key={a.id} width="48%" height={46} radius={12} style={styles.skelPill} />
        ))}
      </View>
      <View style={[styles.sectionHeaderRow, styles.skelRequestsHeader]}>
        <Skeleton width={170} height={18} />
        <Skeleton width={60} height={14} />
      </View>
      <View style={styles.requestsList}>
        {[0, 1].map((i) => (
          <Skeleton key={i} width="100%" height={72} radius={12} />
        ))}
      </View>
    </View>
  );
}

export default function AdminStatsActionsScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const orgId = route.params?.orgId;

  const [summary, setSummary] = useState(null);
  const [org, setOrg] = useState(null);
  const [isVendor, setIsVendor] = useState(false);
  // Shop-status card ON/OFF: organizations_t has no open/closed column, but the org's creator
  // is auto-registered as a vendor of their own org (CreateYourStore.jsx) and vendors_t.status
  // already has one (1 open, 2 closed) with a real write endpoint -- the same field and PUT
  // /vendors/:id/status VendorDetailsScreen's own Open/Closed pill uses. So this card controls
  // that record instead of a local-only flag (2026-10-01 fix -- it used to default to "open"
  // and never read or write anything, so it kept showing on after the vendor closed elsewhere).
  // The hours line reads the same record's open_time/close_time (set in CreateYourStore).
  const [vendor, setVendor] = useState(null);
  // True once myVendor has answered (either way) -- the popup effect below waits for it.
  const [vendorChecked, setVendorChecked] = useState(false);
  // Switching OFF asks when the store opens again (2026-11-30, StoreCloseSheet); ON reopens now.
  const store = useStoreSwitch(vendor, setVendor);
  const isOpen = store.isOpen;
  // Super Mart invitations: one role-locked invite code (role_invites_t) per INVITES entry —
  // the Member role's code for customers, the Vendor role's code for sellers. They're the same
  // codes the Utsav admin's Roles & Permissions screen hands out, and the backend refuses
  // either on the other's join path. Keyed by role_key; a code of undefined = loading,
  // null = not minted yet.
  const [inviteRoles, setInviteRoles] = useState({});
  const [codes, setCodes] = useState({});
  const [generating, setGenerating] = useState(null);
  const [shareSheet, setShareSheet] = useState(null); // { invite, code } while the share sheet is open
  const [subStatus, setSubStatus] = useState(null); // GET /ecommerce/subscriptions/status
  const [sharingPdf, setSharingPdf] = useState(false);
  // "Share your QR PDF" reminder popup, days 1/3/5/7 of this admin's first week with this store
  // (qrShareReminder.js). True while it is open.
  const [qrReminder, setQrReminder] = useState(false);
  // One-time "add products on the web" popup (sellerWeb.js), and its button's spinner.
  const [webPrompt, setWebPrompt] = useState(false);
  const [openingWeb, setOpeningWeb] = useState(false);
  const userId = useSelector((s) => s.auth.user?.id);
  const insets = useSafeAreaInsets();
  // Store owner vs store staff (2026-11-02). The route guard has already loaded this. Staff get
  // only the tiles/counters/cards of modules their role can view; owner-only bits (shop card
  // controls, subscription, store location, Staff & Access) stay the owner's.
  const access = useStoreAccess(orgId);
  const { isAdmin, can, canView, roleName, refresh: refreshAccess } = access;
  const canShareInvite = can('invites', 'share_customer_code');
  // Fashion Contest tile: Clothing store verticals only.
  const { enabled: isClothingStore } = useClothingStore(orgId);

  // useFocusEffect, not mount-only — coming back here after approving/adding a vendor elsewhere
  // (Vendors tab, VendorForm) should refresh the counters, same reasoning as the Vendors tab's
  // own load().
  const load = useCallback(() => {
    if (!orgId) return;
    // Staff: pick up any change the store admin made to their role since the last focus.
    if (!isAdmin) refreshAccess();
    // Free trial / plan state for the banner below (2026-10-14). On failure the banner just
    // stays hidden -- it's a prompt, not something the rest of the dashboard depends on.
    if (isAdmin) {
      ecommerceApi
        .getSubscriptionStatusFresh(orgId)
        .then((res) => setSubStatus(res.data))
        .catch(() => setSubStatus(null));
    }
    vendorsApi
      .summary(orgId)
      .then((res) => setSummary(res.data))
      .catch((e) => {
        // Staff: show nothing rather than zeros for counters they may not be allowed to see.
        setSummary(isAdmin ? {
          total_vendors: 0, total_products: 0, total_orders: 0, total_sales: 0,
          pending_approvals: 0, active_vendors: 0, customer_users: 0, recent_vendor_requests: [],
        } : {});
        showToast(e.message);
      });
    orgsApi
      .getOrg(orgId)
      .then((res) => setOrg(res.data.org || res.data))
      .catch(() => {});
    // The org's creator is auto-registered as a vendor too (CreateYourStore.jsx), so this is
    // usually true for whoever reaches this screen — but checked for real (ModeHeader's
    // Vendor Mode option, same identity check as EcommerceScreen's Sidebar gating) rather than
    // assumed. Scoped to THIS org (orgId), not just any org this login is a vendor of — an
    // org_admin of this org who is ALSO a vendor of a different org must not see Vendor Mode /
    // the shop card jump into that other org's dashboard (2026-09-30).
    vendorPortalApi
      .myVendor(orgId)
      .then((res) => {
        setIsVendor(res.data.vendor?.approval_status === 2);
        setVendor(res.data.vendor || null);
      })
      .catch(() => {
        setIsVendor(false);
        setVendor(null);
      })
      .finally(() => setVendorChecked(true));
    // Invite codes (role list) are the owner's; staff fetch the customer code on demand instead
    // (ensureMemberCode).
    if (!isAdmin) return;
    rolesApi
      .listRoles(orgId)
      .then((res) => {
        const roles = {};
        const found = {};
        INVITES.forEach(({ roleKey }) => {
          const role = (res.data.roles || []).find((r) => r.role_key === roleKey);
          roles[roleKey] = role || null;
          found[roleKey] = role?.invite_code || null;
        });
        setInviteRoles(roles);
        setCodes(found);
      })
      .catch(() => setCodes({}));
    // refreshAccess is a fresh closure each render; orgId/isAdmin are what decide a reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, isAdmin]);
  useFocusEffect(load);

  // Mints the code on first use; the backend returns the existing one if it's already there,
  // so a double tap can't create a second code.
  const generateCode = async (roleKey) => {
    const role = inviteRoles[roleKey];
    if (!role || generating) return;
    setGenerating(roleKey);
    try {
      const res = await rolesApi.generateInvite(orgId, role.id);
      setCodes((c) => ({ ...c, [roleKey]: res.data.code }));
    } catch (e) {
      showToast(e.message);
    } finally {
      setGenerating(null);
    }
  };

  const copyCode = (invite, code) => {
    try {
      // Required lazily: the package resolves its native module on import and throws if the
      // installed binary predates it, which as a top-level import would take down this whole
      // screen rather than just the Copy button.
      require('@react-native-clipboard/clipboard').default.setString(code);
      showToast(`${invite.label} code copied`);
    } catch (e) {
      showToast('Copy not available — use Share instead');
    }
  };

  // Two separate shares (2026-10-08, client): WhatsApp drops the text when a PDF is shared, so
  // the link + code message and the QR PDF can't travel together -- the sheet opened from the
  // header share icon offers each as its own clearly labelled option.
  const shareCode = async (invite, code) => {
    try {
      await Share.share({ message: invite.shareMessage(org?.org_name || 'our store', code) });
    } catch {
      // user dismissed the sheet — not an error
    }
  };

  // The poster's contents: THIS screen's store (org, loaded by GET /orgs/:orgId) and its own
  // Member code -- shared by Share QR PDF (header sheet + reminder) and Download QR PDF.
  const invitePdfArgs = (invite, code) => ({
    storeName: org?.org_name || 'Store',
    category: org?.about,
    logoUrl: org?.logo ? resolveImage(org.logo) : null,
    // This store's own poster background (its store type's upload), else the built-in one -- only
    // from this store's own record, never one still loaded for another store.
    backgroundUrl:
      org?.invite_bg_image && Number(org.id) === Number(orgId) ? resolveImage(org.invite_bg_image) : null,
    joinUrl: martInviteUrl(code),
    code,
    // Footer bar of the poster -- Kwik Kart's own contact details (client, 2026-10-29).
    phone: '+91- 9010 60 5251',
    email: 'hello@kwikkart.in',
    website: 'kwikkart.in',
    message: invite.shareMessage(org?.org_name || 'our store', code),
  });

  const shareQrPdf = async (invite, code) => {
    if (sharingPdf) return;
    setSharingPdf(true);
    try {
      // A PDF invitation (logo, name, QR of the join link, the code); the message rides along for
      // apps that keep it (Gmail etc.), WhatsApp drops it.
      await shareMartInvitePdf(invitePdfArgs(invite, code));
    } catch (e) {
      if (e?.message !== 'User did not share') showToast(e.message || 'Could not share invitation');
    } finally {
      setSharingPdf(false);
    }
  };

  const downloadQrPdf = async (invite, code) => {
    if (sharingPdf) return;
    setSharingPdf(true);
    try {
      const { saved } = await downloadMartInvitePdf(invitePdfArgs(invite, code));
      if (saved) showToast('QR code PDF saved to Downloads');
    } catch (e) {
      showToast(e.message || 'Could not download the QR code PDF');
    } finally {
      setSharingPdf(false);
    }
  };

  // This store's customer (Member) code, minting it first if the org hasn't generated one yet.
  // Null (with a toast) if it can't be had.
  const ensureMemberCode = async () => {
    if (codes.member) return codes.member;
    // Staff with Customer Invite > Share: the backend hands out (or mints) the store's code.
    if (!isAdmin) {
      try {
        const res = await staffApi.customerInvite(orgId);
        setCodes((c) => ({ ...c, member: res.data.code }));
        return res.data.code;
      } catch (e) {
        showToast(e.message);
        return null;
      }
    }
    const role = inviteRoles.member;
    if (!role) {
      showToast('Customer invite is not available right now');
      return null;
    }
    try {
      const res = await rolesApi.generateInvite(orgId, role.id);
      setCodes((c) => ({ ...c, member: res.data.code }));
      return res.data.code;
    } catch (e) {
      showToast(e.message);
      return null;
    }
  };

  // Shows the QR reminder when one is due -- once Home has its data (not over the skeleton), and
  // only for this store's org_admin, dated from THEIR membership of THIS store (GET /my/orgs
  // joined_at). claimDueReminder records the slot before it is shown, so re-focusing Home,
  // restarts and re-logins never repeat it. Re-checked on every focus, which is what lets a
  // day-3 reminder appear for an app left open since day 1.
  //
  // The "add products on the web" popup (sellerWeb.js, same days 1/3/5/7) goes first: on a due
  // day -- day 1 being right after creating the store -- that's the one shown, and the QR
  // reminder isn't claimed on that pass. It follows straight after instead (closeWebPrompt
  // below), or on the next focus if the admin went off to add a product in the app.
  // Needs this admin's own vendor record (the web handoff is minted for it), so it waits for that.
  // Waiting for vendorChecked also keeps the deps still while a pass is in flight: a vendorId
  // landing mid-pass used to re-run the effect after the pass had claimed (recorded as shown) a
  // popup but before it set it visible, so the popup was used up without ever appearing.
  const summaryLoaded = summary !== null;
  const vendorId = vendor?.id;
  // This admin's joined_at for this store, from the focus pass that showed the web popup -- so
  // closing that popup can bring the QR reminder up without another /my/orgs round trip.
  const joinedAtRef = useRef(null);
  useFocusEffect(
    useCallback(() => {
      if (!orgId || !userId || !summaryLoaded || !vendorChecked) return undefined;
      let alive = true;
      orgsApi
        .myOrgs()
        .then(async (res) => {
          const mine = (res.data?.orgs || []).find((o) => Number(o.id) === Number(orgId));
          // A superseded pass (deps changed while myOrgs was in flight) must not claim: claiming
          // records the popup as shown, and this pass would then never show it.
          if (!alive || !mine || mine.role_key !== 'org_admin') return;
          joinedAtRef.current = mine.joined_at;
          if (vendorId && (await claimWebPrompt({ userId, orgId, joinedAt: mine.joined_at }))) {
            if (alive) setWebPrompt(true);
            return;
          }
          if (!alive) return;
          const slot = await claimDueReminder({ userId, orgId, joinedAt: mine.joined_at });
          if (slot && alive) setQrReminder(true);
        })
        .catch(() => {});
      return () => {
        alive = false;
      };
    }, [orgId, userId, summaryLoaded, vendorChecked, vendorId]),
  );

  // Closes the web popup and, if a QR reminder is due, opens it once the web popup's zoom-out
  // (160ms) has finished, so the two never sit on screen together.
  const closeWebPrompt = async () => {
    setWebPrompt(false);
    const slot = await claimDueReminder({ userId, orgId, joinedAt: joinedAtRef.current });
    if (slot) setTimeout(() => setQrReminder(true), 250);
  };

  const openWeb = async () => {
    if (!vendorId) return;
    setOpeningWeb(true);
    try {
      await openSellerWeb(vendorId);
      // Waiting for them when they switch back from the browser.
      closeWebPrompt();
    } catch (e) {
      showToast(e.message || 'Could not open the web version');
    } finally {
      setOpeningWeb(false);
    }
  };

  // Reminder buttons: close the popup first (and let its zoom-out finish) so it doesn't sit
  // under the share sheet / PDF viewer.
  const fromReminder = (fn) => async () => {
    setQrReminder(false);
    await new Promise((r) => setTimeout(r, 200));
    const code = await ensureMemberCode();
    if (code) fn(INVITES.find((i) => i.roleKey === 'member'), code);
  };

  // Customer invite as a header share icon instead of a body card (2026-10-01, client) -- mints
  // the code first if this org hasn't generated one yet, same as the card's own "Generate" button
  // used to, then opens the share sheet directly. Passed to ModeHeader as onShare, admin mode only.
  const shareCustomerInvite = async () => {
    const invite = INVITES.find((i) => i.roleKey === 'member');
    const code = await ensureMemberCode();
    if (code) setShareSheet({ invite, code });
  };

  // Closes the sheet before opening the system share sheet so the two don't stack.
  const pickShare = (fn) => {
    const { invite, code } = shareSheet;
    setShareSheet(null);
    fn(invite, code);
  };

  // "Manage Vendors", "Manage Products", "View Orders" and the categories/banners tiles have a
  // screen to land on today; the rest (offers/reports/settings admin-wide, across all vendors)
  // don't exist yet, same "coming soon" fallback AdminDashboardScreen uses for its own ungated
  // tiles.
  const comingSoon = () => showToast(t('admin.comingSoon'));
  const ACTIONS = {
    // Sibling tab on this same StoreAdminTabNavigator, not a stack push — switches tabs
    // instead of stacking a duplicate Vendors screen on top of this one.
    // `filter` picks the Vendors tab's chip; 'all' resets it after a card below left it on
    // pending/active.
    'Manage Sellers': () => navigation.navigate('StoreAdminVendors', { orgId, filter: 'all' }),
    'Manage Products': () => navigation.navigate('ManageProducts', { orgId }),
    'Manage Categories': () => navigation.navigate('EcommerceCategories', { orgId }),
    // The list of every banner (with Active switches); adding/editing goes on from there.
    'Banners & Campaigns': () => navigation.navigate('ManageBanners', { orgId }),
    // Every vendor's orders across the org (GET /orgs/:id/ecommerce/orders), not any single
    // vendor's own queue — see EcommerceAdminOrdersScreen.
    'View Orders': () => navigation.navigate('EcommerceAdminOrders', { orgId }),
    'Delivery Boys': () => navigation.navigate('DeliveryBoys', { orgId }),
    'Staff & Access': () => navigation.navigate('StaffAccess', { orgId }),
    Notifications: () => navigation.navigate('StoreNotifications', { orgId }),
    'Fashion Contest': () => navigation.navigate('FashionContests', { orgId }),
  };
  const pressFor = (title) => ACTIONS[title] || comingSoon;
  // Each counter opens the list behind its own number (see vendorsModel.orgSummary for how each
  // is counted): pending/active are the Vendors tab's own chips, total_sales is the delivered
  // orders it sums, customer_users the distinct buyers across the org's orders.
  const STAT_PRESS = {
    total_vendors: pressFor('Manage Sellers'),
    total_products: pressFor('Manage Products'),
    total_orders: pressFor('View Orders'),
    total_sales: () => navigation.navigate('EcommerceAdminOrders', { orgId, status: 5 }),
    pending_approvals: () => navigation.navigate('StoreAdminVendors', { orgId, filter: 'pending' }),
    active_vendors: () => navigation.navigate('StoreAdminVendors', { orgId, filter: 'active' }),
    customer_users: () => navigation.navigate('EcommerceAdminCustomers', { orgId }),
  };

  if (summary === null) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
        <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
        <ModeHeader
          navigation={navigation}
          orgId={orgId}
          mode="admin"
          isOrgAdmin={isAdmin}
          isVendor={isVendor}
        />
        <AdminHomeSkeleton />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
      <ModeHeader
        navigation={navigation}
        orgId={orgId}
        mode="admin"
        isOrgAdmin={isAdmin}
        isVendor={isVendor}
        onShare={canShareInvite ? shareCustomerInvite : undefined}
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Shop Status Card — logo/name/city are real (GET /orgs/:id); the ON/OFF toggle and
            hours come from this admin's own vendor record (see isOpen's comment above). */}
        {/* Tapping the card opens this admin's own store as its vendor (client, 2026-09-29) —
            VendorHome to add products / see orders, or the approval-status / become-a-seller
            screen if they aren't an approved vendor yet. The location row still edits the org.
            Scoped to THIS org (orgId) — see openVendorDashboard's own comment (2026-09-30). */}
        {/* Store staff (2026-11-02): the same card, read-only -- the shop switch, store location
            and the owner's own seller dashboard are the store admin's. */}
        {!isAdmin ? (
          <View style={styles.shopCard}>
            <View style={styles.shopLogoBox}>
              {org?.logo ? (
                <Image source={{ uri: resolveImage(org.logo) }} style={styles.shopLogoImg} />
              ) : (
                <MaterialCommunityIcons name="storefront" size={28} color={ECOM.primary} />
              )}
            </View>
            <View style={styles.shopInfo}>
              <Text style={styles.shopName} numberOfLines={1}>
                {org?.org_name || 'Your Store'}
              </Text>
              <View style={styles.shopMetaLeft}>
                <MaterialCommunityIcons name="shield-account-outline" size={14} color={COLORS.textLight} />
                <Text style={styles.shopMetaText} numberOfLines={1}>
                  {roleName ? `Staff · ${roleName}` : 'Staff'}
                </Text>
              </View>
            </View>
          </View>
        ) : (
        <TouchableOpacity
          style={styles.shopCard}
          activeOpacity={0.85}
          onPress={() => openVendorDashboard(navigation, orgId)}
        >
          <View style={styles.shopLogoBox}>
            {org?.logo ? (
              <Image source={{ uri: resolveImage(org.logo) }} style={styles.shopLogoImg} />
            ) : (
              <MaterialCommunityIcons name="storefront" size={28} color={ECOM.primary} />
            )}
          </View>
          <View style={styles.shopInfo}>
            <View style={styles.shopRow}>
              <Text style={styles.shopName} numberOfLines={1}>
                {org?.org_name || 'Your Store'}
              </Text>
              <Icon name="chevron-forward" size={16} color={COLORS.textLight} />
            </View>

            <View style={styles.shopRow}>
              {/* Store location (2026-10-03): the delivery origin every vendor's radius is measured
                  from, so it opens the map and saves the pick straight onto the store. */}
              <TouchableOpacity
                style={styles.shopMetaLeft}
                activeOpacity={0.7}
                onPress={() =>
                  navigation.navigate('EcommerceMapSelection', {
                    storeOrgId: orgId,
                    initialCoordinates:
                      org?.latitude != null && org?.longitude != null
                        ? { latitude: Number(org.latitude), longitude: Number(org.longitude) }
                        : undefined,
                  })
                }
              >
                <Icon name="location-sharp" size={13} color={org?.latitude != null ? COLORS.textLight : '#C62828'} />
                <Text
                  style={[styles.shopMetaText, org?.latitude == null && { color: '#C62828', fontWeight: '700' }]}
                  numberOfLines={1}
                >
                  {org?.latitude != null ? org?.city || 'Store location set' : 'Set store location'}
                </Text>
                <Icon name="chevron-forward" size={13} color="#C6C6C6" />
              </TouchableOpacity>
              <Switch
                value={isOpen}
                onValueChange={store.setOpen}
                disabled={!vendor}
                trackColor={{ false: '#D9D9D9', true: COLORS.accentGreen }}
                thumbColor="#FFFFFF"
              />
            </View>

            {/* Inactive (2026-11-30): when it opens again -- what customers are told -- and a
                way to change that time without reopening. */}
            {!isOpen ? (
              <TouchableOpacity style={styles.closedRow} activeOpacity={0.7} onPress={store.editReopen}>
                <Icon name="moon-outline" size={13} color="#C62828" />
                <Text style={styles.closedText} numberOfLines={2}>
                  {sellerClosedLine(vendor?.reopen_at)}
                </Text>
                <Text style={styles.closedChange}>Change</Text>
              </TouchableOpacity>
            ) : null}

            {/* Real store timings only (client, 2026-10-08) -- hidden when they aren't set,
                instead of the old static 7 AM - 10 PM with a "coming soon" tap. */}
            {vendor?.open_time && vendor?.close_time ? (
              <View style={styles.shopMetaLeft}>
                <Icon name="time-outline" size={13} color={COLORS.textLight} />
                <Text style={styles.shopMetaText}>
                  Open: {fmtTime(vendor.open_time)} - {fmtTime(vendor.close_time)}
                </Text>
              </View>
            ) : null}
          </View>
        </TouchableOpacity>
        )}

        {/* Free trial / plan state (2026-10-14): trial days left, trial ended (store hidden from
            customers), or the active plan -- from GET /ecommerce/subscriptions/status. Owner only. */}
        {isAdmin ? (
          <SubscriptionStatusCard
            status={subStatus}
            onPress={() => navigation.navigate('SubscriptionPlans', { orgId })}
          />
        ) : null}

        {/* 2x2 Top Summary Grid. For staff the summary only carries the counters of modules
            their role can view (vendorsCtrl.summary), so the rest are simply left out. */}
        <View style={styles.summaryGrid}>
          {SUMMARY_STATS_META.filter((item) => summary[item.key] !== undefined).map((item) => (
            <TouchableOpacity
              key={item.id}
              style={[styles.summaryCard, { backgroundColor: item.bg }]}
              activeOpacity={0.8}
              onPress={STAT_PRESS[item.key]}
            >
              <View style={styles.summaryContentRow}>
                <View style={styles.summaryIconWrap}>
                  <MaterialCommunityIcons
                    name={item.icon}
                    size={24}
                    color={item.iconColor}
                  />
                </View>
                <View style={styles.summaryTextWrap}>
                  <Text style={styles.summaryValue}>
                    {item.key === 'total_sales' ? formatSales(summary[item.key]) : formatCount(summary[item.key])}
                  </Text>
                  <Text style={styles.summaryLabel}>{item.label}</Text>
                </View>
                <Icon name="chevron-forward" size={16} color="#B0B0B0" />
              </View>
            </TouchableOpacity>
          ))}
        </View>

        {/* 3 Metrics Cards */}
        <View style={styles.triGrid}>
          {TRI_METRICS_META.filter((item) => summary[item.key] !== undefined).map((item) => (
            <TouchableOpacity
              key={item.id}
              style={[styles.triCard, { borderColor: item.borderColor }]}
              activeOpacity={0.8}
              onPress={STAT_PRESS[item.key]}
            >
              <MaterialCommunityIcons
                name={item.icon}
                size={24}
                color={item.iconColor}
              />
              <Text style={styles.triLabel}>{item.label}</Text>
              <View style={styles.triBottom}>
                <Text style={styles.triValue}>{formatCount(summary[item.key])}</Text>
                <Icon name="chevron-forward" size={14} color="#9E9E9E" />
              </View>
            </TouchableOpacity>
          ))}
        </View>

        {/* Quick Actions Header */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionHeading}>Quick Actions</Text>
          {/* "Manage Platform" link hidden (2026-11-07) -- it only showed a coming-soon toast.
          <TouchableOpacity style={styles.sectionLinkRow} activeOpacity={0.7} onPress={comingSoon}>
            <Text style={styles.sectionLink}>Manage Platform</Text>
            <Icon name="chevron-forward" size={14} color={COLORS.accentGreen} />
          </TouchableOpacity>
          */}
        </View>

        {/* Action Buttons -- one flexWrap grid, 2 per row (see QUICK_ACTIONS' own comment). */}
        <View style={styles.actionsGrid}>
          {QUICK_ACTIONS.filter((a) => (!a.clothingOnly || isClothingStore) && (a.module === 'admin' ? isAdmin : canView(a.module))).map((action) => (
            <TouchableOpacity
              key={action.id}
              style={styles.actionPillButton}
              activeOpacity={0.8}
              onPress={pressFor(action.title)}
            >
              <MaterialCommunityIcons
                name={action.icon}
                size={20}
                color={action.iconColor}
                style={styles.actionIcon}
              />
              <Text style={styles.actionPillText} numberOfLines={1}>
                {action.title}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Super Mart Invitations card section commented out (2026-10-01, client) -- the
            customer invite moved to the header's share icon (shareCustomerInvite, passed to
            ModeHeader as onShare above); the seller invite's INVITES entry is commented out too
            (see there). generateCode/copyCode/shareCode/invitesHeading/joinCard-family styles
            are kept, only unused by shareCustomerInvite's own generate-then-share path for now --
            uncomment this block (and the INVITES entry) to bring the cards back.
        {INVITES.some((inv) => codes[inv.roleKey] || inviteRoles[inv.roleKey]) ? (
          <Text style={[styles.sectionHeading, styles.invitesHeading]}>Store Invitations</Text>
        ) : null}
        {INVITES.map((invite) => {
          const code = codes[invite.roleKey];
          if (!code && !inviteRoles[invite.roleKey]) return null;
          const busy = generating === invite.roleKey;
          return (
            <View key={invite.roleKey} style={styles.joinCard}>
              <View style={styles.joinHeader}>
                <View style={styles.joinIconWrap}>
                  <MaterialCommunityIcons name={invite.icon} size={22} color={COLORS.accentGreen} />
                </View>
                <View style={styles.joinHeaderText}>
                  <Text style={styles.joinTitle}>{invite.title}</Text>
                  <Text style={styles.joinSub}>{invite.sub}</Text>
                </View>
              </View>

              {code ? (
                <>
                  <View style={styles.joinCodeBox}>
                    <Text style={styles.joinCodeText} selectable>
                      {code}
                    </Text>
                  </View>
                  <View style={styles.joinBtnRow}>
                    <TouchableOpacity
                      style={[styles.joinBtn, styles.joinBtnOutline]}
                      activeOpacity={0.8}
                      onPress={() => copyCode(invite, code)}
                    >
                      <Icon name="copy-outline" size={16} color={COLORS.accentGreen} />
                      <Text style={[styles.joinBtnText, styles.joinBtnTextOutline]}>Copy Code</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.joinBtn}
                      activeOpacity={0.85}
                      onPress={() => shareCode(invite, code)}
                    >
                      <Icon name="share-social-outline" size={16} color="#FFFFFF" />
                      <Text style={styles.joinBtnText}>Share Code</Text>
                    </TouchableOpacity>
                  </View>
                </>
              ) : (
                <TouchableOpacity
                  style={[styles.joinBtn, busy && styles.dim]}
                  activeOpacity={0.85}
                  onPress={() => generateCode(invite.roleKey)}
                  disabled={!!generating}
                >
                  {busy ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <>
                      <MaterialCommunityIcons name="key-plus" size={16} color="#FFFFFF" />
                      <Text style={styles.joinBtnText}>Generate {invite.label} Code</Text>
                    </>
                  )}
                </TouchableOpacity>
              )}
            </View>
          );
        })}
        */}

        {/* Recent Vendor Requests -- only when the summary carries them (Sellers > View). */}
        {summary.recent_vendor_requests ? (
        <>
        <View style={[styles.sectionHeaderRow, { marginTop: 14 }]}>
          <Text style={styles.sectionHeading}>Recent Seller Requests</Text>
          <TouchableOpacity
            style={styles.sectionLinkRow}
            activeOpacity={0.7}
            onPress={pressFor('Manage Sellers')}
          >
            <Text style={styles.sectionLink}>View All</Text>
            <Icon name="chevron-forward" size={14} color={COLORS.accentGreen} />
          </TouchableOpacity>
        </View>

        {summary.recent_vendor_requests.length === 0 ? (
          <Text style={styles.emptyRequests}>No pending seller requests</Text>
        ) : (
          <View style={styles.requestsList}>
            {summary.recent_vendor_requests.map((req) => (
              <TouchableOpacity
                key={req.id}
                style={styles.requestCard}
                activeOpacity={0.85}
                onPress={() => navigation.navigate('EcommerceVendorDetail', { vendor: req, orgId })}
              >
                {req.image_url ? (
                  <View style={styles.reqLogoCircle}>
                    <Image source={{ uri: req.image_url }} style={styles.reqLogo} />
                  </View>
                ) : (
                  <View style={[styles.reqLogoCircle, styles.reqLogoFallback]}>
                    <Icon name="storefront-outline" size={18} color={COLORS.accentGreen} />
                  </View>
                )}

                <View style={styles.reqContent}>
                  <View style={styles.reqTopRow}>
                    <Text style={styles.reqName}>{req.business_name}</Text>
                    <View style={styles.pendingBadge}>
                      <Text style={styles.pendingBadgeText}>Pending</Text>
                    </View>
                  </View>

                  <View style={styles.reqMetaRow}>
                    {!!req.category && <Text style={styles.reqSub}>{req.category}</Text>}
                    {!!req.category && !!req.city && <Text style={styles.reqDot}>|</Text>}
                    {!!req.city && <Text style={styles.reqSub}>{req.city}</Text>}
                  </View>

                  <Text style={styles.reqDate}>{format(new Date(req.i_ts), 'dd MMM yyyy, h:mm a')}</Text>
                </View>

                <Icon name="chevron-forward" size={18} color="#B0B0B0" />
              </TouchableOpacity>
            ))}
          </View>
        )}
        </>
        ) : null}
      </ScrollView>

      {/* QR share reminder (days 1/3/5/7 of the admin's first week -- see the focus effect
          above). Centred, zooms in/out; Maybe Later, ✕, the backdrop and Back just close it. */}
      <QrReminderPopup
        visible={qrReminder}
        onClose={() => setQrReminder(false)}
        onDownload={fromReminder(downloadQrPdf)}
        onShare={fromReminder(shareQrPdf)}
      />

      {/* Days 1/3/5/7 of the admin's first week with the store (see the focus effect above);
          Maybe Later / ✕ / Open Web hand straight on to the QR reminder if one is due. */}
      <SellerWebPopup
        visible={webPrompt}
        opening={openingWeb}
        onClose={closeWebPrompt}
        onOpenWeb={openWeb}
        onAddInApp={() => {
          setWebPrompt(false);
          navigation.navigate('ProductFormAdmin', { orgId });
        }}
      />

      <StoreCloseSheet {...store.sheetProps} color={COLORS.accentGreen} />

      <Modal
        visible={!!shareSheet}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setShareSheet(null)}
      >
        <Pressable style={styles.sheetBackdrop} onPress={() => setShareSheet(null)} />
        <View style={[styles.sheet, { paddingBottom: 18 + insets.bottom }]}>
          <View style={styles.sheetHandle} />
          <Text style={styles.sheetTitle}>Invite customers</Text>
          <Text style={styles.sheetSub}>
            Join code <Text style={styles.sheetCode}>{shareSheet?.code}</Text>
          </Text>

          <TouchableOpacity style={styles.sheetOption} activeOpacity={0.8} onPress={() => pickShare(shareCode)}>
            <View style={styles.joinIconWrap}>
              <Icon name="link-outline" size={22} color={COLORS.accentGreen} />
            </View>
            <View style={styles.joinHeaderText}>
              <Text style={styles.joinTitle}>Share invite link</Text>
              <Text style={styles.joinSub}>Sends a message with the join link and code</Text>
            </View>
            <Icon name="chevron-forward" size={18} color="#B0B0B0" />
          </TouchableOpacity>

          <TouchableOpacity style={styles.sheetOption} activeOpacity={0.8} onPress={() => pickShare(shareQrPdf)}>
            <View style={styles.joinIconWrap}>
              <MaterialCommunityIcons name="qrcode" size={22} color={COLORS.accentGreen} />
            </View>
            <View style={styles.joinHeaderText}>
              <Text style={styles.joinTitle}>Share QR code PDF</Text>
              <Text style={styles.joinSub}>Sends a printable invitation customers can scan to join</Text>
            </View>
            <Icon name="chevron-forward" size={18} color="#B0B0B0" />
          </TouchableOpacity>
        </View>
      </Modal>

      {sharingPdf ? (
        <View style={styles.pdfBusy} pointerEvents="none">
          <ActivityIndicator color="#FFFFFF" />
          <Text style={styles.pdfBusyText}>Preparing QR code PDF…</Text>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 24,
  },

  // Skeleton
  skelShop: { marginBottom: 14 },
  skelFlex: { flex: 1 },
  skelPill: { marginBottom: 10 },
  skelRequestsHeader: { marginTop: 14 },

  // Shop Status Card
  shopCard: {
    flexDirection: 'row',
    backgroundColor: COLORS.cardBg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#DCF3E4',
    padding: 12,
    marginBottom: 14,
  },
  shopLogoBox: {
    width: 56,
    height: 56,
    borderRadius: 12,
    backgroundColor: '#EAF8EE',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginRight: 12,
  },
  shopLogoImg: { width: '100%', height: '100%' },
  shopInfo: { flex: 1, justifyContent: 'space-between', gap: 6 },
  shopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  shopName: { flex: 1, fontSize: 15, fontWeight: '800', color: COLORS.textDark, marginRight: 6 },
  shopMetaLeft: { flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1 },
  shopMetaText: { fontSize: 12, color: COLORS.textLight, flexShrink: 1 },
  closedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FDECEA',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  closedText: { flex: 1, fontSize: 12, fontWeight: '600', color: '#C62828' },
  closedChange: { fontSize: 12, fontWeight: '700', color: COLORS.accentGreen },

  // 2x2 Summary Grid
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  summaryCard: {
    width: (width - 42) / 2,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  summaryContentRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  summaryIconWrap: {
    marginRight: 8,
  },
  summaryTextWrap: {
    flex: 1,
  },
  summaryValue: {
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.textDark,
  },
  summaryLabel: {
    fontSize: 10,
    color: COLORS.textLight,
    marginTop: 2,
  },

  // 3-Metrics
  triGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 16,
  },
  triCard: {
    flex: 1,
    backgroundColor: COLORS.cardBg,
    borderRadius: 12,
    borderWidth: 1.2,
    padding: 10,
    minHeight: 96,
    justifyContent: 'space-between',
  },
  triLabel: {
    fontSize: 10,
    color: COLORS.textDark,
    fontWeight: '500',
    marginTop: 4,
    lineHeight: 13,
  },
  triBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  triValue: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.textDark,
  },

  // Section Headers
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: 'bold',
    color: COLORS.textDark,
  },
  sectionLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sectionLink: {
    fontSize: 12,
    color: COLORS.accentGreen,
    fontWeight: '600',
    marginRight: 2,
  },

  // Action Pills
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 10,
    // 2026-11-07: was columnGap 10 + width 48%, which left the right column short of the cards
    // above and, on narrow screens / large display size, wrapped one per row. Two 48.5% columns
    // pushed to the edges always fit and line up with the stat cards; an odd last one stays left.
    justifyContent: 'space-between',
  },
  actionPillButton: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '48.5%',
    backgroundColor: COLORS.cardBg,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
  },
  actionIcon: {
    marginRight: 8,
  },
  actionPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textDark,
    flex: 1,
  },

  // Join Code card — same card chrome as the shop card (white, green hairline, radius 16).
  joinCard: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#DCF3E4',
    padding: 14,
    marginTop: 4,
    marginBottom: 10,
  },
  invitesHeading: { marginTop: 10, marginBottom: 8 },
  joinHeader: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12 },
  joinIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#EAF8EE',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  joinHeaderText: { flex: 1 },
  joinTitle: { fontSize: 15, fontWeight: 'bold', color: COLORS.textDark },
  joinSub: { fontSize: 11, color: COLORS.textLight, marginTop: 2, lineHeight: 15 },
  joinCodeBox: {
    borderWidth: 1.2,
    borderStyle: 'dashed',
    borderColor: COLORS.accentGreen,
    backgroundColor: '#F4FBF6',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: 12,
  },
  joinCodeText: { fontSize: 22, fontWeight: '800', letterSpacing: 4, color: COLORS.textDark },
  joinBtnRow: { flexDirection: 'row', gap: 10 },
  joinBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    borderRadius: 12,
    backgroundColor: COLORS.accentGreen,
  },
  joinBtnOutline: {
    backgroundColor: COLORS.cardBg,
    borderWidth: 1,
    borderColor: COLORS.accentGreen,
  },
  joinBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  joinBtnTextOutline: { color: COLORS.accentGreen },
  dim: { opacity: 0.7 },

  // Header share sheet: invite link vs QR code PDF.
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    backgroundColor: COLORS.cardBg,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D9D9D9',
    marginBottom: 14,
  },
  sheetTitle: { fontSize: 17, fontWeight: 'bold', color: COLORS.textDark },
  sheetSub: { fontSize: 13, color: COLORS.textLight, marginTop: 4, marginBottom: 14 },
  sheetCode: { fontWeight: '800', color: COLORS.accentGreen, letterSpacing: 1 },
  sheetOption: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
  },
  pdfBusy: {
    position: 'absolute',
    alignSelf: 'center',
    bottom: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(0,0,0,0.75)',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  pdfBusyText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },

  // Recent Requests
  requestsList: {
    gap: 10,
  },
  requestCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.cardBg,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  reqLogoCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: COLORS.accentGreen,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  reqLogo: {
    width: '100%',
    height: '100%',
  },
  reqLogoFallback: {
    backgroundColor: '#EAF8EE',
  },
  emptyRequests: {
    fontSize: 12,
    color: COLORS.textLight,
    textAlign: 'center',
    paddingVertical: 20,
  },
  reqContent: {
    flex: 1,
  },
  reqTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  reqName: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.textDark,
  },
  pendingBadge: {
    backgroundColor: COLORS.pendingBadgeBg,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  pendingBadgeText: {
    fontSize: 9,
    color: COLORS.pendingBadgeText,
    fontWeight: '600',
  },
  reqMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 3,
  },
  reqSub: {
    fontSize: 11,
    color: COLORS.textLight,
  },
  reqDot: {
    marginHorizontal: 5,
    color: '#D0D0D0',
    fontSize: 10,
  },
  reqDate: {
    fontSize: 10,
    color: COLORS.textLight,
  },
});