// Package paper reads documents: transport orders and licences as PDF, and
// customer lists as CSV. It looks for words and patterns, in English and in
// French. What it is not sure about, it says so.
package paper

import (
	"bytes"
	"encoding/csv"
	"errors"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode"

	"github.com/ledongthuc/pdf"
	"golang.org/x/text/runes"
	"golang.org/x/text/transform"
	"golang.org/x/text/unicode/norm"
)

type Field struct {
	Name, Value string
	Sure        bool
}

var ErrNoText = errors.New("this PDF has no text in it, only a picture")

// Text takes the lines out of a PDF, top to bottom.
func Text(data []byte) (text string, err error) {
	defer func() { // the PDF library panics on some broken files
		if recover() != nil {
			text, err = "", errors.New("this file is damaged")
		}
	}()
	r, err := pdf.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return "", err
	}
	var b strings.Builder
	for i := 1; i <= min(r.NumPage(), 5); i++ {
		p := r.Page(i)
		if p.V.IsNull() {
			continue
		}
		letters := p.Content().Text
		slices.SortStableFunc(letters, func(a, b pdf.Text) int {
			if d := b.Y - a.Y; d > 2 || d < -2 {
				if d > 0 {
					return 1
				}
				return -1
			}
			if a.X < b.X {
				return -1
			}
			return 1
		})
		y, end := 1e9, 0.0
		for _, t := range letters {
			switch {
			case y-t.Y > 2:
				b.WriteString("\n")
			case t.X-end > t.FontSize*1.5:
				b.WriteString("   ") // a new column
			case t.X-end > t.FontSize*0.18:
				b.WriteString(" ")
			}
			b.WriteString(t.S)
			y, end = t.Y, t.X+t.W
		}
		b.WriteString("\n")
	}
	if strings.TrimSpace(b.String()) == "" {
		return "", ErrNoText
	}
	return b.String(), nil
}

// Plain makes words easy to compare: small letters, no accents, no signs.
func Plain(s string) string {
	s, _, _ = transform.String(transform.Chain(norm.NFD, runes.Remove(runes.In(unicode.Mn)), norm.NFC), s)
	var b strings.Builder
	for _, r := range strings.ToLower(s) {
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			b.WriteRune(r)
		} else if b.Len() > 0 && !strings.HasSuffix(b.String(), " ") {
			b.WriteByte(' ')
		}
	}
	return strings.TrimSpace(b.String())
}

// after finds the text that follows one of the labels on a line.
func after(text string, labels ...string) string {
	for _, l := range labels {
		re := regexp.MustCompile(`(?im)(?:^|\s{2,})` + l + `[ \t]*[:.]?[ \t]+([^\n]+)`)
		if m := re.FindStringSubmatch(text); m != nil {
			v, _, _ := strings.Cut(strings.TrimSpace(m[1]), "   ")
			return strings.TrimSpace(v)
		}
	}
	return ""
}

var (
	number = regexp.MustCompile(`-?\d[\d\s.,]*`)
	date   = regexp.MustCompile(`(\d{4})-(\d{2})-(\d{2})|(\d{1,2})[/.](\d{1,2})[/.](\d{4})`)
	clock  = regexp.MustCompile(`(\d{1,2})[:h](\d{2})`)
)

func Number(s string) (float64, bool) {
	m := strings.TrimSpace(number.FindString(s))
	m = strings.NewReplacer(" ", "", "\u00a0", "", "\u202f", "").Replace(m)
	m = strings.TrimRight(m, ".,")
	if i := strings.LastIndexAny(m, ".,"); i >= 0 {
		if len(m)-i-1 == 3 { // 21,300 is a thousand, 21,3 is not
			m = strings.NewReplacer(",", "", ".", "").Replace(m)
		} else {
			m = strings.NewReplacer(",", "", ".", "").Replace(m[:i]) + "." + m[i+1:]
		}
	}
	n, err := strconv.ParseFloat(m, 64)
	return n, err == nil
}

func Date(s string) string {
	m := date.FindStringSubmatch(s)
	if m == nil {
		return ""
	}
	y, mo, d := m[1], m[2], m[3]
	if y == "" {
		y, mo, d = m[6], pad(m[5]), pad(m[4]) // day first, as in Morocco
	}
	if _, err := time.Parse("2006-01-02", y+"-"+mo+"-"+d); err != nil {
		return ""
	}
	return y + "-" + mo + "-" + d
}

