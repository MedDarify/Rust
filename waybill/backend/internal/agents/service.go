// Package agents holds the six agents: what they may do, what they propose,
// and what became of it.
package agents

import (
	"context"
	"embed"
	"errors"
	"fmt"
	"io/fs"
	"log/slog"
	"math"
	"slices"
	"strings"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"waybill/internal/bus"
	"waybill/internal/contract"
	"waybill/internal/core/autonomy"
	"waybill/internal/platform"
)

//go:embed migrations/*.sql
var files embed.FS

func Migrations() fs.FS { f, _ := fs.Sub(files, "migrations"); return f }

type agentRow struct {
	Key    string `gorm:"primaryKey"`
	Active bool
}
type skillRow struct {
	Key   string `gorm:"primaryKey"`
	Level string
	Guard int
}
type railRow struct {
	Key    string `gorm:"primaryKey"`
	Active bool
	Value  int
}
type pauseRow struct {
	Paused bool
	ByWhom string
}

// plan is what happens on a yes. It is stored, so the yes does exactly what was shown.
type plan struct {
	Shipment string `json:"shipment,omitempty"`
	Driver   string `json:"driver,omitempty"`
	Case     string `json:"case,omitempty"`
	Paper    string `json:"paper,omitempty"`
	Kind     string `json:"kind,omitempty"`
	Day      string `json:"day,omitempty"`
	Time     string `json:"time,omitempty"`
	From     string `json:"from,omitempty"`
	To       string `json:"to,omitempty"`
	Template string `json:"template,omitempty"`
}
type proposal struct {
	ID                                                       string `gorm:"primaryKey;default:(-)"`
	Agent, Skill, Subject, Title, Why, Effect                string
	Impact                                                   platform.JSON[[]contract.Impact]
	Plan                                                     platform.JSON[plan]
	Shipment, DriverID, Exception, Thread, Vehicle, Customer string
	Text, Held, State                                        string
	Urgent                                                   bool
	Measure, Minutes                                         int
	Money                                                    float64
	Cold, High                                               bool
	Score                                                    int
	CreatedAt                                                time.Time
	ExpiresAt, DecidedAt                                     *time.Time
	DecidedBy, Reason                                        string
	Ask                                                      string `gorm:"-"` // a reason to ask a person whatever the level says
}

func (agentRow) TableName() string { return "agents" }
func (skillRow) TableName() string { return "skills" }
func (railRow) TableName() string  { return "rails" }
func (pauseRow) TableName() string { return "pause" }
func (proposal) TableName() string { return "proposals" }

type Service struct {
	db     *gorm.DB
	bus    *bus.Bus
	zone   *time.Location
	sample bool
}

func New(db *gorm.DB, b *bus.Bus, sample bool) *Service {
	return &Service{db: db, bus: b, zone: platform.Zone(), sample: sample}
}

