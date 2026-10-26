import React, { useState } from "react";
import Screen from "../../../components/ui/Screen";
import FormScreen from "../../../components/ui/FormScreen";
import Button from "../../../components/ui/Button";
import { FooterBar } from "../../onboarding/components/createEventUi";
import { FormHeader, TextField, NoteCard, form } from "../../../components/ui/adminForm";
import { t } from "../../../i18n";
import { showToast } from "../../../utils/toast";
import * as categoriesApi from "../../../api/endpoints/ecommerceCategories";

// Add / edit a category. Same list-screen + form-screen split as TeamFormScreen.
export default function EcommerceCategoryFormScreen({ navigation, route }) {
  const { orgId, category } = route.params || {};
  const [name, setName] = useState(category?.name || "");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed) return showToast(t("ecommerceCategories.nameRequired"));
    setSaving(true);
    try {
      if (category?.id) await categoriesApi.update(category.id, { name: trimmed });
      else await categoriesApi.create(orgId, { name: trimmed });
      showToast(t(category?.id ? "ecommerceCategories.updated" : "ecommerceCategories.created"));
      navigation.goBack();
    } catch (e) {
      showToast(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen padded={false}>
      <FormHeader
        title={t(category?.id ? "ecommerceCategories.editTitle" : "ecommerceCategories.addTitle")}
        subtitle={t("ecommerceCategories.formSub")}
      />
      <FormScreen style={form.scroll}>
        <TextField
          label={t("ecommerceCategories.name")}
          required
          value={name}
          onChangeText={setName}
          placeholder={t("ecommerceCategories.namePlaceholder")}
          maxLength={100}
        />
        <NoteCard title={t("createEvent.noteTitle")} body={t("ecommerceCategories.formNote")} />
      </FormScreen>

      <FooterBar>
        <Button
          title={saving ? t("common.saving") : t("common.save")}
          onPress={save}
          disabled={saving}
          style={form.cta}
        />
      </FooterBar>
    </Screen>
  );
}
