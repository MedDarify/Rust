package shop;

import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
class VisitsController {
    private final Visits visits;

    VisitsController(Visits visits) {
        this.visits = visits;
    }

    @GetMapping("/health")
    Map<String, Boolean> health() {
        return Map.of("ok", true);
    }

    @GetMapping("/visits")
    List<Visit> list(@RequestParam LocalDate day) {
        return visits.findByDayOrderBySlot(day);
    }

    @PostMapping("/visits")
    @ResponseStatus(HttpStatus.CREATED)
    Visit book(@Valid @RequestBody Booking booking) {
        return visits.save(new Visit(booking));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    Map<String, String> taken() {
        return Map.of("message", "This time is taken.");
    }
}
