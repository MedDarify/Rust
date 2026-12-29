package app.suture.billing;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Version;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** The tables of this service that change by hand. The rows are only ever touched inside this package. */
final class Tables {
  private Tables() {}

  @Entity(name = "claim")
  static class ClaimRow {
    @Id UUID id = UUID.randomUUID();
    String claimNo;
    UUID appointmentId;
    UUID patientId;
    String patientName;
    UUID clinicId;
    String staffName;
    String payer;
    String memberNo = "";
    String serviceCode;
    String service;
    String kind;
    LocalDate serviceDay;
    long cents;
    long paidCents;
    String status = "DRAFT";
    String denial = "";
    String authNo = "";
    boolean hasNote;
    LocalDate sentOn;
    LocalDate answeredOn;
    LocalDate appealBy;
    LocalDate reworkedOn;
    LocalDate recoveredOn;
    LocalDate paidOn;
    UUID batchId;
    UUID depositId;
    @Version int version;
  }

  @Entity(name = "batch")
  static class BatchRow {
    @Id UUID id = UUID.randomUUID();
    String title;
    String status = "WAITING";
    Instant leavesAt;
    String approvedBy;
    Instant createdAt = Instant.now();
    int claims;
    long cents;
  }

  @Entity(name = "deposit")
  static class DepositRow {
    @Id UUID id = UUID.randomUUID();
    String reference;
    String payer;
    LocalDate day;
    long cents;
    long expected;
    String status = "MATCHED";
    String note = "";
  }

  @Entity(name = "invoice")
  static class InvoiceRow {
    @Id UUID id = UUID.randomUUID();
    String invoiceNo;
    UUID claimId;
    UUID patientId;
    String patientName;
    UUID clinicId;
    String about;
    long cents;
    long paidCents;
    LocalDate issuedOn;
    LocalDate dueOn;
  }
}
