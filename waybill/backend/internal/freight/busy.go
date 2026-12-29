package freight

import (
	"cmp"
	"context"
	"fmt"
	"math/rand/v2"
	"slices"
	"strings"
	"time"

	"gorm.io/gorm"

	"waybill/internal/contract"
	"waybill/internal/core/roads"
	"waybill/internal/platform"
	"waybill/internal/sample"
)

// This file is the sample company at work. It books loads, plans the drivers
// and lets a road get jammed now and then. A real company never runs it.

const history = 60 * 24 * time.Hour

// Towns, a little away from the motorway exit and away from the sea.
var towns = map[string]roads.Point{
	"casa": {Lat: 33.565, Lng: -7.62}, "tanger": {Lat: 35.728, Lng: -5.875}, "tmed": {Lat: 35.868, Lng: -5.552}, "rabat": {Lat: 33.972, Lng: -6.862}, "kenitra": {Lat: 34.252, Lng: -6.565},
	"agadir": {Lat: 30.392, Lng: -9.53}, "marra": {Lat: 31.65, Lng: -8.03}, "fes": {Lat: 34.028, Lng: -5.018}, "meknes": {Lat: 33.885, Lng: -5.552}, "safi": {Lat: 32.288, Lng: -9.215},
	"jadida": {Lat: 33.225, Lng: -8.49}, "oujda": {Lat: 34.675, Lng: -1.925}, "khour": {Lat: 32.888, Lng: -6.912}, "beni": {Lat: 32.342, Lng: -6.365}, "essa": {Lat: 31.502, Lng: -9.735},
	"lara": {Lat: 35.168, Lng: -6.125}, "skhi": {Lat: 33.848, Lng: -7.03}, "moham": {Lat: 33.68, Lng: -7.375}, "berre": {Lat: 33.268, Lng: -7.58}, "tetouan": {Lat: 35.565, Lng: -5.38}, "settat": {Lat: 33.002, Lng: -7.615},
}

// spot puts a warehouse near the middle of a town, always at the same place for the same name.
func spot(city, name string) roads.Point {
	p, ok := towns[city]
	if !ok {
		x, _ := roads.Load().Place(city)
		p = x.At
	}
	h := int64(0)
	for _, c := range name {
		h = h*31 + int64(c)
	}
	return roads.Point{Lat: p.Lat + float64(luck(h, "lat", 200)-100)/8000, Lng: p.Lng + float64(luck(h, "lng", 200)-100)/7000}
}

// seed makes the company on its first start: customers, crew, and two months of history.
func (s *Service) seed(ctx context.Context) error {
	var n int64
	if err := s.db.WithContext(ctx).Model(&customer{}).Count(&n).Error; err != nil || n > 0 {
		return err
	}
	now, begin := s.now(), time.Now()
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		for i, c := range sample.Customers {
			domain := c.ID + ".example"
			if err := tx.Create(&customer{ID: c.ID, Name: c.Name, Industry: c.Industry, City: c.City, Website: domain, State: "ACTIVE", Owner: owners[i%len(owners)], Since: now.AddDate(0, -8-i*5%40, -i), Terms: c.Terms, Credit: c.Credit, RatePerKm: c.Rate, Color: c.Color}).Error; err != nil {
				return err
			}
			first, _, _ := strings.Cut(strings.TrimPrefix(c.Contact, "Dr. "), " ")
			people := []contact{
				{ID: c.ID + "-1", CustomerID: c.ID, Name: c.Contact, Job: c.Job, Email: strings.ToLower(plain(first)) + "@" + domain, Phone: fmt.Sprintf("+212 5 00 %02d %02d %02d", 10+i, (i*37)%100, (i*71)%100), Main: true},
				{ID: c.ID + "-2", CustomerID: c.ID, Name: "Warehouse office", Job: "Receiving", Email: "warehouse@" + domain, Phone: fmt.Sprintf("+212 5 00 %02d %02d %02d", 40+i, (i*17)%100, (i*29)%100)},
			}
			if err := tx.Create(&people).Error; err != nil {
				return err
			}
			for j, p := range c.Sites {
				at := spot(p.City, c.ID+p.Name)
				if err := tx.Create(&site{ID: fmt.Sprintf("%s-%d", c.ID, j+1), CustomerID: c.ID, Name: p.Name, City: p.City, Address: p.Address, Lat: at.Lat, Lng: at.Lng, Opens: c.Opens, Closes: c.Closes}).Error; err != nil {
					return err
				}
			}
		}
		vehicles := sample.Vehicles()
		for i, d := range sample.Drivers() {
			if err := tx.Create(&crewman{ID: d.ID, Name: d.Name, VehicleID: d.Vehicle, Trailer: vehicles[i].Trailer, Home: d.Home, Cold: d.Cold, Shift: d.Shift, Working: !d.Off}).Error; err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return err
	}
	s.forget()
	if err := s.keepBusy(ctx, now); err != nil {
		return err
	}
	fmt.Println(`{"level":"INFO","msg":"made the sample company","seconds":` + fmt.Sprint(int(time.Since(begin).Seconds())) + `}`)
	return nil
}

