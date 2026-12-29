package desk

import (
	"context"
	"fmt"
	"regexp"
	"slices"
	"strings"
	"time"

	"gorm.io/gorm"

	"waybill/internal/bus"
	"waybill/internal/contract"
	"waybill/internal/platform"
	"waybill/internal/sample"
)

func threadView(t thread) contract.Thread {
	return contract.Thread{ID: t.ID, Subject: t.Subject, Kind: t.Kind, Name: t.Name, Company: t.Company, CustomerID: t.CustomerID, DriverID: t.DriverID, Shipment: t.Shipment, Color: t.Color, Unread: t.Unread, Waiting: t.Waiting, State: t.State, Topic: t.Topic, Last: t.Last, LastAt: t.LastAt}
}
func messageView(m message) contract.Message {
	return contract.Message{ID: m.ID, At: m.At, Out: m.Out, Who: m.Who, Text: m.Text, Agent: m.Agent, Read: true}
}

// topicOf looks for words. That is enough to sort an inbox, and everybody can see why it decided so.
func topicOf(text string) string {
	t := strings.ToLower(text)
	for _, x := range []struct {
		topic string
		words []string
	}{
		{"COMPLAINT", []string{"damaged", "broken", "wet", "unacceptable", "complain", "again late", "refuse"}},
		{"PAPER", []string{"delivery note", "invoice", "paper", "signed", "document", "photo of"}},
		{"LOAD", []string{"can you take", "new load", "price for", "pallets from", "need a truck", "quote"}},
		{"ETA", []string{"where is", "when will", "arrive", "late", "eta", "how long", "still on time", "stuck", "traffic", "queue"}},
	} {
		if slices.ContainsFunc(x.words, func(w string) bool { return strings.Contains(t, w) }) {
			return x.topic
		}
	}
	return "OTHER"
}

func (s *Service) threads(ctx context.Context, q contract.Query) (contract.Threads, error) {
	out := contract.Threads{Threads: []contract.Thread{}, Tallies: []contract.Tally{}}
	base := func() *gorm.DB {
		db := s.db.WithContext(ctx).Model(&thread{})
		if t := strings.TrimSpace(q.Q); t != "" {
			t = "%" + strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(t) + "%"
			db = db.Where("name ILIKE ? OR company ILIKE ? OR subject ILIKE ? OR shipment ILIKE ? OR EXISTS (SELECT 1 FROM messages m WHERE m.thread = threads.id AND m.text ILIKE ?)", t, t, t, t, t)
		}
		if q.Kind != "" {
			db = db.Where("kind = ?", q.Kind)
		}
		if q.Customer != "" {
			db = db.Where("customer_id = ?", q.Customer)
		}
		if q.Driver != "" {
			db = db.Where("driver_id = ?", q.Driver)
		}
		return db
	}
	var n struct{ Unread, Waiting, Customers, Drivers, Done, All int }
	if err := base().Select(`count(*) FILTER (WHERE unread AND state = 'OPEN') AS unread, count(*) FILTER (WHERE waiting AND state = 'OPEN') AS waiting, count(*) FILTER (WHERE kind = 'CUSTOMER' AND state = 'OPEN') AS customers, count(*) FILTER (WHERE kind = 'DRIVER' AND state = 'OPEN') AS drivers,
		count(*) FILTER (WHERE state = 'DONE') AS done, count(*) FILTER (WHERE state = 'OPEN') AS all`).Scan(&n).Error; err != nil {
		return out, err
	}
	out.Unread = n.Unread
	out.Tallies = []contract.Tally{{Key: "ALL", Count: n.All}, {Key: "WAITING", Count: n.Waiting}, {Key: "CUSTOMER", Count: n.Customers}, {Key: "DRIVER", Count: n.Drivers}, {Key: "DONE", Count: n.Done}}
	db := base()
	switch q.State {
	case "WAITING":
		db = db.Where("waiting AND state = 'OPEN'")
	case "CUSTOMER", "DRIVER":
		db = db.Where("kind = ? AND state = 'OPEN'", q.State)
	case "DONE":
		db = db.Where("state = 'DONE'")
	case "EVERY":
	default:
		db = db.Where("state = 'OPEN'")
	}
	var total int64
	if err := db.Session(&gorm.Session{}).Count(&total).Error; err != nil {
		return out, err
	}
	out.Total = int(total)
	size := q.Size
	if size <= 0 || size > 100 {
		size = 40
	}
	var rows []thread
	err := db.Order("last_at DESC, id").Limit(size).Offset(max(q.Page-1, 0) * size).Find(&rows).Error
	for _, t := range rows {
		out.Threads = append(out.Threads, threadView(t))
	}
	return out, err
}

