# One job, four languages

The same small service in TypeScript, Java, Go and Rust. It is the calendar of a shop: which visits are booked on a day, and can I have this time?

| Folder | Language | Framework | Database library |
| --- | --- | --- | --- |
| [`nest`](nest/src) | TypeScript | NestJS | TypeORM |
| [`java`](java/src/main/java/shop) | Java 21 | Spring Boot | Spring Data JPA |
| [`go`](go) | Go | Gin | GORM |
| [`rust`](rust/src) | Rust | Axum | SeaORM |

All four have the same three addresses, the same rules and ten connections to the same kind of database.

| Request | Answer |
| --- | --- |
| `GET /health` | `{"ok":true}` |
| `GET /visits?day=2026-01-05` | The visits of the day, in order |
| `POST /visits` with `{"day":"2031-05-06","slot":3,"name":"Ona Vance"}` | 201 and the visit. 409 when the time is taken, 400 when something is wrong with it |

A day has 16 times, 0 to 15. That the same time is never booked twice is a rule in the database (`UNIQUE (day, slot)`), so it also holds when two people press the button at the same moment. Each service only turns that error into a 409.

## Run it

You need Docker, and Node.js for the test.

```sh
docker compose up -d --build     # the first build takes a few minutes
node tools/same.mjs              # asks all four the same eleven questions and compares the answers
curl "localhost:5104/visits?day=2026-01-05"
docker compose down -v           # stops everything and removes the data
```

NestJS listens on port 5101, Spring Boot on 5102, Gin on 5103 and Axum on 5104. Only this computer can reach them.

## What came out

Measured on 29 December 2026 on an Apple M4 Pro with Docker. Each service had one processor and 512 MB of memory, and ran alone.

| | NestJS | Spring Boot | Gin | Axum |
| --- | ---: | ---: | ---: | ---: |
| From the start to the first answer | 403 ms | 2,308 ms | 8 ms | 5 ms |
| Answers per second, when warm | 5,855 | 5,034 | 16,064 | 18,112 |
| Answers per second, in the first ten seconds | 4,618 | 102 | 16,472 | 18,438 |
| The slowest 1 of 100 takes longer than | 48 ms | 90 ms | 52 ms | 3 ms |
| Memory when nobody is there | 66 MB | 225 MB | 8 MB | 3 MB |
| Memory while it works | 73 MB | 417 MB | 19 MB | 4 MB |
| Size of the image | 217 MB | 479 MB | 34 MB | 105 MB |
| Lines of code | 71 | 94 | 104 | 134 |

- **Java needs time.** With one processor it takes more than a minute until its code is compiled and it is quick. Who only measures the first seconds gets a wrong picture.
- **The Rust image** is mostly Debian. The program itself is 4 MB.
- **Lines** are counted without empty lines and remarks.

### How it was measured

- **Start:** from the moment the program is started until `/health` answers ([`tools/start.go`](tools/start.go)). Ten times each, in turns, and the number in the middle counts.
- **Speed:** 50 visitors at the same time for two minutes, with [k6](https://k6.io) ([`tools/load.js`](tools/load.js)). Nine of ten look at a day with 16 visits, the tenth books a time. "When warm" is the last thirty seconds.
- **The database** is PostgreSQL 17 with four processors, so it is not what everyone waits for.

All numbers are in [`results.json`](results.json). To measure on your computer, which takes about ten minutes and writes that file again:

```sh
docker compose build
node tools/measure.mjs
```

### What it does not say

One computer, one afternoon, one very small service. On another computer the numbers are different. In a real product most of the time goes into the database and into people reading each other's code, so none of this decides alone which language is right.
