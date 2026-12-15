/**
 * Response shapes, mirrored from project-management-platform-api/src/ProjectManagementPlatform.Core/DTOs.
 * Dates arrive as ISO strings. Enum fields arrive as their string names (see ./enums.ts).
 * Keep these in sync with the backend DTOs; do not add fields the API does not return.
 */
import type {
  PriorityName,
  ProjectStatusName,
  ProjectTypeName,
  RoleName,
  WorkItemStatusName,
  WorkItemTypeName,
} from "./enums";

export type Guid = string;
export type IsoDate = string;

export interface User {
  id: Guid;
  userName: string;
  email: string;
  fullName: string;
  role: RoleName;
  isActive: boolean;
  /** Whether the API emails this user (leave decisions, mentions…). Older API builds omit it. */
  emailNotificationsEnabled?: boolean;
}

export interface Project {
  id: Guid;
  /** Short unique key, e.g. "PMS". Prefixes every work item key ("PMS-142"). */
  key: string;
  name: string;
  clientName: string;
  projectManagerId: Guid;
  projectManagerName: string | null;
  startDate: IsoDate;
  endDate: IsoDate;
  projectType: ProjectTypeName;
  priority: PriorityName;
  status: ProjectStatusName;
  budget: number;
  budgetConsumed: number;
  isOnHold: boolean;
  isArchived: boolean;
}

export interface ProjectDashboard {
  projectId: Guid;
  projectName: string;
  overallProgressPercent: number;
  resourceUtilizationPercent: number;
  pendingTasks: number;
  openRisks: number;
  openIssues: number;
  upcomingMilestones: number;
  budgetConsumptionPercent: number;
  isOnHold: boolean;
}

export interface Milestone {
  id: Guid;
  projectId: Guid;
  releaseId: Guid | null;
  name: string;
  description: string | null;
  dueDate: IsoDate;
  status: string;
  completedDate: IsoDate | null;
}

export interface WorkItem {
  id: Guid;
  taskCode: string;
  title: string;
  description: string | null;
  itemType: WorkItemTypeName;
  status: WorkItemStatusName;
  /** ToDo, InProgress or Done (added by the conventions API; derive with statusCategory() if missing). */
  statusCategory?: string;
  /** How a finished item ended; null unless the item is Done. */
  resolution?: string | null;
  priority: PriorityName;
  projectId: Guid;
  parentId: Guid | null;
  assigneeId: Guid | null;
  assigneeName: string | null;
  sprintId: Guid | null;
  releaseId: Guid | null;
  startDate: IsoDate | null;
  dueDate: IsoDate | null;
  storyPoints: number | null;
  estimatedHours: number;
  actualHours: number;
  tags: string | null;
}

export interface Sprint {
  id: Guid;
  projectId: Guid;
  name: string;
  goal: string | null;
  startDate: IsoDate;
  endDate: IsoDate;
  capacityHours: number;
  status: string;
  workItemCount: number;
}

export interface Release {
  id: Guid;
  projectId: Guid;
  version: string;
  releaseDate: IsoDate;
  releaseStatus: string;
  deploymentStatus: string;
  productionDate: IsoDate | null;
}

export interface Risk {
  id: Guid;
  projectId: Guid;
  riskCode: string;
  description: string;
  impact: string;
  probability: string;
  mitigation: string | null;
  status: string;
}

export interface Issue {
  id: Guid;
  projectId: Guid;
  issueCode: string;
  description: string;
  ownerId: Guid | null;
  severity: string;
  dueDate: IsoDate | null;
  resolution: string | null;
  status: string;
}

export interface ChangeRequest {
  id: Guid;
  projectId: Guid;
  changeCode: string;
  requestor: string;
  description: string;
  impact: string | null;
  costImpact: number;
  scheduleImpactDays: number;
  approvalStatus: string;
}

export interface ChangeRequestTemplate {
  id: Guid;
  name: string;
  descriptionTemplate: string | null;
  impactTemplate: string | null;
}

export interface Approval {
  id: Guid;
  area: string;
  projectId: Guid;
  relatedEntityId: Guid | null;
  title: string;
  status: string;
  requestedById: Guid;
  approverId: Guid | null;
  comments: string | null;
  createdAt: IsoDate;
  decidedAt: IsoDate | null;
}

export interface DocumentVersion {
  id: Guid;
  version: string;
  filePath: string | null;
  changeNotes: string | null;
  uploadedById: Guid;
  createdAt: IsoDate;
}

export interface ProjectDocument {
  id: Guid;
  projectId: Guid;
  workItemId: Guid | null;
  fileName: string;
  category: string;
  version: string;
  isCheckedOut: boolean;
  checkedOutById: Guid | null;
  filePath: string | null;
  versions: DocumentVersion[];
}

export interface Dependency {
  id: Guid;
  sourceWorkItemId: Guid;
  targetWorkItemId: Guid;
  dependencyType: string;
}

