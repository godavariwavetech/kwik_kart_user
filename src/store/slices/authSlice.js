import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import * as authApi from "../../api/endpoints/auth";

export const verifyOtp = createAsyncThunk(
  "auth/verifyOtp",
  async ({ mobile, otp }, { rejectWithValue }) => {
    try {
      const res = await authApi.verifyOtp(mobile, otp);
      return res.data; // { token, user }
    } catch (e) {
      return rejectWithValue(e.message);
    }
  },
);

export const completeProfile = createAsyncThunk(
  "auth/completeProfile",
  async (fields, { rejectWithValue }) => {
    try {
      const res = await authApi.completeProfile(fields);
      return res.data; // { user }
    } catch (e) {
      return rejectWithValue(e.message);
    }
  },
);

export const updateProfile = createAsyncThunk(
  "auth/updateProfile",
  async (fields, { rejectWithValue }) => {
    try {
      const res = await authApi.updateProfile(fields);
      return res.data; // { user }
    } catch (e) {
      return rejectWithValue(e.message);
    }
  },
);

export const fetchMe = createAsyncThunk("auth/fetchMe", async (_, { rejectWithValue }) => {
  try {
    const res = await authApi.getMe();
    return res.data; // { user }
  } catch (e) {
    return rejectWithValue(e.message);
  }
});

export const savePreferences = createAsyncThunk(
  "auth/savePreferences",
  async (rolePreference, { rejectWithValue }) => {
    try {
      const res = await authApi.setPreferences(rolePreference);
      return res.data; // { user }
    } catch (e) {
      return rejectWithValue(e.message);
    }
  },
);

const initialState = {
  token: null,
  user: null,
  status: "idle",
  error: null,
  activeEventId: null,
  // Event creators land on the AdminDashboard (Figma Home Page 2439:2552) instead
  // of the member hub — required for drafts, which the hub's /home endpoint 404s.
  // Persisted and OWNED BY THE USER (2026-07-25): switching to member view sticks across
  // relaunches. It used to be re-derived from can_manage_any on every cold start, so an
  // admin who chose the devotee hub was thrown back to the dashboard on the next launch.
  adminMode: false,
  // The manage rights we last saw for this account. The dashboard is forced on only when
  // this CHANGES — a fresh login (reset to null below) or the moment an admin approves a
  // role. While it's unchanged, adminMode is whatever the user last chose.
  lastCanManage: null,
  // Mart-only flow (2026-09-25): which org's storefront/cart/admin the app is currently
  // scoped to, mirroring activeEventId's persisted-selection pattern. Set on login/org-pick
  // (RootNavigator's boot resolution, SwitchOrganization's "Switch", CreateYourStore's
  // success) and read by MartHome/EcommerceScreen instead of route params.
  activeOrgId: null,
  // orgId -> is it a Fashion (Clothing) store (2026-12). Persisted so the bottom tabs are right on
  // the very first frame of the next launch, with no "checking the store type" flash.
  fashionOrgs: {},
  // Set together with activeOrgId the one time CreateYourStore's "Continue" creates a brand-new
  // store (SuccessFullyJoined's created=true path) -- RootNavigator's homeRoute reads it once,
  // on the resulting null->set remount, to land the new owner on their store's admin dashboard
  // (EcommerceAdmin) instead of the member storefront (Ecommerce) a plain activeOrgId produces.
  // Cleared right after that first read so switching marts later (MyMarts, SwitchOrganization)
  // goes back to the member view as usual.
  justCreatedStoreOrgId: null,
  // Discovery Home (2026-12-29): true when the user chose "Visitor Home" in Switch Organizations. The
  // app then reopens on Discovery Home instead of auto-picking one of their stores. Any org switch
  // (setActiveOrg) turns it off again. Persisted with the rest of auth; missing = false.
  visitorMode: false,
  // The store that was open when the user left for Visitor Home, so "User Home" there reopens it.
  lastStoreId: null,
};

