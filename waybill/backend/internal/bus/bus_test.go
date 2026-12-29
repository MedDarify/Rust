package bus_test

import (
	"context"
	"encoding/json"
	"errors"
	"sync/atomic"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"waybill/internal/bus"
	"waybill/internal/contract"
	"waybill/internal/testkit"
)

func TestOverRabbitMQ(t *testing.T) {
	url, space := testkit.Rabbit(t)
	t.Cleanup(func() { _ = bus.Wipe(url, space) })
	ctx, stop := context.WithCancel(context.Background())
	defer stop()
	freight, gateway := bus.New(url, contract.Freight), bus.New(url, "gateway")
	freight.Space, gateway.Space = space, space

	bus.Handle(freight, contract.GetShipment, func(ctx context.Context, in contract.ID) (contract.ShipmentFile, error) {
		switch in.ID {
		case "crash":
			panic("oh no")
		case "secret":
			return contract.ShipmentFile{}, errors.New("password of the database is 1234")
		case "none":
			return contract.ShipmentFile{}, contract.Missing("This shipment")
		}
		return contract.ShipmentFile{Shipment: contract.Shipment{ID: in.ID, Driver: bus.WhoIs(ctx).Name}}, nil
	})
	var tries, order atomic.Int32
	heard := make(chan string, 10)
	bus.On(freight, contract.DriverChanged, func(_ context.Context, e contract.Event, d contract.Driver) error {
		if d.Name == "broken" {
			tries.Add(1)
			return errors.New("not today")
		}
		if d.Name == "shaky" && order.Add(1) < 3 {
			return errors.New("try again")
		}
		heard <- d.Name + " from " + e.Who.Name
		return nil
	})
	live := make(chan string, 10)
	gateway.Everything(func(e contract.Event) { live <- e.Name })
	go freight.Run(ctx)
	go gateway.Run(ctx)
	require.Eventually(t, func() bool { return freight.Ready() && gateway.Ready() }, 10*time.Second, 20*time.Millisecond)

	me := bus.As(ctx, contract.Who{Name: "Amina"})
	f, err := bus.Ask(me, gateway, contract.GetShipment, contract.ID{ID: "WB-1"})
	require.NoError(t, err)
	assert.Equal(t, "Amina", f.Shipment.Driver, "who asks travels with the question")

	var fault *contract.Fault
	_, err = bus.Ask(me, gateway, contract.GetShipment, contract.ID{ID: "none"})
	require.ErrorAs(t, err, &fault)
	assert.Equal(t, 404, fault.Code)
	for _, id := range []string{"crash", "secret"} {
		_, err = bus.Ask(me, gateway, contract.GetShipment, contract.ID{ID: id})
		require.ErrorAs(t, err, &fault)
		assert.Equal(t, 500, fault.Code)
		assert.NotContains(t, fault.Message, "1234")
	}
	_, err = bus.Ask(me, gateway, contract.ListDrivers, contract.Query{})
	require.ErrorAs(t, err, &fault)
	assert.Equal(t, 503, fault.Code, "nobody is there, and we know it at once")

	send := func(name string) {
		body, _ := json.Marshal(contract.Driver{Name: name})
		require.NoError(t, gateway.Publish(ctx, contract.Event{ID: bus.NewID(), Name: contract.DriverChanged, At: time.Now(), Who: contract.Who{Name: "Karim"}, Body: body}))
	}
	send("Bilal")
	assert.Equal(t, "Bilal from Karim", <-heard)
	assert.Equal(t, contract.DriverChanged, <-live)
	send("shaky")
	assert.Equal(t, "shaky from Karim", <-heard, "a failed event comes again")
	send("broken")
	send("Siham")
	assert.Equal(t, "Siham from Karim", <-heard, "one bad event does not block the others for ever")
	assert.LessOrEqual(t, tries.Load(), int32(7))
}
