package agents

import (
	"context"
	"fmt"
	"math"
	"slices"
	"strings"
	"time"

	"gorm.io/gorm"

	"waybill/internal/bus"
	"waybill/internal/contract"
	"waybill/internal/platform"
)

// This file is where the agents think: one function for each thing they notice.

func (s *Service) clock(t time.Time) string {
	l := t.In(s.zone)
	if n := time.Now().In(s.zone); l.YearDay() != n.YearDay() {
		return l.Format("Mon 15:04")
	}
	return l.Format("15:04")
}
func (s *Service) window(from, to time.Time) string {
	return s.clock(from) + " to " + to.In(s.zone).Format("15:04")
}
func span(m int) string {
	if m < 60 {
		return fmt.Sprintf("%d min", m)
	}
	return fmt.Sprintf("%d h %02d min", m/60, m%60)
}
func lower(s string) string {
	r := []rune(s)
	if len(r) > 1 && strings.ToUpper(string(r[1])) == string(r[1]) { // A7, ADR
		return s
	}
	return strings.ToLower(string(r[:1])) + string(r[1:])
}

func about(x contract.Shipment) proposal {
	return proposal{Shipment: x.ID, Subject: x.ID, DriverID: x.DriverID, Vehicle: x.VehicleID, Customer: x.Customer, Cold: x.Cold, High: x.Priority == "HIGH"}
}

func (s *Service) caseOf(ctx context.Context, shipment, kind string) string {
	list, err := bus.Ask(ctx, s.bus, contract.ListExceptions, contract.Query{Q: shipment, Kind: kind, Size: 5})
	if err != nil {
		return ""
	}
	for _, e := range list.Exceptions {
		if e.Shipment == shipment {
			return e.ID
		}
	}
	return ""
}

func (s *Service) onLate(ctx context.Context, _ contract.Event, l contract.LateEvent) error {
	x := l.Shipment
	saved := false
	if d := l.Detour; d.Found {
		set, ok, err := s.wants(ctx, "route.detour", x.ID, 40*time.Minute)
		if err != nil {
			return err
		}
		if ok {
			p := s.detour(x, l, d)
			p.Exception = s.caseOf(ctx, x.ID, "LATE")
			if err := s.propose(ctx, set, p); err != nil {
				return err
			}
		}
		saved = d.Inside
	}
	if saved {
		return nil // no need to worry anybody when the detour solves it
	}
	set, ok, err := s.wants(ctx, "customer.late", x.ID, 3*time.Hour)
	if err != nil {
		return err
	}
	if ok {
		d, err := bus.Ask(ctx, s.bus, contract.WriteDraft, contract.AskDraft{Shipment: x.ID, Topic: "LATE", Tone: "PLAIN"})
		if err != nil {
			return err
		}
		p := about(x)
		p.Skill, p.Measure, p.Plan, p.Text = "customer.late", l.Minutes, platform.Of(plan{Shipment: x.ID, Template: d.Template}), d.Text
		p.Ask = cleared(d)
		p.Title = fmt.Sprintf("Tell %s that %s comes %s later", x.Customer, x.ID, span(l.Minutes))
		p.Why = l.Reason + ". The load will miss its window from " + s.window(x.Drop.From, x.Drop.To) + "."
		p.Effect = "Sends this message to " + d.To
		p.Exception = s.caseOf(ctx, x.ID, "LATE")
		p.ExpiresAt = x.ETA
		if err := s.propose(ctx, set, p); err != nil {
			return err
		}
	}
	if set, ok, err = s.wants(ctx, "exception.rebook", x.ID, 6*time.Hour); err != nil || !ok || l.Minutes < set.skills["exception.rebook"].Guard {
		return err
	}
	free, err := bus.Ask(ctx, s.bus, contract.FreeSlots, contract.ID{ID: x.ID})
	if err != nil {
		return err
	}
	for _, slot := range free.Slots {
		if !slot.Fits {
			continue
		}
		p := about(x)
		p.Skill, p.Measure, p.Plan = "exception.rebook", l.Minutes, platform.Of(plan{Shipment: x.ID, From: slot.From.Format(time.RFC3339), To: slot.To.Format(time.RFC3339)})
		p.Title = fmt.Sprintf("Move %s to the window from %s", x.ID, s.window(slot.From, slot.To))
		p.Why = fmt.Sprintf("It arrives %s after its window ends. This is the first free one it can make at %s.", span(l.Minutes), x.Drop.Name)
		p.Effect = "Changes the window and tells the warehouse"
		p.Impact = platform.Of([]contract.Impact{{Label: "Window", Now: s.window(x.Drop.From, x.Drop.To), Next: s.window(slot.From, slot.To), Better: true}, {Label: "Arrival", Now: span(l.Minutes) + " late", Next: "inside the window", Better: true}})
		p.Exception = s.caseOf(ctx, x.ID, "LATE")
		p.ExpiresAt = x.ETA
		return s.propose(ctx, set, p)
	}
	return nil
}

