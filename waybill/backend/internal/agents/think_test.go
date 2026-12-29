package agents

import (
	"testing"

	"github.com/stretchr/testify/assert"

	"waybill/internal/contract"
)

func TestTheBriefShowsEveryAgent(t *testing.T) {
	all := []contract.Proposal{{ID: "1", Agent: "ROUTE"}, {ID: "2", Agent: "ROUTE"}, {ID: "3", Agent: "ROUTE"}, {ID: "4", Agent: "DISPATCH"}, {ID: "5", Agent: "ROUTE"}, {ID: "6", Agent: "CUSTOMER"}, {ID: "7", Agent: "DISPATCH"}}
	ids := func(n int) (out string) {
		for _, p := range mixed(all, n) {
			out += p.ID
		}
		return
	}
	assert.Equal(t, "1462", ids(4))
	assert.Equal(t, "1462357", ids(20))
	assert.NotNil(t, mixed(nil, 4), "an empty list, not null")
}
