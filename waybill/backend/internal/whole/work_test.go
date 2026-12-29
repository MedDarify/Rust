package whole

import (
	"bytes"
	"encoding/json"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"waybill/internal/contract"
)

// upload sends a file the way the web app does it.
func (b browser) upload(path, name string, data []byte, out any, fields ...string) int {
	b.t.Helper()
	var body bytes.Buffer
	w := multipart.NewWriter(&body)
	for i := 0; i+1 < len(fields); i += 2 {
		_ = w.WriteField(fields[i], fields[i+1])
	}
	part, _ := w.CreateFormFile("file", name)
	_, _ = part.Write(data)
	w.Close()
	r, _ := http.NewRequest("POST", b.base+path, &body)
	r.Header.Set("Content-Type", w.FormDataContentType())
	res, err := b.c.Do(r)
	require.NoError(b.t, err)
	defer res.Body.Close()
	raw, _ := io.ReadAll(res.Body)
	if out != nil && res.StatusCode == 200 {
		require.NoError(b.t, json.Unmarshal(raw, out), "%s", raw)
	}
	return res.StatusCode
}

// tokenOf takes the token out of a link like /join?token=abc.
func tokenOf(link string) string { return link[strings.LastIndex(link, "=")+1:] }

// work goes through what people change during a day, through the front door.
func work(t *testing.T, door http.Handler) {
	server := httptest.NewServer(door)
	defer server.Close()
	visitor := func(email, password string) browser {
		jar, _ := cookiejar.New(nil)
		b := browser{t, server.URL, &http.Client{Jar: jar, Timeout: 20 * time.Second}}
		if email != "" {
			require.Equal(t, 200, b.do("POST", "/api/session", contract.Login{Email: email, Password: password}, nil), email)
		}
		return b
	}
	owner := visitor("owner@waybill.test", "waybill-demo")
	var planned contract.Shipments
	require.Equal(t, 200, owner.do("GET", "/api/shipments?state=PLANNED&size=3", nil, &planned))
	require.NotEmpty(t, planned.Shipments)
	load := planned.Shipments[0]

	t.Run("somebody new joins, changes the password and leaves", func(t *testing.T) {
		var in contract.Invite
		require.Equal(t, 200, owner.do("POST", "/api/invites", contract.NewInvite{Email: "new@waybill.test", Role: "DISPATCH"}, &in))
		require.NotEmpty(t, in.Link)
		token := tokenOf(in.Link)
		guest := visitor("", "")
		var seen contract.Invite
		require.Equal(t, 200, guest.do("GET", "/api/invites/"+token, nil, &seen))
		assert.Equal(t, "new@waybill.test", seen.Email)
		assert.Equal(t, 404, guest.do("GET", "/api/invites/nothing", nil, nil))
		var me contract.Me
		require.Equal(t, 200, guest.do("POST", "/api/join", contract.Join{Token: token, Name: "Nora Saidi", Password: "first-password"}, &me))
		assert.Equal(t, "DISPATCH", me.User.Role)
		assert.NotEqual(t, 200, visitor("", "").do("POST", "/api/join", contract.Join{Token: token, Name: "Somebody Else", Password: "first-password"}, nil), "an invitation works once")

		assert.Equal(t, 400, guest.do("POST", "/api/password", contract.NewPassword{Old: "wrong-password", Password: "second-password"}, nil))
		require.Equal(t, 200, guest.do("POST", "/api/password", contract.NewPassword{Old: "first-password", Password: "second-password"}, nil))
		assert.Equal(t, 200, guest.do("GET", "/api/session", nil, nil), "this device stays signed in")
		visitor("new@waybill.test", "second-password")

		var all contract.People
		require.Equal(t, 200, owner.do("GET", "/api/people", nil, &all))
		for _, p := range all.People {
			if p.Email == "new@waybill.test" {
				require.Equal(t, 200, owner.do("POST", "/api/people/"+p.ID, map[string]any{"role": "VIEWER", "active": false}, nil))
			}
		}
		assert.Equal(t, 401, guest.do("GET", "/api/session", nil, nil), "a closed account is out at once")

		require.Equal(t, 200, owner.do("POST", "/api/invites", contract.NewInvite{Email: "late@waybill.test", Role: "VIEWER"}, &in))
		require.Equal(t, 200, owner.do("DELETE", "/api/invites/"+in.ID, nil, nil))
		assert.Equal(t, 404, guest.do("GET", "/api/invites/"+tokenOf(in.Link), nil, nil))
	})

	t.Run("a customer is added, and gets a load", func(t *testing.T) {
		c := contract.NewCustomer{Name: "Rif Honey", Industry: "Groceries", City: "Tétouan", Terms: 30, Credit: 80_000, RatePerKm: 13, Contact: "Lina Amrani", Job: "Logistics", Email: "lina@rif-honey.example", Phone: "+212 600 000 000", Address: "Zone industrielle", Opens: "08:00", Closes: "17:00"}
		assert.Equal(t, 400, owner.do("POST", "/api/customers", contract.NewCustomer{Name: "No town"}, nil))
		var made contract.Customer
		require.Equal(t, 200, owner.do("POST", "/api/customers", c, &made))
		var file contract.CustomerFile
		require.Equal(t, 200, owner.do("GET", "/api/customers/"+made.ID, nil, &file))
		assert.Equal(t, "Rif Honey", file.Customer.Name)
		c.ID, c.Note = made.ID, "Pays early"
		require.Equal(t, 200, owner.do("POST", "/api/customers", c, nil))
		var again contract.Customers
		require.Equal(t, 200, owner.do("GET", "/api/customers?q=honey", nil, &again))
		assert.Len(t, again.Customers, 1, "a change does not make a second customer")
	})

	t.Run("a note, another window, and off again", func(t *testing.T) {
		require.Equal(t, 200, owner.do("POST", "/api/shipments/"+load.ID+"/notes", contract.NewNote{Title: "The gate is on the north side"}, nil))
		var slots contract.Slots
		require.Equal(t, 200, owner.do("GET", "/api/shipments/"+load.ID+"/slots", nil, &slots))
		for _, s := range slots.Slots {
			if s.Fits {
				require.Equal(t, 200, owner.do("POST", "/api/shipments/"+load.ID+"/window", contract.Rebook{From: s.From, To: s.To, Reason: "The customer asked"}, nil))
				break
			}
		}
		require.Equal(t, 200, owner.do("POST", "/api/shipments/"+load.ID+"/driver", map[string]string{"driverId": ""}, nil))
		var file contract.ShipmentFile
		require.Equal(t, 200, owner.do("GET", "/api/shipments/"+load.ID, nil, &file))
		assert.Equal(t, "OPEN", file.Shipment.State)
		assert.Empty(t, file.Shipment.DriverID)
		require.Equal(t, 200, owner.do("POST", "/api/shipments/"+load.ID+"/state", map[string]string{"state": "CANCELLED"}, nil))
		assert.NotEqual(t, 200, owner.do("POST", "/api/shipments/"+load.ID+"/driver", map[string]string{"driverId": load.DriverID}, nil), "a cancelled load gets no driver")
	})

	t.Run("a signed note arrives as a photo", func(t *testing.T) {
		var missing contract.Papers
		require.Equal(t, 200, owner.do("GET", "/api/papers?state=MISSING", nil, &missing))
		require.NotEmpty(t, missing.Papers)
		of := missing.Papers[0].Shipment
		png := append([]byte("\x89PNG\r\n\x1a\n"), make([]byte, 64)...)
		var paper contract.Paper
		require.Equal(t, 200, owner.upload("/api/papers", "photo.png", png, &paper, "shipment", of, "kind", "PROOF"))
		assert.Equal(t, 400, owner.upload("/api/papers", "page.html", []byte("<html><script>alert(1)</script></html>"), nil, "shipment", of, "kind", "PROOF"))
		var after contract.Papers
		require.Equal(t, 200, owner.do("GET", "/api/papers?state=MISSING", nil, &after))
		assert.Equal(t, missing.Total-1, after.Total)
		res, err := owner.c.Get(server.URL + "/api/papers/" + paper.ID + "/file")
		require.NoError(t, err)
		res.Body.Close()
		assert.Equal(t, "image/png", res.Header.Get("Content-Type"))
		assert.Contains(t, res.Header.Get("Content-Security-Policy"), "sandbox", "a file from outside may not run anything")
		res, err = owner.c.Get(server.URL + "/api/papers/sample-order/file")
		require.NoError(t, err)
		res.Body.Close()
		assert.Equal(t, "frame-ancestors 'self'", res.Header.Get("Content-Security-Policy"), "the PDF viewer does not work in a sandbox")
	})

	t.Run("messages, and the texts for them", func(t *testing.T) {
		var tpl contract.Template
		require.Equal(t, 200, owner.do("POST", "/api/templates", contract.Template{Name: "Gate", Topic: "GATE", Text: "Hello {name}, please use the north gate."}, &tpl))
		var drivers, customers contract.Threads
		require.Equal(t, 200, owner.do("GET", "/api/threads?state=ALL&kind=DRIVER", nil, &drivers))
		require.Equal(t, 200, owner.do("GET", "/api/threads?state=ALL&kind=CUSTOMER", nil, &customers))
		require.NotEmpty(t, drivers.Threads)
		require.NotEmpty(t, customers.Threads)
		for _, x := range drivers.Threads {
			assert.Equal(t, "DRIVER", x.Kind)
		}
		talk := customers.Threads[0]
		assert.Equal(t, "CUSTOMER", talk.Kind)
		require.Equal(t, 200, owner.do("POST", "/api/messages", contract.NewMessage{Thread: talk.ID, Text: "Please use the north gate.", Template: tpl.ID}, nil))
		var all contract.Templates
		require.Equal(t, 200, owner.do("GET", "/api/templates", nil, &all))
		used := -1
		for _, x := range all.Templates {
			if x.ID == tpl.ID {
				used = x.Uses
			}
		}
		assert.Equal(t, 1, used, "a sent text counts its template")
		require.Equal(t, 200, owner.do("POST", "/api/threads/"+talk.ID, map[string]string{"state": "DONE"}, nil))
		var file contract.ThreadFile
		require.Equal(t, 200, owner.do("GET", "/api/threads/"+talk.ID, nil, &file))
		assert.Equal(t, "DONE", file.Thread.State)
		require.Equal(t, 200, owner.do("DELETE", "/api/templates/"+tpl.ID, nil, nil))
	})

	t.Run("rules, limits and the fleet", func(t *testing.T) {
		var rule contract.Rule
		require.Equal(t, 200, owner.do("POST", "/api/rules", contract.Rule{Name: "Very late", When: "LATE", Over: 240, Actions: []string{"OPEN", "TELL_CUSTOMER"}, Level: "ASK", On: true}, &rule))
		require.Equal(t, 200, owner.do("DELETE", "/api/rules/"+rule.ID, nil, nil))
		require.Equal(t, 200, owner.do("POST", "/api/rails/money", map[string]any{"value": 900, "on": true}, nil))
		assert.Equal(t, 403, owner.do("POST", "/api/rails/rest", map[string]any{"value": 0, "on": false}, nil), "the rest rules stay on")
		var trucks contract.Vehicles
		require.Equal(t, 200, owner.do("GET", "/api/vehicles?state=READY&size=2", nil, &trucks))
		require.NotEmpty(t, trucks.Vehicles)
		id := trucks.Vehicles[0].ID
		require.Equal(t, 200, owner.do("POST", "/api/vehicles/"+id+"/state", map[string]string{"state": "STOPPED"}, nil))
		var one contract.VehicleFile
		require.Equal(t, 200, owner.do("GET", "/api/vehicles/"+id, nil, &one))
		assert.Equal(t, "STOPPED", one.Vehicle.State)
		require.Equal(t, 200, owner.do("POST", "/api/vehicles/"+id+"/state", map[string]string{"state": "READY"}, nil))
	})

	t.Run("the company changes its name", func(t *testing.T) {
		assert.Equal(t, 400, owner.do("POST", "/api/company", contract.Company{Name: "A", City: "Casablanca"}, nil))
		require.Equal(t, 200, owner.do("POST", "/api/company", contract.Company{Name: "Atlas Transport", City: "Casablanca"}, nil))
		var me contract.Me
		require.Equal(t, 200, owner.do("GET", "/api/session", nil, &me))
		assert.Equal(t, "Atlas Transport", me.Company.Name)
	})
}
