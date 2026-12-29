// Package freight owns the customers, the shipments, the roads and the papers.
package freight

import (
	"context"
	"encoding/json"
	"fmt"
	"strconv"
	"strings"
	"sync/atomic"
	"time"

	"gorm.io/gorm"

	"waybill/internal/contract"
	"waybill/internal/core/roads"
)

type customer struct {
	ID, Name, Industry, City, Website, State, Owner string
	Since                                           time.Time
	Terms                                           int
	Credit, RatePerKm                               float64
	Color, Note, Batch                              string
}
type contact struct {
	ID, CustomerID, Name, Job, Email, Phone string
	Main                                    bool
}
type site struct {
	ID, CustomerID, Name, City, Address string
	Lat, Lng                            float64
	Opens, Closes, Note                 string
}
type crewman struct {
	ID, Name, VehicleID, Trailer, Home string
	Cold, Working                      bool
	Shift                              int
}
type shipment struct {
	Num                                    int64 `gorm:"primaryKey;default:(-)"`
	CustomerID, State, Risk, Priority      string
	PO                                     string
	Goods                                  string
	Pallets, Kg                            int
	Cold                                   bool
	TempSet, TempNow                       float64
	FromSite, ToSite                       string
	PickupFrom, PickupTo, DropFrom, DropTo time.Time
	DriverID, Driver, VehicleID, Trailer   string
	Roads                                  list `gorm:"type:jsonb"`
	Km, EmptyKm, KmDone                    float64
	SeenAt                                 time.Time
	Wheel                                  float64
	RestUntil                              time.Time
	LeavesAt                               time.Time
	LeftAt, DoneAt                         *time.Time
	EndsAt                                 time.Time
	ETA                                    *time.Time
	LateMinutes                            int
	OnTime                                 bool
	LateWhy, Rerouted                      string
	WarmTold                               bool
	Rate, Cost                             float64
	Instructions                           string
	BookedAt                               time.Time
}
type happening struct {
	ID       int64 `gorm:"primaryKey"`
	Shipment int64
	At       time.Time
	Kind     string
	Title    string
	Note     string
	Who      string
	Agent    bool
}
type jam struct {
	Road         string `gorm:"primaryKey"`
	Speed        float64
	Reason       string
	Since, Until time.Time
}
type link struct {
	Token     string `gorm:"primaryKey"`
	Shipment  int64
	Driver    bool
	ByWhom    string
	ExpiresAt time.Time
}
type paperRow struct {
	ID                string
	Shipment          *int64
	Kind, State, Name string
	At                time.Time
	Note              string
	Bytes             int
	Type              string
	Data              []byte
	Told              bool
	DueAt             *time.Time
}
type loopRow struct {
	ID              string
	Day             time.Time
	Name            string
	Driver, Vehicle string
	Leaves          time.Time
	DepotName       string
	Lat, Lng        float64
}
type loopStop struct {
	ID, Loop                 string
	Seq                      int
	Customer, Address, Color string
	Lat, Lng                 float64
	Opens, Closes            string
	Pallets, Unload          int
}

func (customer) TableName() string  { return "customers" }
func (contact) TableName() string   { return "contacts" }
func (site) TableName() string      { return "sites" }
func (crewman) TableName() string   { return "crew" }
func (shipment) TableName() string  { return "shipments" }
func (happening) TableName() string { return "happenings" }
func (jam) TableName() string       { return "jams" }
func (link) TableName() string      { return "links" }
func (paperRow) TableName() string  { return "papers" }
func (loopRow) TableName() string   { return "loops" }
func (loopStop) TableName() string  { return "loop_stops" }

// list keeps the names of roads in one JSON column.
type list []string

func (l *list) Scan(v any) error {
	switch x := v.(type) {
	case []byte:
		return json.Unmarshal(x, l)
	case string:
		return json.Unmarshal([]byte(x), l)
	}
	return fmt.Errorf("a list cannot be read from %T", v)
}
func (l list) GormValue(context.Context, *gorm.DB) (e gormExpr) { return jsonExpr(l) }

func code(num int64) string { return "WB-" + strconv.FormatInt(num, 10) }
func number(code string) (int64, error) {
	n, err := strconv.ParseInt(strings.TrimPrefix(strings.ToUpper(strings.TrimSpace(code)), "WB-"), 10, 64)
	if err != nil {
		return 0, contract.Missing("This shipment")
	}
	return n, nil
}

// world is the slow-changing part: customers, sites and jams. It is read again after a few seconds, or after a change.
type world struct {
	customers map[string]customer
	sites     map[string]site
	jams      map[string]jam
	at        time.Time
}

