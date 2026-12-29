// Package desk is where problems and messages land: exceptions, the rules that
// open them, and the inbox.
package desk

import (
	"context"
	"embed"
	"io/fs"
	"log/slog"
	"strings"
	"time"

	"gorm.io/gorm"

	"waybill/internal/bus"
	"waybill/internal/contract"
	"waybill/internal/platform"
)

//go:embed migrations/*.sql
var files embed.FS

func Migrations() fs.FS { f, _ := fs.Sub(files, "migrations"); return f }

type exception struct {
	ID                                                        string `gorm:"primaryKey;default:(-)"`
	Kind, Title, Summary, Severity, State                     string
	Shipment, CustomerID, Customer, DriverID, Driver, Vehicle string
	Owner                                                     string
	Impact                                                    float64
	Facts                                                     platform.JSON[[]contract.Fact]
	OpenedAt                                                  time.Time
	OpenedBy                                                  string
	Agent                                                     bool
	DueAt                                                     time.Time
	ResolvedAt                                                *time.Time
	ResolvedByAgent                                           bool
	Outcome, Cause                                            string
}
type step struct {
	ID        int64
	Exception string
	At        time.Time
	Kind      string
	Title     string
	Note      string
	Who       string
	Agent     bool
}
type rule struct {
	ID, Name, Condition string
	Over                int
	Unit                string
	Actions             platform.JSON[[]string]
	Level               string
	Active              bool
	Runs                int
	LastAt              *time.Time
	Seq                 int `gorm:"default:(-)"`
}
type thread struct {
	ID, Subject, Kind, Name, Company, CustomerID, DriverID, Shipment, Color string
	Unread, Waiting                                                         bool
	State, Topic, Last                                                      string
	LastAt                                                                  time.Time
}
type message struct {
	ID, Thread string
	At         time.Time
	Out        bool
	Who, Text  string
	Agent      bool
}
type template struct {
	ID, Name, Topic, Text string
	Auto                  bool
	Uses                  int
	Seq                   int `gorm:"default:(-)"`
}
type soon struct {
	ID, Thread, Text string
	DueAt            time.Time
}

func (exception) TableName() string { return "exceptions" }
func (step) TableName() string      { return "steps" }
func (rule) TableName() string      { return "rules" }
func (thread) TableName() string    { return "threads" }
func (message) TableName() string   { return "messages" }
func (template) TableName() string  { return "templates" }
func (soon) TableName() string      { return "soon" }

type Service struct {
	db     *gorm.DB
	bus    *bus.Bus
	zone   *time.Location
	sample bool
	// Questions for freight. Tests put their own answers here.
	shipment func(context.Context, string) (contract.ShipmentFile, error)
	list     func(context.Context, contract.Query) (contract.Shipments, error)
}

func New(db *gorm.DB, b *bus.Bus, sample bool) *Service {
	return &Service{db: db, bus: b, zone: platform.Zone(), sample: sample,
		shipment: func(ctx context.Context, id string) (contract.ShipmentFile, error) {
			return bus.Ask(ctx, b, contract.GetShipment, contract.ID{ID: id})
		},
		list: func(ctx context.Context, q contract.Query) (contract.Shipments, error) {
			return bus.Ask(ctx, b, contract.ListShipments, q)
		}}
}

