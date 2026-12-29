// Command waybill runs one service. SERVICE says which one:
// identity, freight, fleet, desk, agents or gateway.
package main

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"
	_ "time/tzdata" // the clock of the company, also in an empty container

	"gorm.io/gorm"

	"waybill/internal/agents"
	"waybill/internal/bus"
	"waybill/internal/contract"
	"waybill/internal/desk"
	"waybill/internal/fleet"
	"waybill/internal/freight"
	"waybill/internal/gateway"
	"waybill/internal/identity"
	"waybill/internal/platform"
)

type service interface {
	Register()
	Start(context.Context)
}

func main() {
	name := platform.Must("SERVICE")
	port := platform.Number("PORT", 4600)
	if len(os.Args) > 1 && os.Args[1] == "check" {
		os.Exit(check(port))
	}
	platform.Logs(name)
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	if err := run(ctx, name, port); err != nil {
		slog.Error("stopped", "error", err)
		os.Exit(1)
	}
}

func run(ctx context.Context, name string, port int) error {
	defer platform.Traces(ctx, name)()
	b := bus.New(platform.Must("RABBITMQ_URL"), name)
	sample := platform.Sample()

	var handler http.Handler
	var s service
	var db *gorm.DB
	if name == "gateway" {
		handler = gateway.New(b, gateway.Config{Secure: platform.Env("COOKIE_SECURE", "false") == "true", Traces: platform.Env("TRACES_URL", ""), Queues: platform.Env("QUEUES_URL", ""), Sample: sample}).Handler()
	} else {
		migrations, make := pick(name, b, sample)
		if make == nil {
			return fmt.Errorf("there is no service called %q", name)
		}
		var err error
		if db, err = platform.Open(ctx, platform.Must("DATABASE_URL"), migrations); err != nil {
			return err
		}
		s = make(db)
		s.Register()
		mux := http.NewServeMux()
		mux.HandleFunc("/healthz", func(w http.ResponseWriter, r *http.Request) {
			pool, err := db.DB()
			if err == nil {
				err = pool.PingContext(r.Context())
			}
			if err != nil || !b.Ready() {
				http.Error(w, "not ready", http.StatusServiceUnavailable)
				return
			}
			fmt.Fprint(w, "ok")
		})
		handler = mux
	}

	bus.Ping(b)
	stopped := make(chan struct{})
	go func() { b.Run(ctx); close(stopped) }()
	if s != nil {
		go platform.Relay(ctx, db, b)
		s.Start(ctx)
	}

	server := &http.Server{Addr: fmt.Sprintf(":%d", port), Handler: handler, ReadHeaderTimeout: 10 * time.Second, ReadTimeout: 60 * time.Second, WriteTimeout: 60 * time.Second, IdleTimeout: 2 * time.Minute}
	failed := make(chan error, 1)
	go func() { failed <- server.ListenAndServe() }()
	slog.Info("ready", "port", port, "sample", sample)
	select {
	case err := <-failed:
		return err
	case <-ctx.Done():
	}
	last, stop := context.WithTimeout(context.Background(), 5*time.Second)
	defer stop()
	if err := server.Shutdown(last); err != nil && !errors.Is(err, context.DeadlineExceeded) {
		slog.Warn("could not close every request", "error", err)
	}
	<-stopped
	return nil
}

func pick(name string, b *bus.Bus, sample bool) (fs.FS, func(*gorm.DB) service) {
	switch name {
	case contract.Identity:
		return identity.Migrations(), func(db *gorm.DB) service {
			return identity.New(db, b, sample, platform.Env("SAMPLE_PASSWORD", "waybill-demo"))
		}
	case contract.Freight:
		return freight.Migrations(), func(db *gorm.DB) service { return freight.New(db, b, sample) }
	case contract.Fleet:
		return fleet.Migrations(), func(db *gorm.DB) service { return fleet.New(db, b, sample) }
	case contract.Desk:
		return desk.Migrations(), func(db *gorm.DB) service { return desk.New(db, b, sample) }
	case contract.Agents:
		return agents.Migrations(), func(db *gorm.DB) service { return agents.New(db, b, sample) }
	}
	return nil, nil
}

// check is what Docker runs to see if this service is well.
func check(port int) int {
	c := http.Client{Timeout: 2 * time.Second}
	r, err := c.Get(fmt.Sprintf("http://127.0.0.1:%d/healthz", port))
	if err != nil {
		return 1
	}
	defer r.Body.Close()
	if r.StatusCode != http.StatusOK {
		return 1
	}
	return 0
}
