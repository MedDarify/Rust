import { Controller } from '@nestjs/common';
import type { Id } from '../gen/kerf/common.js';
import { type IdentityController as Contract, IdentityControllerMethods } from '../gen/kerf/identity.js';
import type * as pb from '../gen/kerf/identity.js';
import { IdentityService } from './identity.service.js';

@Controller()
@IdentityControllerMethods()
export class IdentityController implements Contract {
  constructor(private readonly s: IdentityService) {}
  getSetup() { return this.s.getSetup(); }
  runSetup(q: pb.SetupRequest) { return this.s.runSetup(q); }
  signIn(q: pb.SignInRequest) { return this.s.signIn(q); }
  signOut(q: pb.Token) { return this.s.signOut(q); }
  check(q: pb.Token) { return this.s.check(q); }
  changePassword(q: pb.ChangePasswordRequest) { return this.s.changePassword(q); }
  listSessions(q: pb.Token) { return this.s.listSessions(q); }
  endSession(q: pb.EndSessionRequest) { return this.s.endSession(q); }
  listUsers() { return this.s.listUsers(); }
  updateUser(q: pb.UpdateUserRequest) { return this.s.updateUser(q); }
  listInvites() { return this.s.listInvites(); }
  createInvite(q: pb.CreateInviteRequest) { return this.s.createInvite(q); }
  revokeInvite(q: Id) { return this.s.revokeInvite(q); }
  getInvite(q: pb.Token) { return this.s.getInvite(q); }
  acceptInvite(q: pb.AcceptInviteRequest) { return this.s.acceptInvite(q); }
  getCompany() { return this.s.getCompany(); }
  updateCompany(q: pb.Company) { return this.s.updateCompany(q); }
  record(q: pb.ActivityBatch) { return this.s.record(q); }
  listActivity(q: pb.ActivityQuery) { return this.s.listActivity(q); }
}
