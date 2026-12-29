package contract

import "time"

// Names of the events. The first word says who owns the thing that changed.
const (
	ShipmentCreated   = "shipment.created"
	ShipmentAssigned  = "shipment.assigned"
	ShipmentStarted   = "shipment.started"
	ShipmentLate      = "shipment.late"      // the arrival fell out of its window
	ShipmentSafe      = "shipment.safe"      // and came back into it
	ShipmentRerouted  = "shipment.rerouted"  // a detour was taken
	ShipmentRebooked  = "shipment.rebooked"  // a new delivery window
	ShipmentDelivered = "shipment.delivered" //
	ShipmentWarm      = "shipment.warm"      // a cold load is getting warm
	PaperMissing      = "paper.missing"      // no signed delivery note after 24 hours
	PaperArrived      = "paper.arrived"
	TrucksMoved       = "trucks.moved" // once a minute: who drove how far
	RoadChanged       = "road.changed"
	CustomerChanged   = "customer.changed"

	DriverChanged  = "driver.changed"
	VehicleChanged = "vehicle.changed"
	VehicleWorn    = "vehicle.worn"
	ServicePlanned = "service.planned"

	ExceptionOpened   = "exception.opened"
	ExceptionChanged  = "exception.changed"
	ExceptionResolved = "exception.resolved"
	MessageCame       = "message.came"
	MessageSent       = "message.sent"
	MessageWanted     = "message.wanted" // somebody asks the inbox to write to a person

	ProposalMade    = "proposal.made"
	ProposalDecided = "proposal.decided"
	AgentsChanged   = "agents.changed"

	Logged = "log.written" // a line for the activity log
)

type LateEvent struct {
	Shipment Shipment `json:"shipment"`
	Minutes  int      `json:"minutes"`
	Reason   string   `json:"reason"`
	Detour   Detour   `json:"detour"`
}
type WarmEvent struct {
	Shipment Shipment `json:"shipment"`
	Over     float64  `json:"over"`
}
type PaperEvent struct {
	Paper Paper `json:"paper"`
	Hours int   `json:"hours"`
}
type TruckMove struct {
	Shipment  string  `json:"shipment"`
	DriverID  string  `json:"driverId"`
	VehicleID string  `json:"vehicleId"`
	Km        float64 `json:"km"`
	Minutes   float64 `json:"minutes"`
	Near      string  `json:"near"`
	Kg        int     `json:"kg"`
	Done      bool    `json:"done"`
}
type MovesEvent struct {
	At    time.Time   `json:"at"`
	Moves []TruckMove `json:"moves"`
}
type WornEvent struct {
	Vehicle  Vehicle  `json:"vehicle"`
	Forecast Forecast `json:"forecast"`
}
type MessageEvent struct {
	Thread  Thread  `json:"thread"`
	Message Message `json:"message"`
}
type LogEvent struct {
	Area   string `json:"area"`
	Text   string `json:"text"`
	Target string `json:"target"`
}
