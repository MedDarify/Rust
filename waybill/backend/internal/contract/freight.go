package contract

import "time"

// ---- Roads ----

type Place struct {
	ID   string  `json:"id"`
	Name string  `json:"name"`
	Lat  float64 `json:"lat"`
	Lng  float64 `json:"lng"`
}
type Road struct {
	ID     string     `json:"id"`
	Ref    string     `json:"ref"`
	Kind   string     `json:"kind"`
	From   string     `json:"from"`
	To     string     `json:"to"`
	Km     float64    `json:"km"`
	Speed  float64    `json:"speed"`
	Line   []Point    `json:"line"`
	Jam    bool       `json:"jam"`
	Reason string     `json:"reason,omitempty"`
	Until  *time.Time `json:"until"`
}
type Truck struct {
	Shipment string  `json:"shipment"`
	Customer string  `json:"customer"`
	Driver   string  `json:"driver"`
	Vehicle  string  `json:"vehicle"`
	From     string  `json:"from"`
	To       string  `json:"to"`
	Lat      float64 `json:"lat"`
	Lng      float64 `json:"lng"`
	Heading  float64 `json:"heading"`
	Speed    float64 `json:"speed"`
	State    string  `json:"state"`
	Progress float64 `json:"progress"`
	Cold     bool    `json:"cold"`
}
type Network struct {
	Places []Place `json:"places"`
	Roads  []Road  `json:"roads"`
	Trucks []Truck `json:"trucks"`
	Sites  []Site  `json:"sites"`
}
type NewJam struct {
	Road    string  `json:"road"`
	Speed   float64 `json:"speed"`
	Minutes int     `json:"minutes"`
	Reason  string  `json:"reason"`
}

// ---- Customers ----

type Site struct {
	ID         string  `json:"id"`
	CustomerID string  `json:"customerId"`
	Name       string  `json:"name"`
	City       string  `json:"city"`
	Address    string  `json:"address"`
	Lat        float64 `json:"lat"`
	Lng        float64 `json:"lng"`
	Opens      string  `json:"opens"`
	Closes     string  `json:"closes"`
	Note       string  `json:"note"`
}
type Contact struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Job   string `json:"job"`
	Email string `json:"email"`
	Phone string `json:"phone"`
	Main  bool   `json:"main"`
}
type Customer struct {
	ID            string    `json:"id"`
	Name          string    `json:"name"`
	Industry      string    `json:"industry"`
	City          string    `json:"city"`
	Website       string    `json:"website"`
	State         string    `json:"state"` // ACTIVE, NEW, PAUSED
	Owner         string    `json:"owner"`
	Since         time.Time `json:"since"`
	Terms         int       `json:"terms"`
	Credit        float64   `json:"credit"`
	RatePerKm     float64   `json:"ratePerKm"`
	Color         string    `json:"color"`
	Note          string    `json:"note"`
	Contact       string    `json:"contact"`
	Active        int       `json:"active"`
	Delivered     int       `json:"delivered"`
	Before        int       `json:"before"`
	OnTime        float64   `json:"onTime"`
	OnTimeBefore  float64   `json:"onTimeBefore"`
	Revenue       float64   `json:"revenue"`
	RevenueBefore float64   `json:"revenueBefore"`
	Health        int       `json:"health"`
	Why           string    `json:"why"`
}
type Customers struct {
	Customers []Customer `json:"customers"`
	Total     int        `json:"total"`
	Tallies   []Tally    `json:"tallies"`
}
type Lane struct {
	From   string  `json:"from"`
	To     string  `json:"to"`
	Count  int     `json:"count"`
	OnTime float64 `json:"onTime"`
	Rate   float64 `json:"rate"`
}
type CustomerFile struct {
	Customer Customer   `json:"customer"`
	Contacts []Contact  `json:"contacts"`
	Sites    []Site     `json:"sites"`
	Lanes    []Lane     `json:"lanes"`
	OnTime   []Day      `json:"onTime"`
	Active   []Shipment `json:"active"`
	Late     []Shipment `json:"late"`
	Papers   []Paper    `json:"papers"`
	Brief    []Fact     `json:"brief"`
}
type NewCustomer struct {
	ID        string  `json:"id"`
	Name      string  `json:"name"`
	Industry  string  `json:"industry"`
	City      string  `json:"city"`
	Website   string  `json:"website"`
	Terms     int     `json:"terms"`
	Credit    float64 `json:"credit"`
	RatePerKm float64 `json:"ratePerKm"`
	Contact   string  `json:"contact"`
	Job       string  `json:"job"`
	Email     string  `json:"email"`
	Phone     string  `json:"phone"`
	Address   string  `json:"address"`
	Opens     string  `json:"opens"`
	Closes    string  `json:"closes"`
	Note      string  `json:"note"`
}
type ColumnMatch struct {
	Column  string `json:"column"`
	Field   string `json:"field"`
	Sure    int    `json:"sure"`
	Example string `json:"example"`
}
type Import struct {
	Text   string            `json:"text"`
	Fields map[string]string `json:"fields"`
	Apply  bool              `json:"apply"`
}
type ImportRow struct {
	Line    int    `json:"line"`
	Name    string `json:"name"`
	City    string `json:"city"`
	Email   string `json:"email"`
	State   string `json:"state"` // NEW, KNOWN, BROKEN
	Problem string `json:"problem,omitempty"`
}
type ImportPlan struct {
	Columns []ColumnMatch `json:"columns"`
	Rows    []ImportRow   `json:"rows"`
	Fresh   int           `json:"fresh"`
	Known   int           `json:"known"`
	Broken  int           `json:"broken"`
	Applied bool          `json:"applied"`
	Batch   string        `json:"batch,omitempty"`
}

