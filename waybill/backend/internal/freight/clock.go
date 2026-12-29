package freight

import (
	"context"
	"hash/fnv"
	"log/slog"
	"math"
	"strconv"
	"sync"
	"time"

	"gorm.io/gorm"

	"waybill/internal/bus"
	"waybill/internal/contract"
	"waybill/internal/core/roads"
	"waybill/internal/platform"
)

// clock remembers small things between two ticks.
type clock struct {
	mu      sync.Mutex
	moves   map[int64]contract.TruckMove
	told    time.Time
	planned time.Time
}

const (
	loadingFor = 40 * time.Minute
	unloading  = 50 * time.Minute
	nearlyLate = 15 // minutes before the window closes
)

// luck is a number from 0 to n-1 that is always the same for one shipment and one question.
func luck(num int64, question string, n int) int {
	h := fnv.New32a()
	_, _ = h.Write([]byte(question + strconv.FormatInt(num*2654435761, 36)))
	x := h.Sum32()
	return int((x ^ x>>15) % uint32(n))
}

// tick moves every truck on to this moment. After a long sleep it does
// everything that should have happened in between, in the right order.
func (s *Service) tick(ctx context.Context) error {
	now := s.now()
	ctx = bus.As(ctx, contract.Who{Name: "Waybill"})
	s.forget()
	busy := s.sample && now.Sub(s.clock.planned) > time.Minute
	if busy {
		s.clock.planned = now
		if err := s.keepBusy(ctx, now); err != nil {
			return err
		}
	}
	w, err := s.world(ctx)
	if err != nil {
		return err
	}
	var rows []shipment
	if err := s.db.WithContext(ctx).Where("state = 'MOVING' OR (state IN ('PLANNED','LOADING') AND leaves_at < ?)", now.Add(loadingFor)).Order("num").Find(&rows).Error; err != nil {
		return err
	}
	for i := range rows {
		if err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
			// Read it again with a lock: somebody may be changing it right now.
			var r shipment
			if err := tx.Raw("SELECT * FROM shipments WHERE num = ? FOR UPDATE", rows[i].Num).Scan(&r).Error; err != nil {
				return err
			}
			if r.State != rows[i].State {
				return nil
			}
			if err := s.advance(ctx, tx, w, &r, now); err != nil {
				return err
			}
			return tx.Save(&r).Error
		}); err != nil {
			slog.Error("a truck did not move", "shipment", code(rows[i].Num), "error", err)
		}
	}
	if err := s.tellMoves(ctx, now); err != nil {
		return err
	}
	if err := s.chasePapers(ctx, now); err != nil {
		return err
	}
	if busy {
		return s.jamSomething(ctx, now)
	}
	return nil
}

// advance brings one shipment up to date and tells the others what changed.
func (s *Service) advance(ctx context.Context, tx *gorm.DB, w *world, r *shipment, now time.Time) error {
	if s.sample { // the sample trucks start and arrive on their own; in a real company people press the button
		start := r.LeavesAt.Add(s.delay(r))
		if r.State == "PLANNED" && !now.Before(start.Add(-loadingFor)) {
			r.State = "LOADING"
			if err := tx.Create(&happening{Shipment: r.Num, At: start.Add(-loadingFor), Kind: "LOADING", Title: "Loading at " + w.sites[r.FromSite].Name, Who: r.Driver}).Error; err != nil {
				return err
			}
		}
		if r.State == "LOADING" && !now.Before(start) {
			if err := s.leave(ctx, tx, w, r, start); err != nil {
				return err
			}
		}
	}
	if r.State != "MOVING" {
		return nil
	}
	before := *r
	t, there := w.trip(s.net, r).Until(now, w.speeds)
	r.KmDone, r.SeenAt, r.Wheel, r.RestUntil = t.Done, t.At, t.Wheel, t.Rest
	s.remember(w, r, before, now)
	if there {
		if !s.sample {
			r.KmDone = max(t.Done-0.05, 0) // close, but only the driver knows that it is delivered
			return nil
		}
		return s.deliver(ctx, tx, w, r, t.At, "")
	}
	s.cool(r, now)
	if r.Cold && r.TempNow-r.TempSet >= 4 && !r.WarmTold {
		r.WarmTold = true
		if err := s.happened(ctx, tx, r.Num, "WARM", "The load is getting warm", strconv.FormatFloat(r.TempNow, 'f', 1, 64)+" °C instead of "+strconv.FormatFloat(r.TempSet, 'f', 0, 64)+" °C"); err != nil {
			return err
		}
		if err := platform.Emit(ctx, tx, contract.ShipmentWarm, contract.WarmEvent{Shipment: s.view(w, *r, now), Over: round(r.TempNow-r.TempSet, 1)}); err != nil {
			return err
		}
	}
	return s.judge(ctx, tx, w, r, t, now)
}

