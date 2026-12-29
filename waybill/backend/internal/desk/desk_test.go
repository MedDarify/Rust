package desk

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"waybill/internal/bus"
	"waybill/internal/contract"
	"waybill/internal/testkit"
)

func office(t *testing.T) (*Service, context.Context, *contract.Shipment) {
	s := New(testkit.Database(t, Migrations()), nil, false)
	noon := time.Now().In(s.zone).Truncate(24 * time.Hour).Add(12 * time.Hour)
	eta := noon.Add(70 * time.Minute)
	x := &contract.Shipment{ID: "WB-7", CustomerID: "c1", Customer: "Atlas Foods", DriverID: "D-1", Driver: "Bilal Naji", State: "MOVING", Risk: "LATE", Goods: "Fresh milk", Pallets: 20, Near: "Tiflet", Rate: 5000,
		Pickup: contract.Stop{City: "Casablanca"}, Drop: contract.Stop{City: "Fès", From: noon.Add(-2 * time.Hour), To: noon}, ETA: &eta, LateMinutes: 70, LateWhy: "Accident on the A2"}
	s.shipment = func(_ context.Context, id string) (contract.ShipmentFile, error) {
		if id != x.ID {
			return contract.ShipmentFile{}, contract.Missing("This shipment")
		}
		return contract.ShipmentFile{Shipment: *x, Contacts: []contract.Contact{{Name: "Salma Idrissi"}}}, nil
	}
	ctx := bus.As(context.Background(), contract.Who{ID: "1", Name: "Karim Ouali", Role: "DISPATCH"})
	require.NoError(t, s.seed(ctx))
	return s, ctx, x
}

func TestRules(t *testing.T) {
	s, ctx, x := office(t)
	late := func(id string, minutes int) {
		require.NoError(t, s.onLate(ctx, contract.Event{ID: id, Name: contract.ShipmentLate, At: time.Now()}, contract.LateEvent{Shipment: *x, Minutes: minutes, Reason: x.LateWhy}))
	}
	late("a", 70)
	late("a", 70) // the same event twice
	late("b", 90) // and later again: still the same problem
	l, err := s.exceptions(ctx, contract.Query{})
	require.NoError(t, err)
	require.Len(t, l.Exceptions, 1)
	c := l.Exceptions[0]
	assert.Equal(t, "MEDIUM", c.Severity)
	assert.Equal(t, "Rule: A truck runs late", c.OpenedBy)
	f, err := s.exception(ctx, contract.ID{ID: c.ID})
	require.NoError(t, err)
	assert.Contains(t, f.Draft.Text, "Hello Salma, WB-7 with your fresh milk will arrive in Fès")

	// A rule that acts alone writes to the driver at once.
	x.Cold, x.TempSet, x.TempNow = true, 4, 9.5
	require.NoError(t, s.onWarm(ctx, contract.Event{ID: "w", Name: contract.ShipmentWarm, At: time.Now()}, contract.WarmEvent{Shipment: *x, Over: 5.5}))
	l, err = s.exceptions(ctx, contract.Query{Kind: "COLD"})
	require.NoError(t, err)
	require.Len(t, l.Exceptions, 1)
	assert.Equal(t, "CRITICAL", l.Exceptions[0].Severity)
	th, err := s.threads(ctx, contract.Query{Driver: "D-1"})
	require.NoError(t, err)
	require.Len(t, th.Threads, 1)
	assert.Contains(t, th.Threads[0].Last, "fridge")

	// Without a rule, nothing is opened.
	require.NoError(t, s.db.Exec("DELETE FROM exceptions").Error)
	require.NoError(t, s.db.Exec("UPDATE rules SET active = false").Error)
	late("c", 200)
	l, err = s.exceptions(ctx, contract.Query{})
	require.NoError(t, err)
	assert.Empty(t, l.Exceptions)

	_, err = s.saveRule(ctx, contract.Rule{Name: "Half a day late", When: "LATE", Over: 300, Actions: []string{"OPEN", "CRITICAL"}, Level: "ASK", On: true})
	require.NoError(t, err)
	late("d", 310)
	l, err = s.exceptions(ctx, contract.Query{})
	require.NoError(t, err)
	require.Len(t, l.Exceptions, 1)
	assert.Equal(t, "CRITICAL", l.Exceptions[0].Severity)
	_, err = s.saveRule(ctx, contract.Rule{Name: "Bad", When: "MOON", Actions: []string{"OPEN"}, Level: "ASK"})
	assert.Error(t, err)
}

