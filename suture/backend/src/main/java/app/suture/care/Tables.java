package app.suture.care;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Version;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** The tables of this service that change by hand. The rows are only ever touched inside this package. */
final class Tables {
  private Tables() {}

  @Entity(name = "patient")
  static class PatientRow {
    @Id UUID id = UUID.randomUUID();
    String recordNo;
    String name;
    LocalDate born;
    String sex;
    String phone = "";
    String email = "";
    String payer;
    String memberNo = "";
    UUID clinicId;
    LocalDate since;
    LocalDate lastVisit;
    LocalDate followUp;
  }

  @Entity(name = "medicine")
  static class MedicineRow {
    @Id UUID id = UUID.randomUUID();
    UUID patientId;
    String name;
    String dose;
    String how;
    LocalDate runsOut;
    int refills;
    String state = "ACTIVE";
  }

  @Entity(name = "visit")
  static class VisitRow {
    @Id UUID id;
    UUID patientId;
    UUID staffId;
    String staffName;
    UUID clinicId;
    Instant at;
    String kind;
    String reason = "";
    String status = "DRAFT";
    String story = "";
    String findings = "";
    String assessment = "";
    String plan = "";
    String serviceCode;
    String signedBy = "";
    Instant signedAt;
    @Version int version;
  }
}
