package freight

import (
	"context"
	"errors"
	"fmt"
	"math"
	"regexp"
	"slices"
	"strconv"
	"strings"

	"gorm.io/gorm"

	"waybill/internal/bus"
	"waybill/internal/contract"
	"waybill/internal/core/paper"
	"waybill/internal/core/roads"
	"waybill/internal/platform"
)

func contacts(rows []contact) []contract.Contact {
	out := []contract.Contact{}
	for _, c := range rows {
		out = append(out, contract.Contact{ID: c.ID, Name: c.Name, Job: c.Job, Email: c.Email, Phone: c.Phone, Main: c.Main})
	}
	return out
}

func (s *Service) customers(ctx context.Context, q contract.Query) (contract.Customers, error) {
	out := contract.Customers{Customers: []contract.Customer{}, Tallies: []contract.Tally{}}
	db := s.db.WithContext(ctx)
	var rows []customer
	if err := db.Order("name").Find(&rows).Error; err != nil {
		return out, err
	}
	var main []contact
	if err := db.Where("main").Find(&main).Error; err != nil {
		return out, err
	}
	who := map[string]string{}
	for _, c := range main {
		who[c.CustomerID] = c.Name
	}
	all, err := s.customerStats(ctx, 30)
	if err != nil {
		return out, err
	}
	tally, word := map[string]int{}, strings.ToLower(plain(strings.TrimSpace(q.Q)))
	for _, c := range rows {
		v := customerView(c, all[c.ID])
		v.Contact = who[c.ID]
		if word != "" && !strings.Contains(strings.ToLower(plain(v.Name+" "+v.Industry+" "+v.City+" "+v.Contact)), word) || q.Owner != "" && c.Owner != q.Owner {
			continue
		}
		group := c.State
		if c.State == "ACTIVE" && v.Health > 0 && v.Health < 75 {
			group = "RISK"
		}
		tally[group]++
		if q.State != "" && q.State != group {
			continue
		}
		out.Customers = append(out.Customers, v)
	}
	for _, k := range []string{"ACTIVE", "RISK", "NEW", "PAUSED"} {
		out.Tallies = append(out.Tallies, contract.Tally{Key: k, Count: tally[k]})
	}
	slices.SortStableFunc(out.Customers, func(a, b contract.Customer) int { return int(b.Revenue - a.Revenue) })
	out.Total = len(out.Customers)
	return out, nil
}

func (s *Service) customer(ctx context.Context, in contract.ID) (contract.CustomerFile, error) {
	f := contract.CustomerFile{Lanes: []contract.Lane{}, OnTime: []contract.Day{}, Active: []contract.Shipment{}, Late: []contract.Shipment{}, Papers: []contract.Paper{}, Sites: []contract.Site{}}
	db := s.db.WithContext(ctx)
	c, err := platform.First[customer](db.Where("id = ?", in.ID), "This customer")
	if err != nil {
		return f, err
	}
	all, err := s.customerStats(ctx, 30)
	if err != nil {
		return f, err
	}
	f.Customer = customerView(c, all[c.ID])
	var people []contact
	if err := db.Where("customer_id = ?", c.ID).Order("main DESC, name").Find(&people).Error; err != nil {
		return f, err
	}
	f.Contacts = contacts(people)
	for _, p := range people {
		if p.Main {
			f.Customer.Contact = p.Name
		}
	}
	var places []site
	if err := db.Where("customer_id = ?", c.ID).Order("id").Find(&places).Error; err != nil {
		return f, err
	}
	for _, p := range places {
		f.Sites = append(f.Sites, siteView(p))
	}
	a, err := s.analytics(ctx, contract.Query{Customer: c.ID, Days: 30})
	if err != nil {
		return f, err
	}
	f.Lanes, f.OnTime = a.Lanes, a.OnTime
	active, err := s.shipments(ctx, contract.Query{Customer: c.ID, Size: 12})
	if err != nil {
		return f, err
	}
	late, err := s.shipments(ctx, contract.Query{Customer: c.ID, State: "LATE_DONE", Size: 6})
	if err != nil {
		return f, err
	}
	papers, err := s.papers(ctx, contract.Query{Customer: c.ID, Size: 8})
	if err != nil {
		return f, err
	}
	f.Active, f.Late, f.Papers = active.Shipments, late.Shipments, papers.Papers
	f.Brief = brief(f, a, active.Total, papers.Holds)
	return f, nil
}

