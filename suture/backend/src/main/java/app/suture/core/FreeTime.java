package app.suture.core;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/** Finds free times between the bookings of one day. All times are minutes after midnight. */
public final class FreeTime {
  public record Span(int from, int to) {
    public boolean meets(Span other) {
      return from < other.to && other.from < to;
    }
  }

  private FreeTime() {}

  /** Start times for a visit of that length inside the shift, on a grid of "step" minutes. */
  public static List<Integer> starts(Span shift, List<Span> busy, int minutes, int step, int notBefore) {
    var out = new ArrayList<Integer>();
    int first = Math.max(shift.from(), notBefore);
    for (int at = ceil(first, step); at + minutes <= shift.to(); at += step) {
      var visit = new Span(at, at + minutes);
      if (busy.stream().noneMatch(visit::meets)) out.add(at);
    }
    return out;
  }

  /** How many visits of that length still fit, one after the other. */
  public static int room(Span shift, List<Span> busy, int minutes) {
    int n = 0;
    int at = shift.from();
    var sorted = busy.stream().sorted(Comparator.comparingInt(Span::from)).toList();
    for (var b : sorted) {
      n += Math.max(0, Math.min(b.from(), shift.to()) - at) / minutes;
      at = Math.max(at, b.to());
    }
    return n + Math.max(0, shift.to() - at) / minutes;
  }

  private static int ceil(int value, int step) {
    return Math.floorDiv(value + step - 1, step) * step;
  }
}
