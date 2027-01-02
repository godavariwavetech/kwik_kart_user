import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { launchImageLibrary } from "react-native-image-picker";
import DateTimePicker from "@react-native-community/datetimepicker";
import ReturnPolicyFields from "../../components/ReturnPolicyFields";
import { returnSettingsOf, returnSettingsError, returnSettingsPayload } from "../../returnSettings";
import Screen from "../../../../components/ui/Screen";
import FormScreen from "../../../../components/ui/FormScreen";
import Button from "../../../../components/ui/Button";
import { FooterBar } from "../../../onboarding/components/createEventUi";
import {
  FormHeader,
  TextField,
  PickerField,
  ImageField,
  SelectField,
  FieldLabel,
  NoteCard,
  form,
} from "../../../../components/ui/adminForm";
import { t } from "../../../../i18n";
import { showToast, confirm } from "../../toast";
import * as vendorsApi from "../../../../api/endpoints/vendors";
import * as ecommerceApi from "../../../../api/endpoints/ecommerce";
import * as tryBuyApi from "../../../../api/endpoints/tryBuy";
import TryBuyConfigSection, {
  initTryBuyValue,
  supportedDepartments,
  validateTryBuy,
  toTryBuySettings,
} from "../../components/TryBuyConfigSection";
import { VENDOR_GREEN } from "./vendorMock";
import { isValidDeliveryRadius } from "../../location";
import { resolveImage } from "../../imageUrl";
import DeliveryCoverageField, {
  coverageOf,
  deliveryAreaPayload,
} from "../../components/DeliveryCoverageField";
import IndiaDeliverySettings from "../../components/IndiaDeliverySettings";
import { indiaChargeError, indiaChargeOf, usesIndia, usesRadius } from "../../deliveryCoverage";
import { validateDeliveryCharge } from "./VendorDeliveryChargeScreen";

const EMPTY = {
  business_name: "",
  category: "",
  contact_name: "",
  mobile: "",
  email: "",
  address: "",
  city: "",
};

// "18:30:00" (server) <-> Date (picker) — same helpers as PrasadamFormScreen's distribution
// window. Only the clock part matters, so the date is arbitrary.
const toDate = (hhmm) => {
  if (!hhmm) return null;
  const [h, m] = String(hhmm).split(":");
  const d = new Date();
  d.setHours(Number(h) || 0, Number(m) || 0, 0, 0);
  return d;
};
const toHHMM = (d) =>
  d ? `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` : null;