func (s *Service) thread(ctx context.Context, in contract.ID) (contract.ThreadFile, error) {
	f := contract.ThreadFile{Messages: []contract.Message{}, Replies: []string{}, Summary: []string{}}
	db := s.db.WithContext(ctx)
	t, err := platform.First[thread](db.Where("id = ?", in.ID), "This conversation")
	if err != nil {
		return f, err
	}
	if t.Unread {
		if err := db.Model(&thread{}).Where("id = ?", t.ID).Update("unread", false).Error; err != nil {
			return f, err
		}
		t.Unread = false
	}
	f.Thread = threadView(t)
	var rows []message
	if err := db.Where("thread = ?", t.ID).Order("at, id").Limit(200).Find(&rows).Error; err != nil {
		return f, err
	}
	for _, m := range rows {
		f.Messages = append(f.Messages, messageView(m))
	}
	f.Summary = s.sum(t, rows)
	if t.Waiting && t.State == "OPEN" {
		if d, err := s.draft(ctx, t.Topic, "PLAIN", t.Shipment, t.Name, t.Kind == "DRIVER"); err == nil {
			d.Thread = t.ID
			f.Draft = &d
		}
		f.Replies = map[string][]string{
			"ETA":       {"I am checking with the driver and write back in ten minutes.", "Would another delivery time help you?"},
			"PAPER":     {"I will send it today.", "Which shipment is it about?"},
			"LOAD":      {"Yes, we can take it. I will send you the price in a moment.", "For this day we are full. Would the next day work?"},
			"COMPLAINT": {"I am sorry about this. Can you send me photos of the pallets?", "I am calling you in ten minutes."},
			"OTHER":     {"Thank you, noted.", "I will find out and write back today."},
		}[t.Topic]
	}
	return f, nil
}

// sum says what a conversation is about, from its own data.
func (s *Service) sum(t thread, rows []message) []string {
	out := []string{}
	if len(rows) == 0 {
		return out
	}
	about := map[string]string{"ETA": "a question about the arrival", "PAPER": "papers", "LOAD": "a new load", "COMPLAINT": "a complaint", "OTHER": "something else"}[t.Topic]
	line := fmt.Sprintf("%s from %s writes about %s", t.Name, or(t.Company, "outside"), about)
	if t.Kind == "DRIVER" {
		line = "Driver " + t.Name + " writes about " + about
	}
	if t.Shipment != "" {
		line += " for " + t.Shipment
	}
	out = append(out, line+".")
	in, sent, agents := 0, 0, 0
	for _, m := range rows {
		if !m.Out {
			in++
			continue
		}
		sent++
		if m.Agent {
			agents++
		}
	}
	line = fmt.Sprintf("%s since %s: %d from them, %d from us", plural(len(rows), "message", "messages"), rows[0].At.In(s.zone).Format("Mon 2 Jan 15:04"), in, sent)
	if agents > 0 {
		line += fmt.Sprintf(", %d of those by an agent", agents)
	}
	out = append(out, line+".")
	if t.Waiting {
		out = append(out, "They wrote last and wait for an answer.")
	} else {
		out = append(out, "We wrote last. Nothing to do right now.")
	}
	return out
}

func (s *Service) send(ctx context.Context, in contract.NewMessage) (contract.Thread, error) {
	text := strings.TrimSpace(in.Text)
	if text == "" || len(text) > 4000 {
		return contract.Thread{}, contract.Wrong("text", "Write a message of up to 4,000 letters.")
	}
	if in.Thread == "" && in.CustomerID == "" && in.DriverID == "" {
		return contract.Thread{}, contract.Wrong("name", "Who is it for?")
	}
	if in.Thread == "" && in.Name == "" {
		return contract.Thread{}, contract.Wrong("name", "Who is it for?")
	}
	var t thread
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var err error
		if t, err = s.write(ctx, tx, in); err != nil {
			return err
		}
		return platform.Note(ctx, tx, "inbox", "Wrote to "+t.Name, t.ID)
	})
	return threadView(t), err
}

