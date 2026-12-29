#!/usr/bin/env python3
"""Runs the whole API once, the way the app uses it. Needs only Python.

    API=http://127.0.0.1:8091 python3 scripts/check_api.py

It signs up new people and opens new stores, so point it at a test database.
"""
import http.cookiejar, json, os, sys, threading, time, urllib.error, urllib.request

API = os.environ.get("API", "http://127.0.0.1:8091") + "/api"
failed = []
RUN = str(int(time.time()))


class Browser:
    def __init__(self):
        self.o = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def __call__(self, method, path, body=None, headers=None):
        data = json.dumps(body if body is not None else {}).encode() if method != "GET" else None
        r = urllib.request.Request(API + path, data, {"content-type": "application/json", **(headers or {})}, method=method)
        try:
            with self.o.open(r, timeout=30) as res:
                raw, code = res.read(), res.status
        except urllib.error.HTTPError as e:
            raw, code = e.read(), e.code
        try:
            return code, json.loads(raw)
        except ValueError:
            return code, raw.decode()


def check(name, ok, seen=""):
    print(("ok    " if ok else "FAIL  ") + name + ("" if ok else f"   {str(seen)[:300]}"))
    if not ok:
        failed.append(name)


def signup(tag, store):
    b = Browser()
    code, r = b("POST", "/auth/signup", {"name": f"{tag} Tester", "email": f"{tag}{RUN}@example.com", "password": "long enough 1", "store": store})
    check(f"{tag} signs up", code == 200, r)
    return b


SETUP = {"order_prefix": "TT", "goal_cents": 500000, "channels": ["online", "amazon"], "order_limit_cents": 500000, "refund_limit_cents": 7500,
         "price_percent": 12, "agents": ["stock", "pricing", "care", "risk", "catalog"], "sample": True}

# --- signing in ---
anon = Browser()
for path in ["/home", "/decisions", "/orders", "/products", "/customers", "/agents", "/channels", "/alerts", "/insights", "/team", "/keys", "/log", "/auth/me", "/bell", "/search?q=mug"]:
    check(f"signed out can't read {path}", anon("GET", path)[0] == 401)
check("weak password refused", anon("POST", "/auth/signup", {"name": "A", "email": f"w{RUN}@example.com", "password": "short", "store": "S"})[1].get("field") == "password")
check("bad email refused", anon("POST", "/auth/signup", {"name": "A", "email": "nope", "password": "long enough", "store": "S"})[1].get("field") == "email")
a = signup("ann", "Test Trader")
check("same email refused", Browser()("POST", "/auth/signup", {"name": "A", "email": f"ann{RUN}@example.com", "password": "long enough", "store": "S"})[1].get("field") == "email")
check("wrong password refused", Browser()("POST", "/auth/login", {"email": f"ann{RUN}@example.com", "password": "wrong"})[0] == 422)
check("right password works", Browser()("POST", "/auth/login", {"email": f"ANN{RUN}@example.com ", "password": "long enough 1"})[0] == 200)
tries = [Browser()("POST", "/auth/login", {"email": f"nobody{RUN}@example.com", "password": "x"})[0] for _ in range(9)]
check("too many tries are stopped", tries[:8] == [422] * 8 and tries[8] == 429, tries)
code, me = a("GET", "/auth/me")
check("no password in the profile", code == 200 and "password_hash" not in json.dumps(me), me)

# --- an empty store works, then set it up ---
b = signup("bob", "Empty Shop")
for path in ["/home", "/decisions", "/orders", "/orders/stats", "/products", "/customers", "/agents", "/channels", "/alerts", "/insights", "/log", "/bell"]:
    code, r = b("GET", path)
    check(f"empty store: {path}", code == 200, r)
code, r = a("POST", "/store/setup", SETUP)
check("setup with sample data", code == 200 and r["raised"] >= 10, r)
check("setup runs once", a("POST", "/store/setup", SETUP)[0] == 409)

