package app.suture.demo;

import app.suture.core.DayClock;
import app.suture.core.Prices;
import app.suture.core.Prices.Payer;
import app.suture.core.Prices.Service;
import app.suture.demo.Practice.ClinicSeed;
import app.suture.demo.Practice.StaffSeed;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.UUID;

/**
 * More than a year of the sample practice, made up from one seed. Every service builds the whole plan for itself and
 * stores its own part, so the parts fit together although no service reads the database of another.
 */
public final class Plan {
  public record Patient(UUID id, String no, String name, LocalDate born, String sex, String phone, String email, Payer payer, String member, ClinicSeed clinic, LocalDate since) {}

  /** "waited" and "late" are minutes. "noted" is false when the visit note was never signed. */
  public record Booking(UUID id, Patient patient, StaffSeed staff, ClinicSeed clinic, LocalDate day, int start, Service service, String source, String status, int waited, int late, int daysAhead, boolean again, boolean noted) {
    public boolean seen() {
      return status.equals("DONE");
    }
  }

  /** "answered" is null while the payer has not answered. "reworked" is the day someone took up a refused claim. */
  public record ClaimSeed(UUID id, String no, Booking booking, int cents, String status, String denial, String authNo, LocalDate sent, LocalDate answered, LocalDate appealBy, LocalDate reworked, LocalDate recovered) {}

  public static final int AHEAD = 42;
  private static final String[] SOURCES = {"PHONE", "ONLINE", "REFERRAL", "WALK_IN"};

  public final LocalDate today;
  public final LocalDate start;
  /** From this day on, one payer refuses scans at one clinic when the approval number is missing. */
  public final LocalDate trouble;
  /** A weekday soon with far too few bookings at Millbrook. */
  public final LocalDate thinDay;
  public final List<Patient> patients = new ArrayList<>();
  public final List<Booking> bookings = new ArrayList<>();
  public final List<ClaimSeed> claims = new ArrayList<>();
  private final Random dice = new Random(4711);
  private final int minuteNow;

  public Plan(LocalDate today, int minuteNow, int months) {
    this.today = today;
    this.minuteNow = minuteNow;
    this.start = YearMonth.from(today).minusMonths(months - 1L).atDay(1);
    this.trouble = YearMonth.from(today).minusMonths(1).atDay(5);
    var thin = today.plusDays(3);
    while (thin.getDayOfWeek().getValue() > 5) thin = thin.plusDays(1);
    this.thinDay = thin;
    makePatients(Math.min(3600, 500 + months * 260));
    makeBookings();
    makeClaims();
  }

  private double roll() {
    return dice.nextDouble();
  }

  private int between(int low, int high) {
    return low + dice.nextInt(high - low + 1);
  }

  private <T> T pick(T[] of) {
    return of[dice.nextInt(of.length)];
  }

  private static int weighted(double roll, double... shares) {
    for (int i = 0; i < shares.length; i++) {
      roll -= shares[i];
      if (roll < 0) return i;
    }
    return shares.length - 1;
  }

  private void makePatients(int many) {
    for (int i = 0; i < many; i++) {
      var clinic = Practice.CLINICS.get(weighted(roll(), .33, .27, .26, .14));
      var payer = Prices.PAYERS.get(weighted(roll(), clinic.payers().stream().mapToDouble(x -> x).toArray()));
      int age = switch (payer.code()) {
        case "MEDICARE", "ADVANTAGE" -> between(65, 88);
        default -> between(3, 64);
      };
      var first = pick(Practice.FIRST);
      var name = first + " " + pick(Practice.LAST);
      var no = "AM-" + (20_000 + i);
      var member = payer.code().equals("SELF") ? "" : payer.code().charAt(0) + String.format("%08d", 31_000_000 + dice.nextInt(60_000_000));
      patients.add(new Patient(Practice.id("patient:" + i), no, name, today.minusYears(age).minusDays(dice.nextInt(365)), Practice.MEN.contains(first) ? "Male" : "Female",
          String.format("+1 555 %04d", 1000 + dice.nextInt(9000)), name.toLowerCase().replaceAll("[^a-z ]", "").replace(' ', '.') + i + "@mail.test",
          payer, member, clinic, today.minusDays(between(20, 2600))));
    }
  }

