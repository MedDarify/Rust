package fleet

import (
	"context"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"waybill/internal/bus"
	"waybill/internal/contract"
	"waybill/internal/testkit"
)

func garage(t *testing.T) (*Service, context.Context) {
	s := New(testkit.Database(t, Migrations()), nil, true)
	s.stats = func(context.Context) (map[string]contract.CrewStat, error) {
		return map[string]contract.CrewStat{"D-101": {DriverID: "D-101", VehicleID: "T-201", Km: 9000, Trips: 20, OnTime: 0.95, State: "DRIVING", Shipment: "WB-1"}}, nil
	}
	ctx := bus.As(context.Background(), contract.Who{ID: "1", Name: "Tarik", Role: "FLEET"})
	require.NoError(t, s.seed(ctx))
	return s, ctx
}

func TestEveryKilometreCounts(t *testing.T) {
	s, ctx := garage(t)
	before, err := s.vehicle(ctx, contract.ID{ID: "T-202"})
	require.NoError(t, err)
	e := contract.Event{ID: "moves-1", Name: contract.TrucksMoved, At: time.Now()}
	moves := contract.MovesEvent{Moves: []contract.TruckMove{{VehicleID: "T-202", Km: 120, Minutes: 90, Kg: 20000}}}
	require.NoError(t, s.onMoves(ctx, e, moves))
	require.NoError(t, s.onMoves(ctx, e, moves)) // the same event again changes nothing
	after, err := s.vehicle(ctx, contract.ID{ID: "T-202"})
	require.NoError(t, err)
	assert.InDelta(t, before.Vehicle.Odometer+120, after.Vehicle.Odometer, 1)
	assert.InDelta(t, before.Vehicle.NextService-120, after.Vehicle.NextService, 1)
	assert.GreaterOrEqual(t, after.Vehicle.Brakes, before.Vehicle.Brakes)
	require.NoError(t, s.tick(ctx))
}

func TestForecast(t *testing.T) {
	v := vehicle{Brakes: 75, Tyres: 40, NextService: 6000}
	f := forecast(v, 9000, map[string]bool{"SERVICE": true})
	require.Len(t, f, 3)
	assert.Equal(t, "Regular service", f[0].Part, "what comes first stands first")
	assert.Equal(t, 20, f[0].Days)
	assert.True(t, f[0].Planned)
	assert.Equal(t, "Brake pads", f[1].Part)
	assert.Equal(t, 25000, f[1].Km)
	assert.Equal(t, 83, f[1].Days)
}

func TestTrucks(t *testing.T) {
	s, ctx := garage(t)
	seen, err := s.decode(ctx, contract.VIN{VIN: "wdb9634031l123456"})
	require.NoError(t, err)
	assert.Equal(t, "Mercedes-Benz", seen.Make)
	_, err = s.addVehicle(ctx, contract.NewVehicle{VIN: "123"})
	assert.Error(t, err)
	v, err := s.addVehicle(ctx, contract.NewVehicle{VIN: "WDB9634031L123456", Make: "Mercedes-Benz", Model: "Actros", Year: 2024, Plate: "99999-A-6", Trailer: "Curtain trailer", Home: "Casablanca", Odometer: 1200})
	require.NoError(t, err)
	_, err = s.addVehicle(ctx, contract.NewVehicle{VIN: "WDB9634031L123456", Make: "Mercedes-Benz", Model: "Actros", Year: 2024, Plate: "99998-A-6", Trailer: "Curtain trailer", Home: "Casablanca"})
	assert.Error(t, err, "the same truck twice")

	day := time.Now().In(s.zone).AddDate(0, 0, 3).Format("2006-01-02")
	job, err := s.plan(ctx, contract.NewService{ID: v.ID, Kind: "SERVICE", Day: day, Time: "08:00"})
	require.NoError(t, err)
	_, err = s.plan(ctx, contract.NewService{ID: v.ID, Kind: "SERVICE", Day: day, Time: "09:00"})
	assert.ErrorContains(t, err, "already planned")
	_, err = s.plan(ctx, contract.NewService{ID: v.ID, Kind: "TYRES", Day: "2020-01-01", Time: "09:00"})
	assert.ErrorContains(t, err, "past")
	_, err = s.closeService(ctx, contract.ID{ID: job.ID})
	require.NoError(t, err)
	f, err := s.vehicle(ctx, contract.ID{ID: v.ID})
	require.NoError(t, err)
	assert.Equal(t, 60000, f.Vehicle.NextService)
}

func TestDrivers(t *testing.T) {
	s, ctx := garage(t)
	d, err := s.saveDriver(ctx, contract.NewDriver{Name: "Nadia Berrada", Phone: "+212 6 00 11 22 33", Email: "nadia@waybill.example", Home: "Rabat", Licence: "C 12 123456", LicenceUntil: "2030-01-01", MedicalUntil: "2028-01-01", Cold: true})
	require.NoError(t, err)
	assert.Equal(t, "Rabat", d.Home)
	_, err = s.saveDriver(ctx, contract.NewDriver{Name: "X"})
	assert.Error(t, err)
	f, err := s.driver(ctx, contract.ID{ID: d.ID})
	require.NoError(t, err)
	assert.NotEmpty(t, f.Checks)
	l, err := s.drivers(ctx, contract.Query{Q: "berrada"})
	require.NoError(t, err)
	assert.Equal(t, 1, l.Total)
	// Somebody who is driving right now keeps the truck.
	_, err = s.handOver(ctx, contract.GiveVehicle{ID: "T-201", DriverID: d.ID})
	assert.ErrorContains(t, err, "WB-1")
	v, err := s.handOver(ctx, contract.GiveVehicle{ID: "T-205", DriverID: d.ID, Reason: "New driver"})
	require.NoError(t, err)
	assert.Equal(t, d.ID, v.DriverID)
}