var owners = []string{"Amina Belkadi", "Sofia Marrakchi", "Yasmine Tahri"}

// chain is where a driver is after the last trip that is planned.
type chain struct {
	crewman
	free time.Time
	city string
	used time.Duration
}

// keepBusy books and plans loads up to tomorrow night, and fills the time the computer was off.
func (s *Service) keepBusy(ctx context.Context, now time.Time) error {
	w, err := s.world(ctx)
	if err != nil {
		return err
	}
	var crew []crewman
	if err := s.db.WithContext(ctx).Where("working").Order("id").Find(&crew).Error; err != nil {
		return err
	}
	var last []struct {
		DriverID string
		EndsAt   time.Time
		City     string
	}
	if err := s.db.WithContext(ctx).Raw(`SELECT DISTINCT ON (driver_id) driver_id, ends_at, p.city FROM shipments s JOIN sites p ON p.id = s.to_site
		WHERE driver_id <> '' AND state <> 'CANCELLED' ORDER BY driver_id, ends_at DESC`).Scan(&last).Error; err != nil {
		return err
	}
	at := map[string]int{}
	for i, l := range last {
		at[l.DriverID] = i
	}
	var rows []shipment
	for i, c := range crew {
		if c.VehicleID == "" {
			continue
		}
		k := chain{crewman: c, free: now.Add(-history).Add(time.Duration(i*13%24) * time.Hour), city: c.Home}
		if j, ok := at[c.ID]; ok {
			k.free, k.city = last[j].EndsAt, last[j].City
			k.used = 6 * time.Hour // we do not count again: a short trip may still fit, then a rest
		}
		until := now.Add(32 * time.Hour)
		if i%6 == 5 {
			until = now.Add(90 * time.Minute) // these drivers have room for the loads that still wait
		}
		rng := rand.New(rand.NewPCG(uint64(k.free.Unix()), uint64(i)))
		for k.free.Before(until) {
			if r, ok := s.next(w, &k, rng, now); ok {
				rows = append(rows, r)
			}
		}
	}
	slices.SortFunc(rows, func(a, b shipment) int { return cmp.Compare(a.LeavesAt.Unix(), b.LeavesAt.Unix()) })
	open, err := s.openLoads(ctx, w, now)
	if err != nil {
		return err
	}
	for part := range slices.Chunk(append(rows, open...), 400) {
		if err := s.store(ctx, w, part, now); err != nil {
			return err
		}
	}
	return s.keepLoops(ctx, now)
}

