import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { cents, day, days, email, filter, id, note, page, pick, search, text, whole } from '../common/fields.js';
import { Peers } from '../common/peers.js';
import { Need } from './access.js';
import { Answers } from './docs.js';
import { Uuid } from './problems.js';

const CustomerBody = z.object({ name: text('a name'), contact: note(120), email: email.or(z.literal('')).default(''), city: note(80), terms: whole('the payment terms', 0, 120) });
const Quotes = z.object({ status: filter('OPEN', 'DRAFT', 'SENT', 'WON', 'LOST') });
const QuoteBody = z.object({ customerId: id('a customer'), validUntil: day, wanted: day, note: note(1000), lines: z.array(z.object({ sku: text('a product', 40), qty: whole('the quantity', 1, 5000), price: cents('the price') })).min(1, 'Add at least one product.').max(20) });
const QuoteMove = z.object({ action: pick(['SEND', 'WIN', 'LOSE']) });
const Orders = z.object({ q: search, status: filter('ACTIVE', 'OPEN', 'MAKING', 'READY', 'SHIPPED', 'CANCELLED'), page });
const Price = z.object({ price: cents('the price') });
const Invoices = z.object({ status: filter('OPEN', 'OVERDUE', 'PAID') });
const PaymentBody = z.object({ amount: cents('the amount'), method: pick(['TRANSFER', 'CARD', 'CHECK']), key: z.guid().describe('Made by the browser, so a double click pays once') });
const Costs = z.object({ days });

@Controller()
export class SalesController {
  constructor(private readonly peers: Peers) {}

  @ApiTags('Sales') @ApiOperation({ summary: 'Customers' }) @Answers('sales.CustomerList')
  @Need(['sales', 'production']) @Get('customers') customers() { return this.peers.sales.listCustomers({}); }
  @ApiTags('Sales') @ApiOperation({ summary: 'One customer' }) @Answers('sales.CustomerDetail')
  @Need('sales') @Get('customers/:id') customer(@Param('id', Uuid) cid: string) { return this.peers.sales.getCustomer({ id: cid }); }
  @ApiTags('Sales') @ApiOperation({ summary: 'Add a customer' }) @Answers('sales.Customer', 201)
  @Need('sales', 'edit') @Post('customers') addCustomer(@Body({ schema: CustomerBody }) b: z.infer<typeof CustomerBody>) { return this.peers.sales.saveCustomer({ id: '', openOrders: 0, revenue: 0, owed: 0, ...b }); }
  @ApiTags('Sales') @ApiOperation({ summary: 'Change a customer' }) @Answers('sales.Customer')
  @Need('sales', 'edit') @Put('customers/:id') changeCustomer(@Param('id', Uuid) cid: string, @Body({ schema: CustomerBody }) b: z.infer<typeof CustomerBody>) { return this.peers.sales.saveCustomer({ id: cid, openOrders: 0, revenue: 0, owed: 0, ...b }); }
  @ApiTags('Sales') @ApiOperation({ summary: 'The price list' }) @Answers('sales.ProductList')
  @Need('sales') @Get('products') products() { return this.peers.sales.listProducts({}); }
  @ApiTags('Sales') @ApiOperation({ summary: 'Change a list price' }) @Answers('sales.Product')
  @Need('sales', 'edit') @Put('products/:sku/price') price(@Param('sku') sku: string, @Body({ schema: Price }) b: z.infer<typeof Price>) { return this.peers.sales.setPrice({ sku, name: '', ...b }); }

  @ApiTags('Sales') @ApiOperation({ summary: 'Quotes' }) @Answers('sales.QuoteList')
  @Need('sales') @Get('quotes') quotes(@Query({ schema: Quotes }) q: z.infer<typeof Quotes>) { return this.peers.sales.listQuotes(q); }
  @ApiTags('Sales') @ApiOperation({ summary: 'One quote' }) @Answers('sales.Quote')
  @Need('sales') @Get('quotes/:id') quote(@Param('id', Uuid) qid: string) { return this.peers.sales.getQuote({ id: qid }); }
  @ApiTags('Sales') @ApiOperation({ summary: 'Write a quote' }) @Answers('sales.Quote', 201)
  @Need('sales', 'edit') @Post('quotes') addQuote(@Body({ schema: QuoteBody }) b: z.infer<typeof QuoteBody>) { return this.peers.sales.saveQuote({ id: '', ...b }); }
  @ApiTags('Sales') @ApiOperation({ summary: 'Change a draft' }) @Answers('sales.Quote')
  @Need('sales', 'edit') @Put('quotes/:id') changeQuote(@Param('id', Uuid) qid: string, @Body({ schema: QuoteBody }) b: z.infer<typeof QuoteBody>) { return this.peers.sales.saveQuote({ id: qid, ...b }); }
  @ApiTags('Sales') @ApiOperation({ summary: 'Send it, or note that it was won or lost', description: 'WIN makes the order.' }) @Answers('sales.Quote')
  @Need('sales', 'edit') @HttpCode(200) @Post('quotes/:id/move') moveQuote(@Param('id', Uuid) qid: string, @Body({ schema: QuoteMove }) b: z.infer<typeof QuoteMove>) { return this.peers.sales.moveQuote({ id: qid, ...b }); }

