package app.suture.common;

import java.util.function.Supplier;

/** Who a piece of work is done for. It travels with every call from service to service. */
public record Caller(String id, String name, String role) {
  /** Work the app does by itself. */
  public static final Caller SUTURE = new Caller("", "Suture", "");
  private static final ThreadLocal<Caller> NOW = new ThreadLocal<>();

  public static Caller now() {
    var c = NOW.get();
    return c == null ? SUTURE : c;
  }

  public static <T> T run(Caller who, Supplier<T> work) {
    var before = NOW.get();
    NOW.set(who);
    try {
      return work.get();
    } finally {
      if (before == null) NOW.remove();
      else NOW.set(before);
    }
  }
}
