package freight

import (
	"context"
	"fmt"
	"math"
	"math/rand/v2"
	"slices"
	"strings"
	"time"

	"gorm.io/gorm"

	"waybill/internal/contract"
	"waybill/internal/core/loops"
	"waybill/internal/core/roads"
	"waybill/internal/platform"
	"waybill/internal/sample"
)

// Quarters of Casablanca, to give every stop an address people know.
var quarters = []struct {
	name     string
	lat, lng float64
}{
	{"Maârif", 33.575, -7.634}, {"Derb Omar", 33.590, -7.604}, {"Aïn Sebaâ", 33.606, -7.540}, {"Sidi Bernoussi", 33.609, -7.500}, {"Sidi Maârouf", 33.522, -7.645}, {"Oasis", 33.553, -7.637}, {"Hay Hassani", 33.560, -7.680},
	{"Bourgogne", 33.600, -7.640}, {"Belvédère", 33.592, -7.585}, {"Roches Noires", 33.602, -7.570}, {"Sidi Othmane", 33.560, -7.565}, {"Aïn Chock", 33.540, -7.600}, {"Lissasfa", 33.530, -7.680}, {"Mers Sultan", 33.577, -7.612}, {"Sidi Moumen", 33.585, -7.515}, {"Ben M'sick", 33.555, -7.582}, {"Moulay Rachid", 33.570, -7.535},
}

var tours = []struct {
	name, driver, vehicle, depot string
	lat, lng                     float64
	start                        string
	shops                        []string
	color                        string
}{
	{"Chilled morning", "Hakim Sefrioui", "V-11", "Marina Market, Aïn Sebaâ", 33.606, -7.545, "06:30", []string{"Marina Express", "Hanout Al Baraka", "Café Atlas", "Hotel Corniche", "Marina City", "Bakery Yasmine", "Snack Oasis", "School kitchen", "Clinic kitchen", "Hanout Nour", "Marina Mini"}, "#d9480f"},
	{"Medicine", "Siham Rahmouni", "V-14", "Zenata Pharma, Sidi Bernoussi", 33.606, -7.503, "08:00", []string{"Pharmacy Al Amal", "Pharmacy du Parc", "Clinic Badr", "Pharmacy Ibn Sina", "Pharmacy des Fleurs", "Hospital store", "Pharmacy Rahma", "Pharmacy Centrale", "Clinic Atlas"}, "#087f5b"},
	{"Drinks", "Lahcen Jabri", "V-19", "Casbah Drinks, Moulay Rachid", 33.568, -7.537, "07:30", []string{"Café Rialto", "Hanout Salam", "Stadium kiosk", "Restaurant Le Phare", "Café Zitoun", "Hotel Médina", "Snack Express", "Hanout Farah", "Beach kiosk", "Café de la Gare"}, "#1098ad"},
}

// keepLoops makes the tours of today and tomorrow. People put the stops in
// the order the orders came in, which is rarely the best one.
func (s *Service) keepLoops(ctx context.Context, now time.Time) error {
	db, streets := s.db.WithContext(ctx), roads.LoadStreets()
	for d := range 2 {
		day := sample.Day(now, s.zone).AddDate(0, 0, d)
		key := day.Format("2006-01-02")
		var n int64
		if err := db.Model(&loopRow{}).Where("day = ?", key).Count(&n).Error; err != nil || n > 0 {
			return err
		}
		for i, t := range tours {
			rng := rand.New(rand.NewPCG(uint64(day.Unix()), uint64(i)))
			id := fmt.Sprintf("R-%s-%d", day.Format("0102"), i+1)
			row := loopRow{ID: id, Day: day, Name: t.name, Driver: t.driver, Vehicle: t.vehicle, Leaves: clockOn(day, t.start), DepotName: t.depot, Lat: t.lat, Lng: t.lng}
			shops := slices.Clone(t.shops)
			rng.Shuffle(len(shops), func(a, b int) { shops[a], shops[b] = shops[b], shops[a] })
			shops = shops[:min(len(shops), 8+rng.IntN(3))]
			var stops []loopStop
			var used []roads.Point
			for j, name := range shops {
				var p roads.Point
				for range 60 { // a crossing that is not too close to the others
					if p = streets.Crossing(rng.IntN(streets.Count())); !slices.ContainsFunc(used, func(u roads.Point) bool { return roads.Distance(u, p) < 1.1 }) {
						break
					}
				}
				used = append(used, p)
				near := slices.MinFunc(quarters, func(a, b struct {
					name     string
					lat, lng float64
				}) int {
					return int(1e6 * (roads.Distance(p, roads.Point{Lat: a.lat, Lng: a.lng}) - roads.Distance(p, roads.Point{Lat: b.lat, Lng: b.lng})))
				})
				opens := row.Leaves.Add(time.Duration(rng.IntN(3)*30) * time.Minute)
				closes := row.Leaves.Add(time.Duration(300+rng.IntN(5)*30) * time.Minute)
				if rng.IntN(4) == 0 { // somebody who only takes goods early
					closes = row.Leaves.Add(time.Duration(90+rng.IntN(3)*30) * time.Minute)
				}
				stops = append(stops, loopStop{ID: fmt.Sprintf("%s-%d", id, j+1), Loop: id, Seq: j, Customer: name, Address: near.name, Color: t.color, Lat: p.Lat, Lng: p.Lng, Opens: opens.In(s.zone).Format("15:04"), Closes: closes.In(s.zone).Format("15:04"), Pallets: 1 + rng.IntN(3), Unload: 8 + rng.IntN(8)})
			}
			if err := db.Transaction(func(tx *gorm.DB) error {
				if err := tx.Create(&row).Error; err != nil {
					return err
				}
				return tx.Create(&stops).Error
			}); err != nil {
				return err
			}
		}
	}
	return db.Where("day < ?", now.AddDate(0, 0, -30)).Delete(&loopRow{}).Error
}

