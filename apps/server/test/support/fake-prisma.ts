/* eslint-disable @typescript-eslint/no-explicit-any */
import { randomUUID } from 'crypto';

type Row = Record<string, any>;
type Where = Record<string, any>;

type TableName =
  | 'sysUser'
  | 'sysUserSession'
  | 'sysRole'
  | 'sysPermission'
  | 'sysRolePermission'
  | 'sysUserRole'
  | 'sysOperationLog'
  | 'team'
  | 'teamMember'
  | 'teamInvitation'
  | 'genProject'
  | 'genProjectMember'
  | 'genProjectConfig'
  | 'genTask';

interface RelationMeta {
  table: TableName;
  type: 'one' | 'many';
  localKey: string;
  foreignKey: string;
}

const RELATIONS: Record<TableName, Record<string, RelationMeta>> = {
  sysUser: {
    sessions: {
      table: 'sysUserSession',
      type: 'many',
      localKey: 'id',
      foreignKey: 'userId',
    },
    userRoles: {
      table: 'sysUserRole',
      type: 'many',
      localKey: 'id',
      foreignKey: 'userId',
    },
    teamMemberships: {
      table: 'teamMember',
      type: 'many',
      localKey: 'id',
      foreignKey: 'userId',
    },
    projectMembers: {
      table: 'genProjectMember',
      type: 'many',
      localKey: 'id',
      foreignKey: 'userId',
    },
  },
  sysUserSession: {
    user: {
      table: 'sysUser',
      type: 'one',
      localKey: 'userId',
      foreignKey: 'id',
    },
  },
  sysRole: {
    permissions: {
      table: 'sysRolePermission',
      type: 'many',
      localKey: 'id',
      foreignKey: 'roleId',
    },
    users: {
      table: 'sysUserRole',
      type: 'many',
      localKey: 'id',
      foreignKey: 'roleId',
    },
  },
  sysPermission: {
    parent: {
      table: 'sysPermission',
      type: 'one',
      localKey: 'parentId',
      foreignKey: 'id',
    },
    children: {
      table: 'sysPermission',
      type: 'many',
      localKey: 'id',
      foreignKey: 'parentId',
    },
    roles: {
      table: 'sysRolePermission',
      type: 'many',
      localKey: 'id',
      foreignKey: 'permissionId',
    },
  },
  sysRolePermission: {
    role: {
      table: 'sysRole',
      type: 'one',
      localKey: 'roleId',
      foreignKey: 'id',
    },
    permission: {
      table: 'sysPermission',
      type: 'one',
      localKey: 'permissionId',
      foreignKey: 'id',
    },
  },
  sysUserRole: {
    user: {
      table: 'sysUser',
      type: 'one',
      localKey: 'userId',
      foreignKey: 'id',
    },
    role: {
      table: 'sysRole',
      type: 'one',
      localKey: 'roleId',
      foreignKey: 'id',
    },
  },
  sysOperationLog: {
    actor: {
      table: 'sysUser',
      type: 'one',
      localKey: 'actorId',
      foreignKey: 'id',
    },
  },
  team: {
    owner: {
      table: 'sysUser',
      type: 'one',
      localKey: 'ownerId',
      foreignKey: 'id',
    },
    members: {
      table: 'teamMember',
      type: 'many',
      localKey: 'id',
      foreignKey: 'teamId',
    },
    invitations: {
      table: 'teamInvitation',
      type: 'many',
      localKey: 'id',
      foreignKey: 'teamId',
    },
    projects: {
      table: 'genProject',
      type: 'many',
      localKey: 'id',
      foreignKey: 'teamId',
    },
  },
  teamMember: {
    team: {
      table: 'team',
      type: 'one',
      localKey: 'teamId',
      foreignKey: 'id',
    },
    user: {
      table: 'sysUser',
      type: 'one',
      localKey: 'userId',
      foreignKey: 'id',
    },
  },
  teamInvitation: {
    team: {
      table: 'team',
      type: 'one',
      localKey: 'teamId',
      foreignKey: 'id',
    },
    inviter: {
      table: 'sysUser',
      type: 'one',
      localKey: 'inviterId',
      foreignKey: 'id',
    },
  },
  genProject: {
    owner: {
      table: 'sysUser',
      type: 'one',
      localKey: 'ownerId',
      foreignKey: 'id',
    },
    team: {
      table: 'team',
      type: 'one',
      localKey: 'teamId',
      foreignKey: 'id',
    },
    members: {
      table: 'genProjectMember',
      type: 'many',
      localKey: 'id',
      foreignKey: 'projectId',
    },
    configs: {
      table: 'genProjectConfig',
      type: 'many',
      localKey: 'id',
      foreignKey: 'projectId',
    },
    tasks: {
      table: 'genTask',
      type: 'many',
      localKey: 'id',
      foreignKey: 'projectId',
    },
  },
  genProjectMember: {
    project: {
      table: 'genProject',
      type: 'one',
      localKey: 'projectId',
      foreignKey: 'id',
    },
    user: {
      table: 'sysUser',
      type: 'one',
      localKey: 'userId',
      foreignKey: 'id',
    },
  },
  genProjectConfig: {
    project: {
      table: 'genProject',
      type: 'one',
      localKey: 'projectId',
      foreignKey: 'id',
    },
    creator: {
      table: 'sysUser',
      type: 'one',
      localKey: 'createdBy',
      foreignKey: 'id',
    },
  },
  genTask: {
    project: {
      table: 'genProject',
      type: 'one',
      localKey: 'projectId',
      foreignKey: 'id',
    },
    user: {
      table: 'sysUser',
      type: 'one',
      localKey: 'userId',
      foreignKey: 'id',
    },
  },
};

