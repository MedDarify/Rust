import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { amount, cents, email, filter, id, note, page, pick, search, text, whole } from '../common/fields.js';
import { Peers } from '../common/peers.js';
import { Need } from './access.js';
import { Answers } from './docs.js';
import { Uuid } from './problems.js';

const Items = z.object({ q: search, kind: filter('RAW', 'PART', 'CONSUMABLE', 'FINISHED'), level: filter('LOW'), page });
const ItemBody = z.object({ sku: text('a number', 40).toUpperCase(), name: text('a name'), kind: pick(['RAW', 'PART', 'CONSUMABLE']), unit: text('a unit', 10), cost: cents('the cost', 0), reorderAt: amount('the reorder point'), reorderQty: amount('the order amount'), bin: note(20), supplierId: z.guid().nullish() });
const Count = z.object({ counted: amount('what you counted'), reason: text('a reason', 200) });
const Lots = z.object({ q: search, status: filter('OK', 'HOLD') });
const LotStatus = z.object({ status: pick(['OK', 'HOLD']), reason: note(200) });
const Moves = z.object({ q: search, kind: filter('RECEIVE', 'ISSUE', 'PRODUCE', 'SHIP', 'RETURN', 'ADJUST'), page });
const SupplierBody = z.object({ name: text('a name'), contact: note(120), email: email.or(z.literal('')).default(''), city: note(80), leadDays: whole('the delivery time', 0, 365) });
const Purchases = z.object({ q: search, status: filter('OPEN', 'DRAFT', 'SENT', 'PARTIAL', 'RECEIVED', 'CANCELLED') });
const NewPurchase = z.object({ supplierId: id('a supplier'), lines: z.array(z.object({ itemId: id('an item'), qty: amount('the amount').gt(0, 'Order more than zero.') })).min(1, 'Add at least one item.').max(40), send: z.boolean().default(false) });
const PurchaseMove = z.object({ action: pick(['SEND', 'CANCEL']) });
const Receive = z.object({ lines: z.array(z.object({ lineId: id('a line'), qty: amount('the amount') })).min(1).max(40) });

@Controller()
export class SupplyController {
  constructor(private readonly peers: Peers) {}

  @ApiTags('Inventory') @ApiOperation({ summary: 'Items and their stock' }) @Answers('supply.ItemPage')
  @Need('inventory') @Get('items') items(@Query({ schema: Items }) q: z.infer<typeof Items>) { return this.peers.supply.listItems(q); }
  @ApiTags('Inventory') @ApiOperation({ summary: 'One item with lots, history and what it is made of' }) @Answers('supply.ItemDetail')
  @Need('inventory') @Get('items/:id') item(@Param('id', Uuid) iid: string) { return this.peers.supply.getItem({ id: iid }); }
  @ApiTags('Inventory') @ApiOperation({ summary: 'Add an item' }) @Answers('supply.Item', 201)
  @Need('inventory', 'edit') @Post('items') add(@Body({ schema: ItemBody }) b: z.infer<typeof ItemBody>) { return this.peers.supply.saveItem({ id: '', ...b }); }
  @ApiTags('Inventory') @ApiOperation({ summary: 'Change an item' }) @Answers('supply.Item')
  @Need('inventory', 'edit') @Put('items/:id') change(@Param('id', Uuid) iid: string, @Body({ schema: ItemBody }) b: z.infer<typeof ItemBody>) { return this.peers.supply.saveItem({ id: iid, ...b }); }
  @ApiTags('Inventory') @ApiOperation({ summary: 'Correct the stock after counting' }) @Answers('supply.Item')
  @Need('inventory', 'edit') @HttpCode(200) @Post('items/:id/count') count(@Param('id', Uuid) iid: string, @Body({ schema: Count }) b: z.infer<typeof Count>) { return this.peers.supply.adjustStock({ id: iid, ...b }); }
  @ApiTags('Inventory') @ApiOperation({ summary: 'Lots on the shelves' }) @Answers('supply.LotList')
  @Need('inventory') @Get('lots') lots(@Query({ schema: Lots }) q: z.infer<typeof Lots>) { return this.peers.supply.listLots(q); }
  @ApiTags('Inventory') @ApiOperation({ summary: 'Put a lot on hold or release it' }) @Answers('supply.Lot')
  @Need(['inventory', 'quality'], 'edit') @HttpCode(200) @Post('lots/:id/status') lotStatus(@Param('id', Uuid) lid: string, @Body({ schema: LotStatus }) b: z.infer<typeof LotStatus>) { return this.peers.supply.setLotStatus({ id: lid, ...b }); }
  @ApiTags('Inventory') @ApiOperation({ summary: 'Everything that went in and out' }) @Answers('supply.MovementPage')
  @Need('inventory') @Get('movements') movements(@Query({ schema: Moves }) q: z.infer<typeof Moves>) { return this.peers.supply.listMovements(q); }