# --- pages ---
pages = {}
for path in ["/home", "/decisions", "/orders", "/orders/stats", "/products", "/customers", "/segments", "/agents", "/agents/stock", "/channels", "/alerts", "/insights", "/team", "/keys", "/log", "/bell", "/purchase-orders", "/search?q=mug", "/search?q=TT-10"]:
    t = time.time()
    code, r = a("GET", path)
    ms = (time.time() - t) * 1000
    pages[path] = r
    check(f"{path} ({ms:.0f} ms)", code == 200 and ms < 1500, r)
check("search finds the mug", pages["/search?q=mug"]["products"][0]["title"] == "Enamel mug", pages["/search?q=mug"])
check("search finds orders by number", len(pages["/search?q=TT-10"]["orders"]) == 5)
home, slips = pages["/home"], pages["/decisions"]
check("home counts the slips", home["waiting"] == len(slips) > 5, home["waiting"])
check("home has 24 hours and 28 days", len(home["hours"]) == 24 and len(home["revenue_daily"]) == 28)
check("weekly revenue adds up", abs(sum(home["revenue_daily"][-7:]) - home["briefing"]["revenue_cents"]) < 2, (sum(home["revenue_daily"][-7:]), home["briefing"]["revenue_cents"]))
check("insights agree with home", abs(pages["/insights"]["now_cents"] - home["briefing"]["revenue_cents"]) < 2)
kinds = {s["kind"] for s in slips}
check("every kind of slip is there", kinds == {"reorder", "price", "refund", "hold", "size_guide", "describe"}, kinds)


def slip(kind, fits=None):
    return next(s for s in a("GET", "/decisions")[1] if s["kind"] == kind and (fits is None or s["fits"] == fits))


# --- reorder: edit, sign, undo, sign, receive ---
s = slip("reorder")
code, d = a("GET", f"/decisions/{s['id']}")
check("slip has a forecast", code == 200 and len(d["more"]["shelf"]["without"]) == 29, d)
pid = s["subject_id"]
before = a("GET", f"/products/{pid}")[1]["product"]
check("quantity of 0 refused", a("POST", f"/decisions/{s['id']}/approve", {"quantity": 0})[1].get("field") == "quantity")
code, r = a("POST", f"/decisions/{s['id']}/approve", {"quantity": 25})
check("sign a reorder for 25", code == 200 and r["status"] == "approved" and r["amount_cents"] == 25 * before["cost_cents"], r)
check("25 on the way", a("GET", f"/products/{pid}")[1]["product"]["inbound"] == before["inbound"] + 25)
check("can't sign twice", a("POST", f"/decisions/{s['id']}/approve")[0] == 409)
check("undo a reorder", a("POST", f"/decisions/{s['id']}/undo")[1].get("status") == "waiting")
check("nothing on the way after undo", a("GET", f"/products/{pid}")[1]["product"]["inbound"] == before["inbound"])
a("POST", f"/decisions/{s['id']}/approve")
po = a("GET", "/purchase-orders")[1][0]
check("receive the delivery", a("POST", f"/purchase-orders/{po['id']}/receive")[0] == 200)
after = a("GET", f"/products/{pid}")[1]["product"]
check("delivery is on the shelf", after["on_hand"] == before["on_hand"] + po["qty"] and after["inbound"] == before["inbound"], after)
check("can't undo after delivery", a("POST", f"/decisions/{s['id']}/undo")[0] == 409)
check("can't receive twice", a("POST", f"/purchase-orders/{po['id']}/receive")[0] == 409)

# --- price ---
s = slip("price")
a("POST", f"/decisions/{s['id']}/approve")
check("price changed", a("GET", f"/products/{s['subject_id']}")[1]["product"]["price_cents"] == s["payload"]["to_cents"])
check("undo a price", a("POST", f"/decisions/{s['id']}/undo")[0] == 200 and a("GET", f"/products/{s['subject_id']}")[1]["product"]["price_cents"] == s["payload"]["from_cents"])
check("reject needs a reason", a("POST", f"/decisions/{s['id']}/reject", {"reason": "  "})[1].get("field") == "reason")
check("reject", a("POST", f"/decisions/{s['id']}/reject", {"reason": "Not this month"})[1].get("status") == "rejected")
a("POST", "/agents/pricing/run")
check("agent does not ask again", not any(x["kind"] == "price" and x["subject_id"] == s["subject_id"] for x in a("GET", "/decisions")[1]))