// ---- Shipments ----

type Stop struct {
	Site    string    `json:"site"`
	Name    string    `json:"name"`
	City    string    `json:"city"`
	Address string    `json:"address"`
	Lat     float64   `json:"lat"`
	Lng     float64   `json:"lng"`
	From    time.Time `json:"from"`
	To      time.Time `json:"to"`
}

// Shipment states: OPEN (no driver yet), PLANNED, LOADING, MOVING, DELIVERED, CANCELLED.
// Risk tells how the arrival looks against the delivery window: OK, RISK, LATE.
type Shipment struct {
	ID           string     `json:"id"`
	CustomerID   string     `json:"customerId"`
	Customer     string     `json:"customer"`
	Color        string     `json:"color"`
	State        string     `json:"state"`
	Risk         string     `json:"risk"`
	Priority     string     `json:"priority"`
	PO           string     `json:"po"`
	Goods        string     `json:"goods"`
	Pallets      int        `json:"pallets"`
	Kg           int        `json:"kg"`
	Cold         bool       `json:"cold"`
	TempSet      float64    `json:"tempSet"`
	TempNow      float64    `json:"tempNow"`
	Pickup       Stop       `json:"pickup"`
	Drop         Stop       `json:"drop"`
	DriverID     string     `json:"driverId"`
	Driver       string     `json:"driver"`
	VehicleID    string     `json:"vehicleId"`
	Trailer      string     `json:"trailer"`
	Km           float64    `json:"km"`
	KmDone       float64    `json:"kmDone"`
	Progress     float64    `json:"progress"`
	Lat          float64    `json:"lat"`
	Lng          float64    `json:"lng"`
	Heading      float64    `json:"heading"`
	Speed        float64    `json:"speed"`
	Road         string     `json:"road"`
	Near         string     `json:"near"`
	Resting      bool       `json:"resting"`
	ETA          *time.Time `json:"eta"`
	LateMinutes  int        `json:"lateMinutes"`
	LeavesAt     time.Time  `json:"leavesAt"`
	LeftAt       *time.Time `json:"leftAt"`
	DoneAt       *time.Time `json:"doneAt"`
	OnTime       bool       `json:"onTime"`
	Rerouted     string     `json:"rerouted"`
	Rate         float64    `json:"rate"`
	Cost         float64    `json:"cost"`
	Instructions string     `json:"instructions"`
	LateWhy      string     `json:"lateWhy"`
}
type Shipments struct {
	Shipments []Shipment `json:"shipments"`
	Total     int        `json:"total"`
	Tallies   []Tally    `json:"tallies"`
}
type Leg struct {
	Road   string    `json:"road"`
	Ref    string    `json:"ref"`
	From   string    `json:"from"`
	To     string    `json:"to"`
	Km     float64   `json:"km"`
	At     time.Time `json:"at"`
	Passed bool      `json:"passed"`
	Jam    bool      `json:"jam"`
	Slower int       `json:"slower"`
}
type Pallet struct {
	Slot     int    `json:"slot"`
	Code     string `json:"code"`
	Kg       int    `json:"kg"`
	Priority bool   `json:"priority"`
}
type Axles struct {
	Steer      int `json:"steer"`
	Drive      int `json:"drive"`
	Trailer    int `json:"trailer"`
	Gross      int `json:"gross"`
	SteerMax   int `json:"steerMax"`
	DriveMax   int `json:"driveMax"`
	TrailerMax int `json:"trailerMax"`
	GrossMax   int `json:"grossMax"`
}
type Happening struct {
	At    time.Time `json:"at"`
	Kind  string    `json:"kind"`
	Title string    `json:"title"`
	Note  string    `json:"note"`
	Who   string    `json:"who"`
	Agent bool      `json:"agent"`
}
type ShipmentFile struct {
	Shipment Shipment    `json:"shipment"`
	Legs     []Leg       `json:"legs"`
	Line     []Point     `json:"line"`
	Ahead    []Point     `json:"ahead"`
	Jams     [][]Point   `json:"jams"`
	Pallets  []Pallet    `json:"pallets"`
	Axles    Axles       `json:"axles"`
	History  []Happening `json:"history"`
	Papers   []Paper     `json:"papers"`
	Contacts []Contact   `json:"contacts"`
	Links    []ShareLink `json:"links"`
}
type NewShipment struct {
	CustomerID   string  `json:"customerId"`
	PO           string  `json:"po"`
	FromSite     string  `json:"fromSite"`
	ToSite       string  `json:"toSite"`
	Day          string  `json:"day"`
	PickupFrom   string  `json:"pickupFrom"`
	PickupTo     string  `json:"pickupTo"`
	DropDay      string  `json:"dropDay"`
	DropFrom     string  `json:"dropFrom"`
	DropTo       string  `json:"dropTo"`
	Pallets      int     `json:"pallets"`
	Kg           int     `json:"kg"`
	Goods        string  `json:"goods"`
	Cold         bool    `json:"cold"`
	TempSet      float64 `json:"tempSet"`
	Rate         float64 `json:"rate"`
	Priority     string  `json:"priority"`
	Instructions string  `json:"instructions"`
	Paper        string  `json:"paper"`
}
type Quote struct {
	Km         float64 `json:"km"`
	Minutes    int     `json:"minutes"`
	Suggested  float64 `json:"suggested"`
	Low        float64 `json:"low"`
	High       float64 `json:"high"`
	Loads      int     `json:"loads"`
	Warning    string  `json:"warning"`
	BetterFrom string  `json:"betterFrom"`
	BetterTo   string  `json:"betterTo"`
	Line       []Point `json:"line"`
	Axles      Axles   `json:"axles"`
}
type FilledField struct {
	Field string `json:"field"`
	Label string `json:"label"`
	Value string `json:"value"`
	Sure  bool   `json:"sure"`
}
type ReadPaper struct {
	Name  string `json:"name"`
	Data  []byte `json:"data"`
	Kind  string `json:"kind"` // ORDER or LICENCE
	Store bool   `json:"store"`
}
type ReadResult struct {
	Fields  []FilledField `json:"fields"`
	Paper   string        `json:"paper"`
	Problem string        `json:"problem"`
}
type Candidate struct {
	DriverID  string    `json:"driverId"`
	Driver    string    `json:"driver"`
	Vehicle   string    `json:"vehicle"`
	City      string    `json:"city"`
	FreeAt    time.Time `json:"freeAt"`
	AwayKm    float64   `json:"awayKm"`
	HoursLeft float64   `json:"hoursLeft"`
	OnTime    float64   `json:"onTime"`
	Score     int       `json:"score"`
	Fits      bool      `json:"fits"`
	Why       []string  `json:"why"`
	But       string    `json:"but"`
}
type Candidates struct {
	Shipment   Shipment    `json:"shipment"`
	Candidates []Candidate `json:"candidates"`
}
type Assign struct {
	ID       string `json:"id"`
	DriverID string `json:"driverId"`
}
type Detour struct {
	Found    bool       `json:"found"`
	Via      string     `json:"via"`
	Km       float64    `json:"km"`
	ExtraKm  float64    `json:"extraKm"`
	Saves    int        `json:"saves"`
	ETA      *time.Time `json:"eta"`
	NowETA   *time.Time `json:"nowEta"`
	Inside   bool       `json:"inside"`
	Roads    []string   `json:"roads"`
	Line     []Point    `json:"line"`
	Fuel     float64    `json:"fuel"`
	JamRef   string     `json:"jamRef"`
	JamFrom  string     `json:"jamFrom"`
	JamTo    string     `json:"jamTo"`
	Reason   string     `json:"reason"`
	LeavesAt string     `json:"leavesAt"`
	JoinsAt  string     `json:"joinsAt"`
	Decide   *time.Time `json:"decide"`
}
type Reroute struct {
	ID string `json:"id"`
}
type Rebook struct {
	ID     string    `json:"id"`
	From   time.Time `json:"from"`
	To     time.Time `json:"to"`
	Reason string    `json:"reason"`
}
type Slot struct {
	From time.Time `json:"from"`
	To   time.Time `json:"to"`
	Fits bool      `json:"fits"`
}
type Slots struct {
	Slots []Slot `json:"slots"`
}
type NewState struct {
	ID    string `json:"id"`
	State string `json:"state"`
	Note  string `json:"note"`
}
type NewNote struct {
	ID    string `json:"id"`
	Kind  string `json:"kind"`
	Title string `json:"title"`
	Text  string `json:"text"`
}
type Share struct {
	ID     string `json:"id"`
	Hours  int    `json:"hours"`
	Driver bool   `json:"driver"`
}
type ShareLink struct {
	Token     string    `json:"token"`
	Shipment  string    `json:"shipment"`
	Path      string    `json:"path"`
	Driver    bool      `json:"driver"`
	ExpiresAt time.Time `json:"expiresAt"`
}