func (s *Service) detour(x contract.Shipment, l contract.LateEvent, d contract.Detour) proposal {
	p := about(x)
	p.Skill, p.Measure, p.Money, p.Urgent, p.ExpiresAt = "route.detour", int(math.Ceil(max(d.ExtraKm, 0))), math.Round(max(d.Fuel, 0)), true, d.Decide
	p.Plan = platform.Of(plan{Shipment: x.ID})
	p.Title = fmt.Sprintf("Send %s over %s", x.ID, d.Via)
	p.Why = d.Reason + "."
	if !strings.Contains(d.Reason, d.JamRef) {
		p.Why = fmt.Sprintf("%s on the %s between %s and %s.", d.Reason, d.JamRef, d.JamFrom, d.JamTo)
	}
	p.Effect = fmt.Sprintf("Arrives %s earlier", span(d.Saves))
	impact := []contract.Impact{}
	if d.NowETA != nil && d.ETA != nil {
		impact = append(impact, contract.Impact{Label: "Arrival", Now: s.clock(*d.NowETA), Next: s.clock(*d.ETA), Better: true})
	}
	now := span(l.Minutes) + " late"
	next := "still late, but " + span(d.Saves) + " less"
	if d.Inside {
		next = "inside the window"
	}
	impact = append(impact, contract.Impact{Label: "Window", Now: now, Next: next, Better: true}, contract.Impact{Label: "Distance", Now: "", Next: fmt.Sprintf("%+.0f km", d.ExtraKm), Better: d.ExtraKm <= 0}, contract.Impact{Label: "Fuel", Now: "", Next: fmt.Sprintf("%+.0f MAD", d.Fuel), Better: d.Fuel <= 0})
	p.Impact = platform.Of(impact)
	return p
}

func (s *Service) onDelivered(ctx context.Context, e contract.Event, x contract.Shipment) error {
	if err := s.gone(ctx, "The load is delivered.", "shipment = ?", x.ID); err != nil || !x.OnTime {
		return err
	}
	set, ok, err := s.wants(ctx, "exception.close", x.ID, time.Hour)
	if err != nil || !ok {
		return err
	}
	id := s.caseOf(ctx, x.ID, "LATE")
	if id == "" {
		return nil
	}
	p := about(x)
	p.Skill, p.Exception, p.Plan, p.Cold, p.High = "exception.close", id, platform.Of(plan{Case: id}), false, false
	p.Title = fmt.Sprintf("Close %s, %s arrived inside its window", id, x.ID)
	p.Why, p.Effect = "The delivery is confirmed and nothing else is open.", "Closes the case"
	return s.propose(ctx, set, p)
}

func (s *Service) onPaper(ctx context.Context, _ contract.Event, w contract.PaperEvent) error {
	set, ok, err := s.wants(ctx, "customer.papers", w.Paper.Shipment, 24*time.Hour)
	if err != nil || !ok {
		return err
	}
	return s.propose(ctx, set, proposal{Skill: "customer.papers", Subject: w.Paper.Shipment, Shipment: w.Paper.Shipment, Customer: w.Paper.Customer, Plan: platform.Of(plan{Paper: w.Paper.ID}),
		Title: fmt.Sprintf("Ask %s for the signed note of %s", w.Paper.Driver, w.Paper.Shipment), Why: fmt.Sprintf("The paper is missing for %d hours. An invoice over %s MAD waits for it.", w.Hours, platform.Thousands(int(w.Paper.Holds))), Effect: "Sends the driver a message"})
}

