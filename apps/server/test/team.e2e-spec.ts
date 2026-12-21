import type { INestApplication } from '@nestjs/common';
import { createHash } from 'crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FakePrisma } from './support/fake-prisma.js';
import { createTestApp } from './support/test-app.js';

const PASSWORD = 'Str0ng_Password';
const API = '/api/v1';

interface UserFixture {
  id: string;
  username: string;
  email: string;
  token: string;
}

interface TeamData {
  id: string;
  name: string;
  code: string;
  slug: string;
  ownerId: string;
  myRole?: string;
}

interface InvitationData {
  id: string;
  token: string;
  inviteeEmail: string;
  role: string;
  status: string;
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

describe('团队管理与成员权限 (e2e)', () => {
  let fake: FakePrisma;
  let app: INestApplication;
  let server: ReturnType<INestApplication['getHttpServer']>;
  const suffix = Math.random().toString(36).slice(2, 8);

  let owner: UserFixture;
  let admin: UserFixture;
  let member: UserFixture;
  let viewer: UserFixture;
  let outsider: UserFixture;
  let tempInvitee: UserFixture;
  let team: TeamData;

  const inviteTokens: string[] = [];

  async function registerUser(prefix: string): Promise<UserFixture> {
    const username = `${prefix}${suffix}`;
    const email = `${username}@example.com`;
    const res = await request(server).post(`${API}/auth/register`).send({
      username,
      password: PASSWORD,
      email,
      nickname: username,
    });
    expect(res.status).toBe(201);
    const user = res.body.data as { id: string; username: string; email: string };

    const login = await request(server)
      .post(`${API}/auth/login`)
      .send({ account: username, password: PASSWORD });
    expect(login.status).toBe(200);
    return {
      id: user.id,
      username,
      email,
      token: (login.body.data as { accessToken: string }).accessToken,
    };
  }

  function auth(user: UserFixture) {
    return { Authorization: `Bearer ${user.token}` };
  }

  async function inviteAndAccept(
    inviter: UserFixture,
    invitee: UserFixture,
    role: 'ADMIN' | 'MEMBER' | 'VIEWER',
  ) {
    const created = await request(server)
      .post(`${API}/teams/${team.id}/invitations`)
      .set(auth(inviter))
      .send({ email: invitee.email, role });
    expect(created.status).toBe(201);
    const invitation = created.body.data as InvitationData;
    inviteTokens.push(invitation.token);

    const accepted = await request(server)
      .post(`${API}/team-invitations/${invitation.token}/accept`)
      .set(auth(invitee));
    expect(accepted.status).toBe(200);
    expect(accepted.body.data).toMatchObject({
      teamId: team.id,
      role,
      alreadyMember: false,
    });
    return invitation;
  }

  beforeAll(async () => {
    fake = new FakePrisma();
    app = await createTestApp(fake);
    server = app.getHttpServer();

    owner = await registerUser('towner');
    admin = await registerUser('tadmin');
    member = await registerUser('tmember');
    viewer = await registerUser('tviewer');
    outsider = await registerUser('toutside');
    tempInvitee = await registerUser('ttemp');
  });

  afterAll(async () => {
    await app.close();
  });

  it('创建团队后创建者自动成为 OWNER，团队标识唯一', async () => {
    const slug = `dev-team-${suffix}`;
    const res = await request(server)
      .post(`${API}/teams`)
      .set(auth(owner))
      .send({ name: '研发一组', slug, description: '核心研发团队' });
    expect(res.status).toBe(201);
    team = res.body.data as TeamData;
    expect(team).toMatchObject({
      name: '研发一组',
      code: slug,
      slug,
      ownerId: owner.id,
      myRole: 'OWNER',
      status: 'ACTIVE',
    });

    const members = await request(server).get(`${API}/teams/${team.id}/members`).set(auth(owner));
    expect(members.status).toBe(200);
    const list = members.body.data as Array<{ userId: string; role: string }>;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ userId: owner.id, role: 'OWNER' });

    const duplicate = await request(server)
      .post(`${API}/teams`)
      .set(auth(outsider))
      .send({ name: '重复团队', slug });
    expect(duplicate.status).toBe(409);

    const unauthorized = await request(server).post(`${API}/teams`).send({ name: '未登录团队' });
    expect(unauthorized.status).toBe(401);
  });

