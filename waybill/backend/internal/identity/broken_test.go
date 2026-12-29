package identity

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"golang.org/x/crypto/bcrypt"

	"waybill/internal/bus"
	"waybill/internal/contract"
	"waybill/internal/testkit"
)

// Whatever step in the database fails: the person is told, and nothing is half done.
func TestWhenTheDatabaseFails(t *testing.T) {
	s, ctx := New(testkit.Database(t, Migrations()), nil, false, ""), context.Background()
	s.cost = bcrypt.MinCost // quick, because everything here runs many times
	b := testkit.NewBreaker(t, s.db, "SELECT count(*) FROM sessions", "SELECT count(*) FROM invites", "SELECT count(*) FROM attempts", "SELECT count(*) FROM outbox",
		"SELECT coalesce(sum(hashtext(x::text)::bigint), 0) FROM people x", "SELECT coalesce(sum(hashtext(x::text)::bigint), 0) FROM company x")
	ask := func(what string, f func() (any, error)) {
		b.Every(t, what, func() error { _, err := f(); return err })
	}

	var me contract.Session
	ask("the first page", func() (any, error) { return s.start(ctx, contract.Empty{}) })
	b.Every(t, "a new company", func() (err error) {
		me, err = s.setUp(ctx, contract.SetUp{Company: "Atlas Haulage", City: "Fès", Name: "Nadia Berrada", Email: "nadia@atlas.example", Password: "a long password 1"})
		return
	})
	token := me.Token
	ask("a session", func() (any, error) { return s.check(ctx, contract.Token{Token: token}) })
	owner := bus.As(ctx, contract.Who{ID: me.User.ID, Name: me.User.Name, Role: "OWNER"})

	var inv contract.Invite
	b.Every(t, "an invitation", func() (err error) {
		inv, err = s.invite(owner, contract.NewInvite{Email: "karim@atlas.example", Role: "DISPATCH"})
		return
	})
	key := inv.Link[strings.Index(inv.Link, "token=")+6:]
	ask("people", func() (any, error) { return s.people(owner, contract.Empty{}) })
	ask("seeing the invitation", func() (any, error) { return s.seeInvite(ctx, contract.Token{Token: key}) })
	var karim contract.Session
	b.Every(t, "joining", func() (err error) {
		karim, err = s.join(ctx, contract.Join{Token: key, Name: "Karim Ouali", Password: "another password 2"})
		return
	})
	id := karim.User.ID

	ask("the company data", func() (any, error) {
		return s.saveCompany(owner, contract.Company{Name: "Atlas Transport", City: "Rabat"})
	})
	ask("another role", func() (any, error) {
		return s.changePerson(owner, contract.PersonChange{ID: id, Role: "FLEET", Active: true})
	})
	ask("signing in", func() (any, error) {
		return s.signIn(ctx, contract.Login{Email: "karim@atlas.example", Password: "another password 2"})
	})
	ask("another password", func() (any, error) {
		return s.setPassword(owner, contract.NewPassword{Old: "a long password 1", Password: "a long password 2"})
	})
	ask("closing an account", func() (any, error) {
		return s.changePerson(owner, contract.PersonChange{ID: id, Role: "FLEET", Active: false})
	})
	ask("the log", func() (any, error) {
		return s.readLog(owner, contract.Query{Q: "a", Kind: "PERSON", State: "settings"})
	})
	ask("signing out", func() (any, error) { return s.signOut(ctx, contract.Token{Token: token}) })
}

// A database that does not answer is not a wrong password, and a wrong password that cannot be counted is not a free try.
func TestSignInWhenTheDatabaseFails(t *testing.T) {
	s, ctx := New(testkit.Database(t, Migrations()), nil, true, "waybill-demo"), context.Background()
	s.cost = bcrypt.MinCost
	b := testkit.NewBreaker(t, s.db, "SELECT count(*) FROM people")
	b.Every(t, "the sample", func() error { return s.seed(ctx) })
	b.Every(t, "a wrong password", func() error {
		_, err := s.signIn(ctx, contract.Login{Email: "owner@waybill.test", Password: "nope", From: "10.0.0.9"})
		var f *contract.Fault
		if errors.As(err, &f) {
			assert.Equal(t, 401, f.Code)
			return nil // this is the right answer when nothing fails
		}
		return err
	})
}
