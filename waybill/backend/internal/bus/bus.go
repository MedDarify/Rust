// Package bus is how the services talk, over RabbitMQ.
//
// There are two roads. A question goes to the exchange "waybill.calls" and
// lands in the queue of one service, which answers on the reply queue of
// whoever asked. An event goes to the exchange "waybill.events", and every
// service that wants it keeps its own copy in its own queue.
package bus

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"runtime/debug"
	"strconv"
	"sync"
	"time"

	amqp "github.com/rabbitmq/amqp091-go"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/codes"
	"go.opentelemetry.io/otel/propagation"
	"go.opentelemetry.io/otel/trace"

	"waybill/internal/contract"
)

const (
	patience = 12 * time.Second // how long a caller waits for an answer
	tries    = 5                // how often an event is tried before it goes to the dead queue
)

type handler func(context.Context, []byte) (any, error)
type listener func(context.Context, contract.Event) error

type Bus struct {
	url     string
	service string
	Space   string // the first word of every name in RabbitMQ; tests use their own

	mu     sync.Mutex // guards the two channels: one publisher at a time
	ask    *amqp.Channel
	out    *amqp.Channel
	ready  chan struct{}
	waits  sync.Map // correlation id -> chan amqp.Delivery
	answer map[string]handler
	hear   map[string][]listener
	all    []listener // the gateway hears everything, on a queue that goes away with it
}

func New(url, service string) *Bus {
	return &Bus{url: url, service: service, Space: "waybill", ready: make(chan struct{}), answer: map[string]handler{}, hear: map[string][]listener{}}
}

func (b *Bus) name(s string) string { return b.Space + "." + s }

// Wipe removes everything a test left in RabbitMQ.
func Wipe(url, space string) error {
	conn, err := amqp.Dial(url)
	if err != nil {
		return err
	}
	defer conn.Close()
	ch, err := conn.Channel()
	if err != nil {
		return err
	}
	for _, s := range []string{contract.Identity, contract.Freight, contract.Fleet, contract.Desk, contract.Agents} {
		_, _ = ch.QueueDelete(space+".calls."+s, false, false, false)
		_, _ = ch.QueueDelete(space+".events."+s, false, false, false)
	}
	_, _ = ch.QueueDelete(space+".dead", false, false, false)
	for _, x := range []string{"calls", "events", "dead"} {
		_ = ch.ExchangeDelete(space+"."+x, false, false)
	}
	return nil
}

// Handle answers one question. Register every handler before Run.
func Handle[In, Out any](b *Bus, c contract.Call[In, Out], f func(context.Context, In) (Out, error)) {
	if c.Service != b.service {
		panic(c.Route() + " does not belong to " + b.service)
	}
	b.answer[c.Name] = func(ctx context.Context, body []byte) (any, error) {
		var in In
		if err := json.Unmarshal(body, &in); err != nil {
			return nil, contract.Wrong("", "This request could not be read.")
		}
		return f(ctx, in)
	}
}

// On listens to one event. Every service has one queue, so its events are
// worked on in the order they came.
func On[T any](b *Bus, name string, f func(context.Context, contract.Event, T) error) {
	b.hear[name] = append(b.hear[name], func(ctx context.Context, e contract.Event) error {
		var body T
		if err := json.Unmarshal(e.Body, &body); err != nil {
			return err
		}
		return f(ctx, e, body)
	})
}

// Everything hears all events, for the live view in the browser.
func (b *Bus) Everything(f func(contract.Event)) {
	b.all = append(b.all, func(_ context.Context, e contract.Event) error { f(e); return nil })
}

// Ask sends a question and waits for the answer.
func Ask[In, Out any](ctx context.Context, b *Bus, c contract.Call[In, Out], in In) (Out, error) {
	var out Out
	body, err := json.Marshal(in)
	if err != nil {
		return out, err
	}
	raw, err := b.Raw(ctx, c.Service, c.Name, body)
	if err != nil {
		return out, err
	}
	return out, json.Unmarshal(raw, &out)
}

