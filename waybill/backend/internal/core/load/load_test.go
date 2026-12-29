package load

import (
	"testing"

	"github.com/stretchr/testify/assert"
)

func TestAFullTruck(t *testing.T) {
	p := Place("WB-1", 26, 23400)
	sum := 0
	for i, x := range p {
		assert.Equal(t, i+1, x.Slot)
		sum += x.Kg
	}
	assert.Equal(t, 23400, sum)
	a := Weigh(p)
	assert.InDelta(t, 23400+14900, a.Gross, 3)
	assert.InDelta(t, a.Gross, a.Steer+a.Drive+a.Trailer, 3)
	assert.True(t, a.Fits(), "%+v", a)
	assert.Equal(t, p, Place("WB-1", 26, 23400), "the same shipment always looks the same")
	assert.NotEqual(t, p, Place("WB-2", 26, 23400))
}

func TestWhereTheWeightGoes(t *testing.T) {
	front, back := Weigh([]Pallet{{1, 1000}}), Weigh([]Pallet{{26, 1000}})
	assert.Greater(t, front.Drive, back.Drive)
	assert.Greater(t, back.Trailer, front.Trailer)
	assert.False(t, Weigh(Place("x", 26, 29000)).Fits())
	small := Place("x", 6, 3000)
	assert.Equal(t, 11, small[0].Slot)
	assert.Nil(t, Place("x", 0, 0))
}
