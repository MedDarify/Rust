package fleet

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"

	"gorm.io/gorm"

	"waybill/internal/contract"
	"waybill/internal/core/paper"
	"waybill/internal/platform"
)

func (s *Service) driverView(d driver, v *vehicle, c contract.CrewStat) contract.Driver {
	x := contract.Driver{ID: d.ID, Name: d.Name, Phone: d.Phone, Email: d.Email, Home: town(d.Home), State: "READY", Cold: d.Cold, Hazard: d.Hazard, Since: d.Since, Licence: d.Licence, LicenceUntil: d.LicenceUntil, MedicalUntil: d.MedicalUntil, Rating: d.Rating,
		Trips: c.Trips, OnTime: c.OnTime, KmMonth: c.Km, HoursToday: c.Today, HoursWeek: c.Week, Shipment: c.Shipment, Near: c.Near, Note: d.Note}
	if c.State != "" {
		x.State = c.State
	}
	if d.Off {
		x.State = "OFF"
	}
	if x.Near == "" {
		x.Near = town(d.Home)
	}
	if v != nil {
		x.VehicleID, x.Vehicle = v.ID, v.Make+" "+v.Model
	}
	days := func(t time.Time) int { return int(time.Until(t).Hours() / 24) }
	switch {
	case days(d.LicenceUntil) < 0:
		x.Warning = "The licence has run out"
	case days(d.MedicalUntil) < 0:
		x.Warning = "The medical check has run out"
	case days(d.LicenceUntil) < 30:
		x.Warning = fmt.Sprintf("The licence runs out in %d days", days(d.LicenceUntil))
	case days(d.MedicalUntil) < 30:
		x.Warning = fmt.Sprintf("Medical check due in %d days", days(d.MedicalUntil))
	case v == nil:
		x.Warning = "Has no truck"
	}
	return x
}

func (s *Service) drivers(ctx context.Context, q contract.Query) (contract.Drivers, error) {
	out := contract.Drivers{Drivers: []contract.Driver{}, Tallies: []contract.Tally{}}
	db := s.db.WithContext(ctx)
	var rows []driver
	var trucks []vehicle
	if err := db.Order("name").Find(&rows).Error; err != nil {
		return out, err
	}
	if err := db.Find(&trucks).Error; err != nil {
		return out, err
	}
	at := map[string]*vehicle{}
	for i := range trucks {
		at[trucks[i].ID] = &trucks[i]
	}
	stats, err := s.stats(ctx)
	if err != nil {
		return out, err
	}
	tally, word := map[string]int{}, paper.Plain(q.Q)
	for _, d := range rows {
		var v *vehicle
		if d.VehicleID != nil {
			v = at[*d.VehicleID]
		}
		x := s.driverView(d, v, stats[d.ID])
		if word != "" && !strings.Contains(paper.Plain(x.Name+" "+x.ID+" "+x.Home+" "+x.Near+" "+x.VehicleID), word) {
			continue
		}
		group := x.State
		if group == "LOADING" {
			group = "DRIVING"
		}
		tally[group]++
		if x.Warning != "" {
			tally["WARNING"]++
		}
		if q.State == "" || q.State == group || q.State == "WARNING" && x.Warning != "" {
			out.Drivers = append(out.Drivers, x)
		}
	}
	for _, k := range []string{"DRIVING", "READY", "RESTING", "OFF", "WARNING"} {
		out.Tallies = append(out.Tallies, contract.Tally{Key: k, Count: tally[k]})
	}
	if q.Kind == "BEST" {
		slices.SortStableFunc(out.Drivers, func(a, b contract.Driver) int { return int((b.OnTime - a.OnTime) * 1000) })
	}
	out.Total = len(out.Drivers)
	return out, nil
}

func (s *Service) driver(ctx context.Context, in contract.ID) (contract.DriverFile, error) {
	stats, err := s.stats(ctx)
	if err != nil {
		return contract.DriverFile{}, err
	}
	return s.driverFile(s.db.WithContext(ctx), stats, in.ID)
}

