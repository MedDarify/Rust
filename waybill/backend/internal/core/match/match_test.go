package match

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
)

func TestRank(t *testing.T) {
	now := time.Date(2026, 5, 4, 8, 0, 0, 0, time.UTC)
	at := func(h float64) time.Time { return now.Add(time.Duration(h * float64(time.Hour))) }
	l := Load{From: at(3), To: at(5), Drive: 4 * time.Hour, Cold: true, PickupCity: "Rabat"}
	base := Driver{Cold: true, Left: 9 * time.Hour, OnTime: 0.95, Working: true, FreeAt: at(-1)}
	with := func(id string, f func(*Driver)) Driver { d := base; d.ID = id; f(&d); return d }
	r := Rank(l, []Driver{
		with("dry", func(d *Driver) { d.Cold = false }),
		with("far", func(d *Driver) { d.AwayKm = 160 }),
		with("near", func(d *Driver) { d.AwayKm = 5 }),
		with("busy", func(d *Driver) { d.NextAt = at(6) }),
		with("tired", func(d *Driver) { d.Left = 3 * time.Hour }),
		with("late", func(d *Driver) { d.FreeAt = at(5); d.AwayKm = 65 }),
		with("off", func(d *Driver) { d.Working = false }),
	}, now)
	assert.Equal(t, "near", r[0].ID)
	assert.Equal(t, "far", r[1].ID)
	assert.Greater(t, r[0].Score, r[1].Score)
	assert.Equal(t, []string{"Already in Rabat", "9 h of driving left", "95% on time"}, r[0].Why)
	but := map[string]string{}
	for _, x := range r[2:] {
		assert.False(t, x.Fits)
		but[x.ID] = x.But
	}
	assert.Equal(t, map[string]string{"dry": "has no refrigerated trailer", "busy": "has another trip in that time", "tired": "has only 3 h of driving left", "late": "can be there 1 h too late", "off": "is off"}, but)
}