func (s *Service) world(ctx context.Context) (*world, error) {
	if w := s.cached.Load(); w != nil && time.Since(w.at) < 4*time.Second {
		return w, nil
	}
	w := &world{customers: map[string]customer{}, sites: map[string]site{}, jams: map[string]jam{}, at: time.Now()}
	db := s.db.WithContext(ctx)
	var c []customer
	var p []site
	var j []jam
	if err := db.Find(&c).Error; err != nil {
		return nil, err
	}
	if err := db.Find(&p).Error; err != nil {
		return nil, err
	}
	if err := db.Where("until > now()").Find(&j).Error; err != nil {
		return nil, err
	}
	for _, x := range c {
		w.customers[x.ID] = x
	}
	for _, x := range p {
		w.sites[x.ID] = x
	}
	for _, x := range j {
		w.jams[x.Road] = x
	}
	s.cached.Store(w)
	return w, nil
}

func (s *Service) forget() { s.cached.Store(nil) }

func (w *world) speeds(r *roads.Road, at time.Time) float64 {
	if j, ok := w.jams[r.ID]; ok && at.Before(j.Until) {
		return min(j.Speed, r.Speed)
	}
	return r.Speed
}

func (p site) at() roads.Point { return roads.Point{Lat: p.Lat, Lng: p.Lng} }

func (w *world) trip(net *roads.Network, r *shipment) roads.Trip {
	return roads.Trip{Path: net.Build(w.sites[r.FromSite].at(), r.Roads, w.sites[r.ToSite].at()), Done: r.KmDone, At: r.SeenAt, Wheel: r.Wheel, Rest: r.RestUntil}
}

func stop(p site, from, to time.Time) contract.Stop {
	return contract.Stop{Site: p.ID, Name: p.Name, City: cityName(p.City), Address: p.Address, Lat: p.Lat, Lng: p.Lng, From: from, To: to}
}

func cityName(id string) string {
	if p, ok := roads.Load().Place(id); ok {
		return p.Name
	}
	return id
}

// view is a shipment as people see it, with the truck where it is this second.
func (s *Service) view(w *world, r shipment, now time.Time) contract.Shipment {
	c := w.customers[r.CustomerID]
	from, to := w.sites[r.FromSite], w.sites[r.ToSite]
	v := contract.Shipment{
		ID: code(r.Num), CustomerID: r.CustomerID, Customer: c.Name, Color: c.Color, State: r.State, Risk: r.Risk, Priority: r.Priority, PO: r.PO, Goods: r.Goods,
		Pallets: r.Pallets, Kg: r.Kg, Cold: r.Cold, TempSet: r.TempSet, TempNow: r.TempNow, Pickup: stop(from, r.PickupFrom, r.PickupTo), Drop: stop(to, r.DropFrom, r.DropTo),
		DriverID: r.DriverID, Driver: r.Driver, VehicleID: r.VehicleID, Trailer: r.Trailer, Km: round(r.Km, 1), KmDone: round(r.KmDone, 1), Lat: from.Lat, Lng: from.Lng, Near: cityName(from.City),
		ETA: r.ETA, LateMinutes: r.LateMinutes, LeavesAt: r.LeavesAt, LeftAt: r.LeftAt, DoneAt: r.DoneAt, OnTime: r.OnTime, Rerouted: r.Rerouted, Rate: r.Rate, Cost: r.Cost, Instructions: r.Instructions, LateWhy: r.LateWhy,
	}
	switch r.State {
	case "DELIVERED":
		v.Lat, v.Lng, v.Near, v.Progress, v.KmDone = to.Lat, to.Lng, cityName(to.City), 1, v.Km
	case "MOVING":
		t, _ := w.trip(s.net, &r).Until(now, w.speeds)
		at := t.Path.At(t.Done)
		road := t.Path[at.Step].Road
		near, _ := s.net.Nearest(at.Point)
		v.Lat, v.Lng, v.Heading, v.KmDone, v.Progress = round(at.Lat, 5), round(at.Lng, 5), round(at.Heading, 0), round(t.Done, 1), round(t.Done/max(r.Km, 0.1), 4)
		v.Near, v.Road, v.Resting = near.Name, road.Ref, now.Before(t.Rest)
		if !v.Resting && t.Done < t.Path.Km()-0.01 {
			v.Speed = round(w.speeds(road, now)+wobble(r.Num, now), 0)
		}
	}
	return v
}

// wobble makes the speed on the screen move a little, like a real one.
func wobble(num int64, now time.Time) float64 { return float64((num*7+now.Unix()/20)%7) - 3 }

func round(x float64, digits int) float64 {
	n, _ := strconv.ParseFloat(strconv.FormatFloat(x, 'f', digits, 64), 64)
	return n
}

type cache = atomic.Pointer[world]
