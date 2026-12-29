package whole

import (
	"bufio"
	"bytes"
	"encoding/json"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"waybill/internal/contract"
	"waybill/internal/gateway"
)

type browser struct {
	t    *testing.T
	base string
	c    *http.Client
}

func (b browser) do(method, path string, in, out any, more ...string) int {
	b.t.Helper()
	var body io.Reader
	if in != nil {
		raw, _ := json.Marshal(in)
		body = bytes.NewReader(raw)
	}
	r, _ := http.NewRequest(method, b.base+path, body)
	for i := 0; i+1 < len(more); i += 2 {
		r.Header.Set(more[i], more[i+1])
	}
	res, err := b.c.Do(r)
	require.NoError(b.t, err)
	defer res.Body.Close()
	raw, _ := io.ReadAll(res.Body)
	if out != nil {
		require.NoError(b.t, json.Unmarshal(raw, out), "%s %s: %s", method, path, raw)
	}
	return res.StatusCode
}

func frontDoor(t *testing.T, door http.Handler) {
	server := httptest.NewServer(door)
	defer server.Close()
	visitor := func(email string) browser {
		jar, _ := cookiejar.New(nil)
		b := browser{t, server.URL, &http.Client{Jar: jar, Timeout: 20 * time.Second}}
		if email != "" {
			var me contract.Me
			require.Equal(t, 200, b.do("POST", "/api/session", contract.Login{Email: email, Password: "waybill-demo"}, &me))
			require.Equal(t, email, me.User.Email)
		}
		return b
	}
	owner, viewer, nobody := visitor("owner@waybill.test"), visitor("viewer@waybill.test"), visitor("")

	// Trucks leave when their pickup time comes, so for a moment there can be none on the road.
	road := func(t *testing.T) contract.Shipments {
		return eventually(t, "a load on the road", func() (contract.Shipments, bool) {
			var list contract.Shipments
			return list, owner.do("GET", "/api/shipments?state=ROAD&size=5", nil, &list) == 200 && len(list.Shipments) > 0
		})
	}

	t.Run("every page of the API answers the owner", func(t *testing.T) {
		list := road(t)
		var open contract.Shipments
		owner.do("GET", "/api/shipments?state=OPEN&size=1", nil, &open)
		require.NotEmpty(t, open.Shipments)
		var cases contract.Exceptions
		owner.do("GET", "/api/exceptions?state=ALL&size=2", nil, &cases)
		var threads contract.Threads
		owner.do("GET", "/api/threads?state=EVERY", nil, &threads)
		var loops contract.Loops
		owner.do("GET", "/api/loops", nil, &loops)
		some := map[string]string{"/shipments/:id": list.Shipments[0].ID, "/shipments/:id/candidates": open.Shipments[0].ID, "/shipments/:id/detour": list.Shipments[0].ID, "/shipments/:id/slots": list.Shipments[0].ID, "/loops/:id": loops.Loops[0].ID, "/customers/:id": list.Shipments[0].CustomerID,
			"/drivers/:id": list.Shipments[0].DriverID, "/vehicles/:id": list.Shipments[0].VehicleID, "/vin/:vin": "YV2RT40A5KB890123", "/exceptions/:id": cases.Exceptions[0].ID, "/threads/:id": threads.Threads[0].ID, "/agents/:id": "ROUTE"}
		for _, r := range gateway.Table {
			if r.Method != "GET" || r.Right == gateway.Open {
				continue
			}
			path := r.Path
			if id := some[path]; id != "" {
				path = path[:strings.Index(path, ":")] + id + strings.TrimLeft(path[strings.Index(path, ":")+1:], "abcdefghijklmnopqrstuvwxyz")
			}
			require.NotContains(t, path, ":", "tell this test what to put into %s", r.Path)
			var out map[string]any
			at := time.Now()
			assert.Equal(t, 200, owner.do("GET", "/api"+path, nil, &out), path)
			assert.Less(t, time.Since(at), 1500*time.Millisecond, path)
			assert.Equal(t, 401, nobody.do("GET", "/api"+path, nil, nil), path)
			nulls(t, r.Path, out)
		}
	})

	t.Run("a viewer looks but does not touch", func(t *testing.T) {
		for _, r := range gateway.Table {
			if r.Method == "GET" || r.Right == gateway.Any {
				continue
			}
			path := strings.NewReplacer(":id", "x", ":key", "x", ":token", "x").Replace(r.Path)
			assert.Equal(t, 403, viewer.do(r.Method, "/api"+path, map[string]string{}, nil), "%s %s", r.Method, path)
			assert.Equal(t, 401, nobody.do(r.Method, "/api"+path, map[string]string{}, nil), "%s %s", r.Method, path)
		}
	})

	t.Run("another website cannot use the cookie", func(t *testing.T) {
		assert.Equal(t, 403, owner.do("POST", "/api/agents/pause", contract.Switch{On: true}, nil, "Sec-Fetch-Site", "cross-site"))
		assert.Equal(t, 403, owner.do("POST", "/api/agents/pause", contract.Switch{On: true}, nil, "Origin", "https://evil.example"))
		assert.Equal(t, 200, owner.do("POST", "/api/agents/pause", contract.Switch{On: false}, nil, "Origin", server.URL))
	})

	t.Run("a tracking link shows the load and nothing private", func(t *testing.T) {
		list := road(t)
		var link contract.ShareLink
		require.Equal(t, 200, owner.do("POST", "/api/shipments/"+list.Shipments[0].ID+"/links", contract.Share{Hours: 24}, &link))
		var seen map[string]any
		require.Equal(t, 200, nobody.do("GET", "/api/track/"+link.Token, nil, &seen))
		raw, _ := json.Marshal(seen)
		for _, secret := range []string{"rate", "cost", "phone", "email", "vehicleId"} {
			assert.NotContains(t, string(raw), `"`+secret+`"`)
		}
		require.Equal(t, 200, owner.do("DELETE", "/api/links/"+link.Token, nil, nil))
		assert.Equal(t, 404, nobody.do("GET", "/api/track/"+link.Token, nil, nil))
	})

	t.Run("changes arrive in the browser", func(t *testing.T) {
		r, _ := http.NewRequest("GET", server.URL+"/api/live", nil)
		res, err := (&http.Client{Jar: owner.c.Jar}).Do(r)
		require.NoError(t, err)
		defer res.Body.Close()
		got := make(chan gateway.News, 50)
		go func() {
			for s := bufio.NewScanner(res.Body); s.Scan(); {
				if text, ok := strings.CutPrefix(s.Text(), "data: "); ok {
					var n gateway.News
					_ = json.Unmarshal([]byte(text), &n)
					got <- n
				}
			}
		}()
		var c contract.Exception
		require.Equal(t, 200, owner.do("POST", "/api/exceptions", contract.NewException{Kind: "OTHER", Severity: "LOW", Title: "The gate code changed"}, &c))
		end := time.After(10 * time.Second)
		for {
			select {
			case n := <-got:
				if n.ID == c.ID {
					assert.Contains(t, n.Text, "gate code")
					return
				}
			case <-end:
				t.Fatal("the browser heard nothing")
			}
		}
	})

	t.Run("a PDF order fills the form", func(t *testing.T) {
		r, _ := http.NewRequest("GET", server.URL+"/api/papers/sample-order/file", nil)
		res, err := owner.c.Do(r)
		require.NoError(t, err)
		pdf, _ := io.ReadAll(res.Body)
		res.Body.Close()
		require.Equal(t, 200, res.StatusCode, string(pdf[:min(len(pdf), 200)]))
		require.True(t, bytes.HasPrefix(pdf, []byte("%PDF")))
		var body bytes.Buffer
		w := multipart.NewWriter(&body)
		part, _ := w.CreateFormFile("file", "order.pdf")
		_, _ = part.Write(pdf)
		w.Close()
		r, _ = http.NewRequest("POST", server.URL+"/api/read/order", &body)
		r.Header.Set("Content-Type", w.FormDataContentType())
		res, err = owner.c.Do(r)
		require.NoError(t, err)
		defer res.Body.Close()
		var out contract.ReadResult
		require.NoError(t, json.NewDecoder(res.Body).Decode(&out))
		assert.Empty(t, out.Problem)
		assert.GreaterOrEqual(t, len(out.Fields), 6, "%+v", out)
	})

	t.Run("the small things", func(t *testing.T) {
		var b gateway.Badges
		require.Equal(t, 200, owner.do("GET", "/api/badges", nil, &b))
		assert.Positive(t, b.Watching)
		var h contract.Hits
		require.Equal(t, 200, owner.do("GET", "/api/search?q=Casa", nil, &h))
		assert.NotEmpty(t, h.Hits)
		var up gateway.Health
		require.Equal(t, 200, owner.do("GET", "/api/health", nil, &up))
		for _, s := range up.Services {
			assert.True(t, s.Up, s.Name)
		}
		var spec struct {
			Paths map[string]any `json:"paths"`
		}
		require.Equal(t, 200, nobody.do("GET", "/api/openapi.json", nil, &spec))
		assert.Greater(t, len(spec.Paths), 60)
		assert.Equal(t, 200, nobody.do("GET", "/api/docs/", nil, nil))
		assert.Equal(t, 200, nobody.do("GET", "/healthz", nil, nil))
		assert.Equal(t, 200, nobody.do("GET", "/metrics", nil, nil))
		assert.Equal(t, 200, owner.do("GET", "/api/log.csv", nil, nil))
		assert.Equal(t, 404, owner.do("GET", "/api/nothing", nil, nil))
		require.Equal(t, 200, owner.do("DELETE", "/api/session", nil, nil))
		assert.Equal(t, 401, owner.do("GET", "/api/session", nil, nil))
	})
}

// nulls: a list in an answer is never null, so the web app can always loop over it.
// Only times and the few optional parts may be empty.
func nulls(t *testing.T, path string, v any) {
	may := map[string]bool{"until": true, "eta": true, "nowEta": true, "leftAt": true, "doneAt": true, "decide": true, "lastAt": true, "expiresAt": true, "decidedAt": true, "resolvedAt": true, "seenAt": true, "draft": true, "vehicle": true}
	switch x := v.(type) {
	case map[string]any:
		for k, in := range x {
			if in == nil && !may[k] {
				t.Errorf("%s: %q is null", path, k)
			}
			nulls(t, path, in)
		}
	case []any:
		for i, in := range x {
			if i < 3 {
				nulls(t, path, in)
			}
		}
	}
}
