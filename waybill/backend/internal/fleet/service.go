// Package fleet owns the drivers, the trucks and their workshop visits.
package fleet

import (
	"context"
	"embed"
	"errors"
	"fmt"
	"io/fs"
	"log/slog"
	"math"
	"math/rand/v2"
	"slices"
	"strings"
	"time"

	"gorm.io/gorm"

	"waybill/internal/bus"
	"waybill/internal/contract"
	"waybill/internal/core/paper"
	"waybill/internal/core/roads"
	"waybill/internal/core/vin"
	"waybill/internal/platform"
	"waybill/internal/sample"
)

//go:embed migrations/*.sql
var files embed.FS

func Migrations() fs.FS { f, _ := fs.Sub(files, "migrations"); return f }

type vehicle struct {
	ID, Make, Model                            string
	Year                                       int
	VIN, Plate, Color, State                   string
	Cold                                       bool
	Trailer, Home                              string
	Odometer, EngineHours, Fuel, Brakes, Tyres float64
	Battery, NextService, KmMonth              float64
	Since                                      time.Time
	ToldAt                                     *time.Time
}
type driver struct {
	ID, Name, Phone, Email, Home string
	Off                          bool
	VehicleID                    *string
	Cold, Hazard                 bool
	Since                        time.Time
	Licence                      string
	LicenceUntil, MedicalUntil   time.Time
	Rating                       float64
	Note                         string
}
type service struct {
	ID, VehicleID, Kind, Workshop string
	At                            time.Time
	State                         string
	Cost                          float64
	Odometer                      int
	Note, ByWhom                  string
}

func (vehicle) TableName() string { return "vehicles" }
func (driver) TableName() string  { return "drivers" }
func (service) TableName() string { return "services" }

// How fast things wear, in percent per kilometre, and when they have to be changed.
const (
	brakeWear, brakeLimit = 100.0 / 250000, 85
	tyreWear, tyreLimit   = 100.0 / 170000, 90
	serviceEvery          = 60000.0
	dieselPerKm           = 0.32 / 800 * 100 // percent of the tank
)

var works = map[string]struct {
	name string
	cost float64
}{"BRAKES": {"New brake pads", 6800}, "TYRES": {"New tyres", 21500}, "SERVICE": {"Regular service", 4200}, "CHECK": {"Workshop check", 900}, "FRIDGE": {"Fridge unit service", 3100}}

type Service struct {
	db     *gorm.DB
	bus    *bus.Bus
	zone   *time.Location
	sample bool
	stats  func(context.Context) (map[string]contract.CrewStat, error)
}

func New(db *gorm.DB, b *bus.Bus, sample bool) *Service {
	s := &Service{db: db, bus: b, zone: platform.Zone(), sample: sample}
	s.stats = func(ctx context.Context) (map[string]contract.CrewStat, error) {
		all, err := bus.Ask(ctx, b, contract.GetCrewStats, contract.Empty{})
		out := map[string]contract.CrewStat{}
		for _, c := range all.Crew {
			out[c.DriverID] = c
		}
		return out, err
	}
	return s
}

func (s *Service) Register() {
	b := s.bus
	bus.Handle(b, contract.ListDrivers, s.drivers)
	bus.Handle(b, contract.GetDriver, s.driver)
	bus.Handle(b, contract.SaveDriver, s.saveDriver)
	bus.Handle(b, contract.ReadLicence, s.readLicence)
	bus.Handle(b, contract.ListVehicles, s.vehicles)
	bus.Handle(b, contract.GetVehicle, s.vehicle)
	bus.Handle(b, contract.DecodeVIN, s.decode)
	bus.Handle(b, contract.AddVehicle, s.addVehicle)
	bus.Handle(b, contract.SetVehicleState, s.setState)
	bus.Handle(b, contract.PlanService, s.plan)
	bus.Handle(b, contract.CloseService, s.closeService)
	bus.Handle(b, contract.HandOver, s.handOver)
	bus.Handle(b, contract.FindFleet, s.find)
	bus.On(b, contract.TrucksMoved, s.onMoves)
}

