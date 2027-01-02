import React, { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { NavigationContainer, createNavigationContainerRef } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useDispatch, useSelector } from "react-redux";
import * as orgsApi from "../api/endpoints/orgs";
import * as vendorPortalApi from "../api/endpoints/vendorPortal";
import * as exhibitionsApi from "../api/endpoints/exhibitions";
import { setActiveOrg, clearActiveOrg, clearJustCreatedStore } from "../store/slices/authSlice";
import { fetchAccess } from "../store/slices/accessSlice";
import { resolveOrgLanding } from "../features/ecommerce/orgLanding";
import { SHOW_SELLER_ADMIN_VIEW, SHOW_DISCOVERY_HOME } from "../features/ecommerce/featureFlags";
import DiscoveryHomeScreen from "../features/discover/screens/DiscoveryHomeScreen";
import VisitorHomeScreen from "../features/dress2impress/VisitorHomeScreen";
import D2IContestScreen from "../features/dress2impress/D2IContestScreen";
import D2ITryOnScreen from "../features/dress2impress/D2ITryOnScreen";
import D2ISavedScreen from "../features/dress2impress/D2ISavedScreen";
import D2IPerformanceScreen from "../features/dress2impress/D2IPerformanceScreen";
import D2IScoreboardsScreen from "../features/dress2impress/D2IScoreboardsScreen";
import D2ISuccessScreen from "../features/dress2impress/D2ISuccessScreen";
import D2IRecommendScreen from "../features/dress2impress/D2IRecommendScreen";
import D2IThankYouScreen from "../features/dress2impress/D2IThankYouScreen";
import DiscoverExhibitionsScreen from "../features/discover/screens/DiscoverExhibitionsScreen";
import DiscoverExhibitionDetailScreen from "../features/discover/screens/DiscoverExhibitionDetailScreen";
import DiscoverContestsScreen from "../features/discover/screens/DiscoverContestsScreen";
import DiscoverContestDetailScreen from "../features/discover/screens/DiscoverContestDetailScreen";
import MyRequestsScreen from "../features/discover/screens/MyRequestsScreen";
import DiscoverStoreDetailScreen from "../features/discover/screens/DiscoverStoreDetailScreen";
import { MART_ORG_TYPE } from "../config/config";
import { initPush, setNotificationTapHandler } from "../lib/push";
import { isRoutableTap, openTap, storeOfTap } from "./notificationTap";
import ChatFab from "./ChatFab";
import { subscribeToInviteLinks, clearStoredInvite, parseFContestCode } from "../lib/deepLink";
import { resolveStoreInvite, openExhibitionInvite } from "../lib/inviteResolve";
import ExhibitionContestPickerScreen from "../features/ecommerce/screens/user/exhibition/ExhibitionContestPickerScreen";
import ContestVoteSuccessScreen from "../features/ecommerce/screens/user/ContestVoteSuccessScreen";
// Boot / auth
import SplashScreen from "../features/ecommerce/screens/user/Splashscreen";
import LoginScreen from "../features/ecommerce/screens/user/Login";
import OtpVerifyScreen from "../features/auth/screens/OtpVerifyScreen";
import CompleteProfileScreen from "../features/ecommerce/screens/user/CompleteProfileScreen";

// Store (shopper)
import StoreUserTabNavigator from "./StoreUserTabNavigator";
import { primeFashionFlag } from "../features/ecommerce/fashionStore";
import SidebarScreen from "./SidebarScreen";
import BulkOrdersScreen from "../features/ecommerce/screens/user/BulkOrdersScreen";
import SearchScreen from "../features/ecommerce/screens/user/SearchScreen";
import CategoryProductsScreen from "../features/ecommerce/screens/user/CategoryProductsScreen";
import ProductDetailScreen from "../features/ecommerce/screens/user/ProductDetailScreen";
import VirtualTryOnScreen from "../features/ecommerce/screens/user/VirtualTryOnScreen";
import UserFashionContestsScreen from "../features/ecommerce/screens/user/FashionContestsScreen";
import UserFashionContestDetailScreen from "../features/ecommerce/screens/user/FashionContestDetailScreen";
import ContestParticipateScreen from "../features/ecommerce/screens/user/ContestParticipateScreen";
import ContestProductsScreen from "../features/ecommerce/screens/user/ContestProductsScreen";
import ContestTryOnScreen from "../features/ecommerce/screens/user/ContestTryOnScreen";
import ContestLeaderboardScreen from "../features/ecommerce/screens/user/ContestLeaderboardScreen";
import ContestVoteScreen from "../features/ecommerce/screens/user/ContestVoteScreen";
import ContestResultScreen from "../features/ecommerce/screens/user/ContestResultScreen";
import ContestSubmitScreen from "../features/ecommerce/screens/user/ContestSubmitScreen";
import ContestScoreboardScreen from "../features/ecommerce/screens/user/ContestScoreboardScreen";
import ContestOutfitPhotosScreen from "../features/ecommerce/screens/user/ContestOutfitPhotosScreen";
import ContestOutfitTryOnScreen from "../features/ecommerce/screens/user/ContestOutfitTryOnScreen";
import VendorContestsScreen from "../features/ecommerce/screens/vendor/VendorContestsScreen";
import VendorContestDashboardScreen from "../features/ecommerce/screens/vendor/VendorContestDashboardScreen";
import ContestDashboardScreen from "../features/ecommerce/screens/admin/ContestDashboardScreen";
import VirtualTryOnPreviewScreen from "../features/ecommerce/screens/user/VirtualTryOnPreviewScreen";
import VirtualTryOnPlansScreen from "../features/ecommerce/screens/user/VirtualTryOnPlansScreen";
import CheckoutScreen from "../features/ecommerce/screens/user/CheckoutScreen";
import TryAtHomeCartScreen from "../features/ecommerce/screens/user/TryAtHomeCartScreen";
import TryBuyRequestsScreen from "../features/ecommerce/screens/user/TryBuyRequestsScreen";
import SharedTryBuyJoinScreen from "../features/ecommerce/screens/user/SharedTryBuyJoinScreen";
import SharedTryBuyStoreScreen from "../features/ecommerce/screens/user/SharedTryBuyStoreScreen";
import SharedTryBuyCartScreen from "../features/ecommerce/screens/user/SharedTryBuyCartScreen";
import YourOrdersScreen from "../features/ecommerce/screens/user/YourOrdersScreen";
import OrderDetailsScreen from "../features/ecommerce/screens/user/OrderDetailsScreen";
import WalletScreen from "../features/ecommerce/screens/user/WalletScreen";
import AddressListScreen from "../features/ecommerce/screens/user/AddressListScreen";
import AddressFormScreen from "../features/ecommerce/screens/user/AddressFormScreen";
import EcommerceMapSelectionScreen from "../features/ecommerce/screens/user/MapSelectionScreen";
import WishlistScreen from "../features/ecommerce/screens/user/Wishlist";
import MyChatsScreen from "../features/ecommerce/screens/user/MyChatsScreen";
import ChatThreadScreen from "../features/ecommerce/screens/user/ChatThreadScreen";
import HelpSupportScreen from "../features/support/screens/HelpSupportScreen";
import HelpOrdersScreen from "../features/support/screens/HelpOrdersScreen";
import HelpExhibitionsScreen from "../features/support/screens/HelpExhibitionsScreen";
import StaffChatsScreen from "../features/support/screens/StaffChatsScreen";

