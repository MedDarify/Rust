package app.suture.gateway;

import app.suture.common.Peers;
import app.suture.proto.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Workforce")
@RestController
@RequestMapping("/api/workforce")
class WorkforceController {
  private final Peers peers;

  WorkforceController(Peers peers) {
    this.peers = peers;
  }

  @Operation(summary = "Everybody who works here")
  @PreAuthorize("hasAuthority('workforce:view')")
  @GetMapping("/staff")
  StaffList listStaff(@RequestParam(defaultValue = "") String q, @RequestParam(defaultValue = "") String role, @RequestParam(defaultValue = "") String clinic) {
    return peers.schedule.listStaff(Find.newBuilder().setQ(q).setKind(role).setClinicId(clinic).build());
  }

  @Operation(summary = "One person with shifts and numbers")
  @PreAuthorize("hasAuthority('workforce:view')")
  @GetMapping("/staff/{id}")
  StaffFile getStaff(@PathVariable String id) {
    return peers.schedule.getStaff(Id.newBuilder().setId(id).build());
  }

  @Operation(summary = "Add a person, or change one that has an id")
  @PreAuthorize("hasAuthority('workforce:edit')")
  @PostMapping("/staff")
  StaffMember saveStaff(@RequestBody StaffMember q) {
    return peers.schedule.saveStaff(q);
  }

  @Operation(summary = "The shifts of a week")
  @PreAuthorize("hasAuthority('workforce:view')")
  @GetMapping("/week")
  Week getWeek(@RequestParam(defaultValue = "") String from, @RequestParam(defaultValue = "") String clinic) {
    return peers.schedule.getWeek(Find.newBuilder().setFrom(from).setClinicId(clinic).build());
  }

  @Operation(summary = "Add a shift, or change one that has an id")
  @PreAuthorize("hasAuthority('workforce:edit')")
  @PostMapping("/shifts")
  Shift saveShift(@RequestBody Shift q) {
    return peers.schedule.saveShift(q);
  }

  @Operation(summary = "Remove a shift")
  @PreAuthorize("hasAuthority('workforce:edit')")
  @DeleteMapping("/shifts/{id}")
  Empty dropShift(@PathVariable String id) {
    return peers.schedule.dropShift(Id.newBuilder().setId(id).build());
  }

  @Operation(summary = "Publish the shifts of a week")
  @PreAuthorize("hasAuthority('workforce:edit')")
  @PostMapping("/publish")
  Published publishWeek(@RequestBody Find q) {
    return peers.schedule.publishWeek(q);
  }

  @Operation(summary = "Requests for time off")
  @PreAuthorize("hasAuthority('workforce:view')")
  @GetMapping("/time-off")
  TimeOffList listTimeOff(@RequestParam(defaultValue = "") String clinic) {
    return peers.schedule.listTimeOff(Find.newBuilder().setClinicId(clinic).build());
  }

  @Operation(summary = "Ask for time off")
  @PreAuthorize("hasAuthority('workforce:view')")
  @PostMapping("/time-off")
  TimeOff askTimeOff(@RequestBody TimeOff q) {
    return peers.schedule.askTimeOff(q);
  }

  @Operation(summary = "Say yes or no")
  @PreAuthorize("hasAuthority('workforce:edit')")
  @PostMapping("/time-off/{id}/decide")
  Empty decideTimeOff(@PathVariable String id, @RequestBody Decision q) {
    return peers.schedule.decideTimeOff(q.toBuilder().setId(id).build());
  }
}
