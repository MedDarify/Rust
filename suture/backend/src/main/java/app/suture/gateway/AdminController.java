package app.suture.gateway;

import app.suture.common.Peers;
import app.suture.proto.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Settings")
@RestController
@RequestMapping("/api/admin")
class AdminController {
  private final Peers peers;

  AdminController(Peers peers) {
    this.peers = peers;
  }

  @Operation(summary = "People and open invitations")
  @PreAuthorize("hasAuthority('admin:view')")
  @GetMapping("/people")
  People listPeople() {
    return peers.identity.listPeople(Empty.getDefaultInstance());
  }

  @Operation(summary = "Invite someone. The link is shown once.")
  @PreAuthorize("hasAuthority('admin:edit')")
  @PostMapping("/invites")
  InviteLink invite(@RequestBody InviteRequest q) {
    return peers.identity.invite(q);
  }

  @Operation(summary = "Take an invitation back")
  @PreAuthorize("hasAuthority('admin:edit')")
  @DeleteMapping("/invites/{id}")
  Empty cancelInvite(@PathVariable String id) {
    return peers.identity.cancelInvite(Id.newBuilder().setId(id).build());
  }

  @Operation(summary = "Change a role, or close an account")
  @PreAuthorize("hasAuthority('admin:edit')")
  @PutMapping("/people/{id}")
  Empty changePerson(@PathVariable String id, @RequestBody PersonChange q) {
    return peers.identity.changePerson(q.toBuilder().setId(id).build());
  }

  @Operation(summary = "Change the name of the practice")
  @PreAuthorize("hasAuthority('admin:edit')")
  @PutMapping("/practice")
  Organization saveOrganization(@RequestBody Organization q) {
    return peers.identity.saveOrganization(q);
  }

  @Operation(summary = "Who did what")
  @PreAuthorize("hasAuthority('admin:view')")
  @GetMapping("/activity")
  Activity listActivity(@RequestParam(defaultValue = "") String q, @RequestParam(defaultValue = "") String service, @RequestParam(defaultValue = "0") int page) {
    return peers.identity.listActivity(Find.newBuilder().setQ(q).setKind(service).setPage(page).build());
  }
}
