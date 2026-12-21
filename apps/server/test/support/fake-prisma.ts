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
  | 'sysOperationLog';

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
};

class FakeDelegate {
  constructor(
    private readonly db: FakePrisma,
    private readonly table: TableName,
  ) {}

  private rows(): Row[] {
    return this.db.tables[this.table];
  }

  async findUnique(args: { where: Where; select?: any }): Promise<any> {
    const row = this.rows().find((item) => this.db.matchWhere(item, args?.where));
    return row ? this.db.project(this.table, row, args?.select) : null;
  }

  async findFirst(args: { where?: Where; select?: any; orderBy?: any }): Promise<any> {
    let rows = this.rows().filter((item) => this.db.matchWhere(item, args?.where));
    if (args?.orderBy) rows = this.db.sortRows(rows, args.orderBy);
    const row = rows[0];
    return row ? this.db.project(this.table, row, args?.select) : null;
  }

  async findMany(args?: {
    where?: Where;
    select?: any;
    orderBy?: any;
    skip?: number;
    take?: number;
  }): Promise<any[]> {
    let rows = this.rows().filter((item) => this.db.matchWhere(item, args?.where));
    if (args?.orderBy) rows = this.db.sortRows(rows, args.orderBy);
    if (typeof args?.skip === 'number') rows = rows.slice(args.skip);
    if (typeof args?.take === 'number') rows = rows.slice(0, args.take);
    return rows.map((row) => this.db.project(this.table, row, args?.select));
  }

  async count(args?: { where?: Where }): Promise<number> {
    return this.rows().filter((item) => this.db.matchWhere(item, args?.where)).length;
  }

  async create(args: { data: Row; select?: any }): Promise<any> {
    const row = this.db.insert(this.table, args.data);
    return this.db.project(this.table, row, args.select);
  }

  async createMany(args: { data: Row[] }): Promise<{ count: number }> {
    for (const item of args.data) {
      this.db.insert(this.table, item);
    }
    return { count: args.data.length };
  }

  async update(args: { where: Where; data: Row; select?: any }): Promise<any> {
    const row = this.rows().find((item) => this.db.matchWhere(item, args.where));
    if (!row) throw new Error(`Record not found in ${this.table}`);
    this.db.applyUpdate(row, args.data);
    return this.db.project(this.table, row, args.select);
  }

  async updateMany(args: { where?: Where; data: Row }): Promise<{ count: number }> {
    const targets = this.rows().filter((item) => this.db.matchWhere(item, args.where));
    for (const row of targets) this.db.applyUpdate(row, args.data);
    return { count: targets.length };
  }

  async delete(args: { where: Where; select?: any }): Promise<any> {
    const rows = this.rows();
    const index = rows.findIndex((item) => this.db.matchWhere(item, args.where));
    if (index < 0) throw new Error(`Record not found in ${this.table}`);
    const [removed] = rows.splice(index, 1);
    return removed ? this.db.project(this.table, removed, args.select) : null;
  }

  async deleteMany(args?: { where?: Where }): Promise<{ count: number }> {
    const rows = this.rows();
    const kept = rows.filter((item) => !this.db.matchWhere(item, args?.where));
    const removed = rows.length - kept.length;
    this.db.tables[this.table] = kept;
    return { count: removed };
  }
}

/**
 * 内存版 Prisma 替身，用于在没有 PostgreSQL 的环境下运行 e2e 测试。
 * 仅实现认证与 RBAC 模块实际用到的查询能力。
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
  };

  readonly sysUser: FakeDelegate;
  readonly sysUserSession: FakeDelegate;
  readonly sysRole: FakeDelegate;
  readonly sysPermission: FakeDelegate;
  readonly sysRolePermission: FakeDelegate;
  readonly sysUserRole: FakeDelegate;
  readonly sysOperationLog: FakeDelegate;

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

  matchWhere(row: Row, where?: Where): boolean {
    if (!where) return true;
    for (const [key, cond] of Object.entries(where)) {
      if (key === 'OR') {
        const list = cond as Where[];
        if (!list.some((item) => this.matchWhere(row, item))) return false;
        continue;
      }
      if (key === 'AND') {
        const list = Array.isArray(cond) ? (cond as Where[]) : [cond as Where];
        if (!list.every((item) => this.matchWhere(row, item))) return false;
        continue;
      }
      if (!this.matchValue(row[key], cond)) return false;
    }
    return true;
  }

  private matchValue(value: unknown, cond: unknown): boolean {
    if (cond === null) return value === null || value === undefined;
    if (cond instanceof Date) {
      return value instanceof Date && value.getTime() === cond.getTime();
    }
    if (typeof cond === 'object') {
      const c = cond as Record<string, unknown>;
      if ('in' in c) {
        const list = c.in as unknown[];
        if (!list.some((item) => item === value)) return false;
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
      if ('contains' in c) {
        if (typeof value !== 'string') return false;
        if (!value.toLowerCase().includes(String(c.contains).toLowerCase())) {
          return false;
        }
      }
      return true;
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

  project(table: TableName, row: Row, select?: any): any {
    if (!select) return { ...row };
    const result: Row = {};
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
      const relation = RELATIONS[table][key];
      if (relation) {
        const subSelect =
          value === true || value === undefined
            ? undefined
            : ((value as Row)?.select as Record<string, boolean> | undefined);
        if (relation.type === 'one') {
          const target = this.tables[relation.table].find(
            (item) => item[relation.foreignKey] === row[relation.localKey],
          );
          result[key] = target ? this.project(relation.table, target, subSelect) : null;
        } else {
          const targets = this.tables[relation.table].filter(
            (item) => item[relation.foreignKey] === row[relation.localKey],
          );
          result[key] = targets.map((target) => this.project(relation.table, target, subSelect));
        }
        continue;
      }
      result[key] = row[key];
    }
    return result;
  }
}
