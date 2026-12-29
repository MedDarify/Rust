import type { Hours } from '../../shared/events.js';
import type { Info, Trade } from '../../views.js';

/** Fernhill Gardens is made up, and so is everybody who calls there. The phone numbers belong to nobody. */
export const NAME = 'Fernhill Gardens';
export const ABOUT = 'We plan, build and look after gardens around Fernhill: patios, lawns, hedges, trees and watering.';
const day = { from: 8 * 60, to: 17 * 60 };
export const SHOP_HOURS: Hours = [null, day, day, day, day, day, { from: 9 * 60, to: 13 * 60 }];
export const MEMBERS = [
  { key: 'nora', name: 'Nora Bennett', role: 'OWNER', job: 'Owner', phone: '(561) 555-0101' },
  { key: 'tom', name: 'Tom Avery', role: 'STAFF', job: 'Crew lead', phone: '(561) 555-0102' },
  { key: 'lena', name: 'Lena Ortiz', role: 'STAFF', job: 'Office', phone: '(561) 555-0103' },
] as const;

export const INFO: Info[] = [
  { topic: 'weekend saturday sunday opening hours', text: 'We are open on Saturdays from 9 AM to 1 PM and closed on Sundays.', source: 'The opening hours on your website' },
  { topic: 'pond ponds fish water garden', text: 'We build small garden ponds with a filter, up to 15 square meters.', source: 'The services page on your website' },
  { topic: 'patio terrace paving stone', text: 'We build patios from natural stone and from pavers.', source: 'The services page on your website' },
  { topic: 'lawn grass turf seed', text: 'We lay turf from March to October, and sow new lawns in spring and autumn.', source: 'The services page on your website' },
  { topic: 'hedge hedges trees cutting pruning', text: 'We cut hedges from June on, so no birds are nesting in them.', source: 'The services page on your website' },
  { topic: 'watering irrigation drip', text: 'We put in drip watering for beds and pop-up sprinklers for lawns.', source: 'The services page on your website' },
  { topic: 'gift voucher present', text: 'We sell vouchers for a garden visit and for plants.', source: 'A note from your price list' },
  { topic: 'snow winter clearing', text: 'We clear snow for customers with a yearly contract.', source: 'The services page on your website' },
];

/** Approved answers. `ask` holds the ways people put the question. */
export const ANSWERS: { question: string; text: string; ask: string[] }[] = [
  { question: 'How can I pay?', text: 'You can pay by card, by bank transfer or in cash. For bigger jobs we ask for a third before we start.', ask: ['Do you take credit cards?', 'Can I pay by card?', 'How do I pay the invoice?'] },
  { question: 'Which towns do you serve?', text: 'We work in Fernhill, Ashford, Millbrook and everywhere within 25 miles.', ask: ['Do you also work in Millbrook?', 'What area do you serve?', 'How far do you travel?'] },
  { question: 'Are you insured?', text: 'Yes, we are licensed and insured. We gladly send you the papers before we start.', ask: ['Are you licensed and insured?', 'Do you have insurance?'] },
  { question: 'How long does a patio take?', text: 'Most patios take three to five working days. The weather can add a day or two.', ask: ['How long does it take to build a patio?', 'How many days does a patio take?'] },
  { question: 'Do you guarantee your plants?', text: 'Yes. If a plant we put in dies within one year, we replace it.', ask: ['What if a plant dies?', 'Is there a guarantee on the plants?'] },
  { question: 'How soon can you start?', text: 'Small jobs start within two weeks. For patios and new gardens it is usually four to six weeks.', ask: ['When could you start?', 'What is the soonest you could begin?'] },
  { question: 'Do you take the old plants and soil away?', text: 'Yes, we take everything away and leave the place clean. It is part of the job.', ask: ['Do you remove the old soil?', 'What happens with the old plants?'] },
  { question: 'Is the first visit free?', text: 'Yes, the first visit is free and takes about 45 minutes.', ask: ['Is the visit free?', 'Do I have to pay for the first visit?'] },
  { question: 'Do I need to be at home?', text: 'Only for the first visit. After that we just need a way into the garden.', ask: ['Do I have to be at home while you work?', 'Must somebody be home?'] },
  { question: 'Do you use plants that need little water?', text: 'Yes, we like to use plants that get along with dry summers. We can show you a list.', ask: ['Do you have plants for dry summers?', 'Which plants need little water?'] },
  { question: 'What kind of work do you do?', text: 'We plan and build gardens, patios and raised beds, we lay lawns, cut hedges and trees, and we put in watering.', ask: ['Do you build patios?', 'Do you cut hedges?', 'Do you lay lawns?', 'What do you offer?'] },
  { question: 'Is it safe for pets?', text: 'Yes. We only use plants and products that are safe for dogs and cats, if you tell us about them.', ask: ['Is that safe for my dog?', 'Are the plants safe for cats?'] },
];
/** Nobody has answered these yet. */
export const OPEN = ['Do you also build ponds with fish?', 'Are you open on Saturdays?', 'Do you sell gift vouchers?', 'Do you repair old greenhouses?', 'Do you clear snow in winter?'];

