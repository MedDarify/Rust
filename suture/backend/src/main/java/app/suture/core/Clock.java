package app.suture.core;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.ZonedDateTime;

/** The clinics' clock. Every "today" in the app is a day there, not on the server. */
public final class Clock {
  private static final ZoneId ZONE = zoneOf(System.getProperty("clinic.timezone", System.getenv("CLINIC_TIMEZONE")));

  private Clock() {}

  static ZoneId zoneOf(String name) {
    try {
      return name == null || name.isBlank() ? ZoneId.of("UTC") : ZoneId.of(name);
    } catch (java.time.DateTimeException e) {
      return ZoneId.of("UTC");
    }
  }

  public static ZoneId zone() {
    return ZONE;
  }

  public static LocalDate today() {
    return LocalDate.now(ZONE);
  }

  public static ZonedDateTime at(Instant moment) {
    return moment.atZone(ZONE);
  }

  /** A moment on that day, some minutes after midnight. */
  public static Instant at(LocalDate day, int minutes) {
    return day.atTime(LocalTime.MIDNIGHT).plusMinutes(minutes).atZone(ZONE).toInstant();
  }

  public static int minuteOf(Instant moment) {
    var t = at(moment);
    return t.getHour() * 60 + t.getMinute();
  }

  /** The last month that is over. Its numbers don't change shape any more. */
  public static YearMonth lastMonth() {
    return YearMonth.from(today()).minusMonths(1);
  }
}