func pad(s string) string {
	if len(s) == 1 {
		return "0" + s
	}
	return s
}

func clocks(s string) []string {
	var out []string
	for _, m := range clock.FindAllStringSubmatch(s, 2) {
		out = append(out, pad(m[1])+":"+m[2])
	}
	return out
}

// Order reads a transport order. Names are matched against the customers and
// sites we know: known maps the plain name to its id.
func Order(text string, customers, sites map[string]string) []Field {
	var out []Field
	add := func(name, value string, sure bool) {
		if value != "" {
			out = append(out, Field{name, value, sure})
		}
	}
	add("po", after(text, `order (?:no|number|n)`, `po`, `reference`, `commande n.?`, `r.f.rence`), true)
	if v := after(text, `customer`, `client`, `shipper`, `donneur d.ordre`); v != "" {
		id, sure := Closest(v, customers)
		add("customerId", id, sure)
	}
	place := func(field string, labels ...string) {
		if v := after(text, labels...); v != "" {
			id, sure := Closest(v, sites)
			add(field, id, sure)
		}
	}
	place("fromSite", `pickup at`, `load at`, `chargement`, `enl.vement`)
	place("toSite", `deliver to`, `delivery at`, `livraison`, `destinataire`)
	window := func(day, from, to string, labels ...string) {
		if v := after(text, labels...); v != "" {
			add(day, Date(v), true)
			if c := clocks(date.ReplaceAllString(v, "")); len(c) > 0 {
				add(from, c[0], true)
				if len(c) > 1 {
					add(to, c[1], true)
				}
			}
		}
	}
	window("day", "pickupFrom", "pickupTo", `pickup time`, `pickup window`, `date de chargement`)
	window("dropDay", "dropFrom", "dropTo", `delivery time`, `delivery window`, `date de livraison`)
	add("goods", after(text, `goods`, `commodity`, `marchandise`), true)
	amount := func(field string, labels ...string) {
		if n, ok := Number(after(text, labels...)); ok {
			add(field, strconv.FormatFloat(n, 'f', -1, 64), true)
		}
	}
	amount("pallets", `pallets`, `palettes`)
	amount("kg", `weight`, `poids`)
	if v := after(text, `temperature`, `temp.rature`); v != "" {
		if n, ok := Number(v); ok {
			add("cold", "true", true)
			add("tempSet", strconv.FormatFloat(n, 'f', -1, 64), true)
		}
	}
	amount("rate", `price`, `rate`, `prix`, `tarif`)
	add("instructions", after(text, `instructions`, `remarks`, `consignes`), true)
	return out
}

// Licence reads a driving licence and a medical certificate.
func Licence(text string) []Field {
	var out []Field
	add := func(name, value string) {
		if value != "" {
			out = append(out, Field{name, value, true})
		}
	}
	add("name", after(text, `full name`, `name`, `nom et pr.nom`, `nom`))
	add("licence", after(text, `licen[cs]e (?:no|number)`, `permis n.?`))
	add("licenceUntil", Date(after(text, `valid until`, `licen[cs]e until`, `valable jusqu.au`)))
	add("medicalUntil", Date(after(text, `medical (?:certificate )?until`, `visite m.dicale`)))
	add("phone", after(text, `phone`, `t.l.phone`))
	add("email", after(text, `e-?mail`))
	add("home", after(text, `town`, `city`, `ville`))
	return out
}

// Closest finds the known name that looks most like the text. It is sure
// when all words of the name are there.
func Closest(s string, known map[string]string) (id string, sure bool) {
	words := strings.Fields(Plain(s))
	best, top := "", 0.0
	names := make([]string, 0, len(known))
	for n := range known {
		names = append(names, n)
	}
	slices.Sort(names)
	for _, n := range names {
		parts, hits := strings.Fields(Plain(n)), 0
		for _, p := range parts {
			if slices.Contains(words, p) {
				hits++
			}
		}
		if score := float64(hits) / float64(len(parts)) * (1 + float64(len(parts))/50); score > top {
			best, top = known[n], score
		}
	}
	if top < 0.5 {
		return "", false
	}
	return best, top >= 1
}

// ---- Customer lists ----

