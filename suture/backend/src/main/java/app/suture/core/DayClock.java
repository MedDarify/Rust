package app.suture.core;

/** Where a booking stands at a moment of its own day, for the sample practice. */
public final class DayClock {
  private DayClock() {}

  /**
   * @param start minutes after midnight
   * @param late how far the provider is behind
   */
  public static String status(int start, int minutes, int late, int now) {
    if (now >= start + late + minutes) return "DONE";
    if (now >= start + late) return "IN_ROOM";
    if (now >= start - 8) return "ARRIVED";
    return "BOOKED";
  }

  private static final java.util.List<String> ORDER = java.util.List.of("BOOKED", "ARRIVED", "IN_ROOM", "DONE");

  /** True when "next" is a later step than "from". A visit never goes back by itself. */
  public static boolean isAhead(String from, String next) {
    return ORDER.contains(from) && ORDER.indexOf(next) > ORDER.indexOf(from);
  }
}