func (s *Service) driverFile(db *gorm.DB, stats crew, id string) (contract.DriverFile, error) {
	f := contract.DriverFile{Hours: []contract.Day{}, Checks: []contract.Check{}}
	d, err := platform.First[driver](db.Where("id = ?", id), "This driver")
	if err != nil {
		return f, err
	}
	c := stats[d.ID]
	var v *vehicle
	if d.VehicleID != nil {
		row, err := platform.First[vehicle](db.Where("id = ?", *d.VehicleID), "This truck")
		if err != nil {
			return f, err
		}
		v = &row
		x := s.view(row, &d, c)
		f.Vehicle = &x
	}
	f.Driver = s.driverView(d, v, c)
	if c.Days != nil {
		f.Hours = c.Days
	}
	day := func(label string, t time.Time) {
		left := int(time.Until(t).Hours() / 24)
		x := contract.Check{Label: label, State: "OK", Note: "until " + t.Format("2 Jan 2006")}
		if left < 0 {
			x.State = "BAD"
		} else if left < 30 {
			x.State = "WARN"
		}
		f.Checks = append(f.Checks, x)
	}
	day("Driving licence", d.LicenceUntil)
	day("Medical check", d.MedicalUntil)
	yes := func(label string, ok bool) {
		x := contract.Check{Label: label, State: "OK", Note: "yes"}
		if !ok {
			x.State, x.Note = "WAIT", "no"
		}
		f.Checks = append(f.Checks, x)
	}
	yes("Fridge trailers", d.Cold)
	yes("Dangerous goods", d.Hazard)
	first, _, _ := strings.Cut(d.Name, " ")
	switch {
	case d.Off:
		f.Tip = first + " is off at the moment."
	case c.Week > 45:
		f.Tip = fmt.Sprintf("%s drove %.0f hours in the last seven days. A short day would be good.", first, c.Week)
	case c.Trips >= 8 && c.OnTime >= 0.97:
		f.Tip = fmt.Sprintf("%s is one of the most punctual drivers: %.0f%% on time in %d trips.", first, c.OnTime*100, c.Trips)
	case c.Trips >= 8 && c.OnTime < 0.9:
		f.Tip = fmt.Sprintf("%.0f%% on time in %d trips. Look at the late ones together: were they traffic, or long loading?", c.OnTime*100, c.Trips)
	default:
		f.Tip = fmt.Sprintf("%d trips in 30 days, %.0f%% on time.", c.Trips, c.OnTime*100)
	}
	return f, nil
}

func (s *Service) saveDriver(ctx context.Context, in contract.NewDriver) (contract.Driver, error) {
	var none contract.Driver
	name := strings.TrimSpace(in.Name)
	home, ok := townID(in.Home)
	licence, err1 := time.Parse("2006-01-02", in.LicenceUntil)
	medical, err2 := time.Parse("2006-01-02", in.MedicalUntil)
	digits := 0
	for _, r := range in.Phone {
		if r >= '0' && r <= '9' {
			digits++
		}
	}
	switch {
	case len(name) < 2 || len(name) > 80:
		return none, contract.Wrong("name", "Write the full name.")
	case digits < 8 || len(in.Phone) > 30:
		return none, contract.Wrong("phone", "Write a phone number we can call.")
	case strings.TrimSpace(in.Email) != "" && !paper.Mail(in.Email):
		return none, contract.Wrong("email", "This does not look like an email address.")
	case !ok:
		return none, contract.Wrong("home", "Choose a town from the list.")
	case strings.TrimSpace(in.Licence) == "":
		return none, contract.Wrong("licence", "Write the number of the licence.")
	case err1 != nil:
		return none, contract.Wrong("licenceUntil", "Until when is the licence valid?")
	case licence.Before(time.Now()):
		return none, contract.Wrong("licenceUntil", "This licence has run out.")
	case err2 != nil:
		return none, contract.Wrong("medicalUntil", "Until when is the medical check valid?")
	case medical.Before(time.Now()):
		return none, contract.Wrong("medicalUntil", "This medical check has run out.")
	}
	stats, err := s.stats(ctx)
	if err != nil {
		return none, err
	}
	var f contract.DriverFile
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var d driver
		var err error
		if in.ID != "" {
			if d, err = platform.First[driver](tx.Where("id = ?", in.ID), "This driver"); err != nil {
				return err
			}
		} else {
			d.Since, d.Rating = time.Now().UTC(), 5
			if err := tx.Raw("SELECT 'D-' || (coalesce(max(substring(id from 3)::int), 100) + 1) FROM drivers WHERE id ~ '^D-[0-9]+$'").Scan(&d.ID).Error; err != nil {
				return err
			}
		}
		d.Name, d.Phone, d.Email, d.Home, d.Licence, d.LicenceUntil, d.MedicalUntil, d.Cold, d.Hazard, d.Note = name, strings.TrimSpace(in.Phone), strings.TrimSpace(in.Email), home, strings.TrimSpace(in.Licence), licence, medical, in.Cold, in.Hazard, strings.TrimSpace(in.Note)
		if err := tx.Save(&d).Error; err != nil {
			if errors.Is(err, gorm.ErrDuplicatedKey) {
				return contract.Conflict("This driver is already here.")
			}
			return err
		}
		if err := s.tell(ctx, tx, d.ID); err != nil {
			return err
		}
		if err := platform.Note(ctx, tx, "fleet", map[bool]string{true: "Added driver ", false: "Changed driver "}[in.ID == ""]+d.Name, d.ID); err != nil {
			return err
		}
		if in.VehicleID != "" && (d.VehicleID == nil || *d.VehicleID != in.VehicleID) {
			x, _, err := s.one(tx, stats, in.VehicleID)
			if err != nil {
				return err
			}
			if _, err := s.give(ctx, tx, stats, x, d.ID); err != nil {
				return err
			}
		}
		f, err = s.driverFile(tx, stats, d.ID)
		return err
	})
	return f.Driver, err
}

