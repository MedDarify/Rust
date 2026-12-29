import { Controller } from '@nestjs/common';
import type { Id, Range, Text } from '../gen/kerf/common.js';
import { type SalesController as Contract, SalesControllerMethods } from '../gen/kerf/sales.js';
import type * as pb from '../gen/kerf/sales.js';
import { FinanceService } from './finance.service.js';
import { OrdersService } from './orders.service.js';

@Controller()
@SalesControllerMethods()
export class SalesController implements Contract {
  constructor(
    private readonly orders: OrdersService,
    private readonly finance: FinanceService,
  ) {}
  listCustomers() { return this.orders.listCustomers(); }
  getCustomer(q: Id) { return this.orders.getCustomer(q); }
  saveCustomer(q: pb.Customer) { return this.orders.saveCustomer(q); }
  listProducts() { return this.orders.listProducts(); }
  setPrice(q: pb.Product) { return this.orders.setPrice(q); }
  listQuotes(q: pb.QuoteQuery) { return this.orders.listQuotes(q); }
  getQuote(q: Id) { return this.orders.getQuote(q); }
  saveQuote(q: pb.SaveQuoteRequest) { return this.orders.saveQuote(q); }
  moveQuote(q: pb.MoveQuoteRequest) { return this.orders.moveQuote(q); }
  listOrders(q: pb.OrderQuery) { return this.orders.listOrders(q); }
  getOrder(q: Id) { return this.orders.getOrder(q); }
  planOrder(q: Id) { return this.orders.planOrder(q); }
  shipOrder(q: Id) { return this.orders.shipOrder(q); }
  cancelOrder(q: Id) { return this.orders.cancelOrder(q); }
  noteWorkOrder(q: pb.WorkOrderNote) { return this.orders.noteWorkOrder(q); }
  listInvoices(q: pb.InvoiceQuery) { return this.finance.listInvoices(q); }
  getInvoice(q: Id) { return this.finance.getInvoice(q); }
  recordPayment(q: pb.PaymentRequest) { return this.finance.recordPayment(q); }
  listPayments() { return this.finance.listPayments(); }
  getPrices(q: pb.LineIds) { return this.finance.getPrices(q); }
  getSummary() { return this.finance.getSummary(); }
  getAnalytics(q: Range) { return this.finance.getAnalytics(q); }
  search(q: Text) { return this.orders.search(q); }
}