// Raw is Ask without the types. The gateway uses it to pass answers on untouched.
func (b *Bus) Raw(ctx context.Context, service, name string, body []byte) ([]byte, error) {
	ctx, span := otel.Tracer("bus").Start(ctx, service+"."+name, trace.WithSpanKind(trace.SpanKindClient), trace.WithAttributes(attribute.String("messaging.system", "rabbitmq")))
	defer span.End()
	ctx, stop := context.WithTimeout(ctx, patience)
	defer stop()

	late := &contract.Fault{Code: 503, Message: "The " + service + " service is not answering. Please try again in a moment."}
	select {
	case <-b.started():
	case <-ctx.Done():
		return nil, late
	}
	id := NewID()
	wait := make(chan amqp.Delivery, 1)
	b.waits.Store(id, wait)
	defer b.waits.Delete(id)

	b.mu.Lock()
	ch := b.ask
	var err error
	if ch == nil {
		err = amqp.ErrClosed
	} else {
		err = ch.PublishWithContext(ctx, b.name("calls"), service, true, false, amqp.Publishing{
			ContentType: "application/json", Type: name, CorrelationId: id, ReplyTo: "amq.rabbitmq.reply-to",
			Expiration: strconv.FormatInt(patience.Milliseconds(), 10), Headers: headers(ctx), Body: body, AppId: b.service,
		})
	}
	b.mu.Unlock()
	if err != nil {
		span.SetStatus(codes.Error, err.Error())
		return nil, late
	}
	select {
	case d := <-wait:
		if d.Type == "fault" {
			f := &contract.Fault{}
			if json.Unmarshal(d.Body, f) != nil || f.Code == 0 {
				f = late
			}
			span.SetStatus(codes.Error, f.Message)
			return nil, f
		}
		return d.Body, nil
	case <-ctx.Done():
		span.SetStatus(codes.Error, "no answer in time")
		return nil, late
	}
}

// Publish sends an event and waits until RabbitMQ has it.
func (b *Bus) Publish(ctx context.Context, e contract.Event) error {
	body, err := json.Marshal(e)
	if err != nil {
		return err
	}
	b.mu.Lock()
	if b.out == nil {
		b.mu.Unlock()
		return amqp.ErrClosed
	}
	done, err := b.out.PublishWithDeferredConfirmWithContext(ctx, b.name("events"), e.Name, false, false, amqp.Publishing{
		ContentType: "application/json", DeliveryMode: amqp.Persistent, MessageId: e.ID, Timestamp: e.At, Type: e.Name, AppId: b.service, Headers: headers(ctx), Body: body,
	})
	b.mu.Unlock()
	if err != nil {
		return err
	}
	ok, err := done.WaitContext(ctx)
	if err != nil {
		return err
	}
	if !ok {
		return errors.New("RabbitMQ did not take the event")
	}
	return nil
}

// Ready says whether we are connected right now.
func (b *Bus) Ready() bool {
	select {
	case <-b.started():
		return true
	default:
		return false
	}
}

// Ping lets the gateway see whether this service is up.
func Ping(b *Bus) {
	if len(b.answer) > 0 {
		b.answer["ping"] = func(context.Context, []byte) (any, error) { return contract.Done{Message: "here"}, nil }
	}
}

func (b *Bus) started() chan struct{} { b.mu.Lock(); defer b.mu.Unlock(); return b.ready }

// Run keeps the connection alive until ctx ends. It connects again on its own.
func (b *Bus) Run(ctx context.Context) {
	for wait := time.Second; ctx.Err() == nil; {
		began := time.Now()
		err := b.live(ctx)
		if ctx.Err() != nil {
			return
		}
		if time.Since(began) > time.Minute {
			wait = time.Second
		}
		slog.Warn("no connection to RabbitMQ, trying again", "in", wait.String(), "error", err)
		select {
		case <-time.After(wait):
		case <-ctx.Done():
		}
		wait = min(wait*2, 15*time.Second)
	}
}

