// Package roads knows the motorways and main roads of Morocco, and how long a
// truck needs on them. It has no database and no clock of its own, so every
// answer can be tested.
package roads

import (
	_ "embed"
	"encoding/json"
	"math"
	"slices"
	"strings"
	"sync"
	"time"
)

type Point struct{ Lat, Lng float64 }
type Place struct {
	ID, Name string
	At       Point
}

// Road is one stretch between two places. Speed is what a loaded truck keeps up there.
type Road struct {
	ID, Ref, Kind, A, B string
	Km, Speed           float64
	Line                []Point
	along               []float64 // distance from the start, at every point of the line
}
type Step struct {
	Road *Road
	Back bool // driven from B to A
}
type Path []Step

type Network struct {
	Places []Place
	Roads  []*Road
	place  map[string]Place
	road   map[string]*Road
	out    map[string][]Step
}

//go:embed network.json
var networkFile []byte

// Load gives the road network. It is read once.
var Load = sync.OnceValue(func() *Network {
	var f struct {
		Places []struct {
			ID, Name string
			Lat, Lng float64
		}
		Roads []struct {
			Ref, Kind, A, B string
			Km              float64
			Line            [][2]float64
		}
	}
	if err := json.Unmarshal(networkFile, &f); err != nil {
		panic(err)
	}
	n := &Network{place: map[string]Place{}, road: map[string]*Road{}, out: map[string][]Step{}}
	for _, p := range f.Places {
		n.Places = append(n.Places, Place{p.ID, p.Name, Point{p.Lat, p.Lng}})
		n.place[p.ID] = n.Places[len(n.Places)-1]
	}
	for _, r := range f.Roads {
		road := &Road{ID: strings.ToLower(r.Ref) + "-" + r.A + "-" + r.B, Ref: r.Ref, Kind: r.Kind, A: r.A, B: r.B, Km: r.Km, Speed: 58}
		if r.Kind == "motorway" {
			road.Speed = 78
		}
		for _, p := range r.Line {
			road.Line = append(road.Line, Point{p[1], p[0]})
		}
		road.measure()
		n.Roads = append(n.Roads, road)
		n.road[road.ID] = road
		n.out[r.A] = append(n.out[r.A], Step{road, false})
		n.out[r.B] = append(n.out[r.B], Step{road, true})
	}
	return n
})

func (n *Network) Place(id string) (Place, bool) { p, ok := n.place[id]; return p, ok }
func (n *Network) Road(id string) (*Road, bool)  { r, ok := n.road[id]; return r, ok }

// Nearest finds the place closest to a point.
func (n *Network) Nearest(p Point) (Place, float64) {
	best, far := Place{}, math.Inf(1)
	for _, x := range n.Places {
		if d := Distance(p, x.At); d < far {
			best, far = x, d
		}
	}
	return best, far
}

// Distance in kilometres, as the crow flies.
func Distance(a, b Point) float64 {
	const rad = math.Pi / 180
	h := math.Pow(math.Sin((b.Lat-a.Lat)*rad/2), 2) + math.Cos(a.Lat*rad)*math.Cos(b.Lat*rad)*math.Pow(math.Sin((b.Lng-a.Lng)*rad/2), 2)
	return 12742 * math.Asin(math.Sqrt(h))
}

func heading(a, b Point) float64 {
	const rad = math.Pi / 180
	d := math.Atan2((b.Lng-a.Lng)*math.Cos(a.Lat*rad), b.Lat-a.Lat) / rad
	return math.Mod(d+360, 360)
}

// measure spreads the true length of the road over its (simplified) line.
func (r *Road) measure() {
	r.along = make([]float64, len(r.Line))
	for i := 1; i < len(r.Line); i++ {
		r.along[i] = r.along[i-1] + Distance(r.Line[i-1], r.Line[i])
	}
	if total := r.along[len(r.along)-1]; total > 0 {
		for i := range r.along {
			r.along[i] *= r.Km / total
		}
	}
}

// Town is the last bit between a warehouse and the nearest junction: a
// straight line, a third longer than the crow flies, at town speed.
func Town(id string, a, b Point) *Road {
	r := &Road{ID: "town-" + id, Ref: "Town roads", Kind: "town", Km: max(Distance(a, b)*1.3, 0.3), Speed: 32, Line: []Point{a, b}}
	r.measure()
	return r
}

func (s Step) From() string {
	if s.Back {
		return s.Road.B
	}
	return s.Road.A
}
func (s Step) To() string {
	if s.Back {
		return s.Road.A
	}
	return s.Road.B
}

