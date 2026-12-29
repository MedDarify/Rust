package app.suture.insights;

import app.suture.common.Peers;
import app.suture.core.Clock;
import app.suture.proto.Chart;
import app.suture.proto.Clinic;
import app.suture.proto.Empty;
import app.suture.proto.Fact;
import app.suture.proto.Find;
import app.suture.proto.Slice;
import app.suture.proto.Sure;
import java.time.DayOfWeek;
import java.time.YearMonth;
import java.time.format.TextStyle;
import java.util.List;
import java.util.Locale;
import org.springframework.stereotype.Component;

/** Small helpers the findings, the answers and the reports share. */
@Component
class Facts {
  final Peers peers;

  Facts(Peers peers) {
    this.peers = peers;
  }

  List<Clinic> clinics() {
    return peers.schedule.listClinics(Empty.getDefaultInstance()).getClinicsList();
  }

  static String nameOf(List<Clinic> clinics, String id) {
    return clinics.stream().filter(c -> c.getId().equals(id)).map(Clinic::getName).findFirst().orElse("All clinics");
  }

  static Find month(YearMonth m, String clinic) {
    return Find.newBuilder().setFrom(m.atDay(1).toString()).setTo(m.atEndOfMonth().toString()).setClinicId(clinic).build();
  }

  static String monthName(YearMonth m) {
    return m.getMonth().getDisplayName(TextStyle.FULL, Locale.US);
  }

  static String weekday(int iso) {
    return DayOfWeek.of(iso).getDisplayName(TextStyle.FULL, Locale.US);
  }

  static Fact fact(String label, String value, String note, String target) {
    return Fact.newBuilder().setLabel(label).setValue(value).setNote(note).setTarget(target).build();
  }

  static Fact fact(String label, String value) {
    return fact(label, value, "", "");
  }

  static Sure sure(String label, String level, double score) {
    return Sure.newBuilder().setLabel(label).setLevel(level).setScore(score).build();
  }

  static Slice slice(String key, String label, double value, double other) {
    return Slice.newBuilder().setKey(key).setLabel(label).setValue(value).setOther(other).build();
  }

  static Chart.Builder chart(String kind, String title, String note, String unit) {
    return Chart.newBuilder().setKind(kind).setTitle(title).setNote(note).setUnit(unit);
  }

  static YearMonth lastMonth() {
    return Clock.lastMonth();
  }
}
