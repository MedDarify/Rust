import { Body, Controller, Get, HttpCode, Patch, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { COOKIE, Me, Public, readCookie } from '../common/access.js';
import { Takes } from '../common/docs.js';
import { email, password, text } from '../common/fields.js';
import { Check } from '../common/problem.js';
import type { User } from '../entities/index.js';
import { AuthService } from './auth.service.js';

const Login = z.object({ email, password: z.string({ error: 'Enter your password.' }).min(1, 'Enter your password.').max(200) });
const phone = z.string().trim().max(30, 'That number is too long.');
const Setup = z.object({ shop: text('the name of your business', 60), timezone: text('a time zone'), phone: phone.default(''), about: z.string().trim().max(400, 'Keep it under 400 characters.').default(''), name: text('your name', 80), email, password });
const Change = z.object({ name: text('your name', 80), phone, job: z.string().trim().max(60) }).partial();
const Password = z.object({ current: z.string({ error: 'Enter your current password.' }).min(1, 'Enter your current password.').max(200), next: password });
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
  /** Makes the shop and its owner. Works once. */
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
}

@Controller('me')
export class MeController {
  constructor(private readonly auth: AuthService) {}

  @Get() me(@Me() me: User) {
    return this.auth.me(me);
  }
  @Takes(Change) @Patch() change(@Me() me: User, @Body(new Check(Change)) body: z.infer<typeof Change>) {
    return this.auth.change(me, body);
  }
  @Takes(Password) @HttpCode(200) @Post('password') password(@Me() me: User, @Req() req: Request, @Body(new Check(Password)) body: z.infer<typeof Password>) {
    return this.auth.changePassword(me, body.current, body.next, readCookie(req, COOKIE));
  }
}
