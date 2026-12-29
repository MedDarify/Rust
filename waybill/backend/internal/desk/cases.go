package desk

import (
	"context"
	"errors"
	"fmt"
	"math"
	"slices"
	"strings"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"waybill/internal/bus"
	"waybill/internal/contract"
	"waybill/internal/platform"
)

var (
	kinds      = []string{"LATE", "COLD", "PAPER", "DAMAGE", "BREAKDOWN", "REFUSED", "OTHER"}
	severities = []string{"LOW", "MEDIUM", "HIGH", "CRITICAL"}
	timeFor    = map[string]time.Duration{"CRITICAL": 30 * time.Minute, "HIGH": time.Hour, "MEDIUM": 3 * time.Hour, "LOW": 24 * time.Hour}
)

func caseView(e exception) contract.Exception {
	return contract.Exception{ID: e.ID, Kind: e.Kind, Title: e.Title, Summary: e.Summary, Severity: e.Severity, State: e.State, Shipment: e.Shipment, CustomerID: e.CustomerID, Customer: e.Customer, DriverID: e.DriverID, Driver: e.Driver, Vehicle: e.Vehicle, Owner: e.Owner, Impact: e.Impact,
		Facts: append([]contract.Fact{}, e.Facts.V...), OpenedAt: e.OpenedAt, OpenedBy: e.OpenedBy, Agent: e.Agent, DueAt: e.DueAt, ResolvedAt: e.ResolvedAt, Outcome: e.Outcome, Cause: e.Cause}
}

func (s *Service) exceptions(ctx context.Context, q contract.Query) (contract.Exceptions, error) {
	out := contract.Exceptions{Exceptions: []contract.Exception{}, Tallies: []contract.Tally{}}
	base := func() *gorm.DB {
		db := s.db.WithContext(ctx).Model(&exception{})
		if t := strings.TrimSpace(q.Q); t != "" {
			t = "%" + strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(t) + "%"
			db = db.Where("id ILIKE ? OR title ILIKE ? OR shipment ILIKE ? OR customer ILIKE ? OR driver ILIKE ?", t, t, t, t, t)
		}
		if q.Customer != "" {
			db = db.Where("customer_id = ?", q.Customer)
		}
		if q.Kind != "" {
			db = db.Where("kind = ?", q.Kind)
		}
		if q.Owner != "" {
			db = db.Where("owner = ?", q.Owner)
		}
		return db
	}
	if err := base().Select("CASE WHEN state = 'RESOLVED' THEN 'RESOLVED' ELSE kind END AS key, count(*) AS count").Group("key").Scan(&out.Tallies).Error; err != nil {
		return out, err
	}
	var n struct {
		Open, Critical, ByAgents, Resolved int
		Impact, Avg, Before                float64
	}
	if err := s.db.WithContext(ctx).Raw(`SELECT count(*) FILTER (WHERE state <> 'RESOLVED') AS open, count(*) FILTER (WHERE state <> 'RESOLVED' AND severity IN ('HIGH','CRITICAL')) AS critical, coalesce(sum(impact) FILTER (WHERE state <> 'RESOLVED'), 0)::float8 AS impact,
			count(*) FILTER (WHERE resolved_at > now() - interval '30 days') AS resolved, count(*) FILTER (WHERE resolved_at > now() - interval '30 days' AND resolved_by_agent) AS by_agents,
			coalesce(percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM resolved_at - opened_at) / 60) FILTER (WHERE resolved_at > now() - interval '7 days'), 0)::float8 AS avg,
			coalesce(percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM resolved_at - opened_at) / 60) FILTER (WHERE resolved_at <= now() - interval '7 days' AND resolved_at > now() - interval '30 days'), 0)::float8 AS before FROM exceptions`).Scan(&n).Error; err != nil {
		return out, err
	}
	out.Open, out.Critical, out.Impact, out.Resolved, out.ByAgents, out.AvgMinutes, out.AvgBefore = n.Open, n.Critical, math.Round(n.Impact), n.Resolved, n.ByAgents, int(n.Avg), int(n.Before)
	db, order := base(), "impact DESC, opened_at"
	switch q.State {
	case "RESOLVED":
		db, order = db.Where("state = 'RESOLVED'"), "resolved_at DESC"
	case "ALL":
		order = "opened_at DESC"
	case "":
		db = db.Where("state <> 'RESOLVED'")
	default:
		db = db.Where("state = ?", q.State)
	}
	var total int64
	if err := db.Session(&gorm.Session{}).Count(&total).Error; err != nil {
		return out, err
	}
	size := q.Size
	if size <= 0 || size > 200 {
		size = 25
	}
	var rows []exception
	if err := db.Order(order).Order("id").Limit(size).Offset(max(q.Page-1, 0) * size).Find(&rows).Error; err != nil {
		return out, err
	}
	out.Total = int(total)
	for _, r := range rows {
		out.Exceptions = append(out.Exceptions, caseView(r))
	}
	return out, nil
}

