package app.suture.schedule;

import app.suture.common.Store;
import app.suture.common.Taker;
import app.suture.proto.Event;
import app.suture.proto.Visit;
import app.suture.schedule.Tables.BookingRow;
import java.time.Instant;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** When the note of a visit is signed, the visit is over and its room is free. */
@Component
class SignedNotes implements Taker {
  private final Store store;

  SignedNotes(Store store) {
    this.store = store;
  }

  @Override
  public void take(Event event) {
    if (!event.getTopic().equals("visit.signed")) return;
    var b = store.find(BookingRow.class, UUID.fromString(body(event, Visit.getDefaultInstance()).getId()));
    if (b == null || !b.status.equals("IN_ROOM")) return;
    b.status = "DONE";
    b.finishedAt = Instant.now();
  }
}
