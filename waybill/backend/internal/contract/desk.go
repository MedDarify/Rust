package contract

import "time"

// Exception states: OPEN, WORKING, WAITING, RESOLVED.
type Exception struct {
	ID         string     `json:"id"`
	Kind       string     `json:"kind"` // LATE, COLD, PAPER, DAMAGE, BREAKDOWN, REFUSED, OTHER
	Title      string     `json:"title"`
	Summary    string     `json:"summary"`
	Severity   string     `json:"severity"` // LOW, MEDIUM, HIGH, CRITICAL
	State      string     `json:"state"`
	Shipment   string     `json:"shipment"`
	CustomerID string     `json:"customerId"`
	Customer   string     `json:"customer"`
	DriverID   string     `json:"driverId"`
	Driver     string     `json:"driver"`
	Vehicle    string     `json:"vehicle"`
	Owner      string     `json:"owner"`
	Impact     float64    `json:"impact"`
	Facts      []Fact     `json:"facts"`
	OpenedAt   time.Time  `json:"openedAt"`
	OpenedBy   string     `json:"openedBy"`
	Agent      bool       `json:"agent"`
	DueAt      time.Time  `json:"dueAt"`
	ResolvedAt *time.Time `json:"resolvedAt"`
	Outcome    string     `json:"outcome"`
	Cause      string     `json:"cause"`
}
type Exceptions struct {
	Exceptions []Exception `json:"exceptions"`
	Total      int         `json:"total"`
	Tallies    []Tally     `json:"tallies"`
	Open       int         `json:"open"`
	Critical   int         `json:"critical"`
	Impact     float64     `json:"impact"`
	AvgMinutes int         `json:"avgMinutes"`
	AvgBefore  int         `json:"avgBefore"`
	ByAgents   int         `json:"byAgents"`
	Resolved   int         `json:"resolved"`
}
type Draft struct {
	Thread string `json:"thread"`
	To     string `json:"to"`
	Driver bool   `json:"driver"` // it is for the driver, not for the customer
	Tone   string `json:"tone"`   // PLAIN, WARM, SHORT
	Text   string `json:"text"`
	Why    string `json:"why"`
	// The template the text came from, and whether an agent may send it without a person.
	Template string `json:"template"`
	Auto     bool   `json:"auto"`
}
type ExceptionFile struct {
	Exception Exception   `json:"exception"`
	History   []Happening `json:"history"`
	Draft     Draft       `json:"draft"`
	Pattern   string      `json:"pattern"`
	Similar   []Exception `json:"similar"`
}
type NewException struct {
	Kind     string   `json:"kind"`
	Severity string   `json:"severity"`
	Shipment string   `json:"shipment"`
	Title    string   `json:"title"`
	Summary  string   `json:"summary"`
	Also     []string `json:"also"` // TELL_CUSTOMER, ASK_DRIVER, WATCH
}
type ExceptionChange struct {
	ID    string `json:"id"`
	State string `json:"state"`
	Owner string `json:"owner"`
	Note  string `json:"note"`
}
type Resolve struct {
	ID      string `json:"id"`
	Outcome string `json:"outcome"`
	Cause   string `json:"cause"`
	Note    string `json:"note"`
	Tell    bool   `json:"tell"`
}

// Rule turns an event into an exception, a message, or both.
type Rule struct {
	ID      string     `json:"id"`
	Name    string     `json:"name"`
	When    string     `json:"when"` // LATE, COLD, PAPER, WEAR, STOPPED
	Over    int        `json:"over"`
	Unit    string     `json:"unit"`
	Actions []string   `json:"actions"` // OPEN, TELL_CUSTOMER, ASK_DRIVER, CRITICAL
	Level   string     `json:"level"`   // ASK, DRAFT, AUTO
	On      bool       `json:"on"`
	Runs    int        `json:"runs"`
	LastAt  *time.Time `json:"lastAt"`
}
type Rules struct {
	Rules []Rule `json:"rules"`
}

