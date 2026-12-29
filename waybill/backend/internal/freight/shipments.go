package freight

import (
	"cmp"
	"context"
	"fmt"
	"slices"
	"strconv"
	"strings"
	"time"

	"golang.org/x/text/runes"
	"golang.org/x/text/transform"
	"golang.org/x/text/unicode/norm"
	"gorm.io/gorm"

	"unicode"

	"waybill/internal/bus"
	"waybill/internal/contract"
	"waybill/internal/core/hours"
	"waybill/internal/core/load"
	"waybill/internal/core/match"
	"waybill/internal/core/roads"
	"waybill/internal/platform"
)

const live = "state IN ('OPEN','PLANNED','LOADING','MOVING')"

func plain(s string) string {
	s, _, _ = transform.String(transform.Chain(norm.NFD, runes.Remove(runes.In(unicode.Mn)), norm.NFC), s)
	return s
}

func page(q contract.Query, most int) (limit, offset int) {
	limit = q.Size
	if limit <= 0 || limit > most {
		limit = min(25, most)
	}
	return limit, max(q.Page-1, 0) * limit
}

// like protects the signs that mean something to LIKE.
func like(q string) string {
	return "%" + strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(strings.TrimSpace(q)) + "%"
}

func (s *Service) shipments(ctx context.Context, q contract.Query) (contract.Shipments, error) {
	w, err := s.world(ctx)
	if err != nil {
		return contract.Shipments{}, err
	}
	base := func() *gorm.DB {
		db := s.db.WithContext(ctx).Table("shipments s").Joins("JOIN customers c ON c.id = s.customer_id")
		if q.Customer != "" {
			db = db.Where("s.customer_id = ?", q.Customer)
		}
		if q.Driver != "" {
			db = db.Where("s.driver_id = ?", q.Driver)
		}
		if q.Kind == "COLD" {
			db = db.Where("s.cold")
		}
		if t := strings.TrimSpace(q.Q); t != "" {
			db = db.Where(`('WB-' || s.num) ILIKE ? OR s.po ILIKE ? OR c.name ILIKE ? OR s.driver ILIKE ? OR s.goods ILIKE ? OR EXISTS (SELECT 1 FROM sites p WHERE p.id IN (s.from_site, s.to_site) AND p.city = ANY(?))`,
				like(t), like(t), like(t), like(t), like(t), places(t))
		}
		return db
	}
	out := contract.Shipments{Shipments: []contract.Shipment{}}
	if err := base().Select(`CASE WHEN s.state = 'MOVING' AND s.risk <> 'OK' THEN s.risk ELSE s.state END AS key, count(*) AS count`).
		Where("s.state <> 'DELIVERED' OR s.done_at > ?", s.now().AddDate(0, 0, -7)).Group("key").Scan(&out.Tallies).Error; err != nil {
		return out, err
	}
	db, order := base(), "CASE s.risk WHEN 'LATE' THEN 0 WHEN 'RISK' THEN 1 ELSE 2 END, s.leaves_at"
	switch q.State {
	case "":
		db = db.Where("s." + live)
	case "LATE", "RISK":
		db = db.Where("s.state = 'MOVING' AND s.risk = ?", q.State)
	case "MOVING":
		db = db.Where("s.state = 'MOVING' AND s.risk = 'OK'")
	case "TROUBLE":
		db = db.Where("s.state = 'MOVING' AND s.risk <> 'OK'")
	case "ROAD":
		db = db.Where("s.state = 'MOVING'")
	case "DELIVERED":
		db, order = db.Where("s.state = 'DELIVERED'"), "s.done_at DESC"
	case "LATE_DONE":
		db, order = db.Where("s.state = 'DELIVERED' AND NOT s.on_time"), "s.done_at DESC"
	case "ALL":
		order = "s.leaves_at DESC"
	default:
		db = db.Where("s.state = ?", q.State)
	}
	var total int64
	if err := db.Session(&gorm.Session{}).Count(&total).Error; err != nil {
		return out, err
	}
	limit, offset := page(q, 200)
	var rows []shipment
	if err := db.Select("s.*").Order(order).Order("s.num").Limit(limit).Offset(offset).Scan(&rows).Error; err != nil {
		return out, err
	}
	out.Total = int(total)
	now := s.now()
	for _, r := range rows {
		out.Shipments = append(out.Shipments, s.view(w, r, now))
	}
	return out, nil
}

// places finds the towns that match what somebody typed, with or without accents.
func places(t string) textArray {
	ids, t := textArray{}, strings.ToLower(plain(t))
	for _, p := range roads.Load().Places {
		if strings.Contains(strings.ToLower(plain(p.Name)), t) {
			ids = append(ids, p.ID)
		}
	}
	return ids
}

