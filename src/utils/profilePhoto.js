import { launchImageLibrary } from "react-native-image-picker";
import * as authApi from "../api/endpoints/auth";
import { setUser } from "../store/slices/authSlice";
import { showToast } from "./toast";

// ponytail: photo stored as a base64 data URI in users_t.profile_image (client
// decision 2026-07-18); resized to ≤512px so rows/payloads stay ~100KB. Move to
// server storage or S3 when that stops being enough.
export async function pickAndUploadPhoto(dispatch) {
  const r = await launchImageLibrary({
    mediaType: "photo",
    includeBase64: true,
    maxWidth: 512,
    maxHeight: 512,
    quality: 0.7,
  });
  const asset = r.assets?.[0];
  if (!asset?.base64) return;
  try {
    const res = await authApi.updateProfile({
      profile_image: `data:${asset.type || "image/jpeg"};base64,${asset.base64}`,
    });
    if (res.data?.user) dispatch(setUser(res.data.user));
  } catch (e) {
    showToast(e.message);
  }
}