// New vendor lands pending (approval_status 1) — Super Admin approves/rejects from the Angular
// dashboard's Ecommerce Vendors page. Editing an existing vendor (`vendor` route param) doesn't
// touch approval_status — vendorsModel.update's WRITABLE list excludes it on purpose.
export default function VendorFormScreen({ navigation, route }) {
  const { orgId, vendor } = route.params || {};
  const [f, setF] = useState(() =>
    vendor
      ? {
          business_name: vendor.business_name || "",
          category: vendor.category || "",
          contact_name: vendor.contact_name || "",
          mobile: vendor.mobile || "",
          email: vendor.email || "",
          address: vendor.address || "",
          city: vendor.city || "",
        }
      : EMPTY,
  );
  const [image, setImage] = useState(vendor?.image_url || null);
  const [openTime, setOpenTime] = useState(() => toDate(vendor?.open_time));
  const [closeTime, setCloseTime] = useState(() => toDate(vendor?.close_time));
  const [picker, setPicker] = useState(null); // "open" | "close" | null
  // Store location + delivery radius (2026-10-01) -- same registration-extra fields
  // VendorRegistrationForm's self-registration already collects, now settable from the
  // org-admin's own add/edit form too. latitude/longitude are null until a pin is actually
  // dropped via EcommerceMapSelection (the same Super Mart map the address form uses) --
  // optional, address above stays the free-text field either way.
  const [latitude, setLatitude] = useState(vendor?.latitude ?? null);
  const [longitude, setLongitude] = useState(vendor?.longitude ?? null);
  const [radius, setRadius] = useState(vendor?.delivery_radius_km != null ? String(vendor.delivery_radius_km) : "");
  // Within Delivery Radius (the radius above) or Across India (2026-12-01).
  const [coverage, setCoverage] = useState(() => coverageOf(vendor));
  // Across India delivery charge (2026-12-18) -- separate from the radius charge.
  const [indiaCharge, setIndiaCharge] = useState(() => indiaChargeOf(vendor));
  // Within Delivery Radius delivery charge (2026-12-19), shown under the radius. Saved through the
  // same endpoint as Edit Delivery Charges; blank = leave it as it is (a new seller: free).
  const initialRadiusCharge = vendor
    ? vendor.free_delivery === 1 || !Number(vendor.delivery_charge)
      ? "0"
      : String(Number(vendor.delivery_charge))
    : "";
  const [radiusCharge, setRadiusCharge] = useState(initialRadiusCharge);
  const [saving, setSaving] = useState(false);
  // Return settings. The row passed in by the lists doesn't carry them, so an existing store's are
  // loaded here; a choice already made on screen is never overwritten.
  const [returns, setReturns] = useState(() => returnSettingsOf(vendor));
  useEffect(() => {
    if (!vendor?.id) return;
    vendorsApi
      .get(vendor.id)
      .then((r) => setReturns((cur) => (cur.enabled == null ? returnSettingsOf(r.data.vendor) : cur)))
      .catch((e) => showToast(e.message));
  }, [vendor?.id]);
  const [categories, setCategories] = useState(null);
  const resolvedOrgId = orgId || vendor?.org_id;

  // Try & Buy (2026-11-21), Edit only: the store's saved per-department setting. A new seller
  // added here has no store type of its own yet -- its settings are set from Edit afterwards.
  const [tryBuyDepts, setTryBuyDepts] = useState([]);
  const [tryBuyValue, setTryBuyValue] = useState({});
  const [tryBuyLoading, setTryBuyLoading] = useState(!!vendor?.id);
  const [tryBuyLoadFailed, setTryBuyLoadFailed] = useState(false);
  // One common on/off + charge (2026-11-12), the same as Create Store sets it -- unless this
  // store's departments were saved with different values, which then stay editable one by one
  // so nothing is overwritten without the seller seeing it.
  const [tryBuyCommon, setTryBuyCommon] = useState(true);

  useEffect(() => {
    if (!vendor?.id) return;
    tryBuyApi
      .getStoreSettings(vendor.id)
      .then((r) => {
        const depts = r.data.departments || [];
        const value = initTryBuyValue(depts);
        const rows = Object.values(value);
        setTryBuyDepts(depts);
        setTryBuyValue(value);
        setTryBuyCommon(
          rows.every((row) => row.enabled === rows[0].enabled && String(row.charge) === String(rows[0].charge)),
        );
      })
      .catch(() => setTryBuyLoadFailed(true))
      .finally(() => setTryBuyLoading(false));
  }, [vendor?.id]);

  // Same platform taxonomy (ecommerce_categories_t) the seller picked from at registration
  // (VendorRegistrationForm / AdminVendorRegistrationForm), so vendor.category always matches an
  // option. Was the org-admin-only /orgs/:id/ecommerce_categories list, which 403s for a seller
  // editing their own profile -- the .catch then emptied the picker (2026-10-12).
  useEffect(() => {
    ecommerceApi
      .listCategories()
      .then((r) => setCategories(r.data.categories || []))
      .catch(() => setCategories([]));
  }, []);

  // MapSelectionScreen's Confirm Location hands the pick back via navigate(..., merge: true) on
  // THIS route, so it arrives as route.params -- same consume-then-clear pattern as
  // CreateMatrimonyMeetupScreen's own effect.
  useEffect(() => {
    if (!route?.params?.selectedCoordinates) return;
    const { selectedAddress, selectedCoordinates, selectedCity } = route.params;
    setLatitude(selectedCoordinates.latitude);
    setLongitude(selectedCoordinates.longitude);
    if (selectedAddress) set({ address: selectedAddress });
    if (selectedCity) set({ city: selectedCity });
    navigation.setParams({ selectedAddress: undefined, selectedCoordinates: undefined, selectedCity: undefined, selectedState: undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route?.params?.selectedCoordinates]);

  const set = (patch) => setF((cur) => ({ ...cur, ...patch }));

  const pickImage = async () => {
    const r = await launchImageLibrary({
      mediaType: "photo",
      includeBase64: true,
      maxWidth: 1200,
      maxHeight: 1200,
      quality: 0.8,
    });
    const asset = r.assets?.[0];
    if (asset?.base64) setImage(`data:${asset.type || "image/jpeg"};base64,${asset.base64}`);
  };

  const save = async () => {
    const businessName = f.business_name.trim();
    const mobile = f.mobile.trim();
    if (!businessName || !mobile) return showToast(t("auth.fillRequired"));
    // Delivery radius (2026-10-05): required -- km from the store's location this seller
    // delivers to, which decides Super Mart serviceability. Not needed Across India (2026-12-01).
    if (usesRadius(coverage) && !isValidDeliveryRadius(radius)) {
      return showToast("Enter a delivery radius in km (more than 0)");
    }
    const radiusChargeError =
      usesRadius(coverage) && radiusCharge.trim() ? validateDeliveryCharge(radiusCharge) : null;
    if (radiusChargeError) return showToast(radiusChargeError);
    const indiaError = usesIndia(coverage) ? indiaChargeError(indiaCharge) : null;
    if (indiaError) return showToast(indiaError);
    const tryBuyError = validateTryBuy(tryBuyDepts, tryBuyValue, tryBuyCommon);
    if (tryBuyError) return showToast(tryBuyError);
    const returnsError = returnSettingsError(returns);
    if (returnsError) return showToast(returnsError);
    setSaving(true);
    try {
      const payload = {
        business_name: businessName,
        category: f.category.trim() || null,
        contact_name: f.contact_name.trim() || null,
        mobile,
        email: f.email.trim() || null,
        address: f.address.trim() || null,
        city: f.city.trim() || null,
        image_url: image,
        open_time: toHHMM(openTime),
        close_time: toHHMM(closeTime),
        ...returnSettingsPayload(returns),
        latitude: latitude ?? undefined,
        longitude: longitude ?? undefined,
        ...deliveryAreaPayload(coverage, radius),
        ...(usesIndia(coverage) ? { india_delivery_charge: indiaCharge.trim() } : {}),
      };
      const radiusAmount = usesRadius(coverage) && radiusCharge.trim() ? Number(radiusCharge.trim()) : null;
      if (vendor?.id) {
        await vendorsApi.update(vendor.id, payload);
        // Within Delivery Radius charge -- only when changed.
        if (radiusAmount !== null && radiusCharge.trim() !== initialRadiusCharge) {
          await vendorsApi.updateDeliveryCharge(vendor.id, radiusAmount);
        }
      } else {
        await vendorsApi.create(resolvedOrgId, {
          ...payload,
          ...(radiusAmount !== null
            ? { free_delivery: radiusAmount === 0, delivery_charge: radiusAmount > 0 ? radiusAmount : undefined }
            : {}),
        });
      }
      // Try & Buy settings have their own endpoint -- only sent when this store has departments
      // that support it, so other store settings are never touched by it.
      if (vendor?.id && supportedDepartments(tryBuyDepts).length) {
        await tryBuyApi.saveStoreSettings(vendor.id, toTryBuySettings(tryBuyDepts, tryBuyValue));
      }
      // A toast alone was easy to miss right before the screen navigates away — this needs an
      // explicit tap so the admin is certain the save went through before leaving the form.
      await confirm({
        title: t(vendor?.id ? "vendors.updatedTitle" : "vendors.submittedTitle"),
        message: t(vendor?.id ? "vendors.updated" : "vendors.submitted"),
        confirmText: t("common.ok"),
        blocking: true,
      });
      navigation.goBack();
    } catch (e) {
      showToast(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen padded={false} bg="#FFFFFF">
      <FormHeader
        title={t(vendor?.id ? "vendors.editTitle" : "vendors.formTitle")}
        subtitle={t("vendors.formSub")}
        accentColor={VENDOR_GREEN}
      />
      <FormScreen style={form.scroll}>
        <TextField
          label={t("vendors.businessName")}
          required
          value={f.business_name}
          onChangeText={(v) => set({ business_name: v })}
          placeholder={t("vendors.businessNamePh")}
          maxLength={255}
        />
        <ImageField
          label={t("vendors.storeImage")}
          uri={resolveImage(image)}
          cta={t(image ? "admin.changeImage" : "vendors.storeImageCta")}
          meta={t("admin.imageMeta")}
          onPress={pickImage}
        />
        {/* Category hidden on Edit Seller (2026-11-07) -- the saved category is still sent
            unchanged in the payload. Only Add Seller shows the picker / "no categories" note. */}
        {vendor?.id ? null : categories && categories.length === 0 ? (
          <NoteCard
            title={t("vendors.categoryNoneTitle")}
            body={t("vendors.categoryNoneBody")}
            icon="pricetag-outline"
            accentColor={VENDOR_GREEN}
            badgeBg="#EAF7EC"
          />
        ) : (
          <PickerField
            label={t("vendors.category")}
            value={f.category || null}
            placeholder={t("vendors.categoryPh")}
            options={[
              ...(f.category && !(categories || []).some((c) => c.name === f.category) ? [f.category] : []),
              ...(categories || []).map((c) => c.name),
            ]}
            onSelect={(v) => set({ category: v })}
            icon={null}
            accentColor={VENDOR_GREEN}
          />
        )}
        <TextField
          label={t("vendors.contactName")}
          value={f.contact_name}
          onChangeText={(v) => set({ contact_name: v })}
          placeholder={t("vendors.contactNamePh")}
          maxLength={100}
        />
        <TextField
          label={t("vendors.mobile")}
          required
          value={f.mobile}
          onChangeText={(v) => set({ mobile: v.replace(/[^0-9]/g, "") })}
          placeholder={t("vendors.mobilePh")}
          keyboardType="number-pad"
          maxLength={15}
        />
        <TextField
          label={t("vendors.email")}
          value={f.email}
          onChangeText={(v) => set({ email: v })}
          placeholder={t("vendors.emailPh")}
          keyboardType="email-address"
          autoCapitalize="none"
          maxLength={255}
        />
        <TextField
          label={t("vendors.address")}
          value={f.address}
          onChangeText={(v) => set({ address: v })}
          placeholder={t("vendors.addressPh")}
          multiline
        />
        <TextField
          label={t("vendors.city")}
          value={f.city}
          onChangeText={(v) => set({ city: v })}
          placeholder={t("vendors.cityPh")}
          maxLength={100}
        />
        <SelectField
          label="Store Location"
          icon="location-outline"
          value={latitude != null ? f.address || "Store location selected" : null}
          placeholder="Select on Maps"
          onPress={() =>
            navigation.navigate("EcommerceMapSelection", {
              targetRoute: "VendorForm",
              initialCoordinates: latitude != null && longitude != null ? { latitude, longitude } : undefined,
            })
          }
          onClear={() => {
            setLatitude(null);
            setLongitude(null);
          }}
        />
        <DeliveryCoverageField
          value={coverage}
          onChange={setCoverage}
          accent={VENDOR_GREEN}
          title={<FieldLabel required>Delivery Coverage</FieldLabel>}
          indiaChildren={
            <IndiaDeliverySettings charge={indiaCharge} onChangeCharge={setIndiaCharge} accent={VENDOR_GREEN} />
          }
        >
          <TextField
            label="Delivery Radius (km from store)"
            value={radius}
            onChangeText={(v) => setRadius(v.replace(/[^0-9.]/g, "").slice(0, 5))}
            placeholder="e.g. 5"
            keyboardType="decimal-pad"
            required
          />
          <TextField
            label="Delivery Charge (₹)"
            value={radiusCharge}
            onChangeText={(v) => {
              // Digits and one decimal point, at most 2 decimals.
              const cleaned = v.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1");
              const [whole, dec] = cleaned.split(".");
              setRadiusCharge(dec !== undefined ? `${whole}.${dec.slice(0, 2)}` : whole);
            }}
            placeholder="Enter 0 for free delivery"
            keyboardType="decimal-pad"
            maxLength={8}
          />
        </DeliveryCoverageField>

        <FieldLabel>{t("vendors.timings")}</FieldLabel>
        <View style={form.row2}>
          <SelectField
            style={form.col}
            icon="time-outline"
            value={toHHMM(openTime)}
            placeholder={t("vendors.timingsOpen")}
            onPress={() => setPicker("open")}
            onClear={() => setOpenTime(null)}
          />
          <SelectField
            style={form.col}
            icon="time-outline"
            value={toHHMM(closeTime)}
            placeholder={t("vendors.timingsClose")}
            onPress={() => setPicker("close")}
            onClear={() => setCloseTime(null)}
          />
        </View>

        <View style={{ marginTop: 16 }}>
          <ReturnPolicyFields value={returns} onChange={setReturns} accent={VENDOR_GREEN} />
        </View>

        {vendor?.id ? (
          <View style={{ marginTop: 16 }}>
            <TryBuyConfigSection
              departments={tryBuyDepts}
              value={tryBuyValue}
              onChange={setTryBuyValue}
              loading={tryBuyLoading}
              accent={VENDOR_GREEN}
              common={tryBuyCommon}
            />
            {tryBuyLoadFailed ? (
              <NoteCard
                title="Try & Buy settings unavailable"
                body="They couldn't be loaded right now. Other changes can still be saved."
                icon="alert-circle-outline"
                accentColor={VENDOR_GREEN}
                badgeBg="#EAF7EC"
              />
            ) : null}
          </View>
        ) : null}

        {/* "Goes to the Super Admin for review" only applies to a new seller, so it's hidden on Edit. */}
        {!vendor?.id ? (
          <NoteCard title={t("createEvent.noteTitle")} body={t("vendors.formNote")} />
        ) : null}
      </FormScreen>

      {picker ? (
        <DateTimePicker
          value={(picker === "open" ? openTime : closeTime) || new Date()}
          mode="time"
          is24Hour
          onChange={(e, d) => {
            const which = picker;
            setPicker(null);
            if (!d) return;
            if (which === "open") setOpenTime(d);
            else setCloseTime(d);
          }}
        />
      ) : null}

      <FooterBar>
        <Button
          title={saving ? t("common.saving") : t("common.save")}
          onPress={save}
          disabled={saving}
          style={[form.cta, { backgroundColor: VENDOR_GREEN }]}
        />
      </FooterBar>
    </Screen>
  );
}