func (s *Service) shipment(ctx context.Context, in contract.ID) (contract.ShipmentFile, error) {
	var f contract.ShipmentFile
	r, err := s.row(ctx, in.ID)
	if err != nil {
		return f, err
	}
	w, err := s.world(ctx)
	if err != nil {
		return f, err
	}
	now, db := s.now(), s.db.WithContext(ctx)
	f.Shipment = s.view(w, r, now)
	t := w.trip(s.net, &r)
	if r.State == "MOVING" {
		t, _ = t.Until(now, w.speeds)
	} else if r.State != "DELIVERED" {
		t.At = later(now, r.LeavesAt)
	}
	total := t.Path.Km()
	if r.State == "DELIVERED" {
		t.Done = total
	}
	f.Line, f.Ahead = points(t.Path.Cut(0, max(t.Done, 0.01))), points(t.Path.Cut(min(t.Done, total-0.01), total))
	f.Legs, f.Jams = s.legs(w, r, t, now)
	for _, p := range load.Place(code(r.Num), r.Pallets, r.Kg) {
		f.Pallets = append(f.Pallets, contract.Pallet{Slot: p.Slot, Kg: p.Kg, Code: fmt.Sprintf("%s/%02d", code(r.Num)[3:], len(f.Pallets)+1), Priority: r.Priority == "HIGH" && luck(r.Num, "first"+strconv.Itoa(p.Slot), 6) == 0})
	}
	f.Axles = axles(code(r.Num), r.Pallets, r.Kg)

	var rows []happening
	if err := db.Where("shipment = ?", r.Num).Order("at").Find(&rows).Error; err != nil {
		return f, err
	}
	f.History = s.story(w, r, rows)
	var people []contact
	if err := db.Where("customer_id = ?", r.CustomerID).Order("main DESC, name").Find(&people).Error; err != nil {
		return f, err
	}
	f.Contacts = contacts(people)
	var papers []paperRow
	if err := db.Omit("data").Where("shipment = ?", r.Num).Order("at").Find(&papers).Error; err != nil {
		return f, err
	}
	f.Papers = []contract.Paper{}
	for _, p := range papers {
		f.Papers = append(f.Papers, s.paperView(w, p, &r))
	}
	var links []link
	if err := db.Where("shipment = ? AND expires_at > now()", r.Num).Order("expires_at DESC").Find(&links).Error; err != nil {
		return f, err
	}
	f.Links = []contract.ShareLink{}
	for _, l := range links {
		f.Links = append(f.Links, contract.ShareLink{Token: l.Token, Shipment: code(r.Num), Path: "/track/" + l.Token, Driver: l.Driver, ExpiresAt: l.ExpiresAt})
	}
	return f, nil
}

func later(a, b time.Time) time.Time {
	if a.After(b) {
		return a
	}
	return b
}

func points(l []roads.Point) []contract.Point {
	out := make([]contract.Point, len(l))
	for i, p := range l {
		out[i] = contract.Point{Lat: round(p.Lat, 5), Lng: round(p.Lng, 5)}
	}
	return out
}

func axles(id string, pallets, kg int) contract.Axles {
	a := load.Weigh(load.Place(id, pallets, kg))
	return contract.Axles{Steer: a.Steer, Drive: a.Drive, Trailer: a.Trailer, Gross: a.Gross, SteerMax: load.SteerMax, DriveMax: load.DriveMax, TrailerMax: load.TrailerMax, GrossMax: load.GrossMax}
}

// legs is the way as a list of towns, with the time at each of them.
func (s *Service) legs(w *world, r shipment, t roads.Trip, now time.Time) ([]contract.Leg, [][]contract.Point) {
	legs, jams, start := []contract.Leg{}, [][]contract.Point{}, 0.0
	from, to := w.sites[r.FromSite], w.sites[r.ToSite]
	for i, step := range t.Path {
		road, end := step.Road, start+step.Road.Km
		l := contract.Leg{Road: road.ID, Ref: road.Ref, Km: round(road.Km, 1), From: cityName(step.From()), To: cityName(step.To()), Passed: end <= t.Done+0.01}
		if i == 0 {
			l.From = from.Name
			if len(t.Path) > 1 {
				l.To = cityName(t.Path[1].From())
			}
		}
		if i == len(t.Path)-1 {
			l.To = to.Name
			if i > 0 {
				l.From = cityName(t.Path[i-1].To())
			}
		}
		if l.Passed {
			// We keep only start and end, so the time in between is spread by the kilometre.
			first, last, all := r.LeavesAt, t.At, max(t.Done, 0.1)
			if r.LeftAt != nil {
				first = *r.LeftAt
			}
			if r.DoneAt != nil {
				last = *r.DoneAt
			}
			l.At = first.Add(time.Duration(float64(last.Sub(first)) * end / all))
		} else {
			l.At = roads.Trip{Path: t.Path[:i+1], Done: t.Done, At: t.At, Wheel: t.Wheel, Rest: t.Rest}.Arrives(w.speeds)
			if j, ok := w.jams[road.ID]; ok && now.Before(j.Until) && r.State != "DELIVERED" {
				l.Jam, l.Slower = true, int(60*(road.Km/j.Speed-road.Km/road.Speed))
				jams = append(jams, points(t.Path.Cut(max(start, t.Done), end)))
			}
		}
		legs = append(legs, l)
		start = end
	}
	return legs, jams
}