func (s *Service) exception(ctx context.Context, in contract.ID) (contract.ExceptionFile, error) {
	f := contract.ExceptionFile{History: []contract.Happening{}, Similar: []contract.Exception{}}
	db := s.db.WithContext(ctx)
	e, err := platform.First[exception](db.Where("id = ?", strings.ToUpper(in.ID)), "This case")
	if err != nil {
		return f, err
	}
	f.Exception = caseView(e)
	var steps []step
	if err := db.Where("exception = ?", e.ID).Order("at DESC, id DESC").Find(&steps).Error; err != nil {
		return f, err
	}
	for _, x := range steps {
		f.History = append(f.History, contract.Happening{At: x.At, Kind: x.Kind, Title: x.Title, Note: x.Note, Who: x.Who, Agent: x.Agent})
	}
	var like []exception
	if err := db.Where("kind = ? AND id <> ? AND opened_at > now() - interval '30 days' AND (customer_id = ? OR driver_id = ?) AND state = 'RESOLVED'", e.Kind, e.ID, e.CustomerID, e.DriverID).Order("opened_at DESC").Limit(30).Find(&like).Error; err != nil {
		return f, err
	}
	causes := map[string]int{}
	for i, x := range like {
		if i < 4 {
			f.Similar = append(f.Similar, caseView(x))
		}
		if x.Cause != "" {
			causes[x.Cause]++
		}
	}
	if len(like) > 0 {
		f.Pattern = fmt.Sprintf("%s like this in 30 days with %s or %s.", plural(len(like), "case", "cases"), e.Customer, or(e.Driver, "the same driver"))
		top, n := "", 0
		for c, k := range causes {
			if k > n || k == n && c < top {
				top, n = c, k
			}
		}
		if n > 1 {
			f.Pattern += fmt.Sprintf(" %d of them came from the same cause: %s.", n, strings.ToLower(top))
		}
	}
	if e.State != "RESOLVED" && e.Shipment != "" {
		if d, err := s.draft(ctx, topicOfCase(e.Kind), "PLAIN", e.Shipment, "", e.Kind == "PAPER"); err == nil {
			f.Draft = d
		}
	}
	return f, nil
}

func or(a, b string) string {
	if a == "" {
		return b
	}
	return a
}
func plural(n int, one, many string) string {
	if n == 1 {
		return "1 " + one
	}
	return fmt.Sprintf("%d %s", n, many)
}

// add opens a case. When there is one already, nothing happens twice.
func (s *Service) add(ctx context.Context, tx *gorm.DB, e exception) (exception, bool, error) {
	if e.OpenedAt.IsZero() {
		e.OpenedAt = time.Now().UTC()
	}
	e.State, e.DueAt = "OPEN", e.OpenedAt.Add(timeFor[e.Severity])
	who := bus.WhoIs(ctx)
	if e.OpenedBy == "" {
		e.OpenedBy, e.Agent = or(who.Name, "Waybill"), who.Agent || who.ID == ""
	}
	res := tx.Clauses(clause.OnConflict{DoNothing: true}).Create(&e)
	if errors.Is(res.Error, gorm.ErrDuplicatedKey) || res.Error == nil && res.RowsAffected == 0 {
		return e, false, nil
	}
	if res.Error != nil {
		return e, false, res.Error
	}
	if err := tx.Create(&step{Exception: e.ID, At: e.OpenedAt, Kind: "OPENED", Title: "Case opened", Note: e.Summary, Who: e.OpenedBy, Agent: e.Agent}).Error; err != nil {
		return e, false, err
	}
	return e, true, platform.Emit(ctx, tx, contract.ExceptionOpened, caseView(e))
}

