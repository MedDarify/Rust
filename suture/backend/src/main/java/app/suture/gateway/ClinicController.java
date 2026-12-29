package app.suture.gateway;

import app.suture.common.Peers;
import app.suture.proto.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Locations")
@RestController
@RequestMapping("/api/clinics")
class ClinicController {
  private final Peers peers;

  ClinicController(Peers peers) {
    this.peers = peers;
  }

  @Operation(summary = "The clinics")
  @GetMapping
  Clinics listClinics() {
    return peers.schedule.listClinics(Empty.getDefaultInstance());
  }

  @Operation(summary = "A clinic with its rooms right now")
  @PreAuthorize("hasAuthority('locations:view')")
  @GetMapping("/{id}")
  ClinicFile getClinic(@PathVariable String id, @RequestParam(defaultValue = "") String from, @RequestParam(defaultValue = "") String to) {
    return peers.schedule.getClinic(Find.newBuilder().setClinicId(id).setFrom(from).setTo(to).build());
  }

  @Operation(summary = "Add a clinic, or change one that has an id")
  @PreAuthorize("hasAuthority('locations:edit')")
  @PostMapping
  Clinic saveClinic(@RequestBody Clinic q) {
    return peers.schedule.saveClinic(q);
  }

  @Operation(summary = "Close for a day")
  @PreAuthorize("hasAuthority('locations:edit')")
  @PostMapping("/{id}/closed")
  Empty addClosedDay(@PathVariable String id, @RequestBody ClosedDay q) {
    return peers.schedule.addClosedDay(q.toBuilder().setClinicId(id).build());
  }

  @Operation(summary = "Open again on a closed day")
  @PreAuthorize("hasAuthority('locations:edit')")
  @DeleteMapping("/closed/{id}")
  Empty removeClosedDay(@PathVariable String id) {
    return peers.schedule.removeClosedDay(Id.newBuilder().setId(id).build());
  }
}