// Track is what somebody without an account sees behind a shared link. No prices, no phone numbers.
type Track struct {
	Shipment string     `json:"shipment"`
	Customer string     `json:"customer"`
	State    string     `json:"state"`
	Risk     string     `json:"risk"`
	Pickup   Stop       `json:"pickup"`
	Drop     Stop       `json:"drop"`
	ETA      *time.Time `json:"eta"`
	DoneAt   *time.Time `json:"doneAt"`
	Progress float64    `json:"progress"`
	Lat      float64    `json:"lat"`
	Lng      float64    `json:"lng"`
	Heading  float64    `json:"heading"`
	Near     string     `json:"near"`
	Driver   string     `json:"driver"`
	Goods    string     `json:"goods"`
	Pallets  int        `json:"pallets"`
	Line     []Point    `json:"line"`
	SeenAt   time.Time  `json:"seenAt"`
	Timezone string     `json:"timezone"` // the clock of the company, for somebody who is not signed in
}

// ---- The dispatch board ----

type Block struct {
	Shipment string    `json:"shipment"`
	Customer string    `json:"customer"`
	Color    string    `json:"color"`
	From     string    `json:"from"`
	To       string    `json:"to"`
	Start    time.Time `json:"start"`
	End      time.Time `json:"end"`
	State    string    `json:"state"`
	Risk     string    `json:"risk"`
}
type CrewRow struct {
	DriverID  string    `json:"driverId"`
	Driver    string    `json:"driver"`
	Vehicle   string    `json:"vehicle"`
	Home      string    `json:"home"`
	Cold      bool      `json:"cold"`
	State     string    `json:"state"`
	City      string    `json:"city"`
	FreeAt    time.Time `json:"freeAt"`
	HoursUsed float64   `json:"hoursUsed"`
	HoursLeft float64   `json:"hoursLeft"`
	Blocks    []Block   `json:"blocks"`
}
type Board struct {
	From  time.Time  `json:"from"`
	To    time.Time  `json:"to"`
	Crew  []CrewRow  `json:"crew"`
	Queue []Shipment `json:"queue"`
}

