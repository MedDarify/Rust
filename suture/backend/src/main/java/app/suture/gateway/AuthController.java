package app.suture.gateway;

import app.suture.common.Peers;
import app.suture.demo.Practice;
import app.suture.proto.AcceptRequest;
import app.suture.proto.Empty;
import app.suture.proto.InviteView;
import app.suture.proto.Me;
import app.suture.proto.PasswordChange;
import app.suture.proto.SetUpRequest;
import app.suture.proto.SignInRequest;
import app.suture.proto.Token;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.List;
import java.util.regex.Pattern;
import org.springframework.http.HttpHeaders;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Sign-in")
@RestController
@RequestMapping("/api/auth")
class AuthController {
  record Done(boolean ok) {}

  record State(boolean ready, String organization, List<Practice.Login> people) {}

  private final Peers peers;
  private final Session session;

  AuthController(Peers peers, Session session) {
    this.peers = peers;
    this.session = session;
  }

  private Done enter(HttpServletResponse res, app.suture.proto.Session s) {
    res.addHeader(HttpHeaders.SET_COOKIE, session.sealed(s.getToken(), s.getHours()));
    return new Done(true);
  }

  /** "Chrome on macOS" is enough to know your own devices again. */
  static String device(String agent) {
    var ua = agent == null ? "" : agent;
    return first(ua, "Browser", "Edg/", "Edge", "Firefox/", "Firefox", "Chrome/", "Chrome", "Safari/", "Safari") + first(ua, "", "iPhone|iPad", " on iOS", "Android", " on Android", "Mac OS", " on macOS", "Windows", " on Windows", "Linux", " on Linux");
  }

  private static String first(String ua, String otherwise, String... pairs) {
    for (int i = 0; i < pairs.length; i += 2) if (Pattern.compile(pairs[i]).matcher(ua).find()) return pairs[i + 1];
    return otherwise;
  }

  @Operation(summary = "Is Suture set up, and who can sign in to the sample practice")
  @GetMapping("/state")
  State state() {
    var s = peers.identity.getState(Empty.getDefaultInstance());
    return new State(s.getReady(), s.getOrganization(), s.getDemo() ? Practice.LOGINS : List.of());
  }

  @Operation(summary = "Make the first owner. Works once.")
  @PostMapping("/setup")
  Done setup(@RequestBody SetUpRequest q, HttpServletResponse res) {
    return enter(res, peers.identity.setUp(q));
  }

  @Operation(summary = "Sign in")
  @PostMapping("/login")
  Done login(@RequestBody SignInRequest q, HttpServletRequest req, HttpServletResponse res) {
    return enter(res, peers.identity.signIn(q.toBuilder().setDevice(device(req.getHeader("User-Agent"))).build()));
  }

  @Operation(summary = "Sign out")
  @PostMapping("/logout")
  Done logout(HttpServletRequest req, HttpServletResponse res) {
    peers.identity.signOut(Token.newBuilder().setToken(Session.token(req)).build());
    res.addHeader(HttpHeaders.SET_COOKIE, session.sealed("", 0));
    return new Done(true);
  }

  @Operation(summary = "You, your rights and your practice")
  @GetMapping("/me")
  Me me(@AuthenticationPrincipal Me me) {
    return me;
  }

  @Operation(summary = "Change your password. Signs out your other devices.")
  @PostMapping("/password")
  Empty password(@RequestBody PasswordChange q, HttpServletRequest req) {
    return peers.identity.changePassword(q.toBuilder().setToken(Session.token(req)).build());
  }

  @Operation(summary = "Look at an invitation")
  @GetMapping("/invite/{token}")
  InviteView invite(@PathVariable String token) {
    return peers.identity.getInvite(Token.newBuilder().setToken(token).build());
  }

  @Operation(summary = "Accept an invitation")
  @PostMapping("/invite/{token}")
  Done accept(@PathVariable String token, @RequestBody AcceptRequest q, HttpServletResponse res) {
    return enter(res, peers.identity.acceptInvite(q.toBuilder().setToken(token).build()));
  }
}
