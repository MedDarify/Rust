package app.suture.gateway;

import app.suture.common.Peers;
import app.suture.proto.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Clinical")
@RestController
@RequestMapping("/api/clinical")
class ClinicalController {
  private final Peers peers;

  ClinicalController(Peers peers) {
    this.peers = peers;
  }

  @Operation(summary = "Open notes, new results, renewals and messages")
  @PreAuthorize("hasAuthority('clinical:view')")
  @GetMapping
  ClinicalWork getWork(@RequestParam(defaultValue = "") String staff, @RequestParam(defaultValue = "") String clinic) {
    return peers.care.getWork(Find.newBuilder().setStaffId(staff).setClinicId(clinic).build());
  }

  @Operation(summary = "A visit note, and what stands in the way of a signature")
  @PreAuthorize("hasAuthority('clinical:view')")
  @GetMapping("/visits/{id}")
  VisitFile getVisit(@PathVariable String id) {
    return peers.care.getVisit(Id.newBuilder().setId(id).build());
  }

  @Operation(summary = "Open the note of a booking")
  @PreAuthorize("hasAuthority('clinical:edit')")
  @PostMapping("/visits/{id}/start")
  Visit startVisit(@PathVariable String id) {
    return peers.care.startVisit(Id.newBuilder().setId(id).build());
  }

  @Operation(summary = "Save a draft")
  @PreAuthorize("hasAuthority('clinical:edit')")
  @PutMapping("/visits/{id}")
  VisitFile saveNote(@PathVariable String id, @RequestBody Visit q) {
    return peers.care.saveNote(q.toBuilder().setId(id).build());
  }

  @Operation(summary = "Say whether the note or the medicine list is right")
  @PreAuthorize("hasAuthority('clinical:edit')")
  @PostMapping("/visits/{id}/settle")
  VisitFile settleMedicine(@PathVariable String id, @RequestBody Settle q) {
    return peers.care.settleMedicine(q.toBuilder().setVisitId(id).build());
  }

  @Operation(summary = "Sign a note. It can't change after that.")
  @PreAuthorize("hasAuthority('clinical:edit')")
  @PostMapping("/visits/{id}/sign")
  Visit signVisit(@PathVariable String id) {
    return peers.care.signVisit(Id.newBuilder().setId(id).build());
  }

  @Operation(summary = "Mark a result as seen")
  @PreAuthorize("hasAuthority('clinical:edit')")
  @PostMapping("/results/{id}/seen")
  Empty seeResult(@PathVariable String id) {
    return peers.care.seeResult(Id.newBuilder().setId(id).build());
  }

  @Operation(summary = "Renew a medicine")
  @PreAuthorize("hasAuthority('clinical:edit')")
  @PostMapping("/medicines/{id}/renew")
  Empty renewMedicine(@PathVariable String id, @RequestBody Renewal q) {
    return peers.care.renewMedicine(q.toBuilder().setId(id).build());
  }

  @Operation(summary = "Stop a medicine")
  @PreAuthorize("hasAuthority('clinical:edit')")
  @PostMapping("/medicines/{id}/stop")
  Empty stopMedicine(@PathVariable String id) {
    return peers.care.stopMedicine(Id.newBuilder().setId(id).build());
  }
}
