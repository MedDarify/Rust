package app.suture.core;

import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/** Numbers and days in sentences. */
public final class Text {
  private Text() {}

  public static String usd(long cents) {
    return (cents < 0 ? "-$" : "$") + new DecimalFormat(cents % 100 == 0 ? "#,##0" : "#,##0.00", DecimalFormatSymbols.getInstance(Locale.US)).format(Math.abs(cents) / 100.0);
  }

  /** $18.4K */
  public static String usdShort(long cents) {
    double d = Math.abs(cents) / 100.0;
    if (d < 1000) return usd(Math.round(cents / 100.0) * 100);
    String sign = cents < 0 ? "-$" : "$";
    return d < 1_000_000 ? sign + String.format(Locale.US, "%.1fK", d / 1000) : sign + String.format(Locale.US, "%.2fM", d / 1_000_000);
  }

  /** 4,279 */
  public static String count(long n) {
    return String.format(Locale.US, "%,d", n);
  }

  public static String plural(long n, String one, String many) {
    return String.format(Locale.US, "%,d %s", n, n == 1 ? one : many);
  }

  public static String plural(long n, String one) {
    return plural(n, one, one + "s");
  }

  public static String percent(double share) {
    return String.format(Locale.US, "%.1f%%", share * 100);
  }

  /** Nov 24 */
  public static String day(LocalDate day) {
    return day.format(DateTimeFormatter.ofPattern("MMM d", Locale.US));
  }

  public static String weekday(LocalDate day) {
    return day.format(DateTimeFormatter.ofPattern("EEEE, MMM d", Locale.US));
  }

  /** For LIKE: % and _ are ordinary characters. */
  public static String like(String q) {
    return "%" + q.strip().replaceAll("([\\\\%_])", "\\\\$1") + "%";
  }
}