func (s *Service) Start(ctx context.Context) {
	if s.sample {
		if err := s.seed(ctx); err != nil {
			slog.Error("the sample fleet could not be made", "error", err)
		}
	}
	go platform.Leader(ctx, s.db, 4103, time.Minute, s.tick)
}

func town(id string) string {
	if p, ok := roads.Load().Place(id); ok {
		return p.Name
	}
	return id
}
func townID(name string) (string, bool) {
	for _, p := range roads.Load().Places {
		if strings.EqualFold(p.Name, strings.TrimSpace(name)) || p.ID == name || paper.Plain(p.Name) == paper.Plain(name) {
			return p.ID, true
		}
	}
	return "", false
}

func (s *Service) seed(ctx context.Context) error {
	var n int64
	if err := s.db.WithContext(ctx).Model(&vehicle{}).Count(&n).Error; err != nil || n > 0 {
		return err
	}
	now, rng := time.Now().UTC(), rand.New(rand.NewPCG(11, 4))
	return s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		for i, v := range sample.Vehicles() {
			age := float64(now.Year() - v.Year)
			km := math.Round((age*95000 + rng.Float64()*60000 + 8000))
			row := vehicle{ID: v.ID, Make: v.Make, Model: v.Model, Year: v.Year, VIN: v.VIN, Plate: v.Plate, Color: v.Color, State: "READY", Cold: v.Cold, Trailer: v.Trailer, Home: v.Home, Odometer: km, EngineHours: math.Round(km / 61),
				Fuel: 25 + rng.Float64()*70, Brakes: 8 + rng.Float64()*66, Tyres: 6 + rng.Float64()*68, Battery: 26.6 + rng.Float64()*1.4, NextService: 4000 + rng.Float64()*54000, Since: now.AddDate(-int(age), -rng.IntN(9), 0)}
			switch i { // a few that need somebody to look
			case 4, 22:
				row.Brakes = 81.4 + float64(i)/20
			case 13:
				row.Tyres = 87.6
			case 31:
				row.NextService = 900
			case 9:
				row.Battery = 24.9
			}
			if i >= sample.DriverCount && i%2 == 0 {
				row.State = "SERVICE"
			}
			if err := tx.Create(&row).Error; err != nil {
				return err
			}
			at := now
			for j := range 3 {
				at = at.AddDate(0, 0, -40-rng.IntN(70))
				kind := []string{"SERVICE", "BRAKES", "TYRES", "CHECK"}[(i+j)%4]
				if err := tx.Create(&service{ID: fmt.Sprintf("%s-%d", v.ID, j), VehicleID: v.ID, Kind: kind, Workshop: workshops[(i+j)%len(workshops)], At: at, State: "DONE", Cost: math.Round(works[kind].cost*(0.9+rng.Float64()*0.25)/10) * 10, Odometer: int(km) - (j+1)*14000, Note: works[kind].name}).Error; err != nil {
					return err
				}
			}
		}
		for i, d := range sample.Drivers() {
			until := now.AddDate(1+i%5, i%11, i%27)
			medical := now.AddDate(0, 3+i%20, i%25)
			if i == 7 || i == 33 {
				medical = now.AddDate(0, 0, 12+i%5)
			}
			if i == 20 {
				until = now.AddDate(0, 0, 24)
			}
			v := d.Vehicle
			mail := strings.ReplaceAll(paper.Plain(d.Name), " ", ".") + "@waybill.example"
			if err := tx.Create(&driver{ID: d.ID, Name: d.Name, Phone: d.Phone, Email: mail, Home: d.Home, Off: d.Off, VehicleID: &v, Cold: d.Cold, Hazard: d.Hazard, Since: now.AddDate(-1-i%9, -i%12, 0), Licence: fmt.Sprintf("C %02d %06d", 10+i%70, 110200+i*773), LicenceUntil: until, MedicalUntil: medical, Rating: math.Round((4.3+rng.Float64()*0.7)*10) / 10}).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

var workshops = []string{"Aïn Sebaâ Truck Service", "Tangier Diesel", "Atlas Workshop, Marrakech", "Kénitra Fleet Care"}

// onMoves lets every kilometre count: diesel, brakes, tyres and the next service.
func (s *Service) onMoves(ctx context.Context, e contract.Event, m contract.MovesEvent) error {
	return platform.Once(ctx, s.db, e, func(tx *gorm.DB) error {
		for _, x := range m.Moves {
			fuel := x.Km * dieselPerKm * (0.8 + float64(x.Kg)/60000)
			if err := tx.Exec(`UPDATE vehicles SET odometer = odometer + @km, engine_hours = engine_hours + @hours, brakes = least(brakes + @brake, 100), tyres = least(tyres + @tyre, 100), next_service = next_service - @km,
				fuel = CASE WHEN fuel - @fuel < 16 THEN 97 ELSE fuel - @fuel END WHERE id = @id`, // below 16% the driver fills up
				map[string]any{"km": x.Km, "hours": x.Minutes / 60, "brake": x.Km * brakeWear, "tyre": x.Km * tyreWear, "fuel": math.Mod(fuel, 80), "id": x.VehicleID}).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

// tick finishes planned workshop visits, and tells the others about worn parts.
func (s *Service) tick(ctx context.Context) error {
	db, now := s.db.WithContext(ctx), time.Now().UTC()
	db.Exec("DELETE FROM seen WHERE at < now() - interval '2 days'")
	if s.sample {
		var due []service
		if err := db.Where("state = 'PLANNED' AND at < ?", now.Add(-3*time.Hour)).Find(&due).Error; err != nil {
			return err
		}
		for _, x := range due {
			if err := db.Transaction(func(tx *gorm.DB) error { return s.finish(tx, x) }); err != nil {
				return err
			}
		}
	}
	var rows []vehicle
	if err := db.Where("state <> 'STOPPED' AND (told_at IS NULL OR told_at < ?)", now.AddDate(0, 0, -3)).Find(&rows).Error; err != nil {
		return err
	}
	stats, err := s.stats(ctx)
	if err != nil {
		return nil // freight is not there yet; the next minute is early enough
	}
	byTruck := byVehicle(stats)
	for _, v := range rows {
		planned, err := s.planned(ctx, v.ID)
		if err != nil {
			return err
		}
		for _, f := range forecast(v, byTruck[v.ID].Km, planned) {
			if f.Days > 21 || f.Planned {
				continue
			}
			if err := db.Transaction(func(tx *gorm.DB) error {
				if err := tx.Model(&vehicle{}).Where("id = ?", v.ID).Update("told_at", now).Error; err != nil {
					return err
				}
				return platform.Emit(ctx, tx, contract.VehicleWorn, contract.WornEvent{Vehicle: s.view(v, nil, byTruck[v.ID]), Forecast: f})
			}); err != nil {
				return err
			}
			break
		}
	}
	return nil
}

func (s *Service) finish(tx *gorm.DB, x service) error {
	change := map[string]any{"state": "READY", "told_at": nil}
	switch x.Kind {
	case "BRAKES":
		change["brakes"] = 2
	case "TYRES":
		change["tyres"] = 2
	case "SERVICE":
		change["next_service"], change["battery"] = serviceEvery, 27.6
	}
	if err := tx.Model(&vehicle{}).Where("id = ?", x.VehicleID).Updates(change).Error; err != nil {
		return err
	}
	return tx.Exec("UPDATE services SET state = 'DONE', odometer = (SELECT round(odometer) FROM vehicles WHERE id = vehicle_id) WHERE id = ?", x.ID).Error
}

func (s *Service) planned(ctx context.Context, id string) (map[string]bool, error) {
	var kinds []string
	err := s.db.WithContext(ctx).Model(&service{}).Where("vehicle_id = ? AND state = 'PLANNED'", id).Pluck("kind", &kinds).Error
	out := map[string]bool{}
	for _, k := range kinds {
		out[k] = true
	}
	return out, err
}

func byVehicle(stats map[string]contract.CrewStat) map[string]contract.CrewStat {
	out := map[string]contract.CrewStat{}
	for _, c := range stats {
		if c.VehicleID != "" {
			out[c.VehicleID] = c
		}
	}
	return out
}

// forecast says when a part reaches its limit, from the kilometres of the last month.
func forecast(v vehicle, kmMonth float64, planned map[string]bool) []contract.Forecast {
	daily := max(kmMonth/30, 60)
	part := func(name, kind string, worn, limit, perKm float64) contract.Forecast {
		km := max((limit-worn)/perKm, 0)
		return contract.Forecast{Part: name, Worn: int(math.Round(worn)), Limit: int(limit), Km: int(km), Days: int(km / daily), Cost: works[kind].cost, Planned: planned[kind]}
	}
	out := []contract.Forecast{part("Brake pads", "BRAKES", v.Brakes, brakeLimit, brakeWear), part("Tyres", "TYRES", v.Tyres, tyreLimit, tyreWear)}
	left := max(v.NextService, 0)
	out = append(out, contract.Forecast{Part: "Regular service", Worn: int(100 - left/serviceEvery*100), Limit: 100, Km: int(left), Days: int(left / daily), Cost: works["SERVICE"].cost, Planned: planned["SERVICE"]})
	slices.SortFunc(out, func(a, b contract.Forecast) int { return a.Days - b.Days })
	return out
}

func health(v vehicle) (int, string) {
	h, why := 100.0, ""
	take := func(x float64, text string) {
		if x > 0 {
			h -= x
			if why == "" {
				why = text
			}
		}
	}
	take((v.Brakes-72)*2.2, fmt.Sprintf("Brake pads are %.0f%% worn", v.Brakes))
	take((v.Tyres-76)*2, fmt.Sprintf("Tyres are %.0f%% worn", v.Tyres))
	take((3000-v.NextService)/100, "The regular service is due")
	take((25.6-v.Battery)*20, "The battery is weak")
	h -= v.Brakes*0.06 + v.Tyres*0.05
	return int(max(h, 5)), why
}

func (s *Service) view(v vehicle, d *driver, c contract.CrewStat) contract.Vehicle {
	h, why := health(v)
	x := contract.Vehicle{ID: v.ID, Make: v.Make, Model: v.Model, Year: v.Year, VIN: v.VIN, Plate: v.Plate, State: v.State, Color: v.Color, Cold: v.Cold, Trailer: v.Trailer, Home: town(v.Home), Odometer: int(v.Odometer), EngineHours: int(v.EngineHours), Fuel: int(v.Fuel), Brakes: int(math.Round(v.Brakes)), Tyres: int(math.Round(v.Tyres)),
		Coolant: 21, Battery: math.Round(v.Battery*10) / 10, NextService: int(max(v.NextService, 0)), Health: h, Warning: why, KmMonth: c.Km, Since: v.Since, Near: town(v.Home)}
	if d != nil {
		x.DriverID, x.Driver = d.ID, d.Name
	}
	if v.State == "READY" && c.VehicleID == v.ID {
		x.Near = c.Near
		if c.State == "DRIVING" || c.State == "LOADING" {
			x.State, x.Shipment = "MOVING", c.Shipment
			x.Coolant = 84 + int(v.Odometer)%7
		}
	}
	return x
}

func (s *Service) vehicles(ctx context.Context, q contract.Query) (contract.Vehicles, error) {
	out := contract.Vehicles{Vehicles: []contract.Vehicle{}, Tallies: []contract.Tally{}}
	var rows []vehicle
	var people []driver
	db := s.db.WithContext(ctx)
	if err := db.Order("id").Find(&rows).Error; err != nil {
		return out, err
	}
	if err := db.Where("vehicle_id IS NOT NULL").Find(&people).Error; err != nil {
		return out, err
	}
	at := map[string]*driver{}
	for i := range people {
		at[*people[i].VehicleID] = &people[i]
	}
	stats, err := s.stats(ctx)
	if err != nil {
		return out, err
	}
	trucks, tally, word := byVehicle(stats), map[string]int{}, paper.Plain(q.Q)
	for _, v := range rows {
		x := s.view(v, at[v.ID], trucks[v.ID])
		if word != "" && !strings.Contains(paper.Plain(x.ID+" "+x.Make+" "+x.Model+" "+x.Plate+" "+x.Driver+" "+x.Home+" "+x.Near), word) {
			continue
		}
		tally[x.State]++
		if x.Warning != "" {
			tally["WARNING"]++
		}
		if q.State == "" || q.State == x.State || q.State == "WARNING" && x.Warning != "" || q.State == "FREE" && x.Driver == "" {
			out.Vehicles = append(out.Vehicles, x)
		}
	}
	for _, k := range []string{"MOVING", "READY", "SERVICE", "STOPPED", "WARNING"} {
		out.Tallies = append(out.Tallies, contract.Tally{Key: k, Count: tally[k]})
	}
	out.Total = len(out.Vehicles)
	return out, nil
}

// crew is what the drivers do right now, by the driver.
type crew map[string]contract.CrewStat

func (s *Service) one(db *gorm.DB, stats crew, id string) (contract.Vehicle, vehicle, error) {
	v, err := platform.First[vehicle](db.Where("id = ?", id), "This truck")
	if err != nil {
		return contract.Vehicle{}, v, err
	}
	var d []driver
	if err := db.Where("vehicle_id = ?", id).Limit(1).Find(&d).Error; err != nil {
		return contract.Vehicle{}, v, err
	}
	c := byVehicle(stats)[id]
	if len(d) == 0 {
		return s.view(v, nil, c), v, nil
	}
	return s.view(v, &d[0], c), v, nil
}

func (s *Service) vehicle(ctx context.Context, in contract.ID) (contract.VehicleFile, error) {
	f := contract.VehicleFile{Services: []contract.Service{}, Hours: []contract.Day{}, Checks: []contract.Check{}}
	stats, err := s.stats(ctx)
	if err != nil {
		return f, err
	}
	x, v, err := s.one(s.db.WithContext(ctx), stats, in.ID)
	if err != nil {
		return f, err
	}
	c := byVehicle(stats)[in.ID]
	f.Vehicle, f.Hours = x, c.Days
	if f.Hours == nil {
		f.Hours = []contract.Day{}
	}
	planned, err := s.planned(ctx, v.ID)
	if err != nil {
		return f, err
	}
	f.Forecast = forecast(v, c.Km, planned)
	var rows []service
	if err := s.db.WithContext(ctx).Where("vehicle_id = ? AND state <> 'CANCELLED'", v.ID).Order("at DESC").Limit(20).Find(&rows).Error; err != nil {
		return f, err
	}
	for _, r := range rows {
		f.Services = append(f.Services, serviceView(r))
	}
	grade := func(label, note string, warn, bad bool) {
		state := "OK"
		if bad {
			state = "BAD"
		} else if warn {
			state = "WARN"
		}
		f.Checks = append(f.Checks, contract.Check{Label: label, Note: note, State: state})
	}
	grade("Brake pads", fmt.Sprintf("%d%% worn", x.Brakes), x.Brakes >= 72, x.Brakes >= brakeLimit)
	grade("Tyres", fmt.Sprintf("%d%% worn", x.Tyres), x.Tyres >= 76, x.Tyres >= tyreLimit)
	grade("Battery", fmt.Sprintf("%.1f V", x.Battery), x.Battery < 25.6, x.Battery < 24.4)
	grade("Coolant", fmt.Sprintf("%d °C", x.Coolant), false, false)
	grade("Regular service", "in "+platform.Thousands(x.NextService)+" km", x.NextService < 3000, x.NextService == 0)
	return f, nil
}

func serviceView(r service) contract.Service {
	return contract.Service{ID: r.ID, VehicleID: r.VehicleID, Kind: r.Kind, Workshop: r.Workshop, At: r.At, State: r.State, Cost: r.Cost, Odometer: r.Odometer, Note: r.Note, By: r.ByWhom}
}

func (s *Service) decode(ctx context.Context, in contract.VIN) (contract.VIN, error) {
	r := vin.Decode(in.VIN, time.Now().Year())
	out := contract.VIN{VIN: r.VIN, Valid: r.Valid, Make: r.Make, Country: r.Country, Year: r.Year, Problem: r.Problem}
	if !r.Valid {
		return out, nil
	}
	var v []vehicle
	err := s.db.WithContext(ctx).Where("vin = ?", r.VIN).Limit(1).Find(&v).Error
	if len(v) > 0 {
		out.Known, out.Problem = v[0].ID, "This truck is already in the fleet as "+v[0].ID+"."
	}
	return out, err
}

func (s *Service) addVehicle(ctx context.Context, in contract.NewVehicle) (contract.Vehicle, error) {
	r := vin.Decode(in.VIN, time.Now().Year())
	home, ok := townID(in.Home)
	plate := strings.ToUpper(strings.TrimSpace(in.Plate))
	switch {
	case !r.Valid:
		return contract.Vehicle{}, contract.Wrong("vin", r.Problem)
	case strings.TrimSpace(in.Make) == "":
		return contract.Vehicle{}, contract.Wrong("make", "Who made this truck?")
	case strings.TrimSpace(in.Model) == "":
		return contract.Vehicle{}, contract.Wrong("model", "Which model is it?")
	case in.Year < 1990 || in.Year > time.Now().Year()+1:
		return contract.Vehicle{}, contract.Wrong("year", "This year does not look right.")
	case len(plate) < 4:
		return contract.Vehicle{}, contract.Wrong("plate", "Write the number on the plate.")
	case !ok:
		return contract.Vehicle{}, contract.Wrong("home", "Choose a town from the list.")
	case in.Odometer < 0 || in.Odometer > 3_000_000:
		return contract.Vehicle{}, contract.Wrong("odometer", "This number of kilometres does not look right.")
	}
	v := vehicle{Make: strings.TrimSpace(in.Make), Model: strings.TrimSpace(in.Model), Year: in.Year, VIN: r.VIN, Plate: plate, Color: "#e8e2d4", State: "READY", Cold: in.Cold, Trailer: strings.TrimSpace(in.Trailer), Home: home, Odometer: float64(in.Odometer), EngineHours: float64(in.Odometer) / 61, Fuel: 80, Battery: 27.6, NextService: serviceEvery, Since: time.Now().UTC()}
	var stats crew
	if in.DriverID != "" {
		var err error
		if stats, err = s.stats(ctx); err != nil {
			return contract.Vehicle{}, err
		}
	}
	var x contract.Vehicle
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Raw("SELECT 'T-' || (coalesce(max(substring(id from 3)::int), 200) + 1) FROM vehicles WHERE id ~ '^T-[0-9]+$'").Scan(&v.ID).Error; err != nil {
			return err
		}
		if v.Trailer == "" {
			v.Trailer = map[bool]string{true: "Fridge trailer ", false: "Curtain trailer "}[v.Cold] + v.ID[2:]
		}
		if err := tx.Create(&v).Error; err != nil {
			if errors.Is(err, gorm.ErrDuplicatedKey) {
				return contract.Conflict("A truck with this vehicle number or plate is already here.")
			}
			return err
		}
		if err := platform.Note(ctx, tx, "fleet", "Added truck "+v.ID+", "+v.Make+" "+v.Model, v.ID); err != nil {
			return err
		}
		x = s.view(v, nil, contract.CrewStat{})
		if err := platform.Emit(ctx, tx, contract.VehicleChanged, x); err != nil || in.DriverID == "" {
			return err
		}
		var err error
		x, err = s.give(ctx, tx, stats, x, in.DriverID)
		return err
	})
	return x, err
}

// tell sends the driver as freight needs to know them: without a truck that runs, they cannot work.
func (s *Service) tell(ctx context.Context, tx *gorm.DB, id string) error {
	d, err := platform.First[driver](tx.Where("id = ?", id), "This driver")
	if err != nil {
		return err
	}
	e := contract.Driver{ID: d.ID, Name: d.Name, Home: d.Home, Cold: d.Cold, State: "READY"}
	if d.Off {
		e.State = "OFF"
	}
	if d.VehicleID != nil {
		v, err := platform.First[vehicle](tx.Where("id = ?", *d.VehicleID), "This truck")
		if err != nil {
			return err
		}
		if v.State == "READY" {
			e.VehicleID, e.Vehicle, e.Cold = v.ID, v.Trailer, d.Cold && v.Cold
		}
	}
	return platform.Emit(ctx, tx, contract.DriverChanged, e)
}

func (s *Service) setState(ctx context.Context, in contract.VehicleState) (contract.Vehicle, error) {
	if !slices.Contains([]string{"READY", "SERVICE", "STOPPED"}, in.State) {
		return contract.Vehicle{}, contract.Wrong("state", "Choose a state.")
	}
	stats, err := s.stats(ctx)
	if err != nil {
		return contract.Vehicle{}, err
	}
	x, _, err := s.one(s.db.WithContext(ctx), stats, in.ID)
	if err != nil {
		return x, err
	}
	if in.State != "READY" && x.State == "MOVING" {
		return x, contract.Conflict("This truck is on the road with " + x.Shipment + ".")
	}
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&vehicle{}).Where("id = ?", in.ID).Update("state", in.State).Error; err != nil {
			return err
		}
		if err := platform.Note(ctx, tx, "fleet", map[string]string{"READY": "Put " + in.ID + " back on the road", "SERVICE": "Sent " + in.ID + " to the workshop", "STOPPED": "Stopped " + in.ID}[in.State], in.ID); err != nil {
			return err
		}
		var err error
		if x, _, err = s.one(tx, stats, in.ID); err != nil {
			return err
		}
		if x.DriverID != "" {
			return s.tell(ctx, tx, x.DriverID)
		}
		return platform.Emit(ctx, tx, contract.VehicleChanged, x)
	})
	return x, err
}

func (s *Service) plan(ctx context.Context, in contract.NewService) (contract.Service, error) {
	w, ok := works[in.Kind]
	if !ok {
		return contract.Service{}, contract.Wrong("kind", "What does the workshop have to do?")
	}
	at, err := time.ParseInLocation("2006-01-02 15:04", in.Day+" "+in.Time, s.zone)
	if err != nil {
		return contract.Service{}, contract.Wrong("day", "Choose a day and a time.")
	}
	if at.Before(time.Now()) {
		return contract.Service{}, contract.Wrong("day", "This time is in the past.")
	}
	if strings.TrimSpace(in.Workshop) == "" {
		in.Workshop = workshops[0]
	}
	row := service{ID: bus.NewID(), VehicleID: in.ID, Kind: in.Kind, Workshop: strings.TrimSpace(in.Workshop), At: at.UTC(), State: "PLANNED", Cost: w.cost, Note: strings.TrimSpace(in.Note), ByWhom: bus.WhoIs(ctx).Name}
	if row.Note == "" {
		row.Note = w.name
	}
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		v, err := platform.First[vehicle](tx.Where("id = ?", in.ID), "This truck")
		if err != nil {
			return err
		}
		row.Odometer = int(v.Odometer)
		var n int64
		if err := tx.Model(&service{}).Where("vehicle_id = ? AND kind = ? AND state = 'PLANNED'", in.ID, in.Kind).Count(&n).Error; err != nil {
			return err
		}
		if n > 0 {
			return contract.Conflict(w.name + " is already planned for " + in.ID + ".")
		}
		if err := tx.Create(&row).Error; err != nil {
			return err
		}
		if err := platform.Note(ctx, tx, "fleet", w.name+" for "+in.ID+" on "+at.Format("Mon 2 Jan"), in.ID); err != nil {
			return err
		}
		return platform.Emit(ctx, tx, contract.ServicePlanned, serviceView(row))
	})
	return serviceView(row), err
}