// story puts the fixed points of a trip and everything special in one list.
func (s *Service) story(w *world, r shipment, rows []happening) []contract.Happening {
	out := []contract.Happening{{At: r.BookedAt, Kind: "BOOKED", Title: "Booked", Note: r.PO, Who: w.customers[r.CustomerID].Name}}
	if r.LeftAt != nil {
		out = append(out, contract.Happening{At: *r.LeftAt, Kind: "LEFT", Title: "Left " + w.sites[r.FromSite].Name + " in " + cityName(w.sites[r.FromSite].City), Note: fmt.Sprintf("%d pallets, %s kg", r.Pallets, platform.Thousands(r.Kg)), Who: r.Driver})
	}
	if r.DoneAt != nil {
		note := "Inside the delivery window"
		if !r.OnTime {
			note = fmt.Sprintf("%d minutes late. %s.", r.LateMinutes, r.LateWhy)
		}
		out = append(out, contract.Happening{At: *r.DoneAt, Kind: "DELIVERED", Title: "Delivered in " + cityName(w.sites[r.ToSite].City), Note: note, Who: r.Driver})
	}
	for _, h := range rows {
		out = append(out, contract.Happening{At: h.At, Kind: h.Kind, Title: h.Title, Note: h.Note, Who: h.Who, Agent: h.Agent})
	}
	slices.SortStableFunc(out, func(a, b contract.Happening) int { return b.At.Compare(a.At) })
	return out
}

// ---- Booking ----

type booking struct {
	customer         customer
	from, to         site
	pickFrom, pickTo time.Time
	dropFrom, dropTo time.Time
	path             roads.Path
	leave, eta       time.Time
	problem          *contract.Fault
}

func (s *Service) check(ctx context.Context, in contract.NewShipment, w *world) (b booking) {
	wrong := func(field, text string) booking { b.problem = contract.Wrong(field, text); return b }
	var ok bool
	if b.customer, ok = w.customers[in.CustomerID]; !ok {
		return wrong("customerId", "Choose a customer.")
	}
	if b.from, ok = w.sites[in.FromSite]; !ok {
		return wrong("fromSite", "Choose where we pick it up.")
	}
	if b.to, ok = w.sites[in.ToSite]; !ok {
		return wrong("toSite", "Choose where it goes.")
	}
	if b.from.ID == b.to.ID {
		return wrong("toSite", "Pickup and delivery are the same place.")
	}
	at := func(day, clock string) (time.Time, error) {
		return time.ParseInLocation("2006-01-02 15:04", day+" "+clock, s.zone)
	}
	var err error
	if b.pickFrom, err = at(in.Day, in.PickupFrom); err != nil {
		return wrong("day", "Choose the day and time of the pickup.")
	}
	if b.pickTo, err = at(in.Day, in.PickupTo); err != nil || !b.pickTo.After(b.pickFrom) {
		return wrong("pickupTo", "The pickup has to end after it starts.")
	}
	b.leave = b.pickFrom.Add(b.pickTo.Sub(b.pickFrom) / 2)
	b.path = s.net.Between(b.from.at(), b.to.at(), b.leave, roads.Free)
	b.eta = roads.Trip{Path: b.path, At: b.leave}.Arrives(roads.Free).Truncate(time.Minute)
	if in.DropDay != "" || in.DropFrom != "" {
		if b.dropFrom, err = at(in.DropDay, in.DropFrom); err != nil {
			return wrong("dropDay", "Choose the day and time of the delivery.")
		}
		if b.dropTo, err = at(in.DropDay, in.DropTo); err != nil || !b.dropTo.After(b.dropFrom) {
			return wrong("dropTo", "The delivery has to end after it starts.")
		}
	}
	return b
}

