import React, { useState } from "react";
import Screen from "../../../../components/ui/Screen";
import FormScreen from "../../../../components/ui/FormScreen";
import Button from "../../../../components/ui/Button";
import { FooterBar } from "../../../onboarding/components/createEventUi";
import { FormHeader, TextField, NoteCard, form } from "../../../../components/ui/adminForm";
import { t } from "../../../../i18n";
import { showToast, confirm } from "../../toast";
import * as vendorsApi from "../../../../api/endpoints/vendors";
import { VENDOR_GREEN } from "./vendorMock";
import { INDIA_DELIVERY_DAYS, coverageOf, indiaChargeError, indiaChargeOf, usesIndia, usesRadius } from "../../deliveryCoverage";

// Seller's "Edit Delivery Charges" (2026-11-30), opened from VendorProfileScreen. Saves only the
// store's delivery charges (PUT /vendors/:id/delivery-charge) -- nothing else on the store. The new
// amount applies to future orders; placed orders keep the charge they were placed with.
// 2026-12-19: one field per coverage the seller has on -- Within Delivery Radius
// (vendors_t.delivery_charge) and/or Across India (vendors_t.india_delivery_charge), never mixed.
const MAX_CHARGE = 10000;

const currentCharge = (v) => (v?.free_delivery === 1 || !Number(v?.delivery_charge) ? 0 : Number(v.delivery_charge));
const moneyText = (n) => (n > 0 ? `₹${n}` : "Free Delivery");

// Digits and one decimal point, at most 2 decimals.
const cleanAmount = (v) => {
  const cleaned = v.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1");
  const [whole, dec] = cleaned.split(".");
  return dec !== undefined ? `${whole}.${dec.slice(0, 2)}` : whole;
};

export function validateDeliveryCharge(value) {
  const s = String(value ?? "").trim();
  if (!s) return "Enter a delivery charge (0 for free delivery)";
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return "Enter a valid amount with up to 2 decimals";
  if (Number(s) > MAX_CHARGE) return `Delivery charge can't be more than ₹${MAX_CHARGE}`;
  return null;
}

export default function VendorDeliveryChargeScreen({ navigation, route }) {
  const vendor = route?.params?.vendor;
  const coverage = coverageOf(vendor);
  const radiusOn = usesRadius(coverage);
  const indiaOn = usesIndia(coverage);
  const both = radiusOn && indiaOn;
  const current = currentCharge(vendor);
  const currentIndia = indiaChargeOf(vendor); // '' = not set yet
  const [charge, setCharge] = useState(String(current));
  const [indiaCharge, setIndiaCharge] = useState(currentIndia);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!vendor?.id) return showToast("Store not found");
    const error = radiusOn ? validateDeliveryCharge(charge) : null;
    if (error) return showToast(error);
    const indiaError = indiaOn ? indiaChargeError(indiaCharge) : null;
    if (indiaError) return showToast(indiaError);
    const amount = radiusOn ? Number(charge.trim()) : undefined;
    const indiaAmount = indiaOn ? Number(indiaCharge.trim()) : undefined;
    setSaving(true);
    try {
      await vendorsApi.updateDeliveryCharge(vendor.id, amount, indiaAmount);
      let summary;
      if (both) summary = `Within Delivery Radius: ${moneyText(amount)}. Across India: ${moneyText(indiaAmount)}.`;
      else if (indiaOn) summary = `Your Across India delivery charge is now ${moneyText(indiaAmount)}.`;
      else summary = amount > 0 ? `Your delivery charge is now ₹${amount}.` : "Your store now offers free delivery.";
      await confirm({
        title: "Delivery charges updated",
        message: `${summary} It applies to new orders; orders already placed keep their original delivery charge.`,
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

  const indiaCurrentText = currentIndia === "" ? "Not set" : moneyText(Number(currentIndia));
  let subtitle = `Current: ${moneyText(current)}`;
  if (both) subtitle = `Current: ${moneyText(current)} (radius) · ${indiaCurrentText} (Across India)`;
  else if (indiaOn) subtitle = `Current: ${indiaCurrentText}`;

  return (
    <Screen padded={false} bg="#FFFFFF">
      <FormHeader title="Edit Delivery Charges" subtitle={subtitle} accentColor={VENDOR_GREEN} />
      <FormScreen style={form.scroll}>
        {radiusOn ? (
          <TextField
            label={both ? "Within Delivery Radius Charge (₹)" : "Delivery Charge (₹)"}
            required
            value={charge}
            onChangeText={(v) => setCharge(cleanAmount(v))}
            placeholder="Enter 0 for free delivery"
            keyboardType="decimal-pad"
            maxLength={8}
          />
        ) : null}
        {indiaOn ? (
          <TextField
            label="Across India Delivery Charge (₹)"
            required
            value={indiaCharge}
            onChangeText={(v) => setIndiaCharge(cleanAmount(v))}
            placeholder="Enter 0 for free delivery"
            keyboardType="decimal-pad"
            maxLength={8}
          />
        ) : null}
        {indiaOn ? (
          <NoteCard
            title="Across India orders"
            body={`Customers ${both ? "outside your delivery radius " : ""}pay the Across India charge, get delivery ${INDIA_DELIVERY_DAYS} days after ordering, and pay Cash on Delivery.`}
            icon="globe-outline"
            accentColor={VENDOR_GREEN}
            badgeBg="#EAF7EC"
          />
        ) : null}
        <NoteCard
          title="Applies to new orders"
          body="The updated delivery charge is used for orders placed from now on. Orders already placed keep their original delivery charge."
          icon="information-circle-outline"
          accentColor={VENDOR_GREEN}
          badgeBg="#EAF7EC"
        />
      </FormScreen>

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
