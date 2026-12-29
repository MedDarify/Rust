package desk

import (
	"context"
	"fmt"
	"math/rand/v2"
	"strings"
	"time"

	"gorm.io/gorm"

	"waybill/internal/bus"
	"waybill/internal/contract"
	"waybill/internal/platform"
	"waybill/internal/sample"
)

// Rules and templates every company starts with, and the made-up people of the sample company.

var startRules = []rule{
	{ID: "late", Name: "A truck runs late", Condition: "LATE", Over: 1, Unit: "minutes", Actions: platform.Of([]string{"OPEN", "TELL_CUSTOMER"}), Level: "DRAFT", Active: true},
	{ID: "very-late", Name: "More than two hours late", Condition: "LATE", Over: 120, Unit: "minutes", Actions: platform.Of([]string{"OPEN", "TELL_CUSTOMER", "ASK_DRIVER"}), Level: "ASK", Active: true},
	{ID: "warm", Name: "A cold load gets warm", Condition: "COLD", Over: 4, Unit: "°C", Actions: platform.Of([]string{"CRITICAL", "ASK_DRIVER"}), Level: "AUTO", Active: true},
	{ID: "paper", Name: "The signed note is missing", Condition: "PAPER", Over: 24, Unit: "hours", Actions: platform.Of([]string{"OPEN"}), Level: "ASK", Active: true},
}

var startTemplates = []template{
	{ID: "late", Name: "The truck is late", Topic: "LATE", Text: "Hello {name}, {shipment} with your {goods} will arrive in {to} at about {eta} instead of {window}. The reason: {reason}. We keep an eye on it and write again if this changes.", Auto: true},
	{ID: "eta", Name: "Where is my load?", Topic: "ETA", Text: "Hello {name}, {shipment} is near {near} and on time. We expect it in {to} at {eta}, inside your window from {window}.", Auto: true},
	{ID: "not-yet", Name: "It has not left yet", Topic: "NOT_YET", Text: "Hello {name}, {shipment} has not left {from} yet. It leaves at {leaves}, and we expect it in {to} at {eta}.", Auto: true},
	{ID: "delivered", Name: "It is delivered", Topic: "DELIVERED", Text: "Hello {name}, {shipment} was delivered in {to} at {eta}. The signed delivery note comes with the invoice.", Auto: true},
	{ID: "solved", Name: "A problem is solved", Topic: "SOLVED", Text: "Hello {name}, the problem with {shipment} is solved. If anything is still open for you, just answer this message."},
	{ID: "cold", Name: "A cold load got warm", Topic: "COLD", Text: "Hello {name}, the fridge of {shipment} was warmer than agreed for a while. The driver is checking it now. We will send you the temperature record, and we do not deliver without your yes."},
	{ID: "paper", Name: "Papers", Topic: "PAPER", Text: "Hello {name}, the signed delivery note for {shipment} is on its way to us. You get it together with the invoice, as soon as it is here."},
	{ID: "load", Name: "A new load", Topic: "LOAD", Text: "Hello {name}, thank you for asking us. Please send the weight, the number of pallets and the delivery window, then you have our price within the hour."},
	{ID: "complaint", Name: "A complaint", Topic: "COMPLAINT", Text: "Hello {name}, I am sorry about this. Please send me photos and the number of the pallets. I open a case for it now and call you today."},
}