// match finds the rule for something that happened. Without a rule nothing is opened.
func (s *Service) match(tx *gorm.DB, when string, value int) (*rule, error) {
	var r rule
	res := tx.Where("condition = ? AND active AND over <= ?", when, value).Order("over DESC, seq").Limit(1).Find(&r)
	if res.Error != nil || res.RowsAffected == 0 {
		return nil, res.Error
	}
	now := time.Now().UTC()
	return &r, tx.Model(&rule{}).Where("id = ?", r.ID).Updates(map[string]any{"runs": gorm.Expr("runs + 1"), "last_at": now}).Error
}

// follow does what the rule says: a case, a message to the customer, a question to the driver.
func (s *Service) follow(ctx context.Context, tx *gorm.DB, when string, value int, c exception) error {
	r, err := s.match(tx, when, value)
	if err != nil || r == nil {
		return err
	}
	if slices.Contains(r.Actions.V, "CRITICAL") {
		c.Severity = "CRITICAL"
	}
	if !slices.Contains(r.Actions.V, "OPEN") && !slices.Contains(r.Actions.V, "CRITICAL") {
		return s.say(ctx, tx, r, c)
	}
	c.OpenedBy, c.Agent = "Rule: "+r.Name, true
	made, fresh, err := s.add(ctx, tx, c)
	if err != nil || !fresh {
		return err
	}
	return s.say(ctx, tx, r, made)
}

func (s *Service) say(ctx context.Context, tx *gorm.DB, r *rule, c exception) error {
	if r.Level != "AUTO" { // the draft waits on the page of the case
		return nil
	}
	ctx = bus.As(ctx, contract.Who{Name: "Rule: " + r.Name, Agent: true})
	for action, driver := range map[string]bool{"TELL_CUSTOMER": false, "ASK_DRIVER": true} {
		if !slices.Contains(r.Actions.V, action) {
			continue
		}
		d, err := s.draft(ctx, topicOfCase(c.Kind), "PLAIN", c.Shipment, "", driver)
		if err != nil {
			return err
		}
		if err := s.sendDraft(ctx, tx, c, d, driver); err != nil {
			return err
		}
	}
	return nil
}

func (s *Service) sendDraft(ctx context.Context, tx *gorm.DB, c exception, d contract.Draft, driver bool) error {
	m := contract.NewMessage{Kind: "CUSTOMER", CustomerID: c.CustomerID, Name: d.To, Company: c.Customer, Shipment: c.Shipment, Subject: c.Title, Text: d.Text, Drafted: true}
	if driver {
		m.Kind, m.DriverID, m.CustomerID, m.Name, m.Company = "DRIVER", c.DriverID, "", c.Driver, "Driver"
	}
	if _, err := s.write(ctx, tx, m); err != nil {
		return err
	}
	if c.ID == "" {
		return nil
	}
	who := bus.WhoIs(ctx)
	return tx.Create(&step{Exception: c.ID, At: time.Now().UTC(), Kind: "MESSAGE", Title: "Wrote to " + m.Name, Note: d.Text, Who: who.Name, Agent: who.Agent}).Error
}

func (s *Service) from(x contract.Shipment) exception {
	return exception{Shipment: x.ID, CustomerID: x.CustomerID, Customer: x.Customer, DriverID: x.DriverID, Driver: x.Driver, Vehicle: x.VehicleID}
}

func (s *Service) clock(t time.Time) string { return t.In(s.zone).Format("15:04") }

func (s *Service) late(x contract.Shipment, minutes int, reason string) exception {
	e := s.from(x)
	e.Kind, e.Title = "LATE", fmt.Sprintf("%s will be %s late in %s", x.ID, span(minutes), x.Drop.City)
	e.Summary, e.Cause = reason+".", reason
	e.Severity = "LOW"
	if minutes > 30 {
		e.Severity = "MEDIUM"
	}
	if minutes > 100 || x.Priority == "HIGH" && minutes > 20 {
		e.Severity = "HIGH"
	}
	e.Impact = math.Round((x.Rate*0.04+float64(minutes)*7)/10) * 10 // what late loads usually cost: a discount and waiting time
	facts := []contract.Fact{{Label: "Delivery window", Value: s.clock(x.Drop.From) + " to " + s.clock(x.Drop.To)}}
	if x.ETA != nil {
		facts = append(facts, contract.Fact{Label: "Expected", Value: s.clock(*x.ETA), Tone: "bad"})
	}
	e.Facts = platform.Of(append(facts, contract.Fact{Label: "Truck", Value: "near " + x.Near}, contract.Fact{Label: "Load", Value: fmt.Sprintf("%d pallets, %s", x.Pallets, strings.ToLower(x.Goods))}, contract.Fact{Label: "Priority", Value: map[string]string{"HIGH": "High"}[x.Priority]}))
	e.Facts.V = slices.DeleteFunc(e.Facts.V, func(f contract.Fact) bool { return f.Value == "" })
	return e
}

