// Package platform is the ground every service stands on: settings, logs,
// traces, the database, and the outbox that makes sure no event gets lost.
package platform

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"io/fs"
	"log/slog"
	"os"
	"strconv"
	"time"

	"github.com/pressly/goose/v3"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/exporters/otlp/otlptrace/otlptracehttp"
	"go.opentelemetry.io/otel/sdk/resource"
	"go.opentelemetry.io/otel/sdk/trace"
	semconv "go.opentelemetry.io/otel/semconv/v1.37.0"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"waybill/internal/bus"
	"waybill/internal/contract"
)

func Env(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func Must(key string) string {
	v := os.Getenv(key)
	if v == "" {
		slog.Error("a setting is missing", "name", key)
		os.Exit(1)
	}
	return v
}

func Number(key string, fallback int) int {
	if n, err := strconv.Atoi(os.Getenv(key)); err == nil {
		return n
	}
	return fallback
}

// Sample says whether the sample company is on: made-up trucks that drive on their own.
func Sample() bool { return Env("SAMPLE_COMPANY", "false") == "true" }

// Zone is the clock the company lives by. Delivery windows are written in it.
func Zone() *time.Location {
	z, err := time.LoadLocation(Env("COMPANY_TIMEZONE", "Africa/Casablanca"))
	if err != nil {
		return time.UTC
	}
	return z
}

func Logs(service string) {
	slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{ReplaceAttr: func(_ []string, a slog.Attr) slog.Attr {
		if a.Key == slog.TimeKey {
			return slog.String("time", a.Value.Time().UTC().Format("2006-01-02T15:04:05.000Z"))
		}
		return a
	}})).With("service", service))
}

// Traces sends what every request did to Jaeger. Without an address it stays quiet.
func Traces(ctx context.Context, service string) func() {
	url := os.Getenv("OTLP_ENDPOINT")
	if url == "" {
		return func() {}
	}
	exporter, err := otlptracehttp.New(ctx, otlptracehttp.WithEndpointURL(url+"/v1/traces"))
	if err != nil {
		slog.Warn("traces are off", "error", err)
		return func() {}
	}
	res := resource.NewSchemaless(semconv.ServiceName("waybill-" + service))
	p := trace.NewTracerProvider(trace.WithBatcher(exporter), trace.WithResource(res), trace.WithSampler(trace.ParentBased(trace.TraceIDRatioBased(0.5))))
	otel.SetTracerProvider(p)
	return func() {
		ctx, stop := context.WithTimeout(context.Background(), 3*time.Second)
		defer stop()
		_ = p.Shutdown(ctx)
	}
}

// Open connects to the database of this service and brings its tables up to date.
func Open(ctx context.Context, url string, migrations fs.FS) (*gorm.DB, error) {
	db, err := gorm.Open(postgres.Open(url), &gorm.Config{
		Logger:                 logger.New(slogWriter{}, logger.Config{SlowThreshold: 400 * time.Millisecond, LogLevel: logger.Warn, IgnoreRecordNotFoundError: true}),
		SkipDefaultTransaction: true, PrepareStmt: true, TranslateError: true,
		NowFunc: func() time.Time { return time.Now().UTC().Truncate(time.Microsecond) },
	})
	if err != nil {
		return nil, err
	}
	pool, err := db.DB()
	if err != nil {
		return nil, err
	}
	pool.SetMaxOpenConns(16)
	pool.SetMaxIdleConns(6)
	pool.SetConnMaxIdleTime(5 * time.Minute)
	return db, migrate(ctx, pool, migrations)
}

func migrate(ctx context.Context, pool *sql.DB, migrations fs.FS) error {
	goose.SetLogger(goose.NopLogger())
	p, err := goose.NewProvider(goose.DialectPostgres, pool, migrations)
	if err != nil {
		return err
	}
	done, err := p.Up(ctx)
	for _, m := range done {
		slog.Info("changed the database", "file", m.Source.Path)
	}
	return err
}

type slogWriter struct{}

func (slogWriter) Printf(format string, args ...any) {
	if len(args) > 1 {
		slog.Warn("database", "note", args[1])
	}
}

// ---- Outbox ----

// Outgoing is an event that waits in the database until RabbitMQ has it. It is
// written in the same transaction as the change it tells about.
type Outgoing struct {
	Seq    int64 `gorm:"primaryKey"`
	ID     string
	Name   string
	At     time.Time
	Who    string
	Body   string
	SentAt *time.Time
}

func (Outgoing) TableName() string { return "outbox" }

var poke = make(chan struct{}, 1)

