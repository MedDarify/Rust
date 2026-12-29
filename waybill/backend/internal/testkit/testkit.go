// Package testkit gives every test a database schema and a RabbitMQ corner of its own.
package testkit

import (
	"context"
	"crypto/rand"
	"io/fs"
	"os"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"
	"gorm.io/gorm"

	"waybill/internal/platform"
)

// Database needs TEST_DATABASE=postgres://user:password@host:port/postgres and skips the test without it.
func Database(t testing.TB, migrations fs.FS) *gorm.DB {
	t.Helper()
	url := os.Getenv("TEST_DATABASE")
	if url == "" {
		skip(t, "TEST_DATABASE")
	}
	schema := "test_" + own()
	admin, err := platform.Open(context.Background(), url, os.DirFS(t.TempDir()))
	if err != nil && !strings.Contains(err.Error(), "no migration") {
		require.NoError(t, err)
	}
	require.NoError(t, admin.Exec("CREATE SCHEMA "+schema).Error)
	sep := "?"
	if strings.Contains(url, "?") {
		sep = "&"
	}
	db, err := platform.Open(context.Background(), url+sep+"search_path="+schema, migrations)
	require.NoError(t, err)
	t.Cleanup(func() {
		pool, _ := db.DB()
		_ = pool.Close()
		admin.Exec("DROP SCHEMA " + schema + " CASCADE")
		pool, _ = admin.DB()
		_ = pool.Close()
	})
	return db
}

// Rabbit needs TEST_RABBITMQ=amqp://user:password@host:port/ and skips the test without it.
func Rabbit(t testing.TB) (url, space string) {
	t.Helper()
	url = os.Getenv("TEST_RABBITMQ")
	if url == "" {
		skip(t, "TEST_RABBITMQ")
	}
	return url, "test" + own()
}

// skip leaves a test out on a computer without the servers. In the pipeline that would hide a mistake.
func skip(t testing.TB, name string) {
	t.Helper()
	if os.Getenv("CI") != "" {
		t.Fatalf("the pipeline has to set %s", name)
	}
	t.Skip("no " + name)
}

// own is a name nobody else has. The clock is not enough: packages are tested at the same time.
func own() string { return strings.ToLower(rand.Text()) }
