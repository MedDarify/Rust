package gateway

import (
	"encoding/json"
	"fmt"
	"net/http"
	"sync"
	"time"

	"github.com/gin-gonic/gin"

	"waybill/internal/contract"
)

// News is what the browser hears about an event: enough to know what to load
// again, and one sentence for the notification.
type News struct {
	Name  string    `json:"name"`
	At    time.Time `json:"at"`
	Who   string    `json:"who"`
	Agent bool      `json:"agent"`
	ID    string    `json:"id"`
	Text  string    `json:"text"`
	Tone  string    `json:"tone,omitempty"` // good, warn, bad, ask
}

type hub struct {
	mu   sync.Mutex
	open map[chan []byte]struct{}
}

func newHub() *hub { return &hub{open: map[chan []byte]struct{}{}} }

func (h *hub) hear(e contract.Event) {
	heard.WithLabelValues(e.Name).Inc()
	n, ok := tell(e)
	if !ok {
		return
	}
	raw, err := json.Marshal(n)
	if err != nil {
		return
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	for c := range h.open {
		select {
		case c <- raw:
		default: // this browser does not keep up; it loads everything again when it comes back
		}
	}
}

func read[T any](e contract.Event) T { var v T; _ = json.Unmarshal(e.Body, &v); return v }

func tell(e contract.Event) (News, bool) {
	n := News{Name: e.Name, At: e.At, Who: e.Who.Name, Agent: e.Who.Agent}
	switch e.Name {
	case contract.Logged:
		return n, false
	case contract.TrucksMoved, contract.RoadChanged, contract.AgentsChanged, contract.CustomerChanged, contract.PaperArrived, contract.PaperMissing, contract.MessageWanted, contract.ServicePlanned:
	case contract.ShipmentLate:
		l := read[contract.LateEvent](e)
		n.ID, n.Text, n.Tone = l.Shipment.ID, fmt.Sprintf("%s will be %d minutes late in %s", l.Shipment.ID, l.Minutes, l.Shipment.Drop.City), "bad"
	case contract.ShipmentWarm:
		x := read[contract.WarmEvent](e)
		n.ID, n.Text, n.Tone = x.Shipment.ID, fmt.Sprintf("%s is %.1f °C too warm", x.Shipment.ID, x.Over), "bad"
	case contract.ShipmentSafe:
		x := read[contract.Shipment](e)
		n.ID, n.Text, n.Tone = x.ID, x.ID+" is back inside its window", "good"
	case contract.ShipmentRerouted:
		x := read[contract.Shipment](e)
		n.ID, n.Text, n.Tone = x.ID, x.ID+" takes another way", "good"
	case contract.ShipmentRebooked:
		x := read[contract.Shipment](e)
		n.ID, n.Text, n.Tone = x.ID, x.ID+" has a new delivery window", "good"
	case contract.ShipmentDelivered:
		x := read[contract.Shipment](e)
		n.ID, n.Text = x.ID, x.ID+" was delivered in "+x.Drop.City
	case contract.ShipmentCreated, contract.ShipmentAssigned, contract.ShipmentStarted:
		n.ID = read[contract.Shipment](e).ID
	case contract.DriverChanged:
		n.ID = read[contract.Driver](e).ID
	case contract.VehicleChanged:
		n.ID = read[contract.Vehicle](e).ID
	case contract.VehicleWorn:
		x := read[contract.WornEvent](e)
		n.ID, n.Text, n.Tone = x.Vehicle.ID, fmt.Sprintf("%s: %s reach their limit in %d days", x.Vehicle.ID, x.Forecast.Part, x.Forecast.Days), "warn"
		if x.Forecast.Part == "Regular service" {
			n.Text = fmt.Sprintf("%s needs its regular service in %d days", x.Vehicle.ID, x.Forecast.Days)
		}
	case contract.ExceptionOpened, contract.ExceptionChanged, contract.ExceptionResolved:
		x := read[contract.Exception](e)
		n.ID = x.ID
		if e.Name == contract.ExceptionOpened {
			n.Text, n.Tone = "New case: "+x.Title, "warn"
		}
	case contract.MessageCame, contract.MessageSent:
		x := read[contract.MessageEvent](e)
		n.ID = x.Thread.ID
		if e.Name == contract.MessageCame {
			n.Text, n.Tone = x.Thread.Name+" wrote: "+x.Message.Text, "ask"
		}
	case contract.ProposalMade, contract.ProposalDecided:
		x := read[contract.Proposal](e)
		n.ID = x.ID
		if e.Name == contract.ProposalMade {
			n.Text, n.Tone = x.Title, "ask"
		} else if x.State == "AUTO" {
			n.Text, n.Tone = x.Title, "good"
		}
	default:
		return n, false
	}
	return n, true
}

// stream keeps a connection open and writes every event to it (server-sent events).
func (h *hub) stream(g *gin.Context) {
	c := make(chan []byte, 64)
	h.mu.Lock()
	h.open[c] = struct{}{}
	h.mu.Unlock()
	people.Inc()
	defer func() { h.mu.Lock(); delete(h.open, c); h.mu.Unlock(); people.Dec() }()

	g.Header("Content-Type", "text/event-stream")
	g.Header("Cache-Control", "no-cache, no-transform")
	g.Header("X-Accel-Buffering", "no")
	g.Status(http.StatusOK)
	out := http.NewResponseController(g.Writer)
	_ = out.SetWriteDeadline(time.Time{})
	write := func(s string) bool {
		if _, err := g.Writer.WriteString(s); err != nil {
			return false
		}
		return out.Flush() == nil
	}
	if !write("retry: 3000\n\n") {
		return
	}
	beat := time.NewTicker(20 * time.Second)
	defer beat.Stop()
	for {
		select {
		case <-g.Request.Context().Done():
			return
		case raw := <-c:
			if !write("data: " + string(raw) + "\n\n") {
				return
			}
		case <-beat.C:
			if !write(": still here\n\n") {
				return
			}
		}
	}
}