const COMPOUND_UNIQUE: Record<string, string[]> = {
  teamId_userId: ['teamId', 'userId'],
  projectId_userId: ['projectId', 'userId'],
  ownerId_code: ['ownerId', 'code'],
  projectId_configVersion: ['projectId', 'configVersion'],
};

const DEFAULTS: Partial<Record<TableName, () => Row>> = {
  sysUser: () => ({
    nickname: null,
    avatar: null,
    status: 'ACTIVE',
    lastLoginAt: null,
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  }),
  sysUserSession: () => ({
    deviceInfo: null,
    revokedAt: null,
    createdAt: new Date(),
  }),
  sysRole: () => ({
    description: null,
    status: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  }),
  sysPermission: () => ({
    parentId: null,
    path: null,
    method: null,
    sort: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  }),
  sysRolePermission: () => ({}),
  sysUserRole: () => ({}),
  sysOperationLog: () => ({
    actorId: null,
    resourceId: null,
    ip: null,
    userAgent: null,
    detail: null,
    createdAt: new Date(),
  }),
  team: () => ({
    description: null,
    avatar: null,
    status: 'ACTIVE',
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  }),
  teamMember: () => ({
    role: 'MEMBER',
    status: 'ACTIVE',
    joinedAt: null,
    createdAt: new Date(),
  }),
  teamInvitation: () => ({
    role: 'MEMBER',
    status: 'PENDING',
    acceptedAt: null,
    createdAt: new Date(),
  }),
  genProject: () => ({
    description: null,
    teamId: null,
    status: 'ACTIVE',
    currentVersionId: null,
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  }),
  genProjectMember: () => ({
    role: 'DEVELOPER',
    createdAt: new Date(),
  }),
  genProjectConfig: () => ({
    frontendConfig: {},
    backendConfig: {},
    databaseConfig: {},
    buildConfig: {},
    extraConfig: {},
    createdAt: new Date(),
  }),
  genTask: () => ({
    status: 'PENDING',
    configId: null,
    pluginSnapshot: [],
    templateSnapshot: [],
    progress: 0,
    errorMessage: null,
    startedAt: null,
    finishedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  }),
};

class FakeDelegate {
  constructor(
    private readonly db: FakePrisma,
    private readonly table: TableName,
  ) {}

  private rows(): Row[] {
    return this.db.tables[this.table];
  }

  async findUnique(args: { where: Where; select?: any; include?: any }): Promise<any> {
    const row = this.rows().find((item) => this.db.matchWhere(item, args?.where, this.table));
    return row ? this.db.project(this.table, row, args?.select, args?.include) : null;
  }

  async findFirst(args: {
    where?: Where;
    select?: any;
    include?: any;
    orderBy?: any;
  }): Promise<any> {
    let rows = this.rows().filter((item) => this.db.matchWhere(item, args?.where, this.table));
    if (args?.orderBy) rows = this.db.sortRows(rows, args.orderBy);
    const row = rows[0];
    return row ? this.db.project(this.table, row, args?.select, args?.include) : null;
  }

