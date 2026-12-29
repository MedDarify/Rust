// Package contract holds everything the services agree on: the questions they
// can ask each other, the events they publish, and the shape of both.
//
// A question is a Call. It carries its own Go types, so the service that asks
// and the service that answers are checked against each other by the compiler.
package contract

import (
	"encoding/json"
	"time"
)

// Call is one question that one service can answer.
type Call[In, Out any] struct {
	Service string
	Name    string
}

// Route is the queue-independent name of the call, as seen in RabbitMQ and in traces.
func (c Call[In, Out]) Route() string { return c.Service + "." + c.Name }

// Fault is an error a person can read. Code follows the HTTP status codes.
type Fault struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
	Field   string `json:"field,omitempty"`
}

func (f *Fault) Error() string { return f.Message }

func Wrong(field, message string) *Fault { return &Fault{Code: 400, Message: message, Field: field} }
func Missing(what string) *Fault         { return &Fault{Code: 404, Message: what + " was not found."} }
func Conflict(message string) *Fault     { return &Fault{Code: 409, Message: message} }
func Denied(message string) *Fault       { return &Fault{Code: 403, Message: message} }

// Who is the person (or agent) behind a message. It travels with every call.
type Who struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Role  string `json:"role"`
	Agent bool   `json:"agent,omitempty"`
}

// Event is something that happened. It is stored first and published after,
// so an event is never lost when RabbitMQ is down for a moment.
type Event struct {
	ID   string          `json:"id"`
	Name string          `json:"name"`
	At   time.Time       `json:"at"`
	Who  Who             `json:"who"`
	Body json.RawMessage `json:"body"`
}

type Empty struct{}
type ID struct {
	ID string `json:"id"`
}
type Done struct {
	Message string `json:"message"`
	ID      string `json:"id,omitempty"`
}

// Query is the set of filters every list understands. A list ignores what it does not use.
type Query struct {
	Q        string `json:"q"`
	State    string `json:"state"`
	Customer string `json:"customer"`
	Kind     string `json:"kind"`
	Owner    string `json:"owner"`
	Driver   string `json:"driver"`
	Days     int    `json:"days"`
	Page     int    `json:"page"`
	Size     int    `json:"size"`
}

type Point struct {
	Lat float64 `json:"lat"`
	Lng float64 `json:"lng"`
}
type Tally struct {
	Key   string `json:"key"`
	Count int    `json:"count"`
}
type Day struct {
	Day   string  `json:"day"`
	Value float64 `json:"value"`
	Other float64 `json:"other"`
}
type Fact struct {
	Label string `json:"label"`
	Value string `json:"value"`
	Tone  string `json:"tone,omitempty"` // good, warn, bad
}
type Hit struct {
	Kind  string `json:"kind"`
	ID    string `json:"id"`
	Title string `json:"title"`
	Note  string `json:"note"`
}
type Hits struct {
	Hits []Hit `json:"hits"`
}
type File struct {
	Name string `json:"name"`
	Type string `json:"type"`
	Data []byte `json:"data"`
}

// Names of the services. Each one owns a queue with this name.
const (
	Identity = "identity"
	Freight  = "freight"
	Fleet    = "fleet"
	Desk     = "desk"
	Agents   = "agents"
)
