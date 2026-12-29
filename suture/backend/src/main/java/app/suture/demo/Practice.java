package app.suture.demo;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

/** The sample practice: its clinics, staff and the people who sign in. All of them are made up. */
public final class Practice {
  public static final String NAME = "Alder Medical Group";

  public record ClinicSeed(String slug, String name, String address, String phone, int opens, int closes, boolean imaging, int waited, List<Double> payers) {
    public UUID id() {
      return Practice.id("clinic:" + slug);
    }
  }

  /** "weekend" is 0 for Saturday off and Sunday off, 1 for Saturdays, 2 for Sundays. */
  public record StaffSeed(String clinic, String name, String role, String title, int weekend, int licenceDays) {
    public UUID id() {
      return Practice.id("staff:" + name);
    }

    public UUID clinicId() {
      return Practice.id("clinic:" + clinic);
    }

    public String email() {
      return name.replaceAll("^Dr\\. ", "").toLowerCase().replaceAll("[^a-z ]", "").replace(' ', '.') + "@alder.test";
    }
  }

  public record Login(String name, String email, String role) {}

  public static final List<ClinicSeed> CLINICS = List.of(
      new ClinicSeed("harbor", "Harbor", "12 Quay Street", "+1 555 0110", 480, 1080, true, 14, List.of(0.48, 0.20, 0.12, 0.10, 0.10)),
      new ClinicSeed("millbrook", "Millbrook", "301 Mill Road", "+1 555 0120", 480, 1080, false, 12, List.of(0.44, 0.22, 0.12, 0.13, 0.09)),
      new ClinicSeed("eastgate", "Eastgate", "88 Station Avenue", "+1 555 0130", 480, 1080, true, 23, List.of(0.29, 0.17, 0.33, 0.13, 0.08)),
      new ClinicSeed("fernhill", "Fernhill", "7 Orchard Lane", "+1 555 0140", 480, 1020, false, 11, List.of(0.40, 0.26, 0.12, 0.12, 0.10)));

  public static final List<StaffSeed> STAFF = List.of(
      new StaffSeed("harbor", "Dr. Leila Haddad", "PROVIDER", "Family medicine", 1, 410),
      new StaffSeed("harbor", "Dr. Owen Brandt", "PROVIDER", "Internal medicine", 2, 220),
      new StaffSeed("harbor", "Dr. Mei Tanaka", "PROVIDER", "Cardiology", 0, 35),
      new StaffSeed("harbor", "Dr. Samuel Okoro", "PROVIDER", "Radiology", 1, 510),
      new StaffSeed("harbor", "Ruth Castellan", "PROVIDER", "Nurse practitioner", 2, 640),
      new StaffSeed("millbrook", "Dr. Anneke Visser", "PROVIDER", "Family medicine", 1, 300),
      new StaffSeed("millbrook", "Dr. Rafael Monteiro", "PROVIDER", "Endocrinology", 0, 180),
      new StaffSeed("millbrook", "Dr. Hana Kovac", "PROVIDER", "Pediatrics", 2, 720),
      new StaffSeed("millbrook", "Joel Amsel", "PROVIDER", "Physician assistant", 1, 95),
      new StaffSeed("eastgate", "Dr. Tomas Rivas", "PROVIDER", "Orthopedics", 1, 280),
      new StaffSeed("eastgate", "Dr. Ingrid Solheim", "PROVIDER", "Radiology", 2, 21),
      new StaffSeed("eastgate", "Dr. Kwame Boateng", "PROVIDER", "Family medicine", 1, 460),
      new StaffSeed("eastgate", "Nora Whitfield", "PROVIDER", "Nurse practitioner", 2, 390),
      new StaffSeed("fernhill", "Dr. Clara Dubois", "PROVIDER", "Family medicine", 1, 330),
      new StaffSeed("fernhill", "Dr. Yusuf Demir", "PROVIDER", "Internal medicine", 2, 250),
      new StaffSeed("harbor", "Dana Pruitt", "NURSE", "Registered nurse", 1, 200),
      new StaffSeed("harbor", "Felix Aurand", "NURSE", "Registered nurse", 2, 340),
      new StaffSeed("harbor", "June Albright", "DESK", "Front desk lead", 1, 0),
      new StaffSeed("harbor", "Victor Lam", "TECH", "Imaging technician", 0, 150),
      new StaffSeed("millbrook", "Olive Sandoval", "NURSE", "Registered nurse", 1, 510),
      new StaffSeed("millbrook", "Peter Nowak", "DESK", "Front desk", 2, 0),
      new StaffSeed("millbrook", "Amara Diallo", "NURSE", "Medical assistant", 2, 27),
      new StaffSeed("eastgate", "Grace Lindqvist", "NURSE", "Registered nurse", 1, 600),
      new StaffSeed("eastgate", "Theo Marsh", "DESK", "Front desk", 1, 0),
      new StaffSeed("eastgate", "Bianca Ferro", "TECH", "Imaging technician", 2, 310),
      new StaffSeed("fernhill", "Simone Achterberg", "NURSE", "Registered nurse", 1, 420),
      new StaffSeed("fernhill", "Kofi Mensah", "DESK", "Front desk", 2, 0));