func (s *Service) Register() {
	b := s.bus
	bus.Handle(b, contract.GetOverview, func(ctx context.Context, _ contract.Empty) (contract.Overview, error) { return s.overview(ctx) })
	bus.Handle(b, contract.GetAgent, s.agent)
	bus.Handle(b, contract.ListProposals, s.proposals)
	bus.Handle(b, contract.Decide, s.decide)
	bus.Handle(b, contract.ChangeLevel, s.level)
	bus.Handle(b, contract.TryLevel, s.try)
	bus.Handle(b, contract.SwitchAgent, s.turn)
	bus.Handle(b, contract.PauseAgents, s.pause)
	bus.Handle(b, contract.SaveGuardrail, s.saveRail)
	bus.Handle(b, contract.GetBrief, func(ctx context.Context, _ contract.Empty) (contract.Brief, error) { return s.brief(ctx) })

	bus.On(b, contract.ShipmentLate, s.onLate)
	bus.On(b, contract.ShipmentSafe, func(ctx context.Context, _ contract.Event, x contract.Shipment) error {
		return s.gone(ctx, "The truck is back inside its window.", "shipment = ? AND skill <> 'dispatch.assign'", x.ID)
	})
	bus.On(b, contract.ShipmentRerouted, func(ctx context.Context, _ contract.Event, x contract.Shipment) error {
		return s.gone(ctx, "The truck already took another way.", "shipment = ? AND skill = 'route.detour'", x.ID)
	})
	bus.On(b, contract.ShipmentRebooked, func(ctx context.Context, _ contract.Event, x contract.Shipment) error {
		return s.gone(ctx, "There is a new delivery window.", "shipment = ? AND skill <> 'dispatch.assign'", x.ID)
	})
	bus.On(b, contract.ShipmentAssigned, func(ctx context.Context, _ contract.Event, x contract.Shipment) error {
		return s.gone(ctx, "The load has a driver now.", "shipment = ? AND skill = 'dispatch.assign'", x.ID)
	})
	bus.On(b, contract.ShipmentDelivered, s.onDelivered)
	bus.On(b, contract.PaperMissing, s.onPaper)
	bus.On(b, contract.MessageCame, s.onMessage)
	bus.On(b, contract.MessageSent, func(ctx context.Context, _ contract.Event, m contract.MessageEvent) error {
		if m.Thread.Kind != "CUSTOMER" || m.Thread.Shipment == "" {
			return nil
		}
		return s.gone(ctx, "Somebody already wrote to them.", "shipment = ? AND skill IN ('customer.late', 'customer.answer')", m.Thread.Shipment)
	})
	bus.On(b, contract.VehicleWorn, s.onWorn)
	bus.On(b, contract.ExceptionOpened, func(ctx context.Context, _ contract.Event, x contract.Exception) error {
		if x.Shipment == "" {
			return nil
		}
		return s.db.WithContext(ctx).Model(&proposal{}).Where("shipment = ? AND exception = '' AND created_at > now() - interval '1 hour' AND skill <> 'dispatch.assign'", x.Shipment).Update("exception", x.ID).Error
	})
}

func (s *Service) Start(ctx context.Context) {
	go func() {
		for ctx.Err() == nil {
			err := s.seed(ctx)
			if err == nil {
				break
			}
			slog.Info("the agents wait for freight", "reason", err.Error())
			time.Sleep(3 * time.Second)
		}
		platform.Leader(ctx, s.db, 4105, 20*time.Second, s.tick)
	}()
}

// tick does what no event asks for: it looks for loads without a driver, and lets old ideas go.
func (s *Service) tick(ctx context.Context) error {
	db := s.db.WithContext(ctx)
	if err := s.gone(ctx, "It is too late for this now.", "expires_at < now()"); err != nil {
		return err
	}
	if err := db.Exec("DELETE FROM seen WHERE at < now() - interval '2 days'").Error; err != nil {
		return err
	}
	if err := s.lookForLoads(ctx); err != nil {
		return err
	}
	return s.lookAtLanes(ctx)
}

func view(p proposal) contract.Proposal {
	return contract.Proposal{ID: p.ID, Agent: p.Agent, Capability: p.Skill, Title: p.Title, Why: p.Why, Effect: p.Effect, Impact: append([]contract.Impact{}, p.Impact.V...), Shipment: p.Shipment, DriverID: p.DriverID, Exception: p.Exception, Thread: p.Thread, Vehicle: p.Vehicle, Customer: p.Customer,
		Text: p.Text, Held: p.Held, State: p.State, Urgent: p.Urgent, Minutes: p.Minutes, Money: p.Money, Score: p.Score, CreatedAt: p.CreatedAt, ExpiresAt: p.ExpiresAt, DecidedAt: p.DecidedAt, DecidedBy: p.DecidedBy, Reason: p.Reason}
}

type settings struct {
	active map[string]bool
	skills map[string]skillRow
	rails  map[string]railRow
	pause  pauseRow
}