func (s *Service) seed(ctx context.Context) error {
	db := s.db.WithContext(ctx)
	var n int64
	if err := db.Model(&template{}).Count(&n).Error; err != nil {
		return err
	}
	if n == 0 {
		if err := db.Transaction(func(tx *gorm.DB) error {
			for _, r := range startRules {
				if err := tx.Create(&r).Error; err != nil {
					return err
				}
			}
			for _, t := range startTemplates {
				if err := tx.Create(&t).Error; err != nil {
					return err
				}
			}
			return nil
		}); err != nil {
			return err
		}
	}
	if !s.sample {
		return nil
	}
	if err := db.Table("once").Where("name = 'sample'").Count(&n).Error; err != nil || n > 0 {
		return err
	}
	moving, err := s.list(ctx, contract.Query{State: "ROAD", Size: 60})
	if err != nil {
		return err
	}
	done, err := s.list(ctx, contract.Query{State: "DELIVERED", Size: 40})
	if err != nil {
		return err
	}
	late, err := s.list(ctx, contract.Query{State: "LATE_DONE", Size: 160})
	if err != nil {
		return err
	}
	if len(done.Shipments) == 0 {
		return fmt.Errorf("there are no shipments yet")
	}
	ctx = bus.As(ctx, contract.Who{Name: "Waybill"})
	now, rng := time.Now().UTC(), rand.New(rand.NewPCG(3, 9))
	return platform.OnlyOnce(db, "sample", func(tx *gorm.DB) error {
		if err := s.oldCases(tx, late.Shipments, now, rng); err != nil {
			return err
		}
		if err := s.oldTalk(tx, moving.Shipments, done.Shipments, now, rng); err != nil {
			return err
		}
		for _, x := range moving.Shipments { // what is late right now
			if x.Risk == "LATE" {
				if err := s.runsLate(ctx, tx, contract.LateEvent{Shipment: x, Minutes: x.LateMinutes, Reason: or(x.LateWhy, "Slow traffic")}); err != nil {
					return err
				}
			}
		}
		return nil
	})
}

var outcomes = map[string][]string{"Traffic": {"Delivered late, the customer knew", "New window agreed"}, "Loading took longer": {"Delivered late, the customer knew", "The warehouse sent an apology"}, "Breakdown": {"Another truck took over", "Repaired on the road"}, "Bad weather": {"Delivered late, the customer knew"}, "Waiting at the gate": {"The customer opened a second dock", "Waiting time charged"}, "Papers were missing": {"Papers sent again"}}
var staff = []string{"Karim Ouali", "Sofia Marrakchi", "Amina Belkadi"}

func (s *Service) oldCases(tx *gorm.DB, late []contract.Shipment, now time.Time, rng *rand.Rand) error {
	for _, x := range late {
		if x.DoneAt == nil || now.Sub(*x.DoneAt) > 30*24*time.Hour {
			continue
		}
		cause := x.LateWhy
		if len(cause) > 26 {
			cause = "Traffic"
		}
		opts, ok := outcomes[cause]
		if !ok {
			opts, cause = outcomes["Traffic"], "Traffic"
		}
		e := s.late(x, max(x.LateMinutes, 5), cause)
		e.Title = fmt.Sprintf("%s was %s late in %s", x.ID, span(max(x.LateMinutes, 5)), x.Drop.City)
		e.Facts = platform.Of([]contract.Fact{{Label: "Delivery window", Value: s.clock(x.Drop.From) + " to " + s.clock(x.Drop.To)}, {Label: "Delivered", Value: s.clock(*x.DoneAt), Tone: "bad"}, {Label: "Load", Value: fmt.Sprintf("%d pallets, %s", x.Pallets, strings.ToLower(x.Goods))}})
		e.OpenedAt = x.DoneAt.Add(-time.Duration(20+rng.IntN(90)) * time.Minute)
		end := e.OpenedAt.Add(time.Duration(12+rng.IntN(95)) * time.Minute)
		if end.After(now) {
			end = now
		}
		e.State, e.ResolvedAt, e.Outcome, e.DueAt, e.OpenedBy, e.Agent, e.Owner, e.ResolvedByAgent = "RESOLVED", &end, opts[rng.IntN(len(opts))], e.OpenedAt.Add(time.Hour), "Rule: A truck runs late", true, staff[rng.IntN(3)], rng.IntN(3) == 0
		if err := tx.Create(&e).Error; err != nil {
			return err
		}
		who := e.Owner
		if e.ResolvedByAgent {
			who = "Exception Agent"
		}
		if err := tx.Create(&[]step{{Exception: e.ID, At: e.OpenedAt, Kind: "OPENED", Title: "Case opened", Note: e.Summary, Who: e.OpenedBy, Agent: true}, {Exception: e.ID, At: end, Kind: "RESOLVED", Title: "Closed: " + e.Outcome, Who: who, Agent: e.ResolvedByAgent}}).Error; err != nil {
			return err
		}
	}
	return nil
}

func contactOf(id string) (name string) {
	for _, c := range sample.Customers {
		if c.ID == id {
			return c.Contact
		}
	}
	return "Warehouse office"
}

