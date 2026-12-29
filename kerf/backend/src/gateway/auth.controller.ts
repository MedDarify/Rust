import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { email, password, text } from '../common/fields.js';
import { Peers } from '../common/peers.js';
import { DAY } from '../core/time.js';
import { isRole, MATRIX } from '../core/access.js';
import { PEOPLE } from '../demo/company.js';
import type { SignedIn, User } from '../gen/kerf/identity.js';
import { COOKIE, Me, Public, tokenOf } from './access.js';
import { Answers } from './docs.js';
import { Uuid } from './problems.js';

const Login = z.object({ email, password: z.string({ error: 'Enter your password.' }).min(1, 'Enter your password.').max(200) });
const Setup = z.object({ company: text('a name for your company'), city: text('a city'), name: text('your name'), email, password });
const Accept = z.object({ name: text('your name'), password });
const Profile = z.object({ name: text('your name'), title: z.string().trim().max(80).default('') });
const Password = z.object({ current: z.string({ error: 'Enter your current password.' }).min(1, 'Enter your current password.').max(200), next: password });

/** "Chrome on macOS" is enough to know your own devices again. */
function deviceOf(req: Request) {
  const ua = req.headers['user-agent'] ?? '';
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const system = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : '';
  return system ? `${browser} on ${system}` : browser;
}

@ApiTags('Sign-in')
@Controller('auth')
export class AuthController {
  constructor(private readonly peers: Peers) {}

  private enter(res: Response, session: SignedIn) {
    res.cookie(COOKIE, session.token, { httpOnly: true, sameSite: 'lax', secure: process.env.COOKIE_SECURE === 'true', maxAge: 14 * DAY, path: '/' });
    return { ok: true };
  }

  @ApiOperation({ summary: 'Is Kerf set up, and who can sign in to the sample company' })
  @Public() @Get('state') async state() {
    const setup = await this.peers.identity.getSetup({});
    return { ...setup, people: setup.sample ? PEOPLE.map(([name, address, role, title]) => ({ name, email: address, role, title })) : [] };
  }
  @ApiOperation({ summary: 'Make the first admin. Works once.' })
  @Public() @Post('setup') async setup(@Body({ schema: Setup }) b: z.infer<typeof Setup>, @Res({ passthrough: true }) res: Response) {
    return this.enter(res, await this.peers.identity.runSetup({ company: { name: b.company, city: b.city, timezone: '' }, name: b.name, email: b.email, password: b.password }));
  }
  @ApiOperation({ summary: 'Sign in' })
  @Public() @HttpCode(200) @Post('login') async login(@Req() req: Request, @Body({ schema: Login }) b: z.infer<typeof Login>, @Res({ passthrough: true }) res: Response) {
    return this.enter(res, await this.peers.identity.signIn({ ...b, device: deviceOf(req) }));
  }
  @ApiOperation({ summary: 'Sign out' })
  @Public() @HttpCode(200) @Post('logout') async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.peers.identity.signOut({ token: tokenOf(req) });
    res.clearCookie(COOKIE, { path: '/' });
    return { ok: true };
  }
  @ApiOperation({ summary: 'You, your rights and your company' })
  @Get('me') async me(@Me() me: User) {
    return { user: me, company: await this.peers.identity.getCompany({}), can: isRole(me.role) ? MATRIX[me.role] : {} };
  }
  @ApiOperation({ summary: 'Change your name and title' }) @Answers('identity.User')
  @Patch('me') update(@Me() me: User, @Body({ schema: Profile }) b: z.infer<typeof Profile>) {
    return this.peers.identity.updateUser({ id: me.id, name: b.name, title: b.title });
  }
  @ApiOperation({ summary: 'Change your password. Signs out your other devices.' })
  @HttpCode(200) @Post('password') password(@Req() req: Request, @Body({ schema: Password }) b: z.infer<typeof Password>) {
    return this.peers.identity.changePassword({ token: tokenOf(req), ...b });
  }
  @ApiOperation({ summary: 'Your devices' }) @Answers('identity.SessionList')
  @Get('sessions') sessions(@Req() req: Request) {
    return this.peers.identity.listSessions({ token: tokenOf(req) });
  }
  @ApiOperation({ summary: 'Sign out one device' })
  @Delete('sessions/:id') endSession(@Req() req: Request, @Param('id', Uuid) id: string) {
    return this.peers.identity.endSession({ token: tokenOf(req), id });
  }
  @ApiOperation({ summary: 'Look at an invitation' }) @Answers('identity.Invite')
  @Public() @Get('invite/:token') invite(@Param('token') token: string) {
    return this.peers.identity.getInvite({ token });
  }
  @ApiOperation({ summary: 'Accept an invitation' })
  @Public() @Post('invite/:token') async accept(@Param('token') token: string, @Body({ schema: Accept }) b: z.infer<typeof Accept>, @Res({ passthrough: true }) res: Response) {
    return this.enter(res, await this.peers.identity.acceptInvite({ token, ...b }));
  }
}