func (s *Service) closeService(ctx context.Context, in contract.ID) (contract.Done, error) {
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		x, err := platform.First[service](tx.Where("id = ? AND state = 'PLANNED'", in.ID), "This appointment")
		if err != nil {
			return err
		}
		if err := s.finish(tx, x); err != nil {
			return err
		}
		return platform.Note(ctx, tx, "fleet", works[x.Kind].name+" for "+x.VehicleID+" is done", x.VehicleID)
	})
	return contract.Done{Message: "Done. The wear starts again from zero."}, err
}

// handOver gives a truck to another driver. If that driver has one already, it becomes free.
func (s *Service) handOver(ctx context.Context, in contract.GiveVehicle) (contract.Vehicle, error) {
	stats, err := s.stats(ctx)
	if err != nil {
		return contract.Vehicle{}, err
	}
	var x contract.Vehicle
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var err error
		if x, _, err = s.one(tx, stats, in.ID); err != nil {
			return err
		}
		if x.DriverID == in.DriverID {
			return contract.Wrong("driverId", "This driver already has the truck.")
		}
		x, err = s.give(ctx, tx, stats, x, in.DriverID)
		return err
	})
	return x, err
}

// give is the hand-over itself, inside the transaction of the caller. Without a driver, the truck becomes free.
func (s *Service) give(ctx context.Context, tx *gorm.DB, stats crew, x contract.Vehicle, to string) (contract.Vehicle, error) {
	for _, d := range []string{x.DriverID, to} {
		if c := stats[d]; d != "" && (c.State == "DRIVING" || c.State == "LOADING") {
			return x, contract.Conflict("This driver is on the way with " + c.Shipment + ". Please wait until it is delivered.")
		}
	}
	text := "Took " + x.ID + " back from " + x.Driver
	if x.DriverID != "" {
		if err := tx.Model(&driver{}).Where("id = ?", x.DriverID).Update("vehicle_id", nil).Error; err != nil {
			return x, err
		}
	}
	if to != "" {
		d, err := platform.First[driver](tx.Where("id = ?", to), "This driver")
		if err != nil {
			return x, err
		}
		if x.Cold && !d.Cold {
			return x, contract.Wrong("driverId", d.Name+" is not trained for fridge trailers.")
		}
		if err := tx.Model(&driver{}).Where("id = ?", to).Update("vehicle_id", x.ID).Error; err != nil {
			return x, err
		}
		text = "Gave " + x.ID + " to " + d.Name
	}
	for _, d := range []string{to, x.DriverID} {
		if d != "" {
			if err := s.tell(ctx, tx, d); err != nil {
				return x, err
			}
		}
	}
	if err := platform.Note(ctx, tx, "fleet", text, x.ID); err != nil {
		return x, err
	}
	x, _, err := s.one(tx, stats, x.ID)
	return x, err
}
