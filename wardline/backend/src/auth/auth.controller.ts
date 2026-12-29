import { Body, Controller, Get, HttpCode, Param, Patch, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { COOKIE, Me, Public, readCookie } from '../common/access.js';
import { email, password, text } from '../common/fields.js';
import { Check } from '../common/problem.js';
import type { User } from '../entities/index.js';
import { AuthService } from './auth.service.js';

const Login = z.object({ email, password: z.string({ error: 'Enter your password.' }).min(1, 'Enter your password.').max(200) });
const Setup = z.object({ network: text('a name for the network'), timezone: text('a time zone'), location: text('the first location'), name: text('your name'), email, password });
const Accept = z.object({ name: text('your name'), password });
const Rename = z.object({ name: text('your name') });
const Password = z.object({ current: z.string({ error: 'Enter your current password.' }).min(1, 'Enter your current password.').max(200), next: password });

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
  @Public() @Post('setup') async setup(@Body(new Check(Setup)) body: z.infer<typeof Setup>, @Res({ passthrough: true }) res: Response) {
    return this.enter(res, await this.auth.setup(body));
  }
  @Public() @HttpCode(200) @Post('login') async login(@Body(new Check(Login)) body: z.infer<typeof Login>, @Res({ passthrough: true }) res: Response) {
    return this.enter(res, await this.auth.login(body.email, body.password));
  }
  @Public() @HttpCode(200) @Post('logout') async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(readCookie(req, COOKIE));
    res.clearCookie(COOKIE, { path: '/' });
    return { ok: true };
  }
  @Get('me') me(@Me() me: User) {
    return this.auth.me(me);
  }
  @Patch('me') rename(@Me() me: User, @Body(new Check(Rename)) body: z.infer<typeof Rename>) {
    return this.auth.rename(me, body.name);
  }
  @HttpCode(200) @Post('password') password(@Me() me: User, @Req() req: Request, @Body(new Check(Password)) body: z.infer<typeof Password>) {
    return this.auth.changePassword(me, body.current, body.next, readCookie(req, COOKIE));
  }
  @Public() @Get('invite/:token') invite(@Param('token') token: string) {
    return this.auth.invite(token);
  }
  @Public() @Post('invite/:token') async accept(@Param('token') token: string, @Body(new Check(Accept)) body: z.infer<typeof Accept>, @Res({ passthrough: true }) res: Response) {
    return this.enter(res, await this.auth.accept(token, body.name, body.password));
  }
}