func (b *Bus) live(ctx context.Context) error {
	conn, err := amqp.DialConfig(b.url, amqp.Config{Heartbeat: 10 * time.Second, Locale: "en_US", Properties: amqp.Table{"connection_name": b.service}})
	if err != nil {
		return err
	}
	defer conn.Close()
	setup, err := conn.Channel()
	if err != nil {
		return err
	}
	for name, kind := range map[string]string{b.name("calls"): "direct", b.name("events"): "topic", b.name("dead"): "fanout"} {
		if err := setup.ExchangeDeclare(name, kind, true, false, false, false, nil); err != nil {
			return err
		}
	}
	if _, err := setup.QueueDeclare(b.name("dead"), true, false, false, false, nil); err != nil {
		return err
	}
	if err := setup.QueueBind(b.name("dead"), "", b.name("dead"), false, nil); err != nil {
		return err
	}

	ask, err := conn.Channel()
	if err != nil {
		return err
	}
	replies, err := ask.Consume("amq.rabbitmq.reply-to", "", true, false, false, false, nil)
	if err != nil {
		return err
	}
	returned := ask.NotifyReturn(make(chan amqp.Return, 16))
	out, err := conn.Channel()
	if err != nil {
		return err
	}
	if err := out.Confirm(false); err != nil {
		return err
	}

	work, stop := context.WithCancel(ctx)
	defer stop()
	go func() {
		for d := range replies {
			if w, ok := b.waits.Load(d.CorrelationId); ok {
				w.(chan amqp.Delivery) <- d
			}
		}
	}()
	go func() { // Nobody owns that queue right now: tell the caller at once instead of letting them wait.
		for r := range returned {
			if w, ok := b.waits.Load(r.CorrelationId); ok {
				w.(chan amqp.Delivery) <- amqp.Delivery{Type: "fault"}
			}
		}
	}()
	if len(b.answer) > 0 {
		if err := b.serve(work, conn, setup); err != nil {
			return err
		}
	}
	if len(b.hear) > 0 {
		if err := b.listen(work, conn, setup); err != nil {
			return err
		}
	}
	if len(b.all) > 0 {
		if err := b.watch(work, conn, setup); err != nil {
			return err
		}
	}

	b.mu.Lock()
	b.ask, b.out = ask, out
	close(b.ready)
	b.mu.Unlock()
	slog.Info("connected to RabbitMQ", "answers", len(b.answer), "listens", len(b.hear))

	closed := conn.NotifyClose(make(chan *amqp.Error, 1))
	broken := ask.NotifyClose(make(chan *amqp.Error, 1))
	broken2 := out.NotifyClose(make(chan *amqp.Error, 1))
	err = nil
	select {
	case <-ctx.Done():
	case e := <-closed:
		err = fmt.Errorf("connection closed: %v", e)
	case e := <-broken:
		err = fmt.Errorf("channel closed: %v", e)
	case e := <-broken2:
		err = fmt.Errorf("channel closed: %v", e)
	}
	b.mu.Lock()
	b.ask, b.out, b.ready = nil, nil, make(chan struct{})
	b.mu.Unlock()
	return err
}

// serve takes questions from the queue of this service. Start a second copy of
// a service and the two share the queue.
func (b *Bus) serve(ctx context.Context, conn *amqp.Connection, setup *amqp.Channel) error {
	queue := b.name("calls." + b.service)
	if _, err := setup.QueueDeclare(queue, true, true, false, false, nil); err != nil {
		return err
	}
	if err := setup.QueueBind(queue, b.service, b.name("calls"), false, nil); err != nil {
		return err
	}
	ch, err := conn.Channel()
	if err != nil {
		return err
	}
	if err := ch.Qos(48, 0, false); err != nil {
		return err
	}
	in, err := ch.Consume(queue, "", false, false, false, false, nil)
	if err != nil {
		return err
	}
	var mu sync.Mutex
	go func() {
		for d := range in {
			go func() {
				kind, body := "answer", []byte("{}")
				res, err := b.reply(ctx, d)
				if err == nil {
					body, err = json.Marshal(res)
				}
				if err != nil {
					kind = "fault"
					body, _ = json.Marshal(fault(d.Type, err))
				}
				mu.Lock()
				defer mu.Unlock()
				_ = ch.PublishWithContext(ctx, "", d.ReplyTo, false, false, amqp.Publishing{ContentType: "application/json", CorrelationId: d.CorrelationId, Type: kind, Body: body})
				_ = d.Ack(false)
			}()
		}
	}()
	return nil
}

func (b *Bus) reply(ctx context.Context, d amqp.Delivery) (res any, err error) {
	ctx = read(ctx, d.Headers)
	ctx, span := otel.Tracer("bus").Start(ctx, b.service+"."+d.Type, trace.WithSpanKind(trace.SpanKindServer))
	defer span.End()
	defer func() {
		if p := recover(); p != nil {
			slog.Error("a handler broke", "call", d.Type, "panic", p, "stack", string(debug.Stack()))
			err = errors.New("panic")
		}
		if err != nil {
			span.SetStatus(codes.Error, err.Error())
		}
	}()
	h, ok := b.answer[d.Type]
	if !ok {
		return nil, contract.Missing("This question")
	}
	return h(ctx, d.Body)
}

