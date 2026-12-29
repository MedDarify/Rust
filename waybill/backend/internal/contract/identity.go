package contract

import "time"

type Company struct {
	Name     string `json:"name"`
	City     string `json:"city"`
	Timezone string `json:"timezone"`
}
type Person struct {
	ID     string     `json:"id"`
	Name   string     `json:"name"`
	Email  string     `json:"email"`
	Role   string     `json:"role"`
	Active bool       `json:"active"`
	SeenAt *time.Time `json:"seenAt"`
}
type StartState struct {
	Ready  bool `json:"ready"`
	Sample bool `json:"sample"`
}
type SetUp struct {
	Company  string `json:"company"`
	City     string `json:"city"`
	Name     string `json:"name"`
	Email    string `json:"email"`
	Password string `json:"password"`
}
type Login struct {
	Email    string `json:"email"`
	Password string `json:"password"`
	From     string `json:"from" ts:"-"`
}
type Token struct {
	Token string `json:"token"`
}
type Session struct {
	Token   string  `json:"token"`
	User    Person  `json:"user"`
	Company Company `json:"company"`
}
type Me struct {
	User    Person   `json:"user"`
	Company Company  `json:"company"`
	Can     []string `json:"can"`
	Sample  bool     `json:"sample"`
}
type NewPassword struct {
	Old      string `json:"old"`
	Password string `json:"password"`
}
type NewInvite struct {
	Email string `json:"email"`
	Role  string `json:"role"`
}
type Invite struct {
	ID        string    `json:"id"`
	Email     string    `json:"email"`
	Role      string    `json:"role"`
	ExpiresAt time.Time `json:"expiresAt"`
	Link      string    `json:"link,omitempty"`
}
type Join struct {
	Token    string `json:"token"`
	Name     string `json:"name"`
	Password string `json:"password"`
}
type PersonChange struct {
	ID     string `json:"id"`
	Role   string `json:"role"`
	Active bool   `json:"active"`
}
type People struct {
	People  []Person `json:"people"`
	Invites []Invite `json:"invites"`
}
type LogEntry struct {
	ID     string    `json:"id"`
	At     time.Time `json:"at"`
	Who    string    `json:"who"`
	Agent  bool      `json:"agent"`
	Area   string    `json:"area"`
	Text   string    `json:"text"`
	Target string    `json:"target"`
}
type Log struct {
	Entries []LogEntry `json:"entries"`
	Total   int        `json:"total"`
}

var (
	GetStart     = Call[Empty, StartState]{Identity, "start"}
	StartCompany = Call[SetUp, Session]{Identity, "set-up"}
	SignIn       = Call[Login, Session]{Identity, "sign-in"}
	CheckSession = Call[Token, Session]{Identity, "check"}
	SignOut      = Call[Token, Done]{Identity, "sign-out"}
	SetPassword  = Call[NewPassword, Done]{Identity, "password"}
	ListPeople   = Call[Empty, People]{Identity, "people"}
	SendInvite   = Call[NewInvite, Invite]{Identity, "invite"}
	SeeInvite    = Call[Token, Invite]{Identity, "invite.see"}
	JoinCompany  = Call[Join, Session]{Identity, "join"}
	DropInvite   = Call[ID, Done]{Identity, "invite.drop"}
	ChangePerson = Call[PersonChange, Person]{Identity, "person.change"}
	SaveCompany  = Call[Company, Company]{Identity, "company.save"}
	ReadLog      = Call[Query, Log]{Identity, "log"}
)
