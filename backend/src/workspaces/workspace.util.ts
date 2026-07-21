/** Workspace 纯函数：命名、头像、席位、角色权限 */

export type WorkspaceMemberRole = 'OWNER' | 'ADMIN' | 'MEMBER' | 'GUEST';
export type WorkspaceMemberStatus = 'ACTIVE' | 'INVITED' | 'DISABLED';

export type PermissionFlags = {
  modelAccess?: boolean;
  imageGen?: boolean;
  fileUpload?: boolean;
  apiCall?: boolean;
  viewUsage?: boolean;
  [key: string]: boolean | undefined;
};

const NAME_WORDS_A = [
  'Nova',
  'Aether',
  'Quantum',
  'Lumen',
  'Pulse',
  'Nexus',
  'Vertex',
  'Orbit',
  'Spark',
  'Echo',
  'Prism',
  'Flux',
  'Cipher',
  'Astra',
  'Helix',
];

const NAME_WORDS_B = [
  'Forge',
  'Labs',
  'Studio',
  'Hub',
  'Core',
  'Cloud',
  'Stack',
  'Works',
  'Nest',
  'Base',
  'Grid',
  'Node',
  'Field',
  'Peak',
  'Bridge',
];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]!;
}

/** 两个英文词 + " AI Workspace" */
export function randomWorkspaceName(): string {
  return `${pick(NAME_WORDS_A)} ${pick(NAME_WORDS_B)} AI Workspace`;
}

/** DiceBear shapes 默认头像 */
export function defaultWorkspaceAvatar(name: string): string {
  return `https://api.dicebear.com/7.x/shapes/svg?seed=${encodeURIComponent(name)}`;
}

/** 活跃成员是否已占满席位 */
export function isSeatFull(activeMembers: number, seatCount: number): boolean {
  return activeMembers >= seatCount;
}

export function remainingSeats(activeMembers: number, seatCount: number): number {
  return Math.max(0, seatCount - activeMembers);
}

export function canManageMembers(role: string): boolean {
  return role === 'OWNER' || role === 'ADMIN';
}

export function canEditSettings(role: string): boolean {
  return role === 'OWNER' || role === 'ADMIN';
}

export function canExportWorkspace(role: string): boolean {
  return role === 'OWNER';
}

export function canDeleteWorkspace(role: string): boolean {
  return role === 'OWNER';
}

/** OWNER/ADMIN 默认可看；MEMBER 看 flags.viewUsage */
export function canViewUsage(role: string, flags?: PermissionFlags | null): boolean {
  if (role === 'OWNER' || role === 'ADMIN') return true;
  if (flags && flags.viewUsage === true) return true;
  return false;
}

export function parsePermissionFlags(raw: string | null | undefined): PermissionFlags {
  if (!raw) return {};
  try {
    const obj = JSON.parse(raw) as PermissionFlags;
    return obj && typeof obj === 'object' ? obj : {};
  } catch {
    return {};
  }
}

/** 创建工作空间时写入的默认角色权限 */
export function defaultRolePermissionFlags(
  role: 'OWNER' | 'ADMIN' | 'MEMBER',
): PermissionFlags {
  if (role === 'OWNER' || role === 'ADMIN') {
    return {
      modelAccess: true,
      imageGen: true,
      fileUpload: true,
      apiCall: true,
      viewUsage: true,
    };
  }
  return {
    modelAccess: true,
    imageGen: true,
    fileUpload: true,
    apiCall: true,
    viewUsage: false,
  };
}

export function rolePermissionKey(role: string): string {
  return `role:${role}`;
}