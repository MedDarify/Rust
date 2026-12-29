import type { MailLabel } from '../views.js';

/** Hours ago, sender, address, subject, text, and what was done with it already. */
export type SampleMail = [number, string, string, string, string, { label: MailLabel; by?: string }?];
export const MAILS: SampleMail[] = [
  [2, 'Omar Reyes', 'omar@hotel-lumen.test', 'Contract for the 40 pendants', 'Hello,\n\nthank you for the draft. We would like to keep the price increase at 5% at renewal, and add 60 days to the notice period. Can you confirm by Friday?\n\nOmar Reyes\nHotel Lumen'],
  [3, 'Ingrid Falk', 'ingrid.falk@mail.test', 'My Halo arrived with a broken shade', 'Hi,\n\nmy lamp came today and the glass shade is broken. I am disappointed, because it was a birthday present for tomorrow. What can you do?\n\nIngrid Falk'],
  [5, 'Tomas Brandt', 'tomas@brandt-werk.test', 'Can we move the glass delivery?', 'Hello Mira,\n\nour oven needs a repair. Could we move the delivery from Tuesday to Thursday? The amount stays the same.\n\nTomas'],
  [8, 'Priya Nair', 'priya@studio-nair.test', 'Price for 12 Tide pendants', 'Hello,\n\nI plan a restaurant with 12 Tide pendants. Which price can you offer, and how long does it take?\n\nThanks, Priya Nair'],
  [11, 'Light & Living Weekly', 'news@lightandliving.test', 'This week: seven quiet lamps', 'Our newsletter with seven lamps we liked this week.\n\nTo stop these letters, click unsubscribe.'],
  [20, 'Harbour Freight', 'billing@harbour-freight.test', 'Invoice 2217 is 12 days late', 'Dear customer,\n\ninvoice 2217 over $1,840 is 12 days overdue. Please tell us when you will pay it.\n\nHarbour Freight'],
  [22, 'Ada Moreau', 'ada@gloam.test', 'South shops: box size', 'Hello all,\n\nthe south shops measured their shelves. The new box fits when it lies on its side. I put the numbers into the launch notes.\n\nAda'],
  [27, 'Cloud Parcel', 'no-reply@cloudparcel.test', 'Your receipt for November', 'Thank you. Your receipt is ready in your account.\n\nThis is a no-reply address.', { label: 'NEWS' }],
  [30, 'Jonas Weck', 'jonas.weck@mail.test', 'Which bulb for Ember?', 'Hello,\n\nwhich bulb fits the Ember desk lamp? The writing on mine is gone.\n\nJonas', { label: 'REPLY', by: 'Sam Okafor' }],
  [46, 'City Museum', 'events@city-museum.test', 'The hall is free in March', 'Hello Ada,\n\nthe small hall is free on the second weekend of March. We hold it for you until the end of the month.\n\nCity Museum', { label: 'FYI' }],
  [52, 'Lena Voss', 'lena.voss@mail.test', 'Thank you', 'The new lamp came in one day, and it is beautiful. Thank you to the whole team.\n\nLena', { label: 'FYI' }],
  [70, 'Power & Co', 'service@power-co.test', 'Work on the line next week', 'Between 6 and 7 in the morning the power is off in your street on Wednesday.', { label: 'FYI' }],
  [75, 'Rafael Ortiz', 'rafael@ortiz-shops.test', 'More Moss night lights', 'Hello,\n\ncan you send us 80 more Moss night lights before the holidays?\n\nRafael', { label: 'REPLY', by: 'Theo Lindqvist' }],
  [98, 'Design Fair', 'webinar@designfair.test', 'Free webinar: better booths', 'Join our webinar. To stop these letters, click unsubscribe.', { label: 'NEWS' }],
];
