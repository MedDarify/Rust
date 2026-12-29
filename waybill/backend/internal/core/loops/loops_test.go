package loops

import (
	"math"
	"slices"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
)

var eight = time.Date(2026, 5, 4, 8, 0, 0, 0, time.UTC)

// Stops on a line: 2, 4, 6, 8 and 10 km from the depot, 30 km/h.
func line(at ...float64) Cost {
	at = append([]float64{0}, at...)
	c := Cost{}
	for _, a := range at {
		var km, min []float64
		for _, b := range at {
			km = append(km, math.Abs(a-b))
			min = append(min, math.Abs(a-b)*2)
		}
		c.Km, c.Minutes = append(c.Km, km), append(c.Minutes, min)
	}
	return c
}

func open(n int) []Stop {
	s := make([]Stop, n)
	for i := range s {
		s[i] = Stop{From: eight, To: eight.Add(10 * time.Hour), Unload: 10}
	}
	return s
}

func TestItFindsTheShortLoop(t *testing.T) {
	c, stops := line(2, 4, 6, 8, 10), open(5)
	messy := []int{3, 0, 4, 1, 2}
	before, after := Walk(stops, c, eight, messy), Walk(stops, c, eight, Improve(stops, c, eight, messy, 0))
	assert.InDelta(t, 36, before.Km, 0.01)
	assert.InDelta(t, 20, after.Km, 0.01)
	assert.Equal(t, 5, after.InWindow)
	assert.Equal(t, eight.Add(90*time.Minute), after.Back)
}

func TestATimeWindowIsWorthALongerWay(t *testing.T) {
	c, stops := line(2, 4, 6, 8, 10), open(5)
	stops[4].To = eight.Add(25 * time.Minute) // the furthest one closes early
	order := Improve(stops, c, eight, []int{0, 1, 2, 3, 4}, 0)
	assert.Equal(t, 4, order[0])
	assert.Equal(t, 5, Walk(stops, c, eight, order).InWindow)
}

func TestWaitingAndBeingLate(t *testing.T) {
	c, stops := line(5, 10), open(2)
	stops[0].From = eight.Add(30 * time.Minute)
	stops[1].To = eight.Add(40 * time.Minute)
	p := Walk(stops, c, eight, []int{0, 1})
	assert.Equal(t, 20.0, p.Visits[0].Wait)
	assert.Equal(t, 10.0, p.Visits[1].Late)
	assert.Equal(t, 1, p.InWindow)
}

func TestDoneStopsStay(t *testing.T) {
	c, stops := line(2, 4, 6, 8, 10), open(5)
	order := Improve(stops, c, eight, []int{3, 0, 4, 1, 2}, 2)
	assert.Equal(t, []int{3, 0}, order[:2])
	sorted := slices.Clone(order)
	slices.Sort(sorted)
	assert.Equal(t, []int{0, 1, 2, 3, 4}, sorted, "every stop is still there, once")
}
