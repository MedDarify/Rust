// Package match finds the driver who fits a load best, and says why.
package match

import (
	"cmp"
	"fmt"
	"math"
	"slices"
	"time"
)

type Load struct {
	From, To   time.Time // the pickup window
	Drive      time.Duration
	Cold       bool
	PickupCity string
}
type Driver struct {
	ID, Name, City string
	FreeAt         time.Time
	AwayKm         float64
	Left           time.Duration // driving time left on that day
	Cold           bool
	OnTime         float64   // 0 to 1
	NextAt         time.Time // the next trip that is already planned
	Working        bool
}
type Result struct {
	Driver
	Score int
	Fits  bool
	Why   []string
	But   string
}

const average = 65.0 // km/h, for the empty way to the pickup

// Rank puts the best driver first. Drivers who cannot do it come last, with the reason.
func Rank(l Load, drivers []Driver, now time.Time) []Result {
	out := make([]Result, 0, len(drivers))
	for _, d := range drivers {
		out = append(out, judge(l, d, now))
	}
	slices.SortStableFunc(out, func(a, b Result) int {
		if a.Fits != b.Fits {
			if a.Fits {
				return -1
			}
			return 1
		}
		return cmp.Or(cmp.Compare(b.Score, a.Score), cmp.Compare(a.ID, b.ID))
	})
	return out
}

func judge(l Load, d Driver, now time.Time) Result {
	r := Result{Driver: d, Why: []string{}} // a driver who does not fit has no reasons for them, but still a list
	free := d.FreeAt
	if free.Before(now) {
		free = now
	}
	empty := time.Duration(d.AwayKm / average * float64(time.Hour))
	there := free.Add(empty)
	idle := max(l.From.Sub(there), 0)
	switch {
	case !d.Working:
		r.But = "is off"
	case l.Cold && !d.Cold:
		r.But = "has no refrigerated trailer"
	case there.After(l.To):
		r.But = fmt.Sprintf("can be there %s too late", span(there.Sub(l.To)))
	case d.Left < l.Drive+empty:
		r.But = fmt.Sprintf("has only %s of driving left", span(d.Left))
	case !d.NextAt.IsZero() && d.NextAt.Before(later(there, l.From).Add(l.Drive+time.Hour)):
		r.But = "has another trip in that time"
	default:
		r.Fits = true
	}
	score := 100 - math.Min(d.AwayKm*0.22, 45) - math.Min(idle.Hours()*1.3, 20) - (1-d.OnTime)*60
	r.Score = int(math.Round(min(max(score, 1), 99)))
	if !r.Fits {
		r.Score = min(r.Score, 40)
		return r
	}
	if d.AwayKm < 25 {
		r.Why = append(r.Why, "Already in "+l.PickupCity)
	} else {
		r.Why = append(r.Why, fmt.Sprintf("%.0f km from the pickup", d.AwayKm))
	}
	r.Why = append(r.Why, span(d.Left)+" of driving left")
	if d.OnTime >= 0.9 {
		r.Why = append(r.Why, fmt.Sprintf("%.0f%% on time", d.OnTime*100))
	}
	return r
}

func later(a, b time.Time) time.Time {
	if a.After(b) {
		return a
	}
	return b
}

func span(d time.Duration) string {
	m := int(d.Round(time.Minute).Minutes())
	if m < 60 {
		return fmt.Sprintf("%d min", m)
	}
	if m%60 == 0 {
		return fmt.Sprintf("%d h", m/60)
	}
	return fmt.Sprintf("%d h %02d", m/60, m%60)
}