  it('团队列表只返回当前用户加入的团队，非成员无法查看详情', async () => {
    const mine = await request(server).get(`${API}/teams`).set(auth(owner));
    expect(mine.status).toBe(200);
    expect(mine.body.data).toMatchObject({ total: 1, page: 1, pageSize: 20 });
    expect((mine.body.data as { list: TeamData[] }).list[0]).toMatchObject({
      id: team.id,
      slug: team.slug,
      myRole: 'OWNER',
    });

    const others = await request(server).get(`${API}/teams`).set(auth(outsider));
    expect(others.status).toBe(200);
    expect((others.body.data as { total: number }).total).toBe(0);

    const detail = await request(server).get(`${API}/teams/${team.id}`).set(auth(outsider));
    expect(detail.status).toBe(403);

    const members = await request(server)
      .get(`${API}/teams/${team.id}/members`)
      .set(auth(outsider));
    expect(members.status).toBe(403);
  });

  it('邀请成员：Token 仅返回一次、数据库只存哈希、重复邀请与已是成员被拒绝', async () => {
    const created = await request(server)
      .post(`${API}/teams/${team.id}/invitations`)
      .set(auth(owner))
      .send({ email: `  ${member.email.toUpperCase()} `, role: 'MEMBER' });
    expect(created.status).toBe(201);
    const invitation = created.body.data as InvitationData;
    inviteTokens.push(invitation.token);
    expect(invitation.inviteeEmail).toBe(member.email);
    expect(invitation.role).toBe('MEMBER');
    expect(invitation.status).toBe('PENDING');
    expect(typeof invitation.token).toBe('string');
    expect(invitation.token.length).toBeGreaterThanOrEqual(32);

    const stored = fake.tables.teamInvitation.find((row) => row.id === invitation.id);
    expect(stored).toBeTruthy();
    expect(stored?.inviteCodeHash).toBe(sha256(invitation.token));
    expect(stored?.inviteCodeHash).not.toBe(invitation.token);
    expect(JSON.stringify(stored)).not.toContain(invitation.token);

    const duplicate = await request(server)
      .post(`${API}/teams/${team.id}/invitations`)
      .set(auth(owner))
      .send({ email: member.email, role: 'MEMBER' });
    expect(duplicate.status).toBe(409);

    const inviteOwnerRole = await request(server)
      .post(`${API}/teams/${team.id}/invitations`)
      .set(auth(owner))
      .send({ email: tempInvitee.email, role: 'OWNER' });
    expect(inviteOwnerRole.status).toBe(400);

    const accepted = await request(server)
      .post(`${API}/team-invitations/${invitation.token}/accept`)
      .set(auth(member));
    expect(accepted.status).toBe(200);
    expect(accepted.body.data).toMatchObject({
      teamId: team.id,
      teamName: '研发一组',
      role: 'MEMBER',
      alreadyMember: false,
    });

    const again = await request(server)
      .post(`${API}/team-invitations/${invitation.token}/accept`)
      .set(auth(member));
    expect(again.status).toBe(400);

    const inviteExisting = await request(server)
      .post(`${API}/teams/${team.id}/invitations`)
      .set(auth(owner))
      .send({ email: member.email, role: 'VIEWER' });
    expect(inviteExisting.status).toBe(409);

    const members = await request(server).get(`${API}/teams/${team.id}/members`).set(auth(owner));
    const list = members.body.data as Array<{ userId: string; role: string }>;
    expect(list.some((item) => item.userId === member.id && item.role === 'MEMBER')).toBe(true);
  });

