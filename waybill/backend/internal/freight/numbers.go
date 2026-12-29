package freight

import (
	"context"
	"fmt"
	"math"
	"sort"
	"time"

	"waybill/internal/contract"
	"waybill/internal/sample"
)

// pulse is the state of the company right now.
func (s *Service) pulse(ctx context.Context, _ contract.Empty) (contract.Pulse, error) {
	now, db := s.now(), s.db.WithContext(ctx)
	today := sample.Day(now, s.zone)
	p := contract.Pulse{At: now, Causes: []contract.Tally{}, Hours: []contract.Day{}}
	var n struct{ Active, Moving, Loading, Planned, Open, Late, Risk, Cold int }
	if err := db.Raw(`SELECT count(*) FILTER (WHERE ` + live + `) AS active, count(*) FILTER (WHERE state = 'MOVING') AS moving, count(*) FILTER (WHERE state = 'LOADING') AS loading,
			count(*) FILTER (WHERE state = 'PLANNED') AS planned, count(*) FILTER (WHERE state = 'OPEN') AS open, count(*) FILTER (WHERE state = 'MOVING' AND risk = 'LATE') AS late,
			count(*) FILTER (WHERE state = 'MOVING' AND risk = 'RISK') AS risk, count(*) FILTER (WHERE state = 'MOVING' AND cold) AS cold
		FROM shipments WHERE state <> 'DELIVERED'`).Scan(&n).Error; err != nil {
		return p, err
	}
	p.Active, p.Moving, p.Loading, p.Planned, p.Open, p.Late, p.Risk, p.Cold = n.Active, n.Moving, n.Loading, n.Planned, n.Open, n.Late, n.Risk, n.Cold
	var d struct {
		Today, Before                 int
		OnToday, OnWeek, OnBeforeWeek float64
	}
	if err := db.Raw(`SELECT count(*) FILTER (WHERE done_at >= @today) AS today, count(*) FILTER (WHERE done_at >= @yesterday AND done_at < @same) AS before,
			coalesce(avg(on_time::int) FILTER (WHERE done_at >= @today), 1)::float8 AS on_today, coalesce(avg(on_time::int) FILTER (WHERE done_at >= @week), 1)::float8 AS on_week,
			coalesce(avg(on_time::int) FILTER (WHERE done_at < @week), 1)::float8 AS on_before_week
		FROM shipments WHERE state = 'DELIVERED' AND done_at >= @two`,
		map[string]any{"today": today, "yesterday": today.AddDate(0, 0, -1), "same": now.AddDate(0, 0, -1), "week": now.AddDate(0, 0, -7), "two": now.AddDate(0, 0, -14)}).Scan(&d).Error; err != nil {
		return p, err
	}
	p.DeliveredToday, p.DeliveredBefore, p.OnTimeToday, p.OnTimeWeek, p.OnTimeBefore = d.Today, d.Before, round(d.OnToday, 4), round(d.OnWeek, 4), round(d.OnBeforeWeek, 4)
	if err := db.Raw(`SELECT split_part(late_why, ' on the ', 1) AS key, count(*) AS count FROM shipments WHERE late_why <> '' AND (state = 'MOVING' AND risk = 'LATE' OR state = 'DELIVERED' AND NOT on_time AND done_at >= ?) GROUP BY 1 ORDER BY 2 DESC LIMIT 5`, today).Scan(&p.Causes).Error; err != nil {
		return p, err
	}
	// Deliveries by the hour: done today, and still expected today.
	var by []struct {
		H          int
		Done, Come int
	}
	if err := db.Raw(`SELECT extract(hour FROM coalesce(done_at, eta) AT TIME ZONE @zone)::int AS h, count(*) FILTER (WHERE state = 'DELIVERED') AS done, count(*) FILTER (WHERE state <> 'DELIVERED') AS come
		FROM shipments WHERE state <> 'CANCELLED' AND state <> 'OPEN' AND coalesce(done_at, eta) >= @today AND coalesce(done_at, eta) < @end GROUP BY 1`,
		map[string]any{"zone": s.zone.String(), "today": today, "end": today.AddDate(0, 0, 1)}).Scan(&by).Error; err != nil {
		return p, err
	}
	for h := range 24 {
		x := contract.Day{Day: fmt.Sprintf("%02d:00", h)}
		for _, b := range by {
			if b.H == h {
				x.Value, x.Other = float64(b.Done), float64(b.Come)
			}
		}
		p.Hours = append(p.Hours, x)
	}
	return p, nil
}

type stats struct {
	CustomerID             string
	Loads, Before, Late    int
	OnTime, OnBefore       float64
	Revenue, RevenueBefore float64
	Active                 int
}

