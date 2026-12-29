package gateway

import (
	"context"
	"encoding/csv"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
	"github.com/prometheus/client_golang/prometheus/promhttp"
	"go.opentelemetry.io/contrib/instrumentation/github.com/gin-gonic/gin/otelgin"

	"waybill/internal/bus"
	"waybill/internal/contract"
)

type Config struct {
	Secure         bool
	Traces, Queues string
	Sample         bool
}

type Gateway struct {
	bus  *bus.Bus
	conf Config
	live *hub

	mu       sync.Mutex
	sessions map[string]known
}
type known struct {
	session contract.Session
	until   time.Time
}

const (
	cookie  = "waybill"
	biggest = 6 << 20 // the largest file somebody can send
)

var (
	took   = promauto.NewHistogramVec(prometheus.HistogramOpts{Name: "waybill_http_seconds", Help: "How long requests take.", Buckets: []float64{.005, .01, .025, .05, .1, .25, .5, 1, 2.5}}, []string{"method", "path", "code"})
	people = promauto.NewGauge(prometheus.GaugeOpts{Name: "waybill_live_browsers", Help: "Open live connections."})
	heard  = promauto.NewCounterVec(prometheus.CounterOpts{Name: "waybill_events_total", Help: "Events the gateway heard."}, []string{"name"})
)

func New(b *bus.Bus, conf Config) *Gateway {
	g := &Gateway{bus: b, conf: conf, live: newHub(), sessions: map[string]known{}}
	b.Everything(g.live.hear)
	return g
}

// Handler builds the HTTP side.
func (w *Gateway) Handler() http.Handler {
	gin.SetMode(gin.ReleaseMode)
	e := gin.New()
	_ = e.SetTrustedProxies([]string{"127.0.0.1", "::1", "10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"})
	e.Use(gin.CustomRecovery(func(g *gin.Context, v any) {
		slog.Error("a request crashed", "path", g.Request.URL.Path, "error", fmt.Sprint(v))
		fail(g, errors.New("crash"))
	}), measure, otelgin.Middleware("waybill-gateway", otelgin.WithFilter(func(r *http.Request) bool {
		return r.URL.Path != "/healthz" && r.URL.Path != "/metrics" && r.URL.Path != "/api/live"
	})))
	e.GET("/healthz", func(g *gin.Context) {
		if !w.bus.Ready() {
			g.String(http.StatusServiceUnavailable, "waiting for RabbitMQ")
			return
		}
		g.String(http.StatusOK, "ok")
	})
	e.GET("/metrics", gin.WrapH(promhttp.Handler()))

	api := e.Group("/api", headers, sameSite)
	for _, r := range Table {
		steps := []gin.HandlerFunc{w.allow(r.Right), r.run(w.bus)}
		if r.Tag == "People" && r.Method != http.MethodGet {
			// Accounts changed: the next request asks again who this is, instead of in some seconds.
			steps = append(steps, func(*gin.Context) { w.forget() })
		}
		api.Handle(r.Method, r.Path, steps...)
	}
	w.account(api)
	w.files(api)
	w.extras(api)
	docs(api)
	e.NoRoute(func(g *gin.Context) { fail(g, contract.Missing("This address")) })
	return e
}

func measure(g *gin.Context) {
	at := time.Now()
	g.Next()
	path := g.FullPath()
	if path == "" {
		path = "other"
	}
	if path != "/api/live" {
		took.WithLabelValues(g.Request.Method, path, fmt.Sprint(g.Writer.Status())).Observe(time.Since(at).Seconds())
	}
	if len(g.Errors) > 0 {
		slog.Error("a request failed", "path", path, "error", g.Errors.String())
	}
}

func headers(g *gin.Context) {
	h := g.Writer.Header()
	h.Set("Cache-Control", "no-store")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Referrer-Policy", "same-origin")
	g.Request.Body = http.MaxBytesReader(g.Writer, g.Request.Body, biggest+64<<10)
}

