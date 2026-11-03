import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import * as staffApi from "../../api/endpoints/staff";

// What the signed-in user may do in each Super Mart they belong to (2026-11-02 staff roles),
// from GET /orgs/:id/my-access. Deliberately NOT persisted (store/index.js whitelists auth and
// ecommerce only): it is re-fetched on boot, on returning to the foreground, on admin Home focus
// and after any PERMISSION_DENIED response, so a role change by the store admin shows up without
// a re-login. The backend enforces every permission regardless of what is cached here.

export const fetchAccess = createAsyncThunk("access/fetch", async (orgId, { rejectWithValue }) => {
  try {
    const res = await staffApi.myAccess(orgId);
    return { orgId, access: res.data };
  } catch (e) {
    return rejectWithValue({ orgId, message: e.message });
  }
});

const accessSlice = createSlice({
  name: "access",
  initialState: { byOrg: {} },
  reducers: {
    setAccess(state, action) {
      const { orgId, access } = action.payload;
      state.byOrg[orgId] = access;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchAccess.fulfilled, (s, a) => {
        s.byOrg[a.payload.orgId] = a.payload.access;
      })
      .addCase(fetchAccess.rejected, (s, a) => {
        // Network trouble keeps the last known answer; with none, the app treats it as "no
        // staff access" and the server still refuses anything not granted.
        const orgId = a.payload?.orgId;
        if (orgId && !s.byOrg[orgId]) s.byOrg[orgId] = null;
      })
      .addCase("auth/logout", () => ({ byOrg: {} }));
  },
});

export const { setAccess } = accessSlice.actions;
export default accessSlice.reducer;
