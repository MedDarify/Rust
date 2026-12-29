package shop;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public record Booking(
    @NotNull LocalDate day,
    @NotNull @Min(0) @Max(15) Short slot,
    @NotBlank @Size(max = 80) String name
) {}
