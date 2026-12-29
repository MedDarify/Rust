package app.suture.core;

import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.Map;

/** Who may see and change what. The gateway asks this before it passes anything on. */
public final class Access {
  public enum Area { PATIENTS, SCHEDULE, CLINICAL, BILLING, WORKFORCE, LOCATIONS, INTELLIGENCE, REPORTS, ADMIN }

  public enum Level { NONE, VIEW, EDIT }

  public enum Role {
    OWNER("EEEEEEEEE"),
    MANAGER("EENVEEEE-"),
    CLINICIAN("EVE-VVV--"),
    FRONT_DESK("EE---V---"),
    BILLER("V--E-VVV-");

    private final Map<Area, Level> rights = new EnumMap<>(Area.class);

    Role(String row) {
      for (Area area : Area.values()) {
        rights.put(area, switch (row.charAt(area.ordinal())) {
          case 'E' -> Level.EDIT;
          case 'V' -> Level.VIEW;
          default -> Level.NONE;
        });
      }
    }
  }

  private Access() {}

  public static boolean isRole(String role) {
    for (Role r : Role.values()) if (r.name().equals(role)) return true;
    return false;
  }

  public static boolean can(String role, Area area, Level need) {
    return isRole(role) && Role.valueOf(role).rights.get(area).compareTo(need) >= 0;
  }

  /** What a role may do, in the words the web app reads. */
  public static Map<String, String> table(String role) {
    var out = new LinkedHashMap<String, String>();
    if (isRole(role)) {
      Role.valueOf(role).rights.forEach((area, level) -> {
        if (level != Level.NONE) out.put(area.name().toLowerCase(), level.name().toLowerCase());
      });
    }
    return out;
  }
}
