package fleet

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"waybill/internal/contract"
	"waybill/internal/testkit"
)

// Whatever step in the database fails: the person is told, and nothing is half done.
func TestWhenTheDatabaseFails(t *testing.T) {
	s, ctx := garage(t)
	b := testkit.NewBreaker(t, s.db, "SELECT count(*) FROM outbox", "SELECT count(*) FROM seen",
		"SELECT coalesce(sum(hashtext(x::text)::bigint), 0) FROM vehicles x", "SELECT coalesce(sum(hashtext(x::text)::bigint), 0) FROM drivers x", "SELECT coalesce(sum(hashtext(x::text)::bigint), 0) FROM services x")
	ask := func(what string, f func() (any, error)) {
		b.Every(t, what, func() error { _, err := f(); return err })
	}

	ask("the drivers", func() (any, error) { return s.drivers(ctx, contract.Query{Q: "a"}) })
	ask("a driver", func() (any, error) { return s.driver(ctx, contract.ID{ID: "D-101"}) })
	ask("the trucks", func() (any, error) { return s.vehicles(ctx, contract.Query{Q: "a"}) })
	ask("a truck", func() (any, error) { return s.vehicle(ctx, contract.ID{ID: "T-201"}) })
	ask("search", func() (any, error) { return s.find(ctx, contract.Query{Q: "volvo"}) })
	ask("a vehicle number", func() (any, error) { return s.decode(ctx, contract.VIN{VIN: "WDB9634031L123456"}) })

	truck := contract.NewVehicle{VIN: "WDB9634031L123456", Make: "Mercedes-Benz", Model: "Actros", Year: 2024, Plate: "99999-A-6", Home: "Casablanca", Odometer: 1200, DriverID: "D-103"}
	var v contract.Vehicle
	b.Every(t, "a new truck and its driver", func() (err error) { v, err = s.addVehicle(ctx, truck); return })
	id := v.ID
	assert.Equal(t, "D-103", v.DriverID)

	who := contract.NewDriver{Name: "Nadia Berrada", Phone: "+212 6 00 11 22 33", Home: "Rabat", Licence: "C 12 123456", LicenceUntil: "2040-01-01", MedicalUntil: "2040-01-01", Cold: true, VehicleID: id}
	var d contract.Driver
	b.Every(t, "a new driver and their truck", func() (err error) { d, err = s.saveDriver(ctx, who); return })
	driver := d.ID
	assert.Equal(t, id, d.VehicleID)
	ask("other data of a driver", func() (any, error) {
		who := who
		who.ID, who.Note = driver, "Likes to drive at night"
		return s.saveDriver(ctx, who)
	})
	ask("a hand-over", func() (any, error) { return s.handOver(ctx, contract.GiveVehicle{ID: id, DriverID: "D-103"}) })
	ask("taking a truck back", func() (any, error) { return s.handOver(ctx, contract.GiveVehicle{ID: id}) })
	ask("a free truck to the workshop", func() (any, error) { return s.setState(ctx, contract.VehicleState{ID: id, State: "SERVICE"}) })
	ask("a truck that stops", func() (any, error) { return s.setState(ctx, contract.VehicleState{ID: "T-204", State: "STOPPED"}) })

	var job contract.Service
	b.Every(t, "a service", func() (err error) {
		job, err = s.plan(ctx, contract.NewService{ID: id, Kind: "BRAKES", Day: time.Now().In(s.zone).AddDate(0, 0, 3).Format("2006-01-02"), Time: "08:00"})
		return
	})
	service := job.ID
	ask("the service is done", func() (any, error) { return s.closeService(ctx, contract.ID{ID: service}) })

	b.Every(t, "kilometres", func() error {
		return s.onMoves(ctx, contract.Event{ID: "moves-1", Name: contract.TrucksMoved, At: time.Now()}, contract.MovesEvent{Moves: []contract.TruckMove{{VehicleID: "T-202", Km: 120, Minutes: 90, Kg: 20000}}})
	})
}

// A new driver who cannot get the truck is not saved either, so trying again does not add them twice.
func TestADriverWithoutTheTruck(t *testing.T) {
	s, ctx := garage(t)
	count := func() (n int64) {
		require.NoError(t, s.db.Model(&driver{}).Count(&n).Error)
		return
	}
	before := count()
	_, err := s.saveDriver(ctx, contract.NewDriver{Name: "Nadia Berrada", Phone: "+212 6 00 11 22 33", Home: "Rabat", Licence: "C 12 123456", LicenceUntil: "2040-01-01", MedicalUntil: "2040-01-01", VehicleID: "T-201"})
	require.ErrorContains(t, err, "WB-1")
	assert.Equal(t, before, count())
}
