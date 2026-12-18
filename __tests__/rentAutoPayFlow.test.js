import { placeRentOnlineOrder } from '../src/features/ecommerce/rentAutoPayFlow';

const wait = () => Promise.resolve();
const mandate = { data: { parent_order_id: 5, order_id: 6, order_number: 'RNT1', grand_total: 3500, rzp_subscription_id: 'sub_1', key_id: 'k', auto_pay: true } };
const plain = { data: { parent_order_id: 5, order_id: 6, order_number: 'RNT1', grand_total: 3500, rzp_order_id: 'order_1', key_id: 'k', amount: 3500, auto_pay: false } };

test('mandate: opens subscription checkout and confirms with the subscription signature', async () => {
  const checkout = jest.fn().mockResolvedValue({ razorpay_payment_id: 'pay_1', razorpay_subscription_id: 'sub_1', razorpay_signature: 'sig' });
  const confirmPayment = jest.fn().mockResolvedValue({ data: {} });
  const out = await placeRentOnlineOrder({ createOrder: async () => mandate, api: { confirmPayment, releaseOrder: jest.fn() }, checkout, wait });
  expect(checkout.mock.calls[0][0].subscription_id).toBe('sub_1');
  expect(confirmPayment).toHaveBeenCalledWith({ gateway_subscription_id: 'sub_1', gateway_payment_id: 'pay_1', signature: 'sig' });
  expect(out.auto_pay).toBe(true);
});

test('mandate closed: approved mandate is never released (server says paid)', async () => {
  const releaseOrder = jest.fn().mockResolvedValue({ data: { paid: true } });
  const out = await placeRentOnlineOrder({ createOrder: async () => mandate, api: { confirmPayment: jest.fn(), releaseOrder }, checkout: jest.fn().mockRejectedValue(new Error('closed')), wait });
  expect(out.auto_pay).toBe(true);
});

test('mandate closed and released -> paymentCancelled', async () => {
  const releaseOrder = jest.fn().mockResolvedValue({ data: { released: true } });
  await expect(placeRentOnlineOrder({ createOrder: async () => mandate, api: { confirmPayment: jest.fn(), releaseOrder }, checkout: jest.fn().mockRejectedValue(new Error('closed')), wait })).rejects.toMatchObject({ paymentCancelled: true });
});

test('server fell back / AutoPay off: existing online order flow, auto_pay false', async () => {
  const checkout = jest.fn().mockResolvedValue({ razorpay_payment_id: 'p', razorpay_order_id: 'order_1', razorpay_signature: 's' });
  const confirmPayment = jest.fn().mockResolvedValue({ data: {} });
  const out = await placeRentOnlineOrder({ createOrder: async () => plain, api: { confirmPayment, releaseOrder: jest.fn() }, checkout, wait });
  expect(checkout.mock.calls[0][0].order_id).toBe('order_1');
  expect(out.auto_pay).toBe(false);
});
