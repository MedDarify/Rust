import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Me, Need } from '../common/access.js';
import { day, email, id, page, pick, search, text, whole } from '../common/fields.js';
import { Check, Uuid } from '../common/problem.js';
import { PAYERS } from '../core/claims.js';
import { SEXES, type User } from '../entities/index.js';
import { PatientsService } from './patients.service.js';

const Filter = z.object({ q: search, show: z.enum(['all', 'today', 'inside', 'admitted']).catch('all'), page });
const Input = z.object({
  name: text('a name'),
  birthDate: day,
  sex: pick(SEXES),
  phone: text('a phone number', 40).regex(/^[+\d][\d\s().-]{5,}$/, 'Enter a phone number.'),
  email,
  address: text('an address', 200),
  language: text('a language', 40),
  payer: pick(PAYERS),
  memberId: text('a member number', 40),
  allergies: z.array(text('an allergy', 60)).max(20, 'Use at most 20.').default([]),
  doctorId: id('a doctor').nullable().default(null),
});
// Without the defaults, or a change of the phone number would clear the allergies.
const Change = Input.extend({ allergies: z.array(text('an allergy', 60)).max(20, 'Use at most 20.'), doctorId: id('a doctor').nullable() }).partial().refine((c) => Object.keys(c).length > 0, 'Nothing to change.');
const Reveal = z.object({ reason: text('a reason', 200) });
const Vitals = z.object({
  systolic: whole('the upper number', 50, 260),
  diastolic: whole('the lower number', 30, 180),
  pulse: whole('the pulse', 25, 240),
  oxygen: whole('the oxygen level', 50, 100),
  tempTenth: whole('the temperature', 300, 440),
  weightTenth: whole('the weight', 5, 4000),
});
const NewNote = z.object({ body: text('a note', 4000) });
const NewMedication = z.object({ name: text('a name'), dose: text('a dose', 60), schedule: text('how often', 80) });

@Controller()
export class PatientsController {
  constructor(private readonly patients: PatientsService) {}

  @Need('patients') @Get('patients') list(@Query(new Check(Filter)) f: z.infer<typeof Filter>) {
    return this.patients.list(f);
  }
  @Need('patients') @Get('patients/counts') counts() {
    return this.patients.counts();
  }
  @Need('patients') @Get('patients/:id') one(@Me() me: User, @Param('id', Uuid) key: string) {
    return this.patients.one(me, key);
  }
  @Need('patients', 'edit') @Post('patients') add(@Me() me: User, @Body(new Check(Input)) b: z.infer<typeof Input>) {
    return this.patients.add(me, b);
  }
  @Need('patients', 'edit') @Patch('patients/:id') update(@Me() me: User, @Param('id', Uuid) key: string, @Body(new Check(Change)) b: z.infer<typeof Change>) {
    return this.patients.update(me, key, b);
  }
  @Need('contacts') @HttpCode(200) @Post('patients/:id/reveal') reveal(@Me() me: User, @Param('id', Uuid) key: string, @Body(new Check(Reveal)) b: z.infer<typeof Reveal>) {
    return this.patients.reveal(me, key, b.reason);
  }
  @Need('clinical', 'edit') @Post('patients/:id/vitals') vitals(@Me() me: User, @Param('id', Uuid) key: string, @Body(new Check(Vitals)) b: z.infer<typeof Vitals>) {
    return this.patients.addVitals(me, key, b);
  }
  @Need('clinical', 'edit') @Post('patients/:id/notes') note(@Me() me: User, @Param('id', Uuid) key: string, @Body(new Check(NewNote)) b: z.infer<typeof NewNote>) {
    return this.patients.addNote(me, key, b.body);
  }
  @Need('clinical', 'edit') @Post('patients/:id/medications') medication(@Me() me: User, @Param('id', Uuid) key: string, @Body(new Check(NewMedication)) b: z.infer<typeof NewMedication>) {
    return this.patients.addMedication(me, key, b);
  }
  @Need('clinical', 'edit') @HttpCode(200) @Post('medications/:id/stop') stop(@Me() me: User, @Param('id', Uuid) key: string) {
    return this.patients.stopMedication(me, key);
  }
}
