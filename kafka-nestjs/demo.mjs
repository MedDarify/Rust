// Makes two orders and waits until Kafka brings the answers back: npm run demo
const url = 'http://localhost:4800/orders';

async function order(customer, product, total) {
  const answer = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ customer, product, total }),
  });
  if (!answer.ok) throw new Error(await answer.text());
  const { id, status } = await answer.json();
  console.log(`${customer} orders a ${product} for ${total}: ${status}`);
  return id;
}

async function result(id) {
  for (let i = 0; i < 40; i++) {
    const order = await (await fetch(`${url}/${id}`)).json();
    if (order.status !== 'PENDING') return order;
    await new Promise((next) => setTimeout(next, 250));
  }
  throw new Error('No answer after 10 seconds. Is the payments service running?');
}

const ids = [await order('Sara', 'book', 20), await order('Omar', 'laptop', 1500)];
console.log('...');
for (const id of ids) {
  const { customer, product, status, reason } = await result(id);
  console.log(`${customer}'s ${product}: ${status}${reason ? ` (${reason})` : ''}`);
}
