package freight

import (
	"context"
	"slices"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"waybill/internal/bus"
	"waybill/internal/contract"
	"waybill/internal/sample"
	"waybill/internal/testkit"
)

func company(t *testing.T) (*Service, context.Context, *time.Time) {
	s := New(testkit.Database(t, Migrations()), nil, true)
	now := time.Now().UTC().Truncate(time.Minute)
	s.now = func() time.Time { return now }
	ctx := bus.As(context.Background(), contract.Who{ID: "1", Name: "Amina", Role: "OWNER"})
	require.NoError(t, s.seed(ctx))
	return s, ctx, &now
}

func events(s *Service, name string) int {
	var n int64
	s.db.Table("outbox").Where("name = ?", name).Count(&n)
	return int(n)
}

func TestTheSampleCompany(t *testing.T) {
	s, ctx, now := company(t)
	require.NoError(t, s.tick(ctx))

	var hourly []int
	require.NoError(t, s.db.Raw(`SELECT (SELECT count(*) FROM shipments WHERE left_at <= h AND done_at > h) FROM generate_series(?::timestamptz, ?::timestamptz, '1 hour') h`, now.AddDate(0, 0, -9), now.AddDate(0, 0, -2)).Scan(&hourly).Error)
	t.Log("on the road, hour by hour for a week:", hourly)
	assert.Greater(t, slices.Min(hourly), 2, "never an empty map, not even on a Sunday night")

	p, err := s.pulse(ctx, contract.Empty{})
	require.NoError(t, err)
	t.Logf("moving %d, late %d, open %d, planned %d, today %d", p.Moving, p.Late, p.Open, p.Planned, p.DeliveredToday)
	assert.Greater(t, p.Moving, 2) // this test also runs at night
	assert.GreaterOrEqual(t, p.Open, 7)
	assert.Greater(t, p.OnTimeWeek, 0.88)

	net, err := s.network(ctx, contract.Empty{})
	require.NoError(t, err)
	assert.Len(t, net.Trucks, p.Moving)

	// Nobody drives two loads at the same time.
	var twice int64
	require.NoError(t, s.db.Raw(`SELECT count(*) FROM shipments a JOIN shipments b ON a.driver_id = b.driver_id AND a.num < b.num AND a.driver_id <> '' AND coalesce(a.left_at, a.leaves_at) < coalesce(b.done_at, b.ends_at) AND coalesce(b.left_at, b.leaves_at) < coalesce(a.done_at, a.ends_at - interval '50 minutes')`).Scan(&twice).Error)
	assert.Zero(t, twice)

	// A jam, and a truck that can still drive around it.
	var found contract.Detour
	var id string
	for range 40 {
		list, err := s.shipments(ctx, contract.Query{State: "TROUBLE", Size: 100})
		require.NoError(t, err)
		for _, x := range list.Shipments {
			if d, err := s.detour(ctx, contract.ID{ID: x.ID}); err == nil && d.Found {
				found, id = d, x.ID
			}
		}
		if found.Found {
			break
		}
		*now = now.Add(5 * time.Minute)
		require.NoError(t, s.tick(ctx))
	}
	require.True(t, found.Found, "there is always something to decide")
	t.Logf("%s %+v", id, found.Reason)
	assert.Greater(t, events(s, contract.ShipmentLate), 0)
	assert.NotEmpty(t, found.Reason)
	assert.NotEmpty(t, found.Via)

	file, err := s.shipment(ctx, contract.ID{ID: id})
	require.NoError(t, err)
	assert.NotEmpty(t, file.Jams)
	sum := 0
	for _, x := range file.Pallets {
		sum += x.Kg
	}
	assert.Equal(t, file.Shipment.Kg, sum)

	before := *file.Shipment.ETA
	after, err := s.reroute(ctx, contract.Reroute{ID: id})
	require.NoError(t, err)
	assert.True(t, after.ETA.Before(before))
	assert.Equal(t, found.Via, after.Rerouted)
	assert.InDelta(t, file.Shipment.Lat, after.Lat, 0.02, "the truck stays where it is")

	// The computer sleeps for two days. Afterwards everything has happened that should have happened.
	*now = now.Add(50 * time.Hour)
	require.NoError(t, s.tick(ctx))
	done, err := s.row(ctx, id)
	require.NoError(t, err)
	assert.Equal(t, "DELIVERED", done.State)
	p, err = s.pulse(ctx, contract.Empty{})
	require.NoError(t, err)
	assert.Greater(t, p.Moving, 2)
	var gap int64
	require.NoError(t, s.db.Raw(`SELECT count(*) FROM shipments WHERE state = 'DELIVERED' AND done_at BETWEEN ? AND ?`, now.Add(-40*time.Hour), now.Add(-16*time.Hour)).Scan(&gap).Error)
	assert.Greater(t, int(gap), 20, "the time in between is filled too")
}

