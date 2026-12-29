package freight

import (
	"testing"

	"github.com/stretchr/testify/require"

	"waybill/internal/contract"
	"waybill/internal/testkit"
)

// Whatever step in the database fails: the person is told, and nothing is half done.
func TestWhenTheDatabaseFails(t *testing.T) {
	s, ctx, now := company(t)
	require.NoError(t, s.tick(ctx))
	b := testkit.NewBreaker(t, s.db,
		"SELECT coalesce(sum(hashtext(x::text)::bigint), 0) FROM shipments x WHERE state <> 'DELIVERED' OR done_at > now() - interval '1 day'",
		"SELECT coalesce(sum(hashtext(x::text)::bigint), 0) FROM customers x",
		"SELECT count(*) FROM happenings", "SELECT count(*) FROM papers", "SELECT count(*) FROM sites", "SELECT count(*) FROM links", "SELECT count(*) FROM jams", "SELECT count(*) FROM outbox")
	every := func(what string, f func() error) {
		b.Every(t, what, func() error { s.forget(); return f() })
	}
	first := func(state string) contract.Shipment {
		l, err := s.shipments(ctx, contract.Query{State: state, Size: 40})
		require.NoError(t, err)
		require.NotEmpty(t, l.Shipments, state)
		return l.Shipments[len(l.Shipments)-1]
	}
	ask := func(what string, f func() (any, error)) { every(what, func() error { _, err := f(); return err }) }

	// Reading.
	road, open := first("ROAD"), first("OPEN")
	ask("the pulse", func() (any, error) { return s.pulse(ctx, contract.Empty{}) })
	ask("the map", func() (any, error) { return s.network(ctx, contract.Empty{}) })
	ask("analytics", func() (any, error) { return s.analytics(ctx, contract.Query{Days: 14}) })
	ask("search", func() (any, error) { return s.find(ctx, contract.Query{Q: "casa"}) })
	ask("the board", func() (any, error) { return s.board(ctx, contract.Query{Days: 1}) })
	ask("the crew", func() (any, error) { return s.crewStats(ctx, contract.Empty{}) })
	ask("customers", func() (any, error) { return s.customers(ctx, contract.Query{Q: "a", State: "ACTIVE"}) })
	ask("a customer", func() (any, error) { return s.customer(ctx, contract.ID{ID: road.CustomerID}) })
	ask("shipments", func() (any, error) { return s.shipments(ctx, contract.Query{Q: "rabat", State: "ALL"}) })
	ask("a shipment", func() (any, error) { return s.shipment(ctx, contract.ID{ID: road.ID}) })
	ask("candidates", func() (any, error) { return s.candidates(ctx, contract.ID{ID: open.ID}) })
	ask("free windows", func() (any, error) { return s.slots(ctx, contract.ID{ID: open.ID}) })
	ask("a detour", func() (any, error) { return s.detour(ctx, contract.ID{ID: road.ID}) })
	ask("papers", func() (any, error) { return s.papers(ctx, contract.Query{State: "MISSING", Q: "a"}) })
	ask("rounds", func() (any, error) { return s.loops(ctx, contract.Query{}) })

	// Changing.
	day := now.In(s.zone).AddDate(0, 0, 2).Format("2006-01-02")
	order := contract.NewShipment{CustomerID: "skhirat-flowers", FromSite: "skhirat-flowers-1", ToSite: "skhirat-flowers-2", Day: day, PickupFrom: "07:00", PickupTo: "09:00", DropDay: day, DropFrom: "12:30", DropTo: "15:30", Pallets: 12, Kg: 2300, Goods: "Roses"}
	var load contract.Shipment
	ask("a price", func() (any, error) { return s.quote(ctx, order) })
	every("booking", func() (err error) { load, err = s.create(ctx, order); return })
	id := load.ID
	c, err := s.candidates(ctx, contract.ID{ID: id})
	require.NoError(t, err)
	require.True(t, c.Candidates[0].Fits)
	every("a driver", func() (err error) {
		load, err = s.assign(ctx, contract.Assign{ID: id, DriverID: c.Candidates[0].DriverID})
		return
	})
	free, err := s.slots(ctx, contract.ID{ID: id})
	require.NoError(t, err)
	require.NotEmpty(t, free.Slots)
	every("another window", func() (err error) {
		load, err = s.rebook(ctx, contract.Rebook{ID: id, From: free.Slots[0].From, To: free.Slots[0].To, Reason: "They asked"})
		return
	})
	ask("a note", func() (any, error) { return s.addNote(ctx, contract.NewNote{ID: id, Title: "Gate 4"}) })
	ask("a link", func() (any, error) { return s.share(ctx, contract.Share{ID: id, Hours: 5}) })
	ask("an upload", func() (any, error) {
		return s.upload(ctx, contract.Upload{Shipment: id, Kind: "ORDER", Name: "order.png", Data: append([]byte("\x89PNG\r\n\x1a\n"), make([]byte, 40)...)})
	})
	every("leaving", func() (err error) {
		load, err = s.setState(ctx, contract.NewState{ID: id, State: "MOVING"})
		return
	})
	every("arriving", func() (err error) {
		load, err = s.setState(ctx, contract.NewState{ID: id, State: "DELIVERED", Note: "Gate 4"})
		return
	})
	require.Equal(t, "DELIVERED", load.State)
	ask("a customer", func() (any, error) {
		return s.saveCustomer(ctx, contract.NewCustomer{Name: "Rif Honey", Industry: "Groceries", City: "Tétouan", Terms: 30, Credit: 80_000, RatePerKm: 13, Contact: "Lina Amrani", Email: "lina@rif-honey.example", Address: "Zone industrielle", Opens: "08:00", Closes: "17:00"})
	})
	var plan contract.ImportPlan
	every("an import", func() (err error) {
		plan, err = s.importCustomers(ctx, contract.Import{Text: "Company,Town,Email\nBlue Door Tiles,Fez,hello@bluedoor.example\n", Apply: true})
		return
	})
	ask("taking it back", func() (any, error) { return s.undoImport(ctx, contract.ID{ID: plan.Batch}) })
	ask("a jam", func() (any, error) {
		return s.setJam(ctx, contract.NewJam{Road: s.net.Roads[0].ID, Speed: 10, Minutes: 60})
	})
}
