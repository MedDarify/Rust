package app.suture.gateway;

import app.suture.common.Peers;
import app.suture.proto.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Reports")
@RestController
@RequestMapping("/api/reports")
class ReportController {
  private final Peers peers;

  ReportController(Peers peers) {
    this.peers = peers;
  }

  @Operation(summary = "All reports")
  @PreAuthorize("hasAuthority('reports:view')")
  @GetMapping
  Reports listReports() {
    return peers.insights.listReports(Empty.getDefaultInstance());
  }

  @Operation(summary = "Write a report about a month")
  @PreAuthorize("hasAuthority('reports:edit')")
  @PostMapping
  Report writeReport(@RequestBody ReportRequest q) {
    return peers.insights.writeReport(q);
  }

  @Operation(summary = "One report")
  @PreAuthorize("hasAuthority('reports:view')")
  @GetMapping("/{id}")
  Report getReport(@PathVariable String id) {
    return peers.insights.getReport(Id.newBuilder().setId(id).build());
  }

  @Operation(summary = "Approve a report")
  @PreAuthorize("hasAuthority('reports:edit')")
  @PostMapping("/{id}/approve")
  Report approveReport(@PathVariable String id) {
    return peers.insights.approveReport(Id.newBuilder().setId(id).build());
  }

  @Operation(summary = "Throw a draft away")
  @PreAuthorize("hasAuthority('reports:edit')")
  @DeleteMapping("/{id}")
  Empty dropReport(@PathVariable String id) {
    return peers.insights.dropReport(Id.newBuilder().setId(id).build());
  }

  @Operation(summary = "Every booking of a period, from the first call to the follow-up")
  @PreAuthorize("hasAuthority('reports:view')")
  @GetMapping("/flow")
  Flow getFlow(@RequestParam(defaultValue = "") String from, @RequestParam(defaultValue = "") String to, @RequestParam(defaultValue = "") String clinic) {
    return peers.schedule.getFlow(Find.newBuilder().setFrom(from).setTo(to).setClinicId(clinic).build());
  }

  @Operation(summary = "Waits, missed visits and rooms by clinic")
  @PreAuthorize("hasAuthority('reports:view')")
  @GetMapping("/pulse")
  Pulse getPulse(@RequestParam(defaultValue = "") String from, @RequestParam(defaultValue = "") String to, @RequestParam(defaultValue = "") String clinic) {
    return peers.schedule.getPulse(Find.newBuilder().setFrom(from).setTo(to).setClinicId(clinic).build());
  }
}