// quote answers while somebody fills in the form: how far, how long, what it is worth, and what looks wrong.
func (s *Service) quote(ctx context.Context, in contract.NewShipment) (contract.Quote, error) {
	w, err := s.world(ctx)
	if err != nil {
		return contract.Quote{}, err
	}
	from, ok := w.sites[in.FromSite]
	to, ok2 := w.sites[in.ToSite]
	if !ok || !ok2 || from.ID == to.ID {
		return contract.Quote{Line: []contract.Point{}}, nil
	}
	path := s.net.Between(from.at(), to.at(), s.now(), roads.Free)
	km := path.Km()
	took := roads.Trip{Path: path, At: s.now()}.Arrives(roads.Free).Sub(s.now())
	q := contract.Quote{Km: round(km, 1), Minutes: int(took.Minutes()), Line: points(path.Cut(0, km))}
	if in.Pallets > 0 && in.Kg > 0 {
		q.Axles = axles(in.PO+in.CustomerID, in.Pallets, in.Kg)
	}
	// What did we ask for this way in the last sixty days?
	var past struct {
		N              int
		Low, Mid, High float64
	}
	if err := s.db.WithContext(ctx).Raw(`SELECT count(*) AS n, coalesce(percentile_cont(0.15) WITHIN GROUP (ORDER BY rate), 0) AS low, coalesce(percentile_cont(0.5) WITHIN GROUP (ORDER BY rate), 0) AS mid, coalesce(percentile_cont(0.85) WITHIN GROUP (ORDER BY rate), 0) AS high
		FROM shipments s JOIN sites a ON a.id = s.from_site JOIN sites b ON b.id = s.to_site WHERE a.city = ? AND b.city = ? AND s.cold = ? AND s.booked_at > now() - interval '60 days'`, from.City, to.City, in.Cold).Scan(&past).Error; err != nil {
		return q, err
	}
	rate := 12.0
	if c, ok := w.customers[in.CustomerID]; ok {
		rate = c.RatePerKm
	}
	if in.Cold {
		rate *= 1.08
	}
	q.Loads, q.Low, q.Suggested, q.High = past.N, tens(past.Low), tens(past.Mid), tens(past.High)
	if past.N < 4 {
		q.Suggested = tens(450 + km*rate)
		q.Low, q.High = tens(q.Suggested*0.93), tens(q.Suggested*1.08)
	}
	b := s.check(ctx, in, w)
	if b.problem != nil {
		return q, nil
	}
	late := roads.Trip{Path: b.path, At: b.pickTo}.Arrives(roads.Free)
	better := func(from time.Time) {
		q.BetterFrom, q.BetterTo = quarter(from).In(s.zone).Format("2006-01-02 15:04"), quarter(from.Add(2*time.Hour)).In(s.zone).Format("2006-01-02 15:04")
	}
	switch {
	case !b.dropTo.IsZero() && b.dropTo.Before(b.eta):
		q.Warning = fmt.Sprintf("A truck needs about %s. It would arrive at %s, after the delivery window.", span(took), b.eta.In(s.zone).Format("15:04"))
		better(b.eta.Add(-30 * time.Minute))
	case !b.dropTo.IsZero() && b.dropTo.Before(late):
		q.Warning = "This only works if the truck leaves at the start of the pickup window."
		better(late.Add(-90 * time.Minute))
	case !b.dropFrom.IsZero() && to.Opens != "" && to.Closes != "":
		day := time.Date(b.dropFrom.In(s.zone).Year(), b.dropFrom.In(s.zone).Month(), b.dropFrom.In(s.zone).Day(), 0, 0, 0, 0, s.zone)
		opens, closes := clockOn(day, to.Opens), clockOn(day, to.Closes)
		if b.dropFrom.Before(opens) || b.dropTo.After(closes) {
			q.Warning = fmt.Sprintf("%s takes goods from %s to %s.", to.Name, to.Opens, to.Closes)
			if b.dropFrom.Before(opens) {
				better(opens)
			} else {
				better(closes.Add(-2 * time.Hour))
			}
		}
	}
	return q, nil
}

func tens(x float64) float64 { return float64(int(x/10+0.5) * 10) }

func span(d time.Duration) string {
	m := int(d.Round(time.Minute).Minutes())
	if m < 60 {
		return fmt.Sprintf("%d min", m)
	}
	return fmt.Sprintf("%d h %02d", m/60, m%60)
}

func (s *Service) create(ctx context.Context, in contract.NewShipment) (contract.Shipment, error) {
	var none contract.Shipment
	w, err := s.world(ctx)
	if err != nil {
		return none, err
	}
	b := s.check(ctx, in, w)
	switch {
	case b.problem != nil:
		return none, b.problem
	case b.customer.State == "PAUSED":
		return none, contract.Wrong("customerId", b.customer.Name+" is paused. Start the account again first.")
	case b.pickTo.Before(s.now()):
		return none, contract.Wrong("day", "This pickup is in the past.")
	case b.dropTo.IsZero():
		return none, contract.Wrong("dropDay", "Choose the day and time of the delivery.")
	case b.dropTo.Before(b.pickFrom):
		return none, contract.Wrong("dropDay", "The delivery is before the pickup.")
	case in.Pallets < 1 || in.Pallets > load.Slots:
		return none, contract.Wrong("pallets", "A trailer takes 1 to 26 pallets.")
	case in.Kg < 1:
		return none, contract.Wrong("kg", "How heavy is it?")
	case in.Kg > load.MaxPayload:
		return none, contract.Wrong("kg", "A truck takes at most 24,500 kg.")
	case strings.TrimSpace(in.Goods) == "":
		return none, contract.Wrong("goods", "What is in it?")
	case in.Rate < 0 || in.Rate > 1e6:
		return none, contract.Wrong("rate", "This price does not look right.")
	case in.Cold && (in.TempSet < -30 || in.TempSet > 25):
		return none, contract.Wrong("tempSet", "Choose a temperature from −30 to 25 °C.")
	}
	r := shipment{CustomerID: b.customer.ID, State: "OPEN", Risk: "OK", Priority: "NORMAL", PO: strings.TrimSpace(in.PO), Goods: strings.TrimSpace(in.Goods), Pallets: in.Pallets, Kg: in.Kg, Cold: in.Cold, TempSet: in.TempSet, TempNow: in.TempSet,
		FromSite: b.from.ID, ToSite: b.to.ID, PickupFrom: b.pickFrom, PickupTo: b.pickTo, DropFrom: b.dropFrom, DropTo: b.dropTo, Roads: b.path.IDs(), Km: round(b.path.Km(), 1), LeavesAt: b.leave.UTC(), SeenAt: b.leave.UTC(), RestUntil: time.Unix(0, 0).UTC(),
		ETA: &b.eta, EndsAt: b.eta.Add(unloading), OnTime: true, Rate: in.Rate, Cost: cost(b.path.Km(), b.eta.Sub(b.leave), in.Cold), Instructions: strings.TrimSpace(in.Instructions), BookedAt: s.now()}
	if in.Priority == "HIGH" {
		r.Priority = "HIGH"
	}
	if r.Rate == 0 {
		r.Rate = tens(450 + r.Km*b.customer.RatePerKm)
	}
	var v contract.Shipment
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&r).Error; err != nil {
			return err
		}
		if in.Paper != "" { // the order somebody dropped on the form
			res := tx.Model(&paperRow{}).Where("id = ? AND shipment IS NULL", in.Paper).Updates(map[string]any{"shipment": r.Num, "state": "READY"})
			if res.Error != nil {
				return res.Error
			}
		} else if err := s.storePaper(tx, &r, "ORDER", "READY", s.now(), ""); err != nil {
			return err
		}
		v = s.view(w, r, s.now())
		if err := platform.Note(ctx, tx, "shipments", "Booked "+v.ID+" for "+v.Customer, v.ID); err != nil {
			return err
		}
		return platform.Emit(ctx, tx, contract.ShipmentCreated, v)
	})
	return v, err
}

