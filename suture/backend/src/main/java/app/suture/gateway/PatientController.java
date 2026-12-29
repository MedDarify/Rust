package app.suture.gateway;

import app.suture.common.Peers;
import app.suture.proto.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Patients")
@RestController
@RequestMapping("/api/patients")
class PatientController {
  private final Peers peers;

  PatientController(Peers peers) {
    this.peers = peers;
  }

  @Operation(summary = "The directory")
  @PreAuthorize("hasAuthority('patients:view')")
  @GetMapping
  Patients listPatients(@RequestParam(defaultValue = "") String q, @RequestParam(defaultValue = "") String state, @RequestParam(defaultValue = "") String clinic, @RequestParam(defaultValue = "") String payer, @RequestParam(defaultValue = "0") int page) {
    return peers.care.listPatients(Find.newBuilder().setQ(q).setStatus(state).setClinicId(clinic).setPayer(payer).setPage(page).build());
  }

  @Operation(summary = "Add a patient")
  @PreAuthorize("hasAuthority('patients:edit')")
  @PostMapping
  Patient savePatient(@RequestBody Patient q) {
    return peers.care.savePatient(q.toBuilder().clearId().build());
  }

  @Operation(summary = "Change the details of a patient")
  @PreAuthorize("hasAuthority('patients:edit')")
  @PutMapping("/{id}")
  Patient savePatient(@PathVariable String id, @RequestBody Patient q) {
    return peers.care.savePatient(q.toBuilder().setId(id).build());
  }

  @Operation(summary = "The file of a patient. Notes and results only with clinical rights.")
  @PreAuthorize("hasAuthority('patients:view')")
  @GetMapping("/{id}")
  PatientFile getPatient(@PathVariable String id) {
    return peers.care.getPatient(Id.newBuilder().setId(id).build());
  }

  @Operation(summary = "Every booking of a patient")
  @PreAuthorize("hasAuthority('patients:view')")
  @GetMapping("/{id}/appointments")
  Calendar listForPatient(@PathVariable String id) {
    return peers.schedule.listForPatient(Id.newBuilder().setId(id).build());
  }

  @Operation(summary = "Claims and invoices of a patient")
  @PreAuthorize("hasAuthority('billing:view')")
  @GetMapping("/{id}/money")
  PatientMoney getPatientMoney(@PathVariable String id) {
    return peers.billing.getPatientMoney(Id.newBuilder().setId(id).build());
  }

  @Operation(summary = "Write to a patient")
  @PreAuthorize("hasAuthority('patients:edit')")
  @PostMapping("/{id}/messages")
  Empty sendMessage(@PathVariable String id, @RequestBody Message q) {
    return peers.care.sendMessage(q.toBuilder().setPatientId(id).build());
  }

  @Operation(summary = "Add an allergy")
  @PreAuthorize("hasAuthority('clinical:edit')")
  @PostMapping("/{id}/allergies")
  Empty addAllergy(@PathVariable String id, @RequestBody Allergy q) {
    return peers.care.addAllergy(q.toBuilder().setPatientId(id).build());
  }

  @Operation(summary = "Add a medicine")
  @PreAuthorize("hasAuthority('clinical:edit')")
  @PostMapping("/{id}/medicines")
  Empty addMedicine(@PathVariable String id, @RequestBody Medicine q) {
    return peers.care.addMedicine(q.toBuilder().setPatientId(id).build());
  }
}
