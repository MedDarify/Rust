package app.suture.identity;

import static app.suture.common.Calls.reply;
import static app.suture.common.Db.with;

import app.suture.common.Caller;
import app.suture.common.Db;
import app.suture.common.Problem;
import app.suture.common.Store;
import app.suture.common.Taker;
import app.suture.core.Access;
import app.suture.core.Clock;
import app.suture.core.Secrets;
import app.suture.demo.Practice;
import app.suture.demo.Seed;
import app.suture.identity.Tables.InviteRow;
import app.suture.identity.Tables.OrganizationRow;
import app.suture.identity.Tables.PersonRow;
import app.suture.identity.Tables.SessionRow;
import app.suture.proto.AcceptRequest;
import app.suture.proto.Activity;
import app.suture.proto.AppState;
import app.suture.proto.Empty;
import app.suture.proto.Event;
import app.suture.proto.Find;
import app.suture.proto.Id;
import app.suture.proto.IdentityGrpc;
import app.suture.proto.InviteLink;
import app.suture.proto.InviteRequest;
import app.suture.proto.InviteView;
import app.suture.proto.LogLine;
import app.suture.proto.Me;
import app.suture.proto.Organization;
import app.suture.proto.PasswordChange;
import app.suture.proto.People;
import app.suture.proto.Person;
import app.suture.proto.PersonChange;
import app.suture.proto.Session;
import app.suture.proto.SetUpRequest;
import app.suture.proto.SignInRequest;
import app.suture.proto.Token;
import io.grpc.stub.StreamObserver;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.grpc.server.service.GrpcService;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.transaction.support.TransactionTemplate;

@GrpcService
class IdentityService extends IdentityGrpc.IdentityImplBase implements Taker, InitializingBean {
  private static final Empty DONE = Empty.getDefaultInstance();
  private static final Duration SESSION = Duration.ofDays(14);
  /** Signed out after this long without a click. */
  private static final Duration IDLE = Duration.ofHours(12);
  private static final int TRIES = 8;
  private static final int PAGE = 40;
  private static final Pattern EMAIL = Pattern.compile("[^@\\s]{1,64}@[^@\\s]{1,180}\\.[^@\\s.]{2,20}");
  private static final String PERSON = "SELECT id, name, email, role, active, last_seen FROM person";
  private static final String INVITE = "SELECT i.id, i.email, i.role, i.expires_at AS expires, i.invited_by, o.name AS organization FROM invite i CROSS JOIN organization o";

  record Misses(int n, Instant since) {}

  private final Db db;
  private final Store store;
  private final TransactionTemplate tx;
  private final Seed seed;
  private final BCryptPasswordEncoder passwords = new BCryptPasswordEncoder(11);
  /** Checked when the address is unknown, so both cases take the same time. */
  private final String decoy = passwords.encode(Secrets.token());
  /** Wrong passwords per address, to slow down guessing. */
  private final Map<String, Misses> misses = new ConcurrentHashMap<>();

  IdentityService(Db db, Store store, TransactionTemplate tx, Seed seed) {
    this.db = db;
    this.store = store;
    this.tx = tx;
    this.seed = seed;
  }

  @Override
  public void afterPropertiesSet() {
    seed.once(() -> {
      db.run("INSERT INTO organization (id, name, timezone, phone) VALUES (1, :name, :zone, '+1 555 0100')", with("name", Practice.NAME, "zone", Clock.zone().getId()));
      var hash = passwords.encode(seed.password());
      for (var p : Practice.LOGINS) {
        db.run("INSERT INTO person (id, name, email, role, password_hash) VALUES (:id, :name, :email, :role, :hash)", with("id", Practice.id("person:" + p.email()), "name", p.name(), "email", p.email(), "role", p.role(), "hash", hash));
      }
      note("Suture", "identity", "Loaded the sample practice", "");
    });
  }

  private void note(String actor, String service, String text, String target) {
    db.run("INSERT INTO activity (id, at, actor, service, text, target) VALUES (:id, now(), :actor, :service, :text, :target)",
        with("id", UUID.randomUUID(), "actor", actor, "service", service, "text", text, "target", target));
  }

  /** The other services send their lines for the log here. */
  @Override
  public void take(Event event) {
    if (!event.getTopic().equals("log")) return;
    var line = body(event, LogLine.getDefaultInstance());
    db.run("INSERT INTO activity (id, at, actor, service, text, target) VALUES (:id, CAST(:at AS timestamptz), :actor, :service, :text, :target)",
        with("id", UUID.fromString(event.getId()), "at", event.getAt(), "actor", line.getActor(), "service", line.getService(), "text", line.getText(), "target", line.getTarget()));
  }

  @Override
  public void getState(Empty q, StreamObserver<AppState> out) {
    reply(out, () -> {
      var o = store.find(OrganizationRow.class);
      return AppState.newBuilder().setReady(o != null).setDemo(seed.isDemo()).setOrganization(o == null ? "" : o.name).build();
    });
  }