func (s *Service) settings(ctx context.Context) (settings, error) {
	out := settings{active: map[string]bool{}, skills: map[string]skillRow{}, rails: map[string]railRow{}}
	db := s.db.WithContext(ctx)
	var a []agentRow
	var k []skillRow
	var r []railRow
	if err := errors.Join(db.Find(&a).Error, db.Find(&k).Error, db.Find(&r).Error, db.Take(&out.pause).Error); err != nil {
		return out, err
	}
	for _, x := range a {
		out.active[x.Key] = x.Active
	}
	for _, x := range k {
		out.skills[x.Key] = x
	}
	for _, x := range r {
		out.rails[x.Key] = x
	}
	return out, nil
}

func (o settings) limits() autonomy.Rails {
	v := func(key string) int {
		if r := o.rails[key]; r.Active {
			return r.Value
		}
		return 0
	}
	return autonomy.Rails{Money: v("money"), Quiet: v("quiet"), Hourly: v("hourly"), Cold: o.rails["cold"].Active, High: o.rails["high"].Active}
}

// wants says if an agent should think about this at all.
func (s *Service) wants(ctx context.Context, skill, subject string, again time.Duration) (settings, bool, error) {
	set, err := s.settings(ctx)
	if err != nil {
		return set, false, err
	}
	k := skillOf(skill)
	if !set.active[k.Agent] || set.skills[skill].Level == contract.Observe {
		return set, false, nil
	}
	var n int64
	err = s.db.WithContext(ctx).Model(&proposal{}).Where("skill = ? AND subject = ? AND (state = 'WAITING' OR created_at > ?)", skill, subject, time.Now().Add(-again)).Count(&n).Error
	return set, n == 0, err
}

// propose stores an idea. When the agent may act alone, it does.
func (s *Service) propose(ctx context.Context, set settings, p proposal) error {
	k := skillOf(p.Skill)
	p.Agent, p.Minutes, p.CreatedAt = k.Agent, k.Minutes, time.Now().UTC()
	if p.Impact.V == nil {
		p.Impact = platform.Of([]contract.Impact{})
	}
	var last int64
	db := s.db.WithContext(ctx)
	if err := db.Model(&proposal{}).Where("state = 'AUTO' AND created_at > now() - interval '1 hour'").Count(&last).Error; err != nil {
		return err
	}
	row := set.skills[p.Skill]
	yes, why := autonomy.Alone(autonomy.Skill{Level: row.Level, Guard: row.Guard, AtLeast: k.AtLeast},
		autonomy.Case{Measure: p.Measure, Money: p.Money, Cold: p.Cold, High: p.High, Writes: k.Writes, Hour: time.Now().In(s.zone).Hour(), LastHour: int(last), Paused: set.pause.Paused}, set.limits())
	if yes && p.Ask != "" {
		yes, why = false, p.Ask
	}
	who := contract.Who{Name: agentName(k.Agent), Role: "AGENT", Agent: true}
	ctx = bus.As(ctx, who)
	p.State, p.Held = "WAITING", why
	if yes {
		now := time.Now().UTC()
		p.State, p.Held, p.DecidedAt, p.DecidedBy = "AUTO", "", &now, who.Name
		if err := s.act(ctx, p); err != nil {
			var f *contract.Fault
			if !errors.As(err, &f) || f.Code >= 500 {
				return err // the event comes again
			}
			p.State, p.Reason = "FAILED", f.Message
		}
	}
	return s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		res := tx.Clauses(clause.OnConflict{DoNothing: true}).Create(&p)
		if res.Error != nil || res.RowsAffected == 0 {
			return res.Error
		}
		name := contract.ProposalMade
		if yes {
			name = contract.ProposalDecided
			if p.State == "AUTO" {
				if err := platform.Note(ctx, tx, "agents", p.Title, target(p)); err != nil {
					return err
				}
			}
		}
		return platform.Emit(ctx, tx, name, view(p))
	})
}

func target(p proposal) string {
	for _, t := range []string{p.Shipment, p.Vehicle, p.Exception, p.Thread} {
		if t != "" {
			return t
		}
	}
	return p.ID
}

