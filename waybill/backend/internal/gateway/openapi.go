package gateway

import (
	"net/http"
	"reflect"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	swaggerFiles "github.com/swaggo/files"
	ginSwagger "github.com/swaggo/gin-swagger"

	"waybill/internal/contract"
)

type object = map[string]any

// spec writes the OpenAPI description from the route table. It cannot be out
// of date, because the routes themselves come from the same table.
func spec() object {
	s := &schemas{all: object{}}
	paths := object{}
	add := func(method, path string, op object) {
		path = "/api" + regexp.MustCompile(`:(\w+)`).ReplaceAllString(path, "{$1}")
		if paths[path] == nil {
			paths[path] = object{}
		}
		paths[path].(object)[strings.ToLower(method)] = op
	}
	fault := object{"description": "What went wrong, in words", "content": object{"application/json": object{"schema": s.of(reflect.TypeFor[contract.Fault]())}}}
	for _, r := range append(slices.Clone(Table), signing...) {
		op := object{"tags": []string{r.Tag}, "summary": r.Text, "responses": object{"200": object{"description": "OK", "content": object{"application/json": object{"schema": s.of(r.Out)}}}, "400": fault, "404": fault}}
		if r.Call != "" {
			op["description"] = "Answered by `" + r.Call + "` over RabbitMQ."
		}
		switch r.Right {
		case Open:
			op["security"] = []any{}
		case Any:
			op["responses"].(object)["401"] = fault
		default:
			op["responses"].(object)["401"], op["responses"].(object)["403"] = fault, fault
		}
		params, inPath := []object{}, map[string]bool{}
		for _, m := range regexp.MustCompile(`:(\w+)`).FindAllStringSubmatch(r.Path, -1) {
			inPath[m[1]] = true
			params = append(params, object{"name": m[1], "in": "path", "required": true, "schema": object{"type": "string"}})
		}
		if r.In != nil && r.In.Kind() == reflect.Struct && r.In.NumField() > 0 {
			if r.Method == http.MethodGet {
				for f := range fields(r.In) {
					if !inPath[f.name] {
						params = append(params, object{"name": f.name, "in": "query", "schema": s.of(f.kind)})
					}
				}
			} else if r.Method != http.MethodDelete {
				op["requestBody"] = object{"content": object{"application/json": object{"schema": s.of(r.In)}}}
			}
		}
		if len(params) > 0 {
			op["parameters"] = params
		}
		add(r.Method, r.Path, op)
	}
	file := func(text string) object {
		return object{"tags": []string{"Documents"}, "summary": text, "requestBody": object{"content": object{"multipart/form-data": object{"schema": object{"type": "object", "properties": object{"file": object{"type": "string", "format": "binary"}, "shipment": object{"type": "string"}, "kind": object{"type": "string"}}}}}}, "responses": object{"200": object{"description": "OK"}, "400": fault}}
	}
	add("POST", "/papers", file("Put a paper on a shipment"))
	add("POST", "/read/order", file("Read a transport order (PDF)"))
	add("POST", "/read/licence", file("Read a driving licence (PDF)"))
	id := []object{{"name": "id", "in": "path", "required": true, "schema": object{"type": "string"}}}
	add("GET", "/papers/:id/file", object{"tags": []string{"Documents"}, "summary": "The file itself", "parameters": id, "responses": object{"200": object{"description": "The file"}, "404": fault}})
	add("GET", "/loops/:id/manifest", object{"tags": []string{"Dispatch"}, "summary": "The list of stops as PDF", "parameters": id, "responses": object{"200": object{"description": "The file"}, "404": fault}})
	add("GET", "/log.csv", object{"tags": []string{"People"}, "summary": "The activity log as a table", "responses": object{"200": object{"description": "CSV"}}})
	add("GET", "/live", object{"tags": []string{"Home"}, "summary": "Every change as it happens (server-sent events)", "responses": object{"200": object{"description": "A stream of events", "content": object{"text/event-stream": object{"schema": s.of(reflect.TypeFor[News]())}}}}})
	return object{
		"openapi": "3.0.3",
		"info":    object{"title": "Waybill", "version": "1.0.0", "description": "Transport for one company: loads, drivers, trucks, problems, and six agents that help. Sign in with POST /api/session, the cookie does the rest."},
		"paths":   paths, "security": []object{{"cookie": []string{}}},
		"components": object{"schemas": s.all, "securitySchemes": object{"cookie": object{"type": "apiKey", "in": "cookie", "name": cookie}}},
	}
}

// signing holds the routes that are written by hand, only for the description.
var signing = []Route{
	{Method: "GET", Path: "/start", Tag: "People", Text: "Is there a company yet?", Out: reflect.TypeFor[contract.StartState]()},
	{Method: "POST", Path: "/start", Tag: "People", Text: "Start a company and its owner", In: reflect.TypeFor[contract.SetUp](), Out: reflect.TypeFor[contract.Me]()},
	{Method: "POST", Path: "/join", Tag: "People", Text: "Accept an invitation", In: reflect.TypeFor[contract.Join](), Out: reflect.TypeFor[contract.Me]()},
	{Method: "POST", Path: "/session", Tag: "People", Text: "Sign in", In: reflect.TypeFor[contract.Login](), Out: reflect.TypeFor[contract.Me]()},
	{Method: "GET", Path: "/session", Right: Any, Tag: "People", Text: "Who am I?", Out: reflect.TypeFor[contract.Me]()},
	{Method: "DELETE", Path: "/session", Tag: "People", Text: "Sign out", Out: reflect.TypeFor[contract.Done]()},
	{Method: "GET", Path: "/badges", Right: Any, Tag: "Home", Text: "The small numbers in the menu", Out: reflect.TypeFor[Badges]()},
	{Method: "GET", Path: "/search", Right: Any, Tag: "Home", Text: "Look everywhere", In: reflect.TypeFor[struct {
		Q string `json:"q"`
	}](), Out: reflect.TypeFor[contract.Hits]()},
	{Method: "GET", Path: "/health", Right: Any, Tag: "People", Text: "Which services answer", Out: reflect.TypeFor[Health]()},
}

