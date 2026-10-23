// Static build: places the order against the mock API and returns straight away -- no payment
// gateway. Same return shape as the full app's flow, so CheckoutScreen is unchanged around it.
export async function placeEcommerceOrder({
  orgId,
  addressId,
  deliverySlotId,
  couponCode,
  instructions,
  paymentMethod,
  api,
}) {
  const res = await api.placeOrder({
    org_id: orgId,
    address_id: addressId,
    delivery_slot_id: deliverySlotId,
    coupon_code: couponCode || undefined,
    instructions: instructions || undefined,
    payment_method: paymentMethod,
  });
  const d = res.data;
  return {
    parent_order_id: d.parent_order_id,
    parent_order_number: d.parent_order_number,
    order_id: d.order_id,
    order_number: d.order_number,
    grand_total: d.grand_total,
    orders: d.orders,
  };
}
