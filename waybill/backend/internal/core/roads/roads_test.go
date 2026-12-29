package roads

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

var (
	noon  = time.Date(2026, 5, 4, 12, 0, 0, 0, time.UTC)
	casa  = Point{33.59, -7.52}
	tangr = Point{35.70, -5.90}
	fes   = Point{34.02, -5.02}
)

func jam(id string, speed float64) Speeds {
	return func(r *Road, _ time.Time) float64 {
		if r.ID == id {
			return speed
		}
		return r.Speed
	}
}

func TestTheWayFromCasablancaToTangier(t *testing.T) {
	n := Load()
	p := n.Between(casa, tangr, noon, Free)
	assert.InDelta(t, 335, p.Km(), 20)
	assert.Equal(t, []string{"+a1-casa-moham", "+a1-moham-bouz", "+a1-bouz-skhi", "+a1-skhi-rabat", "+a5-rabat-kenitra", "+a5-kenitra-bouss", "+a5-bouss-lara", "+a5-lara-asil", "+a5-asil-tanger"}, p.IDs())
	assert.Equal(t, casa, p.At(0).Point)
	assert.InDelta(t, tangr.Lat, p.At(p.Km()).Lat, 0.0001)
	back := n.Between(tangr, casa, noon, Free)
	assert.InDelta(t, p.Km(), back.Km(), 0.01, "both directions are the same length")
	assert.InDelta(t, p.At(100).Lat, back.At(back.Km()-100).Lat, 0.0001)
	half := p.Cut(50, 120)
	assert.Equal(t, p.At(50).Point, half[0])
	assert.Equal(t, p.At(120).Point, half[len(half)-1])
	assert.Equal(t, p.IDs(), n.Build(casa, p.IDs(), tangr).IDs())
}

func TestDrivingWithABreak(t *testing.T) {
	n := Load()
	trip := Trip{Path: n.Between(casa, tangr, noon, Free), At: noon}
	eta := trip.Arrives(Free)
	hours := eta.Sub(noon).Hours()
	assert.InDelta(t, 335.0/78+0.6, hours, 0.6)

	tired := trip
	tired.Wheel = 200
	assert.InDelta(t, 45, tired.Arrives(Free).Sub(eta).Minutes(), 1, "a driver who drove before has to rest on the way")

	// Driving in many small steps ends at the same place as one big step.
	one, _ := trip.Until(noon.Add(3*time.Hour), Free)
	many := trip
	for i := 1; i <= 360; i++ {
		many, _ = many.Until(noon.Add(time.Duration(i)*30*time.Second), Free)
	}
	assert.InDelta(t, one.Done, many.Done, 0.5)

	end, there := trip.Until(noon.Add(30*time.Hour), Free)
	assert.True(t, there)
	assert.InDelta(t, trip.Path.Km(), end.Done, 0.001)
	assert.Equal(t, eta, end.At, "it notes when it arrived, not when we looked")
}

func TestADetourAroundAJam(t *testing.T) {
	n := Load()
	slow := jam("a5-bouss-lara", 14)
	trip := Trip{Path: n.Between(casa, tangr, noon, Free), At: noon, Done: 110} // between Rabat and Kénitra
	w, ok := n.Detour(trip, slow)
	require.True(t, ok)
	assert.Equal(t, "Kénitra", w.Off.Name)
	assert.Equal(t, "Larache", w.On.Name)
	assert.Equal(t, "N1", w.Via)
	assert.Equal(t, "a5-bouss-lara", w.Jam.Road.ID)
	assert.True(t, w.New.Before(w.Old))
	assert.Greater(t, w.ExtraKm, 10.0)
	assert.True(t, w.Decide.After(noon) && w.Decide.Before(w.New))
	assert.InDelta(t, trip.Path.At(110).Lat, w.Trip.Path.At(110).Lat, 0.0001, "the truck does not jump")

	_, ok = n.Detour(trip, Free)
	assert.False(t, ok, "no jam, no detour")
	trip.Done = 150 // Kénitra is behind the truck
	_, ok = n.Detour(trip, slow)
	assert.False(t, ok, "it is too late to turn off")
	trip.Done = trip.Path.Km() - 1
	_, ok = n.Detour(trip, slow)
	assert.False(t, ok)
}

func TestADetourToFes(t *testing.T) {
	n := Load()
	trip := Trip{Path: n.Between(casa, fes, noon, Free), At: noon, Done: 0.2}
	w, ok := n.Detour(trip, jam("a2-tifl-khem", 6))
	require.True(t, ok)
	assert.Contains(t, w.Via, "N4")
	assert.Equal(t, "Rabat", w.Off.Name)
}

func TestEveryPlaceCanBeReached(t *testing.T) {
	n := Load()
	for _, p := range n.Places {
		if p.ID != "casa" {
			assert.NotEmpty(t, n.Best("casa", p.ID, noon, Free), p.Name)
		}
	}
}

func TestStreets(t *testing.T) {
	s := LoadStreets()
	port, airportRoad, sidiMaarouf := Point{33.603, -7.605}, Point{33.545, -7.66}, Point{33.530, -7.640}
	d := s.Drives(port, []Point{airportRoad, sidiMaarouf, port})
	assert.InDelta(t, 9.5, d[0].Km, 4)
	assert.Greater(t, d[0].Km, Distance(port, airportRoad))
	assert.Greater(t, d[1].Minutes, 10.0)
	assert.Zero(t, d[2].Km)
	assert.Equal(t, port, d[0].Line[0])
	assert.Equal(t, airportRoad, d[0].Line[len(d[0].Line)-1])
	assert.True(t, s.Reach(port))
	assert.False(t, s.Reach(tangr))
}