// act does the work, with the same calls a person uses.
func (s *Service) act(ctx context.Context, p proposal) (err error) {
	x, b := p.Plan.V, s.bus
	switch p.Skill {
	case "route.detour":
		_, err = bus.Ask(ctx, b, contract.TakeDetour, contract.Reroute{ID: x.Shipment})
	case "dispatch.assign":
		_, err = bus.Ask(ctx, b, contract.AssignDriver, contract.Assign{ID: x.Shipment, DriverID: x.Driver})
	case "exception.rebook":
		from, e1 := time.Parse(time.RFC3339, x.From)
		to, e2 := time.Parse(time.RFC3339, x.To)
		if err = errors.Join(e1, e2); err == nil {
			_, err = bus.Ask(ctx, b, contract.RebookDrop, contract.Rebook{ID: x.Shipment, From: from, To: to, Reason: "The load could not make its first window"})
		}
	case "exception.close":
		_, err = bus.Ask(ctx, b, contract.ResolveCase, contract.Resolve{ID: x.Case, Outcome: "Delivered inside its window", Note: "Closed after the delivery was confirmed."})
	case "customer.late":
		var f contract.ShipmentFile
		if f, err = bus.Ask(ctx, b, contract.GetShipment, contract.ID{ID: x.Shipment}); err == nil {
			_, err = bus.Ask(ctx, b, contract.SendMessage, contract.NewMessage{Kind: "CUSTOMER", CustomerID: f.Shipment.CustomerID, Name: contact(f), Company: f.Shipment.Customer, Shipment: x.Shipment, Subject: x.Shipment + " is running late", Text: p.Text, Drafted: true, Template: x.Template})
		}
	case "customer.answer":
		_, err = bus.Ask(ctx, b, contract.SendMessage, contract.NewMessage{Thread: p.Thread, Text: p.Text, Drafted: true, Template: x.Template})
	case "customer.papers":
		_, err = bus.Ask(ctx, b, contract.AskForPapers, contract.AskPapers{IDs: []string{x.Paper}})
	case "fleet.service":
		_, err = bus.Ask(ctx, b, contract.PlanService, contract.NewService{ID: p.Vehicle, Kind: x.Kind, Day: x.Day, Time: x.Time})
	}
	return err
}

func contact(f contract.ShipmentFile) string {
	if len(f.Contacts) > 0 {
		return f.Contacts[0].Name
	}
	return f.Shipment.Customer
}

// gone closes ideas that make no sense any more.
func (s *Service) gone(ctx context.Context, reason, where string, args ...any) error {
	return s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var rows []proposal
		if err := tx.Raw("UPDATE proposals SET state = 'GONE', decided_at = now(), reason = ? WHERE state = 'WAITING' AND "+where+" RETURNING *", append([]any{reason}, args...)...).Scan(&rows).Error; err != nil {
			return err
		}
		for _, p := range rows {
			if err := platform.Emit(ctx, tx, contract.ProposalDecided, view(p)); err != nil {
				return err
			}
		}
		return nil
	})
}

func (s *Service) decide(ctx context.Context, in contract.Decision) (contract.Proposal, error) {
	var p proposal
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var err error
		if p, err = platform.First[proposal](tx.Clauses(clause.Locking{Strength: "UPDATE"}).Where("id = ?", strings.ToUpper(in.ID)), "This proposal"); err != nil {
			return err
		}
		if p.State != "WAITING" {
			if p.State == "GONE" {
				return contract.Conflict(p.Reason)
			}
			return contract.Conflict("This was already decided by " + p.DecidedBy + ".")
		}
		now := time.Now().UTC()
		p.DecidedAt, p.DecidedBy, p.Reason, p.State = &now, bus.WhoIs(ctx).Name, strings.TrimSpace(in.Reason), "DISMISSED"
		verb := "Dismissed: "
		if in.Yes {
			p.State, verb = "APPROVED", "Approved: "
			if t := strings.TrimSpace(in.Text); t != "" && p.Text != "" {
				p.Text = t
			}
			if err := s.act(ctx, p); err != nil {
				var f *contract.Fault
				if !errors.As(err, &f) || f.Code >= 500 {
					return err
				}
				p.State, p.Reason = "FAILED", f.Message
			}
		}
		if err := tx.Save(&p).Error; err != nil {
			return err
		}
		if p.State != "FAILED" {
			if err := platform.Note(ctx, tx, "agents", verb+p.Title, target(p)); err != nil {
				return err
			}
		}
		return platform.Emit(ctx, tx, contract.ProposalDecided, view(p))
	})
	return view(p), err
}