  @Override
  public void setUp(SetUpRequest q, StreamObserver<Session> out) {
    reply(out, () -> tx.execute(s -> {
      db.rows("SELECT pg_advisory_xact_lock(2)", with(), (rs, n) -> n);
      if (store.find(OrganizationRow.class) != null) throw Problem.clash("Suture is already set up. Sign in instead.");
      var o = new OrganizationRow();
      o.name = Problem.need(q.getOrganization(), 80, "a name for your practice", "organization");
      o.timezone = Clock.zone().getId();
      store.add(o);
      var p = person(q.getName(), email(q.getEmail()), "OWNER", q.getPassword());
      note(p.name, "identity", "Set up " + o.name, "");
      return open(p, "Browser");
    }));
  }

  private static String email(String text) {
    var clean = Problem.need(text, 200, "an email address", "email").toLowerCase();
    if (!EMAIL.matcher(clean).matches()) throw Problem.wrong("This is not an email address.", "email");
    return clean;
  }

  private String hash(String password) {
    if (password.length() < 8) throw Problem.wrong("Use at least 8 characters.", "password");
    // BCrypt reads the first 72 bytes and no more.
    if (password.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72) throw Problem.wrong("Use a shorter password.", "password");
    return passwords.encode(password);
  }

  private PersonRow person(String name, String email, String role, String password) {
    var p = new PersonRow();
    p.name = Problem.need(name, 80, "your name", "name");
    p.email = email;
    p.role = role;
    p.passwordHash = hash(password);
    if (db.number("SELECT count(*) FROM person WHERE email = :email", with("email", email)) > 0) throw Problem.wrong("Someone already signs in with this address.", "email");
    return store.add(p);
  }

  private Session open(PersonRow p, String device) {
    var token = Secrets.token();
    var row = new SessionRow();
    row.tokenHash = Secrets.hash(token);
    row.personId = p.id;
    row.device = device.isBlank() ? "Browser" : device.substring(0, Math.min(80, device.length()));
    row.usedAt = Instant.now();
    row.expiresAt = Instant.now().plus(SESSION);
    store.add(row);
    p.lastSeen = Instant.now();
    return Session.newBuilder().setToken(token).setHours((int) SESSION.toHours()).build();
  }

  @Override
  public void signIn(SignInRequest q, StreamObserver<Session> out) {
    reply(out, () -> {
      var email = q.getEmail().strip().toLowerCase();
      var miss = misses.get(email);
      if (miss != null && miss.since().isBefore(Instant.now().minus(Duration.ofMinutes(15)))) misses.remove(email);
      else if (miss != null && miss.n() >= TRIES) throw Problem.slowDown("Too many tries. Wait 15 minutes and try again.");
      var session = tx.execute(s -> {
        db.run("DELETE FROM session WHERE expires_at < now()", with());
        var p = store.first(PersonRow.class, "email", email);
        boolean ok = passwords.matches(q.getPassword(), p == null ? decoy : p.passwordHash);
        return ok && p != null && p.active ? open(p, q.getDevice()) : null;
      });
      if (session == null) {
        if (misses.size() > 10_000) misses.clear();
        misses.merge(email, new Misses(1, Instant.now()), (a, b) -> new Misses(a.n() + 1, a.since()));
        throw Problem.signedOut("This email address and password don't belong together.");
      }
      misses.remove(email);
      return session;
    });
  }

  private SessionRow session(String token) {
    var s = token.isEmpty() ? null : store.first(SessionRow.class, "tokenHash", Secrets.hash(token));
    var now = Instant.now();
    if (s == null || s.expiresAt.isBefore(now) || s.usedAt.isBefore(now.minus(IDLE))) throw Problem.signedOut("Sign in to go on.");
    return s;
  }

  @Override
  public void whoIs(Token q, StreamObserver<Me> out) {
    reply(out, () -> tx.execute(t -> {
      var s = session(q.getToken());
      var p = store.find(PersonRow.class, s.personId);
      if (!p.active) throw Problem.signedOut("Sign in to go on.");
      if (s.usedAt.isBefore(Instant.now().minus(Duration.ofMinutes(5)))) {
        s.usedAt = Instant.now();
        p.lastSeen = s.usedAt;
        store.flush();
      }
      return Me.newBuilder().setUser(db.one(Person.getDefaultInstance(), PERSON + " WHERE id = :id", with("id", p.id)).orElseThrow())
          .setOrganization(organization()).putAllCan(Access.table(p.role)).build();
    }));
  }

  private Organization organization() {
    return db.one(Organization.getDefaultInstance(), "SELECT name, timezone, phone FROM organization", with()).orElseThrow();
  }

  @Override
  public void signOut(Token q, StreamObserver<Empty> out) {
    reply(out, () -> {
      db.run("DELETE FROM session WHERE token_hash = :hash", with("hash", Secrets.hash(q.getToken())));
      return DONE;
    });
  }

  @Override
  public void changePassword(PasswordChange q, StreamObserver<Empty> out) {
    reply(out, () -> tx.execute(t -> {
      var s = session(q.getToken());
      var p = store.find(PersonRow.class, s.personId);
      if (!passwords.matches(q.getOld(), p.passwordHash)) throw Problem.wrong("This is not your current password.", "old");
      p.passwordHash = hash(q.getPassword());
      // Every other device has to sign in again.
      db.run("DELETE FROM session WHERE person_id = :id AND token_hash <> :keep", with("id", p.id, "keep", s.tokenHash));
      note(p.name, "identity", "Changed the password", "");
      return DONE;
    }));
  }