func (s *Service) store(ctx context.Context, w *world, rows []shipment, now time.Time) error {
	return s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&rows).Error; err != nil {
			return err
		}
		var papers []paperRow
		for i := range rows {
			r := &rows[i]
			if r.DoneAt != nil && now.Sub(*r.DoneAt) > 21*24*time.Hour {
				continue
			}
			papers = append(papers, newPaper(r, "ORDER", "READY", r.BookedAt))
			if r.LeftAt != nil {
				papers = append(papers, newPaper(r, "NOTE", "READY", *r.LeftAt))
			}
			if r.DoneAt != nil {
				papers = append(papers, s.proofs(r, *r.DoneAt, now)...)
			}
			if r.BookedAt.After(now.Add(-time.Minute)) && r.State == "OPEN" {
				if err := platform.Emit(ctx, tx, contract.ShipmentCreated, s.view(w, *r, now)); err != nil {
					return err
				}
			}
		}
		if len(papers) == 0 {
			return nil
		}
		return tx.CreateInBatches(&papers, 500).Error
	})
}

// next plans one more trip for a driver, or lets them rest until the next day.
func (s *Service) next(w *world, k *chain, rng *rand.Rand, now time.Time) (shipment, bool) {
	type option struct {
		c      sample.Customer
		g      sample.Good
		from   string
		empty  float64
		weight float64
	}
	var options []option
	sum := 0.0
	here := spot(k.city, "")
	for _, reach := range []float64{130, 300, 1000} { // first around here, then further away
		for _, c := range sample.Customers {
			if x, ok := w.customers[c.ID]; !ok || x.State == "PAUSED" {
				continue
			}
			for _, g := range c.Goods {
				from := c.Sites[g.From].City
				if g.Cold && !k.Cold || g.Night && k.Shift < 2 && rng.IntN(3) > 0 || !g.Night && k.Shift == 3 && reach < 1000 {
					continue
				}
				empty := 0.0
				if from != k.city {
					if empty = roads.Distance(here, spot(from, "")) * 1.3; empty > reach {
						continue
					}
				}
				o := option{c, g, from, empty, float64(g.Weight) / (1 + empty/25)}
				if c.Sites[g.To].City == k.Home {
					o.weight *= 1.8 // everybody likes to end the day at home
				}
				options = append(options, o)
				sum += o.weight
			}
		}
		if len(options) > 0 {
			break
		}
	}
	if len(options) == 0 {
		k.free = k.free.Add(24 * time.Hour)
		return shipment{}, false
	}
	pick := rng.Float64() * sum
	o := options[len(options)-1]
	for _, x := range options {
		if pick -= x.weight; pick < 0 {
			o = x
			break
		}
	}
	from, to := w.sites[fmt.Sprintf("%s-%d", o.c.ID, o.g.From+1)], w.sites[fmt.Sprintf("%s-%d", o.c.ID, o.g.To+1)]
	path := s.net.Between(from.at(), to.at(), k.free, roads.Free)
	drive := time.Duration(path.Km()/72*60) * time.Minute
	empty := time.Duration(o.empty/65*60) * time.Minute
	if k.used > 0 && k.used+drive+empty > 9*time.Hour {
		k.rest(rng, s.zone)
		return shipment{}, false
	}
	leave := k.free.Add(empty + loadingFor + time.Duration(5+rng.IntN(35))*time.Minute).Truncate(5 * time.Minute)
	if day := sample.Day(leave, s.zone); !o.g.Night && k.Shift != 3 { // wait until they open. For the night the trailer is loaded before
		opens, closes := clockOn(day, from.Opens), clockOn(day, from.Closes)
		if leave.Before(opens.Add(loadingFor)) && k.Shift != 0 { // the early drivers take a trailer that was loaded the evening before
			leave = opens.Add(loadingFor + time.Duration(rng.IntN(50))*time.Minute).Truncate(5 * time.Minute)
		} else if leave.After(closes) {
			k.rest(rng, s.zone)
			return shipment{}, false
		}
	}
	r := s.book(w, o.c, o.g, from, to, path, leave, rng)
	r.DriverID, r.Driver, r.VehicleID, r.Trailer, r.EmptyKm, r.State = k.ID, k.Name, k.VehicleID, k.Trailer, round(o.empty, 1), "PLANNED"
	if r.BookedAt.After(now) {
		r.BookedAt = now.Add(-time.Duration(rng.IntN(300)) * time.Minute)
	}
	planned := *r.ETA
	if planned.Before(now.Add(-20 * time.Minute)) { // this one is history already
		done := planned.Add(time.Duration(rng.IntN(35)-15) * time.Minute)
		if rng.Float64() < 0.042+o.c.Trouble {
			done = r.DropTo.Add(time.Duration(8+rng.IntN(110)) * time.Minute)
			r.LateWhy = reasons[weighted(rng, reasonWeight)]
		}
		if done.After(now) {
			done = now.Add(-time.Minute)
		}
		left := leave.Add(time.Duration(rng.IntN(9)) * time.Minute)
		r.State, r.LeftAt, r.DoneAt, r.ETA, r.EndsAt, r.KmDone, r.TempNow = "DELIVERED", &left, &done, &done, done.Add(unloading), r.Km, r.TempSet
		r.OnTime, r.LateMinutes = !done.After(r.DropTo), int(done.Sub(r.DropTo).Minutes())
		if r.OnTime {
			r.LateWhy = ""
			if rng.Float64() < 0.03 {
				s.around(&r, from, to, path)
			}
		}
	}
	k.free, k.city, k.used = r.EndsAt, to.City, k.used+drive+empty
	return r, true
}

