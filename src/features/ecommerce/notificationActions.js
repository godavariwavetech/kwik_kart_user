import { setActiveOrg } from "../../store/slices/authSlice";

// What tapping a store notification's action opens (2026-11-06). Store notifications go to a
// store's customers, so every action lands on that store's SHOPPER screens. A notification from
// another store than the active one switches to that store first (setActiveOrg) and resets the
// stack onto its storefront, so a product or category never opens inside the wrong store.
//
//   n: { org_id, action_type: null|'store'|'product'|'category', action_id, title }
export function hasAction(n) {
  return !!n?.action_type;
}

export function actionLabel(n) {
  if (n?.action_type === "product") return "View product";
  if (n?.action_type === "category") return "Shop now";
  if (n?.action_type === "store") return "Open store";
  return null;
}

export function openNotificationAction(navigation, dispatch, activeOrgId, n) {
  if (!hasAction(n)) return;
  const orgId = Number(n.org_id);
  const target =
    n.action_type === "product"
      ? { name: "EcommerceProductDetail", params: { id: Number(n.action_id) } }
      : n.action_type === "category"
        ? { name: "EcommerceCategory", params: { categoryId: Number(n.action_id), orgId, label: n.title } }
        : null;

  if (orgId && orgId !== Number(activeOrgId)) {
    dispatch(setActiveOrg(orgId));
    const routes = [{ name: "Ecommerce", params: { orgId: null, orgName: null } }];
    if (target) routes.push(target);
    navigation.reset({ index: routes.length - 1, routes });
    return;
  }
  if (target) navigation.navigate(target.name, target.params);
  else navigation.navigate("Ecommerce", { orgId: null, orgName: null });
}
