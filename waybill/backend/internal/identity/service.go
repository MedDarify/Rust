// Package identity knows the people: who they are, what they may do, and what they did.
package identity

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"embed"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"io/fs"
	"log/slog"
	"net/mail"
	"slices"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"

	"waybill/internal/bus"
	"waybill/internal/contract"
	"waybill/internal/platform"
)

//go:embed migrations/*.sql
var files embed.FS

func Migrations() fs.FS { f, _ := fs.Sub(files, "migrations"); return f }

var roles = []string{"OWNER", "DISPATCH", "FLEET", "CUSTOMERS", "VIEWER"}

const (
	stay       = 14 * 24 * time.Hour
	inviteLife = 7 * 24 * time.Hour
	tooMany    = 8 // wrong passwords in a quarter of an hour
)

type person struct {
	ID, Name, Email, Password, Role string
	Active                          bool
	SeenAt                          *time.Time
	CreatedAt                       time.Time
}
type company struct {
	One                  bool `gorm:"primaryKey"`
	Name, City, Timezone string
}
type session struct {
	Token     string `gorm:"primaryKey"`
	Person    string
	ExpiresAt time.Time
}
type invite struct {
	ID, Token, Email, Role string
	ExpiresAt              time.Time
}
type logRow struct {
	ID                 string
	At                 time.Time
	Who                string
	Agent              bool
	Area, Text, Target string
}

func (person) TableName() string  { return "people" }
func (company) TableName() string { return "company" }
func (session) TableName() string { return "sessions" }
func (invite) TableName() string  { return "invites" }
func (logRow) TableName() string  { return "log" }

type Service struct {
	db       *gorm.DB
	bus      *bus.Bus
	sample   bool
	password string
	cost     int
}

func New(db *gorm.DB, b *bus.Bus, sample bool, samplePassword string) *Service {
	return &Service{db: db, bus: b, sample: sample, password: samplePassword, cost: 11}
}

func (s *Service) Register() {
	b := s.bus
	bus.Handle(b, contract.GetStart, s.start)
	bus.Handle(b, contract.StartCompany, s.setUp)
	bus.Handle(b, contract.SignIn, s.signIn)
	bus.Handle(b, contract.CheckSession, s.check)
	bus.Handle(b, contract.SignOut, s.signOut)
	bus.Handle(b, contract.SetPassword, s.setPassword)
	bus.Handle(b, contract.ListPeople, s.people)
	bus.Handle(b, contract.SendInvite, s.invite)
	bus.Handle(b, contract.SeeInvite, s.seeInvite)
	bus.Handle(b, contract.JoinCompany, s.join)
	bus.Handle(b, contract.DropInvite, s.dropInvite)
	bus.Handle(b, contract.ChangePerson, s.changePerson)
	bus.Handle(b, contract.SaveCompany, s.saveCompany)
	bus.Handle(b, contract.ReadLog, s.readLog)
	bus.On(b, contract.Logged, func(ctx context.Context, e contract.Event, l contract.LogEvent) error {
		who := e.Who.Name
		if who == "" {
			who = "Waybill"
		}
		return platform.Once(ctx, s.db, e, func(tx *gorm.DB) error {
			return tx.Create(&logRow{ID: e.ID, At: e.At, Who: who, Agent: e.Who.Agent, Area: l.Area, Text: l.Text, Target: l.Target}).Error
		})
	})
}

// People of the sample company. They all sign in with SAMPLE_PASSWORD.
var team = []person{
	{ID: "p-amina", Name: "Amina Belkadi", Email: "owner@waybill.test", Role: "OWNER"},
	{ID: "p-karim", Name: "Karim Ouali", Email: "dispatch@waybill.test", Role: "DISPATCH"},
	{ID: "p-sofia", Name: "Sofia Marrakchi", Email: "customers@waybill.test", Role: "CUSTOMERS"},
	{ID: "p-tarik", Name: "Tarik Lemsih", Email: "fleet@waybill.test", Role: "FLEET"},
	{ID: "p-yasmine", Name: "Yasmine Tahri", Email: "viewer@waybill.test", Role: "VIEWER"},
}

