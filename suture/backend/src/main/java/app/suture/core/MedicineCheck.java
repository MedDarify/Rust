package app.suture.core;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Compares the doses written in a visit note with the patient's medicine list. It only says that the two
 * differ. Which one is right is for the clinician to decide, and it never proposes a dose.
 */
public final class MedicineCheck {
  public record Listed(String id, String name, String dose) {}

  public record Difference(String id, String name, String listed, String written) {}

  private static final String AMOUNT = "(?<![\\d.,])(\\d{1,7}+(?:[.,]\\d{1,4}+)?+)\\s?(mg|mcg|g|ml|units?|iu)\\b";

  private MedicineCheck() {}

  public static List<Difference> compare(String note, List<Listed> medicines) {
    var out = new ArrayList<Difference>();
    for (var m : medicines) {
      // The first amount within a few words after the name, in the same sentence.
      var found = Pattern.compile("\\b" + Pattern.quote(m.name()) + "\\b[^.;\\n]{0,40}?" + AMOUNT, Pattern.CASE_INSENSITIVE).matcher(note);
      while (found.find()) {
        var written = amount(found.group(1), found.group(2));
        if (!written.equals(normal(m.dose()))) {
          out.add(new Difference(m.id(), m.name(), m.dose(), written));
          break;
        }
      }
    }
    return out;
  }

  /**
   * Whether a medicine carries the name of an allergy, as in "Penicillin V" and "Penicillin". It compares
   * words only. It does not know which other medicines belong to the same family.
   */
  public static boolean sameName(String medicine, String allergy) {
    if (allergy.isBlank() || medicine.isBlank()) return false;
    return holds(medicine, allergy) || holds(allergy, medicine);
  }

  private static boolean holds(String text, String word) {
    return Pattern.compile("(?<![\\p{L}\\d])" + Pattern.quote(word.strip()) + "(?![\\p{L}\\d])", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE).matcher(text).find();
  }

  private static String normal(String dose) {
    var m = Pattern.compile(AMOUNT, Pattern.CASE_INSENSITIVE).matcher(dose);
    return m.find() ? amount(m.group(1), m.group(2)) : dose;
  }

  /** 1,000 is a thousand. 2,5 is two and a half. */
  private static String amount(String number, String unit) {
    var n = new java.math.BigDecimal(number.replaceFirst(",(?=\\d{3}$)", "").replace(',', '.')).stripTrailingZeros().toPlainString();
    return n + " " + unit.toLowerCase().replaceFirst("^units?$", "units");
  }
}