// customerStats compares the last thirty days with the thirty days before.
func (s *Service) customerStats(ctx context.Context, days int) (map[string]stats, error) {
	var rows []stats
	err := s.db.WithContext(ctx).Raw(`SELECT customer_id, count(*) FILTER (WHERE done_at >= @from) AS loads, count(*) FILTER (WHERE done_at < @from) AS before, count(*) FILTER (WHERE done_at >= @from AND NOT on_time) AS late,
			coalesce(avg(on_time::int) FILTER (WHERE done_at >= @from), 1)::float8 AS on_time, coalesce(avg(on_time::int) FILTER (WHERE done_at < @from), 1)::float8 AS on_before,
			coalesce(sum(rate) FILTER (WHERE done_at >= @from), 0)::float8 AS revenue, coalesce(sum(rate) FILTER (WHERE done_at < @from), 0)::float8 AS revenue_before,
			count(*) FILTER (WHERE `+live+`) AS active
		FROM shipments WHERE state <> 'CANCELLED' AND (done_at >= @before OR done_at IS NULL) GROUP BY 1`,
		map[string]any{"from": s.now().AddDate(0, 0, -days), "before": s.now().AddDate(0, 0, -2*days)}).Scan(&rows).Error
	out := map[string]stats{}
	for _, r := range rows {
		out[r.CustomerID] = r
	}
	return out, err
}

// customerView adds the numbers and a health score, and says where the score comes from.
func customerView(c customer, x stats) contract.Customer {
	v := contract.Customer{ID: c.ID, Name: c.Name, Industry: c.Industry, City: cityName(c.City), Website: c.Website, State: c.State, Owner: c.Owner, Since: c.Since, Terms: c.Terms, Credit: c.Credit, RatePerKm: c.RatePerKm, Color: c.Color, Note: c.Note,
		Active: x.Active, Delivered: x.Loads, Before: x.Before, OnTime: round(x.OnTime, 4), OnTimeBefore: round(x.OnBefore, 4), Revenue: round(x.Revenue, 0), RevenueBefore: round(x.RevenueBefore, 0)}
	if x.Loads == 0 && x.Before == 0 {
		v.Health, v.OnTime, v.OnTimeBefore, v.Why = 0, 0, 0, "No deliveries yet"
		return v
	}
	late := min((1-x.OnTime)*220, 45)
	less := 0.0
	if x.Before > 4 {
		less = min(max(1-float64(x.Loads)/float64(x.Before), 0)*70, 35)
	}
	v.Health = int(math.Round(max(100-late-less, 5)))
	switch {
	case late >= less && late > 12:
		v.Why = fmt.Sprintf("%d of %d deliveries were late", x.Late, x.Loads)
	case less > 8:
		v.Why = fmt.Sprintf("%d loads, down from %d", x.Loads, x.Before)
	case x.Before > 4 && x.Loads > x.Before*6/5:
		v.Why = fmt.Sprintf("%d loads, up from %d", x.Loads, x.Before)
	default:
		v.Why = "Steady, and on time"
	}
	return v
}