type line struct {
	out  bool
	who  string
	text string
	ago  time.Duration
}

func (s *Service) talk(tx *gorm.DB, x contract.Shipment, driver bool, subject string, lines []line, now time.Time) error {
	t := thread{ID: bus.NewID(), Subject: subject, Kind: "CUSTOMER", Name: contactOf(x.CustomerID), Company: x.Customer, CustomerID: x.CustomerID, Shipment: x.ID, Color: x.Color, State: "OPEN"}
	if driver {
		t.Kind, t.Name, t.Company, t.CustomerID, t.DriverID = "DRIVER", x.Driver, "Driver", "", x.DriverID
	}
	for i, l := range lines {
		m := message{ID: bus.NewID(), Thread: t.ID, At: now.Add(-l.ago), Out: l.out, Who: l.who, Text: l.text, Agent: strings.HasSuffix(l.who, "Agent")}
		if !l.out {
			m.Who = t.Name
			t.Topic = or(map[bool]string{true: topicOf(l.text)}[topicOf(l.text) != "OTHER"], or(t.Topic, "OTHER"))
		}
		t.Last, t.LastAt, t.Waiting = l.text, m.At, !l.out && !strings.HasPrefix(l.text, "Thank")
		t.Unread = t.Waiting && l.ago < 90*time.Minute
		if i == 0 {
			if err := tx.Create(&t).Error; err != nil {
				return err
			}
		}
		if err := tx.Create(&m).Error; err != nil {
			return err
		}
	}
	return tx.Save(&t).Error
}

func (s *Service) oldTalk(tx *gorm.DB, moving, done []contract.Shipment, now time.Time, rng *rand.Rand) error {
	min := func(n int) time.Duration { return time.Duration(n) * time.Minute }
	for i, x := range moving[:minInt(len(moving), 5)] {
		var err error
		switch i {
		case 0:
			err = s.talk(tx, x, false, "Arrival of "+x.ID, []line{{false, "", "Hello, when will " + x.ID + " arrive in " + x.Drop.City + "? We plan our dock for it.", min(14)}}, now)
		case 1:
			err = s.talk(tx, x, true, x.ID+" on the way", []line{{false, "", "Loaded and on the way. " + fmt.Sprint(x.Pallets) + " pallets, all fine.", min(150)}, {true, "Karim Ouali", "Thank you, drive safely.", min(146)}, {false, "", "There is a long queue at the scale in " + x.Near + ". I may arrive a bit late.", min(23)}}, now)
		case 2:
			err = s.talk(tx, x, false, "Second dock for "+x.ID, []line{{false, "", "Please use dock 4 today, dock 2 is closed for repairs.", min(95)}, {true, "Sofia Marrakchi", "Thank you, the driver knows.", min(88)}, {false, "", "Thank you!", min(86)}}, now)
		case 3:
			err = s.talk(tx, x, true, x.ID+" on the way", []line{{false, "", "Short break at the rest area near " + x.Near + ", back on the road in 45 minutes.", min(41)}, {true, "Dispatch Agent", "Thank you, " + first(x.Driver) + ". Drive safely, we tell the customer.", min(40)}}, now)
		case 4:
			err = s.talk(tx, x, false, "Where is "+x.ID+"?", []line{{false, "", "Where is " + x.ID + " right now?", min(66)}, {true, "Customer Agent", "Hello " + first(contactOf(x.CustomerID)) + ", " + x.ID + " is near " + x.Near + " and on its way to " + x.Drop.City + ".", min(65)}, {false, "", "Thank you, that helps.", min(61)}}, now)
		}
		if err != nil {
			return err
		}
	}
	for i, x := range done[:minInt(len(done), 6)] {
		var err error
		switch i {
		case 0:
			err = s.talk(tx, x, false, "A damaged pallet", []line{{false, "", fmt.Sprintf("Two boxes on one pallet of %s are damaged. The film was open on one side. What do we do now?", x.ID), min(52)}}, now)
		case 1:
			err = s.talk(tx, x, false, "Invoice for "+x.ID, []line{{false, "", "Can you send the signed delivery note for " + x.ID + "? Our accounting needs it with the invoice.", min(178)}}, now)
		case 2:
			err = s.talk(tx, x, false, "New load to "+x.Drop.City, []line{{false, "", fmt.Sprintf("Can you take %d pallets from %s to %s the day after tomorrow? We can load from 8.", x.Pallets, x.Pickup.City, x.Drop.City), min(35)}}, now)
		case 3:
			err = s.talk(tx, x, true, "Delivery note "+x.ID, []line{{true, "Karim Ouali", "Hello " + first(x.Driver) + ", can you send a photo of the signed delivery note for " + x.ID + "?", min(260)}, {false, "", "Here it is, sorry for the wait.", min(251)}, {true, "Karim Ouali", "Got it, thank you.", min(250)}}, now)
		case 4:
			err = s.talk(tx, x, false, "Opening hours next week", []line{{false, "", "From Monday our warehouse in " + x.Drop.City + " opens at 6 instead of 7.", 26 * time.Hour}, {true, "Sofia Marrakchi", "Thank you, noted. Your next loads are planned with it.", 25 * time.Hour}}, now)
		case 5:
			err = s.talk(tx, x, false, "Thank you", []line{{false, "", "Thank you for the quick delivery yesterday, the driver was very helpful.", 30 * time.Hour}}, now)
		}
		if err != nil {
			return err
		}
	}
	return nil
}

