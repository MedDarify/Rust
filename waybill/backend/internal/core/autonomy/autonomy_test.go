package autonomy

import (
	"testing"

	"github.com/stretchr/testify/assert"

	"waybill/internal/contract"
)

func TestAlone(t *testing.T) {
	km := Skill{Level: contract.Auto, Guard: 20}
	score := Skill{Level: contract.Auto, Guard: 85, AtLeast: true}
	rails := Rails{Money: 1500, Quiet: 21, Hourly: 40, Cold: true, High: true}
	for name, x := range map[string]struct {
		s   Skill
		c   Case
		r   Rails
		yes bool
	}{
		"inside every limit":            {km, Case{Measure: 14, Hour: 12}, rails, true},
		"exactly at the limit":          {km, Case{Measure: 20, Hour: 12}, rails, true},
		"too many kilometres":           {km, Case{Measure: 21, Hour: 12}, rails, false},
		"the score is high enough":      {score, Case{Measure: 85}, rails, true},
		"the score is too low":          {score, Case{Measure: 84}, rails, false},
		"only with a yes":               {Skill{Level: contract.Approve, Guard: 20}, Case{Measure: 1}, rails, false},
		"no guard at all":               {Skill{Level: contract.Auto}, Case{Measure: 9000}, Rails{}, true},
		"paused":                        {km, Case{Measure: 1, Paused: true}, rails, false},
		"too expensive":                 {km, Case{Measure: 1, Money: 1501}, rails, false},
		"money does not matter":         {km, Case{Measure: 1, Money: 1501}, Rails{}, true},
		"cold":                          {km, Case{Measure: 1, Cold: true}, rails, false},
		"important":                     {km, Case{Measure: 1, High: true}, rails, false},
		"no letters at night":           {km, Case{Measure: 1, Writes: true, Hour: 23}, rails, false},
		"no letters before six":         {km, Case{Measure: 1, Writes: true, Hour: 5}, rails, false},
		"letters in the morning":        {km, Case{Measure: 1, Writes: true, Hour: 6}, rails, true},
		"planning at night is fine":     {km, Case{Measure: 1, Hour: 23}, rails, true},
		"the limit for the hour is hit": {km, Case{Measure: 1, Hour: 12, LastHour: 40}, rails, false},
	} {
		t.Run(name, func(t *testing.T) {
			yes, why := Alone(x.s, x.c, x.r)
			assert.Equal(t, x.yes, yes, why)
			assert.NotEmpty(t, why)
		})
	}
}
