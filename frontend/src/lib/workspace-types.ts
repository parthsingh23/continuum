export type WorkspaceTask = {
  id: string;
  title: string;
  completed: boolean;
};

export type Workspace = {
  id: string;
  title: string;
  note: string;
  tasks: WorkspaceTask[];
  createdAt: string;
  updatedAt: string;
  remoteId?: string;
  remoteVersion?: number;
};

export type WorkspaceBackup = {
  schemaVersion: 1;
  exportedAt: string;
  workspaces: Workspace[];
};

export type PendingSync = {
  workspaceId: string;
  operationId: string;
  expectedVersion: number;
  title: string;
  state: { note: string; tasks: WorkspaceTask[] };
  queuedAt: string;
};
