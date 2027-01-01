// An exhibition contest's stalls can belong to different stores, and each store has its own cart (orders are placed one
// store at a time). Which one its Cart tab opens: the cart already open when it holds something from these stalls, else
// the one added to last. null = nothing from these stalls is in any cart.
export function contestCartOrg(items, vendorIds, currentOrgId) {
  const mine = (items || []).filter((i) => vendorIds.includes(Number(i.vendor_id)));
  if (mine.some((i) => Number(i.org_id) === Number(currentOrgId))) return Number(currentOrgId);
  return mine.length ? Number(mine.reduce((a, b) => (b.id > a.id ? b : a)).org_id) : null;
}
