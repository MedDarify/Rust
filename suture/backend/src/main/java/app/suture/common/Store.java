package app.suture.common;

import jakarta.persistence.EntityManager;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Component;

/** Loads and keeps entities. Every change runs in a transaction of the service that makes it. */
@Component
@Profile("service")
public class Store {
  private final EntityManager em;

  Store(EntityManager em) {
    this.em = em;
  }

  public <T> T need(Class<T> type, String id, String what) {
    var found = em.find(type, Problem.id(id, what));
    if (found == null) throw Problem.gone(what);
    return found;
  }

  public <T> T find(Class<T> type, UUID id) {
    return id == null ? null : em.find(type, id);
  }

  /** The only row of a table, or null. */
  public <T> T find(Class<T> type) {
    return em.find(type, 1);
  }

  public <T> T first(Class<T> type, String field, Object value) {
    var cb = em.getCriteriaBuilder();
    var query = cb.createQuery(type);
    return em.createQuery(query.where(cb.equal(query.from(type).get(field), value))).setMaxResults(1).getResultList().stream().findFirst().orElse(null);
  }

  public <T> T add(T thing) {
    em.persist(thing);
    return thing;
  }

  public void drop(Object thing) {
    em.remove(thing);
  }

  /** Writes what changed now, so the next query sees it. */
  public void flush() {
    em.flush();
  }

  /** The version a person looked at has to be the one that is stored. */
  public static void sameVersion(int seen, int stored, Class<?> type, Object id) {
    if (seen != stored) throw new ObjectOptimisticLockingFailureException(type, id);
  }
}
