# Kafka with NestJS

A small shop made of three services. They never call each other: they only send and read messages in Kafka.

```mermaid
flowchart LR
  you((You)) -- "POST /orders" --> orders
  orders -- order.created --> K[(Kafka)]
  K -- order.created --> payments
  K -- "order.created + payment.done" --> notifications
  payments -- payment.done --> K
  K -- payment.done --> orders
```

| Service | Reads | Sends | What it does |
|---|---|---|---|
| `orders` | `payment.done` | `order.created` | The HTTP API. Saves the order, then updates its status |
| `payments` | `order.created` | `payment.done` | Accepts up to 1000, refuses more |
| `notifications` | both | nothing | Writes the "emails" in the log |

## Run it

You need Docker and Node 24 or newer.

```bash
npm install
npm run kafka    # starts Kafka in Docker
npm run build
npm start        # starts the three services
```

In a second terminal:

```bash
npm run demo     # makes two orders and shows the answers
```

Or make an order yourself:

```bash
curl -X POST localhost:4800/orders -H 'content-type: application/json' \
  -d '{"customer":"Sara","product":"book","total":20}'
curl localhost:4800/orders
```

Look inside Kafka at http://localhost:4801 (Topics → `order.created` → Messages).

Stop the services with Ctrl+C, and Kafka with `npm run kafka:stop`.

The first time you start on a new Kafka, you may see a red line "The group coordinator is not available". Kafka is still getting ready, and the service tries again by itself.

## The words to know

| Word | Meaning | Where to see it |
|---|---|---|
| **Topic** | A named list of messages. Reading a message does not remove it | `src/shared/events.ts` |
| **Producer** | Sends messages: `kafka.emit(topic, { key, value })` | `src/orders/orders.service.ts` |
| **Consumer** | Reads messages: `@EventPattern(topic)` | `src/payments/payments.controller.ts` |
| **Partition** | A topic is cut into parts (3 here), so several copies of a service can work at once | `src/shared/kafka.ts` |
| **Key** | Messages with the same key go to the same partition and stay in order. Here it is the order id | `src/orders/orders.service.ts` |
| **Group** | Kafka remembers what each group has read. Each service is one group, so each service gets every message | `src/shared/kafka.ts` |
| **Offset** | The number of a message in its partition. It is how Kafka remembers where a group stopped | the end of each log line |

Read the code in this order: `shared/events.ts`, `shared/kafka.ts`, `orders`, `payments`, `notifications`.

## Four things to try

Run each service in its own terminal: `npm run start:orders`, `npm run start:payments`, `npm run start:notifications`.

1. **Stop a service.** Stop `payments` and make an order. It stays `PENDING`. Start `payments` again: it finds the order and the status becomes `PAID`. With a direct HTTP call, the order would have failed.

2. **Run two copies.** Start `payments` in two terminals and make several orders. Each order is paid by only one copy, because both are in the same group and share the 3 partitions.

3. **Crash in the middle.** Make an order and kill `payments` less than a second later (`kill -9`). Start it again: the order is delivered a second time, because the first delivery was never finished. Kafka can wait up to 30 seconds to be sure the old copy is dead. This is why `payments` checks if an order is already paid.

4. **See what a group still has to read** (the LAG column):

   ```bash
   docker compose exec kafka /opt/kafka/bin/kafka-consumer-groups.sh \
     --bootstrap-server localhost:9092 --describe --group payments
   ```

## What a real project would add

- A database. Orders are only in memory here, so they are lost when `orders` restarts. The list of paid orders in `payments` is lost too.
- A safe way to save the order and send its message together (look up "outbox pattern").
- A separate topic for messages that always fail ("dead letter topic").
- Three Kafka servers instead of one, so nothing is lost if one breaks.
