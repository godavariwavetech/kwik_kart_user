import React, { useEffect, useState } from "react";
import { View, Text, TextInput, ScrollView, StyleSheet } from "react-native";
import { useSelector } from "react-redux";
import Icon from "react-native-vector-icons/Ionicons";
import Screen from "../../../../components/ui/Screen";
import Press from "../../../../components/ui/Press";
import Button from "../../../../components/ui/Button";
import { colors, spacing, type, radius } from "../../../../theme";
import { showToast } from "../../toast";
import * as ecommerceApi from "../../../../api/endpoints/ecommerce";
import { ECOM } from "../../palette";

const LABELS = [
  { key: "Home", icon: "home-outline" },
  { key: "Work", icon: "briefcase-outline" },
  { key: "Other", icon: "location-outline" },
];

// "house, landmark, area" -- what address_line stores, so checkout/order/vendor screens that only
// read address_line still show the full address including the house number.
const compose = (house, landmark, area) =>
  [house.trim(), landmark.trim(), area.trim()].filter(Boolean).join(", ");

// Add/edit one saved address. "Pick on map" opens Super Mart's own green map picker
// (ecommerce/screens/user/MapSelectionScreen.jsx, route "EcommerceMapSelection"), which merges the
// selection back onto this screen's own route via targetRoute.
// Swiggy-style fields (2026-10-03): House / Flat / Floor No., Area / Street (seeded from the map
// pick), optional Landmark, receiver details and a Home / Work / Other tag. house_no and landmark
// have their own columns (2026-10-03-ecommerce-address-house-landmark.sql) so editing restores
// each field; address_line still carries the combined address.
export default function AddressFormScreen({ navigation, route }) {
  const existing = route?.params?.address;
  const user = useSelector((s) => s.auth.user);

  // New-format rows store "house, landmark, area" in address_line; strip that prefix back off so
  // the area isn't doubled on save. Older rows (before house_no existed) are just the area.
  const existingHouse = existing?.house_no || "";
  const existingLandmark = existing?.landmark || "";
  const prefix = compose(existingHouse, existingLandmark, "");
  const existingArea =
    existing?.address_line && prefix && existing.address_line.startsWith(`${prefix}, `)
      ? existing.address_line.slice(prefix.length + 2)
      : existing?.address_line || "";
  const presetLabel = !existing || ["Home", "Work"].includes(existing.label);

  const [form, setForm] = useState({
    house_no: existingHouse,
    area: existingArea,
    landmark: existingLandmark,
    city: existing?.city || "",
    state: existing?.state || "",
    pincode: existing?.pincode || "",
    contact_name: existing?.contact_name || user?.name || "",
    contact_phone: existing?.contact_phone || String(user?.mobile || "").replace(/\D/g, "").slice(-10),
    is_default: existing ? !!existing.is_default : false,
  });
  const [label, setLabel] = useState(existing ? (presetLabel ? existing.label : "Other") : "Home");
  const [customLabel, setCustomLabel] = useState(presetLabel ? "" : existing.label);
  const [latitude, setLatitude] = useState(existing?.latitude || null);
  const [longitude, setLongitude] = useState(existing?.longitude || null);
  const [saving, setSaving] = useState(false);

  // MapSelectionScreen merges selectedAddress/selectedCoordinates/selectedCity/selectedState/
  // selectedPincode onto this route's params when it pops back — fold them into the form once.
  useEffect(() => {
    const p = route.params || {};
    if (p.selectedCoordinates) {
      setLatitude(p.selectedCoordinates.latitude);
      setLongitude(p.selectedCoordinates.longitude);
      setForm((f) => ({
        ...f,
        area: p.selectedAddress || f.area,
        city: p.selectedCity || f.city,
        state: p.selectedState || f.state,
        pincode: p.selectedPincode || f.pincode,
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.params?.selectedCoordinates]);

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const save = async () => {
    if (saving) return;
    // Delivery needs the pin (delivery boy navigation, distance), so no address is saved without it.
    if (latitude == null || longitude == null) return showToast("Pick your location on the map to save this address");
    if (!form.house_no.trim()) return showToast("Enter your House / Flat / Floor No.");
    if (!form.area.trim()) return showToast("Pick your location on the map or enter the area");
    if (!form.city.trim() || !form.state.trim()) return showToast("Enter city and state");
    if (!/^\d{6}$/.test(form.pincode)) return showToast("Enter a valid 6-digit pincode");
    if (!form.contact_name.trim()) return showToast("Enter the receiver's name");
    if (!/^\d{10}$/.test(form.contact_phone)) return showToast("Enter a valid 10-digit phone number");
    setSaving(true);
    try {
      const payload = {
        label: label === "Other" ? customLabel.trim() || "Other" : label,
        house_no: form.house_no.trim(),
        landmark: form.landmark.trim(),
        address_line: compose(form.house_no, form.landmark, form.area),
        city: form.city.trim(),
        state: form.state.trim(),
        pincode: form.pincode,
        contact_name: form.contact_name.trim(),
        contact_phone: form.contact_phone,
        is_default: form.is_default,
        latitude,
        longitude,
      };
      if (existing) {
        await ecommerceApi.updateAddress(existing.id, payload);
      } else {
        await ecommerceApi.createAddress(payload);
      }
      navigation.goBack();
    } catch (e) {
      showToast(e.message);
    } finally {
      setSaving(false);
    }
  };

  const field = (key, placeholder, props = {}) => (
    <TextInput
      style={[styles.input, props.multiline && styles.inputMultiline]}
      placeholder={placeholder}
      placeholderTextColor={colors.textMuted}
      value={form[key]}
      onChangeText={(v) => set(key, v)}
      {...props}
    />
  );

  return (
    <Screen title={existing ? "Edit address" : "Add address"} back bg="#F4ECDF">
      <ScrollView
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: spacing.m, paddingTop: 2 }}
      >
        <View style={styles.card}>
        <Press
          style={styles.mapBtn}
          scale={0.97}
          onPress={() =>
            navigation.navigate("EcommerceMapSelection", {
              targetRoute: "EcommerceAddressForm",
              initialCoordinates: latitude && longitude ? { latitude, longitude } : undefined,
            })
          }
        >
          <Icon name="location-outline" size={16} color={ECOM.primary} />
          <Text style={styles.mapBtnText}>
            {latitude && longitude ? "Change location on map" : "Pick location on map"}
          </Text>
        </Press>
        {latitude == null || longitude == null ? (
          <Text style={styles.mapHint}>
            <Text style={styles.req}>* </Text>Required: pick the exact delivery location on the map
          </Text>
        ) : null}
        </View>

        <View style={styles.card}>
        <Text style={styles.sectionTitle}>Address details</Text>
        <Text style={styles.fieldLabel}>
          House / Flat / Floor No. <Text style={styles.req}>*</Text>
        </Text>
        {field("house_no", "e.g. Flat 302, 3rd Floor", { maxLength: 120 })}
        <Text style={styles.fieldLabel}>
          Apartment / Road / Area <Text style={styles.req}>*</Text>
        </Text>
        {field("area", "Filled from the map, or type it", { multiline: true })}
        <Text style={styles.fieldLabel}>Landmark (Optional)</Text>
        {field("landmark", "e.g. Near Apollo Hospital", { maxLength: 160 })}
        <View style={styles.row}>
          <View style={styles.col}>
            <Text style={styles.fieldLabel}>City</Text>
            {field("city", "City")}
          </View>
          <View style={styles.col}>
            <Text style={styles.fieldLabel}>State</Text>
            {field("state", "State")}
          </View>
        </View>
        <Text style={styles.fieldLabel}>Pincode</Text>
        {field("pincode", "6-digit pincode", {
          keyboardType: "number-pad",
          maxLength: 6,
          onChangeText: (v) => set("pincode", v.replace(/\D/g, "")),
        })}

        </View>

        <View style={styles.card}>
        <Text style={styles.sectionTitle}>Receiver details</Text>
        {field("contact_name", "Receiver's name")}
        {field("contact_phone", "Receiver's phone number", {
          keyboardType: "phone-pad",
          maxLength: 10,
          onChangeText: (v) => set("contact_phone", v.replace(/\D/g, "")),
        })}

        </View>

        <View style={styles.card}>
        <Text style={styles.sectionTitle}>Save address as</Text>
        <View style={styles.chipsRow}>
          {LABELS.map((l) => {
            const active = label === l.key;
            return (
              <Press
                key={l.key}
                style={[styles.chip, active && styles.chipActive]}
                scale={0.96}
                onPress={() => setLabel(l.key)}
              >
                <Icon name={l.icon} size={15} color={active ? ECOM.primary : colors.textMuted} />
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{l.key}</Text>
              </Press>
            );
          })}
        </View>
        {label === "Other" ? (
          <TextInput
            style={styles.input}
            placeholder="e.g. Mom's house"
            placeholderTextColor={colors.textMuted}
            value={customLabel}
            onChangeText={setCustomLabel}
            maxLength={30}
          />
        ) : null}

        <View style={styles.defaultRow}>
          <Text style={styles.defaultLabel}>Set as default address</Text>
          {/* Drawn by hand, not <Switch>: Android renders the native track semi-transparent, so on
              this white page the off state washed out to almost pure white whatever colour it got. */}
          <Press
            style={[styles.toggle, form.is_default && styles.toggleOn]}
            scale={0.95}
            onPress={() => set("is_default", !form.is_default)}
            accessibilityRole="switch"
            accessibilityState={{ checked: form.is_default }}
          >
            <View style={[styles.toggleThumb, form.is_default && styles.toggleThumbOn]} />
          </Press>
        </View>

        </View>
      </ScrollView>
      {/* Pinned to the bottom: always reachable without scrolling the form. */}
      <View style={styles.saveBar}>
        <Button title="Save address" onPress={save} loading={saving} style={{ backgroundColor: ECOM.primary, borderRadius: 999 }} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#FFFFFF", borderRadius: 18, padding: 14, marginBottom: 10,
    shadowColor: "#641E32", shadowOpacity: 0.07, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 2,
  },
  saveBar: { paddingTop: 8, paddingBottom: 6, backgroundColor: "#F4ECDF" },
  mapBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderWidth: 1.5, borderStyle: "dashed",
    borderColor: "#BD96A1", backgroundColor: "#F8ECEF", borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10,
  },
  mapBtnText: { fontSize: 13, fontWeight: "800", color: ECOM.primary },
  mapHint: { fontSize: 11, color: "#8C5A69", marginTop: 8 },
  sectionTitle: { fontSize: 14, fontWeight: "800", color: "#2B1A1F", marginBottom: 10 },
  fieldLabel: { fontSize: 11, fontWeight: "700", color: "#8C5A69", marginBottom: 4, letterSpacing: 0.3 },
  req: { color: "#B3402F" },
  input: {
    borderWidth: 1, borderColor: "#EADFD0", backgroundColor: "#FBF7F1", borderRadius: 12,
    paddingHorizontal: 12, paddingVertical: 8, fontSize: 13.5, color: "#2B1A1F", marginBottom: 10,
  },
  inputMultiline: { minHeight: 56, textAlignVertical: "top" },
  row: { flexDirection: "row", gap: spacing.s },
  col: { flex: 1 },
  chipsRow: { flexDirection: "row", gap: 10, marginBottom: 4 },
  chip: {
    flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1.5, borderColor: "#EADFD0",
    backgroundColor: "#FBF7F1", borderRadius: 999, paddingHorizontal: 13, paddingVertical: 7,
  },
  chipActive: { borderColor: ECOM.primary, backgroundColor: "#F1E3E7" },
  chipText: { fontSize: 12, fontWeight: "700", color: "#7D6F70" },
  chipTextActive: { color: ECOM.primary },
  defaultRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: "#EFE5D8" },
  defaultLabel: { fontSize: 13, color: "#2B1A1F", fontWeight: "700" },
  toggle: { width: 48, height: 28, borderRadius: 14, padding: 3, backgroundColor: "#CDBFB8", justifyContent: "center" },
  toggleOn: { backgroundColor: ECOM.primary },
  toggleThumb: {
    width: 22, height: 22, borderRadius: 11, backgroundColor: "#FFFFFF", elevation: 2,
    shadowColor: "#2B1A1F", shadowOpacity: 0.2, shadowRadius: 2, shadowOffset: { width: 0, height: 1 },
  },
  toggleThumbOn: { alignSelf: "flex-end" },
});