/** What people want, and what they add when the helper asks. {size} and {date} are filled in. */
export const WISHES: { say: string[]; more: string[]; title: string; asks: string[] }[] = [
  { title: 'Look at the place for the patio', say: ["I'd like a stone patio behind the house", "We're looking for a new patio with natural stone"], more: ['About {size} meters, before {date}', 'It is {size} meters. I would like it by {date}.'], asks: ['Which stone do they like?', 'Is there a drain nearby?'] },
  { title: 'Look at the lawn', say: ['I need a new lawn in the back yard', 'We need help with a lawn full of moss'], more: ['Around {size} meters, in {date} if possible', 'It is {size} meters, and in the shade most of the day'], asks: ['Do children or dogs use the lawn?'] },
  { title: 'Look at the hedge', say: ["I'm looking for someone to cut our hedge", 'I need a long hedge cut back'], more: ['It is about 20 meters long, at {street}', 'It is taller than me, at {street}'], asks: ['When was it cut the last time?'] },
  { title: 'Look at the tree', say: ['We need to have an old tree taken down', "I'd like someone to look at a sick apple tree"], more: ['It stands close to the house at {street}', 'It is about 9 meters high. It should be gone by {date}.'], asks: ['Can a truck get close to the tree?'] },
  { title: 'Plan the watering', say: ["I'd like a watering system for the vegetable beds", 'We want drip watering for the front garden'], more: ['Five beds, {size} meters in all, for {date}', 'It should be ready by {date}'], asks: ['Is there a water tap outside?'] },
  { title: 'Plan the garden', say: ["We'd like a plan for a small city garden", "I'd love a garden that needs little work"], more: ['The garden has {size} meters. We have time until {date}.', 'We can spend $6,500 and it should be done by {date}'], asks: ['Do they have pictures of gardens they like?', 'Sun or shade?'] },
  { title: 'Measure for raised beds', say: ['I want three raised beds for herbs', "I'd like raised beds next to the kitchen"], more: ['Each one {size} meters, before {date}'], asks: ['Wood or stone?'] },
  { title: 'Look at the front garden', say: ['We want new plants for the front garden', 'I need a flower bed along the driveway'], more: ['It is {size} meters, at {street}', 'The place gets a lot of sun. By {date} would be great.'], asks: ['Which colors do they like?'] },
];
export const PRICES = ['How much does a new patio cost?', 'What do you charge for cutting a hedge?', 'What would a new lawn cost me?', 'Can you give me a quote for a fence with climbing plants?'];
export const CALLBACKS = ['Can I speak to Nora, please?', 'Could someone call me back about my bill?', 'I would rather talk to a person'];
export const JOBS = ['Mow the lawn', 'Cut the hedges', 'Take care of the roses', 'Weed the beds', 'Check the watering', 'Plant the spring flowers', 'Finish the patio', 'Trim the trees'];

