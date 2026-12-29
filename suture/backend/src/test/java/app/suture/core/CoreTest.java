package app.suture.core;

import static org.assertj.core.api.Assertions.assertThat;

import app.suture.core.Access.Area;
import app.suture.core.Access.Level;
import app.suture.core.FreeTime.Span;
import app.suture.core.MedicineCheck.Listed;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class CoreTest {
  @Nested
  class Rights {
    @ParameterizedTest
    @CsvSource({
        "OWNER, ADMIN, EDIT, true", "MANAGER, ADMIN, VIEW, false", "MANAGER, CLINICAL, VIEW, false", "CLINICIAN, CLINICAL, EDIT, true", "CLINICIAN, BILLING, VIEW, false",
        "FRONT_DESK, SCHEDULE, EDIT, true", "FRONT_DESK, BILLING, VIEW, false", "FRONT_DESK, CLINICAL, VIEW, false", "BILLER, BILLING, EDIT, true", "BILLER, PATIENTS, EDIT, false", "BILLER, SCHEDULE, VIEW, false", "NOBODY, PATIENTS, VIEW, false"})
    void followTheTable(String role, Area area, Level need, boolean yes) {
      assertThat(Access.can(role, area, need)).isEqualTo(yes);
    }

    @Test
    void namesOnlyWhatARoleMayDo() {
      assertThat(Access.table("BILLER")).containsEntry("billing", "edit").containsEntry("patients", "view").doesNotContainKeys("clinical", "admin");
      assertThat(Access.table("")).isEmpty();
    }
  }

  @Nested
  class Medicines {
    private final List<Listed> list = List.of(new Listed("1", "Metformin", "500 mg"), new Listed("2", "Lisinopril", "10 mg"));

    @Test
    void noticesAnotherDose() {
      var found = MedicineCheck.compare("Raise metformin to 1000 mg twice a day. Lisinopril stays at 10 mg.", list);
      assertThat(found).singleElement().satisfies(d -> {
        assertThat(d.name()).isEqualTo("Metformin");
        assertThat(d.listed()).isEqualTo("500 mg");
        assertThat(d.written()).isEqualTo("1000 mg");
      });
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {"Metformin 1,000 mg | 1000 mg", "Metformin 2,5 mg | 2.5 mg", "Metformin 0.5 g | 0.5 g"})
    void readsNumbersTheWayPeopleWriteThem(String note, String written) {
      assertThat(MedicineCheck.compare(note, list)).singleElement().satisfies(d -> assertThat(d.written()).isEqualTo(written));
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {"Go on with Metformin 500mg.", "Metformin 500.0 mg", "Metformin works well. Took 1000 mg of something else.", "Metforminex 850 mg", "No medicines today."})
    void staysQuietOtherwise(String note) {
      assertThat(MedicineCheck.compare(note, list)).isEmpty();
    }
  }

  @Nested
  class Gaps {
    private final Span shift = new Span(480, 600);

    @Test
    void offersOnlyFreeStarts() {
      assertThat(FreeTime.starts(shift, List.of(new Span(500, 540)), 20, 20, 0)).containsExactly(480, 540, 560, 580);
    }

    @Test
    void skipsWhatIsOverAndRoundsUp() {
      assertThat(FreeTime.starts(shift, List.of(), 30, 10, 545)).containsExactly(550, 560, 570);
      assertThat(FreeTime.starts(shift, List.of(), 180, 10, 0)).isEmpty();
    }

    @Test
    void countsWhatStillFits() {
      assertThat(FreeTime.room(shift, List.of(new Span(540, 560), new Span(480, 500)), 20)).isEqualTo(4);
      assertThat(FreeTime.room(shift, List.of(new Span(470, 700)), 20)).isZero();
    }
  }

  @Nested
  class Days {
    @ParameterizedTest
    @CsvSource({"500, BOOKED", "592, ARRIVED", "605, ARRIVED", "615, IN_ROOM", "640, DONE"})
    void aVisitMovesThroughItsDay(int now, String status) {
      assertThat(DayClock.status(600, 20, 10, now)).isEqualTo(status);
    }

    @Test
    void neverGoesBack() {
      assertThat(DayClock.isAhead("BOOKED", "IN_ROOM")).isTrue();
      assertThat(DayClock.isAhead("DONE", "ARRIVED")).isFalse();
      assertThat(DayClock.isAhead("CANCELLED", "DONE")).isFalse();
    }

    @Test
    void anUnknownZoneIsNoReasonToStop() {
      assertThat(Clock.zoneOf("Nowhere/City").getId()).isEqualTo("UTC");
      assertThat(Clock.zoneOf(null).getId()).isEqualTo("UTC");
      assertThat(Clock.zoneOf("Europe/Paris").getId()).isEqualTo("Europe/Paris");
      assertThat(Clock.minuteOf(Clock.at(LocalDate.of(2026, 5, 4), 615))).isEqualTo(615);
    }
  }

  @Nested
  class Words {
    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {"123400 | $1,234 | $1.2K", "1250 | $12.50 | $13", "-31100 | -$311 | -$311", "123456789 | $1,234,567.89 | $1.23M", "0 | $0 | $0"})
    void money(long cents, String full, String brief) {
      assertThat(Text.usd(cents)).isEqualTo(full);
      assertThat(Text.usdShort(cents)).isEqualTo(brief);
    }

    @Test
    void countsAndDays() {
      assertThat(Text.plural(1, "claim")).isEqualTo("1 claim");
      assertThat(Text.plural(1200, "claim")).isEqualTo("1,200 claims");
      assertThat(Text.plural(2, "visit is", "visits are")).isEqualTo("2 visits are");
      assertThat(Text.percent(.0815)).isEqualTo("8.2%");
      assertThat(Text.weekday(LocalDate.of(2026, 12, 28))).isEqualTo("Monday, Dec 28");
      assertThat(Text.like(" 50%_a ")).isEqualTo("%50\\%\\_a%");
    }
  }

  @Test
  void aTokenIsLongAndItsHashIsNot() {
    assertThat(Secrets.token()).hasSizeGreaterThan(40).isNotEqualTo(Secrets.token());
    assertThat(Secrets.hash("a")).hasSize(64).isEqualTo(Secrets.hash("a"));
    assertThat(Secrets.same("a", "b")).isFalse();
  }

  @Test
  void anAllergyIsFoundByItsName() {
    assertThat(MedicineCheck.sameName("Penicillin V", "penicillin")).isTrue();
    assertThat(MedicineCheck.sameName("Sulfa", "Sulfa drugs")).isTrue();
    assertThat(MedicineCheck.sameName("Metformin", "Penicillin")).isFalse();
    assertThat(MedicineCheck.sameName("Latexin", "Latex")).isFalse();
    assertThat(MedicineCheck.sameName("Metformin", " ")).isFalse();
  }
}
