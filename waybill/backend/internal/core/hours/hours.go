// Package hours counts the time at the wheel. The rule: nine hours a day, and
// eleven hours of rest between two days.
package hours

import "time"

const (
	Daily   = 9 * time.Hour
	Resting = 11 * time.Hour
)

type Block struct{ Start, End time.Time }

// Drive is the time at the wheel in a block: a long trip has a break of 45 minutes in it.
func (b Block) Drive() time.Duration {
	d := b.End.Sub(b.Start)
	if d > 270*time.Minute {
		d -= time.Duration(float64(d)/float64(315*time.Minute)) * 45 * time.Minute
	}
	return max(d, 0)
}

// Used counts the driving since the last long rest before the given moment.
// Blocks have to be in order.
func Used(blocks []Block, at time.Time) time.Duration {
	var used time.Duration
	var last time.Time
	for _, b := range blocks {
		if !b.Start.Before(at) {
			break
		}
		if !last.IsZero() && b.Start.Sub(last) >= Resting {
			used = 0
		}
		end := b.End
		if end.After(at) {
			end = at
		}
		used += Block{b.Start, end}.Drive()
		last = b.End
	}
	if !last.IsZero() && at.Sub(last) >= Resting {
		return 0
	}
	return used
}

func Left(blocks []Block, at time.Time) time.Duration { return max(Daily-Used(blocks, at), 0) }