var licenceNames = map[string]string{"name": "Name", "licence": "Licence number", "licenceUntil": "Licence valid until", "medicalUntil": "Medical check until", "phone": "Phone", "email": "Email", "home": "Town"}

func (s *Service) readLicence(_ context.Context, in contract.ReadPaper) (contract.ReadResult, error) {
	out := contract.ReadResult{Fields: []contract.FilledField{}}
	if len(in.Data) == 0 || len(in.Data) > 5<<20 {
		return out, contract.Wrong("data", "Choose a PDF of up to 5 MB.")
	}
	text, err := paper.Text(in.Data)
	if errors.Is(err, paper.ErrNoText) {
		out.Problem = "This PDF is only a picture, so there is nothing to read. Please type the data in."
		return out, nil
	}
	if err != nil {
		out.Problem = "This file could not be opened as a PDF."
		return out, nil
	}
	for _, f := range paper.Licence(text) {
		v := f.Value
		if f.Name == "home" {
			id, ok := townID(v)
			if !ok {
				continue
			}
			v = town(id)
		}
		out.Fields = append(out.Fields, contract.FilledField{Field: f.Name, Label: licenceNames[f.Name], Value: v, Sure: f.Sure})
	}
	if len(out.Fields) < 2 {
		out.Fields, out.Problem = []contract.FilledField{}, "This does not look like a licence."
	}
	return out, nil
}

func (s *Service) find(ctx context.Context, q contract.Query) (contract.Hits, error) {
	out := contract.Hits{Hits: []contract.Hit{}}
	word := strings.TrimSpace(q.Q)
	if len(word) < 2 {
		return out, nil
	}
	like := "%" + strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(word) + "%"
	var people []driver
	var trucks []vehicle
	db := s.db.WithContext(ctx)
	if err := db.Where("name ILIKE ? OR id ILIKE ?", like, like).Order("name").Limit(5).Find(&people).Error; err != nil {
		return out, err
	}
	if err := db.Where("id ILIKE ? OR plate ILIKE ? OR (make || ' ' || model) ILIKE ?", like, like, like).Order("id").Limit(5).Find(&trucks).Error; err != nil {
		return out, err
	}
	for _, d := range people {
		out.Hits = append(out.Hits, contract.Hit{Kind: "driver", ID: d.ID, Title: d.Name, Note: "Driver, " + town(d.Home)})
	}
	for _, v := range trucks {
		out.Hits = append(out.Hits, contract.Hit{Kind: "vehicle", ID: v.ID, Title: v.ID, Note: v.Make + " " + v.Model + ", " + v.Plate})
	}
	return out, nil
}