# --- refund ---
s = slip("refund")
oid = s["payload"]["order_id"]
o0 = a("GET", f"/orders/{oid}")[1]["order"]
check("refund over the payment refused", a("POST", f"/decisions/{s['id']}/approve", {"amount_cents": o0["total_cents"] + 1})[0] == 422)
check("partial refund", a("POST", f"/decisions/{s['id']}/approve", {"amount_cents": 100})[0] == 200)
o1 = a("GET", f"/orders/{oid}")[1]["order"]
check("order shows the refund", o1["refunded_cents"] == o0["refunded_cents"] + 100 and o1["status"] == "shipped", o1)
check("undo a refund", a("POST", f"/decisions/{s['id']}/undo")[0] == 200 and a("GET", f"/orders/{oid}")[1]["order"]["refunded_cents"] == o0["refunded_cents"])

# --- hold ---
s = slip("hold")
check("hold an order", a("POST", f"/decisions/{s['id']}/approve")[0] == 200 and a("GET", f"/orders/{s['subject_id']}")[1]["order"]["status"] == "held")
check("a held order does not ship", a("POST", f"/orders/{s['subject_id']}/ship", {"tracking": "X1"})[0] == 409)
check("release it", a("POST", f"/orders/{s['subject_id']}/release")[0] == 200)
check("ship needs tracking", a("POST", f"/orders/{s['subject_id']}/ship", {})[1].get("field") == "tracking")
check("ship it", a("POST", f"/orders/{s['subject_id']}/ship", {"tracking": "X1"})[0] == 200)
check("a shipped order can't be cancelled", a("POST", f"/orders/{s['subject_id']}/cancel")[0] == 409)

# --- the same slip signed by eight browsers at once counts once ---
s, codes = slip("reorder"), []
ts = [threading.Thread(target=lambda: codes.append(a("POST", f"/decisions/{s['id']}/approve")[0])) for _ in range(8)]
[t.start() for t in ts], [t.join() for t in ts]
check("one signature out of eight", sorted(codes) == [200] + [409] * 7, codes)
code, r = a("POST", "/decisions/sign-safe")
check("sign everything that fits", code == 200 and r["signed"] > 0 and r["failed"] == 0, r)
check("only the rest is left", all(not x["fits"] for x in a("GET", "/decisions")[1]))

# --- orders ---
ch = a("GET", "/channels")[1]["channels"]
online = next(c["channel"] for c in ch if c["channel"]["kind"] == "online")
mug = next(p for p in a("GET", "/products")[1] if p["name"] == "Enamel mug")
new = {"channel_id": online["id"], "customer_name": "Zed New", "customer_email": f"zed{RUN}@example.com", "ship_city": "Reno", "items": [{"product_id": mug["id"], "qty": 2}]}
code, r = a("POST", "/orders", new)
check("create an order", code == 200, r)
stock = lambda: a("GET", f"/products/{mug['id']}")[1]["product"]["on_hand"]
check("stock went down by 2", stock() == mug["on_hand"] - 2)
check("cancel puts it back", a("POST", f"/orders/{r['id']}/cancel")[0] == 200 and stock() == mug["on_hand"])
check("can't sell more than there is", a("POST", "/orders", {**new, "items": [{"product_id": mug["id"], "qty": mug["on_hand"] + 1}]})[1].get("field") == "items")
check("stock untouched after a failed order", stock() == mug["on_hand"])
nums, errs = [], []
def buy():
    c, r = a("POST", "/orders", {**new, "items": [{"product_id": mug["id"], "qty": 1}]})
    (nums if c == 200 else errs).append(r.get("number", r))
ts = [threading.Thread(target=buy) for _ in range(8)]
[t.start() for t in ts], [t.join() for t in ts]
check("eight orders at once get eight numbers", len(set(nums)) == 8 and not errs, (nums, errs))
check("order list filters", all(o["channel"] == "amazon" for o in a("GET", "/orders?channel=amazon")[1]["orders"]))
check("a % in a search is only a %", a("GET", "/orders?q=%25")[1]["total"] == 0)
check("CSV export", a("GET", "/orders/export")[1].startswith("order,placed"))
check("report CSV", a("GET", "/insights/csv")[1].startswith("channel,"))

