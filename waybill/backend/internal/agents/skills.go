package agents

import "waybill/internal/contract"

// The six agents and what they can do. An agent is a set of rules over live
// data. None of them is a language model, and every proposal carries the
// numbers it was made from.

type agentInfo struct{ Key, Name, Job string }

var team = []agentInfo{
	{"ROUTE", "Route Agent", "Finds another road when one is jammed"},
	{"DISPATCH", "Dispatch Agent", "Gives loads to the drivers who fit best"},
	{"EXCEPTION", "Exception Agent", "Moves windows and closes solved cases"},
	{"CUSTOMER", "Customer Agent", "Tells customers where their loads are"},
	{"FLEET", "Fleet Agent", "Plans services before parts wear out"},
	{"ANALYST", "Analyst Agent", "Looks for lanes that run late"},
}

type skillInfo struct {
	Key, Agent, Name, Note string
	Level, Most            string
	Guard                  int
	Unit, Limit            string
	AtLeast                bool
	Writes                 bool
	Minutes                int // a fixed estimate of what a person needs for it
}

var skills = []skillInfo{
	{Key: "route.watch", Agent: "ROUTE", Name: "Watch every truck", Note: "Compares each arrival with its delivery window, all the time.", Level: contract.Auto, Most: contract.Auto},
	{Key: "route.detour", Agent: "ROUTE", Name: "Take another road", Note: "Sends a truck around a jam when that saves its delivery window.", Level: contract.Approve, Most: contract.Auto, Guard: 20, Unit: "km", Limit: "Alone up to this many extra kilometres", Minutes: 12},
	{Key: "dispatch.assign", Agent: "DISPATCH", Name: "Give a load to a driver", Note: "Ranks all drivers by distance, hours left, equipment and punctuality.", Level: contract.Approve, Most: contract.Auto, Guard: 85, Unit: "points", Limit: "Alone from this match score", AtLeast: true, Minutes: 9},
	{Key: "exception.rebook", Agent: "EXCEPTION", Name: "Propose a new window", Note: "Looks for the next free window at the warehouse when a load cannot make it.", Level: contract.Approve, Most: contract.Approve, Guard: 45, Unit: "minutes", Limit: "Only when a load is at least this late", AtLeast: true, Minutes: 14},
	{Key: "exception.close", Agent: "EXCEPTION", Name: "Close solved cases", Note: "Closes a delay case once the load is delivered inside its window.", Level: contract.Auto, Most: contract.Auto, Minutes: 4},
	{Key: "customer.late", Agent: "CUSTOMER", Name: "Tell customers about delays", Note: "Writes the message with the new arrival time and the reason.", Level: contract.Drafting, Most: contract.Auto, Guard: 45, Unit: "minutes", Limit: "Alone for delays up to this long", Writes: true, Minutes: 6},
	{Key: "customer.answer", Agent: "CUSTOMER", Name: "Answer “where is my load?”", Note: "Answers from the live position. All other questions go to a person.", Level: contract.Auto, Most: contract.Auto, Guard: 3, Unit: "answers", Limit: "Alone for this many answers in one conversation", Minutes: 5},
	{Key: "customer.papers", Agent: "CUSTOMER", Name: "Ask for signed delivery notes", Note: "Asks the driver when the paper is still missing after a day.", Level: contract.Auto, Most: contract.Auto, Minutes: 4},
	{Key: "fleet.service", Agent: "FLEET", Name: "Plan a service", Note: "Books the workshop before brakes, tyres or oil reach their limit.", Level: contract.Approve, Most: contract.Auto, Guard: 14, Unit: "days", Limit: "Alone when the limit is this close", Minutes: 15},
	{Key: "analyst.lane", Agent: "ANALYST", Name: "Report weak lanes", Note: "Once a day, looks for lanes with many late loads.", Level: contract.Recommend, Most: contract.Recommend, Guard: 85, Unit: "%", Limit: "Reports lanes that are on time less often than this", Minutes: 10},
}

type railInfo struct {
	Key, Name, Note string
	Value           int
	Unit            string
	Fixed           bool
}

var rails = []railInfo{
	{"rest", "Rest rules come first", "No plan may break the 9 driving hours a day or the 45 minute break. Nobody can switch this off.", 0, "", true},
	{"cold", "Cold loads need a person", "Agents never act alone on a load that has to stay cold.", 0, "", false},
	{"high", "High priority needs a person", "Agents never act alone on a load with high priority.", 0, "", false},
	{"money", "Spending limit", "Everything that costs more than this waits for a yes.", 1500, "MAD", false},
	{"quiet", "No messages at night", "From this hour until 6 in the morning, agents do not write to customers first.", 21, "o’clock", false},
	{"hourly", "Limit for one hour", "After this many tasks in an hour, agents start to ask again.", 40, "tasks", false},
}

func skillOf(key string) *skillInfo {
	for i := range skills {
		if skills[i].Key == key {
			return &skills[i]
		}
	}
	return nil
}
func agentName(key string) string {
	for _, a := range team {
		if a.Key == key {
			return a.Name
		}
	}
	return "Agent"
}