// judge compares the arrival with the delivery window.
func (s *Service) judge(ctx context.Context, tx *gorm.DB, w *world, r *shipment, t roads.Trip, now time.Time) error {
	eta := t.Arrives(w.speeds).Truncate(time.Minute)
	late := int(math.Round(eta.Sub(r.DropTo).Minutes()))
	old := r.Risk
	r.ETA, r.LateMinutes, r.EndsAt = &eta, late, eta
	switch {
	case late > 0:
		r.Risk = "LATE"
	case late > -nearlyLate:
		r.Risk = "RISK"
	default:
		r.Risk = "OK"
	}
	if r.Risk == "LATE" && old != "LATE" {
		reason, found := "", contract.Detour{}
		if way, ok := s.net.Detour(t, w.speeds); ok && way.Old.Sub(way.New) > 8*time.Minute {
			found = s.explain(w, r, way)
			reason = found.Reason
		} else if j := worst(w, t, now); j != nil {
			reason = j.Reason + " on the " + ref(s.net, j.Road)
		}
		if reason == "" {
			reason = "It left later than planned"
		}
		r.LateWhy = reason
		if err := s.happened(ctx, tx, r.Num, "LATE", "Arrival fell out of the delivery window", "Expected "+strconv.Itoa(late)+" minutes late. "+reason+"."); err != nil {
			return err
		}
		return platform.Emit(ctx, tx, contract.ShipmentLate, contract.LateEvent{Shipment: s.view(w, *r, now), Minutes: late, Reason: reason, Detour: found})
	}
	if old == "LATE" && r.Risk != "LATE" {
		if err := s.happened(ctx, tx, r.Num, "SAFE", "Back inside the delivery window", ""); err != nil {
			return err
		}
		return platform.Emit(ctx, tx, contract.ShipmentSafe, s.view(w, *r, now))
	}
	return nil
}

// worst finds the slowest jam that is still in front of the truck.
func worst(w *world, t roads.Trip, now time.Time) *jam {
	at := t.Path.At(t.Done)
	var found *jam
	slow := 0.0
	for _, step := range t.Path[at.Step:] {
		if j, ok := w.jams[step.Road.ID]; ok && now.Before(j.Until) {
			if m := step.Road.Km/j.Speed - step.Road.Km/step.Road.Speed; m > slow {
				found, slow = &j, m
			}
		}
	}
	return found
}

func ref(n *roads.Network, id string) string {
	if r, ok := n.Road(id); ok {
		return r.Ref
	}
	return "road"
}

func (s *Service) leave(ctx context.Context, tx *gorm.DB, w *world, r *shipment, at time.Time) error {
	r.State, r.LeftAt, r.KmDone, r.SeenAt, r.Wheel = "MOVING", &at, 0, at, 0
	if r.Cold && r.TempNow == 0 {
		r.TempNow = r.TempSet + 0.4
	}
	if err := s.storePaper(tx, r, "NOTE", "READY", at, ""); err != nil {
		return err
	}
	return platform.Emit(ctx, tx, contract.ShipmentStarted, s.view(w, *r, at))
}

func (s *Service) deliver(ctx context.Context, tx *gorm.DB, w *world, r *shipment, at time.Time, note string) error {
	r.State, r.DoneAt, r.KmDone, r.EndsAt, r.ETA = "DELIVERED", &at, r.Km, at.Add(unloading), &at
	r.OnTime, r.LateMinutes, r.Risk = !at.After(r.DropTo), int(math.Round(at.Sub(r.DropTo).Minutes())), "OK"
	if r.OnTime {
		r.LateWhy = ""
	} else if r.LateWhy == "" {
		r.LateWhy = "It left later than planned"
	}
	if note != "" {
		if err := s.happened(ctx, tx, r.Num, "NOTE", "Note from the delivery", note); err != nil {
			return err
		}
	}
	if err := s.afterDelivery(tx, r, at); err != nil {
		return err
	}
	return platform.Emit(ctx, tx, contract.ShipmentDelivered, s.view(w, *r, at))
}

// delay: now and then loading takes longer than planned.
func (s *Service) delay(r *shipment) time.Duration {
	if luck(r.Num, "delay", 14) == 0 {
		return time.Duration(25+luck(r.Num, "how long", 45)) * time.Minute
	}
	return 0
}

// cool lets the temperature of a cold load wander. In a few sample trips the
// fridge has a problem in the middle of the way.
func (s *Service) cool(r *shipment, now time.Time) {
	if !r.Cold {
		return
	}
	wave := math.Sin(float64(now.Unix())/900+float64(r.Num)) * 0.6
	goal := r.TempSet + 0.5 + wave
	if p := r.KmDone / max(r.Km, 1); s.sample && luck(r.Num, "fridge", 30) == 0 && p > 0.3 && p < 0.65 {
		goal = r.TempSet + 5.2 + wave
	}
	r.TempNow = round(r.TempNow+(goal-r.TempNow)*0.12, 2)
}

// remember collects who drove how far, and tellMoves sends it once a minute in one event.
func (s *Service) remember(w *world, r *shipment, before shipment, now time.Time) {
	km := r.KmDone - before.KmDone
	if km <= 0 {
		return
	}
	s.clock.mu.Lock()
	defer s.clock.mu.Unlock()
	m := s.clock.moves[r.Num]
	m.Shipment, m.DriverID, m.VehicleID, m.Kg = code(r.Num), r.DriverID, r.VehicleID, r.Kg
	m.Km += km
	m.Minutes += max(r.SeenAt.Sub(before.SeenAt).Minutes(), 0)
	near, _ := s.net.Nearest(w.trip(s.net, r).Path.At(r.KmDone).Point)
	m.Near = near.Name
	s.clock.moves[r.Num] = m
}

func (s *Service) tellMoves(ctx context.Context, now time.Time) error {
	s.clock.mu.Lock()
	defer s.clock.mu.Unlock()
	if now.Sub(s.clock.told) < time.Minute || len(s.clock.moves) == 0 {
		return nil
	}
	e := contract.MovesEvent{At: now}
	for _, m := range s.clock.moves {
		m.Km, m.Minutes = round(m.Km, 2), round(m.Minutes, 1)
		e.Moves = append(e.Moves, m)
	}
	if err := platform.Emit(ctx, s.db, contract.TrucksMoved, e); err != nil {
		return err
	}
	s.clock.moves, s.clock.told = map[int64]contract.TruckMove{}, now
	return nil
}