func (s *Service) onMessage(ctx context.Context, _ contract.Event, m contract.MessageEvent) error {
	t := m.Thread
	if t.Kind != "CUSTOMER" || t.Topic != "ETA" || t.Shipment == "" || !t.Waiting {
		return nil // everything else is for a person; the inbox has a draft ready
	}
	set, ok, err := s.wants(ctx, "customer.answer", m.Message.ID, time.Hour)
	if err != nil || !ok {
		return err
	}
	d, err := bus.Ask(ctx, s.bus, contract.WriteDraft, contract.AskDraft{Thread: t.ID, Tone: "PLAIN"})
	if err != nil {
		return err
	}
	var before int64
	if err := s.db.WithContext(ctx).Model(&proposal{}).Where("skill = 'customer.answer' AND thread = ? AND state = 'AUTO'", t.ID).Count(&before).Error; err != nil {
		return err
	}
	p := proposal{Skill: "customer.answer", Subject: m.Message.ID, Thread: t.ID, Shipment: t.Shipment, Customer: t.Company, Text: d.Text, Measure: int(before) + 1, Urgent: true, Ask: cleared(d), Plan: platform.Of(plan{Shipment: t.Shipment, Template: d.Template}),
		Title: fmt.Sprintf("Answer %s where %s is", t.Name, t.Shipment), Why: "They asked: “" + short(m.Message.Text, 110) + "”", Effect: "Sends this answer"}
	return s.propose(ctx, quietless(set), p)
}

// cleared says why a person has to read a text first. Every template has a switch for that.
func cleared(d contract.Draft) string {
	if d.Auto {
		return ""
	}
	return "The template for this text is set to be read by a person first."
}

// quietless: somebody asked, so an answer at night is fine.
func quietless(set settings) settings {
	r := make(map[string]railRow, len(set.rails))
	for k, v := range set.rails {
		r[k] = v
	}
	q := r["quiet"]
	q.Active = false
	r["quiet"] = q
	set.rails = r
	return set
}

func short(t string, n int) string {
	r := []rune(strings.TrimSpace(t))
	if len(r) <= n {
		return string(r)
	}
	return strings.TrimSpace(string(r[:n])) + "…"
}

var serviceOf = map[string]string{"Brake pads": "BRAKES", "Tyres": "TYRES", "Regular service": "SERVICE"}

func (s *Service) onWorn(ctx context.Context, _ contract.Event, w contract.WornEvent) error {
	v, f := w.Vehicle, w.Forecast
	kind := serviceOf[f.Part]
	set, ok, err := s.wants(ctx, "fleet.service", v.ID+" "+kind, 5*24*time.Hour)
	if err != nil || !ok || kind == "" {
		return err
	}
	in := min(max(f.Days-2, 1), 6) // a little before the limit, and never in the middle of today
	day := time.Now().In(s.zone).AddDate(0, 0, in)
	if day.Weekday() == time.Sunday {
		day = day.AddDate(0, 0, 1)
	}
	at := time.Date(day.Year(), day.Month(), day.Day(), 8, 0, 0, 0, s.zone)
	p := proposal{Skill: "fleet.service", Subject: v.ID + " " + kind, Vehicle: v.ID, DriverID: v.DriverID, Measure: f.Days, Money: f.Cost, Plan: platform.Of(plan{Kind: kind, Day: at.Format("2006-01-02"), Time: "08:00"}),
		Title:  fmt.Sprintf("Plan %s for %s on %s", map[string]string{"BRAKES": "new brake pads", "TYRES": "new tyres", "SERVICE": "the regular service"}[kind], v.ID, at.Format("Monday")),
		Why:    fmt.Sprintf("%s: %d%% used. At %s km a month the limit comes in about %s.", f.Part, f.Worn, platform.Thousands(int(v.KmMonth)), days(f.Days)),
		Effect: fmt.Sprintf("Books the workshop for 8:00, about %s MAD", platform.Thousands(int(f.Cost)))}
	if kind == "SERVICE" {
		p.Why = fmt.Sprintf("%s km are left until the regular service, about %s.", platform.Thousands(max(f.Km, 0)), days(f.Days))
	}
	expires := at
	p.ExpiresAt = &expires
	return s.propose(ctx, set, p)
}

func days(n int) string {
	if n <= 0 {
		return "today"
	}
	if n == 1 {
		return "a day"
	}
	return fmt.Sprintf("%d days", n)
}

