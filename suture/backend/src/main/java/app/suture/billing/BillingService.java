package app.suture.billing;

import static app.suture.common.Calls.reply;

import app.suture.proto.*;
import io.grpc.stub.StreamObserver;
import org.springframework.grpc.server.service.GrpcService;

/** The door of this service. Each call goes to the part that knows about it. */
@GrpcService
class BillingService extends BillingGrpc.BillingImplBase {
  private final ClaimDesk claims;
  private final Money money;

  BillingService(ClaimDesk claims, Money money) {
    this.claims = claims;
    this.money = money;
  }

  @Override public void listClaims(Find q, StreamObserver<Claims> out) { reply(out, () -> claims.list(q)); }
  @Override public void getClaim(Id q, StreamObserver<ClaimFile> out) { reply(out, () -> claims.file(q.getId())); }
  @Override public void sendClaims(Ids q, StreamObserver<Moved> out) { reply(out, () -> claims.send(q.getIdsList())); }
  @Override public void fixClaim(ClaimFix q, StreamObserver<Claim> out) { reply(out, () -> claims.fix(q)); }
  @Override public void writeOff(Reason q, StreamObserver<Claim> out) { reply(out, () -> claims.writeOff(q.getId(), q.getText())); }
  @Override public void getAppeals(Find q, StreamObserver<Appeals> out) { reply(out, () -> claims.appeals(q)); }
  @Override public void approveAppeals(Ids q, StreamObserver<Batch> out) { reply(out, () -> claims.approve(q.getIdsList())); }
  @Override public void undoBatch(Id q, StreamObserver<Batch> out) { reply(out, () -> claims.undo(q.getId())); }
  @Override public void listBatches(Empty q, StreamObserver<Batches> out) { reply(out, claims::batches); }
  @Override public void search(Find q, StreamObserver<Hits> out) { reply(out, () -> claims.search(q)); }

  @Override public void getMonth(Find q, StreamObserver<MoneyMonth> out) { reply(out, () -> money.overview(q)); }
  @Override public void getRevenue(Find q, StreamObserver<Revenue> out) { reply(out, () -> money.revenue(q)); }
  @Override public void compare(Find q, StreamObserver<Comparison> out) { reply(out, () -> money.compare(q)); }
  @Override public void listDeposits(Find q, StreamObserver<Deposits> out) { reply(out, () -> money.deposits(q)); }
  @Override public void getDeposit(Id q, StreamObserver<DepositFile> out) { reply(out, () -> money.deposit(q.getId())); }
  @Override public void settleDeposit(Reason q, StreamObserver<Deposit> out) { reply(out, () -> money.settle(q)); }
  @Override public void listInvoices(Find q, StreamObserver<Invoices> out) { reply(out, () -> money.invoices(q)); }
  @Override public void takePayment(PaymentRequest q, StreamObserver<Invoice> out) { reply(out, () -> money.pay(q)); }
  @Override public void refund(PaymentRequest q, StreamObserver<Invoice> out) { reply(out, () -> money.refund(q)); }
  @Override public void getPatientMoney(Id q, StreamObserver<PatientMoney> out) { reply(out, () -> money.forPatient(q.getId())); }
}
