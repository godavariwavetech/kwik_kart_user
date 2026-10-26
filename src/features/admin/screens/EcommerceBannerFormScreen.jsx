import React, { useState } from "react";
import { launchImageLibrary } from "react-native-image-picker";
import Screen from "../../../components/ui/Screen";
import FormScreen from "../../../components/ui/FormScreen";
import Button from "../../../components/ui/Button";
import { FooterBar } from "../../onboarding/components/createEventUi";
import { FormHeader, TextField, ImageField, NoteCard, form } from "../../../components/ui/adminForm";
import { t } from "../../../i18n";
import { showToast } from "../../../utils/toast";
import * as bannersApi from "../../../api/endpoints/ecommerceBanners";

// Add / edit a banner. `banner_image` is sent as a base64 data URI, same as prasadam's
// `image_url` — middleware/media.js swaps it for an S3 URL before the controller runs.
export default function EcommerceBannerFormScreen({ navigation, route }) {
  const { orgId, banner } = route.params || {};
  const [bannerImage, setBannerImage] = useState(banner?.banner_image || null);
  const [title, setTitle] = useState(banner?.title || "");
  const [saving, setSaving] = useState(false);

  const pickImage = async () => {
    const r = await launchImageLibrary({
      mediaType: "photo",
      includeBase64: true,
      maxWidth: 1200,
      maxHeight: 1200,
      quality: 0.8,
    });
    const asset = r.assets?.[0];
    if (asset?.base64) setBannerImage(`data:${asset.type || "image/jpeg"};base64,${asset.base64}`);
  };

  const save = async () => {
    if (!bannerImage) return showToast(t("ecommerceBanners.imageRequired"));
    setSaving(true);
    try {
      const payload = { banner_image: bannerImage, title: title.trim() || null };
      if (banner?.id) await bannersApi.update(banner.id, payload);
      else await bannersApi.create(orgId, payload);
      showToast(t(banner?.id ? "ecommerceBanners.updated" : "ecommerceBanners.created"));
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
        title={t(banner?.id ? "ecommerceBanners.editTitle" : "ecommerceBanners.addTitle")}
        subtitle={t("ecommerceBanners.formSub")}
      />
      <FormScreen style={form.scroll}>
        <ImageField
          label={t("ecommerceBanners.image")}
          uri={bannerImage}
          cta={t(bannerImage ? "admin.changeImage" : "ecommerceBanners.imageCta")}
          meta={t("admin.imageMeta")}
          onPress={pickImage}
        />
        <TextField
          label={t("ecommerceBanners.bannerTitle")}
          value={title}
          onChangeText={setTitle}
          placeholder={t("ecommerceBanners.bannerTitlePh")}
          maxLength={255}
        />
        <NoteCard title={t("createEvent.noteTitle")} body={t("ecommerceBanners.formNote")} />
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