// brief is what somebody wants to know before they call this customer. Every line comes from the numbers.
func brief(f contract.CustomerFile, a contract.Analytics, active int, holds float64) []contract.Fact {
	c, out := f.Customer, []contract.Fact{}
	add := func(label, value, tone string) {
		out = append(out, contract.Fact{Label: label, Value: value, Tone: tone})
	}
	if c.Delivered == 0 {
		add("Loads", "No deliveries in the last 30 days. "+plural(active, "load is", "loads are")+" planned or on the road.", "warn")
	} else {
		change, tone := c.Delivered-c.Before, "good"
		text := fmt.Sprintf("%d deliveries in 30 days, the same as before.", c.Delivered)
		if change > 0 {
			text = fmt.Sprintf("%d deliveries in 30 days, %d more than the 30 days before.", c.Delivered, change)
		} else if change < 0 {
			text, tone = fmt.Sprintf("%d deliveries in 30 days, %d fewer than the 30 days before.", c.Delivered, -change), "warn"
		}
		add("Loads", text, tone)
		tone = "good"
		if c.OnTime < 0.92 {
			tone = "bad"
		} else if c.OnTime < 0.95 {
			tone = "warn"
		}
		text = fmt.Sprintf("%.0f%% on time.", c.OnTime*100)
		if len(a.LateWhy) > 0 {
			text += " The usual reason for a late one: " + strings.ToLower(a.LateWhy[0].Key) + "."
		}
		add("On time", text, tone)
	}
	bad := 0
	for _, x := range f.Active {
		if x.State == "MOVING" && x.Risk == "LATE" {
			bad++
		}
	}
	if bad > 0 {
		add("Right now", plural(bad, "load is", "loads are")+" running late. Mention it before they do.", "bad")
	} else {
		add("Right now", plural(active, "load is", "loads are")+" active, and none is late.", "good")
	}
	if holds > 0 {
		add("Money", "Invoices over "+platform.Thousands(int(holds))+" MAD wait for a signed delivery note.", "warn")
	}
	if len(f.Lanes) > 0 {
		l := f.Lanes[0]
		add("Main way", fmt.Sprintf("%s to %s, %d loads, about %.1f MAD per km.", l.From, l.To, l.Count, l.Rate), "")
	}
	return out
}

func plural(n int, one, many string) string {
	if n == 1 {
		return "1 " + one
	}
	if n == 0 {
		return "No " + many
	}
	return strconv.Itoa(n) + " " + many
}

var hhmm = regexp.MustCompile(`^([01]\d|2[0-3]):[0-5]\d$`)
var palette = []string{"#1c7ed6", "#2f8f4e", "#d9480f", "#7048e8", "#c2255c", "#0b7285", "#b08900", "#495057", "#e8590c", "#087f5b"}

func slug(name string) string {
	return strings.Trim(regexp.MustCompile(`[^a-z0-9]+`).ReplaceAllString(strings.ToLower(plain(name)), "-"), "-")
}

func checkCustomer(in *contract.NewCustomer) *contract.Fault {
	for _, p := range []*string{&in.Name, &in.Industry, &in.City, &in.Website, &in.Contact, &in.Job, &in.Email, &in.Phone, &in.Address, &in.Note} {
		*p = strings.TrimSpace(*p)
	}
	switch {
	case len(in.Name) < 2 || len(in.Name) > 80:
		return contract.Wrong("name", "Write the name of the company, 2 to 80 letters.")
	case slug(in.Name) == "":
		return contract.Wrong("name", "The name needs at least one letter or digit.")
	case in.City == "":
		return contract.Wrong("city", "Choose a town.")
	case in.Email != "" && !paper.Mail(in.Email):
		return contract.Wrong("email", "This does not look like an email address.")
	case in.Terms < 0 || in.Terms > 180:
		return contract.Wrong("terms", "Payment terms go from 0 to 180 days.")
	case in.Credit < 0:
		return contract.Wrong("credit", "The credit limit cannot be below zero.")
	case in.RatePerKm < 0 || in.RatePerKm > 200:
		return contract.Wrong("ratePerKm", "This price per kilometre does not look right.")
	case in.Opens != "" && !hhmm.MatchString(in.Opens):
		return contract.Wrong("opens", "Write the time like 08:00.")
	case in.Closes != "" && !hhmm.MatchString(in.Closes):
		return contract.Wrong("closes", "Write the time like 18:00.")
	case in.Opens != "" && in.Closes != "" && in.Closes <= in.Opens:
		return contract.Wrong("closes", "They have to close after they open.")
	}
	return nil
}

