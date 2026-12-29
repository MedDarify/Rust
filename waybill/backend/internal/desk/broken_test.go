package desk

import (
	"context"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"waybill/internal/bus"
	"waybill/internal/contract"
	"waybill/internal/testkit"
)

// Whatever step in the database fails: the person is told, and nothing is half done.
func TestWhenTheDatabaseFails(t *testing.T) {
	s, ctx, x := office(t)
	b := testkit.NewBreaker(t, s.db, "SELECT count(*) FROM steps", "SELECT count(*) FROM threads", "SELECT count(*) FROM messages", "SELECT count(*) FROM soon", "SELECT count(*) FROM outbox", "SELECT count(*) FROM seen",
		"SELECT coalesce(sum(hashtext(x::text)::bigint), 0) FROM exceptions x", "SELECT coalesce(sum(hashtext(x::text)::bigint), 0) FROM rules x", "SELECT coalesce(sum(hashtext(x::text)::bigint), 0) FROM templates x")
	ask := func(what string, f func() (any, error)) {
		b.Every(t, what, func() error { _, err := f(); return err })
	}
	event := func(name string) contract.Event { return contract.Event{ID: name, Name: name, At: time.Now()} }

	// What the other services tell.
	b.Every(t, "a late truck", func() error {
		return s.onLate(ctx, event(contract.ShipmentLate), contract.LateEvent{Shipment: *x, Minutes: 70, Reason: x.LateWhy})
	})
	x.Cold, x.TempSet, x.TempNow = true, 4, 9.5
	b.Every(t, "a warm trailer", func() error {
		return s.onWarm(ctx, event(contract.ShipmentWarm), contract.WarmEvent{Shipment: *x, Over: 5.5})
	})
	b.Every(t, "a missing paper", func() error {
		return s.onPaper(ctx, event(contract.PaperMissing), contract.PaperEvent{Paper: contract.Paper{Shipment: "WB-7", Customer: x.Customer, Driver: x.Driver, At: time.Now().Add(-30 * time.Hour), Holds: 5000}, Hours: 30})
	})

	s.sample = true // from here people write back

	// Cases.
	var c contract.Exception
	b.Every(t, "a new case", func() (err error) {
		c, err = s.open(ctx, contract.NewException{Kind: "DAMAGE", Severity: "HIGH", Title: "Two boxes are wet", Shipment: "WB-7", Also: []string{"TELL_CUSTOMER", "ASK_DRIVER"}})
		return
	})
	id := c.ID
	ask("the cases", func() (any, error) { return s.exceptions(ctx, contract.Query{Q: "a", State: "ALL"}) })
	ask("an owner", func() (any, error) {
		return s.changeException(ctx, contract.ExceptionChange{ID: id, Owner: "Karim Ouali", Note: "Photos are coming"})
	})
	ask("waiting", func() (any, error) {
		return s.changeException(ctx, contract.ExceptionChange{ID: id, State: "WAITING"})
	})
	ask("closing a case", func() (any, error) {
		return s.resolve(ctx, contract.Resolve{ID: id, Outcome: "Paid", Cause: "Rain at the dock", Tell: true})
	})
	ask("a closed case", func() (any, error) { return s.exception(ctx, contract.ID{ID: id}) }) // an open one comes without its draft instead of not at all
	ask("opening it again", func() (any, error) { return s.changeException(ctx, contract.ExceptionChange{ID: id, State: "OPEN"}) })

	// Rules and templates.
	var r contract.Rule
	ask("the rules", func() (any, error) { return s.rules(ctx, contract.Empty{}) })
	b.Every(t, "a new rule", func() (err error) {
		r, err = s.saveRule(ctx, contract.Rule{Name: "Half a day late", When: "LATE", Over: 300, Actions: []string{"OPEN"}, Level: "ASK", On: true})
		return
	})
	rule := r
	rule.Over = 280
	ask("another rule", func() (any, error) { return s.saveRule(ctx, rule) })
	ask("no rule", func() (any, error) { return s.dropRule(ctx, contract.ID{ID: rule.ID}) })
	var text contract.Template
	ask("the templates", func() (any, error) { return s.templates(ctx, contract.Empty{}) })
	b.Every(t, "a new template", func() (err error) {
		text, err = s.saveTemplate(ctx, contract.Template{Name: "Dock", Topic: "OTHER", Text: "Hello {name}, dock 4 please."})
		return
	})
	template := text
	template.Auto = true
	ask("another template", func() (any, error) { return s.saveTemplate(ctx, template) })
	ask("no template", func() (any, error) { return s.dropTemplate(ctx, contract.ID{ID: template.ID}) })

	// Messages.
	var th contract.Thread
	b.Every(t, "a first message", func() (err error) {
		th, err = s.send(ctx, contract.NewMessage{CustomerID: "c1", Name: "Salma Idrissi", Company: "Atlas Foods", Subject: "Tomorrow", Text: "Can we come at 8?"})
		return
	})
	thread := th.ID
	ask("the inbox", func() (any, error) { return s.threads(ctx, contract.Query{Q: "a", State: "OPEN"}) })
	ask("a conversation", func() (any, error) { return s.thread(ctx, contract.ID{ID: thread}) })
	ask("an answer", func() (any, error) {
		return s.send(ctx, contract.NewMessage{Thread: thread, Text: "We come at 8."})
	})
	ask("a draft", func() (any, error) { return s.writeDraft(ctx, contract.AskDraft{Thread: thread, Topic: "ETA"}) })
	ask("a conversation that is done", func() (any, error) { return s.changeThread(ctx, contract.ThreadChange{ID: thread, State: "DONE"}) })

	require.NoError(t, s.db.Exec("DELETE FROM soon").Error)
	require.NoError(t, s.db.Create(&soon{ID: "a", Thread: thread, Text: "Where is my load?", DueAt: time.Now().Add(-time.Second)}).Error)
	b.Every(t, "somebody writes back", func() error { return s.tick(ctx) })
}

// The sample company is written completely or not at all, so the next try can start again.
func TestSampleWhenTheDatabaseFails(t *testing.T) {
	s, _, x := office(t)
	s = New(testkit.Database(t, Migrations()), nil, true)
	done := time.Now().Add(-26 * time.Hour)
	s.list = func(_ context.Context, q contract.Query) (contract.Shipments, error) {
		moving, old := *x, *x
		moving.ID, old.ID, old.State, old.LateMinutes, old.DoneAt = "WB-8", "WB-9", "DELIVERED", 35, &done
		if q.State == "ROAD" {
			return contract.Shipments{Shipments: []contract.Shipment{moving}}, nil
		}
		return contract.Shipments{Shipments: []contract.Shipment{old}}, nil
	}
	b := testkit.NewBreaker(t, s.db, "SELECT count(*) FROM exceptions", "SELECT count(*) FROM threads", "SELECT count(*) FROM once", "SELECT count(*) FROM outbox")
	b.Every(t, "the sample", func() error { return s.seed(bus.As(context.Background(), contract.Who{Name: "Waybill"})) })
}