// at gives the point and the direction after km kilometres of this step.
func (s Step) at(km float64) (Point, float64) {
	r := s.Road
	if s.Back {
		km = r.Km - km
	}
	km = min(max(km, 0), r.Km)
	i, _ := slices.BinarySearch(r.along, km)
	i = min(max(i, 1), len(r.Line)-1)
	a, b, part := r.Line[i-1], r.Line[i], 0.0
	if gap := r.along[i] - r.along[i-1]; gap > 0 {
		part = (km - r.along[i-1]) / gap
	}
	p := Point{a.Lat + (b.Lat-a.Lat)*part, a.Lng + (b.Lng-a.Lng)*part}
	if s.Back {
		return p, heading(b, a)
	}
	return p, heading(a, b)
}

func (p Path) Km() float64 {
	km := 0.0
	for _, s := range p {
		km += s.Road.Km
	}
	return km
}

// Spot is where a truck is after so many kilometres.
type Spot struct {
	Point
	Heading float64
	Step    int
	Into    float64 // kilometres driven on that step
}

func (p Path) At(km float64) Spot {
	for i, s := range p {
		if km < s.Road.Km || i == len(p)-1 {
			at, h := s.at(km)
			return Spot{at, h, i, min(max(km, 0), s.Road.Km)}
		}
		km -= s.Road.Km
	}
	return Spot{}
}

// Cut returns the line between two distances.
func (p Path) Cut(from, to float64) []Point {
	line, start := []Point{p.At(from).Point}, 0.0
	for _, s := range p {
		r := s.Road
		for i := range r.Line {
			k, km := i, 0.0
			if s.Back {
				k = len(r.Line) - 1 - i
				km = r.Km - r.along[k]
			} else {
				km = r.along[k]
			}
			if at := start + km; at > from && at < to {
				line = append(line, r.Line[k])
			}
		}
		start += r.Km
	}
	return append(line, p.At(to).Point)
}

// IDs and Build keep a path in the database as a list of road names.
func (p Path) IDs() []string {
	var ids []string
	for _, s := range p {
		if s.Road.Kind != "town" {
			if s.Back {
				ids = append(ids, "-"+s.Road.ID)
			} else {
				ids = append(ids, "+"+s.Road.ID)
			}
		}
	}
	return ids
}

// Build makes the path from one door to another over the given roads.
func (n *Network) Build(from Point, ids []string, to Point) Path {
	var mid Path
	for _, id := range ids {
		if r, ok := n.road[strings.TrimLeft(id, "+-")]; ok {
			mid = append(mid, Step{r, strings.HasPrefix(id, "-")})
		}
	}
	if len(mid) == 0 {
		return Path{{Town("only", from, to), false}}
	}
	first, last := n.place[mid[0].From()], n.place[mid[len(mid)-1].To()]
	path := Path{{Town("start", from, first.At), false}}
	path = append(path, mid...)
	return append(path, Step{Town("end", last.At, to), false})
}

// ---- Time on the road ----

// Speeds tells how fast a truck gets along on a road at a certain moment.
type Speeds func(r *Road, at time.Time) float64

func Free(r *Road, _ time.Time) float64 { return r.Speed }

// The rule for breaks: 45 minutes after four and a half hours at the wheel.
const (
	BreakAfter = 270.0
	BreakFor   = 45.0
)

// Trip is a truck on its way.
type Trip struct {
	Path  Path
	Done  float64   // kilometres
	At    time.Time // when Done was true
	Wheel float64   // minutes at the wheel since the last break
	Rest  time.Time // resting until then
}

// Until drives on until the given moment. It returns true when the truck arrived before it.
func (t Trip) Until(when time.Time, v Speeds) (Trip, bool) {
	total := t.Path.Km()
	for t.At.Before(when) {
		if t.Done >= total-0.001 {
			t.Done = total
			return t, true
		}
		if t.At.Before(t.Rest) {
			t.At = earlier(t.Rest, when)
			continue
		}
		if t.Wheel >= BreakAfter {
			t.Wheel, t.Rest = 0, t.At.Add(BreakFor*time.Minute)
			continue
		}
		spot := t.Path.At(t.Done)
		road := t.Path[spot.Step].Road
		speed := max(v(road, t.At), 4)
		left := road.Km - spot.Into
		if spot.Step == len(t.Path)-1 {
			left = total - t.Done
		}
		minutes := min(max(left, 0.0005)/speed*60, 10, BreakAfter-t.Wheel, when.Sub(t.At).Minutes())
		t.Done = min(t.Done+speed*minutes/60, total)
		if left-speed*minutes/60 < 0.0005 { // step over the end of the road, so we never stand still on it
			t.Done = min(t.Done+0.0006, total)
		}
		t.Wheel += minutes
		t.At = t.At.Add(time.Duration(max(minutes, 0.0001) * float64(time.Minute)))
	}
	return t, t.Done >= total-0.001
}

func earlier(a, b time.Time) time.Time {
	if a.Before(b) {
		return a
	}
	return b
}