func (s *Service) analytics(ctx context.Context, q contract.Query) (contract.Analytics, error) {
	days := q.Days
	if days != 7 && days != 30 {
		days = 14
	}
	now, db := s.now(), s.db.WithContext(ctx)
	first := sample.Day(now, s.zone).AddDate(0, 0, 1-days)
	a := contract.Analytics{Days: days, OnTime: []contract.Day{}, Loads: []contract.Day{}, Money: []contract.Day{}, Lanes: []contract.Lane{}, LateWhy: []contract.Tally{}, Hours: []contract.Tally{}, Customers: []contract.Customer{}}
	args := map[string]any{"from": first, "before": first.AddDate(0, 0, -days), "zone": s.zone.String(), "customer": q.Customer}
	only := " AND (@customer = '' OR s.customer_id = @customer) "
	var by []struct {
		D             string
		Loads, OnTime int
		Rate, Cost    float64
	}
	if err := db.Raw(`SELECT to_char(done_at AT TIME ZONE @zone, 'YYYY-MM-DD') AS d, count(*) AS loads, count(*) FILTER (WHERE on_time) AS on_time, sum(rate)::float8 AS rate, sum(cost)::float8 AS cost
		FROM shipments s WHERE state = 'DELIVERED' AND done_at >= @from`+only+`GROUP BY 1`, args).Scan(&by).Error; err != nil {
		return a, err
	}
	at := map[string]int{}
	for i, x := range by {
		at[x.D] = i
	}
	for i := range days {
		d := first.AddDate(0, 0, i).Format("2006-01-02")
		loads, on, money := contract.Day{Day: d}, contract.Day{Day: d}, contract.Day{Day: d}
		if j, ok := at[d]; ok {
			x := by[j]
			loads.Value, loads.Other = float64(x.OnTime), float64(x.Loads-x.OnTime)
			on.Value, on.Other = round(float64(x.OnTime)/float64(x.Loads)*100, 1), float64(x.Loads)
			money.Value, money.Other = round(x.Rate, 0), round(x.Cost, 0)
		}
		a.Loads, a.OnTime, a.Money = append(a.Loads, loads), append(a.OnTime, on), append(a.Money, money)
	}
	var t [2]struct {
		N                  int
		OnTime, Rate, Cost float64
		Km, Empty, Fuel    float64
	}
	for i, where := range []string{"done_at >= @from", "done_at >= @before AND done_at < @from"} {
		if err := db.Raw(`SELECT count(*) AS n, coalesce(avg(on_time::int), 1)::float8 AS on_time, coalesce(sum(rate), 0)::float8 AS rate, coalesce(sum(cost), 0)::float8 AS cost, coalesce(sum(km), 0) AS km, coalesce(sum(empty_km), 0) AS empty,
			coalesce(sum(km * (0.24 + kg / 24000.0 * 0.10) + empty_km * 0.23), 0) AS fuel FROM shipments s WHERE state = 'DELIVERED' AND `+where+only, args).Scan(&t[i]).Error; err != nil {
			return a, err
		}
	}
	share := func(part, whole float64) float64 { return round(part/max(whole, 1), 4) }
	a.LoadsAll, a.LoadsBefore, a.OnTimeAll, a.OnTimeBefore = t[0].N, t[1].N, round(t[0].OnTime, 4), round(t[1].OnTime, 4)
	a.Revenue, a.RevenueBefore = round(t[0].Rate, 0), round(t[1].Rate, 0)
	a.CostKm, a.CostKmBefore = round(t[0].Cost/max(t[0].Km, 1), 2), round(t[1].Cost/max(t[1].Km, 1), 2)
	a.Empty, a.EmptyBefore = share(t[0].Empty, t[0].Km+t[0].Empty), share(t[1].Empty, t[1].Km+t[1].Empty)
	a.CO2, a.CO2Before = round(t[0].Fuel*2.64/1000, 1), round(t[1].Fuel*2.64/1000, 1) // a litre of diesel makes 2.64 kg

	if err := db.Raw(`SELECT p.city AS "from", d.city AS "to", count(*) AS count, avg(on_time::int)::float8 AS on_time, avg(rate / nullif(km, 0))::float8 AS rate FROM shipments s JOIN sites p ON p.id = s.from_site JOIN sites d ON d.id = s.to_site
		WHERE state = 'DELIVERED' AND done_at >= @from`+only+`GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 8`, args).Scan(&a.Lanes).Error; err != nil {
		return a, err
	}
	for i := range a.Lanes {
		l := &a.Lanes[i]
		l.From, l.To, l.OnTime, l.Rate = cityName(l.From), cityName(l.To), round(l.OnTime, 4), round(l.Rate, 2)
	}
	if err := db.Raw(`SELECT split_part(late_why, ' on the ', 1) AS key, count(*) AS count FROM shipments s WHERE state = 'DELIVERED' AND NOT on_time AND done_at >= @from`+only+`GROUP BY 1 ORDER BY 2 DESC`, args).Scan(&a.LateWhy).Error; err != nil {
		return a, err
	}
	a.LateWhy = group(a.LateWhy)
	if err := db.Raw(`SELECT to_char(done_at AT TIME ZONE @zone, 'ID-HH24') AS key, count(*) AS count FROM shipments s WHERE state = 'DELIVERED' AND done_at >= @from`+only+`GROUP BY 1`, args).Scan(&a.Hours).Error; err != nil {
		return a, err
	}
	w, err := s.world(ctx)
	if err != nil {
		return a, err
	}
	all, err := s.customerStats(ctx, days)
	if err != nil {
		return a, err
	}
	for id, x := range all {
		if q.Customer == "" || q.Customer == id {
			a.Customers = append(a.Customers, customerView(w.customers[id], x))
		}
	}
	sort.Slice(a.Customers, func(i, j int) bool { return a.Customers[i].Revenue > a.Customers[j].Revenue })
	a.Customers = a.Customers[:min(len(a.Customers), 8)]
	return a, nil
}

// group puts the long reasons of live trips under one short word.
func group(in []contract.Tally) []contract.Tally {
	short := func(k string) string {
		for _, r := range reasons {
			if k == r {
				return k
			}
		}
		if len(k) > 26 {
			return "Traffic"
		}
		return "Loading took longer"
	}
	sum := map[string]int{}
	for _, t := range in {
		sum[short(t.Key)] += t.Count
	}
	out := []contract.Tally{}
	for k, n := range sum {
		out = append(out, contract.Tally{Key: k, Count: n})
	}
	sort.Slice(out, func(i, j int) bool {
		return out[i].Count > out[j].Count || out[i].Count == out[j].Count && out[i].Key < out[j].Key
	})
	return out
}

func daysAgo(now time.Time, n int) time.Time { return now.AddDate(0, 0, -n) }
