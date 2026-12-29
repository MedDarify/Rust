package freight

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"math"
	"net/http"
	"path/filepath"
	"strings"
	"time"

	"github.com/go-pdf/fpdf"
	"gorm.io/gorm"

	"waybill/internal/bus"
	"waybill/internal/contract"
	"waybill/internal/core/paper"
	"waybill/internal/core/roads"
	"waybill/internal/platform"
)

var paperNames = map[string]string{"ORDER": "Transport order", "NOTE": "Delivery note", "PROOF": "Signed delivery note", "INVOICE": "Invoice", "TEMPERATURE": "Temperature record", "OTHER": "Document"}

func newPaper(r *shipment, kind, state string, at time.Time) paperRow {
	num := r.Num
	return paperRow{ID: strings.ToLower(kind) + "-" + fmt.Sprint(num), Shipment: &num, Kind: kind, State: state, Name: paperNames[kind] + " " + code(num) + ".pdf", At: at, Type: "application/pdf", Bytes: 1600 + luck(num, kind, 900)}
}

func (s *Service) storePaper(tx *gorm.DB, r *shipment, kind, state string, at time.Time, note string) error {
	p := newPaper(r, kind, state, at)
	p.Note = note
	if err := tx.Exec("DELETE FROM papers WHERE id = ?", p.ID).Error; err != nil {
		return err
	}
	return tx.Create(&p).Error
}

// proofs are the papers after a delivery. In the sample company most drivers
// send the signed note soon, and a few forget it.
func (s *Service) proofs(r *shipment, at, now time.Time) []paperRow {
	out := []paperRow{}
	if r.Cold {
		out = append(out, newPaper(r, "TEMPERATURE", "READY", at))
	}
	sent := at.Add(time.Duration(4+luck(r.Num, "send", 90)) * time.Minute)
	if luck(r.Num, "forget", 21) == 0 {
		sent = at.Add(time.Duration(30+luck(r.Num, "forget long", 60)) * time.Hour)
	}
	p := newPaper(r, "PROOF", "READY", sent)
	if !s.sample || sent.After(now) {
		p.State, p.At = "MISSING", at
		if s.sample {
			p.DueAt = &sent
		}
		return append(out, p)
	}
	return append(out, p, newPaper(r, "INVOICE", "READY", sent))
}

func (s *Service) afterDelivery(tx *gorm.DB, r *shipment, at time.Time) error {
	rows := s.proofs(r, at, s.now())
	return tx.Create(&rows).Error
}

// chasePapers lets promised papers arrive, and tells the others when one is missing for a day.
func (s *Service) chasePapers(ctx context.Context, now time.Time) error {
	db := s.db.WithContext(ctx)
	var due []paperRow
	if err := db.Omit("data").Where("state IN ('MISSING','ASKED') AND due_at <= ?", now).Limit(100).Find(&due).Error; err != nil {
		return err
	}
	for _, p := range due {
		if err := db.Transaction(func(tx *gorm.DB) error { return s.arrived(ctx, tx, p, *p.DueAt) }); err != nil {
			return err
		}
	}
	var late []paperRow
	if err := db.Omit("data").Where("state = 'MISSING' AND NOT told AND at < ?", now.Add(-24*time.Hour)).Limit(20).Find(&late).Error; err != nil {
		return err
	}
	for _, p := range late {
		r, err := platform.First[shipment](db.Where("num = ?", *p.Shipment), "This shipment")
		if err != nil {
			return err
		}
		w, err := s.world(ctx)
		if err != nil {
			return err
		}
		if err := db.Transaction(func(tx *gorm.DB) error {
			if err := tx.Model(&paperRow{}).Where("id = ?", p.ID).Update("told", true).Error; err != nil {
				return err
			}
			return platform.Emit(ctx, tx, contract.PaperMissing, contract.PaperEvent{Paper: s.paperView(w, p, &r), Hours: int(now.Sub(p.At).Hours())})
		}); err != nil {
			return err
		}
	}
	return nil
}

