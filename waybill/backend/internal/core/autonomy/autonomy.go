// Package autonomy decides whether an agent may act alone. It is one small
// function on purpose: this is the part of the product people have to trust.
package autonomy

import "waybill/internal/contract"

// Skill is one thing an agent can do, with the freedom it has right now.
type Skill struct {
	Level   string
	Guard   int
	AtLeast bool // the measure has to reach the guard, instead of staying under it
}

// Case is what the agent wants to do this time.
type Case struct {
	Measure  int     // the number the guard looks at, for example extra kilometres
	Money    float64 // what it costs
	Cold     bool
	High     bool // high priority
	Writes   bool // it writes to a customer first
	Hour     int  // local hour
	LastHour int  // what all agents did alone in the last hour
	Paused   bool
}

// Rails are the limits for all agents. A rail that is off has no say.
type Rails struct {
	Money, Quiet, Hourly int // 0 means off
	Cold, High           bool
}

const Morning = 6 // the quiet hours end here

// Alone says yes or no, and always why.
func Alone(s Skill, c Case, r Rails) (bool, string) {
	switch {
	case c.Paused:
		return false, "All agents are paused."
	case s.Level != contract.Auto:
		return false, "This kind of task needs a yes from a person."
	case s.Guard > 0 && s.AtLeast && c.Measure < s.Guard, s.Guard > 0 && !s.AtLeast && c.Measure > s.Guard:
		return false, "It is outside the limit you set for this task."
	case r.Money > 0 && c.Money > float64(r.Money):
		return false, "It costs more than agents may spend alone."
	case r.Cold && c.Cold:
		return false, "Cold loads always need a person."
	case r.High && c.High:
		return false, "High priority loads always need a person."
	case r.Quiet > 0 && c.Writes && (c.Hour >= r.Quiet || c.Hour < Morning):
		return false, "Customers get no messages from agents at night."
	case r.Hourly > 0 && c.LastHour >= r.Hourly:
		return false, "The agents reached their limit for this hour."
	}
	return true, "Inside all limits."
}
