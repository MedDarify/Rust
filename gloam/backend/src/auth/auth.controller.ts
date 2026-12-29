import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { COOKIE, Me, Public, readCookie } from '../common/access.js';
import { Takes } from '../common/docs.js';
import { email, password, pick, text } from '../common/fields.js';
import { Check, Uuid } from '../common/problem.js';
import { USES } from '../core/prefs.js';
import type { User } from '../entities/index.js';
import { AuthService } from './auth.service.js';

const Login = z.object({ email, password: z.string({ error: 'Enter your password.' }).min(1, 'Enter your password.').max(200) });
const Setup = z.object({ workspace: text('a name for the workspace', 60), timezone: text('a time zone'), name: text('your name', 80), email, password });
const Accept = z.object({ name: text('your name', 80), password });
const Password = z.object({ current: z.string({ error: 'Enter your current password.' }).min(1, 'Enter your current password.').max(200), next: password });
const Change = z.object({
  name: text('your name', 80), tone: pick(['BALANCED', 'WARM', 'DIRECT']), length: pick(['SHORT', 'MEDIUM', 'LONG']), instructions: z.string().trim().max(1500, 'Keep it under 1,500 characters.'),
  showSteps: z.boolean(), useMemory: z.boolean(), welcomed: z.boolean(), model: z.string().max(60), accent: pick(['INK', 'FERN', 'IRIS', 'EMBER']), sky: pick(['CLOCK', 'DAWN', 'DAY', 'DUSK', 'NIGHT']), uses: z.array(pick(USES)).max(6),
}).partial();
const Fact = z.object({ text: text('what to remember', 300) });
const agentOf = (req: Request) => req.headers['user-agent'] ?? '';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  private enter(res: Response, session: { token: string; maxAge: number }) {
    res.cookie(COOKIE, session.token, { httpOnly: true, sameSite: 'lax', secure: process.env.COOKIE_SECURE === 'true', maxAge: session.maxAge, path: '/' });
    return { ok: true };
  }

  @Public() @Get('state') state() {
    return this.auth.state();
  }
  @Public() @Takes(Setup) @Post('setup') async setup(@Body(new Check(Setup)) body: z.infer<typeof Setup>, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.enter(res, await this.auth.setup(body, agentOf(req)));
  }
  @Public() @Takes(Login) @HttpCode(200) @Post('login') async login(@Body(new Check(Login)) body: z.infer<typeof Login>, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.enter(res, await this.auth.login(body.email, body.password, agentOf(req)));
  }
  @Public() @HttpCode(200) @Post('logout') async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(readCookie(req, COOKIE));
    res.clearCookie(COOKIE, { path: '/' });
    return { ok: true };
  }
  @Public() @Get('invite/:token') invite(@Param('token') token: string) {
    return this.auth.invite(token);
  }
  @Public() @Takes(Accept) @Post('invite/:token') async accept(@Param('token') token: string, @Body(new Check(Accept)) body: z.infer<typeof Accept>, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.enter(res, await this.auth.accept(token, body.name, body.password, agentOf(req)));
  }
}

@Controller('me')
export class MeController {
  constructor(private readonly auth: AuthService) {}

  @Get() me(@Me() me: User) {
    return this.auth.me(me);
  }
  /** Name, look, tone and what to do by default. Send only what changes. */
  @Takes(Change) @Patch() change(@Me() me: User, @Body(new Check(Change)) body: z.infer<typeof Change>) {
    return this.auth.change(me, body);
  }
  @Takes(Password) @HttpCode(200) @Post('password') password(@Me() me: User, @Req() req: Request, @Body(new Check(Password)) body: z.infer<typeof Password>) {
    return this.auth.changePassword(me, body.current, body.next, readCookie(req, COOKIE));
  }
  @Get('devices') devices(@Me() me: User, @Req() req: Request) {
    return this.auth.devices(me, readCookie(req, COOKIE));
  }
  @Delete('devices/:id') signOut(@Me() me: User, @Param('id', Uuid) id: string) {
    return this.auth.signOutDevice(me, id);
  }
  @Get('memories') memories(@Me() me: User) {
    return this.auth.memories(me);
  }
  @Takes(Fact) @Post('memories') remember(@Me() me: User, @Body(new Check(Fact)) body: z.infer<typeof Fact>) {
    return this.auth.addMemory(me, body.text);
  }
  @Delete('memories') forgetAll(@Me() me: User) {
    return this.auth.forget(me);
  }
  @Delete('memories/:id') forget(@Me() me: User, @Param('id', Uuid) id: string) {
    return this.auth.forget(me, id);
  }
}
