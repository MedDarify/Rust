package app.suture.common;

/** Something the person can fix or should know, in words they can read. */
public class Problem extends RuntimeException {
  public enum Kind { WRONG, SIGNED_OUT, NOT_ALLOWED, GONE, CLASH, SLOW_DOWN }

  private final Kind kind;
  private final String field;

  private Problem(Kind kind, String message, String field) {
    super(message, null, false, false);
    this.kind = kind;
    this.field = field;
  }

  public Kind kind() {
    return kind;
  }

  /** The input it belongs to, or an empty text. */
  public String field() {
    return field;
  }

  public static Problem wrong(String message, String field) {
    return new Problem(Kind.WRONG, message, field);
  }

  public static Problem wrong(String message) {
    return new Problem(Kind.WRONG, message, "");
  }

  public static Problem gone(String what) {
    return new Problem(Kind.GONE, "This " + what + " doesn't exist.", "");
  }

  /** Someone else was faster, or the thing is not in a state for this. */
  public static Problem clash(String message) {
    return new Problem(Kind.CLASH, message, "");
  }

  public static Problem signedOut(String message) {
    return new Problem(Kind.SIGNED_OUT, message, "");
  }

  public static Problem notAllowed() {
    return new Problem(Kind.NOT_ALLOWED, "Your role does not allow this. Ask the practice owner if you need it.", "");
  }

  public static Problem slowDown(String message) {
    return new Problem(Kind.SLOW_DOWN, message, "");
  }

  /** Asks for a text that is there and not too long, and takes the spaces off its ends. */
  public static String need(String value, int max, String what, String field) {
    var clean = value == null ? "" : value.strip();
    if (clean.isEmpty()) throw wrong("Enter " + what + ".", field);
    if (clean.length() > max) throw wrong("Keep this under " + max + " characters.", field);
    return clean;
  }

  public static String most(String value, int max, String field) {
    var clean = value == null ? "" : value.strip();
    if (clean.length() > max) throw wrong("Keep this under " + max + " characters.", field);
    return clean;
  }

  public static java.time.LocalDate day(String value, String field) {
    try {
      return java.time.LocalDate.parse(value);
    } catch (java.time.DateTimeException e) {
      throw wrong("Pick a day.", field);
    }
  }

  public static java.time.Instant moment(String value, String field) {
    try {
      return java.time.Instant.parse(value);
    } catch (java.time.DateTimeException e) {
      throw wrong("Pick a time.", field);
    }
  }

  public static java.util.UUID id(String value, String what) {
    try {
      return java.util.UUID.fromString(value);
    } catch (IllegalArgumentException e) {
      throw gone(what);
    }
  }
}