// ---- Papers ----

// Paper kinds: ORDER, NOTE (delivery note), PROOF (signed delivery note), INVOICE, TEMPERATURE, LICENCE.
type Paper struct {
	ID       string    `json:"id"`
	Name     string    `json:"name"`
	Kind     string    `json:"kind"`
	State    string    `json:"state"` // READY, CHECK, MISSING, ASKED
	Shipment string    `json:"shipment"`
	Customer string    `json:"customer"`
	Driver   string    `json:"driver"`
	At       time.Time `json:"at"`
	Bytes    int       `json:"bytes"`
	Note     string    `json:"note"`
	Holds    float64   `json:"holds"`
}
type Papers struct {
	Papers  []Paper `json:"papers"`
	Total   int     `json:"total"`
	Tallies []Tally `json:"tallies"`
	Holds   float64 `json:"holds"`
}
type AskPapers struct {
	IDs []string `json:"ids"`
}
type Upload struct {
	Shipment string `json:"shipment"`
	Kind     string `json:"kind"`
	Name     string `json:"name"`
	Data     []byte `json:"data"`
}

// ---- Loops: one truck, many stops in one town ----

type LoopStop struct {
	ID       string    `json:"id"`
	Customer string    `json:"customer"`
	Address  string    `json:"address"`
	Color    string    `json:"color"`
	Lat      float64   `json:"lat"`
	Lng      float64   `json:"lng"`
	From     string    `json:"from"`
	To       string    `json:"to"`
	Pallets  int       `json:"pallets"`
	Arrives  time.Time `json:"arrives"`
	Wait     int       `json:"wait"`
	Late     int       `json:"late"`
	Was      int       `json:"was"`
	Done     bool      `json:"done"`
}
type LoopPlan struct {
	Km       float64    `json:"km"`
	Minutes  int        `json:"minutes"`
	Fuel     float64    `json:"fuel"`
	InWindow int        `json:"inWindow"`
	CO2      float64    `json:"co2"`
	BackAt   time.Time  `json:"backAt"`
	Stops    []LoopStop `json:"stops"`
	Line     []Point    `json:"line"`
}
type Loop struct {
	ID      string    `json:"id"`
	Name    string    `json:"name"`
	Day     string    `json:"day"`
	Driver  string    `json:"driver"`
	Vehicle string    `json:"vehicle"`
	Leaves  time.Time `json:"leaves"`
	Stops   int       `json:"stops"`
	Km      float64   `json:"km"`
	SavesKm float64   `json:"savesKm"`
	Late    int       `json:"late"`
	Depot   Place     `json:"depot"`
}
type Loops struct {
	Loops []Loop `json:"loops"`
}
type LoopFile struct {
	Loop   Loop     `json:"loop"`
	Now    LoopPlan `json:"now"`
	Better LoopPlan `json:"better"`
	Why    []string `json:"why"`
}
type LoopOrder struct {
	ID    string   `json:"id"`
	Stops []string `json:"stops"`
	Save  bool     `json:"save"`
}

