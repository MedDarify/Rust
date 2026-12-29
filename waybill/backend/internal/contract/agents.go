package contract

import "time"

// An agent here is a set of written rules, not a language model. Every
// proposal shows the numbers it was made from.

// Levels, from quiet to independent.
const (
	Observe   = "OBSERVE"
	Recommend = "RECOMMEND"
	Drafting  = "DRAFT"
	Approve   = "APPROVE"
	Auto      = "AUTO"
)

type Agent struct {
	Key      string     `json:"key"`
	Name     string     `json:"name"`
	Job      string     `json:"job"`
	On       bool       `json:"on"`
	Autonomy int        `json:"autonomy"` // share of its work that runs without asking
	Today    int        `json:"today"`
	Waiting  int        `json:"waiting"`
	Accepted float64    `json:"accepted"`
	Minutes  int        `json:"minutes"`
	LastAt   *time.Time `json:"lastAt"`
	Last     string     `json:"last"`
}
type Capability struct {
	Key   string `json:"key"`
	Agent string `json:"agent"`
	Name  string `json:"name"`
	Note  string `json:"note"`
	Level string `json:"level"`
	Most  string `json:"most"` // the highest level it may ever get
	Guard int    `json:"guard"`
	Unit  string `json:"unit"`
	Limit string `json:"limit"` // what the guard means, in words
	Week  int    `json:"week"`
}
type Impact struct {
	Label  string `json:"label"`
	Now    string `json:"now"`
	Next   string `json:"next"`
	Better bool   `json:"better"`
}

// Proposal states: WAITING, APPROVED, AUTO, DISMISSED, GONE (no longer useful), FAILED.
type Proposal struct {
	ID         string     `json:"id"`
	Agent      string     `json:"agent"`
	Capability string     `json:"capability"`
	Title      string     `json:"title"`
	Why        string     `json:"why"`
	Effect     string     `json:"effect"`
	Impact     []Impact   `json:"impact"`
	Shipment   string     `json:"shipment"`
	DriverID   string     `json:"driverId"`
	Exception  string     `json:"exception"`
	Thread     string     `json:"thread"`
	Vehicle    string     `json:"vehicle"`
	Customer   string     `json:"customer"`
	Text       string     `json:"text"`
	Held       string     `json:"held"` // why it was not done without asking
	State      string     `json:"state"`
	Urgent     bool       `json:"urgent"`
	Minutes    int        `json:"minutes"`
	Money      float64    `json:"money"`
	Score      int        `json:"score"`
	CreatedAt  time.Time  `json:"createdAt"`
	ExpiresAt  *time.Time `json:"expiresAt"`
	DecidedAt  *time.Time `json:"decidedAt"`
	DecidedBy  string     `json:"decidedBy"`
	Reason     string     `json:"reason"`
}
type Proposals struct {
	Proposals []Proposal `json:"proposals"`
	Total     int        `json:"total"`
	Tallies   []Tally    `json:"tallies"`
}
type Guardrail struct {
	Key   string `json:"key"`
	Name  string `json:"name"`
	Note  string `json:"note"`
	On    bool   `json:"on"`
	Value int    `json:"value"`
	Unit  string `json:"unit"`
	Fixed bool   `json:"fixed"` // nobody can switch it off
}
type Overview struct {
	Paused     bool        `json:"paused"`
	PausedBy   string      `json:"pausedBy"`
	Agents     []Agent     `json:"agents"`
	Auto       int         `json:"auto"`
	Asked      int         `json:"asked"`
	Waiting    int         `json:"waiting"`
	Minutes    int         `json:"minutes"`
	Accepted   float64     `json:"accepted"`
	Guardrails []Guardrail `json:"guardrails"`
	Alone      []string    `json:"alone"`
	Asks       []string    `json:"asks"`
}
type DayOfWork struct {
	Day       string `json:"day"`
	Auto      int    `json:"auto"`
	Approved  int    `json:"approved"`
	Dismissed int    `json:"dismissed"`
}
type AgentFile struct {
	Agent        Agent        `json:"agent"`
	Capabilities []Capability `json:"capabilities"`
	Waiting      []Proposal   `json:"waiting"`
	Recent       []Proposal   `json:"recent"`
	Days         []DayOfWork  `json:"days"`
}
type Decision struct {
	ID     string `json:"id"`
	Yes    bool   `json:"yes"`
	Reason string `json:"reason"`
	Text   string `json:"text"`
}
type SetLevel struct {
	Key   string `json:"key"`
	Level string `json:"level"`
	Guard int    `json:"guard"`
}
type Trial struct {
	Key   string `json:"key"`
	Level string `json:"level"`
	Guard int    `json:"guard"`
	Days  int    `json:"days"`
}
type TrialCase struct {
	Proposal Proposal `json:"proposal"`
	Would    string   `json:"would"` // RUN or ASK
	Person   string   `json:"person"`
	Agrees   bool     `json:"agrees"`
}
type TrialResult struct {
	Days    int         `json:"days"`
	Cases   int         `json:"cases"`
	Run     int         `json:"run"`
	Ask     int         `json:"ask"`
	Agrees  int         `json:"agrees"`
	Against int         `json:"against"`
	Minutes int         `json:"minutes"`
	Differ  []TrialCase `json:"differ"`
	Advice  string      `json:"advice"`
}
type Switch struct {
	Key string `json:"key"`
	On  bool   `json:"on"`
}
type Brief struct {
	At     time.Time  `json:"at"`
	Text   string     `json:"text"`
	Points []Fact     `json:"points"`
	Asks   []Proposal `json:"asks"`
	Auto   []Proposal `json:"auto"`
}

var (
	GetOverview   = Call[Empty, Overview]{Agents, "overview"}
	GetAgent      = Call[ID, AgentFile]{Agents, "agent"}
	ListProposals = Call[Query, Proposals]{Agents, "proposals"}
	Decide        = Call[Decision, Proposal]{Agents, "decide"}
	ChangeLevel   = Call[SetLevel, Capability]{Agents, "level"}
	TryLevel      = Call[Trial, TrialResult]{Agents, "try"}
	SwitchAgent   = Call[Switch, Overview]{Agents, "switch"}
	PauseAgents   = Call[Switch, Overview]{Agents, "pause"}
	SaveGuardrail = Call[Guardrail, Guardrail]{Agents, "guardrail"}
	GetBrief      = Call[Empty, Brief]{Agents, "brief"}
)