// lookForLoads: every open load gets the driver who fits best, but only a few ideas at a time.
func (s *Service) lookForLoads(ctx context.Context) error {
	var waiting int64
	if err := s.db.WithContext(ctx).Model(&proposal{}).Where("skill = 'dispatch.assign' AND state = 'WAITING'").Count(&waiting).Error; err != nil || waiting >= 6 {
		return err
	}
	open, err := bus.Ask(ctx, s.bus, contract.ListShipments, contract.Query{State: "OPEN", Size: 50})
	if err != nil {
		return err
	}
	slices.SortFunc(open.Shipments, func(a, b contract.Shipment) int { return a.LeavesAt.Compare(b.LeavesAt) })
	var busy []string
	if err := s.db.WithContext(ctx).Model(&proposal{}).Where("skill = 'dispatch.assign' AND state = 'WAITING'").Pluck("driver_id", &busy).Error; err != nil {
		return err
	}
	for _, x := range open.Shipments {
		if waiting >= 6 {
			return nil
		}
		set, ok, err := s.wants(ctx, "dispatch.assign", x.ID, 45*time.Minute)
		if err != nil {
			return err
		}
		if !ok {
			continue
		}
		c, err := bus.Ask(ctx, s.bus, contract.GetCandidates, contract.ID{ID: x.ID})
		if err != nil {
			return err
		}
		i := slices.IndexFunc(c.Candidates, func(c contract.Candidate) bool { return c.Fits && !slices.Contains(busy, c.DriverID) })
		if i < 0 {
			continue
		}
		best := c.Candidates[i]
		busy = append(busy, best.DriverID)
		p := about(x)
		p.Skill, p.DriverID, p.Vehicle, p.Measure, p.Score, p.Plan = "dispatch.assign", best.DriverID, best.Vehicle, best.Score, best.Score, platform.Of(plan{Shipment: x.ID, Driver: best.DriverID})
		p.Money = math.Round(best.AwayKm * 3.6) // empty kilometres to the pickup, in fuel
		p.Title = fmt.Sprintf("Give %s to %s", x.ID, best.Driver)
		p.Why = strings.Join(best.Why, ". ")
		if p.Why != "" {
			p.Why += "."
		}
		p.Effect = fmt.Sprintf("%s to %s, leaves at %s", x.Pickup.City, x.Drop.City, s.clock(x.LeavesAt))
		p.Impact = platform.Of([]contract.Impact{{Label: "Way to the pickup", Next: fmt.Sprintf("%.0f km", best.AwayKm), Better: best.AwayKm < 60}, {Label: "Hours left today", Next: fmt.Sprintf("%.1f h", best.HoursLeft), Better: true}, {Label: "On time", Next: fmt.Sprintf("%.0f%%", best.OnTime*100), Better: best.OnTime >= 0.9}})
		until := x.LeavesAt
		p.ExpiresAt = &until
		if err := s.propose(ctx, set, p); err != nil {
			return err
		}
		waiting++
	}
	return nil
}

func (s *Service) lookAtLanes(ctx context.Context) error {
	a, err := bus.Ask(ctx, s.bus, contract.GetAnalytics, contract.Query{Days: 30})
	if err != nil {
		return err
	}
	set, err := s.settings(ctx)
	if err != nil {
		return err
	}
	low := float64(set.skills["analyst.lane"].Guard) / 100
	worst := contract.Lane{OnTime: 2}
	for _, l := range a.Lanes {
		if l.Count >= 12 && l.OnTime < low && l.OnTime < worst.OnTime {
			worst = l
		}
	}
	if worst.OnTime > 1 {
		return nil
	}
	_, ok, err := s.wants(ctx, "analyst.lane", worst.From+" "+worst.To, 7*24*time.Hour)
	if err != nil || !ok {
		return err
	}
	return s.propose(ctx, set, proposal{Skill: "analyst.lane", Subject: worst.From + " " + worst.To, Measure: int(worst.OnTime * 100), Title: fmt.Sprintf("Look at the lane from %s to %s", worst.From, worst.To),
		Why:    fmt.Sprintf("%d loads in 30 days, and only %.0f%% arrived in time. The whole company is at %.0f%%.", worst.Count, worst.OnTime*100, a.OnTimeAll*100),
		Effect: "Leaving half an hour earlier would be the first thing to try"})
}