// sameSite turns down changes that another website sends with somebody's cookie.
func sameSite(g *gin.Context) {
	if g.Request.Method == http.MethodGet || g.Request.Method == http.MethodHead {
		return
	}
	if site := g.GetHeader("Sec-Fetch-Site"); site != "" {
		if site != "same-origin" && site != "none" {
			fail(g, contract.Denied("This request came from another website."))
		}
		return
	}
	origin := g.GetHeader("Origin")
	if origin == "" {
		return // not a browser
	}
	u, err := url.Parse(origin)
	if err != nil || u.Host != g.Request.Host && u.Host != g.GetHeader("X-Forwarded-Host") {
		fail(g, contract.Denied("This request came from another website."))
	}
}

// allow looks up who is asking, and if they may.
func (w *Gateway) allow(right string) gin.HandlerFunc {
	return func(g *gin.Context) {
		if right == Open {
			return
		}
		s, err := w.who(g)
		if err != nil {
			fail(g, err)
			return
		}
		if right != Any && !slices.Contains(roles[s.User.Role], right) {
			fail(g, contract.Denied("Your account may look at this, but not change it."))
			return
		}
		g.Request = g.Request.WithContext(bus.As(g.Request.Context(), contract.Who{ID: s.User.ID, Name: s.User.Name, Role: s.User.Role}))
	}
}

var signedOut = &contract.Fault{Code: http.StatusUnauthorized, Message: "Please sign in."}

func (w *Gateway) who(g *gin.Context) (contract.Session, error) {
	token, err := g.Cookie(cookie)
	if err != nil || token == "" {
		return contract.Session{}, signedOut
	}
	now := time.Now()
	w.mu.Lock()
	k, ok := w.sessions[token]
	if len(w.sessions) > 5000 {
		clear(w.sessions)
	}
	w.mu.Unlock()
	if ok && now.Before(k.until) {
		return k.session, nil
	}
	s, err := bus.Ask(g.Request.Context(), w.bus, contract.CheckSession, contract.Token{Token: token})
	if err != nil {
		return s, err
	}
	w.mu.Lock()
	w.sessions[token] = known{session: s, until: now.Add(10 * time.Second)}
	w.mu.Unlock()
	return s, nil
}

func (w *Gateway) forget() { w.mu.Lock(); clear(w.sessions); w.mu.Unlock() }

func (w *Gateway) account(api *gin.RouterGroup) {
	keep := func(g *gin.Context, s contract.Session) {
		http.SetCookie(g.Writer, &http.Cookie{Name: cookie, Value: s.Token, Path: "/", MaxAge: 14 * 24 * 3600, HttpOnly: true, Secure: w.conf.Secure, SameSite: http.SameSiteLaxMode})
		g.JSON(http.StatusOK, w.me(s))
	}
	api.GET("/start", func(g *gin.Context) { answer(g, w.bus, contract.GetStart, contract.Empty{}) })
	api.POST("/start", func(g *gin.Context) { enter(g, w.bus, contract.StartCompany, keep) })
	api.POST("/join", func(g *gin.Context) { enter(g, w.bus, contract.JoinCompany, keep) })
	api.POST("/session", func(g *gin.Context) {
		var in contract.Login
		if err := bind(g, &in); err != nil {
			fail(g, err)
			return
		}
		in.From = g.ClientIP()
		s, err := bus.Ask(g.Request.Context(), w.bus, contract.SignIn, in)
		if err != nil {
			fail(g, err)
			return
		}
		keep(g, s)
	})
	api.GET("/session", func(g *gin.Context) {
		s, err := w.who(g)
		if err != nil {
			fail(g, err)
			return
		}
		g.JSON(http.StatusOK, w.me(s))
	})
	api.DELETE("/session", func(g *gin.Context) {
		if token, err := g.Cookie(cookie); err == nil {
			_, _ = bus.Ask(g.Request.Context(), w.bus, contract.SignOut, contract.Token{Token: token})
		}
		w.forget()
		http.SetCookie(g.Writer, &http.Cookie{Name: cookie, Path: "/", MaxAge: -1, HttpOnly: true, Secure: w.conf.Secure, SameSite: http.SameSiteLaxMode})
		g.JSON(http.StatusOK, contract.Done{Message: "You are signed out."})
	})
}

