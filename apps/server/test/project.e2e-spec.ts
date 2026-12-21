import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'crypto';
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

interface ProjectData {
  id: string;
  name: string;
  code: string;
  description: string | null;
  ownerId: string;
  scopeType: 'PERSONAL' | 'TEAM';
  teamId: string | null;
  team?: { id: string; name: string; code: string } | null;
  myRole?: string;
}

interface TeamData {
  id: string;
  name: string;
  code: string;
  slug: string;
}

describe('项目管理与项目级权限 (e2e)', () => {
  let fake: FakePrisma;
  let app: INestApplication;
  let server: ReturnType<INestApplication['getHttpServer']>;
  const suffix = Math.random().toString(36).slice(2, 8);

  let owner: UserFixture;
  let maintainer: UserFixture;
  let developer: UserFixture;
  let viewer: UserFixture;
  let outsider: UserFixture;
  let teamOwner: UserFixture;
  let teamMember: UserFixture;
  let teamViewer: UserFixture;
  let newOwner: UserFixture;

  let project: ProjectData;
  let team: TeamData;
  let teamProject: ProjectData;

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
    const user = res.body.data as { id: string; email: string };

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

  beforeAll(async () => {
    fake = new FakePrisma();
    app = await createTestApp(fake);
    server = app.getHttpServer();

    owner = await registerUser('powner');
    maintainer = await registerUser('pmaint');
    developer = await registerUser('pdev');
    viewer = await registerUser('pviewer');
    outsider = await registerUser('pout');
    teamOwner = await registerUser('pteamown');
    teamMember = await registerUser('pteammem');
    teamViewer = await registerUser('pteamview');
    newOwner = await registerUser('pnewown');

    const teamRes = await request(server)
      .post(`${API}/teams`)
      .set(auth(teamOwner))
      .send({ name: '项目团队', slug: `proj-team-${suffix}` });
    expect(teamRes.status).toBe(201);
    team = teamRes.body.data as TeamData;

    for (const [user, role] of [
      [teamMember, 'MEMBER'],
      [teamViewer, 'VIEWER'],
    ] as const) {
      const invite = await request(server)
        .post(`${API}/teams/${team.id}/invitations`)
        .set(auth(teamOwner))
        .send({ email: user.email, role });
      expect(invite.status).toBe(201);
      const token = (invite.body.data as { token: string }).token;
      const accept = await request(server)
        .post(`${API}/team-invitations/${token}/accept`)
        .set(auth(user));
      expect(accept.status).toBe(200);
    }
  });

  afterAll(async () => {
    await app.close();
  });

  it('创建个人项目自动创建 OWNER 成员关系与初始配置', async () => {
    const res = await request(server)
      .post(`${API}/projects`)
      .set(auth(owner))
      .send({ name: `个人项目-${suffix}`, description: '个人项目描述', scopeType: 'PERSONAL' });
    expect(res.status).toBe(201);
    project = res.body.data as ProjectData;
    expect(project).toMatchObject({
      name: `个人项目-${suffix}`,
      description: '个人项目描述',
      scopeType: 'PERSONAL',
      teamId: null,
      ownerId: owner.id,
      status: 'ACTIVE',
      myRole: 'OWNER',
      team: null,
    });
    expect(project.code).toBeTruthy();

    const memberRows = fake.tables.genProjectMember.filter((row) => row.projectId === project.id);
    expect(memberRows).toHaveLength(1);
    expect(memberRows[0]).toMatchObject({ userId: owner.id, role: 'OWNER' });

    const configRows = fake.tables.genProjectConfig.filter((row) => row.projectId === project.id);
    expect(configRows).toHaveLength(1);
    expect(configRows[0]).toMatchObject({ configVersion: 1, createdBy: owner.id });

    // 参数校验
    const personalWithTeam = await request(server)
      .post(`${API}/projects`)
      .set(auth(owner))
      .send({ name: '非法个人项目', scopeType: 'PERSONAL', teamId: randomUUID() });
    expect(personalWithTeam.status).toBe(400);

    const teamWithoutTeam = await request(server)
      .post(`${API}/projects`)
      .set(auth(owner))
      .send({ name: '非法团队项目', scopeType: 'TEAM' });
    expect(teamWithoutTeam.status).toBe(400);

    const nonMemberTeamProject = await request(server)
      .post(`${API}/projects`)
      .set(auth(outsider))
      .send({ name: '越权团队项目', scopeType: 'TEAM', teamId: team.id });
    expect(nonMemberTeamProject.status).toBe(403);

    const viewerTeamProject = await request(server)
      .post(`${API}/projects`)
      .set(auth(teamViewer))
      .send({ name: '只读成员创建', scopeType: 'TEAM', teamId: team.id });
    expect(viewerTeamProject.status).toBe(403);

    const teamRes = await request(server)
      .post(`${API}/projects`)
      .set(auth(teamMember))
      .send({
        name: `团队项目-${suffix}`,
        description: '团队成员创建',
        scopeType: 'TEAM',
        teamId: team.id,
      });
    expect(teamRes.status).toBe(201);
    teamProject = teamRes.body.data as ProjectData;
    expect(teamProject).toMatchObject({
      scopeType: 'TEAM',
      teamId: team.id,
      ownerId: teamMember.id,
      myRole: 'OWNER',
      team: { id: team.id, name: '项目团队', code: team.slug },
    });
  });

  it('项目列表按权限过滤，支持类型与关键字筛选', async () => {
    const mine = await request(server).get(`${API}/projects`).set(auth(owner));
    expect(mine.status).toBe(200);
    expect(mine.body.data).toMatchObject({ total: 1, page: 1, pageSize: 20 });
    const list = (mine.body.data as { list: ProjectData[] }).list;
    expect(list[0]).toMatchObject({ id: project.id, myRole: 'OWNER' });

    const keyword = await request(server)
      .get(`${API}/projects`)
      .query({ keyword: '不存在的关键字' })
      .set(auth(owner));
    expect(keyword.status).toBe(200);
    expect((keyword.body.data as { total: number }).total).toBe(0);

    const scopeFilter = await request(server)
      .get(`${API}/projects`)
      .query({ scopeType: 'TEAM' })
      .set(auth(owner));
    expect(scopeFilter.status).toBe(200);
    expect((scopeFilter.body.data as { total: number }).total).toBe(0);

    const teamList = await request(server)
      .get(`${API}/projects`)
      .query({ scopeType: 'TEAM' })
      .set(auth(teamMember));
    expect(teamList.status).toBe(200);
    const teamListData = teamList.body.data as { total: number; list: ProjectData[] };
    expect(teamListData.total).toBe(1);
    expect(teamListData.list[0]).toMatchObject({
      id: teamProject.id,
      scopeType: 'TEAM',
      myRole: 'OWNER',
    });

    const others = await request(server).get(`${API}/projects`).set(auth(outsider));
    expect(others.status).toBe(200);
    expect((others.body.data as { total: number }).total).toBe(0);
  });

  it('未授权用户与被软删除项目无法通过猜测项目 ID 访问（IDOR）', async () => {
    const getRes = await request(server).get(`${API}/projects/${project.id}`).set(auth(outsider));
    expect(getRes.status).toBe(403);

    const patchRes = await request(server)
      .patch(`${API}/projects/${project.id}`)
      .set(auth(outsider))
      .send({ name: '越权修改' });
    expect(patchRes.status).toBe(403);

    const deleteRes = await request(server)
      .delete(`${API}/projects/${project.id}`)
      .set(auth(outsider));
    expect(deleteRes.status).toBe(403);

    const memberRes = await request(server)
      .post(`${API}/projects/${project.id}/members`)
      .set(auth(outsider))
      .send({ email: outsider.email, role: 'VIEWER' });
    expect(memberRes.status).toBe(403);

    const missing = await request(server).get(`${API}/projects/${randomUUID()}`).set(auth(owner));
    expect(missing.status).toBe(404);
  });

  it('OWNER 添加项目成员并校验目标用户与角色约束', async () => {
    const addMaintainer = await request(server)
      .post(`${API}/projects/${project.id}/members`)
      .set(auth(owner))
      .send({ email: maintainer.email, role: 'MAINTAINER' });
    expect(addMaintainer.status).toBe(201);
    expect(addMaintainer.body.data).toMatchObject({
      userId: maintainer.id,
      role: 'MAINTAINER',
    });

    const addDeveloper = await request(server)
      .post(`${API}/projects/${project.id}/members`)
      .set(auth(owner))
      .send({ email: developer.email, role: 'DEVELOPER' });
    expect(addDeveloper.status).toBe(201);

    const addViewer = await request(server)
      .post(`${API}/projects/${project.id}/members`)
      .set(auth(owner))
      .send({ email: viewer.email, role: 'VIEWER' });
    expect(addViewer.status).toBe(201);

    const addSelf = await request(server)
      .post(`${API}/projects/${project.id}/members`)
      .set(auth(owner))
      .send({ email: owner.email, role: 'VIEWER' });
    expect(addSelf.status).toBe(400);

    const addExisting = await request(server)
      .post(`${API}/projects/${project.id}/members`)
      .set(auth(owner))
      .send({ email: viewer.email, role: 'VIEWER' });
    expect(addExisting.status).toBe(409);

    const addUnknown = await request(server)
      .post(`${API}/projects/${project.id}/members`)
      .set(auth(owner))
      .send({ email: `nobody-${suffix}@example.com`, role: 'VIEWER' });
    expect(addUnknown.status).toBe(404);

    const addOwnerRole = await request(server)
      .post(`${API}/projects/${project.id}/members`)
      .set(auth(owner))
      .send({ email: newOwner.email, role: 'OWNER' });
    expect(addOwnerRole.status).toBe(400);

    const members = await request(server)
      .get(`${API}/projects/${project.id}/members`)
      .set(auth(owner));
    expect(members.status).toBe(200);
    const list = members.body.data as Array<{ userId: string; role: string }>;
    expect(list).toHaveLength(4);
    expect(list.find((item) => item.userId === owner.id)?.role).toBe('OWNER');
  });

  it('VIEWER/DEVELOPER 不能执行超出项目角色的操作', async () => {
    const viewerRead = await request(server).get(`${API}/projects/${project.id}`).set(auth(viewer));
    expect(viewerRead.status).toBe(200);
    expect(viewerRead.body.data).toMatchObject({
      id: project.id,
      myRole: 'VIEWER',
      memberCount: 4,
    });

    for (const user of [viewer, developer]) {
      const update = await request(server)
        .patch(`${API}/projects/${project.id}`)
        .set(auth(user))
        .send({ name: '越权更新' });
      expect(update.status).toBe(403);

      const manage = await request(server)
        .post(`${API}/projects/${project.id}/members`)
        .set(auth(user))
        .send({ email: outsider.email, role: 'VIEWER' });
      expect(manage.status).toBe(403);
    }

    const viewerDelete = await request(server)
      .delete(`${API}/projects/${project.id}`)
      .set(auth(viewer));
    expect(viewerDelete.status).toBe(403);

    const developerMembers = await request(server)
      .get(`${API}/projects/${project.id}/members`)
      .set(auth(developer));
    expect(developerMembers.status).toBe(200);
  });

  it('MAINTAINER 可维护项目与成员，但不能删除项目、转移所有权或修改 OWNER', async () => {
    const update = await request(server)
      .patch(`${API}/projects/${project.id}`)
      .set(auth(maintainer))
      .send({ name: `个人项目-${suffix}-更新`, description: '维护者更新' });
    expect(update.status).toBe(200);
    expect(update.body.data).toMatchObject({
      name: `个人项目-${suffix}-更新`,
      description: '维护者更新',
    });

    const addTemp = await request(server)
      .post(`${API}/projects/${project.id}/members`)
      .set(auth(maintainer))
      .send({ email: newOwner.email, role: 'VIEWER' });
    expect(addTemp.status).toBe(201);

    const updateRole = await request(server)
      .patch(`${API}/projects/${project.id}/members/${newOwner.id}`)
      .set(auth(maintainer))
      .send({ role: 'DEVELOPER' });
    expect(updateRole.status).toBe(200);
    expect(updateRole.body.data).toMatchObject({ userId: newOwner.id, role: 'DEVELOPER' });

    const updateToOwner = await request(server)
      .patch(`${API}/projects/${project.id}/members/${newOwner.id}`)
      .set(auth(maintainer))
      .send({ role: 'OWNER' });
    expect(updateToOwner.status).toBe(400);

    const modifyOwner = await request(server)
      .patch(`${API}/projects/${project.id}/members/${owner.id}`)
      .set(auth(maintainer))
      .send({ role: 'VIEWER' });
    expect(modifyOwner.status).toBe(403);

    const removeOwner = await request(server)
      .delete(`${API}/projects/${project.id}/members/${owner.id}`)
      .set(auth(maintainer));
    expect(removeOwner.status).toBe(403);

    const selfDemote = await request(server)
      .patch(`${API}/projects/${project.id}/members/${owner.id}`)
      .set(auth(owner))
      .send({ role: 'VIEWER' });
    expect(selfDemote.status).toBe(400);

    const selfRemove = await request(server)
      .delete(`${API}/projects/${project.id}/members/${owner.id}`)
      .set(auth(owner));
    expect(selfRemove.status).toBe(400);

    const deleteProject = await request(server)
      .delete(`${API}/projects/${project.id}`)
      .set(auth(maintainer));
    expect(deleteProject.status).toBe(403);

    const transfer = await request(server)
      .post(`${API}/projects/${project.id}/transfer-ownership`)
      .set(auth(maintainer))
      .send({ userId: maintainer.id, password: PASSWORD });
    expect(transfer.status).toBe(403);

    const removeViewer = await request(server)
      .delete(`${API}/projects/${project.id}/members/${viewer.id}`)
      .set(auth(maintainer));
    expect(removeViewer.status).toBe(200);

    const removedAccess = await request(server)
      .get(`${API}/projects/${project.id}`)
      .set(auth(viewer));
    expect(removedAccess.status).toBe(403);
  });

  it('软删除项目：存在运行中任务时阻止，删除后不可访问且保留数据', async () => {
    const created = await request(server)
      .post(`${API}/projects`)
      .set(auth(owner))
      .send({ name: `待删除项目-${suffix}`, scopeType: 'PERSONAL' });
    expect(created.status).toBe(201);
    const tempProject = created.body.data as ProjectData;

    const task = fake.insert('genTask', {
      projectId: tempProject.id,
      userId: owner.id,
      taskType: 'INIT_PROJECT',
      status: 'RUNNING',
    });

    const blocked = await request(server)
      .delete(`${API}/projects/${tempProject.id}`)
      .set(auth(owner));
    expect(blocked.status).toBe(400);

    task.status = 'SUCCESS';

    const deleted = await request(server)
      .delete(`${API}/projects/${tempProject.id}`)
      .set(auth(owner));
    expect(deleted.status).toBe(200);

    const detail = await request(server).get(`${API}/projects/${tempProject.id}`).set(auth(owner));
    expect(detail.status).toBe(404);

    const update = await request(server)
      .patch(`${API}/projects/${tempProject.id}`)
      .set(auth(owner))
      .send({ name: '已删除项目不可更新' });
    expect(update.status).toBe(404);

    const list = await request(server).get(`${API}/projects`).set(auth(owner));
    const ids = (list.body.data as { list: ProjectData[] }).list.map((item) => item.id);
    expect(ids).not.toContain(tempProject.id);

    // 软删除：项目行仍保留，便于版本与任务追溯
    const stored = fake.tables.genProject.find((row) => row.id === tempProject.id);
    expect(stored?.deletedAt).toBeInstanceOf(Date);
    expect(stored?.status).toBe('DELETED');
  });

  it('所有权转移需要密码确认，转移后新旧 OWNER 角色正确', async () => {
    const wrongPassword = await request(server)
      .post(`${API}/projects/${project.id}/transfer-ownership`)
      .set(auth(owner))
      .send({ userId: newOwner.id, password: 'Wrong_Password_123' });
    expect(wrongPassword.status).toBe(403);

    const notMember = await request(server)
      .post(`${API}/projects/${project.id}/transfer-ownership`)
      .set(auth(owner))
      .send({ userId: outsider.id, password: PASSWORD });
    expect(notMember.status).toBe(400);

    const toSelf = await request(server)
      .post(`${API}/projects/${project.id}/transfer-ownership`)
      .set(auth(owner))
      .send({ userId: owner.id, password: PASSWORD });
    expect(toSelf.status).toBe(400);

    const transferred = await request(server)
      .post(`${API}/projects/${project.id}/transfer-ownership`)
      .set(auth(owner))
      .send({ userId: newOwner.id, password: PASSWORD });
    expect(transferred.status).toBe(200);
    expect(transferred.body.data).toMatchObject({
      projectId: project.id,
      ownerId: newOwner.id,
      previousOwnerRole: 'MAINTAINER',
    });

    const detail = await request(server).get(`${API}/projects/${project.id}`).set(auth(newOwner));
    expect(detail.status).toBe(200);
    expect(detail.body.data).toMatchObject({ ownerId: newOwner.id, myRole: 'OWNER' });

    const members = await request(server)
      .get(`${API}/projects/${project.id}/members`)
      .set(auth(newOwner));
    const list = members.body.data as Array<{ userId: string; role: string }>;
    expect(list.filter((item) => item.role === 'OWNER')).toHaveLength(1);
    expect(list.find((item) => item.userId === newOwner.id)?.role).toBe('OWNER');
    expect(list.find((item) => item.userId === owner.id)?.role).toBe('MAINTAINER');

    // 新 OWNER 获得完整管理权限
    const addByNewOwner = await request(server)
      .post(`${API}/projects/${project.id}/members`)
      .set(auth(newOwner))
      .send({ email: outsider.email, role: 'VIEWER' });
    expect(addByNewOwner.status).toBe(201);
  });

  it('团队被软删除后，团队项目访问被阻断并从列表移除', async () => {
    const before = await request(server)
      .get(`${API}/projects/${teamProject.id}`)
      .set(auth(teamMember));
    expect(before.status).toBe(200);

    const deleted = await request(server)
      .delete(`${API}/teams/${team.id}`)
      .set(auth(teamOwner))
      .send({ confirmCode: team.slug });
    expect(deleted.status).toBe(200);

    const after = await request(server)
      .get(`${API}/projects/${teamProject.id}`)
      .set(auth(teamMember));
    expect(after.status).toBe(403);

    const list = await request(server).get(`${API}/projects`).set(auth(teamMember));
    const ids = (list.body.data as { list: ProjectData[] }).list.map((item) => item.id);
    expect(ids).not.toContain(teamProject.id);
  });

  it('项目成员变更、删除与所有权转移均写入审计日志', async () => {
    const actions = fake.tables.sysOperationLog.map((row) => row.action);
    for (const action of [
      'project:create',
      'project:update',
      'project:delete',
      'project:member-add',
      'project:member-role-update',
      'project:member-remove',
      'project:transfer-ownership',
    ]) {
      expect(actions, `缺少审计动作 ${action}`).toContain(action);
    }
  });
});