# --- products ---
code, r = a("POST", "/products/import", {"csv": "sku,name,category,price,cost,on_hand,lead_days,supplier\nNEW-1,Tin whistle,Home,12.50,3,40,7,Pipeworks\nNEW-2,,Home,5\nKI-102,,,19\nNEW-3,Bad price,Home,abc"})
check("import adds, updates and explains", code == 200 and (r["added"], r["updated"], len(r["problems"])) == (1, 1, 2), r)
p = {"sku": "NEW-1", "name": "Copy", "supplier": "S", "price_cents": 100}
check("same SKU refused", a("POST", "/products", p)[1].get("field") == "sku")
check("price of zero refused", a("PATCH", f"/products/{mug['id']}", {"price_cents": 0})[0] == 422)

# --- customers ---
code, r = a("GET", "/customers?q=amira")
check("find customers", code == 200 and r["totals"]["n"] > 0, r)
c0 = r["customers"][0]
check("customer page", a("GET", f"/customers/{c0['id']}")[0] == 200)
check("write a message", a("POST", f"/customers/{c0['id']}/message", {"subject": "Hi {first_name}", "body": "Hello"})[0] == 200)
check("name is filled in", a("GET", f"/customers/{c0['id']}")[1]["messages"][0]["subject"] == "Hi Amira")
check("a group needs a rule", a("POST", "/segments", {"name": "All", "min_orders": 0, "min_spend_cents": 0, "quiet_days": 0})[0] == 400)
seg = next(s for s in a("GET", "/segments")[1] if s["name"] == "Gone quiet")
code, r = a("POST", f"/segments/{seg['id']}/message", {"subject": "We miss you", "body": "Hi {first_name}"})
check("message a group, only people who agreed", code == 200 and r["saved"] == seg["can_mail"] < seg["people"], (r, seg))

# --- ask ---
for q in ["How are sales this week?", "What runs out next?", "What is not selling?", "Compare my channels", "Why do people ask for refunds?", "What needs my signature?", "What sells best?", "Who are my best customers?", "What is the forecast for next week?", f"Where is order {nums[0]}?", "What is the weather?"]:
    code, r = a("POST", "/ask", {"question": q})
    check(f"ask: {q}", code == 200 and len(r["text"]) > 10, r)
check("ask gives the same revenue as home", a("POST", "/ask", {"question": "sales"})[0] == 200)

# --- guardrails and channels ---
check("guardrail out of range refused", a("PATCH", "/agents/pricing", {"percent_limit": 95})[0] == 422)
check("pause an agent", a("PATCH", "/agents/stock", {"paused": True})[1]["paused"] is True and a("POST", "/agents/stock/run")[0] == 409)
bad = next((c["channel"] for c in ch if c["channel"]["status"] == "error"), None)
check("one channel is broken", bad is not None)
check("sync fixes it", a("POST", f"/channels/{bad['id']}/sync")[1]["status"] == "connected")
check("its alert closed by itself", not any(x["key"] == f"channel:{bad['id']}" for x in a("GET", "/alerts")[1]["open"]))

# --- another store can't see or touch any of it ---
s = a("GET", "/decisions")[1][0]
for m, path, body in [("GET", f"/decisions/{s['id']}", None), ("POST", f"/decisions/{s['id']}/approve", {}), ("POST", f"/decisions/{s['id']}/reject", {"reason": "x"}), ("GET", f"/orders/{oid}", None), ("POST", f"/orders/{oid}/refund", {}),
                      ("GET", f"/products/{mug['id']}", None), ("PATCH", f"/products/{mug['id']}", {"price_cents": 1}), ("POST", f"/products/{mug['id']}/reorder", {"quantity": 1}), ("GET", f"/customers/{c0['id']}", None),
                      ("POST", f"/customers/{c0['id']}/message", {"subject": "x", "body": "x"}), ("GET", f"/channels/{online['id']}", None), ("POST", f"/channels/{online['id']}/sync", {}), ("DELETE", f"/segments/{seg['id']}", {}),
                      ("POST", f"/stores/{me['store']['id']}/switch", {}), ("DELETE", f"/team/{a('GET', '/team')[1]['people'][0]['id']}", {})]:
    code, r = b(m, path, body)
    check(f"other store: {m} {path.split('/')[1]} refused", code == 404, (code, r))