// Mart membership (join / switch / create)
import MartHomeScreen from "../features/ecommerce/screens/user/JoinSupermart";
import MyMartsScreen from "../features/ecommerce/screens/user/SwitchOrganization";
import JoinMartScreen from "../features/ecommerce/screens/user/JoinMartScreen";
import MartProfileScreen from "../features/ecommerce/screens/user/UserProfile";
import MartEditProfileScreen from "../features/ecommerce/screens/user/EditProfileScreen";
import CreateYourStoreScreen from "../features/ecommerce/screens/user/CreateYourStore";
import CreateExhibitionScreen from "../features/ecommerce/screens/user/exhibition/CreateExhibitionScreen";
import JoinExhibitionScreen from "../features/ecommerce/screens/user/exhibition/JoinExhibitionScreen";
import ExhibitionHomeScreen from "../features/ecommerce/screens/user/exhibition/ExhibitionHomeScreen";
import ExhibitionStallScreen from "../features/ecommerce/screens/user/exhibition/ExhibitionStallScreen";
import MyExhibitionsScreen from "../features/ecommerce/screens/user/exhibition/MyExhibitionsScreen";
import ExhibitionAddStallScreen from "../features/ecommerce/screens/user/exhibition/ExhibitionAddStallScreen";
import ExhibitionProductScreen from "../features/ecommerce/screens/user/exhibition/ExhibitionProductScreen";
import SuccessfullyJoinedScreen from "../features/ecommerce/screens/user/SuccessFullyJoined";
import ScanCodeScreen from "../features/onboarding/screens/ScanCodeScreen";
import OrgSearchScreen from "../features/orgs/screens/OrgSearchScreen";
import OrgDetailsScreen from "../features/orgs/screens/OrgDetailsScreen";

// Account / identity
import ProfileScreen from "../features/profile/screens/ProfileScreen";
import MyIdentityScreen from "../features/kyc/screens/MyIdentityScreen";
import KycBasicDetailsScreen from "../features/kyc/screens/KycBasicDetailsScreen";
import KycIdentityScreen from "../features/kyc/screens/KycIdentityScreen";
import KycReviewScreen from "../features/kyc/screens/KycReviewScreen";
import KycSubmittedScreen from "../features/kyc/screens/KycSubmittedScreen";

// Seller (vendor) module — registration plus the full seller dashboard.
import BecomeAVendorScreen from "../features/ecommerce/screens/vendor/BecomeAVendor";
import VendorRegistrationFormScreen from "../features/ecommerce/screens/vendor/VendorRegistrationForm";
import VendorApprovalStatusScreen from "../features/ecommerce/screens/vendor/VendorApprovalStatus";
import VendorHomeScreen from "../features/ecommerce/screens/vendor/VendorHomeScreen";
import VendorOrdersScreen from "../features/ecommerce/screens/vendor/VendorOrdersScreen";
import VendorOrderTrackingScreen from "../features/ecommerce/screens/vendor/VendorOrderTrackingScreen";
import VendorDetailsScreen from "../features/ecommerce/screens/vendor/VendorDetailsScreen";
import VendorProfileScreen from "../features/ecommerce/screens/vendor/VendorProfileScreen";
import VendorTryBuySlotsScreen from "../features/ecommerce/screens/vendor/VendorTryBuySlotsScreen";
import VendorTryBuyRequestsScreen from "../features/ecommerce/screens/vendor/VendorTryBuyRequestsScreen";
import VendorDeliverySlotsScreen from "../features/ecommerce/screens/vendor/VendorDeliverySlotsScreen";
import VendorDeliveryChargeScreen from "../features/ecommerce/screens/vendor/VendorDeliveryChargeScreen";
import VendorHistoryScreen from "../features/ecommerce/screens/vendor/VendorHistoryScreen";
import VendorProductsScreen from "../features/ecommerce/screens/vendor/VendorProductsScreen";
import VendorProductFormScreen from "../features/ecommerce/screens/vendor/VendorProductFormScreen";
import VendorAiCreditsScreen from "../features/ecommerce/screens/vendor/VendorAiCreditsScreen";
import VendorAiProductScreen from "../features/ecommerce/screens/vendor/VendorAiProductScreen";
import VendorCouponsScreen from "../features/ecommerce/screens/vendor/VendorCouponsScreen";
import VendorCouponFormScreen from "../features/ecommerce/screens/vendor/VendorCouponFormScreen";
import StoreCatalogSetupScreen from "../features/ecommerce/screens/vendor/StoreCatalogSetupScreen";
import VendorAccountsScreen from "../features/ecommerce/screens/vendor/VendorAccountsScreen";
import VendorAccountHistoryScreen from "../features/ecommerce/screens/vendor/VendorAccountHistoryScreen";
import VendorSupportScreen from "../features/ecommerce/screens/vendor/VendorSupportScreen";
import VendorsListScreen from "../features/ecommerce/screens/vendor/VendorsListScreen";
import VendorDetailScreen from "../features/ecommerce/screens/vendor/VendorDetailScreen";
import VendorFormScreen from "../features/ecommerce/screens/vendor/VendorFormScreen";

// Store admin module — the owner / org_admin side of a mart.
import StoreAdminTabNavigator from "./StoreAdminTabNavigator";
import AdminVendorRegistrationFormScreen from "../features/ecommerce/screens/admin/AdminVendorRegistrationForm";
import ManageProductsScreen from "../features/ecommerce/screens/admin/ManageProducts";
// Furniture rental packages (2026-12-23): store admin + seller management, customer details.
import PackagesManageScreen from "../features/ecommerce/screens/packages/PackagesManageScreen";
import VendorRentalsScreen from "../features/ecommerce/screens/vendor/VendorRentalsScreen";
import VideoCallsScreen from "../features/ecommerce/screens/user/VideoCallsScreen";
import VendorRentalManageScreen from "../features/ecommerce/screens/vendor/VendorRentalManageScreen";
import PackageFormScreen from "../features/ecommerce/screens/packages/PackageFormScreen";
import PackageDetailScreen from "../features/ecommerce/screens/user/PackageDetailScreen";
import EcommerceVendorDetailScreen from "../features/ecommerce/screens/admin/VendorDetails";
import EcommerceAdminOrdersScreen from "../features/ecommerce/screens/admin/EcommerceAdminOrdersScreen";
import EcommerceAdminOrderDetailScreen from "../features/ecommerce/screens/admin/EcommerceAdminOrderDetailScreen";
import EcommerceAdminCustomersScreen from "../features/ecommerce/screens/admin/EcommerceAdminCustomersScreen";
import DeliveryBoysScreen from "../features/ecommerce/screens/admin/DeliveryBoysScreen";
import DeliveryBoyFormScreen from "../features/ecommerce/screens/admin/DeliveryBoyFormScreen";
import DeliveryBoyDetailScreen from "../features/ecommerce/screens/admin/DeliveryBoyDetailScreen";
import StaffAccessScreen from "../features/ecommerce/screens/admin/StaffAccessScreen";
import StaffRoleFormScreen from "../features/ecommerce/screens/admin/StaffRoleFormScreen";
import StaffMemberFormScreen from "../features/ecommerce/screens/admin/StaffMemberFormScreen";
import { withStoreAccess } from "../features/ecommerce/screens/admin/RequireStoreAccess";
import BannersAndCampaignsScreen from "../features/ecommerce/screens/admin/BannersAndCmapaigns";
import ManageBannersScreen from "../features/ecommerce/screens/admin/ManageBanners";
import ProductDetailsAdminScreen from "../features/ecommerce/screens/admin/ProductDetailsAdmin";
import ProductFormAdminScreen from "../features/ecommerce/screens/admin/ProductFormAdmin";
import AiProductTestScreen from "../features/ecommerce/screens/admin/AiProductTestScreen";
import PhotoroomTestScreen from "../features/ecommerce/screens/admin/PhotoroomTestScreen";
import QuickAddProductsScreen from "../features/ecommerce/screens/admin/QuickAddProductsScreen";
import SubscriptionPlansScreen from "../features/ecommerce/screens/admin/Subscriptions_List";
import SubscriptionPlanDetailsScreen from "../features/ecommerce/screens/admin/PlanDetails";
import SubscriptionPaymentSummaryScreen from "../features/ecommerce/screens/admin/PaymentSummary";
import SubscriptionActivatedScreen from "../features/ecommerce/screens/admin/SubscriptionActivated";
import EcommerceCategoriesScreen from "../features/admin/screens/EcommerceCategoriesScreen";
import EcommerceCategoryFormScreen from "../features/admin/screens/EcommerceCategoryFormScreen";
import EcommerceBannersScreen from "../features/admin/screens/EcommerceBannersScreen";
import EcommerceBannerFormScreen from "../features/admin/screens/EcommerceBannerFormScreen";
import OrgBankKycScreen from "../features/kyc/screens/OrgBankKycScreen";
import StoreNotificationsScreen from "../features/ecommerce/screens/admin/StoreNotificationsScreen";
import StoreNotificationFormScreen from "../features/ecommerce/screens/admin/StoreNotificationFormScreen";
import StoreNotificationDetailScreen from "../features/ecommerce/screens/admin/StoreNotificationDetailScreen";
import FashionContestsScreen from "../features/ecommerce/screens/admin/FashionContestsScreen";
import FashionContestFormScreen from "../features/ecommerce/screens/admin/FashionContestFormScreen";
import FashionContestDetailScreen from "../features/ecommerce/screens/admin/FashionContestDetailScreen";
import MyNotificationsScreen from "../features/ecommerce/screens/user/MyNotificationsScreen";
import MyNotificationDetailScreen from "../features/ecommerce/screens/user/MyNotificationDetailScreen";