func (s *Service) Register() {
	b := s.bus
	bus.Handle(b, contract.ListExceptions, s.exceptions)
	bus.Handle(b, contract.GetException, s.exception)
	bus.Handle(b, contract.OpenException, s.open)
	bus.Handle(b, contract.ChangeException, s.changeException)
	bus.Handle(b, contract.ResolveCase, s.resolve)
	bus.Handle(b, contract.ListRules, s.rules)
	bus.Handle(b, contract.SaveRule, s.saveRule)
	bus.Handle(b, contract.DropRule, s.dropRule)
	bus.Handle(b, contract.ListThreads, s.threads)
	bus.Handle(b, contract.GetThread, s.thread)
	bus.Handle(b, contract.SendMessage, s.send)
	bus.Handle(b, contract.ChangeThread, s.changeThread)
	bus.Handle(b, contract.WriteDraft, s.writeDraft)
	bus.Handle(b, contract.ListTemplates, s.templates)
	bus.Handle(b, contract.SaveTemplate, s.saveTemplate)
	bus.Handle(b, contract.DropTemplate, s.dropTemplate)

	bus.On(b, contract.ShipmentLate, s.onLate)
	bus.On(b, contract.ShipmentWarm, s.onWarm)
	bus.On(b, contract.PaperMissing, s.onPaper)
	bus.On(b, contract.MessageWanted, func(ctx context.Context, e contract.Event, m contract.NewMessage) error {
		return platform.Once(ctx, s.db, e, func(tx *gorm.DB) error { _, err := s.write(ctx, tx, m); return err })
	})
	for name, title := range map[string]string{contract.ShipmentRerouted: "The truck takes another way", contract.ShipmentRebooked: "A new delivery window is agreed", contract.ShipmentSafe: "The truck is back inside its window", contract.ShipmentDelivered: "The load is delivered"} {
		bus.On(b, name, func(ctx context.Context, e contract.Event, x contract.Shipment) error {
			return platform.Once(ctx, s.db, e, func(tx *gorm.DB) error {
				var open []exception
				if err := tx.Where("shipment = ? AND state <> 'RESOLVED'", x.ID).Find(&open).Error; err != nil {
					return err
				}
				for _, c := range open {
					if err := tx.Create(&step{Exception: c.ID, At: e.At, Kind: "NEWS", Title: title, Who: e.Who.Name, Agent: e.Who.Agent}).Error; err != nil {
						return err
					}
				}
				return nil
			})
		})
	}
}

func (s *Service) Start(ctx context.Context) {
	go func() {
		for ctx.Err() == nil { // the sample cases are about real shipments, so freight has to be ready first
			err := s.seed(ctx)
			if err == nil {
				break
			}
			slog.Info("the inbox waits for freight", "reason", err.Error())
			time.Sleep(3 * time.Second)
		}
		platform.Leader(ctx, s.db, 4104, 10*time.Second, s.tick)
	}()
}

// tick lets the people of the sample company write what they had in mind.
func (s *Service) tick(ctx context.Context) error {
	db := s.db.WithContext(ctx)
	if err := db.Exec("DELETE FROM seen WHERE at < now() - interval '2 days'").Error; err != nil {
		return err
	}
	var due []soon
	if err := db.Where("due_at <= now()").Order("due_at").Limit(20).Find(&due).Error; err != nil {
		return err
	}
	for _, x := range due {
		if err := db.Transaction(func(tx *gorm.DB) error {
			if err := tx.Where("id = ?", x.ID).Delete(&soon{}).Error; err != nil {
				return err
			}
			return s.came(ctx, tx, x.Thread, x.Text, time.Now().UTC())
		}); err != nil {
			return err
		}
	}
	return nil
}

// came stores a message from outside.
func (s *Service) came(ctx context.Context, tx *gorm.DB, id, text string, at time.Time) error {
	t, err := platform.First[thread](tx.Where("id = ?", id), "This conversation")
	if err != nil {
		return err
	}
	m := message{ID: bus.NewID(), Thread: id, At: at, Who: t.Name, Text: text}
	if err := tx.Create(&m).Error; err != nil {
		return err
	}
	t.Unread, t.State, t.Last, t.LastAt = true, "OPEN", text, at
	t.Waiting = !strings.HasPrefix(text, "Thank") && !strings.HasPrefix(text, "OK")
	if topic := topicOf(text); topic != "OTHER" && t.Waiting {
		t.Topic = topic
	}
	if err := tx.Save(&t).Error; err != nil {
		return err
	}
	return platform.Emit(ctx, tx, contract.MessageCame, contract.MessageEvent{Thread: threadView(t), Message: messageView(m)})
}

func first(name string) string {
	name = strings.TrimPrefix(name, "Dr. ")
	f, _, _ := strings.Cut(name, " ")
	return f
}
