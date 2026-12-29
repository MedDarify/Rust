// Package vin reads the number every vehicle carries: 17 signs that tell the maker and often the year.
package vin

import "strings"

type Result struct {
	VIN, Make, Country, Problem string
	Year                        int
	Valid                       bool
}

// The first three signs belong to the maker.
var makers = map[string][2]string{
	"YV2": {"Volvo", "Sweden"}, "YV5": {"Volvo", "Sweden"}, "VF6": {"Renault Trucks", "France"}, "VF1": {"Renault", "France"},
	"WMA": {"MAN", "Germany"}, "WDB": {"Mercedes-Benz", "Germany"}, "W1T": {"Mercedes-Benz", "Germany"}, "WDF": {"Mercedes-Benz", "Germany"},
	"XLR": {"DAF", "Netherlands"}, "YS2": {"Scania", "Sweden"}, "XLE": {"Scania", "Netherlands"}, "VLU": {"Scania", "France"},
	"ZCF": {"Iveco", "Italy"}, "WJM": {"Iveco", "Germany"}, "NMT": {"Toyota", "Turkey"}, "NM0": {"Ford Otosan", "Turkey"},
}

// The tenth sign is the year, with letters that are easy to mix up left out.
const years = "ABCDEFGHJKLMNPRSTVWXY123456789"

func Decode(raw string, thisYear int) Result {
	v := strings.ToUpper(strings.NewReplacer(" ", "", "-", "").Replace(raw))
	r := Result{VIN: v}
	switch {
	case v == "":
		r.Problem = "Type the 17 signs of the vehicle number."
		return r
	case strings.ContainsAny(v, "IOQ"):
		r.Problem = "A vehicle number never has the letters I, O or Q. Is it a 1 or a 0?"
		return r
	case len(v) != 17:
		r.Problem = "A vehicle number has 17 signs. This one has " + digits(len(v)) + "."
		return r
	}
	for _, c := range v {
		if !(c >= '0' && c <= '9' || c >= 'A' && c <= 'Z') {
			r.Problem = "Only letters and digits belong in a vehicle number."
			return r
		}
	}
	r.Valid = true
	if m, ok := makers[v[:3]]; ok {
		r.Make, r.Country = m[0], m[1]
	} else {
		r.Problem = "This maker is not in our list. Please fill in the make yourself."
	}
	if i := strings.IndexByte(years, v[9]); i >= 0 {
		for y := 1980 + i; y <= thisYear+1; y += 30 {
			r.Year = y
		}
	}
	return r
}

func digits(n int) string {
	if n < 10 {
		return string(rune('0' + n))
	}
	return digits(n/10) + string(rune('0'+n%10))
}
