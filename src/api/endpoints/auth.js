import api from "../axios";

export const sendOtp = (mobile) => api.post("/auth/send_otp", { mobile });
export const verifyOtp = (mobile, otp) => api.post("/auth/verify_otp", { mobile, otp });
export const completeProfile = (fields) => api.post("/auth/complete_profile", fields);
export const getMe = () => api.get("/auth/me");
export const updateProfile = (fields) => api.put("/auth/profile", fields);
export const registerDevice = (payload) => api.post("/auth/register_device", payload);
export const unregisterDevice = (payload) => api.post("/auth/unregister_device", payload);
export const setPreferences = (role_preference) =>
  api.put("/auth/me/preferences", { role_preference });