// ---- Settings ----

func (s *Service) level(ctx context.Context, in contract.SetLevel) (contract.Capability, error) {
	var none contract.Capability
	k := skillOf(in.Key)
	order := []string{contract.Observe, contract.Recommend, contract.Drafting, contract.Approve, contract.Auto}
	i := slices.Index(order, in.Level)
	switch {
	case k == nil:
		return none, contract.Missing("This task")
	case k.Key == "route.watch":
		return none, contract.Denied("Watching the trucks is always on.")
	case i < 0:
		return none, contract.Wrong("level", "Choose a level.")
	case i > slices.Index(order, k.Most):
		return none, contract.Denied("This task never runs without a person. That is on purpose.")
	case in.Guard < 0 || in.Guard > 1000:
		return none, contract.Wrong("guard", "This limit does not look right.")
	}
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&skillRow{}).Where("key = ?", in.Key).Updates(map[string]any{"level": in.Level, "guard": in.Guard}).Error; err != nil {
			return err
		}
		if err := platform.Note(ctx, tx, "agents", fmt.Sprintf("Set “%s” to %s", k.Name, words[in.Level]), k.Agent); err != nil {
			return err
		}
		return platform.Emit(ctx, tx, contract.AgentsChanged, in)
	})
	if err != nil {
		return none, err
	}
	set, err := s.settings(ctx)
	return s.capability(set, *k, nil), err
}

var words = map[string]string{contract.Observe: "only watch", contract.Recommend: "recommend", contract.Drafting: "prepare a draft", contract.Approve: "ask first", contract.Auto: "act alone inside its limit"}

func (s *Service) capability(set settings, k skillInfo, week map[string]int) contract.Capability {
	row := set.skills[k.Key]
	return contract.Capability{Key: k.Key, Agent: k.Agent, Name: k.Name, Note: k.Note, Level: row.Level, Most: k.Most, Guard: row.Guard, Unit: k.Unit, Limit: k.Limit, Week: week[k.Key]}
}

func (s *Service) turn(ctx context.Context, in contract.Switch) (contract.Overview, error) {
	name := agentName(in.Key)
	if name == "Agent" {
		return contract.Overview{}, contract.Missing("This agent")
	}
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&agentRow{}).Where("key = ?", in.Key).Update("active", in.On).Error; err != nil {
			return err
		}
		if err := platform.Note(ctx, tx, "agents", "Switched the "+name+map[bool]string{true: " on", false: " off"}[in.On], in.Key); err != nil {
			return err
		}
		return platform.Emit(ctx, tx, contract.AgentsChanged, in)
	})
	if err == nil && !in.On {
		err = s.gone(ctx, "The agent was switched off.", "agent = ?", in.Key)
	}
	if err != nil {
		return contract.Overview{}, err
	}
	return s.overview(ctx)
}

func (s *Service) pause(ctx context.Context, in contract.Switch) (contract.Overview, error) {
	who := bus.WhoIs(ctx).Name
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Exec("UPDATE pause SET paused = ?, by_whom = ?", in.On, who).Error; err != nil {
			return err
		}
		if err := platform.Note(ctx, tx, "agents", map[bool]string{true: "Paused all agents", false: "Started all agents again"}[in.On], ""); err != nil {
			return err
		}
		return platform.Emit(ctx, tx, contract.AgentsChanged, in)
	})
	if err != nil {
		return contract.Overview{}, err
	}
	return s.overview(ctx)
}