// drawn is a loop with the streets between all its stops.
type drawn struct {
	row    loopRow
	stops  []loopStop
	list   []loops.Stop
	cost   loops.Cost
	drives [][]roads.Drive
}

func (s *Service) draw(row loopRow, stops []loopStop) drawn {
	d := drawn{row: row, stops: stops}
	at := []roads.Point{{Lat: row.Lat, Lng: row.Lng}}
	for _, x := range stops {
		at = append(at, roads.Point{Lat: x.Lat, Lng: x.Lng})
		day := sample.Day(row.Leaves, s.zone)
		d.list = append(d.list, loops.Stop{ID: x.ID, From: clockOn(day, x.Opens), To: clockOn(day, x.Closes), Unload: float64(x.Unload)})
	}
	streets := roads.LoadStreets()
	for _, a := range at {
		row := streets.Drives(a, at)
		var km, min []float64
		for _, x := range row {
			km, min = append(km, x.Km), append(min, x.Minutes)
		}
		d.cost.Km, d.cost.Minutes, d.drives = append(d.cost.Km, km), append(d.cost.Minutes, min), append(d.drives, row)
	}
	return d
}

func (d drawn) plan(order []int, now time.Time) contract.LoopPlan {
	p := loops.Walk(d.list, d.cost, d.row.Leaves, order)
	out := contract.LoopPlan{Km: round(p.Km, 1), Minutes: int(math.Round(p.Minutes)), Fuel: round(p.Km*0.19*12.5, 0), InWindow: p.InWindow, CO2: round(p.Km*0.19*2.64, 1), BackAt: p.Back, Stops: []contract.LoopStop{}, Line: []contract.Point{}}
	here := 0
	for _, v := range p.Visits {
		x := d.stops[v.Stop]
		out.Stops = append(out.Stops, contract.LoopStop{ID: x.ID, Customer: x.Customer, Address: x.Address, Color: x.Color, Lat: x.Lat, Lng: x.Lng, From: x.Opens, To: x.Closes, Pallets: x.Pallets, Arrives: v.Arrives.Truncate(time.Minute), Wait: int(v.Wait), Late: int(math.Ceil(v.Late)), Was: x.Seq + 1,
			Done: now.After(v.Arrives.Add(time.Duration(v.Wait+float64(x.Unload)) * time.Minute))})
		out.Line = append(out.Line, points(d.drives[here][v.Stop+1].Line)...)
		here = v.Stop + 1
	}
	out.Line = append(out.Line, points(d.drives[here][0].Line)...)
	return out
}

func (s *Service) loadLoop(ctx context.Context, id string) (drawn, error) {
	row, err := platform.First[loopRow](s.db.WithContext(ctx).Where("id = ?", id), "This round")
	if err != nil {
		return drawn{}, err
	}
	var stops []loopStop
	if err := s.db.WithContext(ctx).Where("loop = ?", id).Order("seq").Find(&stops).Error; err != nil {
		return drawn{}, err
	}
	return s.draw(row, stops), nil
}

func first(n int) []int {
	order := make([]int, n)
	for i := range order {
		order[i] = i
	}
	return order
}

func (s *Service) loopFile(d drawn, order []int) contract.LoopFile {
	now := s.now()
	f := contract.LoopFile{Now: d.plan(order, now), Why: []string{}}
	fixed := 0
	for _, x := range f.Now.Stops {
		if x.Done {
			fixed++
		}
	}
	f.Better = d.plan(loops.Improve(d.list, d.cost, d.row.Leaves, order, fixed), now)
	f.Loop = loopView(d.row, f.Now, f.Better)
	if n := f.Better.InWindow - f.Now.InWindow; n > 0 {
		f.Why = append(f.Why, plural(n, "more stop is", "more stops are")+" reached before they close")
	}
	if km := f.Now.Km - f.Better.Km; km >= 0.5 {
		f.Why = append(f.Why, fmt.Sprintf("%.1f km shorter, because stops that are close to each other come after each other", km))
	} else if km < -0.5 && len(f.Why) > 0 {
		f.Why = append(f.Why, fmt.Sprintf("It is %.1f km longer, to make those stops in time", -km))
	}
	if m := f.Now.Minutes - f.Better.Minutes; m >= 5 {
		f.Why = append(f.Why, fmt.Sprintf("%s is back %d minutes earlier", strings.Fields(d.row.Driver)[0], m))
	}
	return f
}