  @ApiTags('Purchasing') @ApiOperation({ summary: 'Suppliers' }) @Answers('supply.SupplierList')
  @Need(['purchasing', 'inventory']) @Get('suppliers') suppliers() { return this.peers.supply.listSuppliers({}); }
  @ApiTags('Purchasing') @ApiOperation({ summary: 'One supplier' }) @Answers('supply.SupplierDetail')
  @Need('purchasing') @Get('suppliers/:id') supplier(@Param('id', Uuid) sid: string) { return this.peers.supply.getSupplier({ id: sid }); }
  @ApiTags('Purchasing') @ApiOperation({ summary: 'Add a supplier' }) @Answers('supply.Supplier', 201)
  @Need('purchasing', 'edit') @Post('suppliers') addSupplier(@Body({ schema: SupplierBody }) b: z.infer<typeof SupplierBody>) { return this.peers.supply.saveSupplier({ id: '', onTime: 0, openOrders: 0, spent: 0, ...b }); }
  @ApiTags('Purchasing') @ApiOperation({ summary: 'Change a supplier' }) @Answers('supply.Supplier')
  @Need('purchasing', 'edit') @Put('suppliers/:id') changeSupplier(@Param('id', Uuid) sid: string, @Body({ schema: SupplierBody }) b: z.infer<typeof SupplierBody>) { return this.peers.supply.saveSupplier({ id: sid, onTime: 0, openOrders: 0, spent: 0, ...b }); }
  @ApiTags('Purchasing') @ApiOperation({ summary: 'Purchase orders' }) @Answers('supply.PurchaseOrderList')
  @Need('purchasing') @Get('purchase-orders') purchases(@Query({ schema: Purchases }) q: z.infer<typeof Purchases>) { return this.peers.supply.listPurchaseOrders(q); }
  @ApiTags('Purchasing') @ApiOperation({ summary: 'One purchase order' }) @Answers('supply.PurchaseOrder')
  @Need('purchasing') @Get('purchase-orders/:id') purchase(@Param('id', Uuid) pid: string) { return this.peers.supply.getPurchaseOrder({ id: pid }); }
  @ApiTags('Purchasing') @ApiOperation({ summary: 'Write a purchase order' }) @Answers('supply.PurchaseOrder', 201)
  @Need('purchasing', 'edit') @Post('purchase-orders') buy(@Body({ schema: NewPurchase }) b: z.infer<typeof NewPurchase>) { return this.peers.supply.createPurchaseOrder(b); }
  @ApiTags('Purchasing') @ApiOperation({ summary: 'Send or cancel' }) @Answers('supply.PurchaseOrder')
  @Need('purchasing', 'edit') @HttpCode(200) @Post('purchase-orders/:id/move') movePurchase(@Param('id', Uuid) pid: string, @Body({ schema: PurchaseMove }) b: z.infer<typeof PurchaseMove>) { return this.peers.supply.movePurchaseOrder({ id: pid, ...b }); }
  @ApiTags('Purchasing') @ApiOperation({ summary: 'Receive goods. Each line becomes a lot.' }) @Answers('supply.PurchaseOrder')
  @Need(['purchasing', 'inventory'], 'edit') @HttpCode(200) @Post('purchase-orders/:id/receive') receive(@Param('id', Uuid) pid: string, @Body({ schema: Receive }) b: z.infer<typeof Receive>) { return this.peers.supply.receivePurchaseOrder({ id: pid, ...b }); }
}