func span(m int) string {
	if m < 60 {
		return fmt.Sprintf("%d min", m)
	}
	return fmt.Sprintf("%d h %02d", m/60, m%60)
}

func (s *Service) onLate(ctx context.Context, e contract.Event, l contract.LateEvent) error {
	return platform.Once(ctx, s.db, e, func(tx *gorm.DB) error { return s.runsLate(ctx, tx, l) })
}

func (s *Service) runsLate(ctx context.Context, tx *gorm.DB, l contract.LateEvent) error {
	if err := s.follow(ctx, tx, "LATE", l.Minutes, s.late(l.Shipment, l.Minutes, l.Reason)); err != nil || !s.sample {
		return err
	}
	return wonder(tx, l.Shipment, l.Reason)
}

func (s *Service) onWarm(ctx context.Context, e contract.Event, w contract.WarmEvent) error {
	x, c := w.Shipment, s.from(w.Shipment)
	c.Kind, c.Severity, c.Title = "COLD", "HIGH", fmt.Sprintf("%s is %.1f °C too warm", x.ID, w.Over)
	c.Summary = fmt.Sprintf("The fridge should keep %.0f °C and shows %.1f °C.", x.TempSet, x.TempNow)
	c.Cause, c.Impact = "Fridge unit", math.Round(x.Rate*0.5/10)*10
	c.Facts = platform.Of([]contract.Fact{{Label: "Set to", Value: fmt.Sprintf("%.0f °C", x.TempSet)}, {Label: "Inside", Value: fmt.Sprintf("%.1f °C", x.TempNow), Tone: "bad"}, {Label: "Truck", Value: "near " + x.Near}, {Label: "Load", Value: fmt.Sprintf("%d pallets, %s", x.Pallets, strings.ToLower(x.Goods))}})
	return platform.Once(ctx, s.db, e, func(tx *gorm.DB) error { return s.follow(ctx, tx, "COLD", int(math.Round(w.Over)), c) })
}

func (s *Service) onPaper(ctx context.Context, e contract.Event, p contract.PaperEvent) error {
	c := exception{Kind: "PAPER", Severity: "LOW", Title: "No signed delivery note for " + p.Paper.Shipment, Summary: "It was delivered more than a day ago. The invoice has to wait.", Cause: "Papers were missing", Shipment: p.Paper.Shipment, Customer: p.Paper.Customer, Driver: p.Paper.Driver, Impact: 0,
		Facts: platform.Of([]contract.Fact{{Label: "Delivered", Value: p.Paper.At.In(s.zone).Format("Mon 2 Jan 15:04")}, {Label: "Invoice on hold", Value: platform.Thousands(int(p.Paper.Holds)) + " MAD", Tone: "warn"}})}
	if f, err := s.shipment(ctx, p.Paper.Shipment); err == nil {
		c.CustomerID, c.DriverID, c.Vehicle = f.Shipment.CustomerID, f.Shipment.DriverID, f.Shipment.VehicleID
	}
	return platform.Once(ctx, s.db, e, func(tx *gorm.DB) error { return s.follow(ctx, tx, "PAPER", p.Hours, c) })
}