  async findMany(args?: {
    where?: Where;
    select?: any;
    include?: any;
    orderBy?: any;
    skip?: number;
    take?: number;
  }): Promise<any[]> {
    let rows = this.rows().filter((item) => this.db.matchWhere(item, args?.where, this.table));
    if (args?.orderBy) rows = this.db.sortRows(rows, args.orderBy);
    if (typeof args?.skip === 'number') rows = rows.slice(args.skip);
    if (typeof args?.take === 'number') rows = rows.slice(0, args.take);
    return rows.map((row) => this.db.project(this.table, row, args?.select, args?.include));
  }

  async count(args?: { where?: Where }): Promise<number> {
    return this.rows().filter((item) => this.db.matchWhere(item, args?.where, this.table)).length;
  }

  async create(args: { data: Row; select?: any; include?: any }): Promise<any> {
    const row = this.db.insert(this.table, args.data);
    return this.db.project(this.table, row, args.select, args.include);
  }

  async createMany(args: { data: Row[] }): Promise<{ count: number }> {
    for (const item of args.data) {
      this.db.insert(this.table, item);
    }
    return { count: args.data.length };
  }

  async update(args: { where: Where; data: Row; select?: any; include?: any }): Promise<any> {
    const row = this.rows().find((item) => this.db.matchWhere(item, args.where, this.table));
    if (!row) throw new Error(`Record not found in ${this.table}`);
    this.db.applyUpdate(row, args.data);
    return this.db.project(this.table, row, args.select, args.include);
  }

  async updateMany(args: { where?: Where; data: Row }): Promise<{ count: number }> {
    const targets = this.rows().filter((item) => this.db.matchWhere(item, args.where, this.table));
    for (const row of targets) this.db.applyUpdate(row, args.data);
    return { count: targets.length };
  }

  async delete(args: { where: Where; select?: any }): Promise<any> {
    const rows = this.rows();
    const index = rows.findIndex((item) => this.db.matchWhere(item, args.where, this.table));
    if (index < 0) throw new Error(`Record not found in ${this.table}`);
    const [removed] = rows.splice(index, 1);
    return removed ? this.db.project(this.table, removed, args.select) : null;
  }

  async deleteMany(args?: { where?: Where }): Promise<{ count: number }> {
    const rows = this.rows();
    const kept = rows.filter((item) => !this.db.matchWhere(item, args?.where, this.table));
    const removed = rows.length - kept.length;
    this.db.tables[this.table] = kept;
    return { count: removed };
  }
}

/**
 * 内存版 Prisma 替身，用于在没有 PostgreSQL 的环境下运行 e2e 测试。
 * 支持认证、RBAC、团队与项目模块实际用到的查询能力。
 */
export class FakePrisma {
  readonly tables: Record<TableName, Row[]> = {
    sysUser: [],
    sysUserSession: [],
    sysRole: [],
    sysPermission: [],
    sysRolePermission: [],
    sysUserRole: [],
    sysOperationLog: [],
    team: [],
    teamMember: [],
    teamInvitation: [],
    genProject: [],
    genProjectMember: [],
    genProjectConfig: [],
    genTask: [],
  };

  readonly sysUser: FakeDelegate;
  readonly sysUserSession: FakeDelegate;
  readonly sysRole: FakeDelegate;
  readonly sysPermission: FakeDelegate;
  readonly sysRolePermission: FakeDelegate;
  readonly sysUserRole: FakeDelegate;
  readonly sysOperationLog: FakeDelegate;
  readonly team: FakeDelegate;
  readonly teamMember: FakeDelegate;
  readonly teamInvitation: FakeDelegate;
  readonly genProject: FakeDelegate;
  readonly genProjectMember: FakeDelegate;
  readonly genProjectConfig: FakeDelegate;
  readonly genTask: FakeDelegate;

  connectCount = 0;
  disconnectCount = 0;

  constructor() {
    this.sysUser = new FakeDelegate(this, 'sysUser');
    this.sysUserSession = new FakeDelegate(this, 'sysUserSession');
    this.sysRole = new FakeDelegate(this, 'sysRole');
    this.sysPermission = new FakeDelegate(this, 'sysPermission');
    this.sysRolePermission = new FakeDelegate(this, 'sysRolePermission');
    this.sysUserRole = new FakeDelegate(this, 'sysUserRole');
    this.sysOperationLog = new FakeDelegate(this, 'sysOperationLog');
    this.team = new FakeDelegate(this, 'team');
    this.teamMember = new FakeDelegate(this, 'teamMember');
    this.teamInvitation = new FakeDelegate(this, 'teamInvitation');
    this.genProject = new FakeDelegate(this, 'genProject');
    this.genProjectMember = new FakeDelegate(this, 'genProjectMember');
    this.genProjectConfig = new FakeDelegate(this, 'genProjectConfig');
    this.genTask = new FakeDelegate(this, 'genTask');
  }

