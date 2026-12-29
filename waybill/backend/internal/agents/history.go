package agents

import (
	"context"
	"fmt"
	"math/rand/v2"
	"time"

	"gorm.io/gorm"

	"waybill/internal/bus"
	"waybill/internal/contract"
	"waybill/internal/platform"
	"waybill/internal/sample"
)

// seed writes the settings, and for the sample company two weeks of decisions
// about its real shipments, so the sandbox and the charts have something to show.
func (s *Service) seed(ctx context.Context) error {
	db := s.db.WithContext(ctx)
	if err := db.Transaction(s.settle); err != nil {
		return err
	}
	if !s.sample {
		return nil
	}
	var n int64
	if err := db.Table("once").Where("name = 'sample'").Count(&n).Error; err != nil || n > 0 {
		return err
	}
	since := time.Now().AddDate(0, 0, -14)
	var old []contract.Shipment
	for page := 1; page < 20; page++ {
		l, err := bus.Ask(ctx, s.bus, contract.ListShipments, contract.Query{State: "DELIVERED", Size: 200, Page: page})
		if err != nil {
			return err
		}
		if page == 1 && len(l.Shipments) == 0 {
			return fmt.Errorf("there are no shipments yet")
		}
		old = append(old, l.Shipments...)
		if len(l.Shipments) == 0 || l.Shipments[len(l.Shipments)-1].DoneAt.Before(since) {
			break
		}
	}
	rows := s.past(old, since)
	return platform.OnlyOnce(db, "sample", func(tx *gorm.DB) error { return tx.CreateInBatches(rows, 300).Error })
}

var staff = []string{"Karim Ouali", "Karim Ouali", "Amina Belkadi", "Sofia Marrakchi"}

func (s *Service) past(old []contract.Shipment, since time.Time) []proposal {
	rng := rand.New(rand.NewPCG(11, 4))
	rows := []proposal{}
	add := func(p proposal, at time.Time, alone bool, yes bool, after time.Duration) {
		if at.Before(since) || at.After(time.Now()) {
			return
		}
		k := skillOf(p.Skill)
		p.Agent, p.Minutes, p.CreatedAt = k.Agent, k.Minutes, at.UTC()
		if p.Impact.V == nil {
			p.Impact = platform.Of([]contract.Impact{})
		}
		done := at.Add(after).UTC()
		p.State, p.DecidedAt, p.DecidedBy = "APPROVED", &done, staff[rng.IntN(len(staff))]
		if alone {
			at := at.UTC()
			p.State, p.DecidedAt, p.DecidedBy = "AUTO", &at, agentName(k.Agent)
		} else if !yes {
			p.State = "DISMISSED"
		}
		rows = append(rows, p)
	}
	wait := func() time.Duration { return time.Duration(40+rng.IntN(900)) * time.Second }
	for _, x := range old {
		if x.LeftAt == nil || x.DoneAt == nil {
			continue
		}
		base := about(x)
		if rng.IntN(100) < 46 { // the rest was planned by people, without the agent
			p := base
			p.Score = min(99, 68+rng.IntN(20)+rng.IntN(14))
			p.Skill, p.Measure, p.Money = "dispatch.assign", p.Score, float64(rng.IntN(240))
			p.Title = fmt.Sprintf("Give %s to %s", x.ID, x.Driver)
			p.Effect = fmt.Sprintf("%s to %s", x.Pickup.City, x.Drop.City)
			chance := min(57+(p.Score-68)*3/2, 97) // people say yes more often when the match is better
			add(p, x.LeavesAt.Add(-time.Duration(30+rng.IntN(200))*time.Minute), false, rng.IntN(100) < chance, wait())
		}
		if x.Rerouted != "" {
			p := base
			p.Skill, p.Measure, p.Money = "route.detour", 4+rng.IntN(34), float64(30+rng.IntN(260))
			p.Title, p.Effect = fmt.Sprintf("Send %s over %s", x.ID, x.Rerouted), "Arrives earlier"
			add(p, x.LeftAt.Add(x.DoneAt.Sub(*x.LeftAt)/3), false, true, time.Duration(30+rng.IntN(200))*time.Second)
		} else if !x.OnTime && rng.IntN(5) == 0 {
			p := base
			p.Skill, p.Measure, p.Money = "route.detour", 16+rng.IntN(40), float64(90+rng.IntN(300))
			p.Title, p.Effect = fmt.Sprintf("Send %s another way", x.ID), "Arrives earlier"
			add(p, x.LeftAt.Add(x.DoneAt.Sub(*x.LeftAt)/3), false, false, time.Duration(30+rng.IntN(200))*time.Second)
		}
		if x.LateMinutes > 0 {
			at := x.DoneAt.Add(-time.Duration(40+rng.IntN(60)) * time.Minute)
			p := base
			p.Skill, p.Measure = "customer.late", x.LateMinutes
			p.Title, p.Effect = fmt.Sprintf("Tell %s that %s comes %s later", x.Customer, x.ID, span(x.LateMinutes)), "Sends a message"
			add(p, at, false, rng.IntN(100) < 93, wait())
			if x.LateMinutes >= 45 {
				q := base
				q.Skill, q.Measure = "exception.rebook", x.LateMinutes
				q.Title, q.Effect = "Move "+x.ID+" to a later window", "Changes the window and tells the warehouse"
				add(q, at.Add(time.Minute), false, rng.IntN(100) < 72, wait())
			}
		}
		if rng.IntN(100) < 17 {
			p := base
			p.Skill, p.Measure = "customer.answer", 1
			p.Title, p.Effect = fmt.Sprintf("Answer %s where %s is", x.Customer, x.ID), "Sends an answer"
			add(p, x.LeftAt.Add(time.Duration(rng.Int64N(int64(max(x.DoneAt.Sub(*x.LeftAt), time.Minute))))), true, true, 0)
		}
		if rng.IntN(100) < 6 {
			p := base
			p.Skill = "customer.papers"
			p.Title, p.Effect = fmt.Sprintf("Ask %s for the signed note of %s", x.Driver, x.ID), "Sends the driver a message"
			add(p, x.DoneAt.Add(24*time.Hour), true, true, 0)
		}
		if rng.IntN(100) < 5 && x.OnTime {
			p := base
			p.Skill = "exception.close"
			p.Title, p.Effect = fmt.Sprintf("Close the delay case, %s arrived inside its window", x.ID), "Closes the case"
			add(p, *x.DoneAt, true, true, 0)
		}
	}
	vehicles := sample.Vehicles()
	for i := range 22 {
		v := vehicles[rng.IntN(len(vehicles))]
		kind := []string{"new brake pads", "new tyres", "the regular service"}[rng.IntN(3)]
		at := time.Now().AddDate(0, 0, -1-i*13/22).Add(-time.Duration(rng.IntN(600)) * time.Minute)
		add(proposal{Skill: "fleet.service", Subject: fmt.Sprintf("%s old %d", v.ID, i), Vehicle: v.ID, Measure: 3 + rng.IntN(18), Money: float64(900 + rng.IntN(4200)), Title: "Plan " + kind + " for " + v.ID, Effect: "Books the workshop"}, at, false, rng.IntN(100) < 84, wait())
	}
	return rows
}
