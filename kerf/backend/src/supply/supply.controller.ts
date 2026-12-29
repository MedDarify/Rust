import { Controller } from '@nestjs/common';
import type { Id, Range, Text } from '../gen/kerf/common.js';
import { type SupplyController as Contract, SupplyControllerMethods } from '../gen/kerf/supply.js';
import type * as pb from '../gen/kerf/supply.js';
import { PurchasingService } from './purchasing.service.js';
import { StockService } from './stock.service.js';

@Controller()
@SupplyControllerMethods()
export class SupplyController implements Contract {
  constructor(
    private readonly stock: StockService,
    private readonly buying: PurchasingService,
  ) {}
  listItems(q: pb.ItemQuery) { return this.stock.listItems(q); }
  getItem(q: Id) { return this.stock.getItem(q); }
  saveItem(q: pb.SaveItemRequest) { return this.stock.saveItem(q); }
  adjustStock(q: pb.AdjustRequest) { return this.stock.adjustStock(q); }
  listLots(q: pb.LotQuery) { return this.stock.listLots(q); }
  setLotStatus(q: pb.SetLotStatusRequest) { return this.stock.setLotStatus(q); }
  listMovements(q: pb.MovementQuery) { return this.stock.listMovements(q); }
  listSuppliers() { return this.buying.listSuppliers(); }
  getSupplier(q: Id) { return this.buying.getSupplier(q); }
  saveSupplier(q: pb.Supplier) { return this.buying.saveSupplier(q); }
  listPurchaseOrders(q: pb.PurchaseOrderQuery) { return this.buying.listPurchaseOrders(q); }
  getPurchaseOrder(q: Id) { return this.buying.getPurchaseOrder(q); }
  createPurchaseOrder(q: pb.CreatePurchaseOrderRequest) { return this.buying.createPurchaseOrder(q); }
  movePurchaseOrder(q: pb.MovePurchaseOrderRequest) { return this.buying.movePurchaseOrder(q); }
  receivePurchaseOrder(q: pb.ReceiveRequest) { return this.buying.receivePurchaseOrder(q); }
  getNeeds(q: pb.BuildRequest) { return this.stock.getNeeds(q); }
  reserve(q: pb.BuildRequest) { return this.stock.reserve(q); }
  release(q: pb.Ref) { return this.stock.release(q); }
  issue(q: pb.Ref) { return this.stock.issue(q); }
  produce(q: pb.ProduceRequest) { return this.stock.produce(q); }
  ship(q: pb.ShipRequest) { return this.stock.ship(q); }
  unship(q: pb.Ref) { return this.stock.unship(q); }
  getSummary() { return this.buying.getSummary(); }
  getAnalytics(q: Range) { return this.buying.getAnalytics(q); }
  search(q: Text) { return this.stock.search(q); }
}