  it('邀请邮箱不匹配、过期、撤销、拒绝的邀请都不能使用', async () => {
    // admin 与 viewer 加入团队
    await inviteAndAccept(owner, admin, 'ADMIN');
    await inviteAndAccept(owner, viewer, 'VIEWER');

    // 邮箱不匹配不能接受
    const inviteForTemp = await request(server)
      .post(`${API}/teams/${team.id}/invitations`)
      .set(auth(owner))
      .send({ email: tempInvitee.email, role: 'MEMBER' });
    expect(inviteForTemp.status).toBe(201);
    const tempInvitation = inviteForTemp.body.data as InvitationData;
    inviteTokens.push(tempInvitation.token);

    const wrongUser = await request(server)
      .post(`${API}/team-invitations/${tempInvitation.token}/accept`)
      .set(auth(outsider));
    expect(wrongUser.status).toBe(403);

    // 过期邀请
    const stored = fake.tables.teamInvitation.find((row) => row.id === tempInvitation.id);
    expect(stored).toBeTruthy();
    if (stored) {
      stored.expiresAt = new Date(Date.now() - 60_000);
    }
    const expired = await request(server)
      .post(`${API}/team-invitations/${tempInvitation.token}/accept`)
      .set(auth(tempInvitee));
    expect(expired.status).toBe(400);
    expect(expired.body.message).toContain('过期');
    expect(
      (fake.tables.teamInvitation.find((row) => row.id === tempInvitation.id) ?? {}).status,
    ).toBe('EXPIRED');

    // 撤销邀请
    const revokeTarget = await request(server)
      .post(`${API}/teams/${team.id}/invitations`)
      .set(auth(owner))
      .send({ email: tempInvitee.email, role: 'VIEWER' });
    expect(revokeTarget.status).toBe(201);
    const revokeInvitation = revokeTarget.body.data as InvitationData;
    inviteTokens.push(revokeInvitation.token);

    const revokeRes = await request(server)
      .delete(`${API}/teams/${team.id}/invitations/${revokeInvitation.id}`)
      .set(auth(owner));
    expect(revokeRes.status).toBe(200);

    const acceptRevoked = await request(server)
      .post(`${API}/team-invitations/${revokeInvitation.token}/accept`)
      .set(auth(tempInvitee));
    expect(acceptRevoked.status).toBe(400);

    // 拒绝邀请
    const declineCreated = await request(server)
      .post(`${API}/teams/${team.id}/invitations`)
      .set(auth(owner))
      .send({ email: tempInvitee.email, role: 'MEMBER' });
    expect(declineCreated.status).toBe(201);
    const declineInvitation = declineCreated.body.data as InvitationData;
    inviteTokens.push(declineInvitation.token);

    const declineRes = await request(server)
      .post(`${API}/team-invitations/${declineInvitation.token}/decline`)
      .set(auth(tempInvitee));
    expect(declineRes.status).toBe(200);
    expect(
      (fake.tables.teamInvitation.find((row) => row.id === declineInvitation.id) ?? {}).status,
    ).toBe('DECLINED');

    const acceptDeclined = await request(server)
      .post(`${API}/team-invitations/${declineInvitation.token}/accept`)
      .set(auth(tempInvitee));
    expect(acceptDeclined.status).toBe(400);

    const invitationList = await request(server)
      .get(`${API}/teams/${team.id}/invitations`)
      .set(auth(owner));
    expect(invitationList.status).toBe(200);
    const list = invitationList.body.data as Array<Record<string, unknown>>;
    expect(list.length).toBeGreaterThanOrEqual(4);
    expect(list.every((item) => !('inviteCodeHash' in item))).toBe(true);
    expect(JSON.stringify(invitationList.body)).not.toContain(tempInvitation.token);
  });

  it('MEMBER/VIEWER 不能邀请成员、修改团队资料或管理成员', async () => {
    for (const user of [member, viewer]) {
      const invite = await request(server)
        .post(`${API}/teams/${team.id}/invitations`)
        .set(auth(user))
        .send({ email: outsider.email, role: 'MEMBER' });
      expect(invite.status).toBe(403);

      const patch = await request(server)
        .patch(`${API}/teams/${team.id}`)
        .set(auth(user))
        .send({ name: '越权修改' });
      expect(patch.status).toBe(403);

      const role = await request(server)
        .patch(`${API}/teams/${team.id}/members/${viewer.id}/role`)
        .set(auth(user))
        .send({ role: 'ADMIN' });
      expect(role.status).toBe(403);
    }

    const detail = await request(server).get(`${API}/teams/${team.id}`).set(auth(viewer));
    expect(detail.status).toBe(200);
    expect(detail.body.data).toMatchObject({ id: team.id, myRole: 'VIEWER' });
  });

