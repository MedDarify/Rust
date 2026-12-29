package shop;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDate;

@Entity
@Table(name = "visits")
public class Visit {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private LocalDate day;
    private short slot;
    private String name;

    protected Visit() {}

    Visit(Booking b) {
        day = b.day();
        slot = b.slot();
        name = b.name().strip();
    }

    public Long getId() { return id; }
    public LocalDate getDay() { return day; }
    public short getSlot() { return slot; }
    public String getName() { return name; }
}