// write puts a message in its conversation, or starts a new one.
func (s *Service) write(ctx context.Context, tx *gorm.DB, in contract.NewMessage) (thread, error) {
	var t thread
	now := time.Now().UTC()
	switch {
	case in.Thread != "":
		var err error
		if t, err = platform.First[thread](tx.Where("id = ?", in.Thread), "This conversation"); err != nil {
			return t, err
		}
	default:
		col, id := "customer_id", in.CustomerID
		if in.Kind == "DRIVER" || in.DriverID != "" {
			col, id, in.Kind = "driver_id", in.DriverID, "DRIVER"
		} else {
			in.Kind = "CUSTOMER"
		}
		if err := tx.Where(col+" = ? AND shipment = ? AND state = 'OPEN'", id, in.Shipment).Order("last_at DESC").Limit(1).Find(&t).Error; err != nil {
			return t, err
		}
		if t.ID == "" {
			subject := strings.TrimSpace(in.Subject)
			if subject == "" {
				subject = or(in.Shipment, "New message")
			}
			t = thread{ID: bus.NewID(), Subject: subject, Kind: in.Kind, Name: in.Name, Company: in.Company, CustomerID: in.CustomerID, DriverID: in.DriverID, Shipment: in.Shipment, Color: colorOf(in.CustomerID), State: "OPEN", Topic: topicOf(in.Text), LastAt: now}
			if t.Kind == "DRIVER" {
				t.CustomerID, t.Company = "", "Driver"
			}
			if err := tx.Create(&t).Error; err != nil {
				return t, err
			}
		}
	}
	who := bus.WhoIs(ctx)
	m := message{ID: bus.NewID(), Thread: t.ID, At: now, Out: true, Who: or(who.Name, "Waybill"), Text: strings.TrimSpace(in.Text), Agent: who.Agent}
	if err := tx.Create(&m).Error; err != nil {
		return t, err
	}
	t.Unread, t.Waiting, t.State, t.Last, t.LastAt = false, false, "OPEN", m.Text, now
	if err := tx.Save(&t).Error; err != nil {
		return t, err
	}
	if in.Template != "" {
		if err := tx.Model(&template{}).Where("id = ?", in.Template).Update("uses", gorm.Expr("uses + 1")).Error; err != nil {
			return t, err
		}
	}
	if s.sample {
		if err := s.answer(tx, t, m.Text); err != nil {
			return t, err
		}
	}
	return t, platform.Emit(ctx, tx, contract.MessageSent, contract.MessageEvent{Thread: threadView(t), Message: messageView(m)})
}

func colorOf(id string) string {
	for _, c := range sample.Customers {
		if c.ID == id {
			return c.Color
		}
	}
	return "#495057"
}

func (s *Service) changeThread(ctx context.Context, in contract.ThreadChange) (contract.Thread, error) {
	if in.State != "OPEN" && in.State != "DONE" {
		return contract.Thread{}, contract.Wrong("state", "Choose a state.")
	}
	db := s.db.WithContext(ctx)
	if err := db.Model(&thread{}).Where("id = ?", in.ID).Updates(map[string]any{"state": in.State, "unread": false}).Error; err != nil {
		return contract.Thread{}, err
	}
	t, err := platform.First[thread](db.Where("id = ?", in.ID), "This conversation")
	return threadView(t), err
}

// ---- Drafts ----

func (s *Service) writeDraft(ctx context.Context, in contract.AskDraft) (contract.Draft, error) {
	name, driver, topic := "", in.Driver, in.Topic
	if in.Thread != "" {
		t, err := platform.First[thread](s.db.WithContext(ctx).Where("id = ?", in.Thread), "This conversation")
		if err != nil {
			return contract.Draft{}, err
		}
		name, driver, in.Shipment = t.Name, t.Kind == "DRIVER", t.Shipment
		if topic == "" {
			topic = t.Topic
		}
	}
	d, err := s.draft(ctx, topic, in.Tone, in.Shipment, name, driver)
	d.Thread = in.Thread
	return d, err
}