  /** 0 when the provider is off that day. */
  private static boolean works(StaffSeed s, LocalDate day) {
    int d = day.getDayOfWeek().getValue();
    // Saturday and Sunday are shared, and each of those days is given back in the week.
    if (d == 6) return s.weekend() == 1;
    if (d == 7) return s.weekend() == 2;
    return s.weekend() == 0 || d != 2 + (Math.abs(s.name().hashCode()) % 3);
  }

  /** Minutes after midnight, or null on a day off. */
  public static int[] shift(StaffSeed s, LocalDate day) {
    if (!works(s, day)) return new int[0];
    boolean early = Math.floorMod(s.name().hashCode() + day.getDayOfYear() / 7, 2) == 0;
    int from = early ? 480 : 540;
    return new int[] {from, Math.min(from + 510, s.clinic().equals("fernhill") ? 1020 : 1080)};
  }

  private void makeBookings() {
    var byClinic = new HashMap<String, List<Patient>>();
    for (var p : patients) byClinic.computeIfAbsent(p.clinic().slug(), k -> new ArrayList<>()).add(p);
    var clinics = new HashMap<String, ClinicSeed>();
    for (var c : Practice.CLINICS) clinics.put(c.slug(), c);
    int n = 0;
    for (var day = start; !day.isAfter(today.plusDays(AHEAD)); day = day.plusDays(1)) {
      for (var staff : Practice.STAFF) {
        var hours = shift(staff, day);
        if (!staff.role().equals("PROVIDER") || hours.length == 0) continue;
        var clinic = clinics.get(staff.clinic());
        double full = fullness(day, clinic);
        int late = day.equals(today) ? (staff.name().equals(Practice.LATE_TODAY) ? 32 : between(0, 9)) : 0;
        int at = hours[0];
        while (at < hours[1] - 20) {
          if (at >= 720 && at < 760) at = 760;
          var service = service(staff, clinic);
          if (at + service.minutes() > hours[1]) break;
          if (roll() < full) bookings.add(booking(n++, byClinic.get(clinic.slug()), staff, clinic, day, at, service, late));
          at += service.minutes();
        }
      }
    }
  }

  private double fullness(LocalDate day, ClinicSeed clinic) {
    if (day.equals(thinDay) && clinic.slug().equals("millbrook")) return .26;
    long ahead = today.until(day, java.time.temporal.ChronoUnit.DAYS);
    double grow = .70 + .08 * Math.min(1, start.until(day, java.time.temporal.ChronoUnit.DAYS) / 380.0);
    // The holidays are quiet.
    if (day.getMonthValue() == 12 && day.getDayOfMonth() > 23 && !day.equals(today)) grow -= .14;
    return ahead <= 0 ? grow : Math.max(.12, grow - ahead * .016);
  }

  private Service service(StaffSeed staff, ClinicSeed clinic) {
    if (staff.title().equals("Radiology")) return Prices.SERVICES.get(5 + weighted(roll(), .30, .27, .22, .21));
    double imaging = clinic.imaging() ? .05 : 0;
    int i = weighted(roll(), .44 - imaging, .19, .13, .16, .08, imaging);
    return i == 5 ? Prices.SERVICES.get(5 + dice.nextInt(4)) : Prices.SERVICES.get(i);
  }

  private Booking booking(int n, List<Patient> people, StaffSeed staff, ClinicSeed clinic, LocalDate day, int at, Service service, int late) {
    // Some people come often: the square pulls the pick to the front of the list.
    double r = roll();
    var patient = people.get((int) (r * r * people.size()));
    double fate = roll();
    double noShow = day.getDayOfWeek() == DayOfWeek.MONDAY ? .095 : .055;
    String status;
    if (fate < noShow) status = "NO_SHOW";
    else if (fate < noShow + .10) status = "CANCELLED";
    else if (fate < noShow + .112) status = "LEFT";
    else status = "DONE";
    int busy = (at >= 600 && at < 700) || (at >= 880 && at < 980) ? 7 : 0;
    int wait = Math.max(0, clinic.waited() + busy + (int) Math.round(dice.nextGaussian() * 6));
    if (day.isAfter(today)) status = fate < .03 ? "CANCELLED" : "BOOKED";
    else if (day.equals(today)) {
      var clock = DayClock.status(at, service.minutes(), late, minuteNow);
      if (status.equals("LEFT") || (status.equals("NO_SHOW") && minuteNow < at + 20)) status = "DONE";
      if (status.equals("DONE")) status = clock;
      if (status.equals("DONE") || status.equals("IN_ROOM")) wait = Math.max(wait, late);
    }
    boolean again = status.equals("CANCELLED") && roll() < .3;
    long age = day.until(today, java.time.temporal.ChronoUnit.DAYS);
    boolean noted = !(status.equals("DONE") && age < 6 && roll() < (age == 0 ? .45 : .035));
    return new Booking(Practice.id("booking:" + n), patient, staff, clinic, day, at, service, SOURCES[weighted(roll(), .42, .32, .15, .11)], status, wait, late, between(1, 17), again, noted);
  }