type member struct {
	name     string
	kind     reflect.Type
	optional bool
}

// fields walks over the parts of a struct that people can see.
func fields(t reflect.Type) func(func(member) bool) {
	return func(yield func(member) bool) {
		for i := range t.NumField() {
			f := t.Field(i)
			name, rest, _ := strings.Cut(f.Tag.Get("json"), ",")
			if name == "" || name == "-" || f.Tag.Get("ts") == "-" {
				continue
			}
			if !yield(member{name, f.Type, strings.Contains(rest, "omitempty")}) {
				return
			}
		}
	}
}

type schemas struct{ all object }

func (s *schemas) of(t reflect.Type) object {
	switch {
	case t == reflect.TypeFor[time.Time]():
		return object{"type": "string", "format": "date-time"}
	case t == reflect.TypeFor[[]byte]():
		return object{"type": "string", "format": "byte"}
	}
	switch t.Kind() {
	case reflect.Pointer:
		in := s.of(t.Elem())
		if in["$ref"] != nil {
			return object{"allOf": []object{in}, "nullable": true}
		}
		in["nullable"] = true
		return in
	case reflect.Slice:
		return object{"type": "array", "items": s.of(t.Elem())}
	case reflect.Map:
		return object{"type": "object", "additionalProperties": s.of(t.Elem())}
	case reflect.String:
		return object{"type": "string"}
	case reflect.Bool:
		return object{"type": "boolean"}
	case reflect.Int, reflect.Int64:
		return object{"type": "integer"}
	case reflect.Float64:
		return object{"type": "number"}
	}
	if t.Name() == "" || t.NumField() == 0 {
		return object{"type": "object"}
	}
	ref := object{"$ref": "#/components/schemas/" + t.Name()}
	if s.all[t.Name()] == nil {
		props, need := object{}, []string{}
		s.all[t.Name()] = object{}
		for f := range fields(t) {
			props[f.name] = s.of(f.kind)
			if !f.optional {
				need = append(need, f.name)
			}
		}
		s.all[t.Name()] = object{"type": "object", "properties": props, "required": need}
	}
	return ref
}

// Types writes the same shapes as TypeScript, for the web app.
func Types() string {
	names, texts := []string{}, map[string]string{}
	var of func(t reflect.Type) string
	of = func(t reflect.Type) string {
		switch {
		case t == reflect.TypeFor[time.Time](), t == reflect.TypeFor[[]byte]():
			return "string"
		}
		switch t.Kind() {
		case reflect.Pointer:
			return of(t.Elem()) + " | null"
		case reflect.Slice:
			in := of(t.Elem())
			if strings.Contains(in, " ") {
				in = "(" + in + ")"
			}
			return in + "[]"
		case reflect.Map:
			return "Record<string, " + of(t.Elem()) + ">"
		case reflect.String:
			return "string"
		case reflect.Bool:
			return "boolean"
		case reflect.Int, reflect.Int64, reflect.Float64:
			return "number"
		}
		if t.NumField() == 0 {
			return "Record<string, never>"
		}
		if t.Name() == "" {
			return "unknown"
		}
		if _, ok := texts[t.Name()]; !ok {
			texts[t.Name()] = ""
			b := strings.Builder{}
			b.WriteString("export type " + t.Name() + " = {\n")
			for f := range fields(t) {
				mark := ""
				if f.optional {
					mark = "?"
				}
				b.WriteString("  " + f.name + mark + ": " + of(f.kind) + ";\n")
			}
			b.WriteString("};\n")
			texts[t.Name()] = b.String()
			names = append(names, t.Name())
		}
		return t.Name()
	}
	for _, r := range append(slices.Clone(Table), signing...) {
		if r.In != nil {
			of(r.In)
		}
		of(r.Out)
	}
	for _, t := range []reflect.Type{reflect.TypeFor[News](), reflect.TypeFor[contract.Fault](), reflect.TypeFor[contract.ReadResult]()} {
		of(t)
	}
	slices.Sort(names)
	out := strings.Builder{}
	out.WriteString("// Written by \"go run ./cmd/types\" from the Go contract. Do not edit.\n\n")
	for _, n := range names {
		out.WriteString(texts[n] + "\n")
	}
	return strings.TrimRight(out.String(), "\n") + "\n"
}

func docs(api *gin.RouterGroup) {
	text := spec()
	api.GET("/openapi.json", func(g *gin.Context) { g.JSON(http.StatusOK, text) })
	page := ginSwagger.WrapHandler(swaggerFiles.Handler, ginSwagger.URL("/api/openapi.json"), ginSwagger.DefaultModelsExpandDepth(0), ginSwagger.PersistAuthorization(true))
	api.GET("/docs/*any", func(g *gin.Context) {
		if g.Param("any") == "/" || g.Param("any") == "" {
			g.Redirect(http.StatusFound, "/api/docs/index.html")
			return
		}
		page(g)
	})
}