  it('ADMIN 可修改资料但无法降级或移除 OWNER', async () => {
    const update = await request(server)
      .patch(`${API}/teams/${team.id}`)
      .set(auth(admin))
      .send({ name: '研发一组（更新）', description: '更新后的描述' });
    expect(update.status).toBe(200);
    expect(update.body.data).toMatchObject({
      name: '研发一组（更新）',
      description: '更新后的描述',
    });

    const demoteOwner = await request(server)
      .patch(`${API}/teams/${team.id}/members/${owner.id}/role`)
      .set(auth(admin))
      .send({ role: 'MEMBER' });
    expect(demoteOwner.status).toBe(403);

    const removeOwner = await request(server)
      .delete(`${API}/teams/${team.id}/members/${owner.id}`)
      .set(auth(admin));
    expect(removeOwner.status).toBe(403);

    const transfer = await request(server)
      .post(`${API}/teams/${team.id}/transfer-ownership`)
      .set(auth(admin))
      .send({ userId: admin.id, password: PASSWORD });
    expect(transfer.status).toBe(403);

    const deleteTeam = await request(server)
      .delete(`${API}/teams/${team.id}`)
      .set(auth(admin))
      .send({ confirmCode: team.slug });
    expect(deleteTeam.status).toBe(403);
  });

  it('成员角色调整、最后一个 OWNER 保护与成员移除', async () => {
    // OWNER 不能直接降级自己
    const demoteSelf = await request(server)
      .patch(`${API}/teams/${team.id}/members/${owner.id}/role`)
      .set(auth(owner))
      .send({ role: 'ADMIN' });
    expect(demoteSelf.status).toBe(400);
    expect(demoteSelf.body.message).toContain('所有权转移');

    // OWNER 不能通过角色接口授予 OWNER
    const grantOwner = await request(server)
      .patch(`${API}/teams/${team.id}/members/${viewer.id}/role`)
      .set(auth(owner))
      .send({ role: 'OWNER' });
    expect(grantOwner.status).toBe(400);

    // 调整 member 角色为 ADMIN，再改回 MEMBER
    const promote = await request(server)
      .patch(`${API}/teams/${team.id}/members/${member.id}/role`)
      .set(auth(owner))
      .send({ role: 'ADMIN' });
    expect(promote.status).toBe(200);
    expect(promote.body.data).toMatchObject({ userId: member.id, role: 'ADMIN' });

    const demote = await request(server)
      .patch(`${API}/teams/${team.id}/members/${member.id}/role`)
      .set(auth(owner))
      .send({ role: 'MEMBER' });
    expect(demote.status).toBe(200);
    expect(demote.body.data).toMatchObject({ userId: member.id, role: 'MEMBER' });

    // 先让 member 成为 ADMIN，再验证 ADMIN 之间不能互相移除
    const promoteMember = await request(server)
      .patch(`${API}/teams/${team.id}/members/${member.id}/role`)
      .set(auth(owner))
      .send({ role: 'ADMIN' });
    expect(promoteMember.status).toBe(200);

    const adminRemoveAdmin = await request(server)
      .delete(`${API}/teams/${team.id}/members/${admin.id}`)
      .set(auth(member));
    expect(adminRemoveAdmin.status).toBe(403);

    // OWNER 移除 ADMIN
    const ownerRemoveAdmin = await request(server)
      .delete(`${API}/teams/${team.id}/members/${admin.id}`)
      .set(auth(owner));
    expect(ownerRemoveAdmin.status).toBe(200);

    // 被移除后不再拥有团队访问权
    const removedAccess = await request(server).get(`${API}/teams/${team.id}`).set(auth(admin));
    expect(removedAccess.status).toBe(403);

    // ADMIN 可以移除 VIEWER
    const removeViewer = await request(server)
      .delete(`${API}/teams/${team.id}/members/${viewer.id}`)
      .set(auth(member));
    expect(removeViewer.status).toBe(200);

    const viewerAccess = await request(server).get(`${API}/teams/${team.id}`).set(auth(viewer));
    expect(viewerAccess.status).toBe(403);

    // OWNER 移除普通成员
    const removeMember = await request(server)
      .delete(`${API}/teams/${team.id}/members/${member.id}`)
      .set(auth(owner));
    expect(removeMember.status).toBe(200);
  });