func TestDispatch(t *testing.T) {
	s, ctx, _ := company(t)
	require.NoError(t, s.tick(ctx))
	board, err := s.board(ctx, contract.Query{Days: 2})
	require.NoError(t, err)
	assert.Len(t, board.Crew, sample.DriverCount)
	fits := 0
	for _, open := range board.Queue {
		c, err := s.candidates(ctx, contract.ID{ID: open.ID})
		require.NoError(t, err)
		if len(c.Candidates) > 0 && c.Candidates[0].Fits {
			fits++
			if fits == 1 {
				v, err := s.assign(ctx, contract.Assign{ID: open.ID, DriverID: c.Candidates[0].DriverID})
				require.NoError(t, err)
				assert.Equal(t, "PLANNED", v.State)
				assert.Equal(t, c.Candidates[0].Driver, v.Driver)
			}
		}
	}
	t.Logf("%d of %d open loads have a driver who fits", fits, len(board.Queue))
	assert.Greater(t, fits, 2)
	crew, err := s.crewStats(ctx, contract.Empty{})
	require.NoError(t, err)
	assert.Len(t, crew.Crew, sample.DriverCount)
}

func TestBooking(t *testing.T) {
	s, ctx, now := company(t)
	day := now.In(s.zone).AddDate(0, 0, 2).Format("2006-01-02")
	in := contract.NewShipment{CustomerID: "skhirat-flowers", FromSite: "skhirat-flowers-1", ToSite: "skhirat-flowers-2", Day: day, PickupFrom: "07:00", PickupTo: "09:00", DropDay: day, DropFrom: "08:00", DropTo: "09:30", Pallets: 12, Kg: 2300, Goods: "Roses", Cold: true, TempSet: 3}
	q, err := s.quote(ctx, in)
	require.NoError(t, err)
	assert.Greater(t, q.Km, 250.0)
	assert.Contains(t, q.Warning, "after the delivery window")
	assert.NotEmpty(t, q.BetterFrom)
	in.DropFrom, in.DropTo = "12:30", "15:30"
	q, err = s.quote(ctx, in)
	require.NoError(t, err)
	assert.Empty(t, q.Warning)

	v, err := s.create(ctx, in)
	require.NoError(t, err)
	assert.Equal(t, "OPEN", v.State)
	assert.Greater(t, v.Rate, 1000.0)
	in.Pallets = 40
	_, err = s.create(ctx, in)
	assert.ErrorContains(t, err, "1 to 26")

	// The sample order fills the whole form.
	pdf, err := s.paper(ctx, contract.ID{ID: "sample-order"})
	require.NoError(t, err)
	read, err := s.readOrder(ctx, contract.ReadPaper{Name: pdf.Name, Data: pdf.Data, Store: true})
	require.NoError(t, err)
	got := map[string]string{}
	for _, f := range read.Fields {
		assert.True(t, f.Sure, f.Label)
		got[f.Field] = f.Value
	}
	assert.Equal(t, "skhirat-flowers", got["customerId"])
	assert.Equal(t, "skhirat-flowers-1", got["fromSite"])
	assert.Equal(t, "skhirat-flowers-2", got["toSite"])
	assert.Equal(t, "4950", got["rate"])
	assert.Equal(t, "3", got["tempSet"])

	l, err := s.share(ctx, contract.Share{ID: v.ID, Hours: 5})
	require.NoError(t, err)
	seen, err := s.track(ctx, contract.Token{Token: l.Token})
	require.NoError(t, err)
	assert.Equal(t, v.ID, seen.Shipment)
	assert.Equal(t, s.zone.String(), seen.Timezone)
	_, err = s.stopSharing(ctx, contract.Token{Token: l.Token})
	require.NoError(t, err)
	_, err = s.track(ctx, contract.Token{Token: l.Token})
	assert.Error(t, err)
}