func (s *Service) Start(ctx context.Context) {
	if s.sample && s.password != "" {
		if err := s.seed(ctx); err != nil {
			slog.Error("the sample people could not be made", "error", err)
		}
	}
	go platform.Leader(ctx, s.db, 4102, time.Hour, func(ctx context.Context) error {
		db := s.db.WithContext(ctx)
		db.Where("expires_at < now()").Delete(&session{})
		db.Exec("DELETE FROM attempts WHERE at < now() - interval '1 day'")
		db.Exec("DELETE FROM seen WHERE at < now() - interval '2 days'")
		return db.Exec("DELETE FROM log WHERE at < now() - interval '180 days'").Error
	})
}

func (s *Service) seed(ctx context.Context) error {
	var n int64
	if err := s.db.WithContext(ctx).Model(&person{}).Count(&n).Error; err != nil || n > 0 {
		return err
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(s.password), s.cost)
	if err != nil {
		return err
	}
	return s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&company{One: true, Name: "Waybill Transport", City: "Casablanca", Timezone: platform.Zone().String()}).Error; err != nil {
			return err
		}
		for _, p := range team {
			p.Password, p.Active, p.CreatedAt = string(hash), true, time.Now().UTC()
			if err := tx.Create(&p).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

func newToken() string {
	b := make([]byte, 32)
	_, _ = rand.Read(b)
	return base64.RawURLEncoding.EncodeToString(b)
}
func fingerprint(token string) string {
	h := sha256.Sum256([]byte(token))
	return hex.EncodeToString(h[:])
}

func view(p person) contract.Person {
	return contract.Person{ID: p.ID, Name: p.Name, Email: p.Email, Role: p.Role, Active: p.Active, SeenAt: p.SeenAt}
}

func companyOf(db *gorm.DB) (contract.Company, error) {
	var c company
	err := db.Limit(1).Find(&c).Error
	return contract.Company{Name: c.Name, City: c.City, Timezone: c.Timezone}, err
}

func (s *Service) start(ctx context.Context, _ contract.Empty) (contract.StartState, error) {
	var n int64
	err := s.db.WithContext(ctx).Model(&person{}).Count(&n).Error
	return contract.StartState{Ready: n > 0, Sample: s.sample}, err
}

func goodPassword(p string) *contract.Fault {
	if len(p) < 10 {
		return contract.Wrong("password", "Use at least 10 characters.")
	}
	if len(p) > 72 {
		return contract.Wrong("password", "Use at most 72 characters.")
	}
	return nil
}
func goodName(n string) *contract.Fault {
	if n = strings.TrimSpace(n); len(n) < 2 || len(n) > 80 {
		return contract.Wrong("name", "Write a name of 2 to 80 letters.")
	}
	return nil
}
func cleanMail(m string) (string, *contract.Fault) {
	m = strings.ToLower(strings.TrimSpace(m))
	if a, err := mail.ParseAddress(m); err != nil || a.Address != m || len(m) > 200 {
		return "", contract.Wrong("email", "This does not look like an email address.")
	}
	return m, nil
}

func (s *Service) add(tx *gorm.DB, name, email, password, role string) (person, error) {
	hash, err := bcrypt.GenerateFromPassword([]byte(password), s.cost)
	if err != nil {
		return person{}, err
	}
	p := person{ID: "p-" + bus.NewID()[:12], Name: strings.TrimSpace(name), Email: email, Password: string(hash), Role: role, Active: true, CreatedAt: time.Now().UTC()}
	err = tx.Create(&p).Error
	if errors.Is(err, gorm.ErrDuplicatedKey) {
		err = contract.Conflict("Somebody with this email address is already here.")
	}
	return p, err
}

// setUp works once: the first person becomes the owner.
func (s *Service) setUp(ctx context.Context, in contract.SetUp) (contract.Session, error) {
	var none contract.Session
	if len(strings.TrimSpace(in.Company)) < 2 {
		return none, contract.Wrong("company", "What is your company called?")
	}
	if f := goodName(in.Name); f != nil {
		return none, f
	}
	email, f := cleanMail(in.Email)
	if f != nil {
		return none, f
	}
	if f := goodPassword(in.Password); f != nil {
		return none, f
	}
	var here contract.Session
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Exec("LOCK TABLE people IN EXCLUSIVE MODE").Error; err != nil {
			return err
		}
		var n int64
		if err := tx.Model(&person{}).Count(&n).Error; err != nil {
			return err
		}
		if n > 0 {
			return contract.Conflict("This Waybill already has an owner. Please sign in.")
		}
		if err := tx.Save(&company{One: true, Name: strings.TrimSpace(in.Company), City: strings.TrimSpace(in.City), Timezone: platform.Zone().String()}).Error; err != nil {
			return err
		}
		p, err := s.add(tx, in.Name, email, in.Password, "OWNER")
		if err == nil {
			here, err = open(tx, p)
		}
		return err
	})
	return here, err
}