func (w *Gateway) me(s contract.Session) contract.Me {
	return contract.Me{User: s.User, Company: s.Company, Can: append([]string{}, roles[s.User.Role]...), Sample: w.conf.Sample}
}

func answer[In, Out any](g *gin.Context, b *bus.Bus, c contract.Call[In, Out], in In) {
	out, err := bus.Ask(g.Request.Context(), b, c, in)
	if err != nil {
		fail(g, err)
		return
	}
	g.JSON(http.StatusOK, out)
}

func enter[In any](g *gin.Context, b *bus.Bus, c contract.Call[In, contract.Session], keep func(*gin.Context, contract.Session)) {
	var in In
	if err := bind(g, &in); err != nil {
		fail(g, err)
		return
	}
	s, err := bus.Ask(g.Request.Context(), b, c, in)
	if err != nil {
		fail(g, err)
		return
	}
	keep(g, s)
}

// ---- Files ----

func (w *Gateway) files(api *gin.RouterGroup) {
	send := func(c contract.Call[contract.ID, contract.File]) gin.HandlerFunc {
		return func(g *gin.Context) {
			f, err := bus.Ask(g.Request.Context(), w.bus, c, contract.ID{ID: g.Param("id")})
			if err != nil {
				fail(g, err)
				return
			}
			show := "inline"
			if g.Query("save") != "" || !slices.Contains([]string{"application/pdf", "image/png", "image/jpeg", "image/webp"}, f.Type) {
				show = "attachment"
			}
			g.Header("Content-Disposition", fmt.Sprintf(`%s; filename="%s"`, show, strings.NewReplacer(`"`, "", "\n", "", "\r", "").Replace(f.Name)))
			// Our own page shows a file in a frame. Everything but a PDF is locked in; browsers refuse to show a PDF that is.
			policy := "frame-ancestors 'self'"
			if f.Type != "application/pdf" {
				policy += "; sandbox"
			}
			g.Header("Content-Security-Policy", policy)
			g.Data(http.StatusOK, f.Type, f.Data)
		}
	}
	api.GET("/papers/:id/file", w.allow(Any), send(contract.GetPaper))
	api.GET("/loops/:id/manifest", w.allow(Any), send(contract.LoopManifest))
	api.POST("/papers", w.allow(Paper), func(g *gin.Context) {
		name, data, err := received(g)
		if err != nil {
			fail(g, err)
			return
		}
		answer(g, w.bus, contract.UploadPaper, contract.Upload{Shipment: g.PostForm("shipment"), Kind: g.PostForm("kind"), Name: name, Data: data})
	})
	read := func(right string, c contract.Call[contract.ReadPaper, contract.ReadResult], kind string) gin.HandlerFunc {
		return func(g *gin.Context) {
			name, data, err := received(g)
			if err != nil {
				fail(g, err)
				return
			}
			answer(g, w.bus, c, contract.ReadPaper{Name: name, Data: data, Kind: kind, Store: true})
		}
	}
	api.POST("/read/order", w.allow(Load), read(Load, contract.ReadOrder, "ORDER"))
	api.POST("/read/licence", w.allow(Fleet), read(Fleet, contract.ReadLicence, "LICENCE"))
	api.GET("/log.csv", w.allow(Any), func(g *gin.Context) {
		var q contract.Query
		if err := bind(g, &q); err != nil {
			fail(g, err)
			return
		}
		q.Size, q.Page = 200, 1
		g.Header("Content-Type", "text/csv; charset=utf-8")
		g.Header("Content-Disposition", `attachment; filename="waybill-log.csv"`)
		out := csv.NewWriter(g.Writer)
		_ = out.Write([]string{"Time", "Who", "Agent", "Area", "What", "About"})
		for ; q.Page <= 25; q.Page++ {
			l, err := bus.Ask(g.Request.Context(), w.bus, contract.ReadLog, q)
			if err != nil || len(l.Entries) == 0 {
				break
			}
			for _, e := range l.Entries {
				_ = out.Write([]string{e.At.Format(time.RFC3339), safe(e.Who), map[bool]string{true: "yes", false: "no"}[e.Agent], e.Area, safe(e.Text), safe(e.Target)})
			}
		}
		out.Flush()
	})
}