// ---- Drivers for a load ----

// crewNow loads the crew with their trips around a moment.
func (s *Service) crewNow(ctx context.Context, from, to time.Time) ([]crewman, map[string][]shipment, error) {
	var crew []crewman
	if err := s.db.WithContext(ctx).Order("name").Find(&crew).Error; err != nil {
		return nil, nil, err
	}
	var rows []shipment
	if err := s.db.WithContext(ctx).Where("driver_id <> '' AND state <> 'CANCELLED' AND ends_at > ? AND leaves_at < ?", from, to).Order("leaves_at").Find(&rows).Error; err != nil {
		return nil, nil, err
	}
	trips := map[string][]shipment{}
	for _, r := range rows {
		trips[r.DriverID] = append(trips[r.DriverID], r)
	}
	return crew, trips, nil
}

func blocks(rows []shipment) []hours.Block {
	out := make([]hours.Block, 0, len(rows))
	for _, r := range rows {
		b := hours.Block{Start: r.LeavesAt, End: r.EndsAt}
		if r.LeftAt != nil {
			b.Start = *r.LeftAt
		}
		if r.DoneAt != nil {
			b.End = *r.DoneAt
		} else if r.ETA != nil {
			b.End = *r.ETA
		}
		out = append(out, b)
	}
	return out
}

func (s *Service) candidates(ctx context.Context, in contract.ID) (contract.Candidates, error) {
	out := contract.Candidates{Candidates: []contract.Candidate{}}
	r, err := s.row(ctx, in.ID)
	if err != nil {
		return out, err
	}
	if r.State != "OPEN" && r.State != "PLANNED" {
		return out, contract.Conflict("This load is already on its way.")
	}
	w, err := s.world(ctx)
	if err != nil {
		return out, err
	}
	now := s.now()
	out.Shipment = s.view(w, r, now)
	list, err := s.rank(ctx, w, r, now)
	if err != nil {
		return out, err
	}
	for _, m := range list[:min(len(list), 12)] {
		out.Candidates = append(out.Candidates, contract.Candidate{DriverID: m.ID, Driver: m.Name, Vehicle: m.truck, City: cityName(m.City), FreeAt: m.FreeAt, AwayKm: round(m.AwayKm, 0), HoursLeft: round(m.Left.Hours(), 1), OnTime: m.OnTime, Score: m.Score, Fits: m.Fits, Why: m.Why, But: m.But})
	}
	return out, nil
}

type ranked struct {
	match.Result
	truck string
}

func (s *Service) rank(ctx context.Context, w *world, r shipment, now time.Time) ([]ranked, error) {
	crew, trips, err := s.crewNow(ctx, now.Add(-30*time.Hour), now.Add(72*time.Hour))
	if err != nil {
		return nil, err
	}
	var rates []struct {
		DriverID string
		OnTime   float64
	}
	if err := s.db.WithContext(ctx).Raw(`SELECT driver_id, avg(on_time::int)::float8 AS on_time FROM shipments WHERE state = 'DELIVERED' AND done_at > now() - interval '30 days' GROUP BY 1`).Scan(&rates).Error; err != nil {
		return nil, err
	}
	onTime := map[string]float64{}
	for _, x := range rates {
		onTime[x.DriverID] = x.OnTime
	}
	pick, truck := w.sites[r.FromSite], map[string]string{}
	drivers := make([]match.Driver, 0, len(crew))
	for _, c := range crew {
		if c.ID == r.DriverID {
			continue
		}
		truck[c.ID] = c.VehicleID
		d := match.Driver{ID: c.ID, Name: c.Name, City: c.Home, FreeAt: now, Cold: c.Cold, OnTime: 0.9, Working: c.Working && c.VehicleID != ""}
		if x, ok := onTime[c.ID]; ok {
			d.OnTime = x
		}
		before := []shipment{}
		for _, t := range trips[c.ID] {
			if t.LeavesAt.Before(r.LeavesAt) { // where they are when this load is ready
				d.FreeAt, d.City = later(now, t.EndsAt), w.sites[t.ToSite].City
				before = append(before, t)
			} else if d.NextAt.IsZero() {
				d.NextAt = t.LeavesAt
			}
		}
		if d.City == "" {
			d.City = "casa"
		}
		if d.City != pick.City {
			d.AwayKm = roads.Distance(spot(d.City, ""), pick.at()) * 1.3
		}
		d.Left = hours.Left(blocks(before), r.LeavesAt)
		drivers = append(drivers, d)
	}
	drive := 90 * time.Minute
	if r.ETA != nil {
		drive = hours.Block{Start: r.LeavesAt, End: *r.ETA}.Drive()
	}
	out := []ranked{}
	for _, m := range match.Rank(match.Load{From: r.PickupFrom, To: r.PickupTo, Drive: drive, Cold: r.Cold, PickupCity: cityName(pick.City)}, drivers, now) {
		out = append(out, ranked{m, truck[m.ID]})
	}
	return out, nil
}