func minInt(a, b int) int {
	if a < b {
		return a
	}
	return b
}

// answer decides what somebody of the sample company writes back, and when.
func (s *Service) answer(tx *gorm.DB, t thread, text string) error {
	var n int64
	if err := tx.Model(&soon{}).Where("thread = ?", t.ID).Count(&n).Error; err != nil || n > 0 {
		return err
	}
	low, back := strings.ToLower(text), ""
	switch {
	case t.Kind == "DRIVER" && strings.Contains(low, "photo"):
		back = "OK, I take a photo at the next stop and send it."
	case t.Kind == "DRIVER" && strings.HasSuffix(strings.TrimSpace(low), "?"):
		back = "OK, all fine here. I write when I arrive."
	case t.Kind == "DRIVER":
		return nil
	case strings.Contains(low, "instead of"):
		back = "Thank you for telling us early. We keep the dock free."
	case strings.Contains(low, "photo"):
		back = "Thank you, the photos come in a minute."
	case strings.Contains(low, "price") || strings.Contains(low, "pallets"):
		back = "Thank you. 18 pallets, 12 tons, any time before noon."
	case strings.Contains(low, "expect it") || strings.Contains(low, "delivered"):
		back = "Thank you, that is all we needed."
	default:
		return nil
	}
	return tx.Create(&soon{ID: bus.NewID(), Thread: t.ID, Text: back, DueAt: time.Now().UTC().Add(time.Duration(18+rand.IntN(45)) * time.Second)}).Error
}

// wonder: when a truck is late, some customers ask before we tell them, and some drivers write.
func wonder(tx *gorm.DB, x contract.Shipment, reason string) error {
	roll := rand.IntN(10)
	if roll > 5 {
		return nil
	}
	t := thread{ID: bus.NewID(), Subject: "Where is " + x.ID + "?", Kind: "CUSTOMER", Name: contactOf(x.CustomerID), Company: x.Customer, CustomerID: x.CustomerID, Shipment: x.ID, Color: x.Color, State: "DONE", Topic: "ETA", LastAt: time.Now().UTC()}
	text := "Hello, is " + x.ID + " still on time? We have people waiting at the dock in " + x.Drop.City + "."
	if roll > 3 && x.DriverID != "" {
		t.Kind, t.Name, t.Company, t.CustomerID, t.DriverID, t.Subject = "DRIVER", x.Driver, "Driver", "", x.DriverID, x.ID+" on the way"
		text = "Traffic is very slow here. " + reason + "."
	}
	var open int64
	if err := tx.Model(&thread{}).Where("shipment = ? AND kind = ? AND state = 'OPEN'", x.ID, t.Kind).Count(&open).Error; err != nil || open > 0 {
		return err
	}
	if err := tx.Create(&t).Error; err != nil {
		return err
	}
	return tx.Create(&soon{ID: bus.NewID(), Thread: t.ID, Text: text, DueAt: time.Now().UTC().Add(time.Duration(60+rand.IntN(500)) * time.Second)}).Error
}