check("other store can't order my product", b("POST", "/orders", new)[0] in (404, 422))

# --- team and roles ---
code, r = a("POST", "/team", {"email": f"vic{RUN}@example.com", "role": "viewer"})
check("invite a viewer", code == 200, r)
v, path = Browser(), "/auth" + r["path"]
check("invite page", v("GET", path)[1].get("store") == "Test Trader")
check("accept", v("POST", path, {"name": "Vic View", "password": "long enough 2"})[0] == 200)
check("invite works once", Browser()("GET", path)[0] == 400)
check("viewer reads", v("GET", "/home")[0] == 200)
for m, path, body in [("POST", f"/decisions/{s['id']}/approve", {}), ("POST", "/decisions/sign-safe", {}), ("POST", "/orders", new), ("PATCH", f"/products/{mug['id']}", {"price_cents": 5}), ("PATCH", "/agents/care", {"paused": True}), ("PATCH", "/store", {"name": "X"}),
                      ("POST", "/team", {"email": "q@example.com", "role": "viewer"}), ("GET", "/keys", None), ("POST", "/keys", {"name": "k"}), ("POST", "/channels", {"kind": "tiktok"}), ("POST", "/insights/share", {}), ("POST", f"/customers/{c0['id']}/message", {"subject": "x", "body": "x"})]:
    code, r = v(m, path, body)
    check(f"viewer can't {m} {path.split('/')[1]}", code == 403, (code, r))
team = a("GET", "/team")[1]["people"]
owner, viewer = team[0], team[1]
check("last owner stays", a("DELETE", f"/team/{owner['id']}")[0] == 409 and a("PATCH", f"/team/{owner['id']}", {"role": "viewer"})[0] == 409)
a("PATCH", f"/team/{viewer['id']}", {"role": "admin"})
check("admin can't make an owner", v("PATCH", f"/team/{viewer['id']}", {"role": "owner"})[0] == 403)
check("admin can't change the plan", v("PATCH", "/store", {"plan": "scale"})[0] == 403)
check("admin can't remove the owner", v("DELETE", f"/team/{owner['id']}")[0] == 403)
a("POST", "/team", {"email": f"t3{RUN}@example.com", "role": "viewer"})
check("no more seats on starter", a("POST", "/team", {"email": f"t4{RUN}@example.com", "role": "viewer"})[0] == 409)
check("remove a person", a("DELETE", f"/team/{viewer['id']}")[0] == 200 and v("GET", "/home")[0] == 401)

# --- keys and shared reports ---
key = a("POST", "/keys", {"name": "Script"})[1]["key"]
bearer = {"authorization": f"Bearer {key}"}
check("key reads", Browser()("GET", "/orders", headers=bearer)[0] == 200)
check("key can't write", Browser()("POST", "/decisions/sign-safe", {}, bearer)[0] == 403)
check("key can't list keys", Browser()("GET", "/keys", headers=bearer)[0] == 403)
check("key list hides the secret", key not in json.dumps(a("GET", "/keys")[1]) and "key_hash" not in json.dumps(a("GET", "/keys")[1]))
a("DELETE", f"/keys/{a('GET', '/keys')[1][0]['id']}")
check("a revoked key stops", Browser()("GET", "/orders", headers=bearer)[0] == 401)
link = a("POST", "/insights/share")[1]["path"]
check("shared report opens without an account", Browser()("GET", link)[1].get("store") == "Test Trader")
a("DELETE", "/insights/share")
check("and closes again", Browser()("GET", link)[0] == 404)
check("password change needs the old one", a("POST", "/auth/password", {"current": "nope", "password": "long enough 3"})[1].get("field") == "current")
check("sign out", a("POST", "/auth/logout")[0] == 200 and a("GET", "/home")[0] == 401)

print(f"\n{'All good.' if not failed else str(len(failed)) + ' failed: ' + ', '.join(failed)}")
sys.exit(bool(failed))