  public static final List<Login> LOGINS = List.of(
      new Login("Dr. Leila Haddad", "owner@suture.test", "OWNER"),
      new Login("Marcus Oyelaran", "manager@suture.test", "MANAGER"),
      new Login("Dr. Tomas Rivas", "doctor@suture.test", "CLINICIAN"),
      new Login("June Albright", "frontdesk@suture.test", "FRONT_DESK"),
      new Login("Priya Raman", "billing@suture.test", "BILLER"));

  /** The clinic where one payer started to refuse scans, and the provider who runs late today. */
  public static final String TROUBLED = "eastgate";
  public static final String LATE_TODAY = "Dr. Tomas Rivas";

  static final String[] FIRST = {"Amos", "Beatriz", "Calvin", "Delphine", "Elias", "Farah", "Gideon", "Hilda", "Ivan", "Jasmine", "Karim", "Lena", "Mateo", "Nadia", "Oscar", "Paloma", "Quentin", "Rosa", "Stefan", "Tamara", "Umar", "Vera", "Wesley", "Ximena", "Yara", "Zoltan", "Alma", "Boris", "Celia", "Dimitri", "Edith", "Fabian", "Greta", "Hugo", "Irene", "Jonas", "Kaya", "Luther", "Marta", "Nils", "Odessa", "Philip", "Renata", "Silas", "Thea", "Ulrich", "Violet", "Warren", "Yvonne", "Zane", "Adele", "Bashir", "Corinne", "Desmond", "Esther", "Floyd", "Gloria", "Harvey", "Ines", "Jerome"};
  static final java.util.Set<String> MEN = java.util.Set.of("Amos", "Calvin", "Elias", "Gideon", "Ivan", "Karim", "Mateo", "Oscar", "Quentin", "Stefan", "Umar", "Wesley", "Zoltan", "Boris", "Dimitri", "Fabian", "Hugo", "Jonas",
      "Luther", "Nils", "Philip", "Silas", "Ulrich", "Warren", "Zane", "Bashir", "Desmond", "Floyd", "Harvey", "Jerome");
  static final String[] LAST = {"Whitlock", "Abara", "Berglund", "Carver", "Delacroix", "Eastman", "Farouk", "Gallagher", "Hargrove", "Ibarra", "Jankowski", "Kessler", "Lindholm", "Marchetti", "Novak", "Osei", "Pemberton", "Quiroga", "Rutledge", "Santoro", "Thackeray", "Underwood", "Valdez", "Winslow", "Yamada", "Zeller", "Ashford", "Boucher", "Cordova", "Dunmore", "Ekström", "Fontaine", "Grimaldi", "Holloway", "Iversen", "Jaffe", "Kaplan", "Lombardi", "Merrick", "Nakamura", "Ortega", "Prescott", "Radcliffe", "Sorensen", "Tillman", "Vance", "Weatherby", "Yates", "Zimmer", "Alvarado", "Bright", "Coleridge", "Dorsey", "Ellison", "Fairbanks", "Goddard", "Hawthorne", "Ingram", "Joyner", "Kirkland", "Langley", "Mercado"};

  private Practice() {}

  /** The same name always gives the same id, in every service. */
  public static UUID id(String name) {
    return UUID.nameUUIDFromBytes(name.getBytes(StandardCharsets.UTF_8));
  }
}
