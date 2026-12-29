package testkit

import (
	"errors"
	"sync/atomic"
	"testing"

	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

var errDown = errors.New("the database went away")

// Breaker lets one chosen step in the database fail.
type Breaker struct {
	at    atomic.Int64 // how many steps from now, 0 for none
	fired atomic.Bool
	db    *gorm.DB
	sums  []string
}

// NewBreaker watches a database. The queries in sums count what may not change when something fails.
func NewBreaker(t testing.TB, db *gorm.DB, sums ...string) *Breaker {
	t.Helper()
	b := &Breaker{db: db, sums: sums}
	step := func(tx *gorm.DB) {
		if b.at.Load() > 0 && b.at.Add(-1) == 0 {
			b.fired.Store(true)
			_ = tx.AddError(errDown)
		}
	}
	c := db.Callback()
	require.NoError(t, c.Query().Before("gorm:query").Register("testkit:query", step))
	require.NoError(t, c.Raw().Before("gorm:raw").Register("testkit:raw", step))
	require.NoError(t, c.Row().Before("gorm:row").Register("testkit:row", step))
	require.NoError(t, c.Create().Before("gorm:create").Register("testkit:create", step))
	require.NoError(t, c.Update().Before("gorm:update").Register("testkit:update", step))
	require.NoError(t, c.Delete().Before("gorm:delete").Register("testkit:delete", step))
	return b
}

func (b *Breaker) count(t testing.TB) []int64 {
	t.Helper()
	out := make([]int64, len(b.sums))
	for i, q := range b.sums {
		require.NoError(t, b.db.Raw(q).Scan(&out[i]).Error)
	}
	return out
}

// Every runs f again and again. The first time its first step in the database fails, then the
// second, until nothing fails and f works. A failure has to be told, and it may leave nothing half done.
func (b *Breaker) Every(t testing.TB, what string, f func() error) {
	t.Helper()
	before := b.count(t)
	for k := int64(1); k < 200; k++ {
		b.fired.Store(false)
		b.at.Store(k)
		err := f()
		b.at.Store(0)
		if !b.fired.Load() {
			require.NoError(t, err, "%s, when nothing fails", what)
			return
		}
		require.Error(t, err, "%s: step %d failed and nobody was told", what, k)
		require.Equal(t, before, b.count(t), "%s: step %d failed and left something behind", what, k)
	}
	t.Fatalf("%s never ends", what)
}
