package roads

import (
	"container/heap"
	_ "embed"
	"encoding/json"
	"math"
	"slices"
	"sync"
)

//go:embed streets.json
var streetsFile []byte

type street struct {
	to      int
	km, min float64
	line    []Point // the bends between the two crossings
}

// Streets are the main streets of Casablanca, for loops with many stops.
type Streets struct {
	at  []Point
	out [][]street
}

var LoadStreets = sync.OnceValue(func() *Streets {
	var f struct {
		At      [2]float64
		Nodes   [][2]float64
		Streets [][]json.RawMessage
	}
	if err := json.Unmarshal(streetsFile, &f); err != nil {
		panic(err)
	}
	pt := func(x, y float64) Point { return Point{f.At[1] + y/1e5, f.At[0] + x/1e5} }
	s := &Streets{out: make([][]street, len(f.Nodes))}
	for _, n := range f.Nodes {
		s.at = append(s.at, pt(n[0], n[1]))
	}
	speeds := []float64{24, 28, 40, 65} // secondary, primary, trunk, motorway
	for _, e := range f.Streets {
		var a, b, meters, kind, both int
		var bends []float64
		for i, p := range []any{&a, &b, &meters, &kind, &both, &bends} {
			if err := json.Unmarshal(e[i], p); err != nil {
				panic(err)
			}
		}
		var line []Point
		for i := 0; i+1 < len(bends); i += 2 {
			line = append(line, pt(bends[i], bends[i+1]))
		}
		km := float64(meters) / 1000
		s.out[a] = append(s.out[a], street{b, km, km / speeds[kind] * 60, line})
		if both == 1 {
			back := slices.Clone(line)
			slices.Reverse(back)
			s.out[b] = append(s.out[b], street{a, km, km / speeds[kind] * 60, back})
		}
	}
	return s
})

func (s *Streets) near(p Point) (int, float64) {
	best, far := 0, math.Inf(1)
	for i, x := range s.at {
		if d := Distance(p, x); d < far {
			best, far = i, d
		}
	}
	return best, far
}

// Reach says whether a point lies in the town these streets cover.
func (s *Streets) Reach(p Point) bool { _, far := s.near(p); return far < 2.5 }

type Drive struct {
	Km, Minutes float64
	Line        []Point
}

type item struct {
	node int
	min  float64
}
type queue []item

func (q queue) Len() int           { return len(q) }
func (q queue) Less(i, j int) bool { return q[i].min < q[j].min }
func (q queue) Swap(i, j int)      { q[i], q[j] = q[j], q[i] }
func (q *queue) Push(x any)        { *q = append(*q, x.(item)) }
func (q *queue) Pop() any          { o := *q; x := o[len(o)-1]; *q = o[:len(o)-1]; return x }

// Drives finds the quickest way from one point to each of the others.
func (s *Streets) Drives(from Point, to []Point) []Drive {
	start, walk := s.near(from)
	min, came, by := make([]float64, len(s.at)), make([]int, len(s.at)), make([]street, len(s.at))
	for i := range min {
		min[i], came[i] = math.Inf(1), -1
	}
	min[start] = 0
	for q := (queue{{start, 0}}); q.Len() > 0; {
		x := heap.Pop(&q).(item)
		if x.min > min[x.node] {
			continue
		}
		for _, e := range s.out[x.node] {
			if t := x.min + e.min; t < min[e.to] {
				min[e.to], came[e.to], by[e.to] = t, x.node, e
				heap.Push(&q, item{e.to, t})
			}
		}
	}
	out := make([]Drive, len(to))
	for i, p := range to {
		end, last := s.near(p)
		d := Drive{Km: (walk + last) * 1.3, Line: []Point{p}}
		d.Minutes = d.Km/18*60 + min[end]
		for n := end; ; n = came[n] {
			d.Line = append(d.Line, s.at[n])
			if came[n] < 0 {
				break
			}
			d.Km += by[n].km
			for j := len(by[n].line) - 1; j >= 0; j-- {
				d.Line = append(d.Line, by[n].line[j])
			}
		}
		d.Line = append(d.Line, from)
		slices.Reverse(d.Line)
		if Distance(from, p) < 0.02 {
			d = Drive{Line: []Point{from, p}}
		}
		out[i] = d
	}
	return out
}

// Count and Crossing let the sample company pick addresses that really lie on a street.
func (s *Streets) Count() int           { return len(s.at) }
func (s *Streets) Crossing(i int) Point { return s.at[i] }
