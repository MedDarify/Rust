package app.suture.identity;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import java.time.Instant;
import java.util.UUID;

/** The tables of this service. The rows are only ever touched inside this package. */
final class Tables {
  private Tables() {}

  @Entity(name = "organization")
  static class OrganizationRow {
    @Id int id = 1;
    String name;
    String timezone;
    String phone = "";
  }

  @Entity(name = "person")
  static class PersonRow {
    @Id UUID id = UUID.randomUUID();
    String name;
    String email;
    String role;
    String passwordHash;
    boolean active = true;
    Instant lastSeen;
  }

  @Entity(name = "session")
  static class SessionRow {
    @Id String tokenHash;
    UUID personId;
    String device;
    Instant usedAt;
    Instant expiresAt;
  }

  @Entity(name = "invite")
  static class InviteRow {
    @Id UUID id = UUID.randomUUID();
    String tokenHash;
    String email;
    String role;
    String invitedBy;
    Instant expiresAt;
  }
}
