package app.suture.gateway;

import app.suture.common.Peers;
import app.suture.proto.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Intelligence")
@RestController
@RequestMapping("/api/intelligence")
class InsightController {
  private final Peers peers;

  InsightController(Peers peers) {
    this.peers = peers;
  }

  @Operation(summary = "What Suture found, and what became of it")
  @PreAuthorize("hasAuthority('intelligence:view')")
  @GetMapping("/findings")
  Findings listFindings() {
    return peers.insights.listFindings(Find.getDefaultInstance());
  }

  @Operation(summary = "One finding with its evidence")
  @PreAuthorize("hasAuthority('intelligence:view')")
  @GetMapping("/findings/{id}")
  Finding getFinding(@PathVariable String id) {
    return peers.insights.getFinding(Id.newBuilder().setId(id).build());
  }

  @Operation(summary = "Approve or dismiss. Needs the right to change that part of the app.")
  @PreAuthorize("hasAuthority('intelligence:view')")
  @PostMapping("/findings/{id}/decide")
  Finding decide(@PathVariable String id, @RequestBody FindingDecision q) {
    return peers.insights.decide(q.toBuilder().setId(id).build());
  }

  @Operation(summary = "Look at all numbers again now")
  @PreAuthorize("hasAuthority('intelligence:edit')")
  @PostMapping("/look")
  Findings lookAgain() {
    return peers.insights.lookAgain(Empty.getDefaultInstance());
  }

  @Operation(summary = "When a finding is made")
  @PreAuthorize("hasAuthority('intelligence:view')")
  @GetMapping("/rules")
  Rules listRules() {
    return peers.insights.listRules(Empty.getDefaultInstance());
  }

  @Operation(summary = "Change a rule")
  @PreAuthorize("hasAuthority('intelligence:edit')")
  @PutMapping("/rules/{id}")
  Rule saveRule(@PathVariable String id, @RequestBody Rule q) {
    return peers.insights.saveRule(q.toBuilder().setKind(id).build());
  }

  @Operation(summary = "Ask a question")
  @PreAuthorize("hasAuthority('intelligence:view')")
  @PostMapping("/ask")
  Answer ask(@RequestBody Question q) {
    return peers.insights.ask(q);
  }

  @Operation(summary = "Your questions")
  @PreAuthorize("hasAuthority('intelligence:view')")
  @GetMapping("/questions")
  Questions listQuestions() {
    return peers.insights.listQuestions(Empty.getDefaultInstance());
  }

  @Operation(summary = "An answer you got before")
  @PreAuthorize("hasAuthority('intelligence:view')")
  @GetMapping("/questions/{id}")
  Answer getAnswer(@PathVariable String id) {
    return peers.insights.getAnswer(Id.newBuilder().setId(id).build());
  }
}
