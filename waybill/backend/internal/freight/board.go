package freight

import (
	"cmp"
	"context"
	"maps"
	"time"

	"gorm.io/gorm"

	"waybill/internal/contract"
	"waybill/internal/core/hours"
	"waybill/internal/core/roads"
	"waybill/internal/platform"
	"waybill/internal/sample"
)

// network is everything the map shows.
func (s *Service) network(ctx context.Context, _ contract.Empty) (contract.Network, error) {
	n := contract.Network{Places: []contract.Place{}, Roads: []contract.Road{}, Trucks: []contract.Truck{}, Sites: []contract.Site{}}
	w, err := s.world(ctx)
	if err != nil {
		return n, err
	}
	now := s.now()
	for _, p := range s.net.Places {
		n.Places = append(n.Places, contract.Place{ID: p.ID, Name: p.Name, Lat: p.At.Lat, Lng: p.At.Lng})
	}
	for _, r := range s.net.Roads {
		n.Roads = append(n.Roads, s.roadView(w, r, now))
	}
	for _, p := range w.sites {
		n.Sites = append(n.Sites, siteView(p))
	}
	var rows []shipment
	if err := s.db.WithContext(ctx).Where("state = 'MOVING'").Order("num").Find(&rows).Error; err != nil {
		return n, err
	}
	for _, r := range rows {
		v := s.view(w, r, now)
		n.Trucks = append(n.Trucks, contract.Truck{Shipment: v.ID, Customer: v.Customer, Driver: v.Driver, Vehicle: v.VehicleID, From: v.Pickup.City, To: v.Drop.City, Lat: v.Lat, Lng: v.Lng, Heading: v.Heading, Speed: v.Speed, State: v.Risk, Progress: v.Progress, Cold: v.Cold})
	}
	return n, nil
}

func (s *Service) roadView(w *world, r *roads.Road, now time.Time) contract.Road {
	v := contract.Road{ID: r.ID, Ref: r.Ref, Kind: r.Kind, From: cityName(r.A), To: cityName(r.B), Km: r.Km, Speed: r.Speed, Line: points(r.Line)}
	if j, ok := w.jams[r.ID]; ok && now.Before(j.Until) {
		v.Jam, v.Speed, v.Reason, v.Until = true, j.Speed, j.Reason, &j.Until
	}
	return v
}

func siteView(p site) contract.Site {
	return contract.Site{ID: p.ID, CustomerID: p.CustomerID, Name: p.Name, City: cityName(p.City), Address: p.Address, Lat: p.Lat, Lng: p.Lng, Opens: p.Opens, Closes: p.Closes, Note: p.Note}
}

// setJam lets a person report a jam, or clear one.
func (s *Service) setJam(ctx context.Context, in contract.NewJam) (contract.Road, error) {
	r, ok := s.net.Road(in.Road)
	if !ok {
		return contract.Road{}, contract.Missing("This road")
	}
	clear, now := in.Minutes <= 0, s.now()
	if !clear && (in.Speed < 5 || in.Speed >= r.Speed) {
		return contract.Road{}, contract.Wrong("speed", "Choose a speed from 5 km/h to the normal speed of this road.")
	}
	w, err := s.world(ctx)
	if err != nil {
		return contract.Road{}, err
	}
	j := jam{Road: r.ID, Speed: in.Speed, Reason: cmp.Or(in.Reason, "Slow traffic"), Since: now, Until: now.Add(time.Duration(min(in.Minutes, 24*60)) * time.Minute)}
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		text, err := "", error(nil)
		if clear {
			text, err = "Cleared the jam", tx.Where("road = ?", r.ID).Delete(&jam{}).Error
		} else {
			text, err = "Reported a jam", tx.Save(&j).Error
		}
		if err != nil {
			return err
		}
		if err := platform.Note(ctx, tx, "roads", text+" on the "+r.Ref+" between "+cityName(r.A)+" and "+cityName(r.B), r.ID); err != nil {
			return err
		}
		return platform.Emit(ctx, tx, contract.RoadChanged, contract.Empty{})
	})
	if err != nil {
		return contract.Road{}, err
	}
	s.forget()
	select {
	case s.wake <- struct{}{}: // look at every arrival again, now
	default:
	}
	after := *w // others read the same world, so this change goes into a copy
	after.jams = maps.Clone(w.jams)
	delete(after.jams, r.ID)
	if !clear {
		after.jams[r.ID] = j
	}
	return s.roadView(&after, r, now), nil
}