func (s *Service) assign(ctx context.Context, in contract.Assign) (contract.Shipment, error) {
	return s.change(ctx, in.ID, func(tx *gorm.DB, w *world, r *shipment) error {
		if r.State != "OPEN" && r.State != "PLANNED" {
			return contract.Conflict("This load is already on its way.")
		}
		if in.DriverID == "" { // take the driver off again
			r.State, r.DriverID, r.Driver, r.VehicleID, r.Trailer = "OPEN", "", "", "", ""
			return s.happened(ctx, tx, r.Num, "ASSIGNED", "The driver was taken off", "")
		}
		list, err := s.rank(ctx, w, *r, s.now())
		if err != nil {
			return err
		}
		i := slices.IndexFunc(list, func(m ranked) bool { return m.ID == in.DriverID })
		if i < 0 {
			return contract.Missing("This driver")
		}
		if m := list[i]; !m.Fits {
			return contract.Conflict(m.Name + " " + m.But + ".")
		}
		var c crewman
		if err := tx.Where("id = ?", in.DriverID).Take(&c).Error; err != nil {
			return err
		}
		title := c.Name + " takes this load"
		if r.Driver != "" {
			title = c.Name + " takes over from " + r.Driver
		}
		r.State, r.DriverID, r.Driver, r.VehicleID, r.Trailer, r.EmptyKm = "PLANNED", c.ID, c.Name, c.VehicleID, c.Trailer, round(list[i].AwayKm, 1)
		if err := s.happened(ctx, tx, r.Num, "ASSIGNED", title, "Truck "+c.VehicleID+". "+strings.Join(list[i].Why, ", ")+"."); err != nil {
			return err
		}
		if err := platform.Note(ctx, tx, "dispatch", "Gave "+code(r.Num)+" to "+c.Name, code(r.Num)); err != nil {
			return err
		}
		return platform.Emit(ctx, tx, contract.ShipmentAssigned, s.view(w, *r, s.now()))
	})
}

// ---- Another way ----

func (s *Service) explain(w *world, r *shipment, way roads.Way) contract.Detour {
	eta, old, decide := way.New.Truncate(time.Minute), way.Old.Truncate(time.Minute), way.Decide.Truncate(time.Second)
	d := contract.Detour{Found: true, Via: way.Via, Km: round(way.Trip.Path.Km(), 1), ExtraKm: round(way.ExtraKm, 1), Saves: int(way.Old.Sub(way.New).Minutes()), ETA: &eta, NowETA: &old, Decide: &decide,
		Inside: !eta.After(r.DropTo), Roads: way.Trip.Path.IDs(), Fuel: round(way.ExtraKm*3.9, 0), LeavesAt: way.Off.Name, JoinsAt: way.On.Name}
	// Only the new part, from where the two ways split.
	km, off, on := 0.0, 0.0, 0.0
	for i, step := range way.Trip.Path {
		if i > 0 && step.From() == way.Off.ID && off == 0 {
			off = km
		}
		km += step.Road.Km
		if step.To() == way.On.ID {
			on = km
		}
	}
	d.Line = points(way.Trip.Path.Cut(off, max(on, off+1)))
	if way.Jam.Road != nil {
		d.JamRef, d.JamFrom, d.JamTo = way.Jam.Road.Ref, cityName(way.Jam.From()), cityName(way.Jam.To())
		if j, ok := w.jams[way.Jam.Road.ID]; ok {
			d.Reason = fmt.Sprintf("%s on the %s between %s and %s", j.Reason, d.JamRef, d.JamFrom, d.JamTo)
		}
	}
	return d
}

func (s *Service) detour(ctx context.Context, in contract.ID) (contract.Detour, error) {
	none := contract.Detour{Roads: []string{}, Line: []contract.Point{}}
	r, err := s.row(ctx, in.ID)
	if err != nil {
		return none, err
	}
	w, err := s.world(ctx)
	if err != nil || r.State != "MOVING" {
		return none, err
	}
	t, _ := w.trip(s.net, &r).Until(s.now(), w.speeds)
	if way, ok := s.net.Detour(t, w.speeds); ok && way.Old.Sub(way.New) >= 5*time.Minute {
		return s.explain(w, &r, way), nil
	}
	return none, nil
}