func fault(name string, err error) *contract.Fault {
	var f *contract.Fault
	if errors.As(err, &f) {
		return f
	}
	slog.Error("a call failed", "call", name, "error", err)
	return &contract.Fault{Code: 500, Message: "Something went wrong on our side. Please try again."}
}

// listen keeps this service's own copy of the events it wants. The queue
// stays when the service is down, so nothing is missed.
func (b *Bus) listen(ctx context.Context, conn *amqp.Connection, setup *amqp.Channel) error {
	queue := b.name("events." + b.service)
	if _, err := setup.QueueDeclare(queue, true, false, false, false, amqp.Table{
		"x-queue-type": "quorum", "x-delivery-limit": int32(tries), "x-dead-letter-exchange": b.name("dead"),
	}); err != nil {
		return err
	}
	for name := range b.hear {
		if err := setup.QueueBind(queue, name, b.name("events"), false, nil); err != nil {
			return err
		}
	}
	ch, err := conn.Channel()
	if err != nil {
		return err
	}
	if err := ch.Qos(20, 0, false); err != nil {
		return err
	}
	in, err := ch.Consume(queue, "", false, false, false, false, nil)
	if err != nil {
		return err
	}
	go func() {
		for d := range in {
			if err := b.work(ctx, d); err != nil {
				slog.Warn("an event could not be handled", "event", d.Type, "id", d.MessageId, "error", err)
				time.Sleep(300 * time.Millisecond)
				_ = d.Nack(false, true) // after five tries RabbitMQ moves it to the dead queue
				continue
			}
			_ = d.Ack(false)
		}
	}()
	return nil
}

func (b *Bus) work(ctx context.Context, d amqp.Delivery) (err error) {
	ctx = read(ctx, d.Headers)
	ctx, span := otel.Tracer("bus").Start(ctx, "on "+d.RoutingKey, trace.WithSpanKind(trace.SpanKindConsumer))
	defer span.End()
	defer func() {
		if p := recover(); p != nil {
			slog.Error("a listener broke", "event", d.RoutingKey, "panic", p, "stack", string(debug.Stack()))
			err = errors.New("panic")
		}
		if err != nil {
			span.SetStatus(codes.Error, err.Error())
		}
	}()
	var e contract.Event
	if err := json.Unmarshal(d.Body, &e); err != nil {
		return err
	}
	ctx = As(ctx, e.Who)
	for _, f := range b.hear[d.RoutingKey] {
		if err := f(ctx, e); err != nil {
			return err
		}
	}
	return nil
}

func (b *Bus) watch(ctx context.Context, conn *amqp.Connection, setup *amqp.Channel) error {
	q, err := setup.QueueDeclare("", false, true, true, false, nil)
	if err != nil {
		return err
	}
	if err := setup.QueueBind(q.Name, "#", b.name("events"), false, nil); err != nil {
		return err
	}
	in, err := setup.Consume(q.Name, "", true, true, false, false, nil)
	if err != nil {
		return err
	}
	go func() {
		for d := range in {
			var e contract.Event
			if json.Unmarshal(d.Body, &e) == nil {
				for _, f := range b.all {
					_ = f(ctx, e)
				}
			}
		}
	}()
	return nil
}

// ---- Who is asking, and which trace this belongs to ----

type whoKey struct{}

func As(ctx context.Context, w contract.Who) context.Context {
	return context.WithValue(ctx, whoKey{}, w)
}
func WhoIs(ctx context.Context) contract.Who {
	w, _ := ctx.Value(whoKey{}).(contract.Who)
	return w
}

type carrier amqp.Table

func (c carrier) Get(k string) string { s, _ := c[k].(string); return s }
func (c carrier) Set(k, v string)     { c[k] = v }
func (c carrier) Keys() []string {
	keys := make([]string, 0, len(c))
	for k := range c {
		keys = append(keys, k)
	}
	return keys
}

func headers(ctx context.Context) amqp.Table {
	h := carrier{}
	propagation.TraceContext{}.Inject(ctx, h)
	who, _ := json.Marshal(WhoIs(ctx))
	h["who"] = string(who)
	return amqp.Table(h)
}

func read(ctx context.Context, h amqp.Table) context.Context {
	ctx = propagation.TraceContext{}.Extract(ctx, carrier(h))
	var w contract.Who
	if s, ok := h["who"].(string); ok && json.Unmarshal([]byte(s), &w) == nil {
		ctx = As(ctx, w)
	}
	return ctx
}

func NewID() string {
	b := make([]byte, 12)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}
