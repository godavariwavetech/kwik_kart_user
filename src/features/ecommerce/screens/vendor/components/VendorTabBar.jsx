import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { VENDOR_GREEN } from '../vendorMock';

// Bottom footer nav for the vendor module (design refs: iPhone 16 - 77/79/83/10/70/86/80,
// 2026-09-19) — every vendor screen renders this, plain stack navigation underneath
// (the app has no Tab.Navigator anywhere else). `navigation.replace`, not `.navigate` —
// switching tabs swaps the current stack entry instead of pushing a new one, so hopping
// between tabs never grows the back stack; Back always exits the module in one step
// instead of retracing every tab visited (2026-09-21 fix — `.navigate` was pushing a new
// entry per tab the first time it was opened, so Back walked back through all of them).
// The calendar-glyph tab reads
// "Dashboard" when active in ref 80 (not "Calendar") and opens VendorHistoryScreen.
// Support opens VendorSupportScreen (org admin's registered mobile, tap to call).
// Home opens VendorHomeScreen (design ref 90, 2026-09-21) — the overview dashboard;
// the order queue itself moved to VendorOrdersScreen, reached from there via
// "View All"/a Recent Orders row rather than being the Home tab's own screen.
//
// 4th tab swapped from Products to Billing Account (design refs: iPhone 16 - 22/75,
// 2026-09-19) — Products is no longer a top-level tab destination, but stays reachable
// from Vendor Details' PRODUCTS button (VendorDetailsScreen), unchanged.
const TABS = [
  { key: 'home', route: 'VendorHome', icon: 'home', label: 'Home' },
  { key: 'history', route: 'VendorHistory', icon: 'calendar', label: 'Dashboard' },
  { key: 'details', route: 'VendorDetails', icon: 'storefront', label: 'Seller Details' },
  // Billing Account tab hidden from the footer (2026-10-01) -- VendorAccountsScreen and
  // VendorAccountHistoryScreen are unchanged and still reachable directly if something else
  // links to them, they just aren't a tab destination here anymore.
  // { key: 'accounts', route: 'VendorAccounts', icon: 'business', label: 'Billing Account' },
  { key: 'support', route: 'VendorSupport', icon: 'headset', label: 'Support' },
];

const ACTIVE = VENDOR_GREEN;
const INACTIVE = '#8A8A8A';

export default function VendorTabBar({ navigation, active }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {TABS.map((tab) => {
        const isActive = tab.key === active;
        return (
          <TouchableOpacity
            key={tab.key}
            style={styles.tab}
            activeOpacity={0.7}
            onPress={() => !isActive && navigation.replace(tab.route)}
          >
            <Icon name={isActive ? tab.icon : `${tab.icon}-outline`} size={22} color={isActive ? ACTIVE : INACTIVE} />
            <Text style={[styles.label, { color: isActive ? ACTIVE : INACTIVE }]} numberOfLines={1}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#EAEAEA',
    paddingTop: 10,
    backgroundColor: '#FFFFFF',
  },
  tab: { flex: 1, alignItems: 'center', gap: 4 },
  label: { fontSize: 10, fontWeight: '600' },
});
