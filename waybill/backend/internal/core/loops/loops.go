// Package loops puts the stops of one truck in a good order: short, and with
// as many stops as possible inside their time window.
package loops

import (
	"slices"
	"time"
)

type Stop struct {
	ID       string
	From, To time.Time // when they take the goods
	Unload   float64   // minutes
}

// Cost between any two points. Point 0 is the depot, point i+1 is stop i.
type Cost struct{ Km, Minutes [][]float64 }

type Visit struct {
	Stop    int
	Arrives time.Time
	Wait    float64 // minutes before they open
	Late    float64 // minutes after they close
}
type Plan struct {
	Visits      []Visit
	Km, Minutes float64
	InWindow    int
	Back        time.Time
}

// Walk drives the stops in the given order.
func Walk(stops []Stop, c Cost, leave time.Time, order []int) Plan {
	p, at, here := Plan{}, leave, 0
	for _, i := range order {
		p.Km += c.Km[here][i+1]
		at = at.Add(minutes(c.Minutes[here][i+1]))
		v := Visit{Stop: i, Arrives: at}
		if at.Before(stops[i].From) {
			v.Wait = stops[i].From.Sub(at).Minutes()
			at = stops[i].From
		}
		v.Late = max(at.Sub(stops[i].To).Minutes(), 0)
		if v.Late == 0 {
			p.InWindow++
		}
		at = at.Add(minutes(stops[i].Unload))
		p.Visits = append(p.Visits, v)
		here = i + 1
	}
	p.Km += c.Km[here][0]
	p.Back = at.Add(minutes(c.Minutes[here][0]))
	p.Minutes = p.Back.Sub(leave).Minutes()
	return p
}

func minutes(m float64) time.Duration { return time.Duration(m * float64(time.Minute)) }

// price: being late is far worse than driving further, and waiting costs a little.
func price(p Plan) float64 {
	cost := p.Km*1.5 + p.Minutes*0.6
	for _, v := range p.Visits {
		if v.Late > 0 {
			cost += 120 + v.Late*4
		}
	}
	return cost
}

// Improve starts from the order people chose and changes it step by step, as
// long as it gets better: move one stop, or turn a part of the loop around.
// Stops that are already done stay where they are.
func Improve(stops []Stop, c Cost, leave time.Time, order []int, fixed int) []int {
	best := descend(stops, c, leave, slices.Clone(order), fixed)
	low := price(Walk(stops, c, leave, best))
	// A second start: always drive to the stop that closes first.
	other := slices.Clone(order)
	slices.SortStableFunc(other[fixed:], func(a, b int) int { return stops[a].To.Compare(stops[b].To) })
	if other = descend(stops, c, leave, other, fixed); price(Walk(stops, c, leave, other)) < low-0.01 {
		best = other
	}
	return best
}

func descend(stops []Stop, c Cost, leave time.Time, order []int, fixed int) []int {
	low := price(Walk(stops, c, leave, order))
	for better := true; better; {
		better = false
		for i := fixed; i < len(order); i++ {
			for j := fixed; j < len(order); j++ {
				if i == j {
					continue
				}
				for _, next := range [][]int{move(order, i, j), turn(order, min(i, j), max(i, j))} {
					if p := price(Walk(stops, c, leave, next)); p < low-0.01 {
						order, low, better = next, p, true
					}
				}
			}
		}
	}
	return order
}

func move(order []int, from, to int) []int {
	next := slices.Delete(slices.Clone(order), from, from+1)
	return slices.Insert(next, to, order[from])
}
func turn(order []int, a, b int) []int {
	next := slices.Clone(order)
	slices.Reverse(next[a : b+1])
	return next
}
