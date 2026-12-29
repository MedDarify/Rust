package app.suture.gateway;

import app.suture.common.Peers;
import app.suture.proto.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Billing")
@RestController
@RequestMapping("/api/billing")
class BillingController {
  private final Peers peers;

  BillingController(Peers peers) {
    this.peers = peers;
  }

  @Operation(summary = "One month of money: by clinic and payer, refusals and their fate")
  @PreAuthorize("hasAuthority('billing:view')")
  @GetMapping("/month")
  MoneyMonth getMonth(@RequestParam(defaultValue = "") String month, @RequestParam(defaultValue = "") String clinic) {
    return peers.billing.getMonth(Find.newBuilder().setFrom(month).setClinicId(clinic).build());
  }

  @Operation(summary = "Twelve months by payer, open money by age, speed of payment")
  @PreAuthorize("hasAuthority('billing:view')")
  @GetMapping("/revenue")
  Revenue getRevenue(@RequestParam(defaultValue = "") String month, @RequestParam(defaultValue = "") String clinic) {
    return peers.billing.getRevenue(Find.newBuilder().setFrom(month).setClinicId(clinic).build());
  }

  @Operation(summary = "What changed between two months")
  @PreAuthorize("hasAuthority('billing:view')")
  @GetMapping("/compare")
  Comparison compare(@RequestParam(defaultValue = "") String month, @RequestParam(defaultValue = "") String clinic) {
    return peers.billing.compare(Find.newBuilder().setFrom(month).setClinicId(clinic).build());
  }

  @Operation(summary = "Claims")
  @PreAuthorize("hasAuthority('billing:view')")
  @GetMapping("/claims")
  Claims listClaims(@RequestParam(defaultValue = "") String q, @RequestParam(defaultValue = "") String status, @RequestParam(defaultValue = "") String clinic, @RequestParam(defaultValue = "") String payer, @RequestParam(defaultValue = "") String denial, @RequestParam(defaultValue = "") String from, @RequestParam(defaultValue = "") String to, @RequestParam(defaultValue = "0") int page) {
    return peers.billing.listClaims(Find.newBuilder().setQ(q).setStatus(status).setClinicId(clinic).setPayer(payer).setKind(denial).setFrom(from).setTo(to).setPage(page).build());
  }

  @Operation(summary = "A claim and its history")
  @PreAuthorize("hasAuthority('billing:view')")
  @GetMapping("/claims/{id}")
  ClaimFile getClaim(@PathVariable String id) {
    return peers.billing.getClaim(Id.newBuilder().setId(id).build());
  }

  @Operation(summary = "Send claims to their payers")
  @PreAuthorize("hasAuthority('billing:edit')")
  @PostMapping("/claims/send")
  Moved sendClaims(@RequestBody Ids q) {
    return peers.billing.sendClaims(q);
  }

  @Operation(summary = "Correct a claim. A refused one is sent again.")
  @PreAuthorize("hasAuthority('billing:edit')")
  @PostMapping("/claims/{id}/fix")
  Claim fixClaim(@PathVariable String id, @RequestBody ClaimFix q) {
    return peers.billing.fixClaim(q.toBuilder().setId(id).build());
  }

  @Operation(summary = "Give up a refused claim")
  @PreAuthorize("hasAuthority('billing:edit')")
  @PostMapping("/claims/{id}/write-off")
  Claim writeOff(@PathVariable String id, @RequestBody Reason q) {
    return peers.billing.writeOff(q.toBuilder().setId(id).build());
  }

  @Operation(summary = "Refused claims that can go back with the missing number")
  @PreAuthorize("hasAuthority('billing:view')")
  @GetMapping("/appeals")
  Appeals getAppeals(@RequestParam(defaultValue = "") String clinic, @RequestParam(defaultValue = "") String payer) {
    return peers.billing.getAppeals(Find.newBuilder().setClinicId(clinic).setPayer(payer).build());
  }

  @Operation(summary = "Approve appeals. They leave after a few minutes.")
  @PreAuthorize("hasAuthority('billing:edit')")
  @PostMapping("/appeals")
  Batch approveAppeals(@RequestBody Ids q) {
    return peers.billing.approveAppeals(q);
  }

  @Operation(summary = "Approved appeals")
  @PreAuthorize("hasAuthority('billing:view')")
  @GetMapping("/batches")
  Batches listBatches() {
    return peers.billing.listBatches(Empty.getDefaultInstance());
  }

  @Operation(summary = "Take appeals back before they leave")
  @PreAuthorize("hasAuthority('billing:edit')")
  @PostMapping("/batches/{id}/undo")
  Batch undoBatch(@PathVariable String id) {
    return peers.billing.undoBatch(Id.newBuilder().setId(id).build());
  }

  @Operation(summary = "Deposits of the last 90 days")
  @PreAuthorize("hasAuthority('billing:view')")
  @GetMapping("/deposits")
  Deposits listDeposits(@RequestParam(defaultValue = "") String payer, @RequestParam(defaultValue = "") String status) {
    return peers.billing.listDeposits(Find.newBuilder().setPayer(payer).setStatus(status).build());
  }

  @Operation(summary = "A deposit and its claims")
  @PreAuthorize("hasAuthority('billing:view')")
  @GetMapping("/deposits/{id}")
  DepositFile getDeposit(@PathVariable String id) {
    return peers.billing.getDeposit(Id.newBuilder().setId(id).build());
  }

  @Operation(summary = "Explain a difference")
  @PreAuthorize("hasAuthority('billing:edit')")
  @PostMapping("/deposits/{id}/settle")
  Deposit settleDeposit(@PathVariable String id, @RequestBody Reason q) {
    return peers.billing.settleDeposit(q.toBuilder().setId(id).build());
  }

  @Operation(summary = "Invoices to patients")
  @PreAuthorize("hasAuthority('billing:view')")
  @GetMapping("/invoices")
  Invoices listInvoices(@RequestParam(defaultValue = "") String q, @RequestParam(defaultValue = "") String status, @RequestParam(defaultValue = "") String clinic, @RequestParam(defaultValue = "0") int page) {
    return peers.billing.listInvoices(Find.newBuilder().setQ(q).setStatus(status).setClinicId(clinic).setPage(page).build());
  }

  @Operation(summary = "Take a payment")
  @PreAuthorize("hasAuthority('billing:edit')")
  @PostMapping("/invoices/{id}/pay")
  Invoice takePayment(@PathVariable String id, @RequestBody PaymentRequest q) {
    return peers.billing.takePayment(q.toBuilder().setId(id).build());
  }

  @Operation(summary = "Give money back")
  @PreAuthorize("hasAuthority('billing:edit')")
  @PostMapping("/invoices/{id}/refund")
  Invoice refund(@PathVariable String id, @RequestBody PaymentRequest q) {
    return peers.billing.refund(q.toBuilder().setId(id).build());
  }
}