// ---- Inbox ----

type Thread struct {
	ID         string    `json:"id"`
	Subject    string    `json:"subject"`
	Kind       string    `json:"kind"` // CUSTOMER or DRIVER
	Name       string    `json:"name"`
	Company    string    `json:"company"`
	CustomerID string    `json:"customerId"`
	DriverID   string    `json:"driverId"`
	Shipment   string    `json:"shipment"`
	Color      string    `json:"color"`
	Unread     bool      `json:"unread"`
	Waiting    bool      `json:"waiting"` // they wrote last
	State      string    `json:"state"`   // OPEN, DONE
	Topic      string    `json:"topic"`   // ETA, PAPER, LOAD, COMPLAINT, OTHER
	Last       string    `json:"last"`
	LastAt     time.Time `json:"lastAt"`
}
type Threads struct {
	Threads []Thread `json:"threads"`
	Total   int      `json:"total"`
	Unread  int      `json:"unread"`
	Tallies []Tally  `json:"tallies"`
}
type Message struct {
	ID    string    `json:"id"`
	At    time.Time `json:"at"`
	Out   bool      `json:"out"`
	Who   string    `json:"who"`
	Text  string    `json:"text"`
	Agent bool      `json:"agent"`
	Read  bool      `json:"read"`
}
type ThreadFile struct {
	Thread   Thread    `json:"thread"`
	Messages []Message `json:"messages"`
	Draft    *Draft    `json:"draft"`
	Replies  []string  `json:"replies"`
	Summary  []string  `json:"summary"`
}
type NewMessage struct {
	Thread     string `json:"thread"`
	Kind       string `json:"kind"`
	CustomerID string `json:"customerId"`
	DriverID   string `json:"driverId"`
	Name       string `json:"name"`
	Company    string `json:"company"`
	Shipment   string `json:"shipment"`
	Subject    string `json:"subject"`
	Text       string `json:"text"`
	Drafted    bool   `json:"drafted"`
	Template   string `json:"template"`
}
type ThreadChange struct {
	ID    string `json:"id"`
	State string `json:"state"`
}
type AskDraft struct {
	Thread   string `json:"thread"`
	Shipment string `json:"shipment"`
	Tone     string `json:"tone"`
	Topic    string `json:"topic"`
	Driver   bool   `json:"driver"`
}
type Template struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Topic string `json:"topic"`
	Text  string `json:"text"`
	Auto  bool   `json:"auto"`
	Uses  int    `json:"uses"`
}
type Templates struct {
	Templates []Template `json:"templates"`
	Fields    []string   `json:"fields"`
}

var (
	ListExceptions  = Call[Query, Exceptions]{Desk, "exceptions"}
	GetException    = Call[ID, ExceptionFile]{Desk, "exception"}
	OpenException   = Call[NewException, Exception]{Desk, "exception.open"}
	ChangeException = Call[ExceptionChange, Exception]{Desk, "exception.change"}
	ResolveCase     = Call[Resolve, Exception]{Desk, "exception.resolve"}
	ListRules       = Call[Empty, Rules]{Desk, "rules"}
	SaveRule        = Call[Rule, Rule]{Desk, "rule.save"}
	DropRule        = Call[ID, Done]{Desk, "rule.drop"}
	ListThreads     = Call[Query, Threads]{Desk, "threads"}
	GetThread       = Call[ID, ThreadFile]{Desk, "thread"}
	SendMessage     = Call[NewMessage, Thread]{Desk, "message.send"}
	ChangeThread    = Call[ThreadChange, Thread]{Desk, "thread.change"}
	WriteDraft      = Call[AskDraft, Draft]{Desk, "draft"}
	ListTemplates   = Call[Empty, Templates]{Desk, "templates"}
	SaveTemplate    = Call[Template, Template]{Desk, "template.save"}
	DropTemplate    = Call[ID, Done]{Desk, "template.drop"}
)