// board is drivers against hours, with the loads that still need one.
func (s *Service) board(ctx context.Context, q contract.Query) (contract.Board, error) {
	now := s.now()
	b := contract.Board{From: sample.Day(now, s.zone).UTC(), Crew: []contract.CrewRow{}, Queue: []contract.Shipment{}}
	b.From = b.From.AddDate(0, 0, q.Page)
	b.To = b.From.AddDate(0, 0, min(max(q.Days, 1), 3))
	w, err := s.world(ctx)
	if err != nil {
		return b, err
	}
	crew, trips, err := s.crewNow(ctx, b.From.Add(-14*time.Hour), b.To.Add(24*time.Hour))
	if err != nil {
		return b, err
	}
	for _, c := range crew {
		row := contract.CrewRow{DriverID: c.ID, Driver: c.Name, Vehicle: c.VehicleID, Home: cityName(c.Home), Cold: c.Cold, State: "READY", City: cityName(c.Home), FreeAt: now, Blocks: []contract.Block{}}
		if !c.Working {
			row.State = "OFF"
		}
		mine := trips[c.ID]
		for _, r := range mine {
			if r.EndsAt.After(b.From) && r.LeavesAt.Before(b.To) {
				row.Blocks = append(row.Blocks, block(w, r))
			}
			if !r.LeavesAt.After(now) && r.EndsAt.After(now) || r.State == "MOVING" || r.State == "LOADING" {
				row.State, row.City, row.FreeAt = "DRIVING", cityName(w.sites[r.ToSite].City), r.EndsAt
				if r.State != "MOVING" {
					row.State = "LOADING"
				}
			} else if r.EndsAt.Before(now) {
				row.City = cityName(w.sites[r.ToSite].City)
			}
		}
		used := hours.Used(blocks(mine), now)
		row.HoursUsed, row.HoursLeft = round(used.Hours(), 1), round(max(hours.Daily-used, 0).Hours(), 1)
		if row.State == "READY" && row.HoursLeft < 1 {
			row.State = "RESTING"
		}
		b.Crew = append(b.Crew, row)
	}
	var open []shipment
	if err := s.db.WithContext(ctx).Where("state = 'OPEN'").Order("pickup_from").Limit(60).Find(&open).Error; err != nil {
		return b, err
	}
	for _, r := range open {
		b.Queue = append(b.Queue, s.view(w, r, now))
	}
	return b, nil
}

func block(w *world, r shipment) contract.Block {
	c, h := w.customers[r.CustomerID], blocks([]shipment{r})[0]
	return contract.Block{Shipment: code(r.Num), Customer: c.Name, Color: c.Color, From: cityName(w.sites[r.FromSite].City), To: cityName(w.sites[r.ToSite].City), Start: h.Start, End: h.End, State: r.State, Risk: r.Risk}
}

// crewStats is what the fleet service asks when somebody looks at drivers or trucks.
func (s *Service) crewStats(ctx context.Context, _ contract.Empty) (contract.CrewStats, error) {
	out := contract.CrewStats{Crew: []contract.CrewStat{}}
	now := s.now()
	w, err := s.world(ctx)
	if err != nil {
		return out, err
	}
	var totals []struct {
		DriverID string
		Trips    int
		OnTime   float64
		Km       float64
	}
	db := s.db.WithContext(ctx)
	if err := db.Raw(`SELECT driver_id, count(*) AS trips, avg(on_time::int)::float8 AS on_time, sum(km + empty_km) AS km FROM shipments WHERE state = 'DELIVERED' AND done_at > now() - interval '30 days' AND driver_id <> '' GROUP BY 1`).Scan(&totals).Error; err != nil {
		return out, err
	}
	sum := map[string]int{}
	for i, t := range totals {
		sum[t.DriverID] = i
	}
	crew, trips, err := s.crewNow(ctx, now.AddDate(0, 0, -14), now.Add(24*time.Hour))
	if err != nil {
		return out, err
	}
	for _, c := range crew {
		x := contract.CrewStat{DriverID: c.ID, VehicleID: c.VehicleID, State: "READY", Near: cityName(c.Home), FreeAt: now, OnTime: 1, Days: []contract.Day{}}
		if i, ok := sum[c.ID]; ok {
			x.Trips, x.OnTime, x.Km = totals[i].Trips, round(totals[i].OnTime, 4), round(totals[i].Km, 0)
		}
		if !c.Working {
			x.State = "OFF"
		}
		mine := trips[c.ID]
		all := blocks(mine)
		for i := 13; i >= 0; i-- {
			from := sample.Day(now, s.zone).AddDate(0, 0, -i)
			h := 0.0
			for _, b := range all {
				start, end := later(b.Start, from), earlier(earlier(b.End, from.AddDate(0, 0, 1)), now)
				if end.After(start) {
					h += hours.Block{Start: start, End: end}.Drive().Hours()
				}
			}
			x.Days = append(x.Days, contract.Day{Day: from.Format("2006-01-02"), Value: round(h, 1)})
			if i < 7 {
				x.Week += h
			}
		}
		x.Week, x.Today = round(x.Week, 1), round(hours.Used(all, now).Hours(), 1)
		for _, r := range mine {
			switch {
			case r.State == "MOVING":
				v := s.view(w, r, now)
				x.State, x.Shipment, x.Near, x.FreeAt = "DRIVING", v.ID, v.Near, r.EndsAt
			case r.State == "LOADING" && x.State != "DRIVING":
				x.State, x.Shipment, x.Near, x.FreeAt = "LOADING", code(r.Num), cityName(w.sites[r.FromSite].City), r.EndsAt
			case r.State == "DELIVERED" && x.Shipment == "":
				x.Near = cityName(w.sites[r.ToSite].City)
			}
		}
		if x.State == "READY" && (x.Today > 7.5 || len(all) > 0 && lastEnd(all, now).Add(hours.Resting).After(now) && x.Today > 6) {
			x.State = "RESTING"
		}
		out.Crew = append(out.Crew, x)
	}
	return out, nil
}

func lastEnd(all []hours.Block, now time.Time) time.Time {
	var end time.Time
	for _, b := range all {
		if b.End.Before(now) {
			end = b.End
		}
	}
	return end
}

func earlier(a, b time.Time) time.Time {
	if a.Before(b) {
		return a
	}
	return b
}
