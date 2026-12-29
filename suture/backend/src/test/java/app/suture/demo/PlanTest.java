package app.suture.demo;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.HashMap;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class PlanTest {
  private static final LocalDate DAY = LocalDate.of(2026, 12, 16);
  private final Plan plan = new Plan(DAY, 660, 4);

  /** Services start at slightly different times and still have to agree on who was where. */
  @Test
  void isTheSameForEveryService() {
    var later = new Plan(DAY, 663, 4);
    assertThat(later.patients).isEqualTo(plan.patients);
    assertThat(later.bookings).hasSameSizeAs(plan.bookings);
    assertThat(later.bookings.stream().map(b -> b.id() + " " + b.start() + b.day() + b.patient().no()).toList()).isEqualTo(plan.bookings.stream().map(b -> b.id() + " " + b.start() + b.day() + b.patient().no()).toList());
    assertThat(later.bookings.stream().filter(b -> b.day().isBefore(DAY)).toList()).isEqualTo(plan.bookings.stream().filter(b -> b.day().isBefore(DAY)).toList());
    assertThat(later.claims).isEqualTo(plan.claims);
  }

  @Test
  void nobodySeesTwoPatientsAtOnce() {
    var busy = new HashMap<String, Integer>();
    plan.bookings.stream().filter(b -> !b.status().equals("CANCELLED")).sorted(java.util.Comparator.comparing(Plan.Booking::day).thenComparing(Plan.Booking::start)).forEach(b -> {
      var key = b.staff().name() + b.day();
      assertThat(b.start()).as(key).isGreaterThanOrEqualTo(busy.getOrDefault(key, 0));
      busy.put(key, b.start() + b.service().minutes());
    });
  }

  @Test
  void onePayerStartsToRefuseScansAtEastgate() {
    var refused = plan.claims.stream().filter(c -> "AUTH".equals(c.denial())).collect(Collectors.groupingBy(c -> c.booking().clinic().name() + " " + c.booking().patient().payer().code(), Collectors.counting()));
    assertThat(refused.get("Eastgate ADVANTAGE")).isGreaterThan(20);
    assertThat(refused.entrySet().stream().filter(e -> !e.getKey().equals("Eastgate ADVANTAGE")).mapToLong(java.util.Map.Entry::getValue).max().orElse(0)).isLessThan(15);
  }

  @ParameterizedTest
  @ValueSource(strings = {"2027-01-01", "2028-02-29", "2026-03-31", "2026-07-05"})
  void worksOnAnyDay(String day) {
    var p = new Plan(LocalDate.parse(day), 5, 3);
    assertThat(p.bookings.stream().filter(b -> b.day().equals(p.today))).isNotEmpty();
    assertThat(p.thinDay.getDayOfWeek().getValue()).isLessThan(6);
    assertThat(p.claims).allMatch(c -> c.answered() == null || !c.answered().isAfter(p.today));
  }
}