func TestACase(t *testing.T) {
	s, ctx, _ := office(t)
	_, err := s.open(ctx, contract.NewException{Kind: "DAMAGE", Severity: "HIGH", Title: "Two boxes are wet", Shipment: "WB-404"})
	assert.Error(t, err)
	c, err := s.open(ctx, contract.NewException{Kind: "DAMAGE", Severity: "HIGH", Title: "Two boxes are wet", Shipment: "wb-7"[0:0] + "WB-7", Also: []string{"TELL_CUSTOMER"}})
	require.NoError(t, err)
	assert.Equal(t, 1000.0, c.Impact)
	_, err = s.open(ctx, contract.NewException{Kind: "DAMAGE", Severity: "LOW", Title: "Again the same", Shipment: "WB-7"})
	assert.ErrorContains(t, err, "already an open case")
	c, err = s.changeException(ctx, contract.ExceptionChange{ID: c.ID, Owner: "Karim Ouali", Note: "Photos are coming"})
	require.NoError(t, err)
	assert.Equal(t, "WORKING", c.State)
	_, err = s.resolve(ctx, contract.Resolve{ID: c.ID})
	assert.Error(t, err, "nobody closes a case without saying how it ended")
	c, err = s.resolve(ctx, contract.Resolve{ID: c.ID, Outcome: "Paid", Cause: "Rain at the dock", Tell: true})
	require.NoError(t, err)
	assert.Equal(t, "RESOLVED", c.State)
	f, err := s.exception(ctx, contract.ID{ID: c.ID})
	require.NoError(t, err)
	kinds := []string{}
	for _, h := range f.History {
		kinds = append(kinds, h.Kind)
	}
	for _, k := range []string{"OPENED", "MESSAGE", "OWNER", "NOTE", "RESOLVED"} {
		assert.Contains(t, kinds, k)
	}
}

func TestDrafts(t *testing.T) {
	s, ctx, x := office(t)
	ask := func(topic, tone string) string {
		d, err := s.writeDraft(ctx, contract.AskDraft{Shipment: "WB-7", Topic: topic, Tone: tone})
		require.NoError(t, err)
		assert.NotContains(t, d.Text, "{")
		return d.Text
	}
	assert.Contains(t, ask("ETA", "PLAIN"), "instead of", "a late truck gets the honest text, not “on time”")
	assert.Less(t, len(ask("LATE", "SHORT")), len(ask("LATE", "PLAIN")))
	assert.True(t, strings.HasPrefix(ask("LATE", "WARM"), "Good day Salma"))
	x.Risk = "OK"
	assert.Contains(t, ask("ETA", "PLAIN"), "near Tiflet and on time")
	x.ETA = nil
	assert.Contains(t, ask("ETA", "PLAIN"), "I look into it", "never a message with a hole")
}

func TestTheFirstWordsAboutACase(t *testing.T) {
	s, ctx, _ := office(t)
	for _, kind := range kinds {
		for _, driver := range []bool{false, true} {
			d, err := s.draft(ctx, topicOfCase(kind), "PLAIN", "WB-7", "", driver)
			require.NoError(t, err)
			assert.NotContains(t, d.Text, "{", kind)
			assert.NotContains(t, d.Text, "thank you for your message", "%s, to the driver: %t: nobody wrote to us", kind, driver)
			assert.Contains(t, d.Text, "WB-7", kind)
		}
	}
}