export interface Comment {
  id: Guid;
  workItemId: Guid;
  authorId: Guid;
  commentText: string;
  createdAt: IsoDate;
}

export interface Announcement {
  id: Guid;
  projectId: Guid | null;
  title: string;
  body: string;
  createdById: Guid;
  createdAt: IsoDate;
}

export interface Discussion {
  id: Guid;
  projectId: Guid;
  title: string;
  createdById: Guid;
  createdAt: IsoDate;
  messageCount: number;
  firstMessageText?: string | null;
  latestMessageText?: string | null;
  latestMessageAt?: IsoDate | null;
}

/** One message in a discussion thread. Plain text; the author is resolved from /users. */
export interface DiscussionMessage {
  id: Guid;
  discussionId: Guid;
  authorId: Guid;
  messageText: string | null;
  createdAt: IsoDate;
}

export interface ActivityLog {
  id: Guid;
  userId: Guid | null;
  entityType: string;
  entityId: Guid | null;
  action: string;
  details: string | null;
  createdAt: IsoDate;
}

export interface AppNotification {
  id: Guid;
  eventType: string;
  channel: string;
  title: string;
  message: string;
  isRead: boolean;
  relatedEntityId: Guid | null;
  relatedEntityType: string | null;
  createdAt: IsoDate;
}

export interface SearchResult {
  entityType: "Project" | "Task" | "Document" | "Risk" | "Issue" | "Employee" | string;
  entityId: Guid;
  title: string;
  summary: string | null;
}

export interface Resource {
  id: Guid;
  userId: Guid;
  fullName: string;
  skills: string | null;
  experienceYears: number;
  department: string | null;
  designation: string | null;
  isAvailable: boolean;
  isOnBench: boolean;
  certifications: string | null;
  totalAllocationPercent: number;
}

/** A leave request. `status` is the LeaveStatus name; "Planned" means waiting for a decision. */
export interface Leave {
  id: Guid;
  userId: Guid;
  userName?: string | null;
  fullName?: string | null;
  startDate: IsoDate;
  endDate: IsoDate;
  status: string;
  /** The requester's message. The API returns it as both `reason` and `message`. */
  reason: string | null;
  message?: string | null;
  /** The person the requester chose to approve it. Null on older requests, which any HR, PM or admin decides. */
  approverId?: Guid | null;
  approverName?: string | null;
  /** Why the approver approved, rejected or cancelled it. */
  decisionReason?: string | null;
  decidedById?: Guid | null;
  decidedAt?: IsoDate | null;
  createdAt?: IsoDate;
}

export interface PlanningPokerSession {
  id: Guid;
  workItemId: Guid;
  sprintId: Guid;
  status: string;
  finalPoints: number | null;
  voteCount: number;
  votes: { userId: Guid; points: number }[] | null;
}

export interface WorkflowTransition {
  id: Guid;
  fromStatus: string;
  toStatus: string;
  requiresApproval: boolean;
  allowedRole: string | null;
}

export interface Workflow {
  id: Guid;
  name: string;
  entityType: string;
  isDefault: boolean;
  isActive: boolean;
  transitions: WorkflowTransition[];
  /** Statuses the workflow uses, in board order, each with its group (conventions API). */
  statuses?: { name: string; category: string }[];
}

export interface RolePermission {
  id: Guid;
  role: string;
  resource: string;
  canCreate: boolean;
  canView: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canApprove: boolean;
}

export interface Integration {
  id: Guid;
  integrationType: string;
  name: string;
  isEnabled: boolean;
  status: string;
  configJson: string | null;
}

export interface ExecutiveDashboard {
  totalProjects: number;
  onTimeProjects: number;
  delayedProjects: number;
  budgetUtilizationPercent: number;
  resourceUtilizationPercent: number;
}

export interface ProjectManagerDashboard {
  projectId: Guid;
  projectName: string;
  projectHealth: string;
  scheduleVarianceDays: number;
  openRisks: number;
  openIssues: number;
}

export interface TeamDashboard {
  userId: Guid;
  assignedTasks: number;
  dueTasks: number;
  completedTasks: number;
}

export interface SprintCharts {
  sprintId: Guid;
  sprintName: string;
  capacityHours: number;
  committedHours: number;
  remainingHours: number;
  totalStoryPoints: number;
  completedStoryPoints: number;
  velocity: number;
  /** remainingHours is null for days still to come. */
  burndown: { date: IsoDate; remainingHours: number | null; idealRemainingHours: number }[];
  cumulativeFlowLabels: string[];
  cumulativeFlowCounts: Record<string, number>;
}

/** ProjectMemberDto. Roles come back as names; requests send UserRole numbers. */
export interface ProjectMember {
  id: Guid;
  projectId: Guid;
  userId: Guid;
  userName: string;
  fullName: string;
  email: string;
  globalRole: string;
  projectRole: string;
  assignedById: Guid | null;
  assignedAt: string;
}