func plural(n int, one, many string) string {
	if n == 1 {
		return "1 " + one
	}
	return fmt.Sprintf("%d %s", n, many)
}

// mixed takes the first question of each agent, then the rest in their order. On a day full of
// jams the Route Agent alone would fill the brief.
func mixed(all []contract.Proposal, n int) []contract.Proposal {
	first, rest, seen := []contract.Proposal{}, []contract.Proposal{}, map[string]bool{}
	for _, p := range all {
		if seen[p.Agent] {
			rest = append(rest, p)
			continue
		}
		seen[p.Agent] = true
		first = append(first, p)
	}
	out := append(first, rest...)
	return out[:min(n, len(out))]
}

// brief puts the state of the company into a few sentences. The sentences are templates, the numbers are live.
func (s *Service) brief(ctx context.Context) (contract.Brief, error) {
	out := contract.Brief{At: time.Now().UTC(), Points: []contract.Fact{}, Asks: []contract.Proposal{}, Auto: []contract.Proposal{}}
	p, err := bus.Ask(ctx, s.bus, contract.GetPulse, contract.Empty{})
	if err != nil {
		return out, err
	}
	asks, err := s.proposals(ctx, contract.Query{State: "WAITING", Size: 100})
	if err != nil {
		return out, err
	}
	auto, err := s.proposals(ctx, contract.Query{State: "AUTO", Size: 6})
	if err != nil {
		return out, err
	}
	out.Asks, out.Auto = mixed(asks.Proposals, 6), auto.Proposals
	lines := []string{}
	if p.Moving == 0 {
		lines = append(lines, "No truck is on the road right now.")
	} else {
		good := p.Moving - p.Late - p.Risk
		line := plural(p.Moving, "truck is", "trucks are") + " on the road, "
		switch {
		case good == p.Moving:
			line += "and all of them will arrive in time."
		case p.Late > 0 && p.Risk > 0:
			line += fmt.Sprintf("%d in time, %d late and %d close to the end of their window.", good, p.Late, p.Risk)
		case p.Late > 0:
			line += fmt.Sprintf("%d in time and %d late.", good, p.Late)
		default:
			line += fmt.Sprintf("%d in time and %d close to the end of their window.", good, p.Risk)
		}
		lines = append(lines, line)
	}
	if p.Open > 0 {
		lines = append(lines, plural(p.Open, "load still needs", "loads still need")+" a driver.")
	}
	if n := asks.Total; n > 0 {
		lines = append(lines, "The agents wait for your answer on "+plural(n, "thing.", "things."))
	}
	out.Text = strings.Join(lines, " ")
	diff := p.OnTimeWeek - p.OnTimeBefore
	tone := "good"
	if diff < 0 {
		tone = "warn"
	}
	out.Points = append(out.Points, contract.Fact{Label: "On time this week", Value: fmt.Sprintf("%.1f%%", p.OnTimeWeek*100), Tone: tone})
	if len(p.Causes) > 0 {
		out.Points = append(out.Points, contract.Fact{Label: "Main reason for delays", Value: p.Causes[0].Key})
	}
	out.Points = append(out.Points, contract.Fact{Label: "Delivered today", Value: fmt.Sprint(p.DeliveredToday)}, contract.Fact{Label: "Cold loads on the way", Value: fmt.Sprint(p.Cold)})
	return out, nil
}

func (s *Service) settle(tx *gorm.DB) error { // settings for a new database, and for skills that came with an update
	for _, a := range team {
		if err := tx.Exec("INSERT INTO agents (key) VALUES (?) ON CONFLICT DO NOTHING", a.Key).Error; err != nil {
			return err
		}
	}
	for _, k := range skills {
		if err := tx.Exec("INSERT INTO skills (key, level, guard) VALUES (?, ?, ?) ON CONFLICT DO NOTHING", k.Key, k.Level, k.Guard).Error; err != nil {
			return err
		}
	}
	for _, r := range rails {
		if err := tx.Exec("INSERT INTO rails (key, value) VALUES (?, ?) ON CONFLICT DO NOTHING", r.Key, r.Value).Error; err != nil {
			return err
		}
	}
	return nil
}