func (s *Service) reroute(ctx context.Context, in contract.Reroute) (contract.Shipment, error) {
	return s.change(ctx, in.ID, func(tx *gorm.DB, w *world, r *shipment) error {
		if r.State != "MOVING" {
			return contract.Conflict("This truck is not on the road.")
		}
		now := s.now()
		t, _ := w.trip(s.net, r).Until(now, w.speeds)
		way, ok := s.net.Detour(t, w.speeds)
		if !ok {
			return contract.Conflict("There is no quicker way any more. The truck may have passed the exit.")
		}
		d := s.explain(w, r, way)
		r.Roads, r.Rerouted, r.Km = way.Trip.Path.IDs(), d.Via, round(way.Trip.Path.Km(), 1)
		r.KmDone, r.SeenAt, r.Wheel, r.RestUntil = t.Done, t.At, t.Wheel, t.Rest
		r.Cost = round(r.Cost+d.Fuel, 0)
		if err := s.happened(ctx, tx, r.Num, "REROUTED", "New way over the "+d.Via, fmt.Sprintf("Leaves the motorway at %s and comes back at %s. %d minutes earlier, %.0f km more.", d.LeavesAt, d.JoinsAt, d.Saves, d.ExtraKm)); err != nil {
			return err
		}
		if err := platform.Note(ctx, tx, "dispatch", fmt.Sprintf("Sent %s over the %s, %d minutes earlier", code(r.Num), d.Via, d.Saves), code(r.Num)); err != nil {
			return err
		}
		if err := s.judge(ctx, tx, w, r, way.Trip, now); err != nil {
			return err
		}
		return platform.Emit(ctx, tx, contract.ShipmentRerouted, s.view(w, *r, now))
	})
}

// slots offers new delivery windows that the truck can really make.
func (s *Service) slots(ctx context.Context, in contract.ID) (contract.Slots, error) {
	out := contract.Slots{Slots: []contract.Slot{}}
	r, err := s.row(ctx, in.ID)
	if err != nil {
		return out, err
	}
	w, err := s.world(ctx)
	if err != nil {
		return out, err
	}
	if r.State == "DELIVERED" || r.State == "CANCELLED" || r.ETA == nil {
		return out, nil
	}
	to := w.sites[r.ToSite]
	eta := later(*r.ETA, s.now())
	at := eta.Add(10 * time.Minute).Truncate(30 * time.Minute)
	for i := 0; i < 96 && len(out.Slots) < 4; i++ {
		end := at.Add(90 * time.Minute)
		local := at.In(s.zone)
		day := time.Date(local.Year(), local.Month(), local.Day(), 0, 0, 0, 0, s.zone)
		if !at.Before(clockOn(day, to.Opens)) && !end.After(clockOn(day, to.Closes).Add(time.Minute)) && end.After(eta.Add(20*time.Minute)) {
			out.Slots = append(out.Slots, contract.Slot{From: at, To: end, Fits: true})
			at = at.Add(60 * time.Minute)
		}
		at = at.Add(30 * time.Minute)
	}
	return out, nil
}

func (s *Service) rebook(ctx context.Context, in contract.Rebook) (contract.Shipment, error) {
	return s.change(ctx, in.ID, func(tx *gorm.DB, w *world, r *shipment) error {
		if r.State == "DELIVERED" || r.State == "CANCELLED" {
			return contract.Conflict("This load is already finished.")
		}
		if !in.To.After(in.From) || in.To.Sub(in.From) > 24*time.Hour {
			return contract.Wrong("to", "The window has to end after it starts.")
		}
		if in.To.Before(s.now()) {
			return contract.Wrong("from", "This window is in the past.")
		}
		old := r.DropFrom.In(s.zone).Format("15:04") + " to " + r.DropTo.In(s.zone).Format("15:04")
		r.DropFrom, r.DropTo = in.From.UTC(), in.To.UTC()
		note := "It was " + old + "."
		if in.Reason != "" {
			note += " " + in.Reason
		}
		if err := s.happened(ctx, tx, r.Num, "REBOOKED", "New delivery window, "+in.From.In(s.zone).Format("Mon 2 Jan 15:04")+" to "+in.To.In(s.zone).Format("15:04"), note); err != nil {
			return err
		}
		if err := platform.Note(ctx, tx, "dispatch", "Moved the delivery of "+code(r.Num)+" to "+in.From.In(s.zone).Format("Mon 2 Jan 15:04"), code(r.Num)); err != nil {
			return err
		}
		if r.State == "MOVING" {
			t, _ := w.trip(s.net, r).Until(s.now(), w.speeds)
			if err := s.judge(ctx, tx, w, r, t, s.now()); err != nil {
				return err
			}
		}
		return platform.Emit(ctx, tx, contract.ShipmentRebooked, s.view(w, *r, s.now()))
	})
}

