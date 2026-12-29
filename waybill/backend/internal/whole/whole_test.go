// Package whole starts every service in one process, each with a database schema
// of its own, and lets them talk over a real RabbitMQ.
package whole

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"waybill/internal/agents"
	"waybill/internal/bus"
	"waybill/internal/contract"
	"waybill/internal/desk"
	"waybill/internal/fleet"
	"waybill/internal/freight"
	"waybill/internal/gateway"
	"waybill/internal/identity"
	"waybill/internal/platform"
	"waybill/internal/testkit"
)

type service interface {
	Register()
	Start(context.Context)
}

// morning is a time zone where it is between ten and eleven right now. The sample trucks live by the
// clock, and at night there are too few of them on the road for these tests.
func morning() string {
	east := (10 - time.Now().UTC().Hour() + 24) % 24
	if east > 14 {
		east -= 24
	}
	return fmt.Sprintf("Etc/GMT%+d", -east) // these names count the other way round: Etc/GMT-5 is five hours ahead
}

func company(t *testing.T) (*bus.Bus, context.Context, http.Handler) {
	t.Setenv("COMPANY_TIMEZONE", morning())
	url, space := testkit.Rabbit(t)
	ctx, stop := context.WithCancel(context.Background())
	stopped := make(chan struct{}, 20)
	running := 0
	start := func(b *bus.Bus) {
		running++
		go func() { b.Run(ctx); stopped <- struct{}{} }()
	}
	add := func(name string, make func(b *bus.Bus) service) {
		b := bus.New(url, name)
		b.Space = space
		s := make(b)
		s.Register()
		bus.Ping(b)
		start(b)
		s.Start(ctx)
	}
	t.Cleanup(func() { _ = bus.Wipe(url, space) }) // runs last
	t.Cleanup(func() {
		stop()
		for range running {
			<-stopped
		}
		time.Sleep(300 * time.Millisecond)
	})
	idb, fdb, tdb, ddb, adb := testkit.Database(t, identity.Migrations()), testkit.Database(t, freight.Migrations()), testkit.Database(t, fleet.Migrations()), testkit.Database(t, desk.Migrations()), testkit.Database(t, agents.Migrations())
	add(contract.Identity, func(b *bus.Bus) service {
		go platform.Relay(ctx, idb, b)
		return identity.New(idb, b, true, "waybill-demo")
	})
	add(contract.Freight, func(b *bus.Bus) service { go platform.Relay(ctx, fdb, b); return freight.New(fdb, b, true) })
	add(contract.Fleet, func(b *bus.Bus) service { go platform.Relay(ctx, tdb, b); return fleet.New(tdb, b, true) })
	add(contract.Desk, func(b *bus.Bus) service { go platform.Relay(ctx, ddb, b); return desk.New(ddb, b, true) })
	add(contract.Agents, func(b *bus.Bus) service { go platform.Relay(ctx, adb, b); return agents.New(adb, b, true) })
	me := bus.New(url, "gateway")
	me.Space = space
	door := gateway.New(me, gateway.Config{Sample: true}).Handler()
	start(me)
	return me, bus.As(ctx, contract.Who{ID: "1", Name: "Amina Belkadi", Role: "OWNER"}), door
}

func eventually[T any](t *testing.T, what string, f func() (T, bool)) T {
	t.Helper()
	end := time.Now().Add(45 * time.Second)
	for time.Now().Before(end) {
		if v, ok := f(); ok {
			return v
		}
		time.Sleep(150 * time.Millisecond)
	}
	t.Fatalf("waited too long for: %s", what)
	var none T
	return none
}