  @ApiTags('Sales') @ApiOperation({ summary: 'Orders' }) @Answers('sales.OrderPage')
  @Need('sales') @Get('orders') orders(@Query({ schema: Orders }) q: z.infer<typeof Orders>) { return this.peers.sales.listOrders(q); }
  @ApiTags('Sales') @ApiOperation({ summary: 'One order' }) @Answers('sales.Order')
  @Need('sales') @Get('orders/:id') order(@Param('id', Uuid) oid: string) { return this.peers.sales.getOrder({ id: oid }); }
  @ApiTags('Sales') @ApiOperation({ summary: 'Give it to production: one work order per line' }) @Answers('sales.Order')
  @Need(['sales', 'production'], 'edit') @HttpCode(200) @Post('orders/:id/plan') plan(@Param('id', Uuid) oid: string) { return this.peers.sales.planOrder({ id: oid }); }
  @ApiTags('Sales') @ApiOperation({ summary: 'Ship it', description: 'Takes the parts from stock, then writes the invoice. When the invoice fails, the parts go back.' }) @Answers('sales.Order')
  @Need('sales', 'edit') @HttpCode(200) @Post('orders/:id/ship') ship(@Param('id', Uuid) oid: string) { return this.peers.sales.shipOrder({ id: oid }); }
  @ApiTags('Sales') @ApiOperation({ summary: 'Cancel an order nobody works on' }) @Answers('sales.Order')
  @Need('sales', 'edit') @HttpCode(200) @Post('orders/:id/cancel') cancel(@Param('id', Uuid) oid: string) { return this.peers.sales.cancelOrder({ id: oid }); }

  @ApiTags('Finance') @ApiOperation({ summary: 'Invoices' }) @Answers('sales.InvoiceList')
  @Need('finance') @Get('invoices') invoices(@Query({ schema: Invoices }) q: z.infer<typeof Invoices>) { return this.peers.sales.listInvoices(q); }
  @ApiTags('Finance') @ApiOperation({ summary: 'One invoice' }) @Answers('sales.Invoice')
  @Need('finance') @Get('invoices/:id') invoice(@Param('id', Uuid) iid: string) { return this.peers.sales.getInvoice({ id: iid }); }
  @ApiTags('Finance') @ApiOperation({ summary: 'Record a payment' }) @Answers('sales.Invoice')
  @Need('finance', 'edit') @HttpCode(200) @Post('invoices/:id/payments') pay(@Param('id', Uuid) iid: string, @Body({ schema: PaymentBody }) b: z.infer<typeof PaymentBody>) { return this.peers.sales.recordPayment({ invoiceId: iid, ...b }); }
  @ApiTags('Finance') @ApiOperation({ summary: 'Payments' }) @Answers('sales.PaymentList')
  @Need('finance') @Get('payments') payments() { return this.peers.sales.listPayments({}); }

  @ApiTags('Finance') @ApiOperation({ summary: 'What each job cost, and what it brought', description: 'Costs come from production, prices from sales. The gateway puts them together.' }) @Answers('production.CostList')
  @Need('finance') @Get('job-costs') async costs(@Query({ schema: Costs }) q: z.infer<typeof Costs>) {
    const { jobs } = await this.peers.production.getCosts(q);
    const ids = jobs.flatMap((j) => j.lineId ?? []);
    const { prices } = await this.peers.sales.getPrices({ ids });
    const price = new Map(prices.map((p) => [p.id, p.total]));
    return { jobs: jobs.map((j) => ({ ...j, price: j.lineId ? price.get(j.lineId) : undefined })) };
  }
}