var field = regexp.MustCompile(`\{([a-z ]+)\}`)

// draft fills a template with what freight knows about the shipment this minute.
// firstWords open a conversation about a case that nobody wrote to us about. First for the customer, then for the driver.
var firstWords = map[string]map[bool]string{
	"DAMAGE": {
		false: "Hello {name}, a part of {shipment} may be damaged. We are checking it with the driver now. You get photos and the next step from us today.",
		true:  "Hello {name}, please send photos of the damage on {shipment}, and write how many pallets it is.",
	},
	"BREAKDOWN": {
		false: "Hello {name}, the truck with {shipment} had to stop because of a technical problem. We are working on it and send you the new arrival time as soon as we know it.",
		true:  "Hello {name}, are you and the truck in a safe place? Please send your position and what is wrong. We are looking for help and for another truck for {shipment}.",
	},
	"REFUSED": {
		false: "Hello {name}, the warehouse in {to} did not accept {shipment}. Can you call them, or tell us where the load should go?",
		true:  "Hello {name}, please wait in {to} and write down why they do not take {shipment}. We are calling the customer now.",
	},
	"CASE": {
		false: "Hello {name}, there is a question about {shipment}. We are looking into it and write to you again today.",
		true:  "Hello {name}, there is a question about {shipment}. Please call us at your next stop.",
	},
}

// topicOfCase is what a message about a case is about.
func topicOfCase(kind string) string {
	if kind == "OTHER" {
		return "CASE"
	}
	return kind
}

func (s *Service) draft(ctx context.Context, topic, tone, shipment, name string, driver bool) (contract.Draft, error) {
	if tone != "WARM" && tone != "SHORT" {
		tone = "PLAIN"
	}
	d := contract.Draft{To: name, Tone: tone, Driver: driver}
	v := map[string]string{"name": first(name)}
	if shipment != "" {
		f, err := s.shipment(ctx, shipment)
		if err != nil {
			return d, err
		}
		x := f.Shipment
		if name == "" {
			if driver {
				d.To = x.Driver
			} else if len(f.Contacts) > 0 {
				d.To = f.Contacts[0].Name
			}
			v["name"] = first(d.To)
		}
		v["shipment"], v["from"], v["to"], v["goods"], v["near"], v["driver"] = x.ID, x.Pickup.City, x.Drop.City, strings.ToLower(x.Goods), x.Near, first(x.Driver)
		v["window"] = s.clock(x.Drop.From) + " to " + s.clock(x.Drop.To)
		if x.ETA != nil {
			v["eta"] = s.clock(*x.ETA)
			if x.ETA.In(s.zone).YearDay() != time.Now().In(s.zone).YearDay() {
				v["eta"] += " on " + x.ETA.In(s.zone).Format("Monday")
			}
		}
		v["reason"] = strings.ToLower(string([]rune(or(x.LateWhy, "Slow traffic"))[:1])) + string([]rune(or(x.LateWhy, "Slow traffic"))[1:])
		d.Why = fmt.Sprintf("Written from the live data of %s: near %s, expected %s, window %s.", x.ID, x.Near, or(v["eta"], "later"), v["window"])
		switch {
		case x.State == "DELIVERED" && topic == "ETA":
			topic = "DELIVERED"
			v["eta"] = s.clock(*x.DoneAt)
		case x.State == "MOVING" && x.Risk == "LATE" && topic == "ETA" && !driver:
			topic = "LATE"
		case (x.State == "PLANNED" || x.State == "OPEN" || x.State == "LOADING") && topic == "ETA" && !driver:
			topic = "NOT_YET"
			v["leaves"] = s.clock(x.LeavesAt)
		}
	}
	text := ""
	if driver {
		text = map[string]string{"PAPER": "Hello {name}, the signed delivery note for {shipment} is still missing. Can you send a photo of it, please?", "LATE": "Hello {name}, we see that {shipment} is running late because of {reason}. Is everything fine with you? Please write when you are back at normal speed.",
			"COLD": "Hello {name}, the fridge of {shipment} is too warm. Please check the unit at the next safe place and send a photo of the display.", "ETA": "Thank you, {name}. Drive safely, we tell the customer. We have you at {eta} in {to}."}[topic]
	} else {
		var t template
		if err := s.db.WithContext(ctx).Where("topic = ?", topic).Order("seq").Limit(1).Find(&t).Error; err != nil {
			return d, err
		}
		text, d.Template, d.Auto = t.Text, t.ID, t.Auto
	}
	if text == "" {
		text = firstWords[topic][driver]
	}
	if text == "" {
		text = "Hello {name}, thank you for your message. I look into it and write back today."
	}
	missing := false
	fill := func(t string) string {
		return field.ReplaceAllStringFunc(t, func(m string) string {
			if x := v[m[1:len(m)-1]]; x != "" {
				return x
			}
			missing = true
			return m
		})
	}
	text = fill(text)
	if missing { // never send a message with a hole in it
		text = "Hello " + or(v["name"], "there") + ", thank you for your message. I look into it and write back today."
		d.Why, d.Template, d.Auto = "Not enough is known for more than this.", "", false
	}
	switch tone {
	case "SHORT":
		if i := strings.Index(text, ", "); i > 0 && strings.HasPrefix(text, "Hello") {
			text = strings.ToUpper(text[i+2:i+3]) + text[i+3:]
		}
		if parts := strings.SplitAfterN(text, ". ", 3); len(parts) > 2 {
			text = strings.TrimSpace(parts[0] + parts[1])
		}
	case "WARM":
		text = strings.Replace(text, "Hello", "Good day", 1) + "\n\nThank you for your patience, and call us any time.\nThe Waybill team"
	}
	d.Text = text
	return d, nil
}