func TestAMissingPaperIsAQuestionForTheDriver(t *testing.T) {
	s, ctx, _ := office(t)
	require.NoError(t, s.onPaper(ctx, contract.Event{ID: "p", Name: contract.PaperMissing, At: time.Now()}, contract.PaperEvent{Paper: contract.Paper{Shipment: "WB-7", Customer: "Atlas Foods", Driver: "Bilal Naji", At: time.Now()}, Hours: 30}))
	l, err := s.exceptions(ctx, contract.Query{Kind: "PAPER"})
	require.NoError(t, err)
	require.Len(t, l.Exceptions, 1)
	assert.Equal(t, "D-1", l.Exceptions[0].DriverID)
	f, err := s.exception(ctx, contract.ID{ID: l.Exceptions[0].ID})
	require.NoError(t, err)
	assert.True(t, f.Draft.Driver)
	assert.Equal(t, "Bilal Naji", f.Draft.To)
	d, err := s.writeDraft(ctx, contract.AskDraft{Shipment: "WB-7", Topic: "PAPER", Tone: "SHORT", Driver: true})
	require.NoError(t, err)
	assert.Equal(t, "Bilal Naji", d.To, "another tone, but the same person")
}

func TestTopics(t *testing.T) {
	for text, topic := range map[string]string{"Where is WB-1 right now?": "ETA", "Is it still on time?": "ETA", "Two boxes are damaged": "COMPLAINT", "Please send the signed delivery note": "PAPER", "Can you take 12 pallets tomorrow?": "LOAD", "Dock 4 today, please": "OTHER"} {
		assert.Equal(t, topic, topicOf(text), text)
	}
}

// A message can arrive before the sample is written. It must not stop the sample, and the sample comes only once.
func TestSampleAfterLiveMessages(t *testing.T) {
	s := New(testkit.Database(t, Migrations()), nil, true)
	ctx := bus.As(context.Background(), contract.Who{Name: "Waybill"})
	require.NoError(t, s.db.Create(&thread{ID: "early", Subject: "First", Kind: "CUSTOMER", Name: "Salma", State: "OPEN", Topic: "OTHER", LastAt: time.Now()}).Error)
	done := time.Now().Add(-26 * time.Hour)
	ready := false
	s.list = func(_ context.Context, q contract.Query) (contract.Shipments, error) {
		if !ready || q.State == "ROAD" {
			return contract.Shipments{}, nil
		}
		return contract.Shipments{Shipments: []contract.Shipment{{ID: "WB-1", CustomerID: "c1", Customer: "Atlas Foods", Driver: "Bilal Naji", State: "DELIVERED", LateMinutes: 25, LateWhy: "Traffic", DoneAt: &done}}}, nil
	}
	require.Error(t, s.seed(ctx), "freight has no shipments yet, so it has to try again")
	ready = true
	for range 2 {
		require.NoError(t, s.seed(ctx))
		l, err := s.exceptions(ctx, contract.Query{State: "RESOLVED"})
		require.NoError(t, err)
		assert.Len(t, l.Exceptions, 1)
	}
}

func TestPeopleWriteBack(t *testing.T) {
	s, ctx, _ := office(t)
	require.NoError(t, s.db.Create(&thread{ID: "t-1", Subject: "Where is WB-7?", Kind: "CUSTOMER", Name: "Salma Idrissi", CustomerID: "c1", Shipment: "WB-7", State: "DONE", Topic: "OTHER", LastAt: time.Now().Add(-time.Hour)}).Error)
	in := func(id, text string, wait time.Duration) {
		require.NoError(t, s.db.Create(&soon{ID: id, Thread: "t-1", Text: text, DueAt: time.Now().Add(wait)}).Error)
	}
	in("a", "Where is my load? When will it arrive?", -time.Second)
	in("b", "This one comes tomorrow", 24*time.Hour)
	require.NoError(t, s.tick(ctx))
	f, err := s.thread(ctx, contract.ID{ID: "t-1"})
	require.NoError(t, err)
	assert.Equal(t, "OPEN", f.Thread.State, "a closed conversation opens again")
	assert.True(t, f.Thread.Waiting)
	assert.Equal(t, "ETA", f.Thread.Topic)
	require.Len(t, f.Messages, 1)

	in("c", "Thank you, that helps.", -time.Second)
	require.NoError(t, s.tick(ctx))
	f, err = s.thread(ctx, contract.ID{ID: "t-1"})
	require.NoError(t, err)
	assert.False(t, f.Thread.Waiting, "a thank you needs no answer")
	assert.Len(t, f.Messages, 2)
}