// safe keeps a spreadsheet from reading a text as a formula.
func safe(s string) string {
	if s != "" && strings.ContainsRune("=+-@\t\r", rune(s[0])) {
		return "'" + s
	}
	return s
}

func received(g *gin.Context) (string, []byte, error) {
	h, err := g.FormFile("file")
	if err != nil {
		return "", nil, contract.Wrong("file", "Choose a file of up to 6 MB.")
	}
	if h.Size > biggest {
		return "", nil, contract.Wrong("file", "This file is larger than 6 MB.")
	}
	f, err := h.Open()
	if err != nil {
		return "", nil, err
	}
	defer f.Close()
	data, err := io.ReadAll(f)
	return h.Filename, data, err
}

// ---- Answers that need more than one service ----

type Badges struct {
	Exceptions int `json:"exceptions"`
	Inbox      int `json:"inbox"`
	Agents     int `json:"agents"`
	Watching   int `json:"watching"`
}
type Health struct {
	Services []ServiceHealth `json:"services"`
	Traces   string          `json:"traces"`
	Queues   string          `json:"queues"`
}
type ServiceHealth struct {
	Name string `json:"name"`
	Up   bool   `json:"up"`
	Ms   int    `json:"ms"`
}

// together runs questions at the same time. A service that is down only leaves its part empty.
func together(fs ...func()) {
	var wg sync.WaitGroup
	for _, f := range fs {
		wg.Go(f)
	}
	wg.Wait()
}

func (w *Gateway) extras(api *gin.RouterGroup) {
	api.GET("/live", w.allow(Any), w.live.stream)
	api.GET("/badges", w.allow(Any), func(g *gin.Context) {
		var out Badges
		ctx, stop := context.WithTimeout(g.Request.Context(), 4*time.Second)
		defer stop()
		together(func() {
			if x, err := bus.Ask(ctx, w.bus, contract.ListExceptions, contract.Query{Size: 1}); err == nil {
				out.Exceptions = x.Open
			}
		}, func() {
			if x, err := bus.Ask(ctx, w.bus, contract.ListThreads, contract.Query{Size: 1}); err == nil {
				out.Inbox = x.Unread
			}
		}, func() {
			if x, err := bus.Ask(ctx, w.bus, contract.ListProposals, contract.Query{State: "WAITING", Size: 1}); err == nil {
				out.Agents = x.Total
			}
		}, func() {
			if x, err := bus.Ask(ctx, w.bus, contract.GetPulse, contract.Empty{}); err == nil {
				out.Watching = x.Active
			}
		})
		g.JSON(http.StatusOK, out)
	})
	api.GET("/search", w.allow(Any), func(g *gin.Context) {
		q := contract.Query{Q: strings.TrimSpace(g.Query("q"))}
		if len(q.Q) < 2 || len(q.Q) > 100 {
			g.JSON(http.StatusOK, contract.Hits{Hits: []contract.Hit{}})
			return
		}
		var a, b contract.Hits
		together(func() { a, _ = bus.Ask(g.Request.Context(), w.bus, contract.FindFreight, q) }, func() { b, _ = bus.Ask(g.Request.Context(), w.bus, contract.FindFleet, q) })
		g.JSON(http.StatusOK, contract.Hits{Hits: append(append([]contract.Hit{}, a.Hits...), b.Hits...)})
	})
	api.GET("/health", w.allow(Any), func(g *gin.Context) {
		out := Health{Services: make([]ServiceHealth, 5), Traces: w.conf.Traces, Queues: w.conf.Queues}
		ctx, stop := context.WithTimeout(g.Request.Context(), 3*time.Second)
		defer stop()
		asks := []func(){}
		for i, name := range []string{contract.Identity, contract.Freight, contract.Fleet, contract.Desk, contract.Agents} {
			asks = append(asks, func() {
				at := time.Now()
				_, err := w.bus.Raw(ctx, name, "ping", []byte("{}"))
				out.Services[i] = ServiceHealth{Name: name, Up: err == nil, Ms: int(time.Since(at).Milliseconds())}
			})
		}
		together(asks...)
		g.JSON(http.StatusOK, out)
	})
}