// open signs somebody in. In the same transaction as what made them a person, so nobody is left half way.
func open(tx *gorm.DB, p person) (contract.Session, error) {
	token := newToken()
	now := time.Now().UTC()
	if err := tx.Create(&session{Token: fingerprint(token), Person: p.ID, ExpiresAt: now.Add(stay)}).Error; err != nil {
		return contract.Session{}, err
	}
	if err := tx.Model(&person{}).Where("id = ?", p.ID).Update("seen_at", now).Error; err != nil {
		return contract.Session{}, err
	}
	c, err := companyOf(tx)
	return contract.Session{Token: token, User: view(p), Company: c}, err
}

// A hash that fits no password, so a wrong address takes as long as a wrong password.
var nobody, _ = bcrypt.GenerateFromPassword([]byte(newToken()), 11)

func (s *Service) signIn(ctx context.Context, in contract.Login) (contract.Session, error) {
	wrong := &contract.Fault{Code: 401, Message: "Wrong email address or password."}
	email, key := strings.ToLower(strings.TrimSpace(in.Email)), "from:"+in.From
	db := s.db.WithContext(ctx)
	var n int64
	if err := db.Raw("SELECT count(*) FROM attempts WHERE key IN (?, ?) AND at > now() - interval '15 minutes'", key, "to:"+email).Scan(&n).Error; err != nil {
		return contract.Session{}, err
	}
	if n >= tooMany {
		return contract.Session{}, &contract.Fault{Code: 429, Message: "Too many wrong passwords. Please wait a quarter of an hour."}
	}
	var p person
	hash := nobody
	if err := db.Where("lower(email) = ? AND active", email).Limit(1).Find(&p).Error; err != nil {
		return contract.Session{}, err
	}
	if p.ID != "" {
		hash = []byte(p.Password)
	}
	if bcrypt.CompareHashAndPassword(hash, []byte(in.Password)) != nil {
		if err := db.Exec("INSERT INTO attempts (key) VALUES (?), (?)", key, "to:"+email).Error; err != nil {
			return contract.Session{}, err
		}
		return contract.Session{}, wrong
	}
	var here contract.Session
	err := db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Exec("DELETE FROM attempts WHERE key IN (?, ?)", key, "to:"+email).Error; err != nil {
			return err
		}
		var err error
		here, err = open(tx, p)
		return err
	})
	return here, err
}

func (s *Service) check(ctx context.Context, in contract.Token) (contract.Session, error) {
	out := &contract.Fault{Code: 401, Message: "Please sign in."}
	if in.Token == "" {
		return contract.Session{}, out
	}
	var p person
	res := s.db.WithContext(ctx).Raw("SELECT p.* FROM sessions s JOIN people p ON p.id = s.person WHERE s.token = ? AND s.expires_at > now() AND p.active", fingerprint(in.Token)).Scan(&p)
	if res.Error != nil {
		return contract.Session{}, res.Error
	}
	if res.RowsAffected == 0 {
		return contract.Session{}, out
	}
	if p.SeenAt == nil || time.Since(*p.SeenAt) > 5*time.Minute {
		s.db.WithContext(ctx).Model(&person{}).Where("id = ?", p.ID).Update("seen_at", time.Now().UTC())
	}
	c, err := companyOf(s.db.WithContext(ctx))
	return contract.Session{User: view(p), Company: c}, err
}

func (s *Service) signOut(ctx context.Context, in contract.Token) (contract.Done, error) {
	return contract.Done{Message: "Signed out."}, s.db.WithContext(ctx).Where("token = ?", fingerprint(in.Token)).Delete(&session{}).Error
}