  onModuleInit(): void {
    void this.$connect();
  }

  onModuleDestroy(): void {
    void this.$disconnect();
  }

  async $connect(): Promise<void> {
    this.connectCount += 1;
  }

  async $disconnect(): Promise<void> {
    this.disconnectCount += 1;
  }

  async $queryRaw(): Promise<Array<Record<string, number>>> {
    return [{ '?column?': 1 }];
  }

  async $transaction(input: unknown): Promise<unknown> {
    if (typeof input === 'function') {
      return (input as (tx: FakePrisma) => Promise<unknown>)(this);
    }
    return Promise.all(input as Promise<unknown>[]);
  }

  insert(table: TableName, data: Row): Row {
    const row = {
      ...(DEFAULTS[table]?.() ?? {}),
      ...data,
      id: typeof data.id === 'string' ? data.id : randomUUID(),
    };
    this.tables[table].push(row);
    return row;
  }

  applyUpdate(row: Row, data: Row): void {
    for (const [key, value] of Object.entries(data)) {
      if (value && typeof value === 'object' && !(value instanceof Date)) {
        const operations = value as Record<string, unknown>;
        if ('increment' in operations) {
          row[key] = Number(row[key] ?? 0) + Number(operations.increment);
          continue;
        }
      }
      row[key] = value;
    }
  }

  matchWhere(row: Row, where?: Where, table?: TableName): boolean {
    if (!where) return true;
    for (const [key, cond] of Object.entries(where)) {
      if (key === 'OR') {
        const list = cond as Where[];
        if (!list.some((item) => this.matchWhere(row, item, table))) return false;
        continue;
      }
      if (key === 'AND') {
        const list = Array.isArray(cond) ? (cond as Where[]) : [cond as Where];
        if (!list.every((item) => this.matchWhere(row, item, table))) return false;
        continue;
      }
      if (key === 'NOT') {
        const list = Array.isArray(cond) ? (cond as Where[]) : [cond as Where];
        if (list.some((item) => this.matchWhere(row, item, table))) return false;
        continue;
      }
      const relation = table ? RELATIONS[table]?.[key] : undefined;
      if (relation) {
        if (!this.matchRelation(row, relation, cond)) return false;
        continue;
      }
      const compoundFields = COMPOUND_UNIQUE[key];
      if (compoundFields && cond && typeof cond === 'object') {
        const obj = cond as Where;
        if (!compoundFields.every((field) => this.matchValue(row[field], obj[field]))) {
          return false;
        }
        continue;
      }
      if (!this.matchValue(row[key], cond)) return false;
    }
    return true;
  }

  private matchRelation(row: Row, relation: RelationMeta, cond: unknown): boolean {
    const rows = this.tables[relation.table];
    if (relation.type === 'one') {
      const target = rows.find((item) => item[relation.foreignKey] === row[relation.localKey]);
      if (!target) return false;
      if (!cond || typeof cond !== 'object') return true;
      return this.matchWhere(target, cond as Where, relation.table);
    }

    const targets = rows.filter((item) => item[relation.foreignKey] === row[relation.localKey]);
    if (!cond || typeof cond !== 'object') return targets.length > 0;
    const c = cond as Where;
    if ('some' in c || 'every' in c || 'none' in c) {
      if ('some' in c) {
        return targets.some((item) => this.matchWhere(item, c.some as Where, relation.table));
      }
      if ('every' in c) {
        return targets.every((item) => this.matchWhere(item, c.every as Where, relation.table));
      }
      return !targets.some((item) => this.matchWhere(item, c.none as Where, relation.table));
    }
    return targets.some((item) => this.matchWhere(item, c, relation.table));
  }