func town(name string) (string, bool) {
	want := strings.ToLower(plain(strings.TrimSpace(name)))
	other := map[string]string{"casa": "casa", "tangier": "tanger", "tanger": "tanger", "fez": "fes", "marrakesh": "marra", "marrakech": "marra", "larache": "lara", "kenitra": "kenitra"}
	if id, ok := other[want]; ok {
		return id, true
	}
	for _, p := range roads.Load().Places {
		if strings.ToLower(plain(p.Name)) == want || p.ID == want {
			return p.ID, true
		}
	}
	return "", false
}

func (s *Service) saveCustomer(ctx context.Context, in contract.NewCustomer) (contract.Customer, error) {
	if f := checkCustomer(&in); f != nil {
		return contract.Customer{}, f
	}
	city, ok := town(in.City)
	if !ok {
		return contract.Customer{}, contract.Wrong("city", "Our roads do not reach this town yet. Choose one from the list.")
	}
	var c customer
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var err error
		if in.ID != "" {
			if c, err = platform.First[customer](tx.Where("id = ?", in.ID), "This customer"); err != nil {
				return err
			}
			c.Name, c.Industry, c.City, c.Website, c.Terms, c.Credit, c.Note = in.Name, in.Industry, city, in.Website, in.Terms, in.Credit, in.Note
			if in.RatePerKm > 0 {
				c.RatePerKm = in.RatePerKm
			}
			err = tx.Save(&c).Error
		} else {
			c, err = s.addCustomer(ctx, tx, in, city, "")
		}
		if errors.Is(err, gorm.ErrDuplicatedKey) {
			return contract.Wrong("name", "A customer with this name is already here.")
		}
		if err != nil {
			return err
		}
		v := customerView(c, stats{OnTime: 1, OnBefore: 1})
		if err := platform.Note(ctx, tx, "customers", map[bool]string{true: "Changed ", false: "Added "}[in.ID != ""]+c.Name, c.ID); err != nil {
			return err
		}
		return platform.Emit(ctx, tx, contract.CustomerChanged, v)
	})
	s.forget()
	return customerView(c, stats{OnTime: 1, OnBefore: 1}), err
}

func (s *Service) addCustomer(ctx context.Context, tx *gorm.DB, in contract.NewCustomer, city, batch string) (customer, error) {
	id := slug(in.Name)
	var taken int64
	if err := tx.Model(&customer{}).Where("id = ?", id).Count(&taken).Error; err != nil {
		return customer{}, err
	}
	if taken > 0 {
		id += "-" + bus.NewID()[:4]
	}
	c := customer{ID: id, Name: in.Name, Industry: in.Industry, City: city, Website: in.Website, State: "NEW", Owner: bus.WhoIs(ctx).Name, Since: s.now(), Terms: in.Terms, Credit: in.Credit, RatePerKm: in.RatePerKm, Color: palette[luck(int64(len(id)), id, len(palette))], Note: in.Note, Batch: batch}
	if c.RatePerKm == 0 {
		c.RatePerKm = 12
	}
	if err := tx.Create(&c).Error; err != nil {
		return c, err
	}
	at := spot(city, id)
	p := site{ID: id + "-1", CustomerID: id, Name: "Warehouse", City: city, Address: in.Address, Lat: at.Lat, Lng: at.Lng, Opens: "08:00", Closes: "18:00"}
	if in.Opens != "" {
		p.Opens = in.Opens
	}
	if in.Closes != "" {
		p.Closes = in.Closes
	}
	if err := tx.Create(&p).Error; err != nil {
		return c, err
	}
	if in.Contact != "" || in.Email != "" || in.Phone != "" {
		name := in.Contact
		if name == "" {
			name = "Main contact"
		}
		return c, tx.Create(&contact{ID: id + "-1", CustomerID: id, Name: name, Job: in.Job, Email: in.Email, Phone: in.Phone, Main: true}).Error
	}
	return c, nil
}

