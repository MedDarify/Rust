package main

import (
	"database/sql/driver"
	"strings"
	"time"
)

// Day is a date without a time, "2026-12-29".
type Day struct{ time.Time }

func (d Day) MarshalJSON() ([]byte, error) { return []byte(d.Format(`"` + time.DateOnly + `"`)), nil }

func (d *Day) UnmarshalJSON(b []byte) (err error) {
	d.Time, err = time.Parse(time.DateOnly, strings.Trim(string(b), `"`))
	return err
}

func (d *Day) Scan(v any) error { d.Time, _ = v.(time.Time); return nil }

func (d Day) Value() (driver.Value, error) { return d.Time, nil }

type Visit struct {
	ID   int64  `json:"id"`
	Day  Day    `json:"day"`
	Slot int16  `json:"slot"`
	Name string `json:"name"`
}

type Booking struct {
	Day  Day    `json:"day" binding:"required"`
	Slot *int16 `json:"slot" binding:"required,min=0,max=15"`
	Name string `json:"name" binding:"required,max=80"`
}