func loopView(r loopRow, now, better contract.LoopPlan) contract.Loop {
	late := 0
	for _, x := range now.Stops {
		if x.Late > 0 {
			late++
		}
	}
	return contract.Loop{ID: r.ID, Name: r.Name, Day: r.Day.Format("2006-01-02"), Driver: r.Driver, Vehicle: r.Vehicle, Leaves: r.Leaves, Stops: len(now.Stops), Km: now.Km, SavesKm: round(max(now.Km-better.Km, 0), 1), Late: late, Depot: contract.Place{ID: "depot", Name: r.DepotName, Lat: r.Lat, Lng: r.Lng}}
}

func (s *Service) loops(ctx context.Context, _ contract.Query) (contract.Loops, error) {
	out := contract.Loops{Loops: []contract.Loop{}}
	var rows []loopRow
	if err := s.db.WithContext(ctx).Where("day >= ?", sample.Day(s.now(), s.zone).Format("2006-01-02")).Order("day, id").Limit(12).Find(&rows).Error; err != nil {
		return out, err
	}
	for _, r := range rows {
		d, err := s.loadLoop(ctx, r.ID)
		if err != nil {
			return out, err
		}
		out.Loops = append(out.Loops, s.loopFile(d, first(len(d.stops))).Loop)
	}
	return out, nil
}

func (s *Service) loop(ctx context.Context, in contract.ID) (contract.LoopFile, error) {
	d, err := s.loadLoop(ctx, in.ID)
	if err != nil {
		return contract.LoopFile{}, err
	}
	return s.loopFile(d, first(len(d.stops))), nil
}

// orderLoop tries another order. With Save it becomes the plan of the driver.
func (s *Service) orderLoop(ctx context.Context, in contract.LoopOrder) (contract.LoopFile, error) {
	d, err := s.loadLoop(ctx, in.ID)
	if err != nil {
		return contract.LoopFile{}, err
	}
	order := []int{}
	for _, id := range in.Stops {
		i := slices.IndexFunc(d.stops, func(x loopStop) bool { return x.ID == id })
		if i < 0 || slices.Contains(order, i) {
			return contract.LoopFile{}, contract.Wrong("stops", "These stops do not belong to this round.")
		}
		order = append(order, i)
	}
	if len(order) != len(d.stops) {
		return contract.LoopFile{}, contract.Wrong("stops", "Every stop has to stay on the list.")
	}
	if !in.Save {
		return s.loopFile(d, order), nil
	}
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		for seq, i := range order {
			if err := tx.Model(&loopStop{}).Where("id = ?", d.stops[i].ID).Update("seq", seq).Error; err != nil {
				return err
			}
		}
		return platform.Note(ctx, tx, "routes", "Changed the order of the stops of "+d.row.Name, d.row.ID)
	})
	if err != nil {
		return contract.LoopFile{}, err
	}
	return s.loop(ctx, contract.ID{ID: in.ID})
}

// manifest is the paper the driver takes along.
func (s *Service) manifest(ctx context.Context, in contract.ID) (contract.File, error) {
	d, err := s.loadLoop(ctx, in.ID)
	if err != nil {
		return contract.File{}, err
	}
	p := d.plan(first(len(d.stops)), s.now())
	pdf := newSheet(d.row.Name+", "+d.row.Day.Format("2006-01-02"), fmt.Sprintf("%s, van %s, %d stops, %.1f km. Leaves %s at %s.", d.row.Driver, d.row.Vehicle, len(p.Stops), p.Km, d.row.DepotName, d.row.Leaves.In(s.zone).Format("15:04")))
	pdf.SetFont("Helvetica", "B", 10)
	for _, h := range []struct {
		w float64
		t string
	}{{10, ""}, {62, "Stop"}, {42, "Quarter"}, {20, "Arrives"}, {28, "Open"}, {14, "Pallets"}} {
		pdf.CellFormat(h.w, 8, h.t, "B", 0, "L", false, 0, "")
	}
	pdf.Ln(9)
	pdf.SetFont("Helvetica", "", 10)
	for i, x := range p.Stops {
		for _, c := range []struct {
			w float64
			t string
		}{{10, fmt.Sprint(i + 1)}, {62, x.Customer}, {42, x.Address}, {20, x.Arrives.In(s.zone).Format("15:04")}, {28, x.From + " to " + x.To}, {14, fmt.Sprint(x.Pallets)}} {
			pdf.CellFormat(c.w, 9, pdf.tr(c.t), "B", 0, "L", false, 0, "")
		}
		pdf.Ln(9)
	}
	data, err := pdf.bytes()
	return contract.File{Name: d.row.Name + " " + d.row.Day.Format("2006-01-02") + ".pdf", Type: "application/pdf", Data: data}, err
}