// around gives a load of the past another way, as if its longest road had been blocked that day.
func (s *Service) around(r *shipment, from, to site, path roads.Path) {
	var long *roads.Road
	for _, step := range path[1 : len(path)-1] {
		if long == nil || step.Road.Km > long.Km {
			long = step.Road
		}
	}
	if long == nil {
		return
	}
	other := s.net.Between(from.at(), to.at(), *r.LeftAt, func(x *roads.Road, _ time.Time) float64 {
		if x.ID == long.ID {
			return 6
		}
		return x.Speed
	})
	var refs []string
	for _, step := range other {
		ref := step.Road.Ref
		if ref != "" && !slices.Contains(refs, ref) && !slices.ContainsFunc(path, func(old roads.Step) bool { return old.Road.Ref == ref }) {
			refs = append(refs, ref)
		}
	}
	if len(refs) == 0 || len(refs) > 2 || other.Km() > path.Km()+60 {
		return
	}
	r.Roads, r.Km, r.KmDone, r.Rerouted = other.IDs(), round(other.Km(), 1), round(other.Km(), 1), strings.Join(refs, " and ")
}

var reasons = []string{"Traffic", "Loading took longer", "Breakdown", "Bad weather", "Waiting at the gate", "Papers were missing"}
var reasonWeight = []int{38, 24, 9, 8, 15, 6}

func weighted(rng *rand.Rand, w []int) int {
	sum := 0
	for _, x := range w {
		sum += x
	}
	n := rng.IntN(sum)
	for i, x := range w {
		if n -= x; n < 0 {
			return i
		}
	}
	return 0
}

func (k *chain) rest(rng *rand.Rand, zone *time.Location) {
	start := []int{120, 420, 780, 1110}[k.Shift%4] + rng.IntN(230)
	day := sample.Day(k.free.Add(11*time.Hour), zone)
	begin := day.Add(time.Duration(start) * time.Minute)
	for begin.Before(k.free.Add(11 * time.Hour)) {
		begin = begin.AddDate(0, 0, 1)
	}
	if begin.In(zone).Weekday() == time.Sunday && rng.IntN(10) < 3 && k.Shift != 3 {
		begin = begin.AddDate(0, 0, 1)
	}
	k.free, k.used = begin, 0
}

func clockOn(day time.Time, hhmm string) time.Time {
	var h, m int
	_, _ = fmt.Sscanf(hhmm, "%d:%d", &h, &m)
	return time.Date(day.Year(), day.Month(), day.Day(), h, m, 0, 0, day.Location())
}

func quarter(t time.Time) time.Time { return t.Round(15 * time.Minute) }