func TestTheWholeCompany(t *testing.T) {
	b, ctx, door := company(t)

	// Everybody comes up and fills its own database.
	eventually(t, "the sample company", func() (contract.Overview, bool) {
		o, err := bus.Ask(ctx, b, contract.GetOverview, contract.Empty{})
		return o, err == nil && len(o.Agents) == 6 && o.Auto > 50
	})
	in, err := bus.Ask(ctx, b, contract.SignIn, contract.Login{Email: "owner@waybill.test", Password: "waybill-demo"})
	require.NoError(t, err)
	who, err := bus.Ask(ctx, b, contract.CheckSession, contract.Token{Token: in.Token})
	require.NoError(t, err)
	assert.Equal(t, "OWNER", who.User.Role)

	// In the day the agents do most of this alone. Here a person decides.
	for _, key := range []string{"customer.late", "route.detour", "dispatch.assign"} {
		_, err := bus.Ask(ctx, b, contract.ChangeLevel, contract.SetLevel{Key: key, Level: contract.Approve})
		require.NoError(t, err)
	}

	t.Run("faults travel back with their field", func(t *testing.T) {
		_, err := bus.Ask(ctx, b, contract.SignIn, contract.Login{Email: "owner@waybill.test", Password: "wrong"})
		var f *contract.Fault
		require.True(t, errors.As(err, &f))
		assert.Less(t, f.Code, 500)
		_, err = bus.Ask(ctx, b, contract.OpenException, contract.NewException{Kind: "LATE", Severity: "LOW", Title: "Late", Shipment: "WB-1"})
		require.True(t, errors.As(err, &f))
		assert.Equal(t, "shipment", f.Field)
	})

	t.Run("nobody answers for a service that is not there", func(t *testing.T) {
		at := time.Now()
		_, err := b.Raw(ctx, "nobody", "hello", []byte("{}"))
		var f *contract.Fault
		require.True(t, errors.As(err, &f))
		assert.Equal(t, 503, f.Code)
		assert.Less(t, time.Since(at), 2*time.Second)
	})

	closed := map[string]bool{}
	t.Run("a jam becomes a case, an idea and a message", func(t *testing.T) {
		// Close the road of a truck until it is late.
		road := eventually(t, "trucks on the road", func() (contract.Shipments, bool) {
			l, err := bus.Ask(ctx, b, contract.ListShipments, contract.Query{State: "ROAD", Size: 60})
			require.NoError(t, err)
			return l, len(l.Shipments) > 5
		})
		net, err := bus.Ask(ctx, b, contract.GetNetwork, contract.Empty{})
		require.NoError(t, err)
		known := map[string]bool{}
		for _, r := range net.Roads {
			known[r.ID] = true
		}
		for _, x := range road.Shipments {
			f, err := bus.Ask(ctx, b, contract.GetShipment, contract.ID{ID: x.ID})
			require.NoError(t, err)
			for _, l := range f.Legs {
				if !l.Passed && known[l.Road] && !closed[l.Road] && len(closed) < 8 {
					closed[l.Road] = true
					_, err := bus.Ask(ctx, b, contract.SetJam, contract.NewJam{Road: l.Road, Speed: 6, Minutes: 400, Reason: "Accident"})
					require.NoError(t, err)
				}
			}
		}
		p := eventually(t, "an idea for a late truck", func() (contract.Proposal, bool) {
			l, err := bus.Ask(ctx, b, contract.ListProposals, contract.Query{State: "WAITING", Size: 60})
			require.NoError(t, err)
			i := slices.IndexFunc(l.Proposals, func(p contract.Proposal) bool {
				return p.Capability == "customer.late" || p.Capability == "route.detour"
			})
			if i < 0 {
				return contract.Proposal{}, false
			}
			return l.Proposals[i], true
		})
		assert.NotEmpty(t, p.Why)
		assert.NotContains(t, p.Text, "{")
		t.Logf("%s | %s | %s | %q", p.Title, p.Why, p.Effect, p.Text)
		c := eventually(t, "a case for it", func() (contract.Exception, bool) {
			l, err := bus.Ask(ctx, b, contract.ListExceptions, contract.Query{Q: p.Shipment, Kind: "LATE"})
			require.NoError(t, err)
			if len(l.Exceptions) == 0 {
				return contract.Exception{}, false
			}
			return l.Exceptions[0], true
		})
		file, err := bus.Ask(ctx, b, contract.GetException, contract.ID{ID: c.ID})
		require.NoError(t, err)
		assert.Contains(t, file.Draft.Text, p.Shipment)
		assert.NotContains(t, file.Draft.Text, "{")
		t.Logf("%s: %s %s | %s", c.ID, c.Title, c.Summary, file.Draft.Text)

		done, err := bus.Ask(ctx, b, contract.Decide, contract.Decision{ID: p.ID, Yes: true})
		require.NoError(t, err)
		if done.State != "APPROVED" { // so many roads are closed that the other way can be gone by now; then it says so
			assert.Equal(t, "FAILED", done.State)
			assert.NotEmpty(t, done.Reason)
		}
		_, err = bus.Ask(ctx, b, contract.Decide, contract.Decision{ID: p.ID, Yes: true})
		assert.ErrorContains(t, err, "already decided")
		// The same work, done from the desk.
		r, err := bus.Ask(ctx, b, contract.ResolveCase, contract.Resolve{ID: c.ID, Outcome: "New window agreed", Tell: true})
		require.NoError(t, err)
		assert.Equal(t, "RESOLVED", r.State)
		th, err := bus.Ask(ctx, b, contract.ListThreads, contract.Query{Q: p.Shipment, State: "EVERY"})
		require.NoError(t, err)
		require.NotEmpty(t, th.Threads)
	})

	// The roads open again, so the rest does not depend on which ones were closed.
	for road := range closed {
		_, err := bus.Ask(ctx, b, contract.SetJam, contract.NewJam{Road: road})
		require.NoError(t, err)
	}

	t.Run("a question about an arrival is answered by the agent", func(t *testing.T) {
		l := eventually(t, "the answer", func() (contract.Proposals, bool) {
			l, err := bus.Ask(ctx, b, contract.ListProposals, contract.Query{State: "ALL", Kind: "CUSTOMER", Size: 200})
			require.NoError(t, err)
			return l, len(l.Proposals) > 0
		})
		assert.NotEmpty(t, l.Tallies)
	})

	t.Run("open loads get a driver after a yes", func(t *testing.T) {
		// The jams from before slow some drivers down. An idea that became wrong says why, and the next one works.
		p := eventually(t, "an idea for a load that still works", func() (contract.Proposal, bool) {
			l, err := bus.Ask(ctx, b, contract.ListProposals, contract.Query{State: "WAITING", Kind: "DISPATCH"})
			require.NoError(t, err)
			for _, p := range l.Proposals {
				done, err := bus.Ask(ctx, b, contract.Decide, contract.Decision{ID: p.ID, Yes: true})
				if err != nil {
					continue // closed in this moment
				}
				if done.State == "APPROVED" {
					return p, true
				}
				require.NotEmpty(t, done.Reason)
			}
			return contract.Proposal{}, false
		})
		t.Logf("%s | %s | %s | %v", p.Title, p.Why, p.Held, p.Impact)
		f, err := bus.Ask(ctx, b, contract.GetShipment, contract.ID{ID: p.Shipment})
		require.NoError(t, err)
		assert.Equal(t, p.DriverID, f.Shipment.DriverID)
		// Every service writes to one activity log.
		eventually(t, "a line in the log", func() (contract.Log, bool) {
			l, err := bus.Ask(ctx, b, contract.ReadLog, contract.Query{Size: 100})
			require.NoError(t, err)
			return l, slices.ContainsFunc(l.Entries, func(e contract.LogEntry) bool { return strings.Contains(e.Text, p.Title) })
		})
	})

	t.Run("the sandbox agrees with common sense", func(t *testing.T) {
		loose, err := bus.Ask(ctx, b, contract.TryLevel, contract.Trial{Key: "dispatch.assign", Level: contract.Auto, Guard: 70, Days: 14})
		require.NoError(t, err)
		tight, err := bus.Ask(ctx, b, contract.TryLevel, contract.Trial{Key: "dispatch.assign", Level: contract.Auto, Guard: 92, Days: 14})
		require.NoError(t, err)
		t.Logf("loose %+v | tight %+v", loose.Advice, tight.Advice)
		assert.Greater(t, loose.Run, tight.Run)
		assert.Equal(t, loose.Cases, loose.Run+loose.Ask)
		assert.Greater(t, float64(tight.Agrees)/float64(tight.Agrees+tight.Against), float64(loose.Agrees)/float64(loose.Agrees+loose.Against))
	})

	t.Run("levels, limits and the big switch", func(t *testing.T) {
		_, err := bus.Ask(ctx, b, contract.ChangeLevel, contract.SetLevel{Key: "exception.rebook", Level: contract.Auto})
		assert.ErrorContains(t, err, "on purpose")
		c, err := bus.Ask(ctx, b, contract.ChangeLevel, contract.SetLevel{Key: "route.detour", Level: contract.Auto, Guard: 30})
		require.NoError(t, err)
		assert.Equal(t, 30, c.Guard)
		_, err = bus.Ask(ctx, b, contract.SaveGuardrail, contract.Guardrail{Key: "rest", On: false})
		assert.Error(t, err)
		o, err := bus.Ask(ctx, b, contract.PauseAgents, contract.Switch{On: true})
		require.NoError(t, err)
		assert.True(t, o.Paused)
		assert.Equal(t, "Amina Belkadi", o.PausedBy)
	})

	t.Run("the fleet knows its trucks and drivers", func(t *testing.T) {
		v := eventually(t, "trucks with kilometres", func() (contract.Vehicles, bool) {
			v, err := bus.Ask(ctx, b, contract.ListVehicles, contract.Query{Size: 100})
			return v, err == nil && len(v.Vehicles) > 80 && slices.ContainsFunc(v.Vehicles, func(v contract.Vehicle) bool { return v.KmMonth > 0 })
		})
		f, err := bus.Ask(ctx, b, contract.GetVehicle, contract.ID{ID: v.Vehicles[0].ID})
		require.NoError(t, err)
		assert.NotEmpty(t, f.Forecast)
		d, err := bus.Ask(ctx, b, contract.ListDrivers, contract.Query{Size: 100})
		require.NoError(t, err)
		assert.Equal(t, 84, d.Total)
		one, err := bus.Ask(ctx, b, contract.GetDriver, contract.ID{ID: d.Drivers[0].ID})
		require.NoError(t, err)
		t.Logf("%+v | tip: %s", one.Driver, one.Tip)
		h, err := bus.Ask(ctx, b, contract.FindFleet, contract.Query{Q: d.Drivers[0].Name})
		require.NoError(t, err)
		assert.NotEmpty(t, h.Hits)
	})

	t.Run("the brief", func(t *testing.T) {
		br, err := bus.Ask(ctx, b, contract.GetBrief, contract.Empty{})
		require.NoError(t, err)
		t.Logf("%s %+v", br.Text, br.Points)
		assert.NotEmpty(t, br.Text)
	})

	t.Run("through the front door", func(t *testing.T) { frontDoor(t, door) })
	t.Run("a day of work", func(t *testing.T) { work(t, door) })
	t.Run("one load from the order to the invoice", func(t *testing.T) { trip(t, door) })
	t.Run("the agents hear what happens", func(t *testing.T) { reactions(t, ctx, b) })
}
