package freight

import (
	"database/sql/driver"
	"encoding/json"
	"strings"

	"gorm.io/gorm/clause"
)

type gormExpr = clause.Expr

func jsonExpr(v any) clause.Expr {
	raw, _ := json.Marshal(v)
	if string(raw) == "null" {
		raw = []byte("[]")
	}
	return clause.Expr{SQL: "?::jsonb", Vars: []any{string(raw)}}
}

// textArray is a list of words for PostgreSQL: = ANY(?)
type textArray []string

func (a textArray) Value() (driver.Value, error) {
	parts := make([]string, len(a))
	for i, s := range a {
		parts[i] = `"` + strings.NewReplacer(`\`, `\\`, `"`, `\"`).Replace(s) + `"`
	}
	return "{" + strings.Join(parts, ",") + "}", nil
}