  @Override
  public void listPeople(Empty q, StreamObserver<People> out) {
    reply(out, () -> People.newBuilder()
        .addAllPeople(db.list(Person.getDefaultInstance(), PERSON + " ORDER BY active DESC, name", with()))
        .addAllInvites(db.list(InviteView.getDefaultInstance(), INVITE + " WHERE i.expires_at > now() ORDER BY i.expires_at", with())).build());
  }

  private static String role(String role) {
    if (!Access.isRole(role)) throw Problem.wrong("Pick a role.", "role");
    return role;
  }

  @Override
  public void invite(InviteRequest q, StreamObserver<InviteLink> out) {
    reply(out, () -> tx.execute(t -> {
      var email = email(q.getEmail());
      if (db.number("SELECT count(*) FROM person WHERE email = :email", with("email", email)) > 0) throw Problem.wrong("Someone already signs in with this address.", "email");
      db.run("DELETE FROM invite WHERE email = :email", with("email", email));
      var token = Secrets.token();
      var i = new InviteRow();
      i.tokenHash = Secrets.hash(token);
      i.email = email;
      i.role = role(q.getRole());
      i.invitedBy = Caller.now().name();
      i.expiresAt = Instant.now().plus(Duration.ofDays(7));
      store.add(i);
      note(i.invitedBy, "identity", "Invited " + email, "settings/people");
      return InviteLink.newBuilder().setToken(token).setEmail(email).setExpires(i.expiresAt.toString()).build();
    }));
  }

  private InviteRow invite(String token) {
    var i = store.first(InviteRow.class, "tokenHash", Secrets.hash(token));
    if (i == null || i.expiresAt.isBefore(Instant.now())) throw Problem.gone("invitation");
    return i;
  }

  @Override
  public void getInvite(Token q, StreamObserver<InviteView> out) {
    reply(out, () -> db.one(InviteView.getDefaultInstance(), INVITE + " WHERE i.id = :id", with("id", invite(q.getToken()).id)).orElseThrow());
  }

  @Override
  public void acceptInvite(AcceptRequest q, StreamObserver<Session> out) {
    reply(out, () -> tx.execute(t -> {
      var i = invite(q.getToken());
      var p = person(q.getName(), i.email, i.role, q.getPassword());
      store.drop(i);
      note(p.name, "identity", "Joined the practice", "settings/people");
      return open(p, "Browser");
    }));
  }

  @Override
  public void cancelInvite(Id q, StreamObserver<Empty> out) {
    reply(out, () -> {
      db.run("DELETE FROM invite WHERE id = :id", with("id", Problem.id(q.getId(), "invitation")));
      return DONE;
    });
  }

  @Override
  public void changePerson(PersonChange q, StreamObserver<Empty> out) {
    reply(out, () -> tx.execute(t -> {
      db.rows("SELECT pg_advisory_xact_lock(2)", with(), (rs, n) -> n);
      var p = store.need(PersonRow.class, q.getId(), "person");
      if (p.id.toString().equals(Caller.now().id())) throw Problem.clash("You can't change your own role. Ask another owner.");
      p.role = role(q.getRole());
      p.active = q.getActive();
      store.flush();
      if (db.number("SELECT count(*) FROM person WHERE role = 'OWNER' AND active", with()) == 0) throw Problem.clash("One person has to stay the owner.");
      if (!p.active) db.run("DELETE FROM session WHERE person_id = :id", with("id", p.id));
      note(Caller.now().name(), "identity", (p.active ? "Changed the access of " : "Closed the account of ") + p.name, "settings/people");
      return DONE;
    }));
  }

  @Override
  public void saveOrganization(Organization q, StreamObserver<Organization> out) {
    reply(out, () -> tx.execute(t -> {
      var o = store.find(OrganizationRow.class);
      o.name = Problem.need(q.getName(), 80, "a name for your practice", "name");
      o.phone = Problem.most(q.getPhone(), 40, "phone");
      note(Caller.now().name(), "identity", "Changed the details of the practice", "settings/practice");
      store.flush();
      return organization();
    }));
  }

  @Override
  public void listActivity(Find q, StreamObserver<Activity> out) {
    reply(out, () -> {
      var where = " FROM activity WHERE (:q = '' OR text ILIKE :like OR actor ILIKE :like) AND (:kind = '' OR service = :kind)";
      var values = with("q", q.getQ().strip(), "like", app.suture.core.Text.like(q.getQ()), "kind", q.getKind(), "size", PAGE, "skip", Math.max(0, q.getPage()) * PAGE);
      return Activity.newBuilder().setPages((int) Math.ceilDiv(db.number("SELECT count(*)" + where, values), PAGE))
          .addAllLines(db.list(LogLine.getDefaultInstance(), "SELECT id, at, actor, service, text, target" + where + " ORDER BY at DESC, id LIMIT :size OFFSET :skip", values)).build();
    });
  }
}