func (s *Service) arrived(ctx context.Context, tx *gorm.DB, p paperRow, at time.Time) error {
	if err := tx.Model(&paperRow{}).Where("id = ?", p.ID).Updates(map[string]any{"state": "READY", "at": at, "due_at": nil}).Error; err != nil {
		return err
	}
	r, err := platform.First[shipment](tx.Where("num = ?", *p.Shipment), "This shipment")
	if err != nil {
		return err
	}
	w, err := s.world(ctx)
	if err != nil {
		return err
	}
	if p.Kind == "PROOF" {
		if err := s.storePaper(tx, &r, "INVOICE", "READY", at, ""); err != nil {
			return err
		}
	}
	if err := tx.Create(&happening{Shipment: r.Num, At: at, Kind: "PAPER", Title: paperNames[p.Kind] + " arrived", Who: r.Driver}).Error; err != nil {
		return err
	}
	p.State = "READY"
	return platform.Emit(ctx, tx, contract.PaperArrived, contract.PaperEvent{Paper: s.paperView(w, p, &r)})
}

func (s *Service) paperView(w *world, p paperRow, r *shipment) contract.Paper {
	v := contract.Paper{ID: p.ID, Name: p.Name, Kind: p.Kind, State: p.State, At: p.At, Bytes: p.Bytes, Note: p.Note}
	if r != nil {
		v.Shipment, v.Customer, v.Driver = code(r.Num), w.customers[r.CustomerID].Name, r.Driver
		if p.Kind == "PROOF" && p.State != "READY" {
			v.Holds = r.Rate
		}
	}
	return v
}

func (s *Service) papers(ctx context.Context, q contract.Query) (contract.Papers, error) {
	out := contract.Papers{Papers: []contract.Paper{}, Tallies: []contract.Tally{}}
	w, err := s.world(ctx)
	if err != nil {
		return out, err
	}
	base := func() *gorm.DB {
		db := s.db.WithContext(ctx).Table("papers p").Joins("JOIN shipments s ON s.num = p.shipment").Joins("JOIN customers c ON c.id = s.customer_id")
		if q.Customer != "" {
			db = db.Where("s.customer_id = ?", q.Customer)
		}
		if t := strings.TrimSpace(q.Q); t != "" {
			db = db.Where("p.name ILIKE ? OR c.name ILIKE ? OR s.driver ILIKE ?", like(t), like(t), like(t))
		}
		return db
	}
	if err := base().Select("CASE WHEN p.state IN ('MISSING','ASKED') THEN 'MISSING' ELSE p.kind END AS key, count(*) AS count").Group("key").Scan(&out.Tallies).Error; err != nil {
		return out, err
	}
	if err := base().Where("p.state IN ('MISSING','ASKED') AND p.kind = 'PROOF'").Select("coalesce(sum(s.rate), 0)::float8").Scan(&out.Holds).Error; err != nil {
		return out, err
	}
	db, order := base(), "p.at DESC"
	if q.State == "MISSING" {
		db, order = db.Where("p.state IN ('MISSING','ASKED')"), "p.at"
	}
	if q.Kind != "" {
		db = db.Where("p.kind = ?", q.Kind)
	}
	var total int64
	if err := db.Session(&gorm.Session{}).Count(&total).Error; err != nil {
		return out, err
	}
	limit, offset := page(q, 100)
	var rows []struct {
		Paper              paperRow `gorm:"embedded"`
		Num                int64
		CustomerID, Driver string
		Rate               float64
	}
	if err := db.Select("p.id, p.shipment, p.kind, p.state, p.name, p.at, p.note, p.bytes, s.num, s.customer_id, s.driver, s.rate").Order(order).Order("p.id").Limit(limit).Offset(offset).Scan(&rows).Error; err != nil {
		return out, err
	}
	out.Total = int(total)
	for _, x := range rows {
		out.Papers = append(out.Papers, s.paperView(w, x.Paper, &shipment{Num: x.Num, CustomerID: x.CustomerID, Driver: x.Driver, Rate: x.Rate}))
	}
	return out, nil
}

