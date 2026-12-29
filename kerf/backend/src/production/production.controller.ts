import { Controller } from '@nestjs/common';
import type { Id, Range, Text } from '../gen/kerf/common.js';
import { type ProductionController as Contract, ProductionControllerMethods } from '../gen/kerf/production.js';
import type * as pb from '../gen/kerf/production.js';
import { FloorService } from './floor.service.js';
import { OrdersService } from './orders.service.js';
import { QualityService } from './quality.service.js';
import { ReportsService } from './reports.service.js';

@Controller()
@ProductionControllerMethods()
export class ProductionController implements Contract {
  constructor(
    private readonly floor: FloorService,
    private readonly orders: OrdersService,
    private readonly quality: QualityService,
    private readonly reports: ReportsService,
  ) {}
  getFloor() { return this.floor.getFloor(); }
  watchFloor() { return this.floor.watchFloor(); }
  getWorkCenter(q: Id) { return this.floor.getWorkCenter(q); }
  setWorkCenterState(q: pb.SetStateRequest) { return this.floor.setWorkCenterState(q); }
  listWorkOrders(q: pb.WorkOrderQuery) { return this.orders.listWorkOrders(q); }
  getWorkOrder(q: Id) { return this.orders.getWorkOrder(q); }
  createWorkOrder(q: pb.CreateWorkOrderRequest) { return this.orders.createWorkOrder(q); }
  moveWorkOrder(q: pb.MoveRequest) { return this.orders.moveWorkOrder(q); }
  startOperation(q: Id) { return this.orders.startOperation(q); }
  reportOperation(q: pb.ReportRequest) { return this.orders.reportOperation(q); }
  listRoutings() { return this.orders.listRoutings(); }
  getSchedule(q: pb.ScheduleQuery) { return this.orders.getSchedule(q); }
  moveOperation(q: pb.MoveOperationRequest) { return this.orders.moveOperation(q); }
  listInspections(q: pb.InspectionQuery) { return this.quality.listInspections(q); }
  recordInspection(q: pb.RecordInspectionRequest) { return this.quality.recordInspection(q); }
  listNcrs(q: pb.NcrQuery) { return this.quality.listNcrs(q); }
  openNcr(q: pb.OpenNcrRequest) { return this.quality.openNcr(q); }
  closeNcr(q: pb.CloseNcrRequest) { return this.quality.closeNcr(q); }
  listTickets(q: pb.TicketQuery) { return this.floor.listTickets(q); }
  openTicket(q: pb.OpenTicketRequest) { return this.floor.openTicket(q); }
  moveTicket(q: pb.MoveRequest) { return this.floor.moveTicket(q); }
  getCosts(q: pb.CostQuery) { return this.reports.getCosts(q); }
  getSummary() { return this.reports.getSummary(); }
  getAnalytics(q: Range) { return this.reports.getAnalytics(q); }
  search(q: Text) { return this.orders.search(q); }
}
