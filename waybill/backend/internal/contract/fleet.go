package contract

import "time"

// Driver states: DRIVING, READY, RESTING, OFF.
type Driver struct {
	ID           string    `json:"id"`
	Name         string    `json:"name"`
	Phone        string    `json:"phone"`
	Email        string    `json:"email"`
	Home         string    `json:"home"`
	State        string    `json:"state"`
	VehicleID    string    `json:"vehicleId"`
	Vehicle      string    `json:"vehicle"`
	Cold         bool      `json:"cold"`
	Hazard       bool      `json:"hazard"`
	Since        time.Time `json:"since"`
	Licence      string    `json:"licence"`
	LicenceUntil time.Time `json:"licenceUntil"`
	MedicalUntil time.Time `json:"medicalUntil"`
	Rating       float64   `json:"rating"`
	Trips        int       `json:"trips"`
	OnTime       float64   `json:"onTime"`
	KmMonth      float64   `json:"kmMonth"`
	HoursToday   float64   `json:"hoursToday"`
	HoursWeek    float64   `json:"hoursWeek"`
	Shipment     string    `json:"shipment"`
	Near         string    `json:"near"`
	Note         string    `json:"note"`
	Warning      string    `json:"warning"`
}
type Drivers struct {
	Drivers []Driver `json:"drivers"`
	Total   int      `json:"total"`
	Tallies []Tally  `json:"tallies"`
}
type Check struct {
	Label string `json:"label"`
	State string `json:"state"` // OK, WARN, BAD, WAIT
	Note  string `json:"note"`
}
type DriverFile struct {
	Driver  Driver   `json:"driver"`
	Vehicle *Vehicle `json:"vehicle"`
	Hours   []Day    `json:"hours"`
	Checks  []Check  `json:"checks"`
	Tip     string   `json:"tip"`
}
type NewDriver struct {
	ID           string `json:"id"`
	Name         string `json:"name"`
	Phone        string `json:"phone"`
	Email        string `json:"email"`
	Home         string `json:"home"`
	Licence      string `json:"licence"`
	LicenceUntil string `json:"licenceUntil"`
	MedicalUntil string `json:"medicalUntil"`
	Cold         bool   `json:"cold"`
	Hazard       bool   `json:"hazard"`
	VehicleID    string `json:"vehicleId"`
	Note         string `json:"note"`
}

// Vehicle states: MOVING, READY, SERVICE, STOPPED.
type Vehicle struct {
	ID          string    `json:"id"`
	Make        string    `json:"make"`
	Model       string    `json:"model"`
	Year        int       `json:"year"`
	VIN         string    `json:"vin"`
	Plate       string    `json:"plate"`
	State       string    `json:"state"`
	Color       string    `json:"color"`
	Cold        bool      `json:"cold"`
	Trailer     string    `json:"trailer"`
	Home        string    `json:"home"`
	DriverID    string    `json:"driverId"`
	Driver      string    `json:"driver"`
	Odometer    int       `json:"odometer"`
	EngineHours int       `json:"engineHours"`
	Fuel        int       `json:"fuel"`
	Brakes      int       `json:"brakes"` // worn, in percent
	Tyres       int       `json:"tyres"`  // worn, in percent
	Coolant     int       `json:"coolant"`
	Battery     float64   `json:"battery"`
	NextService int       `json:"nextService"` // km left
	Health      int       `json:"health"`
	KmMonth     float64   `json:"kmMonth"`
	Shipment    string    `json:"shipment"`
	Near        string    `json:"near"`
	Since       time.Time `json:"since"`
	Warning     string    `json:"warning"`
}
type Vehicles struct {
	Vehicles []Vehicle `json:"vehicles"`
	Total    int       `json:"total"`
	Tallies  []Tally   `json:"tallies"`
}

// Service states: PLANNED, DONE, CANCELLED.
type Service struct {
	ID        string    `json:"id"`
	VehicleID string    `json:"vehicleId"`
	Kind      string    `json:"kind"`
	Workshop  string    `json:"workshop"`
	At        time.Time `json:"at"`
	State     string    `json:"state"`
	Cost      float64   `json:"cost"`
	Odometer  int       `json:"odometer"`
	Note      string    `json:"note"`
	By        string    `json:"by"`
}

// Forecast says when a part reaches its limit at the current rate of wear.
type Forecast struct {
	Part    string  `json:"part"`
	Worn    int     `json:"worn"`
	Limit   int     `json:"limit"`
	Days    int     `json:"days"`
	Km      int     `json:"km"`
	Cost    float64 `json:"cost"`
	Planned bool    `json:"planned"`
}
type VehicleFile struct {
	Vehicle  Vehicle    `json:"vehicle"`
	Hours    []Day      `json:"hours"`
	Forecast []Forecast `json:"forecast"`
	Services []Service  `json:"services"`
	Checks   []Check    `json:"checks"`
}
type NewVehicle struct {
	VIN      string `json:"vin"`
	Make     string `json:"make"`
	Model    string `json:"model"`
	Year     int    `json:"year"`
	Plate    string `json:"plate"`
	Cold     bool   `json:"cold"`
	Trailer  string `json:"trailer"`
	Home     string `json:"home"`
	Odometer int    `json:"odometer"`
	DriverID string `json:"driverId"`
}
type VIN struct {
	VIN     string `json:"vin"`
	Valid   bool   `json:"valid"`
	Make    string `json:"make"`
	Country string `json:"country"`
	Year    int    `json:"year"`
	Problem string `json:"problem"`
	Known   string `json:"known"`
}
type NewService struct {
	ID       string `json:"id"`
	Kind     string `json:"kind"`
	Workshop string `json:"workshop"`
	Day      string `json:"day"`
	Time     string `json:"time"`
	Note     string `json:"note"`
}
type GiveVehicle struct {
	ID       string `json:"id"`
	DriverID string `json:"driverId"`
	Reason   string `json:"reason"`
}
type VehicleState struct {
	ID    string `json:"id"`
	State string `json:"state"`
}

var (
	ListDrivers     = Call[Query, Drivers]{Fleet, "drivers"}
	GetDriver       = Call[ID, DriverFile]{Fleet, "driver"}
	SaveDriver      = Call[NewDriver, Driver]{Fleet, "driver.save"}
	ReadLicence     = Call[ReadPaper, ReadResult]{Fleet, "licence.read"}
	ListVehicles    = Call[Query, Vehicles]{Fleet, "vehicles"}
	GetVehicle      = Call[ID, VehicleFile]{Fleet, "vehicle"}
	DecodeVIN       = Call[VIN, VIN]{Fleet, "vin"}
	AddVehicle      = Call[NewVehicle, Vehicle]{Fleet, "vehicle.add"}
	SetVehicleState = Call[VehicleState, Vehicle]{Fleet, "vehicle.state"}
	PlanService     = Call[NewService, Service]{Fleet, "service.plan"}
	CloseService    = Call[ID, Done]{Fleet, "service.close"}
	HandOver        = Call[GiveVehicle, Vehicle]{Fleet, "vehicle.hand-over"}
	FindFleet       = Call[Query, Hits]{Fleet, "find"}
)
