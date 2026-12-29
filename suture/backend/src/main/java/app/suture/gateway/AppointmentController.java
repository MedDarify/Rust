package app.suture.gateway;

import app.suture.common.Peers;
import app.suture.proto.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Appointments")
@RestController
@RequestMapping("/api/appointments")
class AppointmentController {
  private final Peers peers;

  AppointmentController(Peers peers) {
    this.peers = peers;
  }

  @Operation(summary = "The calendar of one day or of up to 45 days")
  @PreAuthorize("hasAuthority('schedule:view')")
  @GetMapping
  Calendar getCalendar(@RequestParam String from, @RequestParam(defaultValue = "") String to, @RequestParam(defaultValue = "") String clinic, @RequestParam(defaultValue = "") String staff) {
    return peers.schedule.getCalendar(Find.newBuilder().setFrom(from).setTo(to).setClinicId(clinic).setStaffId(staff).build());
  }

  @Operation(summary = "How full each day of a month is")
  @PreAuthorize("hasAuthority('schedule:view')")
  @GetMapping("/month")
  Month getMonth(@RequestParam String from, @RequestParam(defaultValue = "") String clinic, @RequestParam(defaultValue = "") String staff) {
    return peers.schedule.getMonth(Find.newBuilder().setFrom(from).setClinicId(clinic).setStaffId(staff).build());
  }

  @Operation(summary = "Free times of a day")
  @PreAuthorize("hasAuthority('schedule:view')")
  @GetMapping("/slots")
  Slots findSlots(@RequestParam String day, @RequestParam int minutes, @RequestParam(defaultValue = "") String clinic, @RequestParam(defaultValue = "") String staff, @RequestParam(defaultValue = "") String without) {
    return peers.schedule.findSlots(SlotRequest.newBuilder().setFrom(day).setMinutes(minutes).setClinicId(clinic).setStaffId(staff).setAppointmentId(without).build());
  }

  @Operation(summary = "Book a visit")
  @PreAuthorize("hasAuthority('schedule:edit')")
  @PostMapping
  Appointment book(@RequestBody BookRequest q) {
    return peers.schedule.book(q);
  }

  @Operation(summary = "One booking")
  @PreAuthorize("hasAuthority('schedule:view')")
  @GetMapping("/{id}")
  Appointment getAppointment(@PathVariable String id) {
    return peers.schedule.getAppointment(Id.newBuilder().setId(id).build());
  }

  @Operation(summary = "Move a visit")
  @PreAuthorize("hasAuthority('schedule:edit')")
  @PostMapping("/{id}/move")
  Appointment move(@PathVariable String id, @RequestBody MoveRequest q) {
    return peers.schedule.move(q.toBuilder().setId(id).build());
  }

  @Operation(summary = "Check in, take to a room, finish, cancel")
  @PreAuthorize("hasAuthority('schedule:edit')")
  @PostMapping("/{id}/status")
  Appointment setStatus(@PathVariable String id, @RequestBody StatusChange q) {
    return peers.schedule.setStatus(q.toBuilder().setId(id).build());
  }

  @Operation(summary = "The waitlist")
  @PreAuthorize("hasAuthority('schedule:view')")
  @GetMapping("/waiting")
  Waiting listWaiting(@RequestParam(defaultValue = "") String clinic) {
    return peers.schedule.listWaiting(Find.newBuilder().setClinicId(clinic).build());
  }

  @Operation(summary = "Put a patient on the waitlist")
  @PreAuthorize("hasAuthority('schedule:edit')")
  @PostMapping("/waiting")
  WaitingRow addWaiting(@RequestBody WaitingRow q) {
    return peers.schedule.addWaiting(q);
  }

  @Operation(summary = "Take a patient off the waitlist")
  @PreAuthorize("hasAuthority('schedule:edit')")
  @DeleteMapping("/waiting/{id}")
  Empty dropWaiting(@PathVariable String id) {
    return peers.schedule.dropWaiting(Id.newBuilder().setId(id).build());
  }

  @Operation(summary = "The next two weeks against the usual")
  @PreAuthorize("hasAuthority('schedule:view')")
  @GetMapping("/load")
  Load getLoad(@RequestParam(defaultValue = "") String clinic) {
    return peers.schedule.getLoad(Find.newBuilder().setClinicId(clinic).build());
  }

  @Operation(summary = "Lay the waitlist into a thin day. Books only with apply.")
  @PreAuthorize("hasAuthority('schedule:edit')")
  @PostMapping("/fill")
  FillPlan fillDay(@RequestBody FillRequest q) {
    return peers.schedule.fillDay(q);
  }
}
