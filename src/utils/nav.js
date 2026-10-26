import { CommonActions } from "@react-navigation/native";

// Land on `to` with a finished flow's screens dropped from the stack (2026-08-01).
//
// `navigation.navigate(name)` only walks BACK to a screen that is already in the stack —
// when it isn't (Create Donation is opened from the Create New sheet, not from the
// donations list) it PUSHES instead, leaving the wizard sitting underneath. Android back
// then walked step by step back into a form that had already been published, which is the
// bug the client hit on Create Donation. `popTo` is no better: when the target is absent it
// only replaces the current screen, so step 1 of a two-step wizard still survives.
//
// `from` is the flow's FIRST screen; everything from it upward is removed. Omit it to drop
// the whole stack back to the root (what the success screens' popToTop already did). Pass an
// array when a flow has more than one entry point (KYC is reached either through the
// identity wizard or straight from the bank screen) — the earliest one present wins.
// A `from` that isn't in the stack falls back to plain push behaviour rather than throwing.
// Kept route objects are passed through untouched — they keep their keys, so the screens
// below are not remounted.
export function finishFlow(navigation, to, { from, params } = {}) {
  const routes = navigation.getState().routes;
  const names = from == null ? [] : [].concat(from);
  const cut = names.length ? routes.findIndex((r) => names.includes(r.name)) : 1;
  const keep = cut < 0 ? routes : routes.slice(0, cut);
  navigation.dispatch(
    CommonActions.reset({
      index: keep.length,
      routes: [...keep, { name: to, params }],
    }),
  );
}
