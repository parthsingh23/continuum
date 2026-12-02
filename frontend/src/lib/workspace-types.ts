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
};

export type WorkspaceBackup = {
  schemaVersion: 1;
  exportedAt: string;
  workspaces: Workspace[];
};