// askPapers writes to the drivers who still owe a signed note.
func (s *Service) askPapers(ctx context.Context, in contract.AskPapers) (contract.Done, error) {
	if len(in.IDs) == 0 {
		return contract.Done{}, contract.Wrong("ids", "Choose at least one paper.")
	}
	var rows []paperRow
	n := 0
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Omit("data").Where("id = ANY(?) AND state = 'MISSING'", textArray(in.IDs)).Find(&rows).Error; err != nil {
			return err
		}
		for _, p := range rows {
			change := map[string]any{"state": "ASKED", "note": "Asked " + s.now().In(s.zone).Format("2 Jan 15:04")}
			if s.sample { // the sample drivers answer after some minutes
				change["due_at"] = s.now().Add(time.Duration(90+luck(*p.Shipment, "answer", 300)) * time.Second)
			}
			if err := tx.Model(&paperRow{}).Where("id = ?", p.ID).Updates(change).Error; err != nil {
				return err
			}
			r, err := platform.First[shipment](tx.Where("num = ?", *p.Shipment), "This shipment")
			if err != nil {
				return err
			}
			first, _, _ := strings.Cut(r.Driver, " ")
			if err := platform.Emit(ctx, tx, contract.MessageWanted, contract.NewMessage{Kind: "DRIVER", DriverID: r.DriverID, Name: r.Driver, Company: "Driver", Shipment: code(r.Num), Subject: "Signed delivery note", Text: "Hello " + first + ", the signed delivery note for " + code(r.Num) + " is still missing. Can you send a photo of it, please? We cannot send the invoice without it.", Drafted: true}); err != nil {
				return err
			}
			if err := s.happened(ctx, tx, r.Num, "PAPER", "Asked "+r.Driver+" for the signed delivery note", ""); err != nil {
				return err
			}
			n++
		}
		about, text := "", "Asked for "+plural(n, "signed delivery note", "signed delivery notes")
		if len(rows) == 1 {
			about = code(*rows[0].Shipment)
			text = "Asked the driver for the signed delivery note of " + about
		}
		return platform.Note(ctx, tx, "papers", text, about)
	})
	return contract.Done{Message: "Asked for " + plural(n, "paper", "papers") + "."}, err
}

const mostBytes = 5 << 20