const Stack = createNativeStackNavigator();
export const navRef = createNavigationContainerRef();

// Store-admin screens behind the store's staff permissions (2026-11-02). Built once at module
// level so the wrapped components keep a stable identity across renders.
const editOrAdd = (moduleKey, param) => (a, route) =>
  route.params?.[param] ? a.can(moduleKey, 'edit') : a.can(moduleKey, 'add');
const GUARDED = {
  EcommerceAdmin: withStoreAccess(StoreAdminTabNavigator, (a) => a.any),
  AdminVendorCreate: withStoreAccess(AdminVendorRegistrationFormScreen, (a) => a.can('sellers', 'add')),
  EcommerceVendorDetail: withStoreAccess(EcommerceVendorDetailScreen, (a) => a.canView('sellers')),
  ManageProducts: withStoreAccess(ManageProductsScreen, (a) => a.canView('products')),
  ProductDetailsAdmin: withStoreAccess(ProductDetailsAdminScreen, (a) => a.canView('products')),
  ProductFormAdmin: withStoreAccess(ProductFormAdminScreen, editOrAdd('products', 'product')),
  QuickAddProducts: withStoreAccess(QuickAddProductsScreen, (a) => a.can('products', 'add')),
  AiProductTest: withStoreAccess(AiProductTestScreen, (a) => a.can('products', 'add')),
  PhotoroomTest: withStoreAccess(PhotoroomTestScreen, (a) => a.can('products', 'add')),
  EcommerceAdminOrders: withStoreAccess(EcommerceAdminOrdersScreen, (a) => a.canView('orders')),
  EcommerceAdminOrderDetails: withStoreAccess(EcommerceAdminOrderDetailScreen, (a) => a.canView('orders')),
  EcommerceAdminCustomers: withStoreAccess(EcommerceAdminCustomersScreen, (a) => a.canView('customers')),
  DeliveryBoys: withStoreAccess(DeliveryBoysScreen, (a) => a.canView('delivery_boys')),
  DeliveryBoyForm: withStoreAccess(DeliveryBoyFormScreen, editOrAdd('delivery_boys', 'boy')),
  DeliveryBoyDetail: withStoreAccess(DeliveryBoyDetailScreen, (a) => a.canView('delivery_boys')),
  ManageBanners: withStoreAccess(ManageBannersScreen, (a) => a.canView('banners')),
  BannersAndCampaigns: withStoreAccess(BannersAndCampaignsScreen, editOrAdd('banners', 'banner')),
  EcommerceBanners: withStoreAccess(EcommerceBannersScreen, (a) => a.canView('banners')),
  EcommerceBannerForm: withStoreAccess(EcommerceBannerFormScreen, editOrAdd('banners', 'banner')),
  EcommerceCategories: withStoreAccess(EcommerceCategoriesScreen, (a) => a.canView('categories')),
  EcommerceCategoryForm: withStoreAccess(EcommerceCategoryFormScreen, editOrAdd('categories', 'category')),
  // Store notifications (2026-11-06): history needs View, the form needs Send.
  StoreNotifications: withStoreAccess(StoreNotificationsScreen, (a) => a.canView('notifications')),
  StoreNotificationDetail: withStoreAccess(StoreNotificationDetailScreen, (a) => a.canView('notifications')),
  StoreNotificationForm: withStoreAccess(StoreNotificationFormScreen, (a) => a.can('notifications', 'send')),
  // Fashion Contest: store owner only (the Clothing-vertical check is on the screens and Home tile).
  FashionContests: withStoreAccess(FashionContestsScreen, (a) => a.isAdmin),
  FashionContestDetail: withStoreAccess(FashionContestDetailScreen, (a) => a.isAdmin),
  FashionContestForm: withStoreAccess(FashionContestFormScreen, (a) => a.isAdmin),
  ContestDashboard: withStoreAccess(ContestDashboardScreen, (a) => a.isAdmin),
  // Store owner only -- never grantable to staff.
  StaffAccess: withStoreAccess(StaffAccessScreen, 'admin'),
  StaffRoleForm: withStoreAccess(StaffRoleFormScreen, 'admin'),
  StaffMemberForm: withStoreAccess(StaffMemberFormScreen, 'admin'),
  SubscriptionPlans: withStoreAccess(SubscriptionPlansScreen, 'admin'),
  SubscriptionPlanDetails: withStoreAccess(SubscriptionPlanDetailsScreen, 'admin'),
  SubscriptionPaymentSummary: withStoreAccess(SubscriptionPaymentSummaryScreen, 'admin'),
  SubscriptionActivated: withStoreAccess(SubscriptionActivatedScreen, 'admin'),
};

// "Has this user joined a Super Mart?" is exactly activeOrgId — the mart-boot effect below
// resolves it from the backend (/my/orgs → org_members_t), so the relationship lives in the
// database, not only in Redux. Joining goes MartHome → SuccessFullyJoined, whose "Continue"
// sets activeOrgId and so remounts straight into Ecommerce.
//
// justCreatedStoreOrgId (set alongside activeOrgId only by SuccessFullyJoined's `created` path,
// see authSlice) sends a brand-new store's owner to its admin dashboard instead of the member
// storefront a plain activeOrgId lands everyone else on. activeOrgRole ('admin' | 'vendor' |
// null, resolved once per login by the mart-boot effect below) does the same for every other
// boot of an existing org_admin or approved vendor — a plain member (or a still-resolving role)
// falls through to the Store view, and either dashboard still has Sidebar's "Store" item to
// reach it deliberately.
export const homeRoute = ({ activeOrgId, justCreatedStoreOrgId, activeOrgRole }) =>
  !activeOrgId
    // No active org: the Visitor Home ("Dress 2 Impress", 2026-12-24) is the visitor home (featureFlags SHOW_DISCOVERY_HOME); off = the old MartHome.
    ? (SHOW_DISCOVERY_HOME ? "VisitorHome" : "MartHome")
    // SHOW_SELLER_ADMIN_VIEW off (featureFlags.js): this app is customer-only, so no admin/seller landing.
    : SHOW_SELLER_ADMIN_VIEW && (justCreatedStoreOrgId === activeOrgId || activeOrgRole === "admin" || activeOrgRole === "staff")
      ? "EcommerceAdmin"
      : SHOW_SELLER_ADMIN_VIEW && activeOrgRole === "vendor"
        ? "VendorHome"
        : activeOrgRole === "trybuy"
          ? "SharedTryBuyStore" // Try & Buy guest (2026-11-17): Try & Buy only in this store
          : "Ecommerce";

