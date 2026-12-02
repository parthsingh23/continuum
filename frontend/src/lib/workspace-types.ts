export type WorkspaceTask = {
  id: string;
  title: string;
  completed: boolean;
};

export type WorkspaceContext = {
  activePanel: "workspace" | "activity" | "recovery";
  workflowStage: "draft" | "in-progress" | "review";
  selectedComponents: string[];
  navigationPath: string[];
  unsavedDraft: string;
  temporaryCalculation: {
    expression: string;
    result: string;
  };
  lastFocusedField: string;
  inProgressAction: { label: string; currentStep: number; totalSteps: number };
};

export type Workspace = {
  id: string;
  title: string;
  note: string;
  tasks: WorkspaceTask[];
  context?: WorkspaceContext;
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
  state: { note: string; tasks: WorkspaceTask[]; context?: WorkspaceContext };
  queuedAt: string;
};