// book makes a shipment out of a customer, a kind of goods and a time.
func (s *Service) book(w *world, c sample.Customer, g sample.Good, from, to site, path roads.Path, leave time.Time, rng *rand.Rand) shipment {
	eta := roads.Trip{Path: path, At: leave}.Arrives(roads.Free).Truncate(time.Minute)
	pallets := g.Low + rng.IntN(g.High-g.Low+1)
	kg := min(int(float64(pallets*g.Kg)*(0.94+rng.Float64()*0.1))/10*10, 24300)
	r := shipment{CustomerID: c.ID, State: "OPEN", Risk: "OK", Priority: "NORMAL", PO: fmt.Sprintf("PO-%d", 20000+rng.IntN(70000)), Goods: g.Name, Pallets: pallets, Kg: kg, Cold: g.Cold, TempSet: g.Temp, TempNow: g.Temp,
		FromSite: from.ID, ToSite: to.ID, Roads: path.IDs(), Km: round(path.Km(), 1), LeavesAt: leave.UTC(), SeenAt: leave.UTC(), RestUntil: time.Unix(0, 0).UTC(), ETA: &eta, EndsAt: eta.Add(unloading), OnTime: true,
		PickupFrom: quarter(leave.Add(-60 * time.Minute)), PickupTo: quarter(leave.Add(30 * time.Minute)), BookedAt: leave.Add(-time.Duration(16+rng.IntN(30)) * time.Hour)}
	r.DropFrom, r.DropTo = quarter(eta.Add(-45*time.Minute)), quarter(eta.Add(time.Duration(30+rng.IntN(60))*time.Minute))
	if g.Cold && (g.Temp > 0 && rng.IntN(4) == 0) || rng.IntN(14) == 0 {
		r.Priority = "HIGH"
	}
	r.Rate = float64(int((450+r.Km*w.customers[c.ID].RatePerKm)*(0.96+rng.Float64()*0.08)/10) * 10)
	r.Cost = cost(r.Km, eta.Sub(leave), g.Cold)
	return r
}

// cost of a trip: diesel, road tolls and wear by the kilometre, the driver by the hour.
func cost(km float64, d time.Duration, cold bool) float64 {
	c := 220 + km*6.4 + d.Hours()*92
	if cold {
		c += km * 0.7
	}
	return round(c, 0)
}

// openLoads keeps some loads without a driver: that is what dispatchers are for.
func (s *Service) openLoads(ctx context.Context, w *world, now time.Time) ([]shipment, error) {
	// Nobody took these in time. The customer asks for the next day instead.
	var old []shipment
	db := s.db.WithContext(ctx)
	if err := db.Where("state = 'OPEN' AND pickup_to < ?", now.Add(20*time.Minute)).Find(&old).Error; err != nil {
		return nil, err
	}
	for _, r := range old {
		d := now.Sub(r.PickupTo).Truncate(24*time.Hour) + 24*time.Hour
		eta := r.ETA.Add(d)
		if err := db.Model(&shipment{}).Where("num = ? AND state = 'OPEN'", r.Num).Updates(map[string]any{"pickup_from": r.PickupFrom.Add(d), "pickup_to": r.PickupTo.Add(d), "drop_from": r.DropFrom.Add(d), "drop_to": r.DropTo.Add(d), "leaves_at": r.LeavesAt.Add(d), "seen_at": r.SeenAt.Add(d), "eta": eta, "ends_at": r.EndsAt.Add(d)}).Error; err != nil {
			return nil, err
		}
		if err := db.Create(&happening{Shipment: r.Num, At: now, Kind: "MOVED", Title: "Pickup moved to the next day", Note: "No driver was found in time.", Who: "Customer"}).Error; err != nil {
			return nil, err
		}
	}
	var open int64
	if err := db.Model(&shipment{}).Where("state = 'OPEN'").Count(&open).Error; err != nil {
		return nil, err
	}
	rng := rand.New(rand.NewPCG(uint64(now.Unix()), 7))
	if open >= 11 || open >= 7 && rng.IntN(12) > 0 {
		return nil, nil
	}
	var rows []shipment
	for int(open)+len(rows) < 9 {
		c := sample.Customers[rng.IntN(len(sample.Customers))]
		g := c.Goods[rng.IntN(len(c.Goods))]
		if w.customers[c.ID].State == "PAUSED" {
			continue
		}
		from, to := w.sites[fmt.Sprintf("%s-%d", c.ID, g.From+1)], w.sites[fmt.Sprintf("%s-%d", c.ID, g.To+1)]
		leave := now.Add(time.Duration(200+rng.IntN(1300)) * time.Minute).Truncate(15 * time.Minute)
		if !g.Night {
			day := sample.Day(leave, s.zone)
			if o := clockOn(day, from.Opens).Add(time.Hour); leave.Before(o) {
				leave = o
			} else if leave.After(clockOn(day, from.Closes)) {
				leave = o.AddDate(0, 0, 1)
			}
		}
		r := s.book(w, c, g, from, to, s.net.Between(from.at(), to.at(), leave, roads.Free), leave, rng)
		r.BookedAt = now.Add(-time.Duration(rng.IntN(50)) * time.Second)
		if len(rows)+int(open) == 0 || open == 0 {
			r.BookedAt = now.Add(-time.Duration(20+rng.IntN(400)) * time.Minute)
		}
		rows = append(rows, r)
	}
	return rows, nil
}