// Emit stores an event. Call it with the transaction that made the change.
func Emit(ctx context.Context, tx *gorm.DB, name string, body any) error {
	raw, err := json.Marshal(body)
	if err != nil {
		return err
	}
	who, _ := json.Marshal(bus.WhoIs(ctx))
	if err := tx.WithContext(ctx).Omit("Seq").Create(&Outgoing{ID: bus.NewID(), Name: name, At: time.Now().UTC(), Who: string(who), Body: string(raw)}).Error; err != nil {
		return err
	}
	select {
	case poke <- struct{}{}:
	default:
	}
	return nil
}

// Note writes a line in the activity log of the company.
func Note(ctx context.Context, tx *gorm.DB, area, text, target string) error {
	return Emit(ctx, tx, contract.Logged, contract.LogEvent{Area: area, Text: text, Target: target})
}

// Relay sends waiting events in order, and cleans up what was sent long ago.
func Relay(ctx context.Context, db *gorm.DB, b *bus.Bus) {
	clean := time.NewTicker(10 * time.Minute)
	defer clean.Stop()
	for {
		sent, err := relay(ctx, db, b)
		if err != nil && ctx.Err() == nil {
			slog.Warn("events are waiting", "error", err)
		}
		if err == nil && sent > 0 {
			continue
		}
		select {
		case <-ctx.Done():
			return
		case <-poke:
		case <-time.After(time.Second):
		case <-clean.C:
			db.WithContext(ctx).Where("sent_at < ?", time.Now().Add(-time.Hour)).Delete(&Outgoing{})
		}
		if err != nil {
			time.Sleep(time.Second)
		}
	}
}

func relay(ctx context.Context, db *gorm.DB, b *bus.Bus) (int, error) {
	sent := 0
	err := db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var rows []Outgoing
		if err := tx.Raw(`SELECT * FROM outbox WHERE sent_at IS NULL ORDER BY seq LIMIT 100 FOR UPDATE SKIP LOCKED`).Scan(&rows).Error; err != nil {
			return err
		}
		for _, r := range rows {
			e := contract.Event{ID: r.ID, Name: r.Name, At: r.At, Body: json.RawMessage(r.Body)}
			_ = json.Unmarshal([]byte(r.Who), &e.Who)
			if err := b.Publish(ctx, e); err != nil {
				return err
			}
			if err := tx.Model(&Outgoing{}).Where("seq = ?", r.Seq).Update("sent_at", time.Now().UTC()).Error; err != nil {
				return err
			}
			sent++
		}
		return nil
	})
	return sent, err
}

// Once runs f only the first time an event is seen. RabbitMQ may deliver an event twice.
func Once(ctx context.Context, db *gorm.DB, e contract.Event, f func(tx *gorm.DB) error) error {
	return db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		res := tx.Exec(`INSERT INTO seen (id, at) VALUES (?, now()) ON CONFLICT DO NOTHING`, e.ID)
		if res.Error != nil || res.RowsAffected == 0 {
			return res.Error
		}
		return f(tx)
	})
}

// Leader runs f every so often, in one copy of the service only. Something on
// wake makes it run at once. The lock counts for one schema, so two companies
// in the same database do not wait for each other.
func Leader(ctx context.Context, db *gorm.DB, key int64, every time.Duration, f func(context.Context) error, wake ...<-chan struct{}) {
	var now <-chan struct{}
	if len(wake) > 0 {
		now = wake[0]
	}
	for ctx.Err() == nil {
		pool, err := db.DB()
		if err == nil {
			_ = lead(ctx, pool, key, every, f, now)
		}
		select {
		case <-ctx.Done():
		case <-time.After(5 * time.Second):
		}
	}
}

func lead(ctx context.Context, pool *sql.DB, key int64, every time.Duration, f func(context.Context) error, now <-chan struct{}) error {
	conn, err := pool.Conn(ctx)
	if err != nil {
		return err
	}
	defer conn.Close()
	var mine bool
	if err := conn.QueryRowContext(ctx, `SELECT pg_try_advisory_lock(hashtextextended(current_schema(), $1))`, key).Scan(&mine); err != nil || !mine {
		return err
	}
	defer conn.ExecContext(context.Background(), `SELECT pg_advisory_unlock(hashtextextended(current_schema(), $1))`, key) //nolint:errcheck
	tick := time.NewTicker(every)
	defer tick.Stop()
	for {
		if err := conn.PingContext(ctx); err != nil {
			return err
		}
		if err := f(ctx); err != nil && !errors.Is(err, context.Canceled) {
			slog.Error("the clock work failed", "error", err)
		}
		select {
		case <-ctx.Done():
			return nil
		case <-tick.C:
		case <-now:
		}
	}
}

// First turns "no such row" into a message for people.
func First[T any](tx *gorm.DB, what string) (T, error) {
	var row T
	err := tx.Take(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return row, contract.Missing(what)
	}
	return row, err
}
