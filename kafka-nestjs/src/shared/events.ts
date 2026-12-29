// The messages the services send each other. This file is all they share.

export const ORDER_CREATED = 'order.created';
export const PAYMENT_DONE = 'payment.done';

export interface OrderCreated {
  orderId: string;
  customer: string;
  product: string;
  total: number;
}

export interface PaymentDone {
  orderId: string;
  customer: string;
  paid: boolean;
  reason?: string;
}
