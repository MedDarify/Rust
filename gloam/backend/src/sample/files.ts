import { random } from '../core/random.js';
import { addDays } from '../core/time.js';

/** The files of the sample studio. All numbers and people are made up. */
export const PRODUCTS = [['Halo floor lamp', 420], ['Ember desk lamp', 165], ['Tide pendant', 290], ['Moss night light', 58]] as const;
const REGIONS = { North: 1.15, West: 1, South: 0.86, East: 0.7 } as const;

/** Whole months before the current one, the oldest first. */
const monthsBefore = (today: string, n: number) =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - n + i);
    return d.toISOString().slice(0, 7);
  });

export function sales(today: string) {
  const r = random('sales');
  const months = monthsBefore(today, 12);
  const rows = months.flatMap((month, i) =>
    Object.entries(REGIONS).flatMap(([region, weight]) =>
      PRODUCTS.flatMap(([product, price], p) =>
        ['Shop', 'Online'].map((channel) => {
          const plan = [16, 34, 20, 62][p] * weight * (channel === 'Shop' ? 0.8 : 1.1) * (1 + i * 0.022);
          // The south falls behind in the last three months, the west does very well.
          const luck = 0.96 + r.next() * 0.14 + (i > 8 ? { North: 0.02, West: 0.09, South: -0.21, East: -0.05 }[region]! : 0);
          return [month, region, product, channel, Math.round(plan * luck), Math.round(plan * luck) * price, Math.round(plan) * price];
        }),
      ),
    ),
  );
  return `month,region,product,channel,units,revenue,target\n${rows.map((x) => x.join(',')).join('\n')}\n`;
}

export function tickets(today: string) {
  const r = random('tickets');
  const topics = [['Late delivery', 26, 3.2], ['Broken shade', 31, 2.9], ['Bulb question', 4, 4.6], ['Return', 18, 3.9], ['Invoice', 9, 4.2]] as const;
  const rows = Array.from({ length: 140 }, (_, i) => {
    const [topic, hours, score] = topics[Math.min(4, Math.floor(r.next() * 5.4))];
    const day = addDays(today, -Math.floor(((140 - i) / 140) * 88));
    return [`T-${1200 + i}`, day, topic, r.pick(['Email', 'Phone', 'Chat']), Math.max(1, Math.round(hours * (0.5 + r.next()))), Math.min(5, Math.max(1, Math.round(score + r.next() * 2 - 1))), i > 130 ? 'open' : 'closed'];
  });
  return `ticket,opened,topic,channel,hours,satisfaction score,status\n${rows.map((x) => x.join(',')).join('\n')}\n`;
}

export function campaigns(today: string) {
  const list = [['Autumn letters', 'Email', 1200, 1500, 340, 4], ['Window displays', 'Shops', 5400, 5000, 120, 4], ['Lamp of the month', 'Social', 2300, 2500, 415, 3], ['Architect evening', 'Event', 3900, 4000, 64, 3], ['Winter search ads', 'Search', 6100, 6000, 520, 2], ['Gift guide', 'Email', 900, 1200, 610, 1], ['Night light giveaway', 'Social', 1750, 1500, 890, 1]] as const;
  return `campaign,channel,spend,budget,leads,started\n${list.map(([name, channel, spend, budget, leads, ago]) => [name, channel, spend, budget, leads, addDays(today, -ago * 28)].join(',')).join('\n')}\n`;
}
export const prices = () => `product,price,cost,stock,weeks to restock\n${PRODUCTS.map(([name, price], i) => [name, price, Math.round(price * 0.42), [38, 112, 21, 260][i], [6, 3, 8, 2][i]].join(',')).join('\n')}\n`;

export const VOICE = `# How we write

We make lamps, so we write the way good light works: calm, clear and never in your face.

## Rules

Write short sentences. Say one thing at a time. Use the words a customer uses, so "lamp" and not "lighting solution".

Say the price early. Nobody likes to look for it.

We do not use exclamation marks, and we never write "revolutionary". If a lamp is good, the facts are enough.

## Names

Our lamps are Halo, Ember, Tide and Moss. Write them with a capital letter and add the kind the first time: the Halo floor lamp.

## Colours

The brand colours are lamp white #FFF6E8, dusk blue #3E4A89 and ember orange #F08A4B. Orange is for one thing on a page, not for everything.
`;
export const RETURNS = `# Returns policy

Customers can send a lamp back within 45 days, also when they have already used it. The lamp has to be clean and in its box.

## Broken on arrival

If a lamp arrives broken, we send a new one the same day and pay the parcel for the old one. The customer only needs to send a photo.

## Money back

We pay the money back within 5 working days after the parcel reaches us. The customer gets it the same way they paid.

## What we do not take back

Bulbs that were opened and lamps made to order cannot go back. We say this before the order, not after it.

## Who decides

The care team can decide up to 300 dollars alone. Above that, ask Theo.
`;
export const launch = (today: string) => `# Launch notes: Halo 2

Halo 2 is the new version of our floor lamp. It gets warmer light in the evening by itself, and the switch moves from the cable to the lamp.

## Dates

The first 200 lamps leave the workshop on ${addDays(today, 24)}. The shops get them on ${addDays(today, 38)}, and the launch day for everyone is ${addDays(today, 45)}.

## Goal

We want to sell 600 lamps in the first 60 days. Halo 1 sold 410 in the same time.

## Price

Halo 2 costs 460 dollars. Halo 1 goes down to 350 dollars until it is sold out.

## Open questions

Nobody has checked yet if the new box fits the shelves in the south shops. Ada asks them this week.

The photos are late. Without them the online shop cannot open the order page.
`;
export const GUIDE = `# First week at Northlight

## Day one

Sam shows you the workshop, and you build a Moss night light with your own hands. You take it home.

## Tools

Files live in Gloam, dates live in the shared calendar, and urgent things go by phone. We do not use chat after 18:00.

## Holidays

You have 27 days a year. Tell your team four weeks before, and put it in the calendar yourself.

## Who to ask

Mira leads the studio. Theo looks after money and contracts, Ada writes and plans launches, and Sam runs the workshop and care.
`;
export const CODE = `"""Turns a warmth in kelvin into the two currents of a Halo lamp."""

WARM, COLD = 2200, 5000
LIMIT_MA = 700


def currents(kelvin: int, level: float) -> tuple[int, int]:
    """level goes from 0 to 1. Both LEDs together never get more than LIMIT_MA."""
    share = (min(max(kelvin, WARM), COLD) - WARM) / (COLD - WARM)
    total = LIMIT_MA * min(max(level, 0), 1)
    return round(total * (1 - share)), round(total * share)


def evening(hour: float) -> int:
    """From 18:00 to 22:00 the light slowly gets warmer."""
    if hour < 18:
        return 4000
    return round(4000 - min(hour - 18, 4) / 4 * 1500)


if __name__ == "__main__":
    for hour in range(17, 24):
        print(hour, currents(evening(hour), 0.8))
`;
export const NOTES = `# Shop visit south

The south shops say that people ask for smaller boxes. Two of three shops had no Tide pendant left, and the next delivery comes in eight weeks.

The window display is still the one from summer. The team asked for the autumn one twice.
`;
