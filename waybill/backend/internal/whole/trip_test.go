package whole

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"slices"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"waybill/internal/bus"
	"waybill/internal/contract"
)

func signedIn(t *testing.T, url, email string) browser {
	t.Helper()
	jar, _ := cookiejar.New(nil)
	b := browser{t, url, &http.Client{Jar: jar, Timeout: 20 * time.Second}}
	require.Equal(t, 200, b.do("POST", "/api/session", contract.Login{Email: email, Password: "waybill-demo"}, nil))
	return b
}

// trip follows one load from the order to the invoice, and a new driver with a new truck.
func trip(t *testing.T, door http.Handler) {
	server := httptest.NewServer(door)
	defer server.Close()
	owner := signedIn(t, server.URL, "owner@waybill.test")
	file := func(path string) []byte {
		res, err := owner.c.Get(server.URL + path)
		require.NoError(t, err)
		defer res.Body.Close()
		raw, _ := io.ReadAll(res.Body)
		require.Equal(t, 200, res.StatusCode, "%s: %.200s", path, raw)
		return raw
	}

	var customers contract.Customers
	require.Equal(t, 200, owner.do("GET", "/api/customers", nil, &customers))
	var who contract.CustomerFile
	require.Equal(t, 200, owner.do("GET", "/api/customers/"+customers.Customers[0].ID, nil, &who))
	from := who.Sites[0]
	i := slices.IndexFunc(who.Sites, func(s contract.Site) bool { return s.City != from.City })
	require.Positive(t, i)
	day := func(n int) string { return time.Now().AddDate(0, 0, n).Format("2006-01-02") }
	order := contract.NewShipment{CustomerID: who.Customer.ID, PO: "PO-1", FromSite: from.ID, ToSite: who.Sites[i].ID, Day: day(2), PickupFrom: "09:00", PickupTo: "13:00", DropDay: day(3), DropFrom: "08:00", DropTo: "20:00", Pallets: 14, Kg: 9800, Goods: "Olive oil", Priority: "HIGH", Instructions: "Keep dry"}
	var load contract.Shipment

	t.Run("an order says which field is wrong", func(t *testing.T) {
		for field, change := range map[string]func(*contract.NewShipment){
			"customerId": func(o *contract.NewShipment) { o.CustomerID = "" },
			"fromSite":   func(o *contract.NewShipment) { o.FromSite = "nowhere" },
			"toSite":     func(o *contract.NewShipment) { o.ToSite = o.FromSite },
			"day":        func(o *contract.NewShipment) { o.Day = day(-3) },
			"dropDay":    func(o *contract.NewShipment) { o.DropDay = day(1) },
			"pallets":    func(o *contract.NewShipment) { o.Pallets = 60 },
			"kg":         func(o *contract.NewShipment) { o.Kg = 60_000 },
			"goods":      func(o *contract.NewShipment) { o.Goods = " " },
			"rate":       func(o *contract.NewShipment) { o.Rate = -5 },
			"tempSet":    func(o *contract.NewShipment) { o.Cold, o.TempSet = true, 80 },
		} {
			o := order
			change(&o)
			var f contract.Fault
			assert.Equal(t, 400, owner.do("POST", "/api/shipments", o, &f), field)
			assert.Equal(t, field, f.Field, f.Message)
		}
	})

	t.Run("a load is priced, booked, driven and signed for", func(t *testing.T) {
		var q contract.Quote
		require.Equal(t, 200, owner.do("POST", "/api/quote", order, &q))
		assert.Positive(t, q.Km)
		assert.LessOrEqual(t, q.Low, q.Suggested)
		order.Rate = q.Suggested
		require.Equal(t, 200, owner.do("POST", "/api/shipments", order, &load))
		assert.Equal(t, "OPEN", load.State)

		var c contract.Candidates
		require.Equal(t, 200, owner.do("GET", "/api/shipments/"+load.ID+"/candidates", nil, &c))
		k := slices.IndexFunc(c.Candidates, func(c contract.Candidate) bool { return c.Fits })
		require.GreaterOrEqual(t, k, 0)
		assert.Equal(t, 409, owner.do("POST", "/api/shipments/"+load.ID+"/state", contract.NewState{State: "DELIVERED"}, nil), "it did not even leave")
		require.Equal(t, 200, owner.do("POST", "/api/shipments/"+load.ID+"/driver", contract.Assign{DriverID: c.Candidates[k].DriverID}, &load))
		assert.Equal(t, "PLANNED", load.State)
		require.Equal(t, 200, owner.do("POST", "/api/shipments/"+load.ID+"/state", contract.NewState{State: "MOVING"}, &load))
		assert.Equal(t, "MOVING", load.State)
		var d contract.Detour
		require.Equal(t, 200, owner.do("GET", "/api/shipments/"+load.ID+"/detour", nil, &d))
		if !d.Found {
			assert.Equal(t, 409, owner.do("POST", "/api/shipments/"+load.ID+"/detour", contract.Reroute{}, nil), "there is no jam to drive around")
		}
		require.Equal(t, 200, owner.do("POST", "/api/shipments/"+load.ID+"/state", contract.NewState{State: "DELIVERED", Note: "Left at gate 4"}, &load))
		assert.Equal(t, "DELIVERED", load.State)
	})

	t.Run("every paper of it can be opened", func(t *testing.T) {
		var f contract.ShipmentFile
		require.Equal(t, 200, owner.do("GET", "/api/shipments/"+load.ID, nil, &f))
		kinds := map[string]bool{}
		for _, p := range f.Papers {
			if p.State == "READY" {
				kinds[p.Kind] = true
				assert.Equal(t, "%PDF", string(file("/api/papers/" + p.ID + "/file")[:4]), p.Kind)
			}
		}
		assert.True(t, kinds["ORDER"] && kinds["NOTE"], "%v", kinds)
		// The fridge writes down its temperature, so cold loads have a chart.
		var all contract.Papers
		require.Equal(t, 200, owner.do("GET", "/api/papers?kind=TEMPERATURE&size=1", nil, &all))
		if len(all.Papers) > 0 {
			file("/api/papers/" + all.Papers[0].ID + "/file")
		}
	})

	t.Run("a licence fills in the form for a new driver", func(t *testing.T) {
		pdf := file("/api/papers/sample-licence/file")
		var read contract.ReadResult
		require.Equal(t, 200, owner.upload("/api/read/licence", "licence.pdf", pdf, &read))
		assert.Empty(t, read.Problem)
		in := map[string]string{}
		for _, x := range read.Fields {
			in[x.Field] = x.Value
		}
		assert.NotEmpty(t, in["licence"])
		require.Equal(t, 200, owner.upload("/api/read/licence", "order.pdf", file("/api/papers/sample-order/file"), &read))
		assert.NotEmpty(t, read.Problem, "an order is not a licence")

		var d contract.Driver
		person := contract.NewDriver{Name: in["name"], Phone: "+212 600 11 22 33", Email: "new.driver@waybill.test", Home: "Rabat", Licence: in["licence"], LicenceUntil: in["licenceUntil"], MedicalUntil: in["medicalUntil"], Cold: true}
		for field, change := range map[string]func(*contract.NewDriver){
			"name":         func(d *contract.NewDriver) { d.Name = "" },
			"phone":        func(d *contract.NewDriver) { d.Phone = "12" },
			"email":        func(d *contract.NewDriver) { d.Email = "nobody" },
			"home":         func(d *contract.NewDriver) { d.Home = "Atlantis" },
			"licence":      func(d *contract.NewDriver) { d.Licence = "" },
			"licenceUntil": func(d *contract.NewDriver) { d.LicenceUntil = "2020-01-01" },
			"medicalUntil": func(d *contract.NewDriver) { d.MedicalUntil = "" },
		} {
			x := person
			change(&x)
			var f contract.Fault
			assert.Equal(t, 400, owner.do("POST", "/api/drivers", x, &f), field)
			assert.Equal(t, field, f.Field)
		}
		require.Equal(t, 200, owner.do("POST", "/api/drivers", person, &d))

		// The truck: its number says who made it, then the new driver gets it.
		number := "WDB96340310123456"
		var v contract.VIN
		require.Equal(t, 200, owner.do("GET", "/api/vin/"+number, nil, &v))
		if !v.Valid {
			t.Fatalf("%+v", v)
		}
		truck := contract.NewVehicle{VIN: number, Make: v.Make, Model: "Actros 1845", Year: 2023, Plate: "77001-A-1", Cold: true, Home: "Rabat", Odometer: 120_000, DriverID: d.ID}
		for field, change := range map[string]func(*contract.NewVehicle){
			"vin":      func(v *contract.NewVehicle) { v.VIN = "123" },
			"make":     func(v *contract.NewVehicle) { v.Make = "" },
			"model":    func(v *contract.NewVehicle) { v.Model = "" },
			"year":     func(v *contract.NewVehicle) { v.Year = 1950 },
			"plate":    func(v *contract.NewVehicle) { v.Plate = "1" },
			"home":     func(v *contract.NewVehicle) { v.Home = "Atlantis" },
			"odometer": func(v *contract.NewVehicle) { v.Odometer = -1 },
		} {
			x := truck
			change(&x)
			var f contract.Fault
			assert.Equal(t, 400, owner.do("POST", "/api/vehicles", x, &f), field)
			assert.Equal(t, field, f.Field)
		}
		var made contract.Vehicle
		require.Equal(t, 200, owner.do("POST", "/api/vehicles", truck, &made))
		assert.Equal(t, 409, owner.do("POST", "/api/vehicles", truck, nil), "one truck, one number")
		var f contract.DriverFile
		require.Equal(t, 200, owner.do("GET", "/api/drivers/"+d.ID, nil, &f))
		require.NotNil(t, f.Vehicle)
		assert.Equal(t, made.ID, f.Vehicle.ID)
		assert.NotEmpty(t, f.Checks)
		person.ID, person.Note = d.ID, "Speaks Spanish"
		require.Equal(t, 200, owner.do("POST", "/api/drivers", person, nil))
		require.Equal(t, 200, owner.do("POST", "/api/vehicles/"+made.ID+"/driver", contract.GiveVehicle{DriverID: "", Reason: "Holiday"}, nil))
	})

	t.Run("a case goes from hand to hand", func(t *testing.T) {
		var open contract.Shipments
		require.Equal(t, 200, owner.do("GET", "/api/shipments?state=PLANNED&size=5", nil, &open))
		id := open.Shipments[len(open.Shipments)-1].ID
		var c contract.Exception
		require.Equal(t, 200, owner.do("POST", "/api/exceptions", contract.NewException{Kind: "DAMAGE", Severity: "HIGH", Shipment: id, Title: "Two pallets fell over", Also: []string{"TELL_CUSTOMER", "ASK_DRIVER"}}, &c))
		assert.Equal(t, 400, owner.do("POST", "/api/exceptions/"+c.ID, contract.ExceptionChange{State: "RESOLVED"}, nil), "closing needs a reason")
		require.Equal(t, 200, owner.do("POST", "/api/exceptions/"+c.ID, contract.ExceptionChange{Owner: "Karim Ouali", Note: "He calls the warehouse"}, &c))
		assert.Equal(t, "WORKING", c.State)
		require.Equal(t, 200, owner.do("POST", "/api/exceptions/"+c.ID, contract.ExceptionChange{State: "WAITING"}, &c))
		require.Equal(t, 200, owner.do("POST", "/api/exceptions/"+c.ID+"/resolve", contract.Resolve{Outcome: "Loaded again", Cause: "Straps were loose"}, &c))
		assert.Equal(t, "RESOLVED", c.State)
		require.Equal(t, 200, owner.do("POST", "/api/exceptions/"+c.ID, contract.ExceptionChange{State: "OPEN"}, &c))
		assert.Nil(t, c.ResolvedAt)
		var f contract.ExceptionFile
		require.Equal(t, 200, owner.do("GET", "/api/exceptions/"+c.ID, nil, &f))
		assert.GreaterOrEqual(t, len(f.History), 5)
	})
}