  private matchValue(value: unknown, cond: unknown): boolean {
    if (cond === null) return value === null || value === undefined;
    if (cond === undefined) return true;
    if (cond instanceof Date) {
      return value instanceof Date && value.getTime() === cond.getTime();
    }
    if (typeof cond === 'object') {
      const c = cond as Record<string, unknown>;
      if ('equals' in c) {
        return this.matchValue(value, c.equals);
      }
      if ('in' in c) {
        const list = c.in as unknown[];
        if (!list.some((item) => item === value)) return false;
      }
      if ('notIn' in c) {
        const list = c.notIn as unknown[];
        if (list.some((item) => item === value)) return false;
      }
      if ('not' in c) {
        const notValue = c.not;
        if (notValue === null) {
          if (value === null || value === undefined) return false;
        } else if (
          notValue instanceof Date &&
          value instanceof Date &&
          value.getTime() === notValue.getTime()
        ) {
          return false;
        } else if (value === notValue) {
          return false;
        }
      }
      if ('gt' in c) {
        const gt = c.gt;
        if (gt instanceof Date) {
          if (!(value instanceof Date) || value.getTime() <= gt.getTime()) {
            return false;
          }
        } else if (!(typeof value === 'number' && value > Number(gt))) {
          return false;
        }
      }
      if ('gte' in c) {
        const gte = c.gte;
        if (gte instanceof Date) {
          if (!(value instanceof Date) || value.getTime() < gte.getTime()) {
            return false;
          }
        } else if (!(typeof value === 'number' && value >= Number(gte))) {
          return false;
        }
      }
      if ('lt' in c) {
        const lt = c.lt;
        if (lt instanceof Date) {
          if (!(value instanceof Date) || value.getTime() >= lt.getTime()) {
            return false;
          }
        } else if (!(typeof value === 'number' && value < Number(lt))) {
          return false;
        }
      }
      if ('contains' in c) {
        if (typeof value !== 'string') return false;
        if (!value.toLowerCase().includes(String(c.contains).toLowerCase())) {
          return false;
        }
      }
      return true;
    }
    if (cond instanceof Date) {
      return value instanceof Date && value.getTime() === cond.getTime();
    }
    return value === cond;
  }

  sortRows(rows: Row[], orderBy: any): Row[] {
    const orders: Array<Record<string, string>> = Array.isArray(orderBy) ? orderBy : [orderBy];
    return [...rows].sort((a, b) => {
      for (const order of orders) {
        const entry = Object.entries(order)[0];
        if (!entry) continue;
        const [field, direction] = entry;
        const av = a[field];
        const bv = b[field];
        let cmp = 0;
        if (av instanceof Date && bv instanceof Date) {
          cmp = av.getTime() - bv.getTime();
        } else if (typeof av === 'number' && typeof bv === 'number') {
          cmp = av - bv;
        } else {
          cmp = String(av ?? '').localeCompare(String(bv ?? ''));
        }
        if (cmp !== 0) return direction === 'desc' ? -cmp : cmp;
      }
      return 0;
    });
  }

  project(table: TableName, row: Row, select?: any, include?: any): any {
    let result: Row = {};
    if (select) {
      for (const [key, value] of Object.entries(select)) {
        if (value === false) continue;
        if (key === '_count') {
          const countSelect = ((value as Row)?.select ?? {}) as Record<string, boolean>;
          const counts: Record<string, number> = {};
          for (const [relKey, enabled] of Object.entries(countSelect)) {
            if (!enabled) continue;
            const relation = RELATIONS[table][relKey];
            counts[relKey] = relation
              ? this.tables[relation.table].filter(
                  (item) => item[relation.foreignKey] === row[relation.localKey],
                ).length
              : 0;
          }
          result._count = counts;
          continue;
        }
        const relation = RELATIONS[table]?.[key];
        if (relation) {
          result[key] = this.resolveRelation(row, relation, value);
          continue;
        }
        result[key] = row[key];
      }
    } else {
      result = { ...row };
    }

    if (include) {
      for (const [key, value] of Object.entries(include)) {
        if (value === false) continue;
        const relation = RELATIONS[table]?.[key];
        if (!relation) continue;
        result[key] = this.resolveRelation(row, relation, value === true ? undefined : value);
      }
    }

    return result;
  }

  private resolveRelation(row: Row, relation: RelationMeta, spec: unknown): unknown {
    const options =
      spec && typeof spec === 'object'
        ? (spec as { where?: Where; select?: any; include?: any })
        : undefined;

    if (relation.type === 'one') {
      const target = this.tables[relation.table].find(
        (item) => item[relation.foreignKey] === row[relation.localKey],
      );
      if (!target) return null;
      if (options?.where && !this.matchWhere(target, options.where, relation.table)) return null;
      return this.project(relation.table, target, options?.select, options?.include);
    }

    let targets = this.tables[relation.table].filter(
      (item) => item[relation.foreignKey] === row[relation.localKey],
    );
    if (options?.where) {
      targets = targets.filter((item) => this.matchWhere(item, options.where, relation.table));
    }
    return targets.map((target) =>
      this.project(relation.table, target, options?.select, options?.include),
    );
  }
}
