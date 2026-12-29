package identity

import (
	"context"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"waybill/internal/bus"
	"waybill/internal/contract"
	"waybill/internal/testkit"
)

func TestTheFirstDay(t *testing.T) {
	s, ctx := New(testkit.Database(t, Migrations()), nil, false, ""), context.Background()
	st, err := s.start(ctx, contract.Empty{})
	require.NoError(t, err)
	assert.False(t, st.Ready)
	in := contract.SetUp{Company: "Atlas Haulage", City: "Fès", Name: "Nadia Berrada", Email: " Nadia@Atlas.example ", Password: "short"}
	_, err = s.setUp(ctx, in)
	assert.Error(t, err)
	in.Password = "a long password 1"
	me, err := s.setUp(ctx, in)
	require.NoError(t, err)
	assert.Equal(t, "nadia@atlas.example", me.User.Email)
	assert.Equal(t, "OWNER", me.User.Role)
	_, err = s.setUp(ctx, in)
	assert.Error(t, err, "only the first visitor may do this")

	owner := bus.As(ctx, contract.Who{ID: me.User.ID, Name: me.User.Name, Role: "OWNER"})
	inv, err := s.invite(owner, contract.NewInvite{Email: "karim@atlas.example", Role: "DISPATCH"})
	require.NoError(t, err)
	token := inv.Link[strings.Index(inv.Link, "token=")+6:]
	var stored string
	require.NoError(t, s.db.Raw("SELECT string_agg(i::text, ' ') FROM invites i").Scan(&stored).Error)
	assert.NotContains(t, stored, token, "the database never holds the link itself")
	k, err := s.join(ctx, contract.Join{Token: token, Name: "Karim Ouali", Password: "another password 2"})
	require.NoError(t, err)
	assert.Equal(t, "DISPATCH", k.User.Role)
	_, err = s.join(ctx, contract.Join{Token: token, Name: "Somebody Else", Password: "another password 3"})
	assert.Error(t, err, "an invitation works once")

	// The last owner cannot lock everybody out.
	_, err = s.changePerson(owner, contract.PersonChange{ID: me.User.ID, Role: "VIEWER", Active: true})
	assert.Error(t, err)
	// A closed account is out at once.
	_, err = s.changePerson(owner, contract.PersonChange{ID: k.User.ID, Role: "DISPATCH", Active: false})
	require.NoError(t, err)
	_, err = s.check(ctx, contract.Token{Token: k.Token})
	assert.Error(t, err)
}

func TestSignIn(t *testing.T) {
	s, ctx := New(testkit.Database(t, Migrations()), nil, true, "waybill-demo"), context.Background()
	require.NoError(t, s.seed(ctx))
	ok, err := s.signIn(ctx, contract.Login{Email: "dispatch@waybill.test", Password: "waybill-demo", From: "10.0.0.1"})
	require.NoError(t, err)
	_, err = s.check(ctx, contract.Token{Token: ok.Token})
	require.NoError(t, err)
	_, err = s.signOut(ctx, contract.Token{Token: ok.Token})
	require.NoError(t, err)
	_, err = s.check(ctx, contract.Token{Token: ok.Token})
	assert.Error(t, err)

	_, wrong := s.signIn(ctx, contract.Login{Email: "dispatch@waybill.test", Password: "nope", From: "10.0.0.2"})
	_, nobody := s.signIn(ctx, contract.Login{Email: "nobody@waybill.test", Password: "nope", From: "10.0.0.2"})
	assert.Equal(t, wrong.Error(), nobody.Error(), "the answer does not tell which accounts exist")
	for range 12 {
		_, err = s.signIn(ctx, contract.Login{Email: "owner@waybill.test", Password: "nope", From: "10.0.0.3"})
	}
	var f *contract.Fault
	require.ErrorAs(t, err, &f)
	assert.Equal(t, 429, f.Code)
}