// Boot splash (timed) → tree swaps on auth state: no token → login; token without a completed
// profile → profile gate; else → the store.
export default function RootNavigator() {
  const dispatch = useDispatch();
  const token = useSelector((s) => s.auth.token);
  const profileComplete = useSelector((s) => !!s.auth.user?.is_profile_complete);
  const activeOrgId = useSelector((s) => s.auth.activeOrgId);
  // The user chose "Visitor Home" last time: reopen on Discovery Home rather than auto-picking a store.
  const visitorMode = useSelector((s) => !!s.auth.visitorMode);
  const justCreatedStoreOrgId = useSelector((s) => s.auth.justCreatedStoreOrgId);
  const [booting, setBooting] = useState(true);
  // Set synchronously when resolution starts, so a re-render can't start a second pass;
  // martDone is what actually lifts the splash (set when it finishes).
  const martResolvedRef = useRef(null);
  const [martDone, setMartDone] = useState(false);
  // Exhibition Mode: for a login with NO store, the approved exhibition to open on launch --
  // { id } of the one to open (live first, else soonest upcoming), null otherwise. A store always
  // wins; the rest is reachable from My Organizations.
  const [exhibitionLanding, setExhibitionLanding] = useState(null);
  // Which dashboard the active Super Mart org lands this login on -- 'admin' (org_admin role,
  // the same check EcommerceScreen's Sidebar gates on) or 'vendor' (an approved vendors_t row
  // for this org, the same check vendorFlow.js's openVendorDashboard uses), resolved once per
  // login alongside activeOrgId below. null (plain member, or still resolving) falls through to
  // the Store view.
  const [activeOrgRole, setActiveOrgRole] = useState(null);
  const [pendingInvite, setPendingInvite] = useState(null);
  // The container is re-keyed on auth change, so it becomes ready more than once per session
  // — this re-fires the replay effect after each remount rather than only on the first.
  const [navReady, setNavReady] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setBooting(false), 1200);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (token) initPush();
  }, [token]);

  // Store staff permissions can change while the app sits in the background (the store admin
  // edits the role, deactivates it, or suspends this staff member) -- re-read them on return.
  useEffect(() => {
    if (!token || !activeOrgId) return undefined;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") dispatch(fetchAccess(activeOrgId));
    });
    return () => sub.remove();
  }, [token, activeOrgId, dispatch]);

  // Logout doesn't unmount RootNavigator (only the NavigationContainer it renders gets
  // re-keyed), so this re-entry guard would otherwise survive across sessions. That's
  // normally harmless — a new token is a new string — except this backend's JWT is
  // deterministic (jwt.sign with no jti, second-resolution iat): logging back in as the SAME
  // user within the same second reissues a byte-identical token. The guard would then read as
  // "already resolved" and skip resolution entirely, leaving activeOrgId at whatever
  // logout() reset it to (null) and stranding an existing member on MartHome forever.
  useEffect(() => {
    if (token) return;
    martResolvedRef.current = null;
    setMartDone(false);
    setExhibitionLanding(null);
    setActiveOrgRole(null);
  }, [token]);

  // Mart-boot resolution: which Super Mart org (if any) this login belongs to, resolved once
  // per token per launch. Capped at 5s so a slow or offline network can't strand the user on
  // the splash — it falls back to whatever activeOrgId is already persisted (MartHome is a
  // safe landing either way).
  useEffect(() => {
    if (!(token && profileComplete) || martResolvedRef.current === token) return;
    martResolvedRef.current = token;

    let settled = false;
    const finish = () => {
      if (!settled) {
        settled = true;
        setMartDone(true);
      }
    };
    const cap = setTimeout(finish, 5000);

    (async () => {
      let orgId = activeOrgId;
      let role = null;
      try {
        if (!orgId && visitorMode && SHOW_DISCOVERY_HOME) {
          // The user last chose Visitor Home (Switch Organizations): stay there, don't auto-pick a store.
        } else if (!orgId) {
          const res = await orgsApi.myOrgs();
          // Module gate: only land on an org whose Super Admin-granted modules
          // (org_platform_modules_t) still include 'super_mart'. Additive to the org_type
          // check, not a replacement — an org can be org_type Super Mart yet have had the
          // module itself revoked.
          const candidates = (res.data.orgs || []).filter(
            (o) =>
              o.org_type === MART_ORG_TYPE &&
              o.membership_status === 2 &&
              o.module_keys?.includes("super_mart"),
          );
          // A login can hold several stores with different roles. Land on the most senior one:
          // admin, then seller, then plain member, then everything else (staff, Try & Buy guest)
          // -- not simply whichever store the server lists first. Roles are resolved with a
          // no-op dispatch so ranking doesn't write every store's permissions into the access
          // slice; the chosen store is resolved again below with the real dispatch.
          const rank = { admin: 0, vendor: 1, null: 2, staff: 3, trybuy: 4 };
          let mine = candidates[0];
          if (candidates.length > 1) {
            const scored = await Promise.all(
              candidates.slice(0, 8).map(async (o) => {
                const r = await resolveOrgLanding(o.id, o.role_key, () => {}).catch(() => null);
                return { o, score: rank[String(r)] ?? 5 };
              }),
            );
            scored.sort((a, b) => a.score - b.score); // stable: ties keep the server's order
            mine = scored[0].o;
          }
          if (mine) {
            orgId = mine.id;
            dispatch(setActiveOrg(orgId));
            // Admin / staff / seller / member in THIS store (orgLanding.js) -- a role is per
            // store, so the same login can be admin elsewhere and staff here.
            role = await resolveOrgLanding(orgId, mine.role_key, dispatch);
          } else {
            // Registering as a vendor (vendors_t) never inserts an org_members_t row, so a
            // vendor-only login is invisible to myOrgs above -- activeOrgId stays null and
            // homeRoute would send them to the join/create chooser with an empty catalog
            // behind it. Fall back to the org their own vendor record belongs to.
            try {
              const vRes = await vendorPortalApi.myVendor();
              const v = vRes.data.vendor;
              if (v?.approval_status === 2 && v.org_id) {
                const orgRes = await orgsApi.getOrg(v.org_id);
                const moduleKeys = orgRes.data?.org?.module_keys || [];
                if (moduleKeys.includes("super_mart")) {
                  orgId = v.org_id;
                  dispatch(setActiveOrg(orgId));
                  role = "vendor";
                }
              }
            } catch (e2) {
              // no vendor identity either — MartHome (join/create) is the fallback.
            }
          }
        } else {
          // Returning session, already-active org -- which dashboard it lands on: org_admin ->
          // EcommerceAdmin, staff -> EcommerceAdmin (granted modules only), an approved vendor
          // -> VendorHome, else the plain member Store view (homeRoute's default when null).
          const res = await orgsApi.myOrgs();
          const mine = (res.data.orgs || []).find(
            (o) =>
              o.id === orgId &&
              o.org_type === MART_ORG_TYPE &&
              o.membership_status === 2 &&
              o.module_keys?.includes("super_mart"),
          );
          if (mine) {
            role = await resolveOrgLanding(orgId, mine.role_key || null, dispatch);
          } else {
            // The persisted store selection is no longer a store this login belongs to (left or
            // removed from it, module revoked, or a leftover from an earlier session). Trusting
            // it sent a login that is only an Exhibition Member to the Store Home. Drop it and
            // resolve as "no store" -- the exhibition landing below, else MartHome -- exactly like
            // a fresh login does.
            orgId = null;
            dispatch(clearActiveOrg());
          }
        }
        // Learn whether this is a Fashion store while the splash is still up (capped at 2.5s), so the
        // store's bottom tabs are right from their first frame.
        if (orgId) await Promise.race([primeFashionFlag(orgId), new Promise((r) => setTimeout(r, 2500))]);
        if (role) setActiveOrgRole(role);
        // No store: an approved, not-yet-ended exhibition is the next-best Home. A request still waiting
        // for approval (or none) leaves the usual MartHome; it shows under My Organizations.
        // (With Discovery Home on, a login with no store lands there instead -- exhibitions are on its rails.)
        if (!orgId && !SHOW_DISCOVERY_HOME) {
          try {
            const ex = await exhibitionsApi.myExhibitions();
            const open = (ex.data.exhibitions || []).filter((x) => x.approval_status === "approved" && x.phase !== "COMPLETED");
            // Straight to one exhibition's Home (no list): the live one if any, else the soonest upcoming.
            // The rest are under My Organizations.
            open.sort((a, b) => (a.phase === "LIVE" ? 0 : 1) - (b.phase === "LIVE" ? 0 : 1) || new Date(a.start_date) - new Date(b.start_date));
            if (open.length) setExhibitionLanding({ id: open[0].id });
          } catch (e3) {
            // exhibitions unavailable -- MartHome is the fallback.
          }
        }
      } catch (e) {
        // myOrgs failed and no active org — MartHome (join/create) is the fallback.
      } finally {
        clearTimeout(cap);
        finish();
      }
    })();

    return () => clearTimeout(cap);
    // activeOrgId is a read-once seed, deliberately not a dep: martResolvedRef already makes a
    // re-run a no-op, and keeping it here meant our own setActiveOrg dispatch re-ran the
    // cleanup and killed the 5s cap mid-flight.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, profileComplete, dispatch]);

  // Hold the splash until the landing is resolved, instead of flashing MartHome for a beat and
  // then jumping into the store once /my/orgs settles.
  const resolvingLanding = token && profileComplete && !martDone;
  const [routeName, setRouteName] = useState(null);
  const showSplash = booting || resolvingLanding;
  const authed = !showSplash && token && profileComplete;

  // One-shot: homeRoute has already read justCreatedStoreOrgId by the time this runs, so clear
  // it straight after so a later mart switch isn't treated as a fresh store creation.
  useEffect(() => {
    if (justCreatedStoreOrgId) dispatch(clearJustCreatedStore());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [justCreatedStoreOrgId]);

  // Push taps (2026-11-06). lib/push.js delivers a tap from every app state -- foreground,
  // background, killed (a cold-start tap is held until this subscribes). Held here until the
  // signed-in stack is mounted, like invites below. 2026-12-08: every push type opens its own
  // screen -- an order alert opens that order, not the home screen -- see notificationTap.js.
  const [pendingNotification, setPendingNotification] = useState(null);
  useEffect(
    () =>
      setNotificationTapHandler((data) => {
        if (isRoutableTap(data)) setPendingNotification(data);
      }),
    [],
  );
  useEffect(() => {
    if (!authed || !pendingNotification || !navRef.isReady()) return;
    const d = pendingNotification;
    // A push about another store selects that store first. With no store selected yet the
    // container remounts (its key below), so the tap stays held until it is ready again.
    const tapOrgId = storeOfTap(d);
    if (tapOrgId && tapOrgId !== Number(activeOrgId)) {
      dispatch(setActiveOrg(tapOrgId));
      if (!activeOrgId) return;
    }
    setPendingNotification(null);
    openTap(navRef, d, tapOrgId || Number(activeOrgId) || null).catch((e) => console.warn("[push] tap failed:", e?.message));
    // dispatch is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed, pendingNotification, navReady, activeOrgId]);

  // Store invite deep links (https://utsavz.com/mart/<CODE> — pendingInvite is { kind, code }).
  // Held rather than routed immediately: the join sheet only exists in the authed stack, and
  // the person tapping an invite has usually just installed the app and still has to sign in.
  useEffect(
    () =>
      subscribeToInviteLinks((link) =>
        link.kind === "trybuy"
          ? setPendingTryBuy(link.code)
          : link.kind === "contest"
            ? setPendingContest(link.code)
            : link.kind === "fcontest"
              ? setPendingFContest(link.code)
              : setPendingInvite(link),
      ),
    [],
  );

  // Shared Try & Buy link (2026-11-17), held apart from the Super Mart invite: while it is
  // pending, the join screen is the navigator's FIRST screen once signed in (initialRouteName
  // below), so the friend never lands on the normal home first. It is consumed only when the join
  // screen is actually showing -- a remount (login, the boot store resolution) can't lose it, and
  // the on-disk copy carries it through a Play Store install. A link tapped while the app is
  // already open is navigated to directly.
  const [pendingTryBuy, setPendingTryBuy] = useState(null);
  const pendingTryBuyRef = useRef(null);
  pendingTryBuyRef.current = pendingTryBuy;
  const routePendingTryBuy = useCallback(() => {
    const code = pendingTryBuyRef.current;
    if (!code || !authed || !navRef.isReady()) return;
    const current = navRef.getCurrentRoute();
    if (!current || current.name === "Splash") return;
    if (current.name === "SharedTryBuyJoin" && current.params?.code === code) {
      clearStoredInvite();
      setPendingTryBuy(null);
      return;
    }
    navRef.navigate("SharedTryBuyJoin", { code });
  }, [authed]);
  useEffect(() => {
    routePendingTryBuy();
  }, [routePendingTryBuy, pendingTryBuy, navReady]);

  // Shared Fashion Contest entry link (2026-12), handled exactly like the shared Try & Buy one:
  // held until the person is signed in with a complete profile (a new user registers first), then the
  // voting screen is the FIRST screen, so they never land on the normal home. The voting screen
  // joins them to the entry's store as a regular member and shows the participant's entry. The
  // on-disk copy (deepLink.js) carries the code through the Play Store install and onboarding.
  const [pendingContest, setPendingContest] = useState(null);
  const pendingContestRef = useRef(null);
  pendingContestRef.current = pendingContest;
  const routePendingContest = useCallback(() => {
    const code = pendingContestRef.current;
    if (!code || !authed || !navRef.isReady()) return;
    const current = navRef.getCurrentRoute();
    if (!current || current.name === "Splash" || current.name === "CompleteProfile") return;
    if (current.name === "UserContestVote" && current.params?.code === code) {
      clearStoredInvite();
      setPendingContest(null);
      return;
    }
    navRef.navigate("UserContestVote", { code, fromLink: true });
  }, [authed]);
  useEffect(() => {
    routePendingContest();
  }, [routePendingContest, pendingContest, navReady]);

  // Shared Fashion Contest link (the contest itself, "C<contestId>O<orgId>"), same hold-until-signed-in
  // handling: once signed in with a complete profile the contest details are the FIRST screen, and
  // that screen joins the person to the store as a member (joinFirst) before loading the contest.
  // Both ids live in the code, so they survive the Play install and sign-in (deepLink.js).
  const [pendingFContest, setPendingFContest] = useState(null);
  const pendingFContestRef = useRef(null);
  pendingFContestRef.current = pendingFContest;
  const routePendingFContest = useCallback(() => {
    const ids = parseFContestCode(pendingFContestRef.current);
    if (!ids || !authed || !navRef.isReady()) return;
    const current = navRef.getCurrentRoute();
    if (!current || current.name === "Splash" || current.name === "CompleteProfile") return;
    if (current.name === "UserFashionContestDetail" && Number(current.params?.id) === ids.contestId && current.params?.joinFirst) {
      clearStoredInvite();
      setPendingFContest(null);
      return;
    }
    navRef.navigate("UserFashionContestDetail", { orgId: ids.orgId, id: ids.contestId, joinFirst: true });
  }, [authed]);
  useEffect(() => {
    routePendingFContest();
  }, [routePendingFContest, pendingFContest, navReady]);

  useEffect(() => {
    if (!authed || !pendingInvite || !navRef.isReady()) return;
    // Cleared BEFORE navigating, so a failed join or a back-press cannot replay the code on
    // the next render — one tap of a link means one attempt.
    const { kind, code } = pendingInvite;
    setPendingInvite(null);
    // (2027-01) Exhibition link: the backend resolves the code to the exhibition's Fashion Contest(s).
    // One contest -> its details (membership runs there: public / private / invite-only); several -> the
    // contest list for that exhibition. Shared with the scanner (lib/inviteResolve.js). Never Join Super Mart.
    if (kind === "exhibition") {
      openExhibitionInvite(navRef, code).finally(() => clearStoredInvite());
      return;
    }
    if (kind !== "mart") return;
    // (2027-01) Store link: the backend resolves the join code to its store. Visitor Home opens on My
    // Stores with that store highlighted, and the normal membership flow runs from its card. An
    // unresolvable code keeps the old prefilled Join Super Mart screen, which reports it as invalid.
    (async () => {
      const s = await resolveStoreInvite(code);
      clearStoredInvite();
      if (!s) return navRef.navigate("MartHome", { inviteCode: code });
      navRef.navigate("VisitorHome", { tab: "stores", highlightOrgId: s.org_id, highlightCode: code });
    })();
  }, [authed, pendingInvite, navReady]);

  return (
    // The remount key must live on the CONTAINER: navigation state is held by
    // NavigationContainer, so re-keying only the navigator re-adopts the old state and never
    // honors initialRouteName.
    <NavigationContainer
      key={authed ? String(!!activeOrgId) : "anon"}
      ref={navRef}
      onReady={() => {
        setNavReady((n) => n + 1);
        setRouteName(navRef.getCurrentRoute()?.name);
      }}
      onStateChange={() => {
        setRouteName(navRef.getCurrentRoute()?.name);
        routePendingTryBuy();
        routePendingContest();
        routePendingFContest();
      }}
    >
      <Stack.Navigator
        screenOptions={{ headerShown: false }}
        initialRouteName={
          !authed
            ? undefined
            : pendingTryBuy
              ? "SharedTryBuyJoin"
              : pendingContest
                ? "UserContestVote"
                : pendingFContest && parseFContestCode(pendingFContest)
                  ? "UserFashionContestDetail"
                  : !activeOrgId && !visitorMode && exhibitionLanding
                    ? "ExhibitionHome"
                    : homeRoute({ activeOrgId, justCreatedStoreOrgId, activeOrgRole })
        }
      >
        {showSplash ? (
          <Stack.Screen name="Splash" component={SplashScreen} />
        ) : !token ? (
          <Stack.Group>
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="OtpVerify" component={OtpVerifyScreen} />
          </Stack.Group>
        ) : !profileComplete ? (
          <Stack.Screen name="CompleteProfile" component={CompleteProfileScreen} />
        ) : (
          <Stack.Group>
            {/* Storefront. Screens the tabs push live here and are reached by bubbling up, so
                the tab bar hides while they are open. */}
            <Stack.Screen name="Ecommerce" component={StoreUserTabNavigator} />
            <Stack.Screen name="EcommerceBulkOrders" component={BulkOrdersScreen} />
            <Stack.Screen name="EcommerceSearch" component={SearchScreen} />
            <Stack.Screen name="EcommerceCategory" component={CategoryProductsScreen} />
            <Stack.Screen name="EcommerceProductDetail" component={ProductDetailScreen} />
            <Stack.Screen name="EcommercePackageDetail" component={PackageDetailScreen} />
            <Stack.Screen name="VirtualTryOn" component={VirtualTryOnScreen} />
            {/* Fashion Contest, customer side (Clothing stores; opened from the store home card). */}
            <Stack.Screen name="UserFashionContests" component={UserFashionContestsScreen} options={({ route }) => ({ animation: route.params?.exhibitionId ? "fade" : "default" })} />
            <Stack.Screen
              name="UserFashionContestDetail"
              component={UserFashionContestDetailScreen}
              initialParams={
                parseFContestCode(pendingFContest)
                  ? { orgId: parseFContestCode(pendingFContest).orgId, id: parseFContestCode(pendingFContest).contestId, joinFirst: true }
                  : undefined
              }
            />
            {/* Shared exhibition link with more than one Fashion Contest (2027-01): pick one. */}
            <Stack.Screen name="ExhibitionContestPicker" component={ExhibitionContestPickerScreen} />
            {/* Participate: method + product -> (Virtual Try-On | photo) -> Submit -> Success -> Scoreboard. */}
            <Stack.Screen name="UserContestParticipate" component={ContestParticipateScreen} />
            <Stack.Screen name="UserContestProducts" component={ContestProductsScreen} />
            <Stack.Screen name="UserContestTryOn" component={ContestTryOnScreen} />
            <Stack.Screen name="UserContestOutfitPhotos" component={ContestOutfitPhotosScreen} />
            <Stack.Screen name="UserContestOutfitTryOn" component={ContestOutfitTryOnScreen} />
            <Stack.Screen name="UserContestSuccess" component={ContestResultScreen} />
            <Stack.Screen name="UserContestLeaderboard" component={ContestLeaderboardScreen} />
            <Stack.Screen name="UserContestScoreboard" component={ContestScoreboardScreen} />
            {/* Voting for a shared entry; also where a Fashion Contest link lands (after sign-in). */}
            <Stack.Screen
              name="UserContestVote"
              component={ContestVoteScreen}
              initialParams={pendingContest ? { code: pendingContest, fromLink: true } : undefined}
            />
            {/* After a vote from a shared voting link (2027-01): celebrate, then open the contest. */}
            <Stack.Screen name="UserContestVoteSuccess" component={ContestVoteSuccessScreen} options={{ animation: "fade" }} />
            <Stack.Screen name="UserContestSubmit" component={ContestSubmitScreen} />
            {/* Customer-facing Virtual Try-On, static UI for now (opened from the product page). */}
            <Stack.Screen name="VirtualTryOnPreview" component={VirtualTryOnPreviewScreen} />
            {/* Try-on plans + Razorpay purchase, opened from the try-on screen. */}
            <Stack.Screen name="VirtualTryOnPlans" component={VirtualTryOnPlansScreen} />
            {/* Store notifications the customer received (2026-11-06). */}
            <Stack.Screen name="MyNotifications" component={MyNotificationsScreen} />
            <Stack.Screen name="MyNotificationDetail" component={MyNotificationDetailScreen} />
            <Stack.Screen name="EcommerceCheckout" component={CheckoutScreen} options={({ route }) => ({ animation: route.params?.exhibitionId ? "fade" : "default" })} />
            <Stack.Screen name="EcommerceTryAtHomeCart" component={TryAtHomeCartScreen} />
            <Stack.Screen name="EcommerceTryBuyRequests" component={TryBuyRequestsScreen} />
            <Stack.Screen name="EcommerceVideoCalls" component={VideoCallsScreen} />
            {/* Shared Try & Buy (2026-11-17) */}
            <Stack.Screen
              name="SharedTryBuyJoin"
              component={SharedTryBuyJoinScreen}
              initialParams={pendingTryBuy ? { code: pendingTryBuy } : undefined}
            />
            <Stack.Screen name="SharedTryBuyStore" component={SharedTryBuyStoreScreen} />
            <Stack.Screen name="SharedTryBuyCart" component={SharedTryBuyCartScreen} />
            <Stack.Screen name="EcommerceYourOrders" component={YourOrdersScreen} options={({ route }) => ({ animation: route.params?.exhibitionId ? "fade" : "default" })} />
            <Stack.Screen name="EcommerceOrderDetails" component={OrderDetailsScreen} />
            <Stack.Screen name="EcommerceWallet" component={WalletScreen} />
            <Stack.Screen name="EcommerceAddresses" component={AddressListScreen} />
            <Stack.Screen name="EcommerceWishlist" component={WishlistScreen} />
            {/* Help & Support, and the customer <-> seller chat it leads to. */}
            <Stack.Screen name="HelpSupport" component={HelpSupportScreen} />
            <Stack.Screen name="HelpOrders" component={HelpOrdersScreen} />
            <Stack.Screen name="HelpExhibitions" component={HelpExhibitionsScreen} />
            <Stack.Screen name="StaffChats" component={StaffChatsScreen} />
            <Stack.Screen name="MyChats" component={MyChatsScreen} />
            <Stack.Screen name="ChatThread" component={ChatThreadScreen} />
            <Stack.Screen name="EcommerceAddressForm" component={AddressFormScreen} />
            <Stack.Screen name="EcommerceMapSelection" component={EcommerceMapSelectionScreen} />

            {/* MartHome (JoinSupermart.jsx) is where homeRoute lands a signed-in user with no
                store yet. MyMarts is the store switcher, reached from the Sidebar and from
                MartHome. CreateYourStore/SuccessFullyJoined are reached from both. */}
            <Stack.Screen name="MartHome" component={MartHomeScreen} />
            {/* Discovery Home (2026-12-29): the visitor home + its list / detail / requests screens. */}
            <Stack.Screen name="DiscoveryHome" component={DiscoveryHomeScreen} options={{ animation: "fade" }} />
            {/* Visitor Home + the Dress 2 Impress flow (2026-12-24): contest -> try-on -> saved list -> entry -> performance; recommend a store. */}
            <Stack.Screen name="VisitorHome" component={VisitorHomeScreen} options={{ animation: "fade" }} />
            <Stack.Screen name="D2IContest" component={D2IContestScreen} />
            <Stack.Screen name="D2ITryOn" component={D2ITryOnScreen} />
            <Stack.Screen name="D2ISaved" component={D2ISavedScreen} />
            <Stack.Screen name="D2ISuccess" component={D2ISuccessScreen} options={{ gestureEnabled: false }} />
            <Stack.Screen name="D2IPerformance" component={D2IPerformanceScreen} />
            <Stack.Screen name="D2IScoreboards" component={D2IScoreboardsScreen} />
            <Stack.Screen name="D2IRecommend" component={D2IRecommendScreen} />
            <Stack.Screen name="D2IThankYou" component={D2IThankYouScreen} />
            <Stack.Screen name="DiscoverExhibitions" component={DiscoverExhibitionsScreen} options={{ animation: "fade" }} />
            <Stack.Screen name="DiscoverExhibitionDetail" component={DiscoverExhibitionDetailScreen} />
            <Stack.Screen name="DiscoverContests" component={DiscoverContestsScreen} options={{ animation: "fade" }} />
            <Stack.Screen name="DiscoverContestDetail" component={DiscoverContestDetailScreen} />
            <Stack.Screen name="MyRequests" component={MyRequestsScreen} options={{ animation: "fade" }} />
            <Stack.Screen name="DiscoverStoreDetail" component={DiscoverStoreDetailScreen} />
            <Stack.Screen name="MyMarts" component={MyMartsScreen} />
            <Stack.Screen
              name="JoinMart"
              component={JoinMartScreen}
              options={{ presentation: "transparentModal", animation: "slide_from_bottom" }}
            />
            <Stack.Screen name="ScanCode" component={ScanCodeScreen} />
            <Stack.Screen name="CreateYourStore" component={CreateYourStoreScreen} />
            {/* Exhibition Mode (user side): reached from MartHome's Exhibition Mode switch. The Exhibition
                Admin and Seller screens live in the Admin/Vendor app. */}
            <Stack.Screen name="CreateExhibition" component={CreateExhibitionScreen} />
            <Stack.Screen name="JoinExhibition" component={JoinExhibitionScreen} />
            <Stack.Screen name="MyExhibitions" component={MyExhibitionsScreen} />
            <Stack.Screen name="ExhibitionHome" component={ExhibitionHomeScreen} initialParams={{ exhibitionId: exhibitionLanding?.id }} options={({ route }) => ({ animation: route.params?.exhibitionId ? "fade" : "default" })} />
            <Stack.Screen name="ExhibitionStall" component={ExhibitionStallScreen} />
            <Stack.Screen name="ExhibitionAddStall" component={ExhibitionAddStallScreen} />
            <Stack.Screen name="ExhibitionProduct" component={ExhibitionProductScreen} />
            <Stack.Screen name="SuccessFullyJoined" component={SuccessfullyJoinedScreen} />
            {/* Choose what you sell -- after CreateYourStore, and from the seller's Products screen. */}
            <Stack.Screen name="StoreCatalogSetup" component={StoreCatalogSetupScreen} />
            <Stack.Screen name="OrgSearch" component={OrgSearchScreen} />
            <Stack.Screen name="OrgDetails" component={OrgDetailsScreen} />

            {/* Sidebar: the bottom-sheet menu off EcommerceScreen's hamburger icon. */}
            <Stack.Screen
              name="Sidebar"
              component={SidebarScreen}
              options={{ presentation: "transparentModal", animation: "slide_from_bottom" }}
            />
            {/* MartHome has no tab bar of its own (unlike the Ecommerce route, whose
                StoreProfile tab renders this same component) — this is its only path to
                account/logout. */}
            <Stack.Screen name="MartProfile" component={MartProfileScreen} options={{ animation: "fade" }} />
            <Stack.Screen name="MartEditProfile" component={MartEditProfileScreen} />

            <Stack.Screen name="Profile" component={ProfileScreen} />
            <Stack.Screen name="MyIdentity" component={MyIdentityScreen} />
            <Stack.Screen name="KycBasicDetails" component={KycBasicDetailsScreen} />
            <Stack.Screen name="KycIdentity" component={KycIdentityScreen} />
            <Stack.Screen name="KycReview" component={KycReviewScreen} />
            <Stack.Screen name="KycSubmitted" component={KycSubmittedScreen} />

            <Stack.Screen name="BecomeAVendor" component={BecomeAVendorScreen} />
            <Stack.Screen name="VendorRegistrationForm" component={VendorRegistrationFormScreen} />
            {/* A customer's own Become a Seller (2026-11-06): the admin's Create Seller form in
                self mode -- not guarded, it saves through the self-register endpoint (pending). */}
            <Stack.Screen name="SellerSelfRegister" component={AdminVendorRegistrationFormScreen} />
            <Stack.Screen name="VendorApprovalStatus" component={VendorApprovalStatusScreen} />

            {/* Seller dashboard. initialParams is the fallback for landing here straight off the
                boot remount (homeRoute's "VendorHome" case, where no route params exist yet) --
                an explicit navigate("VendorHome", { orgId }) elsewhere still overrides it. */}
            <Stack.Screen name="VendorHome" component={VendorHomeScreen} initialParams={{ orgId: activeOrgId }} />
            <Stack.Screen name="VendorOrders" component={VendorOrdersScreen} />
            <Stack.Screen name="VendorContests" component={VendorContestsScreen} />
            <Stack.Screen name="VendorContestDashboard" component={VendorContestDashboardScreen} />
            <Stack.Screen name="VendorOrderTracking" component={VendorOrderTrackingScreen} />
            <Stack.Screen name="VendorDetails" component={VendorDetailsScreen} />
            <Stack.Screen name="VendorProfile" component={VendorProfileScreen} />
            {/* Try & Buy delivery slots + the seller's Try & Buy requests (2026-11-22). */}
            <Stack.Screen name="VendorTryBuySlots" component={VendorTryBuySlotsScreen} />
            <Stack.Screen name="VendorTryBuyRequests" component={VendorTryBuyRequestsScreen} />
            {/* Delivery slots for normal orders (2026-11-24) -- separate from Try & Buy's. */}
            <Stack.Screen name="VendorDeliverySlots" component={VendorDeliverySlotsScreen} />
            {/* Seller's Edit Delivery Charges (2026-11-30). */}
            <Stack.Screen name="VendorDeliveryCharge" component={VendorDeliveryChargeScreen} />
            <Stack.Screen name="VendorHistory" component={VendorHistoryScreen} />
            <Stack.Screen name="VendorProducts" component={VendorProductsScreen} />
            <Stack.Screen name="VendorProductForm" component={VendorProductFormScreen} />
            {/* Furniture rental packages (2026-12-23): one pair of screens for the store admin
                (params { orgId }) and the seller (params { seller: true }). Not route-guarded, as
                the seller has no store-staff role; the server scopes every call (store Products
                permissions, or the seller's own record) and refuses non-Furniture stores. */}
            <Stack.Screen name="PackagesManage" component={PackagesManageScreen} />
            {/* Seller: customers' rental requests (2026-12-11) */}
            <Stack.Screen name="VendorRentals" component={VendorRentalsScreen} />
            <Stack.Screen name="VendorVideoCalls" component={VideoCallsScreen} initialParams={{ mode: 'seller' }} />
            <Stack.Screen name="VendorRentalManage" component={VendorRentalManageScreen} />
            <Stack.Screen name="PackageForm" component={PackageFormScreen} />
            {/* Seller AI credit packs + Razorpay purchase, opened from the product form's AI Photo Studio. */}
            <Stack.Screen name="VendorAiCredits" component={VendorAiCreditsScreen} />
            {/* Seller "Add Product with AI" (clothing stores): separate from the normal Add Product form. */}
            <Stack.Screen name="VendorAiProduct" component={VendorAiProductScreen} />
            <Stack.Screen name="VendorCoupons" component={VendorCouponsScreen} />
            <Stack.Screen name="VendorCouponForm" component={VendorCouponFormScreen} />
            {/* A seller's own Quick Add (mode 'seller') -- not behind store-staff access: the
                server scopes it to the seller's login (/my/vendor/product-drafts). */}
            <Stack.Screen name="VendorQuickAddProducts" component={QuickAddProductsScreen} initialParams={{ mode: 'seller' }} />
            <Stack.Screen name="VendorAccounts" component={VendorAccountsScreen} />
            <Stack.Screen name="VendorAccountHistory" component={VendorAccountHistoryScreen} />
            <Stack.Screen name="VendorSupport" component={VendorSupportScreen} />

            {/* Store admin. Same initialParams reasoning as VendorHome above, for homeRoute's
                "EcommerceAdmin" case. */}
            {/* Store admin + store staff (2026-11-02): every admin screen goes through
                withStoreAccess (see GUARDED above), so a screen opened without the permission
                shows "No access" -- and the backend refuses the calls regardless. */}
            <Stack.Screen name="EcommerceAdmin" component={GUARDED.EcommerceAdmin} initialParams={{ orgId: activeOrgId }} />
            <Stack.Screen name="VendorsList" component={VendorsListScreen} />
            <Stack.Screen name="VendorDetail" component={VendorDetailScreen} />
            {/* Also the seller's own profile editor (VendorProfileScreen), so not route-guarded;
                the backend lets the seller themself through and needs Sellers > Edit otherwise. */}
            <Stack.Screen name="VendorForm" component={VendorFormScreen} />
            <Stack.Screen name="AdminVendorCreate" component={GUARDED.AdminVendorCreate} />
            <Stack.Screen name="ManageProducts" component={GUARDED.ManageProducts} />
            <Stack.Screen name="EcommerceVendorDetail" component={GUARDED.EcommerceVendorDetail} />
            <Stack.Screen name="EcommerceAdminOrders" component={GUARDED.EcommerceAdminOrders} />
            <Stack.Screen name="EcommerceAdminOrderDetails" component={GUARDED.EcommerceAdminOrderDetails} />
            <Stack.Screen name="EcommerceAdminCustomers" component={GUARDED.EcommerceAdminCustomers} />
            <Stack.Screen name="DeliveryBoys" component={GUARDED.DeliveryBoys} />
            <Stack.Screen name="DeliveryBoyForm" component={GUARDED.DeliveryBoyForm} />
            <Stack.Screen name="DeliveryBoyDetail" component={GUARDED.DeliveryBoyDetail} />
            <Stack.Screen name="StaffAccess" component={GUARDED.StaffAccess} />
            <Stack.Screen name="StaffRoleForm" component={GUARDED.StaffRoleForm} />
            <Stack.Screen name="StaffMemberForm" component={GUARDED.StaffMemberForm} />
            <Stack.Screen name="StoreNotifications" component={GUARDED.StoreNotifications} />
            <Stack.Screen name="StoreNotificationDetail" component={GUARDED.StoreNotificationDetail} />
            <Stack.Screen name="StoreNotificationForm" component={GUARDED.StoreNotificationForm} />
            <Stack.Screen name="FashionContests" component={GUARDED.FashionContests} />
            <Stack.Screen name="FashionContestDetail" component={GUARDED.FashionContestDetail} />
            <Stack.Screen name="FashionContestForm" component={GUARDED.FashionContestForm} />
            <Stack.Screen name="ContestDashboard" component={GUARDED.ContestDashboard} />
            <Stack.Screen name="BannersAndCampaigns" component={GUARDED.BannersAndCampaigns} />
            <Stack.Screen name="ManageBanners" component={GUARDED.ManageBanners} />
            <Stack.Screen name="ProductDetailsAdmin" component={GUARDED.ProductDetailsAdmin} />
            <Stack.Screen name="ProductFormAdmin" component={GUARDED.ProductFormAdmin} />
            <Stack.Screen name="QuickAddProducts" component={GUARDED.QuickAddProducts} />
            <Stack.Screen name="AiProductTest" component={GUARDED.AiProductTest} />
            <Stack.Screen name="PhotoroomTest" component={GUARDED.PhotoroomTest} />
            <Stack.Screen name="EcommerceCategories" component={GUARDED.EcommerceCategories} />
            <Stack.Screen name="EcommerceCategoryForm" component={GUARDED.EcommerceCategoryForm} />
            <Stack.Screen name="EcommerceBanners" component={GUARDED.EcommerceBanners} />
            <Stack.Screen name="EcommerceBannerForm" component={GUARDED.EcommerceBannerForm} />
            <Stack.Screen name="SubscriptionPlans" component={GUARDED.SubscriptionPlans} />
            <Stack.Screen name="SubscriptionPlanDetails" component={GUARDED.SubscriptionPlanDetails} />
            <Stack.Screen name="SubscriptionPaymentSummary" component={GUARDED.SubscriptionPaymentSummary} />
            <Stack.Screen name="SubscriptionActivated" component={GUARDED.SubscriptionActivated} />
            <Stack.Screen name="OrgBankKyc" component={OrgBankKycScreen} />
          </Stack.Group>
        )}
      </Stack.Navigator>
      {authed ? (
        <ChatFab routeName={routeName} onPress={() => navRef.navigate("HelpSupport")} />
      ) : null}
    </NavigationContainer>
  );
}
