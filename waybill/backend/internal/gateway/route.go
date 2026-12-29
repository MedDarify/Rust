// Package gateway is the only service people can reach. It speaks HTTP (with
// Gin) on one side and RabbitMQ on the other, and holds no data of its own.
package gateway

import (
	"encoding/json"
	"net/http"
	"reflect"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

	"waybill/internal/bus"
	"waybill/internal/contract"
)

// Rights. A role is a set of them.
const (
	Open     = ""         // no sign-in needed
	Any      = "any"      // everybody with an account
	Load     = "load"     // shipments, dispatch, routes, jams
	Case     = "case"     // exceptions and their rules
	Customer = "customer" // customers and contacts
	Message  = "message"  // the inbox
	Fleet    = "fleet"    // drivers and vehicles
	Paper    = "paper"    // documents
	Decide   = "decide"   // say yes or no to an agent
	Agents   = "agents"   // how free the agents are
	People   = "people"   // accounts and the company
)

var roles = map[string][]string{
	"OWNER":     {Load, Case, Customer, Message, Fleet, Paper, Decide, Agents, People},
	"DISPATCH":  {Load, Case, Message, Paper, Decide},
	"FLEET":     {Fleet, Paper, Decide},
	"CUSTOMERS": {Customer, Case, Message, Paper, Decide},
	"VIEWER":    {},
}

// Route is one line of the API. The types come from the contract, so the
// OpenAPI page and the TypeScript types can be made from this table.
type Route struct {
	Method, Path, Right, Tag, Text string
	Call                           string
	In, Out                        reflect.Type
	run                            func(b *bus.Bus) gin.HandlerFunc
}

func on[In, Out any](method, path, right, tag, text string, c contract.Call[In, Out]) Route {
	return Route{Method: method, Path: path, Right: right, Tag: tag, Text: text, Call: c.Route(), In: reflect.TypeFor[In](), Out: reflect.TypeFor[Out](), run: func(b *bus.Bus) gin.HandlerFunc {
		return func(g *gin.Context) {
			var in In
			if err := bind(g, &in); err != nil {
				fail(g, err)
				return
			}
			body, err := json.Marshal(in)
			if err != nil {
				fail(g, err)
				return
			}
			raw, err := b.Raw(g.Request.Context(), c.Service, c.Name, body)
			if err != nil {
				fail(g, err)
				return
			}
			g.Data(http.StatusOK, "application/json; charset=utf-8", raw)
		}
	}}
}

func get[In, Out any](path, tag, text string, c contract.Call[In, Out]) Route {
	return on(http.MethodGet, path, Any, tag, text, c)
}
func post[In, Out any](path, right, tag, text string, c contract.Call[In, Out]) Route {
	return on(http.MethodPost, path, right, tag, text, c)
}

// bind fills the question from the body, then the address line. The path wins.
func bind(g *gin.Context, in any) error {
	v := reflect.ValueOf(in).Elem()
	if g.Request.Method != http.MethodGet && g.Request.ContentLength != 0 {
		if err := json.NewDecoder(g.Request.Body).Decode(in); err != nil {
			return contract.Wrong("", "This request could not be read.")
		}
	}
	if v.Kind() != reflect.Struct {
		return nil
	}
	query := g.Request.URL.Query()
	for i := range v.NumField() {
		name, _, _ := strings.Cut(v.Type().Field(i).Tag.Get("json"), ",")
		if name == "" || name == "-" {
			continue
		}
		text := g.Param(name)
		if text == "" && g.Request.Method == http.MethodGet {
			text = query.Get(name)
		}
		if text == "" || len(text) > 400 {
			continue
		}
		switch f := v.Field(i); f.Kind() {
		case reflect.String:
			f.SetString(text)
		case reflect.Int:
			n, err := strconv.Atoi(text)
			if err != nil {
				return contract.Wrong(name, "This has to be a number.")
			}
			f.SetInt(int64(n))
		case reflect.Bool:
			f.SetBool(text == "true" || text == "1")
		}
	}
	return nil
}