  private boolean isTrouble(Booking b) {
    return b.clinic().slug().equals(Practice.TROUBLED) && b.patient().payer().code().equals("ADVANTAGE") && b.service().kind().equals("IMAGING") && !b.day().isBefore(trouble);
  }

  private void makeClaims() {
    int n = 0;
    int held = 0;
    for (var b : bookings) {
      if (!b.seen() || b.day().equals(today)) continue;
      var claim = claim(n++, b);
      if (claim.status().equals("DENIED") && isTrouble(b) && !claim.authNo().isEmpty() && held < 3 && n % 3 == 0) {
        // Three of them have no signed visit note, so they can't go out yet.
        held++;
        var open = new Booking(b.id(), b.patient(), b.staff(), b.clinic(), b.day(), b.start(), b.service(), b.source(), b.status(), b.waited(), b.late(), b.daysAhead(), b.again(), false);
        unsigned.put(b.id(), open);
        claim = new ClaimSeed(claim.id(), claim.no(), open, claim.cents(), claim.status(), claim.denial(), claim.authNo(), claim.sent(), claim.answered(), claim.appealBy(), null, null);
      }
      claims.add(claim);
    }
    bookings.replaceAll(b -> unsigned.getOrDefault(b.id(), b));
  }

  private final Map<UUID, Booking> unsigned = new HashMap<>();

  private ClaimSeed claim(int n, Booking b) {
    var payer = b.patient().payer();
    int cents = (int) Math.round(b.service().cents() * payer.share() / 100) * 100;
    long age = b.day().until(today, java.time.temporal.ChronoUnit.DAYS);
    var id = Practice.id("claim:" + n);
    var no = "CL-" + (40_000 + n);
    boolean trouble = isTrouble(b);
    boolean forgotten = age < 60 && !trouble && roll() < .022;
    if (age <= 2 || forgotten || !b.noted()) return new ClaimSeed(id, no, b, cents, "DRAFT", "", "", null, null, null, null, null);
    var sent = b.day().plusDays(between(1, 2));
    boolean refused = !payer.code().equals("SELF") && roll() < (trouble ? .80 : b.service().kind().equals("IMAGING") ? .085 : .052);
    var answered = sent.plusDays(refused ? between(3, 8) : Math.max(2, payer.days() + between(-6, 6)));
    var auth = b.service().needsApproval() ? "PA-" + (700_000 + dice.nextInt(99_999)) : "";
    if (answered.isAfter(today)) return new ClaimSeed(id, no, b, cents, "SENT", "", auth, sent, null, null, null, null);
    if (!refused) return new ClaimSeed(id, no, b, cents, "PAID", "", auth, sent, answered, null, null, null);
    var denial = trouble ? "AUTH" : new String[] {"AUTH", "MEMBER", "NOTE", "COVER", "LATE"}[weighted(roll(), b.service().needsApproval() ? .45 : 0, .32, .26, .24, .18)];
    var found = denial.equals("AUTH") && roll() < (trouble ? .78 : .4) ? auth : "";
    var appealBy = answered.plusDays(60);
    long open = answered.until(today, java.time.temporal.ChronoUnit.DAYS);
    if (trouble || open < 6 || roll() < Math.max(.12, .8 - open * .02)) {
      return new ClaimSeed(id, no, b, cents, open > 75 ? "LOST" : "DENIED", denial, found, sent, answered, appealBy, null, null);
    }
    var reworked = answered.plusDays(between(3, 6));
    var back = reworked.plusDays(between(14, 24));
    if (back.isAfter(today)) return new ClaimSeed(id, no, b, cents, "APPEALED", denial, auth, sent, answered, appealBy, reworked, null);
    boolean won = roll() < .64;
    return new ClaimSeed(id, no, b, cents, won ? "PAID" : "LOST", denial, auth, sent, answered, appealBy, reworked, won ? back : null);
  }
}
