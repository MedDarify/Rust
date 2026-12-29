package app.suture.core;

import java.util.List;
import java.util.Map;

/** What the group bills for, and who pays. Codes and prices are made up for the sample practice. */
public final class Prices {
  /** A kind of visit: how long it takes, and what is billed for it. */
  public record Service(String code, String kind, String name, int minutes, int cents, boolean needsApproval) {}

  public record Payer(String code, String name, String kind, double share, int days) {}

  public static final List<Service> SERVICES = List.of(
      new Service("V-20", "FOLLOW_UP", "Follow-up visit", 20, 12_800, false),
      new Service("V-30", "CHECKUP", "Yearly check-up", 30, 18_600, false),
      new Service("V-40", "NEW_PATIENT", "First visit", 40, 24_400, false),
      new Service("L-10", "LAB", "Blood panel", 20, 9_400, false),
      new Service("P-15", "PROCEDURE", "Joint injection", 40, 31_200, false),
      new Service("I-71", "IMAGING", "MRI of the knee", 40, 64_200, true),
      new Service("I-72", "IMAGING", "CT of the chest", 30, 51_800, true),
      new Service("I-73", "IMAGING", "MRI of the spine", 40, 70_400, true),
      new Service("I-74", "IMAGING", "Ultrasound", 30, 18_600, true));

  public static final List<Payer> PAYERS = List.of(
      new Payer("CRESTLINE", "Crestline Health", "Commercial", 0.94, 14),
      new Payer("MEDICARE", "Medicare", "Public", 0.93, 16),
      new Payer("ADVANTAGE", "Crestline Advantage", "Medicare Advantage", 0.90, 21),
      new Payer("MEDICAID", "Medicaid", "Public", 0.91, 24),
      new Payer("SELF", "Self-pay", "Patient", 0.88, 30));

  /** Why a payer says no. The text is what people read. */
  public static final Map<String, String> DENIALS = Map.of(
      "AUTH", "No approval number on the claim",
      "MEMBER", "Member number not found",
      "NOTE", "Payer asks for the visit note",
      "COVER", "Service not covered",
      "LATE", "Sent after the deadline");

  private Prices() {}

  public static Service service(String code) {
    return SERVICES.stream().filter(s -> s.code().equals(code)).findFirst().orElse(SERVICES.getFirst());
  }

  /** The usual service for a kind of visit. */
  public static Service forKind(String kind) {
    return SERVICES.stream().filter(s -> s.kind().equals(kind)).findFirst().orElse(SERVICES.getFirst());
  }

  public static Payer payer(String code) {
    return PAYERS.stream().filter(p -> p.code().equals(code)).findFirst().orElse(PAYERS.getLast());
  }
}