// Arrives says when the truck gets there if the roads stay as they are.
func (t Trip) Arrives(v Speeds) time.Time {
	end, _ := t.Until(t.At.Add(72*time.Hour), v)
	return end.At
}

// Best finds the quickest way between two places for a truck that leaves at a certain moment.
func (n *Network) Best(from, to string, at time.Time, v Speeds) Path {
	when, came, done := map[string]time.Time{from: at}, map[string]Step{}, map[string]bool{}
	for {
		here := ""
		for id, t := range when {
			if !done[id] && (here == "" || t.Before(when[here]) || (t.Equal(when[here]) && id < here)) {
				here = id
			}
		}
		if here == "" {
			return nil
		}
		if here == to {
			break
		}
		done[here] = true
		for _, s := range n.out[here] {
			end, _ := Trip{Path: Path{s}, At: when[here]}.Until(when[here].Add(24*time.Hour), v)
			if old, ok := when[s.To()]; !ok || end.At.Before(old) {
				when[s.To()], came[s.To()] = end.At, s
			}
		}
	}
	var path Path
	for id := to; id != from; id = came[id].From() {
		path = append(path, came[id])
	}
	slices.Reverse(path)
	return path
}

// Between is the quickest way from door to door.
func (n *Network) Between(from, to Point, at time.Time, v Speeds) Path {
	a, _ := n.Nearest(from)
	b, _ := n.Nearest(to)
	if a.ID == b.ID {
		return Path{{Town("only", from, to), false}}
	}
	return n.Build(from, n.Best(a.ID, b.ID, at, v).IDs(), to)
}

// Way is another way to the same door.
type Way struct {
	Trip     Trip
	Old, New time.Time // arrival on both ways
	Off, On  Place     // where it leaves the old way, and where it comes back
	Via      string
	Jam      Step // the slow stretch it avoids
	Slower   float64
	ExtraKm  float64
	Decide   time.Time // the truck passes the exit at this moment
}

// Detour looks for a quicker way from the next junction on. It never sends a
// truck back, and it says no when the junction is already passed.
func (n *Network) Detour(t Trip, v Speeds) (Way, bool) {
	spot := t.Path.At(t.Done)
	last := len(t.Path) - 2 // the last step on the network; after it come the town roads
	if len(t.Path) < 3 || spot.Step >= last {
		return Way{}, false
	}
	k := max(spot.Step, 1) - 1 // the last step that is certain
	if spot.Step > 0 {
		k = spot.Step
	}
	next := t.Path[k].To()
	reach := 0.0
	for i := 0; i <= k; i++ {
		reach += t.Path[i].Road.Km
	}
	if k > 0 && reach-t.Done < 3 { // too close to change lanes now: take the next one
		if k++; k >= last {
			return Way{}, false
		}
		next = t.Path[k].To()
		reach += t.Path[k].Road.Km
	}
	if k == 0 {
		next = t.Path[1].From()
	}
	old := t.Arrives(v)
	short := Trip{Path: t.Path[:k+1], Done: t.Done, At: t.At, Wheel: t.Wheel, Rest: t.Rest}
	there := short.Arrives(v)
	best := n.Best(next, t.Path[last].To(), there, v)
	path := append(append(Path{}, t.Path[:k+1]...), best...)
	path = append(path, t.Path[len(t.Path)-1])
	other := Trip{Path: path, Done: t.Done, At: t.At, Wheel: t.Wheel, Rest: t.Rest}
	arrive := other.Arrives(v)
	if !arrive.Before(old) || slices.Equal(path.IDs(), t.Path.IDs()) {
		return Way{}, false
	}
	w := Way{Trip: other, Old: old, New: arrive, ExtraKm: path.Km() - t.Path.Km()}
	// Where the two ways part, and where they meet again.
	i := k + 1
	for path[i].Road == t.Path[i].Road {
		i++
	}
	w.Off = n.place[path[i].From()]
	km := 0.0
	for _, s := range path[:i] {
		km += s.Road.Km
	}
	w.Decide = Trip{Path: path[:i], Done: t.Done, At: t.At, Wheel: t.Wheel, Rest: t.Rest}.Arrives(v)
	a, b := len(path)-2, last
	for a > i && b > i && path[a].Road == t.Path[b].Road {
		a, b = a-1, b-1
	}
	w.On = n.place[path[a].To()]
	refs := []string{}
	for _, s := range path[i : a+1] {
		if !slices.Contains(refs, s.Road.Ref) {
			refs = append(refs, s.Road.Ref)
		}
	}
	w.Via = strings.Join(refs, " and ")
	for _, s := range t.Path[i : b+1] {
		if slow := 60 * (s.Road.Km/max(v(s.Road, there), 4) - s.Road.Km/s.Road.Speed); slow > w.Slower {
			w.Slower, w.Jam = slow, s
		}
	}
	return w, true
}
