package vin

import (
	"testing"

	"github.com/stretchr/testify/assert"
)

func TestDecode(t *testing.T) {
	r := Decode("yv2 rt40a-6RB123456", 2026)
	assert.True(t, r.Valid)
	assert.Equal(t, "Volvo", r.Make)
	assert.Equal(t, "YV2RT40A6RB123456", r.VIN)
	assert.Equal(t, 2024, r.Year)
	assert.Equal(t, 2024, Decode("WMA06XZZ0RP123456", 2026).Year)
	assert.Equal(t, 2002, Decode("WMA06XZZ02P123456", 2026).Year)

	assert.Contains(t, Decode("YV2RT40A6", 2026).Problem, "has 9")
	assert.Contains(t, Decode("YV2RT40A6RB12345O", 2026).Problem, "I, O or Q")
	assert.NotEmpty(t, Decode("", 2026).Problem)
	assert.False(t, Decode("YV2RT40A6RB12345!", 2026).Valid)
	unknown := Decode("ABC06XZZ0RP123456", 2026)
	assert.True(t, unknown.Valid)
	assert.Empty(t, unknown.Make)
}