func (s *Service) setState(ctx context.Context, in contract.NewState) (contract.Shipment, error) {
	return s.change(ctx, in.ID, func(tx *gorm.DB, w *world, r *shipment) error {
		now := s.now()
		switch {
		case in.State == "MOVING" && (r.State == "PLANNED" || r.State == "LOADING"):
			if err := s.leave(ctx, tx, w, r, now); err != nil {
				return err
			}
			return s.judge(ctx, tx, w, r, w.trip(s.net, r), now)
		case in.State == "DELIVERED" && r.State == "MOVING":
			return s.deliver(ctx, tx, w, r, now, in.Note)
		case in.State == "CANCELLED" && (r.State == "OPEN" || r.State == "PLANNED"):
			r.State = "CANCELLED"
			if err := platform.Note(ctx, tx, "shipments", "Cancelled "+code(r.Num), code(r.Num)); err != nil {
				return err
			}
			return s.happened(ctx, tx, r.Num, "CANCELLED", "Cancelled", in.Note)
		}
		return contract.Conflict("That is not possible for a load in this state.")
	})
}

func (s *Service) addNote(ctx context.Context, in contract.NewNote) (contract.Done, error) {
	if strings.TrimSpace(in.Text) == "" && strings.TrimSpace(in.Title) == "" {
		return contract.Done{}, contract.Wrong("text", "Write something first.")
	}
	r, err := s.row(ctx, in.ID)
	if err != nil {
		return contract.Done{}, err
	}
	err = s.happened(ctx, s.db.WithContext(ctx), r.Num, cmp.Or(in.Kind, "NOTE"), cmp.Or(in.Title, "Note"), strings.TrimSpace(in.Text))
	return contract.Done{Message: "Saved."}, err
}

// ---- Tracking for people without an account ----

func (s *Service) share(ctx context.Context, in contract.Share) (contract.ShareLink, error) {
	r, err := s.row(ctx, in.ID)
	if err != nil {
		return contract.ShareLink{}, err
	}
	if in.Hours < 1 || in.Hours > 24*14 {
		in.Hours = 48
	}
	l := link{Token: bus.NewID(), Shipment: r.Num, Driver: in.Driver, ByWhom: bus.WhoIs(ctx).Name, ExpiresAt: s.now().Add(time.Duration(in.Hours) * time.Hour)}
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&l).Error; err != nil {
			return err
		}
		return s.happened(ctx, tx, r.Num, "SHARED", "Live tracking shared", "The link works until "+l.ExpiresAt.In(s.zone).Format("Mon 2 Jan 15:04")+".")
	})
	return contract.ShareLink{Token: l.Token, Shipment: code(r.Num), Path: "/track/" + l.Token, Driver: l.Driver, ExpiresAt: l.ExpiresAt}, err
}

func (s *Service) stopSharing(ctx context.Context, in contract.Token) (contract.Done, error) {
	err := s.db.WithContext(ctx).Where("token = ?", in.Token).Delete(&link{}).Error
	return contract.Done{Message: "The link does not work any more."}, err
}

func (s *Service) track(ctx context.Context, in contract.Token) (contract.Track, error) {
	l, err := platform.First[link](s.db.WithContext(ctx).Where("token = ? AND expires_at > now()", in.Token), "This tracking link")
	if err != nil {
		return contract.Track{}, contract.Missing("This tracking link")
	}
	r, err := platform.First[shipment](s.db.WithContext(ctx).Where("num = ?", l.Shipment), "This shipment")
	if err != nil {
		return contract.Track{}, err
	}
	w, err := s.world(ctx)
	if err != nil {
		return contract.Track{}, err
	}
	now := s.now()
	v, path := s.view(w, r, now), w.trip(s.net, &r).Path
	t := contract.Track{Shipment: v.ID, Customer: v.Customer, State: v.State, Risk: v.Risk, Pickup: v.Pickup, Drop: v.Drop, ETA: v.ETA, DoneAt: v.DoneAt, Progress: v.Progress, Lat: v.Lat, Lng: v.Lng, Heading: v.Heading, Near: v.Near, Goods: v.Goods, Pallets: v.Pallets, Line: points(path.Cut(0, path.Km())), SeenAt: now, Timezone: s.zone.String()}
	if l.Driver && v.Driver != "" {
		first, _, _ := strings.Cut(v.Driver, " ")
		t.Driver = first
	}
	return t, nil
}

// ---- Search ----

func (s *Service) find(ctx context.Context, q contract.Query) (contract.Hits, error) {
	out := contract.Hits{Hits: []contract.Hit{}}
	if len(strings.TrimSpace(q.Q)) < 2 {
		return out, nil
	}
	list, err := s.shipments(ctx, contract.Query{Q: q.Q, State: "ALL", Size: 6})
	if err != nil {
		return out, err
	}
	for _, x := range list.Shipments {
		out.Hits = append(out.Hits, contract.Hit{Kind: "shipment", ID: x.ID, Title: x.ID, Note: x.Customer + ", " + x.Pickup.City + " to " + x.Drop.City})
	}
	var rows []customer
	if err := s.db.WithContext(ctx).Where("name ILIKE ? OR industry ILIKE ?", like(q.Q), like(q.Q)).Order("name").Limit(5).Find(&rows).Error; err != nil {
		return out, err
	}
	for _, c := range rows {
		out.Hits = append(out.Hits, contract.Hit{Kind: "customer", ID: c.ID, Title: c.Name, Note: c.Industry + ", " + cityName(c.City)})
	}
	return out, nil
}