func (s *Service) setPassword(ctx context.Context, in contract.NewPassword) (contract.Done, error) {
	db, me := s.db.WithContext(ctx), bus.WhoIs(ctx).ID
	p, err := platform.First[person](db.Where("id = ?", me), "This person")
	if err != nil {
		return contract.Done{}, err
	}
	if s.sample && slices.ContainsFunc(team, func(t person) bool { return t.ID == p.ID }) {
		return contract.Done{}, contract.Conflict("The people of the sample company keep their password, so the next visitor can sign in too.")
	}
	if bcrypt.CompareHashAndPassword([]byte(p.Password), []byte(in.Old)) != nil {
		return contract.Done{}, contract.Wrong("old", "This is not your password.")
	}
	if f := goodPassword(in.Password); f != nil {
		return contract.Done{}, f
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), s.cost)
	if err != nil {
		return contract.Done{}, err
	}
	return contract.Done{Message: "Your password is changed."}, db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&person{}).Where("id = ?", me).Update("password", string(hash)).Error; err != nil {
			return err
		}
		return platform.Note(ctx, tx, "settings", "Changed their password", "")
	})
}

func (s *Service) people(ctx context.Context, _ contract.Empty) (contract.People, error) {
	out := contract.People{People: []contract.Person{}, Invites: []contract.Invite{}}
	var rows []person
	if err := s.db.WithContext(ctx).Order("created_at, name").Find(&rows).Error; err != nil {
		return out, err
	}
	for _, p := range rows {
		out.People = append(out.People, view(p))
	}
	var open []invite
	err := s.db.WithContext(ctx).Where("expires_at > now()").Order("expires_at DESC").Find(&open).Error
	for _, i := range open {
		out.Invites = append(out.Invites, contract.Invite{ID: i.ID, Email: i.Email, Role: i.Role, ExpiresAt: i.ExpiresAt})
	}
	return out, err
}

func (s *Service) invite(ctx context.Context, in contract.NewInvite) (contract.Invite, error) {
	email, f := cleanMail(in.Email)
	if f != nil {
		return contract.Invite{}, f
	}
	if !slices.Contains(roles, in.Role) {
		return contract.Invite{}, contract.Wrong("role", "Choose a role.")
	}
	db := s.db.WithContext(ctx)
	var n int64
	if err := db.Model(&person{}).Where("lower(email) = ?", email).Count(&n).Error; err != nil {
		return contract.Invite{}, err
	}
	if n > 0 {
		return contract.Invite{}, contract.Wrong("email", "Somebody with this email address is already here.")
	}
	token := newToken()
	i := invite{ID: bus.NewID(), Token: fingerprint(token), Email: email, Role: in.Role, ExpiresAt: time.Now().UTC().Add(inviteLife)}
	err := db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("email = ?", email).Delete(&invite{}).Error; err != nil {
			return err
		}
		if err := tx.Create(&i).Error; err != nil {
			return err
		}
		return platform.Note(ctx, tx, "settings", "Invited "+email, "")
	})
	return contract.Invite{ID: i.ID, Email: email, Role: i.Role, ExpiresAt: i.ExpiresAt, Link: "/join?token=" + token}, err
}

func (s *Service) findInvite(ctx context.Context, token string) (invite, error) {
	i, err := platform.First[invite](s.db.WithContext(ctx).Where("token = ? AND expires_at > now()", fingerprint(token)), "This invitation")
	if err != nil {
		return i, &contract.Fault{Code: 404, Message: "This invitation does not work any more. Please ask for a new one."}
	}
	return i, nil
}

func (s *Service) seeInvite(ctx context.Context, in contract.Token) (contract.Invite, error) {
	i, err := s.findInvite(ctx, in.Token)
	return contract.Invite{ID: i.ID, Email: i.Email, Role: i.Role, ExpiresAt: i.ExpiresAt}, err
}