func TestCustomersAndPapers(t *testing.T) {
	s, ctx, now := company(t)
	list, err := s.customers(ctx, contract.Query{})
	require.NoError(t, err)
	assert.Equal(t, 24, list.Total)
	f, err := s.customer(ctx, contract.ID{ID: "marina-market"})
	require.NoError(t, err)
	assert.Greater(t, f.Customer.Delivered, 30)
	assert.NotEmpty(t, f.Brief)
	assert.NotEmpty(t, f.Lanes)

	text := "Company,Town,Email,Payment days\nBlue Door Tiles,Fez,hello@bluedoor.example,30\nMarina Market,Casablanca,,30\nNowhere Goods,Atlantis,,30\nBad Mail,Rabat,not-an-address,10\n"
	plan, err := s.importCustomers(ctx, contract.Import{Text: text})
	require.NoError(t, err)
	assert.Equal(t, []int{1, 1, 2}, []int{plan.Fresh, plan.Known, plan.Broken})
	plan, err = s.importCustomers(ctx, contract.Import{Text: text, Apply: true})
	require.NoError(t, err)
	assert.True(t, plan.Applied)
	_, err = s.undoImport(ctx, contract.ID{ID: plan.Batch})
	require.NoError(t, err)
	list, err = s.customers(ctx, contract.Query{Q: "blue door"})
	require.NoError(t, err)
	assert.Zero(t, list.Total)

	missing, err := s.papers(ctx, contract.Query{State: "MISSING"})
	require.NoError(t, err)
	require.NotEmpty(t, missing.Papers)
	assert.Greater(t, missing.Holds, 0.0)
	_, err = s.askPapers(ctx, contract.AskPapers{IDs: []string{missing.Papers[0].ID}})
	require.NoError(t, err)
	*now = now.Add(10 * time.Minute)
	require.NoError(t, s.chasePapers(ctx, *now))
	var asked paperRow
	require.NoError(t, s.db.Omit("data").Where("id = ?", missing.Papers[0].ID).Take(&asked).Error)
	assert.Equal(t, "READY", asked.State)
	pdf, err := s.paper(ctx, contract.ID{ID: missing.Papers[0].ID})
	require.NoError(t, err)
	assert.Equal(t, "%PDF", string(pdf.Data[:4]))

	a, err := s.analytics(ctx, contract.Query{Days: 30})
	require.NoError(t, err)
	assert.Len(t, a.OnTime, 30)
	assert.Greater(t, a.Revenue, a.CostKm)
	assert.InDelta(t, 0.93, a.OnTimeAll, 0.05)
	t.Logf("loads %d, on time %.3f, empty %.3f, cost/km %.2f, co2 %.0f t, revenue %.0f", a.LoadsAll, a.OnTimeAll, a.Empty, a.CostKm, a.CO2, a.Revenue)
}

func TestRounds(t *testing.T) {
	s, ctx, _ := company(t)
	list, err := s.loops(ctx, contract.Query{})
	require.NoError(t, err)
	require.Len(t, list.Loops, 6)
	saved := 0.0
	for _, l := range list.Loops[3:] {
		saved += l.SavesKm
	}
	assert.Greater(t, saved, 5.0)
	f, err := s.loop(ctx, contract.ID{ID: list.Loops[3].ID})
	require.NoError(t, err)
	assert.GreaterOrEqual(t, f.Better.InWindow, f.Now.InWindow)
	ids := []string{}
	for _, x := range f.Better.Stops {
		ids = append(ids, x.ID)
	}
	after, err := s.orderLoop(ctx, contract.LoopOrder{ID: f.Loop.ID, Stops: ids, Save: true})
	require.NoError(t, err)
	assert.InDelta(t, f.Better.Km, after.Now.Km, 0.01)
	_, err = s.orderLoop(ctx, contract.LoopOrder{ID: f.Loop.ID, Stops: ids[1:]})
	assert.Error(t, err)
	pdf, err := s.manifest(ctx, contract.ID{ID: f.Loop.ID})
	require.NoError(t, err)
	assert.Greater(t, len(pdf.Data), 800)
}
