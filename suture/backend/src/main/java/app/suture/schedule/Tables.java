package app.suture.schedule;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Version;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** The tables of this service. The rows are only ever touched inside this package. */
final class Tables {
  private Tables() {}

  @Entity(name = "clinic")
  static class ClinicRow {
    @Id UUID id = UUID.randomUUID();
    String slug;
    String name;
    String address = "";
    String phone = "";
    int opens;
    int closes;
    int place;
  }

  @Entity(name = "staff")
  static class StaffRow {
    @Id UUID id = UUID.randomUUID();
    String name;
    String role;
    String title = "";
    UUID clinicId;
    String email = "";
    String phone = "";
    String licenceNo = "";
    LocalDate licenceUntil;
    LocalDate startsOn = LocalDate.now();
    boolean active = true;
  }

  @Entity(name = "shift")
  static class ShiftRow {
    @Id UUID id = UUID.randomUUID();
    UUID staffId;
    UUID clinicId;
    LocalDate day;
    int fromMin;
    int toMin;
    String role;
    boolean published;
  }

  @Entity(name = "time_off")
  static class TimeOffRow {
    @Id UUID id = UUID.randomUUID();
    UUID staffId;
    LocalDate fromDay;
    LocalDate toDay;
    String reason;
    String status = "ASKED";
    String decidedBy = "";
  }

  @Entity(name = "booking")
  static class BookingRow {
    @Id UUID id = UUID.randomUUID();
    UUID patientId;
    String patientName;
    String patientPhone = "";
    UUID staffId;
    UUID clinicId;
    LocalDate day;
    Instant startsAt;
    int minutes;
    String kind;
    String reason = "";
    String status = "BOOKED";
    String source = "PHONE";
    LocalDate bookedOn;
    Instant arrivedAt;
    Instant roomedAt;
    Instant finishedAt;
    UUID roomId;
    String note = "";
    boolean again;
    @Version int version;
  }

  @Entity(name = "waiting")
  static class WaitingTableRow {
    @Id UUID id = UUID.randomUUID();
    UUID patientId;
    String patientName;
    String patientPhone = "";
    UUID clinicId;
    String kind;
    String wants = "";
    int minutes;
    LocalDate since;
  }
}
