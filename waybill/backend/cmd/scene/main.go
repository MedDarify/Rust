// Command scene writes the drive that visitors try on the front page. The roads,
// kilometres and times come from the same code that plans for the trucks, so the
// page shows what the product would really say.
//
//	go run ./cmd/scene > ../frontend/src/gen/scene.json
package main

import (
	"encoding/json"
	"log"
	"math"
	"os"
	"time"

	"waybill/internal/core/roads"
)

const (
	jammed = "a5-bouss-lara"
	crawl  = 9.0 // km/h, one lane is open
	every  = 4   // minutes between two notes of where the truck is
)

type (
	line []([2]float64) // longitude, latitude
	road struct {
		Ref  string `json:"ref"`
		Line line   `json:"line"`
		Jam  bool   `json:"jam,omitempty"`
	}
	town struct {
		Name string     `json:"name"`
		At   [2]float64 `json:"at"`
	}
	part struct {
		Road string  `json:"road"` // empty in a town
		From float64 `json:"from"` // kilometres from the start
		Jam  bool    `json:"jam,omitempty"`
	}
	drive struct {
		Km      float64      `json:"km"`      // from the start to the door
		Minutes int          `json:"minutes"` // from now to the door
		Line    line         `json:"line"`
		Notes   [][4]float64 `json:"notes"` // minutes from now, kilometres, longitude, latitude
		Parts   []part       `json:"parts"`
	}
	scene struct {
		Roads  []road  `json:"roads"`
		Towns  []town  `json:"towns"`
		Via    string  `json:"via"`
		Off    string  `json:"off"`
		On     string  `json:"on"`
		Jam    float64 `json:"jam"` // kilometres
		Decide int     `json:"decide"`
		Stay   drive   `json:"stay"`
		Turn   drive   `json:"turn"`
	}
)

func round(v float64, n int) float64 { p := math.Pow10(n); return math.Round(v*p) / p }

func points(ps []roads.Point) line {
	var out line
	for _, p := range ps {
		at := [2]float64{round(p.Lng, 4), round(p.Lat, 4)}
		if len(out) == 0 || out[len(out)-1] != at {
			out = append(out, at)
		}
	}
	return out
}

func follow(t roads.Trip, v roads.Speeds) drive {
	from, total := t.At, t.Path.Km()
	d := drive{Km: round(total, 1), Minutes: int(math.Round(t.Arrives(v).Sub(from).Minutes())), Line: points(t.Path.Cut(0, total))}
	km := 0.0
	for i, step := range t.Path {
		p := part{Road: step.Road.Ref, From: round(km, 1), Jam: step.Road.ID == jammed}
		if i == 0 || i == len(t.Path)-1 {
			p.Road = ""
		}
		if last := len(d.Parts) - 1; last < 0 || d.Parts[last].Road != p.Road || d.Parts[last].Jam != p.Jam {
			d.Parts = append(d.Parts, p)
		}
		km += step.Road.Km
	}
	note := func(min, km float64) {
		p := t.Path.At(km)
		d.Notes = append(d.Notes, [4]float64{min, round(km, 1), round(p.Lng, 4), round(p.Lat, 4)})
	}
	for min := 0; ; min += every {
		at, there := t.Until(from.Add(time.Duration(min)*time.Minute), v)
		if there {
			note(float64(d.Minutes), total)
			return d
		}
		note(float64(min), at.Done)
	}
}

func main() {
	log.SetFlags(0)
	n := roads.Load()
	now := time.Date(2026, 3, 3, 10, 0, 0, 0, time.UTC)
	slow := func(r *roads.Road, _ time.Time) float64 {
		if r.ID == jammed {
			return crawl
		}
		return r.Speed
	}
	from, to := roads.Point{Lat: 33.9716, Lng: -6.8498}, roads.Point{Lat: 35.7015, Lng: -5.9236} // Rabat, and the factories south of Tangier
	trip := roads.Trip{Path: n.Between(from, to, now, roads.Free), At: now, Done: 22, Wheel: 17}
	way, ok := n.Detour(trip, slow)
	if !ok {
		log.Fatal("there is no other way")
	}
	s := scene{Via: way.Via, Off: way.Off.Name, On: way.On.Name, Jam: way.Jam.Road.Km, Decide: int(way.Decide.Sub(now).Minutes()), Stay: follow(trip, slow), Turn: follow(way.Trip, slow)}
	for _, r := range n.Roads {
		s.Roads = append(s.Roads, road{r.Ref, points(r.Line), r.ID == jammed})
	}
	for _, p := range n.Places {
		s.Towns = append(s.Towns, town{p.Name, [2]float64{round(p.At.Lng, 4), round(p.At.Lat, 4)}})
	}
	if err := json.NewEncoder(os.Stdout).Encode(s); err != nil {
		log.Fatal(err)
	}
}