export const FIRST = 'Alice Ben Carla Daniel Elena Felix Grace Hugo Ivy Jonas Karen Liam Maya Noah Olga Peter Quinn Rosa Simon Tara Umar Vera Will Yara Zoe Adam Beth Colin Dora Emil Fiona Greta Hank Ines Jacob Kira Leo Marta Nils Ona'.split(' ');
export const LAST = 'Moreno Hale Castillo Reed Novak Brandt Lowe Sato Finch Okoye Marsh Dunn Petrov Lind Garza Weiss Tran Holt Costa Byrne Voss Nolan Ruiz Falk Ames Doyle Katz Mercer Quist Ralston Stone Thorne Underhill Vance Wilder York Abbott Blake Cole Drake'.split(' ');
export const STREETS = ['Orchard Lane', 'Mill Lane', 'Station Road', 'Church Street', 'Willow Way', 'Park Avenue', 'River Road', 'High Street', 'Garden Close', 'Hill Drive'];
export const TOWNS = ['Fernhill', 'Ashford', 'Millbrook', 'Eastwick', 'Stonebridge'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

type Business = [name: string, trade: Trade, place: string];
export const BUSINESSES: Business[] = [
  ['Copper Kettle Café', 'CAFE', 'Ashford'], ['Millbrook Primary School', 'SCHOOL', 'Millbrook'], ['Harbor View Hotel', 'HOTEL', 'Eastwick'], ['Lindenhof Clinic', 'CLINIC', 'Fernhill'], ['Paper & Pine', 'SHOP', 'Ashford'],
  ['Stonebridge Dental', 'CLINIC', 'Stonebridge'], ['The Reading Room', 'SHOP', 'Fernhill'], ['Eastwick Montessori', 'SCHOOL', 'Eastwick'], ['Bluebird Bakery', 'CAFE', 'Millbrook'], ['Weaver & Sons Law', 'OFFICE', 'Ashford'],
  ['Oakfield Apartments', 'HOME', 'Stonebridge'], ['Juniper Inn', 'HOTEL', 'Fernhill'], ['Little Fern Daycare', 'SCHOOL', 'Fernhill'], ['Northside Vets', 'CLINIC', 'Millbrook'], ['Halden Architects', 'OFFICE', 'Eastwick'],
  ['Sunday Coffee Club', 'CAFE', 'Stonebridge'], ['Riverside Homes', 'HOME', 'Ashford'], ['Tansy Flowers', 'SHOP', 'Eastwick'], ['Birch Street Offices', 'OFFICE', 'Fernhill'], ['Meadow Court', 'HOME', 'Millbrook'],
  ['Marigold Tea House', 'CAFE', 'Fernhill'], ['Ashford Music School', 'SCHOOL', 'Ashford'], ['The Old Post Hotel', 'HOTEL', 'Stonebridge'], ['Fern & Fable Books', 'SHOP', 'Millbrook'],
];
export const REASONS: Record<Trade, string> = {
  CAFE: 'Has a terrace, and looks for more guests outside', SCHOOL: 'Wants a school garden, says the local paper', HOTEL: 'The courtyard looks bare in the new pictures', CLINIC: 'Moved into a new building with an empty front yard',
  SHOP: 'Opened this year and has no plants at the door', OFFICE: 'Its lawn is on the way to three of your customers', HOME: 'The last gardener of the house has retired',
};
export const PAGES = ['Patios', 'Services', 'Our work', 'Prices', 'Garden plans', 'Contact', 'Hedges and trees'];
export const REPLIES = ['Yes, please come by next week.', 'Sounds good. Can you call us on Monday?', 'We would like to see pictures of your work.'];
export function letter(business: string, trade: Trade, place: string) {
  const idea = { CAFE: 'a few big pots and a hedge against the wind would make your terrace a place to stay', SCHOOL: 'raised beds are a good start for a school garden', HOTEL: 'a green courtyard is the first thing your guests would see', CLINIC: 'a calm front garden would help people who have to wait', SHOP: 'two trees in pots at the door bring people in', OFFICE: 'we could look after your lawn on our round every second week', HOME: 'we could take over the garden from the first of the month' }[trade];
  return { subject: `An idea for the outside of ${business}`, body: `Hello,\n\nI am the AI helper of Fernhill Gardens in ${place === 'Fernhill' ? 'your town' : 'Fernhill'}. We noticed ${business} and thought that ${idea}.\n\nNora would be happy to come by and have a look. The visit is free and takes about 45 minutes.\n\nIf you would rather not hear from us, answer with "no" and we will not write again.\n\nFernhill Gardens` };
}