var jamReasons = []string{"An accident, one lane is open", "Road works, one lane is open", "A broken truck blocks a lane"}

// jamSomething makes sure there is a jam that a truck can still drive around,
// so there is always something to decide.
func (s *Service) jamSomething(ctx context.Context, now time.Time) error {
	db := s.db.WithContext(ctx)
	err := s.changeJams(ctx, func(tx *gorm.DB) *gorm.DB { return tx.Where("until <= ?", now).Delete(&jam{}) })
	if err != nil {
		return err
	}
	w, err := s.world(ctx)
	if err != nil {
		return err
	}
	var rows []shipment
	if err := db.Where("state = 'MOVING' AND rerouted = ''").Find(&rows).Error; err != nil {
		return err
	}
	for i := range rows {
		if way, ok := s.net.Detour(w.trip(s.net, &rows[i]), w.speeds); ok && way.Old.After(rows[i].DropTo) && way.Old.Sub(way.New) > 12*time.Minute && way.Decide.After(now.Add(4*time.Minute)) {
			return nil // there is already something to decide
		}
	}
	if len(w.jams) >= 3 {
		return nil
	}
	best, room := jam{}, 12*time.Minute
	for i := range rows {
		t := w.trip(s.net, &rows[i])
		at := t.Path.At(t.Done)
		for _, step := range t.Path[min(at.Step+1, len(t.Path)-1):] {
			r := step.Road
			if _, there := w.jams[r.ID]; there || r.Kind != "motorway" || r.Km < 20 {
				continue
			}
			j := jam{Road: r.ID, Speed: float64(9 + luck(rows[i].Num, r.ID, 6)), Reason: jamReasons[luck(rows[i].Num, "why"+r.ID, len(jamReasons))], Since: now, Until: now.Add(time.Duration(170+luck(rows[i].Num, "until", 90)) * time.Minute)}
			try := &world{sites: w.sites, jams: map[string]jam{r.ID: j}}
			way, ok := s.net.Detour(t, try.speeds)
			if ok && way.Old.After(rows[i].DropTo.Add(10*time.Minute)) && way.Old.Sub(way.New) > 15*time.Minute && way.Decide.Sub(now) > room {
				best, room = j, way.Decide.Sub(now)
			}
		}
	}
	if best.Road == "" {
		return nil
	}
	return s.changeJams(ctx, func(tx *gorm.DB) *gorm.DB { return tx.Create(&best) })
}

// changeJams changes the jams and tells the other services, both or neither.
func (s *Service) changeJams(ctx context.Context, change func(tx *gorm.DB) *gorm.DB) error {
	changed := false
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		done := change(tx)
		if done.Error != nil || done.RowsAffected == 0 {
			return done.Error
		}
		changed = true
		return platform.Emit(ctx, tx, contract.RoadChanged, contract.Empty{})
	})
	if err == nil && changed {
		s.forget()
	}
	return err
}