func (s *Service) open(ctx context.Context, in contract.NewException) (contract.Exception, error) {
	var none contract.Exception
	title := strings.TrimSpace(in.Title)
	switch {
	case !slices.Contains(kinds, in.Kind):
		return none, contract.Wrong("kind", "What happened?")
	case !slices.Contains(severities, in.Severity):
		return none, contract.Wrong("severity", "How bad is it?")
	case len(title) < 4 || len(title) > 160:
		return none, contract.Wrong("title", "Describe it in a few words.")
	}
	e := exception{Kind: in.Kind, Severity: in.Severity, Title: title, Summary: strings.TrimSpace(in.Summary), Facts: platform.Of([]contract.Fact{})}
	if in.Shipment != "" {
		f, err := s.shipment(ctx, in.Shipment)
		if err != nil {
			return none, contract.Wrong("shipment", "There is no shipment with this number.")
		}
		x := f.Shipment
		c := s.from(x)
		e.Shipment, e.CustomerID, e.Customer, e.DriverID, e.Driver, e.Vehicle = c.Shipment, c.CustomerID, c.Customer, c.DriverID, c.Driver, c.Vehicle
		e.Impact = math.Round(x.Rate*map[string]float64{"LOW": 0.02, "MEDIUM": 0.08, "HIGH": 0.2, "CRITICAL": 0.5}[in.Severity]/10) * 10
		e.Facts = platform.Of([]contract.Fact{{Label: "Way", Value: x.Pickup.City + " to " + x.Drop.City}, {Label: "Delivery window", Value: s.clock(x.Drop.From) + " to " + s.clock(x.Drop.To)}, {Label: "Load", Value: fmt.Sprintf("%d pallets, %s", x.Pallets, strings.ToLower(x.Goods))}})
	}
	if e.Shipment == "" && (slices.Contains(in.Also, "TELL_CUSTOMER") || slices.Contains(in.Also, "ASK_DRIVER")) {
		return none, contract.Wrong("shipment", "We need the shipment to know whom to write to.")
	}
	var made exception
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var fresh bool
		var err error
		if made, fresh, err = s.add(ctx, tx, e); err != nil {
			return err
		}
		if !fresh {
			return contract.Conflict("There is already an open case of this kind for " + e.Shipment + ".")
		}
		for _, a := range []struct {
			key    string
			driver bool
		}{{"TELL_CUSTOMER", false}, {"ASK_DRIVER", true}} {
			if slices.Contains(in.Also, a.key) {
				d, err := s.draft(ctx, topicOfCase(e.Kind), "PLAIN", e.Shipment, "", a.driver)
				if err != nil {
					return err
				}
				if err := s.sendDraft(ctx, tx, made, d, a.driver); err != nil {
					return err
				}
			}
		}
		return platform.Note(ctx, tx, "exceptions", "Opened "+made.ID+": "+made.Title, made.ID)
	})
	return caseView(made), err
}

func (s *Service) lock(tx *gorm.DB, id string) (exception, error) {
	return platform.First[exception](tx.Clauses(clause.Locking{Strength: "UPDATE"}).Where("id = ?", strings.ToUpper(id)), "This case")
}

func (s *Service) changeException(ctx context.Context, in contract.ExceptionChange) (contract.Exception, error) {
	var e exception
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var err error
		if e, err = s.lock(tx, in.ID); err != nil {
			return err
		}
		who, now := bus.WhoIs(ctx), time.Now().UTC()
		add := func(kind, title, note string) error {
			return tx.Create(&step{Exception: e.ID, At: now, Kind: kind, Title: title, Note: note, Who: who.Name, Agent: who.Agent}).Error
		}
		if in.Owner != "" && in.Owner != e.Owner {
			e.Owner = in.Owner
			if err := add("OWNER", in.Owner+" takes care of it", ""); err != nil {
				return err
			}
			if e.State == "OPEN" {
				e.State = "WORKING"
			}
		}
		if in.State != "" && in.State != e.State {
			title, ok := map[string]string{"OPEN": "Opened again", "WORKING": "Work goes on", "WAITING": "Waiting for an answer"}[in.State]
			if !ok {
				return contract.Wrong("state", "To close a case, say how it ended.")
			}
			if in.State == "OPEN" {
				e.ResolvedAt, e.Outcome, e.ResolvedByAgent = nil, "", false
			}
			e.State = in.State
			if err := add("STATE", title, ""); err != nil {
				return err
			}
		}
		if note := strings.TrimSpace(in.Note); note != "" {
			if err := add("NOTE", "Note", note); err != nil {
				return err
			}
		}
		if err := tx.Save(&e).Error; err != nil {
			if errors.Is(err, gorm.ErrDuplicatedKey) {
				return contract.Conflict("There is already another open case for this shipment.")
			}
			return err
		}
		return platform.Emit(ctx, tx, contract.ExceptionChanged, caseView(e))
	})
	return caseView(e), err
}