func (s *Service) saveRail(ctx context.Context, in contract.Guardrail) (contract.Guardrail, error) {
	i := slices.IndexFunc(rails, func(r railInfo) bool { return r.Key == in.Key })
	if i < 0 {
		return in, contract.Missing("This limit")
	}
	r := rails[i]
	if r.Fixed {
		return in, contract.Denied("Rest rules can not be switched off.")
	}
	if in.Value < 0 || in.Value > 100000 || r.Key == "quiet" && (in.Value < 12 || in.Value > 23) {
		return in, contract.Wrong("value", "This limit does not look right.")
	}
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&railRow{}).Where("key = ?", in.Key).Updates(map[string]any{"active": in.On, "value": in.Value}).Error; err != nil {
			return err
		}
		if err := platform.Note(ctx, tx, "agents", "Changed the limit “"+r.Name+"”", ""); err != nil {
			return err
		}
		return platform.Emit(ctx, tx, contract.AgentsChanged, in)
	})
	return contract.Guardrail{Key: r.Key, Name: r.Name, Note: r.Note, On: in.On, Value: in.Value, Unit: r.Unit}, err
}

// ---- Looking at the agents ----

func (s *Service) proposals(ctx context.Context, q contract.Query) (contract.Proposals, error) {
	out := contract.Proposals{Proposals: []contract.Proposal{}, Tallies: []contract.Tally{}}
	base := func() *gorm.DB {
		db := s.db.WithContext(ctx).Model(&proposal{})
		if t := strings.TrimSpace(q.Q); t != "" {
			if strings.HasPrefix(t, "=") { // exactly this thing
				return db.Where("shipment = ? OR exception = ? OR vehicle = ? OR thread = ? OR id = ?", t[1:], t[1:], t[1:], t[1:], t[1:])
			}
			t = "%" + strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(t) + "%"
			db = db.Where("title ILIKE ? OR shipment ILIKE ? OR customer ILIKE ?", t, t, t)
		}
		if q.Kind != "" {
			db = db.Where("agent = ?", q.Kind)
		}
		if q.Days > 0 {
			db = db.Where("created_at > ?", time.Now().AddDate(0, 0, -q.Days))
		}
		return db
	}
	if err := base().Select("state AS key, count(*) AS count").Group("state").Scan(&out.Tallies).Error; err != nil {
		return out, err
	}
	db, order := base(), "created_at DESC"
	switch q.State {
	case "", "WAITING":
		db, order = db.Where("state = 'WAITING'"), "urgent DESC, expires_at NULLS LAST, created_at"
	case "ALL":
	case "DONE":
		db = db.Where("state IN ('AUTO','APPROVED','DISMISSED','FAILED')")
	default:
		db = db.Where("state = ?", q.State)
	}
	var total int64
	if err := db.Session(&gorm.Session{}).Count(&total).Error; err != nil {
		return out, err
	}
	out.Total = int(total)
	size := q.Size
	if size <= 0 || size > 200 {
		size = 30
	}
	var rows []proposal
	err := db.Order(order).Order("id DESC").Limit(size).Offset(max(q.Page-1, 0) * size).Find(&rows).Error
	for _, p := range rows {
		out.Proposals = append(out.Proposals, view(p))
	}
	return out, err
}

type tallyRow struct {
	Agent, Skill                     string
	Auto, Approved, Dismissed, Today int
	Waiting, Minutes                 int
	LastAt                           *time.Time
}

func (s *Service) tally(ctx context.Context) ([]tallyRow, error) {
	var rows []tallyRow
	t := time.Now().In(s.zone)
	midnight := time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, s.zone)
	err := s.db.WithContext(ctx).Raw(`SELECT agent, skill, count(*) FILTER (WHERE state = 'AUTO') AS auto, count(*) FILTER (WHERE state = 'APPROVED') AS approved, count(*) FILTER (WHERE state = 'DISMISSED') AS dismissed,
			count(*) FILTER (WHERE created_at >= ? AND state <> 'GONE') AS today, count(*) FILTER (WHERE state = 'WAITING') AS waiting, coalesce(sum(minutes) FILTER (WHERE state IN ('AUTO','APPROVED')), 0) AS minutes, max(created_at) AS last_at
		FROM proposals WHERE created_at > now() - interval '7 days' OR state = 'WAITING' GROUP BY agent, skill`, midnight).Scan(&rows).Error
	return rows, err
}