// ---- The whole company ----

type Pulse struct {
	At              time.Time `json:"at"`
	Active          int       `json:"active"`
	Moving          int       `json:"moving"`
	Loading         int       `json:"loading"`
	Planned         int       `json:"planned"`
	Open            int       `json:"open"`
	Late            int       `json:"late"`
	Risk            int       `json:"risk"`
	Cold            int       `json:"cold"`
	DeliveredToday  int       `json:"deliveredToday"`
	DeliveredBefore int       `json:"deliveredBefore"`
	OnTimeToday     float64   `json:"onTimeToday"`
	OnTimeWeek      float64   `json:"onTimeWeek"`
	OnTimeBefore    float64   `json:"onTimeBefore"`
	Causes          []Tally   `json:"causes"`
	Hours           []Day     `json:"hours"`
}
type Analytics struct {
	Days          int        `json:"days"`
	OnTime        []Day      `json:"onTime"`
	Loads         []Day      `json:"loads"`
	Money         []Day      `json:"money"`
	Lanes         []Lane     `json:"lanes"`
	LateWhy       []Tally    `json:"lateWhy"`
	Hours         []Tally    `json:"hours"`
	Customers     []Customer `json:"customers"`
	OnTimeAll     float64    `json:"onTimeAll"`
	OnTimeBefore  float64    `json:"onTimeBefore"`
	Revenue       float64    `json:"revenue"`
	RevenueBefore float64    `json:"revenueBefore"`
	LoadsAll      int        `json:"loadsAll"`
	LoadsBefore   int        `json:"loadsBefore"`
	CostKm        float64    `json:"costKm"`
	CostKmBefore  float64    `json:"costKmBefore"`
	Empty         float64    `json:"empty"`
	EmptyBefore   float64    `json:"emptyBefore"`
	CO2           float64    `json:"co2"`
	CO2Before     float64    `json:"co2Before"`
}