func fail(g *gin.Context, err error) {
	f, ok := err.(*contract.Fault)
	if !ok {
		f = &contract.Fault{Code: http.StatusInternalServerError, Message: "Something went wrong here. Please try again."}
		_ = g.Error(err)
	}
	if f.Code < 400 || f.Code > 599 {
		f.Code = http.StatusInternalServerError
	}
	g.AbortWithStatusJSON(f.Code, f)
}

// Table is the whole API, except for files, the live view and signing in.
var Table = []Route{
	// The company right now
	get("/pulse", "Home", "The numbers of this minute", contract.GetPulse),
	get("/brief", "Home", "The state of the company in a few sentences", contract.GetBrief),
	get("/network", "Home", "Roads, jams and every truck on them", contract.GetNetwork),
	get("/analytics", "Home", "Punctuality, money and lanes over some days", contract.GetAnalytics),
	post("/jams", Load, "Home", "Report a jam, or clear it with 0 minutes", contract.SetJam),

	// Shipments
	get("/shipments", "Shipments", "All shipments, filtered and in pages", contract.ListShipments),
	get("/shipments/:id", "Shipments", "One shipment with its way, load plan, papers and history", contract.GetShipment),
	post("/shipments", Load, "Shipments", "Book a shipment", contract.CreateShipment),
	post("/quote", Load, "Shipments", "Distance, time and a fair price before booking", contract.GetQuote),
	get("/shipments/:id/candidates", "Shipments", "Drivers for this load, best first", contract.GetCandidates),
	post("/shipments/:id/driver", Load, "Shipments", "Give the load to a driver, or take the driver off with an empty driverId", contract.AssignDriver),
	get("/shipments/:id/detour", "Shipments", "Another way around a jam, if there is one", contract.FindDetour),
	post("/shipments/:id/detour", Load, "Shipments", "Send the truck around the jam", contract.TakeDetour),
	get("/shipments/:id/slots", "Shipments", "Free delivery windows", contract.FreeSlots),
	post("/shipments/:id/window", Load, "Shipments", "Agree another delivery window", contract.RebookDrop),
	post("/shipments/:id/state", Load, "Shipments", "Cancel a load, or say that it left (MOVING) or arrived (DELIVERED)", contract.SetState),
	post("/shipments/:id/notes", Load, "Shipments", "Write a note on a shipment", contract.AddNote),
	post("/shipments/:id/links", Load, "Shipments", "Make a tracking link for people without an account", contract.ShareShipment),
	on(http.MethodDelete, "/links/:token", Load, "Shipments", "Stop a tracking link", contract.StopSharing),
	on(http.MethodGet, "/track/:token", Open, "Shipments", "What is behind a tracking link", contract.TrackShipment),

	// Dispatch and routes
	get("/board", "Dispatch", "All drivers with their next day, and the loads that wait", contract.GetBoard),
	get("/loops", "Dispatch", "Town rounds with many stops", contract.ListLoops),
	get("/loops/:id", "Dispatch", "One round: as it is, and in a better order", contract.GetLoop),
	post("/loops/:id/order", Load, "Dispatch", "Try or save another order of stops", contract.OrderLoop),

	// Customers
	get("/customers", "Customers", "All customers with their health", contract.ListCustomers),
	get("/customers/:id", "Customers", "One customer", contract.GetCustomer),
	post("/customers", Customer, "Customers", "Add or change a customer", contract.SaveCustomer),
	post("/customers/import", Customer, "Customers", "Look at a CSV file, or import it", contract.ImportCustomers),
	on(http.MethodDelete, "/customers/import/:id", Customer, "Customers", "Undo an import", contract.UndoImport),

	// Papers
	get("/papers", "Documents", "All papers", contract.ListPapers),
	post("/papers/ask", Paper, "Documents", "Ask drivers for missing papers", contract.AskForPapers),

	// Fleet
	get("/drivers", "Fleet", "All drivers", contract.ListDrivers),
	get("/drivers/:id", "Fleet", "One driver", contract.GetDriver),
	post("/drivers", Fleet, "Fleet", "Add or change a driver", contract.SaveDriver),
	get("/vehicles", "Fleet", "All trucks", contract.ListVehicles),
	get("/vehicles/:id", "Fleet", "One truck with its wear and services", contract.GetVehicle),
	post("/vehicles", Fleet, "Fleet", "Add a truck", contract.AddVehicle),
	get("/vin/:vin", "Fleet", "What a vehicle number says", contract.DecodeVIN),
	post("/vehicles/:id/state", Fleet, "Fleet", "Stop a truck, or bring it back", contract.SetVehicleState),
	post("/vehicles/:id/services", Fleet, "Fleet", "Plan a service", contract.PlanService),
	post("/vehicles/:id/driver", Fleet, "Fleet", "Give the truck to a driver", contract.HandOver),
	post("/services/:id/done", Fleet, "Fleet", "The workshop is done", contract.CloseService),

	// Exceptions
	get("/exceptions", "Exceptions", "Problems, by what they cost", contract.ListExceptions),
	get("/exceptions/:id", "Exceptions", "One case with its history and a draft for the customer", contract.GetException),
	post("/exceptions", Case, "Exceptions", "Open a case", contract.OpenException),
	post("/exceptions/:id", Case, "Exceptions", "Take a case, change its state, write a note", contract.ChangeException),
	post("/exceptions/:id/resolve", Case, "Exceptions", "Close a case", contract.ResolveCase),
	get("/rules", "Exceptions", "What opens a case on its own", contract.ListRules),
	post("/rules", Case, "Exceptions", "Add or change a rule", contract.SaveRule),
	on(http.MethodDelete, "/rules/:id", Case, "Exceptions", "Delete a rule", contract.DropRule),

	// Inbox
	get("/threads", "Inbox", "Conversations", contract.ListThreads),
	get("/threads/:id", "Inbox", "One conversation", contract.GetThread),
	post("/messages", Message, "Inbox", "Write to a customer or driver", contract.SendMessage),
	post("/threads/:id", Message, "Inbox", "Mark a conversation as done, or open it again", contract.ChangeThread),
	post("/drafts", Any, "Inbox", "Write a draft from live data", contract.WriteDraft),
	get("/templates", "Inbox", "Texts for drafts", contract.ListTemplates),
	post("/templates", Message, "Inbox", "Add or change a text", contract.SaveTemplate),
	on(http.MethodDelete, "/templates/:id", Message, "Inbox", "Delete a text", contract.DropTemplate),

	// Agents
	get("/agents", "Agents", "All agents, their limits and their week", contract.GetOverview),
	get("/agents/:id", "Agents", "One agent", contract.GetAgent),
	get("/proposals", "Agents", "What agents propose and did", contract.ListProposals),
	post("/proposals/:id", Decide, "Agents", "Say yes or no", contract.Decide),
	post("/skills/:key", Agents, "Agents", "How free an agent is at one task", contract.ChangeLevel),
	post("/skills/:key/try", Any, "Agents", "Replay old decisions with other settings", contract.TryLevel),
	post("/agents/:key/switch", Agents, "Agents", "Switch one agent on or off", contract.SwitchAgent),
	post("/agents/pause", Agents, "Agents", "Pause all agents", contract.PauseAgents),
	post("/rails/:key", Agents, "Agents", "Change a limit for all agents", contract.SaveGuardrail),

	// People
	post("/password", Any, "People", "Change your password", contract.SetPassword),
	get("/people", "People", "Everybody with an account", contract.ListPeople),
	post("/people/:id", People, "People", "Change a role, or close an account", contract.ChangePerson),
	post("/invites", People, "People", "Invite somebody", contract.SendInvite),
	on(http.MethodDelete, "/invites/:id", People, "People", "Take an invitation back", contract.DropInvite),
	on(http.MethodGet, "/invites/:token", Open, "People", "What is behind an invitation", contract.SeeInvite),
	post("/company", People, "People", "Name, town and clock of the company", contract.SaveCompany),
	get("/log", "People", "Who did what", contract.ReadLog),
}