func (s *Service) resolve(ctx context.Context, in contract.Resolve) (contract.Exception, error) {
	var e exception
	if strings.TrimSpace(in.Outcome) == "" {
		return contract.Exception{}, contract.Wrong("outcome", "How did it end?")
	}
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var err error
		if e, err = s.lock(tx, in.ID); err != nil {
			return err
		}
		if e.State == "RESOLVED" {
			return contract.Conflict("This case is already closed.")
		}
		who, now := bus.WhoIs(ctx), time.Now().UTC()
		e.State, e.ResolvedAt, e.Outcome, e.ResolvedByAgent = "RESOLVED", &now, strings.TrimSpace(in.Outcome), who.Agent
		if in.Cause != "" {
			e.Cause = in.Cause
		}
		if e.Owner == "" {
			e.Owner = who.Name
		}
		if err := tx.Save(&e).Error; err != nil {
			return err
		}
		if err := tx.Create(&step{Exception: e.ID, At: now, Kind: "RESOLVED", Title: "Closed: " + e.Outcome, Note: strings.TrimSpace(in.Note), Who: who.Name, Agent: who.Agent}).Error; err != nil {
			return err
		}
		if in.Tell && e.Shipment != "" {
			d, err := s.draft(ctx, "SOLVED", "PLAIN", e.Shipment, "", false)
			if err != nil {
				return err
			}
			if err := s.sendDraft(ctx, tx, e, d, false); err != nil {
				return err
			}
		}
		if err := platform.Note(ctx, tx, "exceptions", "Closed "+e.ID+": "+e.Outcome, e.ID); err != nil {
			return err
		}
		return platform.Emit(ctx, tx, contract.ExceptionResolved, caseView(e))
	})
	return caseView(e), err
}

// ---- Rules ----

func ruleView(r rule) contract.Rule {
	return contract.Rule{ID: r.ID, Name: r.Name, When: r.Condition, Over: r.Over, Unit: r.Unit, Actions: append([]string{}, r.Actions.V...), Level: r.Level, On: r.Active, Runs: r.Runs, LastAt: r.LastAt}
}

func (s *Service) rules(ctx context.Context, _ contract.Empty) (contract.Rules, error) {
	out := contract.Rules{Rules: []contract.Rule{}}
	var rows []rule
	err := s.db.WithContext(ctx).Order("seq").Find(&rows).Error
	for _, r := range rows {
		out.Rules = append(out.Rules, ruleView(r))
	}
	return out, err
}

var units = map[string]string{"LATE": "minutes", "COLD": "°C", "PAPER": "hours"}

func (s *Service) saveRule(ctx context.Context, in contract.Rule) (contract.Rule, error) {
	unit, ok := units[in.When]
	switch {
	case len(strings.TrimSpace(in.Name)) < 3 || len(in.Name) > 80:
		return in, contract.Wrong("name", "Give the rule a name.")
	case !ok:
		return in, contract.Wrong("when", "When should it run?")
	case in.Over < 0 || in.Over > 10000:
		return in, contract.Wrong("over", "This number does not look right.")
	case !slices.Contains([]string{"ASK", "DRAFT", "AUTO"}, in.Level):
		return in, contract.Wrong("level", "Choose how free the rule is.")
	case len(in.Actions) == 0:
		return in, contract.Wrong("actions", "Choose at least one thing to do.")
	}
	for _, a := range in.Actions {
		if !slices.Contains([]string{"OPEN", "TELL_CUSTOMER", "ASK_DRIVER", "CRITICAL"}, a) {
			return in, contract.Wrong("actions", "This action is not known.")
		}
	}
	r := rule{ID: in.ID}
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if in.ID != "" {
			var err error
			if r, err = platform.First[rule](tx.Where("id = ?", in.ID), "This rule"); err != nil {
				return err
			}
		} else {
			r.ID = bus.NewID()
		}
		r.Name, r.Condition, r.Over, r.Unit, r.Actions, r.Level, r.Active = strings.TrimSpace(in.Name), in.When, in.Over, unit, platform.Of(in.Actions), in.Level, in.On
		if err := tx.Omit("Seq").Save(&r).Error; err != nil {
			return err
		}
		return platform.Note(ctx, tx, "exceptions", "Changed the rule “"+r.Name+"”", "")
	})
	return ruleView(r), err
}

func (s *Service) dropRule(ctx context.Context, in contract.ID) (contract.Done, error) {
	return contract.Done{Message: "The rule is gone."}, s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		r, err := platform.First[rule](tx.Where("id = ?", in.ID), "This rule")
		if err != nil {
			return err
		}
		if err := tx.Delete(&rule{}, "id = ?", in.ID).Error; err != nil {
			return err
		}
		return platform.Note(ctx, tx, "exceptions", "Deleted the rule “"+r.Name+"”", "")
	})
}