var (
	GetNetwork      = Call[Empty, Network]{Freight, "network"}
	SetJam          = Call[NewJam, Road]{Freight, "jam.set"}
	GetPulse        = Call[Empty, Pulse]{Freight, "pulse"}
	GetAnalytics    = Call[Query, Analytics]{Freight, "analytics"}
	FindFreight     = Call[Query, Hits]{Freight, "find"}
	GetBoard        = Call[Query, Board]{Freight, "board"}
	ListCustomers   = Call[Query, Customers]{Freight, "customers"}
	GetCustomer     = Call[ID, CustomerFile]{Freight, "customer"}
	SaveCustomer    = Call[NewCustomer, Customer]{Freight, "customer.save"}
	ImportCustomers = Call[Import, ImportPlan]{Freight, "customer.import"}
	UndoImport      = Call[ID, Done]{Freight, "customer.import.undo"}
	ListShipments   = Call[Query, Shipments]{Freight, "shipments"}
	GetShipment     = Call[ID, ShipmentFile]{Freight, "shipment"}
	CreateShipment  = Call[NewShipment, Shipment]{Freight, "shipment.create"}
	GetQuote        = Call[NewShipment, Quote]{Freight, "quote"}
	ReadOrder       = Call[ReadPaper, ReadResult]{Freight, "paper.read"}
	GetCandidates   = Call[ID, Candidates]{Freight, "candidates"}
	AssignDriver    = Call[Assign, Shipment]{Freight, "assign"}
	FindDetour      = Call[ID, Detour]{Freight, "detour"}
	TakeDetour      = Call[Reroute, Shipment]{Freight, "reroute"}
	FreeSlots       = Call[ID, Slots]{Freight, "slots"}
	RebookDrop      = Call[Rebook, Shipment]{Freight, "rebook"}
	SetState        = Call[NewState, Shipment]{Freight, "state"}
	AddNote         = Call[NewNote, Done]{Freight, "note"}
	ShareShipment   = Call[Share, ShareLink]{Freight, "share"}
	StopSharing     = Call[Token, Done]{Freight, "share.stop"}
	TrackShipment   = Call[Token, Track]{Freight, "track"}
	ListPapers      = Call[Query, Papers]{Freight, "papers"}
	GetPaper        = Call[ID, File]{Freight, "paper"}
	AskForPapers    = Call[AskPapers, Done]{Freight, "paper.ask"}
	UploadPaper     = Call[Upload, Paper]{Freight, "paper.upload"}
	ListLoops       = Call[Query, Loops]{Freight, "loops"}
	GetLoop         = Call[ID, LoopFile]{Freight, "loop"}
	OrderLoop       = Call[LoopOrder, LoopFile]{Freight, "loop.order"}
	LoopManifest    = Call[ID, File]{Freight, "loop.manifest"}
)

// CrewStat is what freight knows about one driver: trips, punctuality, and what they do right now.
type CrewStat struct {
	DriverID  string    `json:"driverId"`
	VehicleID string    `json:"vehicleId"`
	Trips     int       `json:"trips"`
	OnTime    float64   `json:"onTime"`
	Km        float64   `json:"km"`
	Today     float64   `json:"today"`
	Week      float64   `json:"week"`
	State     string    `json:"state"`
	Shipment  string    `json:"shipment"`
	Near      string    `json:"near"`
	FreeAt    time.Time `json:"freeAt"`
	Days      []Day     `json:"days"`
}
type CrewStats struct {
	Crew []CrewStat `json:"crew"`
}

var GetCrewStats = Call[Empty, CrewStats]{Freight, "crew"}
