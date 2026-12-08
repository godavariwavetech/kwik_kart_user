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

// Automatic notifications (2026-12-08, backend utils/notificationRules.js scenario 2) add 'order'
// (rate your order: action_id = the order), 'cart' (items left in the cart) and 'contest'
// (action_id = the contest). Any other action still opens the store, now with a label.
export function actionLabel(n) {
  if (n?.action_type === "product") return "View product";
  if (n?.action_type === "category") return "Shop now";
  if (n?.action_type === "order" && validId(n.action_id)) return "View order";
  if (n?.action_type === "cart") return "View cart";
  if (n?.action_type === "contest" && validId(n.action_id)) return "View contest";
  return n?.action_type ? "Open store" : null;
}

const validId = (v) => Number.isInteger(Number(v)) && Number(v) > 0;

export function openNotificationAction(navigation, dispatch, activeOrgId, n) {
  if (!hasAction(n)) return;
  const orgId = Number(n.org_id);
  const id = validId(n.action_id) ? Number(n.action_id) : null;
  const target =
    n.action_type === "product" && id
      ? { name: "EcommerceProductDetail", params: { id } }
      : n.action_type === "category" && id
        ? { name: "EcommerceCategory", params: { categoryId: id, orgId, label: n.title } }
        : n.action_type === "order" && id
          ? { name: "EcommerceOrderDetails", params: { id } }
          : n.action_type === "cart"
            ? { name: "EcommerceCheckout", params: undefined }
            : n.action_type === "contest" && id
              ? { name: "UserFashionContestDetail", params: { orgId, id } }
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