// reactions sends events the way the other services do, and looks at what the agents make of them.
func reactions(t *testing.T, ctx context.Context, b *bus.Bus) {
	_, err := bus.Ask(ctx, b, contract.PauseAgents, contract.Switch{On: false})
	require.NoError(t, err)
	tell := func(name string, body any) {
		t.Helper()
		raw, err := json.Marshal(body)
		require.NoError(t, err)
		require.NoError(t, b.Publish(ctx, contract.Event{ID: bus.NewID(), Name: name, At: time.Now(), Body: raw}))
	}
	idea := func(what string, fits func(contract.Proposal) bool) contract.Proposal {
		t.Helper()
		return eventually(t, what, func() (contract.Proposal, bool) {
			l, err := bus.Ask(ctx, b, contract.ListProposals, contract.Query{State: "ALL", Size: 200})
			require.NoError(t, err)
			i := slices.IndexFunc(l.Proposals, fits)
			if i < 0 {
				return contract.Proposal{}, false
			}
			return l.Proposals[i], true
		})
	}
	moving, err := bus.Ask(ctx, b, contract.ListShipments, contract.Query{State: "ROAD", Size: 50})
	require.NoError(t, err)

	t.Run("somebody asks where a load is", func(t *testing.T) {
		x := moving.Shipments[0]
		_, err := bus.Ask(ctx, b, contract.SendMessage, contract.NewMessage{Kind: "CUSTOMER", CustomerID: x.CustomerID, Company: x.Customer, Name: "Salma Idrissi", Shipment: x.ID, Text: "Your load is on its way."})
		require.NoError(t, err)
		l, err := bus.Ask(ctx, b, contract.ListThreads, contract.Query{Q: x.ID, State: "EVERY", Kind: "CUSTOMER"})
		require.NoError(t, err)
		require.NotEmpty(t, l.Threads)
		th := l.Threads[0]
		th.Topic, th.Waiting = "ETA", true
		tell(contract.MessageCame, contract.MessageEvent{Thread: th, Message: contract.Message{ID: "test-question", Text: "Where is my load?"}})
		p := idea("an answer", func(p contract.Proposal) bool { return p.Capability == "customer.answer" && p.Shipment == x.ID })
		assert.NotContains(t, p.Text, "{")
		assert.Contains(t, p.Why, "Where is my load?")
	})

	t.Run("a late load arrives in time after all", func(t *testing.T) {
		planned, err := bus.Ask(ctx, b, contract.ListShipments, contract.Query{State: "PLANNED", Size: 50})
		require.NoError(t, err)
		x := planned.Shipments[len(planned.Shipments)/2]
		c, err := bus.Ask(ctx, b, contract.OpenException, contract.NewException{Kind: "LATE", Severity: "LOW", Shipment: x.ID, Title: "It may be late"})
		require.NoError(t, err)
		x.State, x.OnTime = "DELIVERED", true
		tell(contract.ShipmentDelivered, x)
		p := idea("the case is closed", func(p contract.Proposal) bool { return p.Capability == "exception.close" && p.Shipment == x.ID })
		assert.Contains(t, p.Title, c.ID)
	})

	t.Run("an agent that is off says nothing", func(t *testing.T) {
		o, err := bus.Ask(ctx, b, contract.SwitchAgent, contract.Switch{Key: "CUSTOMER", On: false})
		require.NoError(t, err)
		for _, a := range o.Agents {
			if a.Key == "CUSTOMER" {
				assert.False(t, a.On)
			}
		}
		_, err = bus.Ask(ctx, b, contract.SwitchAgent, contract.Switch{Key: "NOBODY", On: true})
		assert.Error(t, err)
		l, err := bus.Ask(ctx, b, contract.ListProposals, contract.Query{State: "WAITING", Size: 200})
		require.NoError(t, err)
		for _, p := range l.Proposals {
			assert.NotEqual(t, "CUSTOMER", p.Agent, "its ideas are gone too")
		}
		_, err = bus.Ask(ctx, b, contract.SwitchAgent, contract.Switch{Key: "CUSTOMER", On: true})
		require.NoError(t, err)
	})
}
