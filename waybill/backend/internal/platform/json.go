package platform

import (
	"context"
	"database/sql/driver"
	"encoding/json"
	"fmt"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// JSON keeps a value in one jsonb column.
type JSON[T any] struct{ V T }

func Of[T any](v T) JSON[T] { return JSON[T]{V: v} }

func (j *JSON[T]) Scan(v any) error {
	switch x := v.(type) {
	case nil:
		return nil
	case []byte:
		return json.Unmarshal(x, &j.V)
	case string:
		return json.Unmarshal([]byte(x), &j.V)
	}
	return fmt.Errorf("cannot read JSON from %T", v)
}
func (j JSON[T]) Value() (driver.Value, error) { b, err := json.Marshal(j.V); return string(b), err }
func (j JSON[T]) GormDataType() string         { return "jsonb" }
func (j JSON[T]) GormValue(context.Context, *gorm.DB) clause.Expr {
	b, _ := json.Marshal(j.V)
	return clause.Expr{SQL: "?::jsonb", Vars: []any{string(b)}}
}
