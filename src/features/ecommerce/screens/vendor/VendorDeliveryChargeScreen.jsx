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

// Seller's "Edit Delivery Charges" (2026-11-30), opened from VendorProfileScreen. Saves only the
// store's delivery charge (PUT /vendors/:id/delivery-charge) -- nothing else on the store. The new
// amount applies to future orders; placed orders keep the charge they were placed with.
const MAX_CHARGE = 10000;

const currentCharge = (v) => (v?.free_delivery === 1 || !Number(v?.delivery_charge) ? 0 : Number(v.delivery_charge));

export function validateDeliveryCharge(value) {
  const s = String(value ?? "").trim();
  if (!s) return "Enter a delivery charge (0 for free delivery)";
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return "Enter a valid amount with up to 2 decimals";
  if (Number(s) > MAX_CHARGE) return `Delivery charge can't be more than ₹${MAX_CHARGE}`;
  return null;
}

export default function VendorDeliveryChargeScreen({ navigation, route }) {
  const vendor = route?.params?.vendor;
  const current = currentCharge(vendor);
  const [charge, setCharge] = useState(String(current));
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!vendor?.id) return showToast("Store not found");
    const error = validateDeliveryCharge(charge);
    if (error) return showToast(error);
    const amount = Number(charge.trim());
    setSaving(true);
    try {
      await vendorsApi.updateDeliveryCharge(vendor.id, amount);
      await confirm({
        title: "Delivery charges updated",
        message:
          (amount > 0 ? `Your delivery charge is now ₹${amount}.` : "Your store now offers free delivery.") +
          " It applies to new orders; orders already placed keep their original delivery charge.",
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
        title="Edit Delivery Charges"
        subtitle={`Current: ${current > 0 ? `₹${current}` : "Free Delivery"}`}
        accentColor={VENDOR_GREEN}
      />
      <FormScreen style={form.scroll}>
        <TextField
          label="Delivery Charge (₹)"
          required
          value={charge}
          onChangeText={(v) => {
            // Digits and one decimal point, at most 2 decimals.
            const cleaned = v.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1");
            const [whole, dec] = cleaned.split(".");
            setCharge(dec !== undefined ? `${whole}.${dec.slice(0, 2)}` : whole);
          }}
          placeholder="Enter 0 for free delivery"
          keyboardType="decimal-pad"
          maxLength={8}
        />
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