// importCustomers looks at a list first and says what it would do. Only with Apply it does it.
func (s *Service) importCustomers(ctx context.Context, in contract.Import) (contract.ImportPlan, error) {
	plan := contract.ImportPlan{Columns: []contract.ColumnMatch{}, Rows: []contract.ImportRow{}}
	if len(in.Text) > 2<<20 {
		return plan, contract.Wrong("text", "This file is too big. Two megabytes are the limit.")
	}
	rows, err := paper.Table(in.Text)
	if err != nil || len(rows) < 2 {
		return plan, contract.Wrong("text", "This is not a list we can read. The first line needs the names of the columns.")
	}
	if len(rows) > 1001 {
		return plan, contract.Wrong("text", "Up to 1,000 customers at a time, please.")
	}
	at := map[string]int{}
	for i, c := range paper.Columns(rows) {
		field, sure := c.Field, c.Sure
		if f, ok := in.Fields[c.Name]; ok { // people know better
			field, sure = f, 100
		}
		if field != "" {
			at[field] = i
		}
		plan.Columns = append(plan.Columns, contract.ColumnMatch{Column: c.Name, Field: field, Sure: sure, Example: c.Example})
	}
	if _, ok := at["name"]; !ok {
		return plan, contract.Wrong("fields", "Which column has the name of the company?")
	}
	var known []customer
	if err := s.db.WithContext(ctx).Select("id", "name").Find(&known).Error; err != nil {
		return plan, err
	}
	have := map[string]bool{}
	for _, c := range known {
		have[paper.Plain(c.Name)] = true
	}
	type ready struct {
		in   contract.NewCustomer
		city string
	}
	var fresh []ready
	for i, row := range rows[1:] {
		get := func(f string) string {
			if j, ok := at[f]; ok && j < len(row) {
				return strings.TrimSpace(row[j])
			}
			return ""
		}
		n := contract.NewCustomer{Name: get("name"), City: get("city"), Industry: get("industry"), Contact: get("contact"), Job: get("job"), Email: get("email"), Phone: get("phone"), Address: get("address"), Website: get("website"), Note: get("note"), Terms: 30}
		if d, ok := paper.Number(get("terms")); ok {
			n.Terms = int(math.Round(d))
		}
		x := contract.ImportRow{Line: i + 2, Name: n.Name, City: n.City, Email: n.Email, State: "NEW"}
		city, reached := town(n.City)
		switch f := checkCustomer(&n); {
		case have[paper.Plain(n.Name)] && n.Name != "":
			x.State = "KNOWN"
			plan.Known++
		case f != nil:
			x.State, x.Problem = "BROKEN", f.Message
			plan.Broken++
		case !reached:
			x.State, x.Problem = "BROKEN", "Our roads do not reach "+n.City+"."
			plan.Broken++
		default:
			have[paper.Plain(n.Name)] = true
			fresh = append(fresh, ready{n, city})
			plan.Fresh++
		}
		plan.Rows = append(plan.Rows, x)
	}
	if !in.Apply || len(fresh) == 0 {
		return plan, nil
	}
	plan.Batch = bus.NewID()
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		for _, r := range fresh {
			if _, err := s.addCustomer(ctx, tx, r.in, r.city, plan.Batch); err != nil {
				return err
			}
		}
		if err := platform.Note(ctx, tx, "customers", "Brought in "+plural(len(fresh), "customer", "customers")+" from a list", ""); err != nil {
			return err
		}
		return platform.Emit(ctx, tx, contract.CustomerChanged, contract.Customer{})
	})
	plan.Applied = err == nil
	s.forget()
	return plan, err
}

func (s *Service) undoImport(ctx context.Context, in contract.ID) (contract.Done, error) {
	if in.ID == "" {
		return contract.Done{}, contract.Missing("This import")
	}
	var n int64
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		res := tx.Where("batch = ? AND NOT EXISTS (SELECT 1 FROM shipments s WHERE s.customer_id = customers.id)", in.ID).Delete(&customer{})
		if n = res.RowsAffected; res.Error != nil {
			return res.Error
		}
		if n == 0 {
			return contract.Missing("This import")
		}
		if err := platform.Note(ctx, tx, "customers", "Took back "+plural(int(n), "imported customer", "imported customers"), ""); err != nil {
			return err
		}
		return platform.Emit(ctx, tx, contract.CustomerChanged, contract.Customer{})
	})
	s.forget()
	return contract.Done{Message: "Took back " + plural(int(n), "customer", "customers") + "."}, err
}