func (s *Service) join(ctx context.Context, in contract.Join) (contract.Session, error) {
	i, err := s.findInvite(ctx, in.Token)
	if err != nil {
		return contract.Session{}, err
	}
	if f := goodName(in.Name); f != nil {
		return contract.Session{}, f
	}
	if f := goodPassword(in.Password); f != nil {
		return contract.Session{}, f
	}
	var here contract.Session
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		used := tx.Where("id = ?", i.ID).Delete(&invite{})
		if used.Error != nil {
			return used.Error
		}
		if used.RowsAffected == 0 {
			return contract.Conflict("This invitation was just used.")
		}
		p, err := s.add(tx, in.Name, i.Email, in.Password, i.Role)
		if err != nil {
			return err
		}
		if err := platform.Note(bus.As(ctx, contract.Who{ID: p.ID, Name: p.Name}), tx, "settings", "Joined the company", ""); err != nil {
			return err
		}
		here, err = open(tx, p)
		return err
	})
	return here, err
}

func (s *Service) dropInvite(ctx context.Context, in contract.ID) (contract.Done, error) {
	return contract.Done{Message: "The invitation is taken back."}, s.db.WithContext(ctx).Where("id = ?", in.ID).Delete(&invite{}).Error
}

func (s *Service) changePerson(ctx context.Context, in contract.PersonChange) (contract.Person, error) {
	if !slices.Contains(roles, in.Role) {
		return contract.Person{}, contract.Wrong("role", "Choose a role.")
	}
	if in.ID == bus.WhoIs(ctx).ID {
		return contract.Person{}, contract.Conflict("You cannot change your own role or lock yourself out.")
	}
	var p person
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var err error
		if p, err = platform.First[person](tx.Where("id = ?", in.ID), "This person"); err != nil {
			return err
		}
		if s.sample && slices.ContainsFunc(team, func(t person) bool { return t.ID == p.ID }) {
			return contract.Conflict("The people of the sample company stay as they are, so every sign-in keeps working.")
		}
		p.Role, p.Active = in.Role, in.Active
		if err := tx.Save(&p).Error; err != nil {
			return err
		}
		if !p.Active { // out means out, right now
			if err := tx.Where("person = ?", p.ID).Delete(&session{}).Error; err != nil {
				return err
			}
		}
		return platform.Note(ctx, tx, "settings", "Changed the rights of "+p.Name, "")
	})
	return view(p), err
}

func (s *Service) saveCompany(ctx context.Context, in contract.Company) (contract.Company, error) {
	name := strings.TrimSpace(in.Name)
	if len(name) < 2 || len(name) > 80 {
		return in, contract.Wrong("name", "Write a name of 2 to 80 letters.")
	}
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&company{}).Where("one").Updates(map[string]any{"name": name, "city": strings.TrimSpace(in.City)}).Error; err != nil {
			return err
		}
		if err := platform.Note(ctx, tx, "settings", "Changed the company data", ""); err != nil {
			return err
		}
		var err error
		in, err = companyOf(tx)
		return err
	})
	return in, err
}

func (s *Service) readLog(ctx context.Context, q contract.Query) (contract.Log, error) {
	out := contract.Log{Entries: []contract.LogEntry{}}
	db := s.db.WithContext(ctx).Model(&logRow{})
	if q.Kind == "AGENT" {
		db = db.Where("agent")
	} else if q.Kind == "PERSON" {
		db = db.Where("NOT agent")
	}
	if q.State != "" {
		db = db.Where("area = ?", q.State)
	}
	if t := strings.TrimSpace(q.Q); t != "" {
		t = "%" + strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(t) + "%"
		db = db.Where("text ILIKE ? OR who ILIKE ? OR target ILIKE ?", t, t, t)
	}
	var n int64
	if err := db.Session(&gorm.Session{}).Count(&n).Error; err != nil {
		return out, err
	}
	size := q.Size
	if size <= 0 || size > 1000 {
		size = 30
	}
	var rows []logRow
	err := db.Order("at DESC, id").Limit(size).Offset(max(q.Page-1, 0) * size).Find(&rows).Error
	out.Total = int(n)
	for _, r := range rows {
		out.Entries = append(out.Entries, contract.LogEntry{ID: r.ID, At: r.At, Who: r.Who, Agent: r.Agent, Area: r.Area, Text: r.Text, Target: r.Target})
	}
	return out, err
}