// ---- Templates ----

func (s *Service) templates(ctx context.Context, _ contract.Empty) (contract.Templates, error) {
	out := contract.Templates{Templates: []contract.Template{}, Fields: []string{"name", "shipment", "from", "to", "goods", "eta", "window", "near", "driver", "reason"}}
	var rows []template
	err := s.db.WithContext(ctx).Order("seq").Find(&rows).Error
	for _, t := range rows {
		out.Templates = append(out.Templates, contract.Template{ID: t.ID, Name: t.Name, Topic: t.Topic, Text: t.Text, Auto: t.Auto, Uses: t.Uses})
	}
	return out, err
}

func (s *Service) saveTemplate(ctx context.Context, in contract.Template) (contract.Template, error) {
	in.Name, in.Text = strings.TrimSpace(in.Name), strings.TrimSpace(in.Text)
	if len(in.Name) < 3 || len(in.Name) > 80 {
		return in, contract.Wrong("name", "Give the template a name.")
	}
	if len(in.Text) < 5 || len(in.Text) > 2000 {
		return in, contract.Wrong("text", "Write a text of up to 2,000 letters.")
	}
	known := []string{"name", "shipment", "from", "to", "goods", "eta", "window", "near", "driver", "reason", "leaves"}
	for _, m := range field.FindAllStringSubmatch(in.Text, -1) {
		if !slices.Contains(known, m[1]) {
			return in, contract.Wrong("text", "{"+m[1]+"} is not a field we can fill in.")
		}
	}
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		t := template{ID: in.ID}
		if in.ID != "" {
			var err error
			if t, err = platform.First[template](tx.Where("id = ?", in.ID), "This template"); err != nil {
				return err
			}
		} else {
			t.ID = bus.NewID()
			in.ID = t.ID
		}
		t.Name, t.Topic, t.Text, t.Auto = in.Name, or(in.Topic, "OTHER"), in.Text, in.Auto
		if err := tx.Omit("Seq").Save(&t).Error; err != nil {
			return err
		}
		return platform.Note(ctx, tx, "inbox", "Changed the template “"+t.Name+"”", "")
	})
	return in, err
}

func (s *Service) dropTemplate(ctx context.Context, in contract.ID) (contract.Done, error) {
	return contract.Done{Message: "The template is gone."}, s.db.WithContext(ctx).Delete(&template{}, "id = ?", in.ID).Error
}
