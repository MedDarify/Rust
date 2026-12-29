package paper

import (
	"bytes"
	"testing"

	"github.com/go-pdf/fpdf"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func sheet(lines [][2]string) []byte {
	p := fpdf.New("P", "mm", "A4", "")
	p.AddPage()
	p.SetFont("Helvetica", "B", 18)
	p.CellFormat(0, 12, "Transport order", "", 1, "L", false, 0, "")
	p.SetFont("Helvetica", "", 11)
	for _, l := range lines {
		p.CellFormat(50, 8, l[0], "", 0, "L", false, 0, "")
		p.CellFormat(0, 8, l[1], "", 1, "L", false, 0, "")
	}
	var b bytes.Buffer
	if err := p.Output(&b); err != nil {
		panic(err)
	}
	return b.Bytes()
}

func values(f []Field) map[string]string {
	m := map[string]string{}
	for _, x := range f {
		m[x.Name] = x.Value
	}
	return m
}

func TestReadingATransportOrder(t *testing.T) {
	text, err := Text(sheet([][2]string{
		{"Order no", "PO-77120"}, {"Customer", "Atlas Fresh SARL"}, {"Pickup at", "Atlas Fresh, Sidi Bernoussi, Casablanca"}, {"Pickup time", "2026-05-06, 07:00 to 09:00"},
		{"Deliver to", "Marina Market, Tangier"}, {"Delivery time", "06/05/2026, 14:00 to 16:30"}, {"Goods", "Strawberries"}, {"Pallets", "22"}, {"Weight", "17,600 kg"},
		{"Temperature", "2 C"}, {"Price", "7 450,50 MAD"}, {"Instructions", "Call the gate 30 minutes before."},
	}))
	require.NoError(t, err)
	f := Order(text, map[string]string{"Atlas Fresh": "atlas-fresh", "Atlas Paper": "atlas-paper"}, map[string]string{"Atlas Fresh Sidi Bernoussi": "af-1", "Marina Market Tangier": "mm-2", "Marina Market Rabat": "mm-1"})
	assert.Equal(t, map[string]string{
		"po": "PO-77120", "customerId": "atlas-fresh", "fromSite": "af-1", "toSite": "mm-2", "day": "2026-05-06", "pickupFrom": "07:00", "pickupTo": "09:00",
		"dropDay": "2026-05-06", "dropFrom": "14:00", "dropTo": "16:30", "goods": "Strawberries", "pallets": "22", "kg": "17600", "cold": "true", "tempSet": "2", "rate": "7450.5", "instructions": "Call the gate 30 minutes before.",
	}, values(f))
}

func TestFrenchAndHalfKnown(t *testing.T) {
	f := Order("Commande n° : 4411\nClient : Atlas\nPalettes : 12\nPoids : 9.600 kg\n", map[string]string{"Atlas Fresh": "atlas-fresh"}, nil)
	m := values(f)
	assert.Equal(t, "4411", m["po"])
	assert.Equal(t, "12", m["pallets"])
	assert.Equal(t, "9600", m["kg"])
	for _, x := range f {
		if x.Name == "customerId" {
			assert.False(t, x.Sure, "only half of the name is there")
		}
	}
}

func TestALicence(t *testing.T) {
	text, err := Text(sheet([][2]string{{"Full name", "Salma Idrissi"}, {"Licence no", "C 48 117702"}, {"Valid until", "2029-03-31"}, {"Medical until", "14/11/2027"}, {"Town", "Kenitra"}}))
	require.NoError(t, err)
	assert.Equal(t, map[string]string{"name": "Salma Idrissi", "licence": "C 48 117702", "licenceUntil": "2029-03-31", "medicalUntil": "2027-11-14", "home": "Kenitra"}, values(Licence(text)))
}

func TestBrokenFiles(t *testing.T) {
	_, err := Text([]byte("this is no PDF"))
	assert.Error(t, err)
	_, err = Text(sheet(nil)[:300])
	assert.Error(t, err)
	assert.Empty(t, Date("31.02.2026"))
}

func TestACustomerList(t *testing.T) {
	rows, err := Table("\ufeffRaison sociale;Ville;Courriel;Tél;Remarque interne;Code\nNour Textile;Tanger;a@nour.example;0600;;7\n\nZiz Olives;Meknès;b@ziz.example;;;8\n")
	require.NoError(t, err)
	require.Len(t, rows, 3)
	c := Columns(rows)
	got := []string{}
	for _, x := range c {
		got = append(got, x.Field)
	}
	assert.Equal(t, []string{"name", "city", "email", "phone", "note", ""}, got)
	assert.Equal(t, "Nour Textile", c[0].Example)
	assert.Equal(t, 100, c[0].Sure)

	by := Columns([][]string{{"Firma", "Where to write"}, {"X", "x@x.example"}})
	assert.Equal(t, "email", by[1].Field, "the addresses give it away")
}