// Column says which of our fields a column of the file belongs to.
type Column struct {
	Name, Field, Example string
	Sure                 int
}

var words = []struct {
	field string
	names []string
}{
	{"name", []string{"name", "company", "customer", "client", "account", "societe", "raison sociale", "nom", "company name", "customer name", "nom du client"}},
	{"city", []string{"city", "town", "ville", "location"}},
	{"industry", []string{"industry", "sector", "secteur", "activity", "activite", "branch"}},
	{"contact", []string{"contact", "contact name", "contact person", "interlocuteur", "personne de contact"}},
	{"job", []string{"job", "title", "role", "fonction", "poste", "job title"}},
	{"email", []string{"email", "e mail", "mail", "courriel", "contact email", "adresse email"}},
	{"phone", []string{"phone", "telephone", "tel", "mobile", "gsm", "phone number"}},
	{"address", []string{"address", "street", "adresse", "rue"}},
	{"terms", []string{"terms", "payment terms", "payment days", "delai de paiement", "net days", "echeance"}},
	{"website", []string{"website", "web", "site web", "url", "site"}},
	{"note", []string{"note", "notes", "comment", "remarks", "remarque", "commentaire"}},
}

var mail = regexp.MustCompile(`^[^@\s]+@[^@\s]+\.[^@\s]+$`)

// Mail says whether something looks like an email address.
func Mail(s string) bool { return mail.MatchString(strings.TrimSpace(s)) }

// Table reads a CSV file, whatever sign it uses between the columns.
func Table(text string) ([][]string, error) {
	text = strings.TrimPrefix(text, "\ufeff")
	first, _, _ := strings.Cut(text, "\n")
	r := csv.NewReader(strings.NewReader(text))
	r.FieldsPerRecord, r.TrimLeadingSpace, r.LazyQuotes = -1, true, true
	for _, sep := range []rune{';', '\t'} {
		if strings.Count(first, string(sep)) > strings.Count(first, string(r.Comma)) {
			r.Comma = sep
		}
	}
	rows, err := r.ReadAll()
	if err != nil {
		return nil, err
	}
	return slices.DeleteFunc(rows, func(row []string) bool { return strings.TrimSpace(strings.Join(row, "")) == "" }), nil
}

// Columns guesses what every column means, from its title and from what is in it.
func Columns(rows [][]string) []Column {
	if len(rows) == 0 {
		return nil
	}
	taken := map[string]int{}
	out := make([]Column, len(rows[0]))
	for i, title := range rows[0] {
		c := Column{Name: strings.TrimSpace(title)}
		mails, filled := 0, 0
		for _, row := range rows[1:] {
			if i < len(row) && strings.TrimSpace(row[i]) != "" {
				filled++
				if c.Example == "" {
					c.Example = strings.TrimSpace(row[i])
				}
				if Mail(row[i]) {
					mails++
				}
			}
		}
		for _, w := range words {
			for _, n := range w.names {
				if s := alike(Plain(title), n); s > c.Sure {
					c.Field, c.Sure = w.field, s
				}
			}
		}
		if filled > 0 && mails*2 > filled && c.Field != "email" {
			c.Field, c.Sure = "email", 90
		}
		if c.Sure < 55 {
			c.Field, c.Sure = "", 0
		}
		if j, ok := taken[c.Field]; ok && c.Field != "" { // two columns for one field: the better one keeps it
			if out[j].Sure >= c.Sure {
				c.Field, c.Sure = "", 0
			} else {
				out[j].Field, out[j].Sure = "", 0
			}
		}
		if c.Field != "" {
			taken[c.Field] = i
		}
		out[i] = c
	}
	return out
}

// alike compares two titles, from 0 to 100, by the pairs of letters they share.
func alike(a, b string) int {
	if a == b {
		return 100
	}
	if a == "" || b == "" {
		return 0
	}
	for _, w := range strings.Fields(a) {
		if w == b && len(b) > 3 {
			return 88
		}
	}
	pairs := func(s string) map[string]int {
		m := map[string]int{}
		for i := 0; i+1 < len(s); i++ {
			m[s[i:i+2]]++
		}
		return m
	}
	x, y, same := pairs(a), pairs(b), 0
	for p, n := range x {
		same += min(n, y[p])
	}
	return 200 * same / max(len(a)+len(b)-2, 1) * 9 / 10
}
