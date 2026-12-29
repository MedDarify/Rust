package shop;

import java.time.LocalDate;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface Visits extends JpaRepository<Visit, Long> {
    List<Visit> findByDayOrderBySlot(LocalDate day);
}