  it('所有权转移需要密码确认，转移后仍只有一名 OWNER', async () => {
    // member 已被移除，重新邀请加入作为转移目标
    await inviteAndAccept(owner, member, 'MEMBER');

    const nonMember = await request(server)
      .post(`${API}/teams/${team.id}/transfer-ownership`)
      .set(auth(owner))
      .send({ userId: outsider.id, password: PASSWORD });
    expect(nonMember.status).toBe(400);

    const wrongPassword = await request(server)
      .post(`${API}/teams/${team.id}/transfer-ownership`)
      .set(auth(owner))
      .send({ userId: member.id, password: 'Wrong_Password_123' });
    expect(wrongPassword.status).toBe(403);

    const toSelf = await request(server)
      .post(`${API}/teams/${team.id}/transfer-ownership`)
      .set(auth(owner))
      .send({ userId: owner.id, password: PASSWORD });
    expect(toSelf.status).toBe(400);

    const success = await request(server)
      .post(`${API}/teams/${team.id}/transfer-ownership`)
      .set(auth(owner))
      .send({ userId: member.id, password: PASSWORD });
    expect(success.status).toBe(200);
    expect(success.body.data).toMatchObject({
      id: team.id,
      ownerId: member.id,
      previousOwnerRole: 'ADMIN',
    });

    const members = await request(server).get(`${API}/teams/${team.id}/members`).set(auth(member));
    expect(members.status).toBe(200);
    const list = members.body.data as Array<{ userId: string; role: string }>;
    const owners = list.filter((item) => item.role === 'OWNER');
    expect(owners).toHaveLength(1);
    expect(owners[0]?.userId).toBe(member.id);
    expect(list.find((item) => item.userId === owner.id)?.role).toBe('ADMIN');
  });

  it('团队存在运行中任务时不能删除，删除后所有团队接口拒绝访问', async () => {
    const currentOwner = member;

    const secondTeamRes = await request(server)
      .post(`${API}/teams`)
      .set(auth(currentOwner))
      .send({ name: '第二团队', description: '用于删除校验' });
    expect(secondTeamRes.status).toBe(201);
    const secondTeam = secondTeamRes.body.data as TeamData;

    const projectRes = await request(server)
      .post(`${API}/projects`)
      .set(auth(currentOwner))
      .send({ name: '团队项目', scopeType: 'TEAM', teamId: secondTeam.id });
    expect(projectRes.status).toBe(201);
    const project = projectRes.body.data as { id: string };

    fake.insert('genTask', {
      projectId: project.id,
      userId: currentOwner.id,
      taskType: 'GENERATE_MODULE',
      status: 'RUNNING',
    });

    const blocked = await request(server)
      .delete(`${API}/teams/${secondTeam.id}`)
      .set(auth(currentOwner))
      .send({ confirmCode: secondTeam.slug });
    expect(blocked.status).toBe(400);

    const wrongCode = await request(server)
      .delete(`${API}/teams/${team.id}`)
      .set(auth(currentOwner))
      .send({ confirmCode: 'not-the-code' });
    expect(wrongCode.status).toBe(400);

    const deleted = await request(server)
      .delete(`${API}/teams/${team.id}`)
      .set(auth(currentOwner))
      .send({ confirmCode: team.slug });
    expect(deleted.status).toBe(200);

    const detail = await request(server).get(`${API}/teams/${team.id}`).set(auth(currentOwner));
    expect(detail.status).toBe(404);

    const members = await request(server)
      .get(`${API}/teams/${team.id}/members`)
      .set(auth(currentOwner));
    expect(members.status).toBe(404);

    const invite = await request(server)
      .post(`${API}/teams/${team.id}/invitations`)
      .set(auth(currentOwner))
      .send({ email: outsider.email, role: 'MEMBER' });
    expect(invite.status).toBe(404);

    const myTeams = await request(server).get(`${API}/teams`).set(auth(currentOwner));
    const list = (myTeams.body.data as { list: TeamData[] }).list;
    expect(list.some((item) => item.id === team.id)).toBe(false);
  });

  it('成员、角色、邀请与删除操作均写入审计日志且不泄露邀请 Token', async () => {
    const actions = fake.tables.sysOperationLog.map((row) => row.action);
    for (const action of [
      'team:create',
      'team:update',
      'team:invite',
      'team:invite-accept',
      'team:invite-revoke',
      'team:invite-decline',
      'team:member-role-update',
      'team:member-remove',
      'team:transfer-ownership',
      'team:delete',
    ]) {
      expect(actions, `缺少审计动作 ${action}`).toContain(action);
    }

    const serialized = JSON.stringify(fake.tables.sysOperationLog);
    for (const token of inviteTokens) {
      expect(serialized).not.toContain(token);
    }
  });
});