func (s *Service) upload(ctx context.Context, in contract.Upload) (contract.Paper, error) {
	var none contract.Paper
	r, err := s.row(ctx, in.Shipment)
	if err != nil {
		return none, contract.Wrong("shipment", "There is no shipment with this number.")
	}
	if len(in.Data) == 0 || len(in.Data) > mostBytes {
		return none, contract.Wrong("data", "Choose a file of up to 5 MB.")
	}
	kind := http.DetectContentType(in.Data) // look at the bytes, not at the name
	if kind != "application/pdf" && kind != "image/png" && kind != "image/jpeg" && kind != "image/webp" {
		return none, contract.Wrong("data", "Only PDF files and photos, please.")
	}
	if _, ok := paperNames[in.Kind]; !ok {
		return none, contract.Wrong("kind", "What kind of paper is it?")
	}
	name := filepath.Base(strings.ReplaceAll(in.Name, `\`, "/"))
	if len(name) > 120 || name == "." || name == "/" {
		name = paperNames[in.Kind]
	}
	w, err := s.world(ctx)
	if err != nil {
		return none, err
	}
	p := paperRow{ID: "file-" + bus.NewID(), Shipment: &r.Num, Kind: in.Kind, State: "READY", Name: name, At: s.now(), Bytes: len(in.Data), Type: kind, Data: in.Data}
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var waits []paperRow
		if err := tx.Omit("data").Where("shipment = ? AND kind = ? AND state <> 'READY'", r.Num, in.Kind).Find(&waits).Error; err != nil {
			return err
		}
		for _, x := range waits { // this is the one we waited for
			if err := s.arrived(ctx, tx, x, s.now()); err != nil {
				return err
			}
			if err := tx.Exec("DELETE FROM papers WHERE id = ?", x.ID).Error; err != nil {
				return err
			}
		}
		if err := tx.Create(&p).Error; err != nil {
			return err
		}
		return platform.Note(ctx, tx, "papers", "Added "+strings.ToLower(paperNames[in.Kind])+" to "+code(r.Num), code(r.Num))
	})
	return s.paperView(w, p, &r), err
}

var fieldNames = map[string]string{"po": "Order number", "customerId": "Customer", "fromSite": "Pickup", "toSite": "Delivery", "day": "Pickup day", "pickupFrom": "Pickup from", "pickupTo": "Pickup until", "dropDay": "Delivery day", "dropFrom": "Delivery from", "dropTo": "Delivery until", "goods": "Goods", "pallets": "Pallets", "kg": "Weight", "cold": "Cold", "tempSet": "Temperature", "rate": "Price", "instructions": "Instructions"}

// readOrder fills the form for a new shipment from a PDF.
func (s *Service) readOrder(ctx context.Context, in contract.ReadPaper) (contract.ReadResult, error) {
	out := contract.ReadResult{Fields: []contract.FilledField{}}
	if len(in.Data) == 0 || len(in.Data) > mostBytes {
		return out, contract.Wrong("data", "Choose a PDF of up to 5 MB.")
	}
	text, err := paper.Text(in.Data)
	if errors.Is(err, paper.ErrNoText) {
		out.Problem = "This PDF is only a picture, so there is nothing to read. Please type the order in."
		return out, nil
	}
	if err != nil {
		out.Problem = "This file could not be opened as a PDF."
		return out, nil
	}
	w, err := s.world(ctx)
	if err != nil {
		return out, err
	}
	names, sites := map[string]string{}, map[string]string{}
	for _, c := range w.customers {
		names[c.Name] = c.ID
	}
	for _, p := range w.sites {
		sites[w.customers[p.CustomerID].Name+" "+p.Name+" "+cityName(p.City)] = p.ID
	}
	for _, f := range paper.Order(text, names, sites) {
		out.Fields = append(out.Fields, contract.FilledField{Field: f.Name, Label: fieldNames[f.Name], Value: f.Value, Sure: f.Sure})
	}
	if len(out.Fields) < 3 {
		out.Fields, out.Problem = []contract.FilledField{}, "This does not look like a transport order."
		return out, nil
	}
	if in.Store {
		out.Paper = "file-" + bus.NewID()
		name := filepath.Base(strings.ReplaceAll(in.Name, `\`, "/"))
		return out, s.db.WithContext(ctx).Create(&paperRow{ID: out.Paper, Kind: "ORDER", State: "CHECK", Name: name, At: s.now(), Bytes: len(in.Data), Type: "application/pdf", Data: in.Data}).Error
	}
	return out, nil
}

// paper gives the file. What was never uploaded is written now, from the data of the shipment.
func (s *Service) paper(ctx context.Context, in contract.ID) (contract.File, error) {
	if in.ID == "sample-order" {
		return s.sampleOrder(ctx)
	}
	if in.ID == "sample-licence" {
		return s.sampleLicence()
	}
	p, err := platform.First[paperRow](s.db.WithContext(ctx).Where("id = ?", in.ID), "This paper")
	if err != nil {
		return contract.File{}, err
	}
	if len(p.Data) > 0 {
		return contract.File{Name: p.Name, Type: p.Type, Data: p.Data}, nil
	}
	if p.State != "READY" || p.Shipment == nil {
		return contract.File{}, contract.Missing("This paper")
	}
	r, err := platform.First[shipment](s.db.WithContext(ctx).Where("num = ?", *p.Shipment), "This shipment")
	if err != nil {
		return contract.File{}, err
	}
	w, err := s.world(ctx)
	if err != nil {
		return contract.File{}, err
	}
	data, err := s.print(w, r, p)
	return contract.File{Name: p.Name, Type: "application/pdf", Data: data}, err
}

// sheet is the look of every PDF we write.
type sheet struct {
	*fpdf.Fpdf
	tr func(string) string
}

func newSheet(title, sub string) sheet {
	p := fpdf.New("P", "mm", "A4", "")
	s := sheet{p, p.UnicodeTranslatorFromDescriptor("")}
	p.SetMargins(20, 20, 20)
	p.SetTitle(title, true)
	p.SetCreator("Waybill", true)
	p.AddPage()
	p.SetFont("Helvetica", "B", 20)
	p.CellFormat(0, 10, s.tr(title), "", 1, "L", false, 0, "")
	p.SetFont("Helvetica", "", 10)
	p.SetTextColor(110, 110, 110)
	p.CellFormat(0, 6, s.tr(sub), "", 1, "L", false, 0, "")
	p.SetTextColor(17, 17, 17)
	p.Ln(6)
	return s
}

func (s sheet) line(label, value string) {
	if value == "" {
		return
	}
	s.SetFont("Helvetica", "", 10.5)
	s.CellFormat(46, 7.5, s.tr(label), "", 0, "L", false, 0, "")
	s.MultiCell(0, 7.5, s.tr(value), "", "L", false)
}

func (s sheet) bytes() ([]byte, error) {
	var b bytes.Buffer
	err := s.Output(&b)
	return b.Bytes(), err
}

func window(from, to time.Time, zone *time.Location) string {
	return from.In(zone).Format("2006-01-02, 15:04") + " to " + to.In(zone).Format("15:04")
}

func (s *Service) print(w *world, r shipment, p paperRow) ([]byte, error) {
	c, from, to := w.customers[r.CustomerID], w.sites[r.FromSite], w.sites[r.ToSite]
	door := func(x site) string {
		return w.customers[x.CustomerID].Name + ", " + x.Name + ", " + x.Address + ", " + cityName(x.City)
	}
	d := newSheet(paperNames[p.Kind], code(r.Num)+", written "+p.At.In(s.zone).Format("2006-01-02 15:04"))
	switch p.Kind {
	case "INVOICE":
		tax := round(r.Rate*0.1, 2)
		d.line("Invoice to", c.Name+", "+cityName(c.City))
		d.line("Shipment", code(r.Num)+", order "+r.PO)
		d.line("Service", fmt.Sprintf("Transport of %s from %s to %s, %.0f km", strings.ToLower(r.Goods), cityName(from.City), cityName(to.City), r.Km))
		d.line("Price", fmt.Sprintf("%.2f MAD", r.Rate))
		d.line("Tax 10%", fmt.Sprintf("%.2f MAD", tax))
		d.line("To pay", fmt.Sprintf("%.2f MAD", r.Rate+tax))
		d.line("Due", p.At.AddDate(0, 0, c.Terms).In(s.zone).Format("2006-01-02"))
	default:
		d.line("Order no", r.PO)
		d.line("Customer", c.Name)
		d.line("Pickup at", door(from))
		d.line("Pickup time", window(r.PickupFrom, r.PickupTo, s.zone))
		d.line("Deliver to", door(to))
		d.line("Delivery time", window(r.DropFrom, r.DropTo, s.zone))
		d.line("Goods", r.Goods)
		d.line("Pallets", fmt.Sprint(r.Pallets))
		d.line("Weight", platform.Thousands(r.Kg)+" kg")
		if r.Cold {
			d.line("Temperature", fmt.Sprintf("%.0f C", r.TempSet))
		}
		if p.Kind == "ORDER" {
			d.line("Price", fmt.Sprintf("%.0f MAD", r.Rate))
			d.line("Instructions", r.Instructions)
		} else {
			d.line("Driver", r.Driver)
			d.line("Truck", r.VehicleID+", "+r.Trailer)
		}
	}
	if p.Kind == "PROOF" && r.DoneAt != nil {
		d.line("Received", r.DoneAt.In(s.zone).Format("2006-01-02 15:04")+", complete, no damage")
		d.sign(r.Num)
	}
	if p.Kind == "TEMPERATURE" {
		d.graph(r)
	}
	return d.bytes()
}

// sign draws a line that looks like a signature of the sample warehouse.
func (s sheet) sign(num int64) {
	y := s.GetY() + 24
	s.SetDrawColor(30, 40, 140)
	s.SetLineWidth(0.5)
	x0, y0 := 66.0, y
	for i := 1; i <= 60; i++ {
		t := float64(i) / 60
		x := 66 + t*46
		v := y + math.Sin(t*float64(16+luck(num, "a", 9)))*(8-6*t) + math.Cos(t*float64(31+luck(num, "b", 12)))*3
		s.Line(x0, y0, x, v)
		x0, y0 = x, v
	}
	s.SetDrawColor(150, 150, 150)
	s.SetLineWidth(0.2)
	s.Line(66, y+13, 130, y+13)
	s.SetXY(66, y+14)
	s.SetFont("Helvetica", "", 8)
	s.CellFormat(60, 5, "Signature of the receiver (sample)", "", 1, "L", false, 0, "")
}

func (s sheet) graph(r shipment) {
	x, y, w, h := 22.0, s.GetY()+14, 160.0, 50.0
	s.SetDrawColor(210, 210, 205)
	low := r.TempSet - 4
	s.SetFont("Helvetica", "", 8)
	for i := 0; i <= 4; i++ {
		v := low + float64(i)*2.5
		at := y + h - (v-low)/10*h
		s.Line(x+8, at, x+w, at)
		s.Text(x-2, at+1, fmt.Sprintf("%.0f", v))
	}
	s.SetDrawColor(91, 46, 229)
	s.SetLineWidth(0.5)
	x0, y0 := 0.0, 0.0
	for i := 0; i <= 120; i++ {
		t := float64(i) / 120
		v := r.TempSet + 0.5 + math.Sin(t*19+float64(r.Num%7))*0.6
		if luck(r.Num, "fridge", 30) == 0 && t > 0.3 && t < 0.65 {
			v += 4.7
		}
		px, py := x+8+t*(w-8), y+h-(v-low)/10*h
		if i > 0 {
			s.Line(x0, y0, px, py)
		}
		x0, y0 = px, py
	}
	s.SetXY(x+6, y+h+3)
	s.CellFormat(100, 5, "Inside the trailer, from pickup to delivery, in degrees Celsius", "", 1, "L", false, 0, "")
}

// sampleOrder is a PDF to try the form with. It always has a pickup tomorrow, and a delivery time that is a bit too early.
func (s *Service) sampleOrder(ctx context.Context) (contract.File, error) {
	w, err := s.world(ctx)
	if err != nil {
		return contract.File{}, err
	}
	from, ok := w.sites["skhirat-flowers-1"]
	to, ok2 := w.sites["skhirat-flowers-2"]
	if !ok || !ok2 {
		return contract.File{}, contract.Missing("The sample order")
	}
	day := s.now().In(s.zone).AddDate(0, 0, 1)
	pick := time.Date(day.Year(), day.Month(), day.Day(), 7, 0, 0, 0, s.zone)
	path := s.net.Between(from.at(), to.at(), pick, roads.Free)
	drop := roads.Trip{Path: path, At: pick}.Arrives(roads.Free).Truncate(30 * time.Minute)
	d := newSheet("Transport order", "From Skhirat Flowers to Waybill, "+s.now().In(s.zone).Format("2006-01-02"))
	d.line("Order no", fmt.Sprintf("PO-%d", 70000+luck(day.Unix()/86400, "po", 9999)))
	d.line("Customer", "Skhirat Flowers")
	d.line("Pickup at", "Skhirat Flowers, "+from.Name+", "+from.Address+", "+cityName(from.City))
	d.line("Pickup time", window(pick, pick.Add(2*time.Hour), s.zone))
	d.line("Deliver to", "Skhirat Flowers, "+to.Name+", "+to.Address+", "+cityName(to.City))
	d.line("Delivery time", window(drop, drop.Add(time.Hour), s.zone))
	d.line("Goods", "Cut roses")
	d.line("Pallets", "16")
	d.line("Weight", "3,040 kg")
	d.line("Temperature", "3 C")
	d.line("Price", "4 950 MAD")
	d.line("Instructions", "Keep the doors closed until the dock is free.")
	data, err := d.bytes()
	return contract.File{Name: "Transport order Skhirat Flowers.pdf", Type: "application/pdf", Data: data}, err
}

// sampleLicence is a PDF to try the form for a new driver with.
func (s *Service) sampleLicence() (contract.File, error) {
	d := newSheet("Driver file", "Made up, to try the form with")
	d.line("Full name", "Loubna Chafik")
	d.line("Licence no", "C 77 204518")
	d.line("Valid until", s.now().AddDate(4, 2, 0).Format("2006-01-02"))
	d.line("Medical until", s.now().AddDate(1, 5, 0).Format("2006-01-02"))
	d.line("Phone", "+212 6 00 77 20 45")
	d.line("Town", "Casablanca")
	data, err := d.bytes()
	return contract.File{Name: "Driver file Loubna Chafik.pdf", Type: "application/pdf", Data: data}, err
}