func share(part, all int) float64 {
	if all == 0 {
		return 0
	}
	return math.Round(float64(part)/float64(all)*1000) / 10
}

func (s *Service) crew(ctx context.Context, set settings, rows []tallyRow) ([]contract.Agent, error) {
	var last []proposal
	if err := s.db.WithContext(ctx).Raw(`SELECT DISTINCT ON (agent) * FROM proposals WHERE state <> 'GONE' ORDER BY agent, created_at DESC`).Scan(&last).Error; err != nil {
		return nil, err
	}
	out := []contract.Agent{}
	for _, a := range team {
		x := contract.Agent{Key: a.Key, Name: a.Name, Job: a.Job, On: set.active[a.Key]}
		auto, yes, no := 0, 0, 0
		for _, r := range rows {
			if r.Agent == a.Key {
				auto, yes, no = auto+r.Auto, yes+r.Approved, no+r.Dismissed
				x.Today, x.Waiting, x.Minutes = x.Today+r.Today, x.Waiting+r.Waiting, x.Minutes+r.Minutes
			}
		}
		x.Autonomy, x.Accepted = int(share(auto, auto+yes+no)), share(yes, yes+no)
		for _, p := range last {
			if p.Agent == a.Key {
				x.LastAt, x.Last = &p.CreatedAt, p.Title
			}
		}
		out = append(out, x)
	}
	return out, nil
}

func (s *Service) overview(ctx context.Context) (contract.Overview, error) {
	out := contract.Overview{Guardrails: []contract.Guardrail{}, Alone: []string{}, Asks: []string{}}
	set, err := s.settings(ctx)
	if err != nil {
		return out, err
	}
	rows, err := s.tally(ctx)
	if err != nil {
		return out, err
	}
	if out.Agents, err = s.crew(ctx, set, rows); err != nil {
		return out, err
	}
	yes, no := 0, 0
	for _, r := range rows {
		out.Auto, out.Asked, out.Waiting, out.Minutes = out.Auto+r.Auto, out.Asked+r.Approved+r.Dismissed, out.Waiting+r.Waiting, out.Minutes+r.Minutes
		yes, no = yes+r.Approved, no+r.Dismissed
	}
	out.Accepted, out.Paused, out.PausedBy = share(yes, yes+no), set.pause.Paused, set.pause.ByWhom
	for _, r := range rails {
		row := set.rails[r.Key]
		out.Guardrails = append(out.Guardrails, contract.Guardrail{Key: r.Key, Name: r.Name, Note: r.Note, On: row.Active || r.Fixed, Value: row.Value, Unit: r.Unit, Fixed: r.Fixed})
	}
	for _, k := range skills {
		if set.skills[k.Key].Level == contract.Auto {
			out.Alone = append(out.Alone, k.Name)
		} else {
			out.Asks = append(out.Asks, k.Name)
		}
	}
	return out, nil
}