const pending = (s) => {
  s.status = "loading";
  s.error = null;
};
const rejected = (s, a) => {
  s.status = "failed";
  s.error = a.payload || "Something went wrong";
};
const userFulfilled = (s, a) => {
  s.status = "succeeded";
  if (a.payload?.user) s.user = a.payload.user;
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    setUser(state, action) {
      state.user = action.payload;
    },
    logout() {
      return initialState;
    },
    setActiveEvent(state, action) {
      state.activeEventId = action.payload;
    },
    setAdminMode(state, action) {
      state.adminMode = !!action.payload;
    },
    // Records the manage rights RootNavigator just resolved, so the next launch can tell
    // "nothing changed, honour the user's choice" from "they were just granted rights".
    setLastCanManage(state, action) {
      state.lastCanManage = !!action.payload;
    },
    clearActiveEvent(state) {
      state.activeEventId = null;
      state.adminMode = false;
      // Switching event re-decides the landing for that event.
      state.lastCanManage = null;
    },
    setActiveOrg(state, action) {
      state.activeOrgId = action.payload;
      state.visitorMode = false;
    },
    // "Visitor Home": leave the current org for Discovery Home, and stay there on the next launch.
    enterVisitorMode(state) {
      if (state.activeOrgId) state.lastStoreId = state.activeOrgId;
      state.activeOrgId = null;
      state.justCreatedStoreOrgId = null;
      state.visitorMode = true;
    },
    // Same as setActiveOrg, plus the one-shot flag homeRoute reads to land a fresh store's
    // owner on EcommerceAdmin instead of Ecommerce -- see justCreatedStoreOrgId's own comment.
    setActiveOrgJustCreated(state, action) {
      state.activeOrgId = action.payload;
      state.justCreatedStoreOrgId = action.payload;
      state.visitorMode = false;
    },
    setFashionOrg(state, action) {
      const { orgId, value } = action.payload;
      state.fashionOrgs = { ...(state.fashionOrgs || {}), [orgId]: !!value };
    },
    clearJustCreatedStore(state) {
      state.justCreatedStoreOrgId = null;
    },
    clearActiveOrg(state) {
      state.activeOrgId = null;
      state.justCreatedStoreOrgId = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(verifyOtp.pending, pending)
      .addCase(verifyOtp.fulfilled, (s, a) => {
        s.status = "succeeded";
        s.token = a.payload?.token || null;
        s.user = a.payload?.user || null;
        // Fresh login re-decides the landing screen: clearing this makes the next resolve
        // treat the server's rights as "changed", so an admin gets the dashboard even if the
        // previous session on this device ended in member view.
        s.lastCanManage = null;
        s.adminMode = false;
        // After OTP every user lands on the Visitor Home (2026-12-24): leave any previously active store and reopen
        // there next time. Their stores stay one tap away (My Stores, Switch).
        s.activeOrgId = null;
        s.justCreatedStoreOrgId = null;
        s.visitorMode = true;
      })
      .addCase(verifyOtp.rejected, rejected)
      .addCase(completeProfile.pending, pending)
      .addCase(completeProfile.fulfilled, userFulfilled)
      .addCase(completeProfile.rejected, rejected)
      .addCase(updateProfile.pending, pending)
      .addCase(updateProfile.fulfilled, userFulfilled)
      .addCase(updateProfile.rejected, rejected)
      .addCase(fetchMe.fulfilled, userFulfilled)
      .addCase(savePreferences.pending, pending)
      .addCase(savePreferences.fulfilled, userFulfilled)
      .addCase(savePreferences.rejected, rejected);
  },
});

export const {
  setUser,
  logout,
  setActiveEvent,
  setAdminMode,
  setLastCanManage,
  clearActiveEvent,
  setActiveOrg,
  enterVisitorMode,
  setActiveOrgJustCreated,
  setFashionOrg,
  clearJustCreatedStore,
  clearActiveOrg,
} = authSlice.actions;
export default authSlice.reducer;
