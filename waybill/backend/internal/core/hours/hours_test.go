package hours

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
)

func h(n float64) time.Time {
	return time.Date(2026, 5, 4, 0, 0, 0, 0, time.UTC).Add(time.Duration(n * float64(time.Hour)))
}

func TestHours(t *testing.T) {
	day := []Block{{h(6), h(9)}, {h(10), h(12)}}
	assert.Equal(t, 5*time.Hour, Used(day, h(13)))
	assert.Equal(t, 4*time.Hour, Left(day, h(13)))
	assert.Equal(t, time.Hour, Used(day, h(7)), "it counts what is done so far")
	assert.Zero(t, Used(day, h(23)), "eleven hours of rest and the day starts new")
	assert.Equal(t, 2*time.Hour, Used(append(day, Block{h(30), h(32)}), h(33)))
	long := Block{h(6), h(12)}
	assert.Equal(t, 5*time.Hour+15*time.Minute, long.Drive())
	assert.Zero(t, Left([]Block{{h(0), h(10)}}, h(10)))
}