func (s *Service) agent(ctx context.Context, in contract.ID) (contract.AgentFile, error) {
	out := contract.AgentFile{Capabilities: []contract.Capability{}, Waiting: []contract.Proposal{}, Recent: []contract.Proposal{}, Days: []contract.DayOfWork{}}
	key := strings.ToUpper(in.ID)
	if agentName(key) == "Agent" {
		return out, contract.Missing("This agent")
	}
	set, err := s.settings(ctx)
	if err != nil {
		return out, err
	}
	rows, err := s.tally(ctx)
	if err != nil {
		return out, err
	}
	all, err := s.crew(ctx, set, rows)
	if err != nil {
		return out, err
	}
	week := map[string]int{}
	for _, r := range rows {
		week[r.Skill] = r.Auto + r.Approved + r.Dismissed
	}
	for _, a := range all {
		if a.Key == key {
			out.Agent = a
		}
	}
	for _, k := range skills {
		if k.Agent == key {
			out.Capabilities = append(out.Capabilities, s.capability(set, k, week))
		}
	}
	w, err := s.proposals(ctx, contract.Query{Kind: key, State: "WAITING", Size: 20})
	if err != nil {
		return out, err
	}
	r, err := s.proposals(ctx, contract.Query{Kind: key, State: "DONE", Size: 12})
	if err != nil {
		return out, err
	}
	out.Waiting, out.Recent = w.Proposals, r.Proposals
	var days []contract.DayOfWork
	if err := s.db.WithContext(ctx).Raw(`SELECT to_char(d, 'YYYY-MM-DD') AS day, count(p.id) FILTER (WHERE p.state = 'AUTO') AS auto, count(p.id) FILTER (WHERE p.state = 'APPROVED') AS approved, count(p.id) FILTER (WHERE p.state = 'DISMISSED') AS dismissed
		FROM generate_series((now() AT TIME ZONE ?)::date - 13, (now() AT TIME ZONE ?)::date, interval '1 day') d LEFT JOIN proposals p ON p.agent = ? AND (p.created_at AT TIME ZONE ?)::date = d::date GROUP BY d ORDER BY d`, s.zone.String(), s.zone.String(), key, s.zone.String()).Scan(&days).Error; err != nil {
		return out, err
	}
	out.Days = append(out.Days, days...)
	return out, nil
}

// try plays old decisions again with another level and limit. Nothing is changed by it.
func (s *Service) try(ctx context.Context, in contract.Trial) (contract.TrialResult, error) {
	out := contract.TrialResult{Days: in.Days, Differ: []contract.TrialCase{}}
	k := skillOf(in.Key)
	if k == nil {
		return out, contract.Missing("This task")
	}
	if out.Days <= 0 || out.Days > 60 {
		out.Days = 14
	}
	set, err := s.settings(ctx)
	if err != nil {
		return out, err
	}
	var rows []proposal
	if err := s.db.WithContext(ctx).Where("skill = ? AND created_at > ? AND state IN ('AUTO','APPROVED','DISMISSED')", in.Key, time.Now().AddDate(0, 0, -out.Days)).Order("created_at DESC").Limit(5000).Find(&rows).Error; err != nil {
		return out, err
	}
	limits := set.limits()
	limits.Hourly = 0 // this one depends on all the other agents at that hour
	for _, p := range rows {
		yes, _ := autonomy.Alone(autonomy.Skill{Level: in.Level, Guard: in.Guard, AtLeast: k.AtLeast}, autonomy.Case{Measure: p.Measure, Money: p.Money, Cold: p.Cold, High: p.High, Writes: k.Writes, Hour: p.CreatedAt.In(s.zone).Hour()}, limits)
		out.Cases++
		if !yes {
			out.Ask++
			continue
		}
		out.Run++
		if p.State != "AUTO" {
			out.Minutes += p.Minutes
		}
		switch p.State {
		case "APPROVED":
			out.Agrees++
		case "DISMISSED":
			out.Against++
			if len(out.Differ) < 8 {
				out.Differ = append(out.Differ, contract.TrialCase{Proposal: view(p), Would: "RUN", Person: "DISMISSED"})
			}
		}
	}
	checked := out.Agrees + out.Against
	switch {
	case out.Cases == 0:
		out.Advice = "There is nothing to replay yet. Let the agent work for some days first."
	case out.Run == 0:
		out.Advice = "With these settings the agent asks every time."
	case checked == 0:
		out.Advice = "No person checked these before, so there is nothing to compare with."
	case share(out.Agrees, checked) >= 97:
		out.Advice = fmt.Sprintf("Looks safe. In %.0f%% of the checked cases a person said yes too.", share(out.Agrees, checked))
	case share(out.Agrees, checked) >= 90:
		out.Advice = fmt.Sprintf("Mostly fine, but in %d of %d checked cases a person said no. A tighter limit helps.", out.Against, checked)
	default:
		out.Advice = fmt.Sprintf("Not yet. A person said no in %d of %d checked cases.", out.Against, checked)
	}
	return out, nil
}
