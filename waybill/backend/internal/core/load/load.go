// Package load works out how heavy a loaded truck stands on its axles.
package load

import "hash/fnv"

// Limits for a tractor with a three-axle trailer, in kilograms.
const (
	SteerMax   = 8000
	DriveMax   = 11500
	TrailerMax = 24000
	GrossMax   = 40000
	Slots      = 26 // industrial pallets, two next to each other, thirteen rows
	MaxPayload = 24500
)

// The empty truck, and where the weight sits. Lengths in metres.
const (
	steerEmpty, driveEmpty = 5400.0, 2300.0
	kingEmpty, bogieEmpty  = 1900.0, 5300.0 // the empty trailer presses on the tractor and on its own axles
	kingpin                = 1.6            // from the front wall of the trailer
	toBogie                = 7.7            // from the kingpin to the middle of the trailer axles
	toSteer                = 0.16           // share of the kingpin load that reaches the front axle
	row                    = 1.0
)

type Pallet struct {
	Slot, Kg int // slots count from the front wall, 1 to 26
}
type Axles struct{ Steer, Drive, Trailer, Gross int }

// Weigh adds every pallet to the axles it presses on.
func Weigh(pallets []Pallet) Axles {
	king, bogie := kingEmpty, bogieEmpty
	for _, p := range pallets {
		at := (float64((p.Slot-1)/2) + 0.5) * row
		back := float64(p.Kg) * (at - kingpin) / toBogie
		bogie += back
		king += float64(p.Kg) - back
	}
	steer, drive := steerEmpty+king*toSteer, driveEmpty+king*(1-toSteer)
	return Axles{Steer: int(steer), Drive: int(drive), Trailer: int(bogie), Gross: int(steer + drive + bogie)}
}

func (a Axles) Fits() bool {
	return a.Steer <= SteerMax && a.Drive <= DriveMax && a.Trailer <= TrailerMax && a.Gross <= GrossMax
}

// Place spreads a load over the trailer: a few light and heavy pallets, the
// same ones every time for the same shipment, from the front to the back.
func Place(shipment string, pallets, kg int) []Pallet {
	if pallets <= 0 {
		return nil
	}
	pallets = min(pallets, Slots)
	h := fnv.New32a()
	_, _ = h.Write([]byte(shipment))
	seed := h.Sum32()
	parts, sum := make([]float64, pallets), 0.0
	for i := range parts {
		seed = seed*1664525 + 1013904223
		parts[i] = 0.82 + float64(seed>>24)/255*0.36
		sum += parts[i]
	}
	out, left := make([]Pallet, pallets), kg
	first := (Slots/2 - (pallets+1)/2) / 2 // a small load stands near the middle, over the axles
	for i := range out {
		w := int(float64(kg)*parts[i]/sum/10) * 10
		if i == pallets-1 {
			w = left
		}
		out[i] = Pallet{Slot: first*2 + i + 1, Kg: w}
		left -= w
	}
	return out
}
