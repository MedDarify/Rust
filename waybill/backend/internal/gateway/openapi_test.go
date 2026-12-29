package gateway

import (
	"encoding/json"
	"os"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestTheTypesOfTheWebAppAreUpToDate(t *testing.T) {
	text := Types()
	for _, want := range []string{"export type Shipment = {", "  eta: string | null;", "  shipments: Shipment[];", "  problem?: string;"} {
		assert.Contains(t, text, want)
	}
	assert.NotContains(t, text, "unknown")
	old, err := os.ReadFile("../../../frontend/src/gen/types.ts")
	require.NoError(t, err)
	assert.Equal(t, string(old), text, `run "npm run types" in frontend/`)
}

func TestEveryAddressIsDescribed(t *testing.T) {
	raw, err := json.Marshal(spec())
	require.NoError(t, err)
	var text struct {
		Paths map[string]map[string]any `json:"paths"`
	}
	require.NoError(t, json.Unmarshal(raw, &text))
	seen := map[string]bool{}
	for _, r := range Table {
		assert.NotEmpty(t, r.Text, r.Path)
		assert.NotEmpty(t, r.Tag, r.Path)
		key := r.Method + " " + r.Path
		assert.False(t, seen[key], "%s is there twice", key)
		seen[key] = true
		path := "/api" + r.Path
		for _, name := range []string{"id", "key", "token", "vin"} {
			path = strings.ReplaceAll(path, ":"+name, "{"+name+"}")
		}
		if assert.Contains(t, text.Paths, path) {
			assert.Contains(t, text.Paths[path], strings.ToLower(r.Method), path)
		}
	}
}
