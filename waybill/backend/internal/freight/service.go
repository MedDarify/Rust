package freight

import (
	"context"
	"embed"
	"io/fs"
	"log/slog"
	"time"

	"gorm.io/gorm"

	"waybill/internal/bus"
	"waybill/internal/contract"
	"waybill/internal/core/roads"
	"waybill/internal/platform"
)

//go:embed migrations/*.sql
var files embed.FS

func Migrations() fs.FS { f, _ := fs.Sub(files, "migrations"); return f }

type Service struct {
	db     *gorm.DB
	bus    *bus.Bus
	net    *roads.Network
	zone   *time.Location
	sample bool
	cached cache
	clock  clock
	now    func() time.Time
	wake   chan struct{} // a new jam should not wait for the next tick
}

func New(db *gorm.DB, b *bus.Bus, sample bool) *Service {
	s := &Service{wake: make(chan struct{}, 1), db: db, bus: b, net: roads.Load(), zone: platform.Zone(), sample: sample, now: func() time.Time { return time.Now().UTC().Truncate(time.Millisecond) }}
	s.clock.moves = map[int64]contract.TruckMove{}
	return s
}

func (s *Service) Register() {
	b := s.bus
	bus.Handle(b, contract.GetNetwork, s.network)
	bus.Handle(b, contract.SetJam, s.setJam)
	bus.Handle(b, contract.GetPulse, s.pulse)
	bus.Handle(b, contract.GetAnalytics, s.analytics)
	bus.Handle(b, contract.FindFreight, s.find)
	bus.Handle(b, contract.GetBoard, s.board)
	bus.Handle(b, contract.GetCrewStats, s.crewStats)
	bus.Handle(b, contract.ListCustomers, s.customers)
	bus.Handle(b, contract.GetCustomer, s.customer)
	bus.Handle(b, contract.SaveCustomer, s.saveCustomer)
	bus.Handle(b, contract.ImportCustomers, s.importCustomers)
	bus.Handle(b, contract.UndoImport, s.undoImport)
	bus.Handle(b, contract.ListShipments, s.shipments)
	bus.Handle(b, contract.GetShipment, s.shipment)
	bus.Handle(b, contract.CreateShipment, s.create)
	bus.Handle(b, contract.GetQuote, s.quote)
	bus.Handle(b, contract.ReadOrder, s.readOrder)
	bus.Handle(b, contract.GetCandidates, s.candidates)
	bus.Handle(b, contract.AssignDriver, s.assign)
	bus.Handle(b, contract.FindDetour, s.detour)
	bus.Handle(b, contract.TakeDetour, s.reroute)
	bus.Handle(b, contract.FreeSlots, s.slots)
	bus.Handle(b, contract.RebookDrop, s.rebook)
	bus.Handle(b, contract.SetState, s.setState)
	bus.Handle(b, contract.AddNote, s.addNote)
	bus.Handle(b, contract.ShareShipment, s.share)
	bus.Handle(b, contract.StopSharing, s.stopSharing)
	bus.Handle(b, contract.TrackShipment, s.track)
	bus.Handle(b, contract.ListPapers, s.papers)
	bus.Handle(b, contract.GetPaper, s.paper)
	bus.Handle(b, contract.AskForPapers, s.askPapers)
	bus.Handle(b, contract.UploadPaper, s.upload)
	bus.Handle(b, contract.ListLoops, s.loops)
	bus.Handle(b, contract.GetLoop, s.loop)
	bus.Handle(b, contract.OrderLoop, s.orderLoop)
	bus.Handle(b, contract.LoopManifest, s.manifest)

	bus.On(b, contract.DriverChanged, s.onDriver)
}

// Start fills an empty sample company, and then keeps the clock running.
func (s *Service) Start(ctx context.Context) {
	if s.sample {
		if err := s.seed(ctx); err != nil {
			slog.Error("the sample company could not be made", "error", err)
		}
	}
	go platform.Leader(ctx, s.db, 4101, 15*time.Second, s.tick, s.wake)
}

// onDriver keeps our copy of the crew in step with the fleet service.
func (s *Service) onDriver(ctx context.Context, e contract.Event, d contract.Driver) error {
	return platform.Once(ctx, s.db, e, func(tx *gorm.DB) error {
		row := crewman{ID: d.ID, Name: d.Name, VehicleID: d.VehicleID, Trailer: d.Vehicle, Home: placeID(d.Home), Cold: d.Cold, Working: d.State != "OFF" && d.VehicleID != ""}
		var old crewman
		if err := tx.Where("id = ?", d.ID).Limit(1).Find(&old).Error; err != nil {
			return err
		}
		if old.ID != "" {
			row.Shift = old.Shift
			if row.Trailer == "" {
				row.Trailer = old.Trailer
			}
		}
		if err := tx.Save(&row).Error; err != nil {
			return err
		}
		if !row.Working { // the loads of tomorrow need somebody else
			var open []int64
			if err := tx.Model(&shipment{}).Where("driver_id = ? AND state = 'PLANNED'", d.ID).Pluck("num", &open).Error; err != nil || len(open) == 0 {
				return err
			}
			for _, n := range open {
				if err := s.happened(ctx, tx, n, "ASSIGNED", d.Name+" cannot take this load any more", "It waits for another driver."); err != nil {
					return err
				}
			}
			return tx.Model(&shipment{}).Where("num IN ?", open).Updates(map[string]any{"state": "OPEN", "driver_id": "", "driver": "", "vehicle_id": "", "trailer": ""}).Error
		}
		// Trips that have not started yet go with the new truck.
		return tx.Model(&shipment{}).Where("driver_id = ? AND state IN ('PLANNED','LOADING')", d.ID).
			Updates(map[string]any{"driver": d.Name, "vehicle_id": d.VehicleID, "trailer": row.Trailer}).Error
	})
}

func placeID(name string) string {
	for _, p := range roads.Load().Places {
		if p.Name == name || p.ID == name {
			return p.ID
		}
	}
	return "casa"
}

func (s *Service) row(ctx context.Context, id string) (shipment, error) {
	n, err := number(id)
	if err != nil {
		return shipment{}, err
	}
	return platform.First[shipment](s.db.WithContext(ctx).Where("num = ?", n), "This shipment")
}

// change runs f on a locked shipment and stores what f did to it.
func (s *Service) change(ctx context.Context, id string, f func(tx *gorm.DB, w *world, r *shipment) error) (contract.Shipment, error) {
	n, err := number(id)
	if err != nil {
		return contract.Shipment{}, err
	}
	w, err := s.world(ctx)
	if err != nil {
		return contract.Shipment{}, err
	}
	var r shipment
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if r, err = platform.First[shipment](tx.Raw("SELECT * FROM shipments WHERE num = ? FOR UPDATE", n), "This shipment"); err != nil {
			return err
		}
		if err := f(tx, w, &r); err != nil {
			return err
		}
		return tx.Save(&r).Error
	})
	return s.view(w, r, s.now()), err
}

func (s *Service) happened(ctx context.Context, tx *gorm.DB, num int64, kind, title, note string) error {
	who := bus.WhoIs(ctx)
	return tx.Create(&happening{Shipment: num, At: s.now(), Kind: kind, Title: title, Note: note, Who: who.Name, Agent: who.Agent}).Error
}
