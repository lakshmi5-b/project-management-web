import {
  BellIcon,
  CalendarSlashIcon,
  ChartBarHorizontalIcon,
  ChartLineUpIcon,
  ChatsCircleIcon,
  ClipboardTextIcon,
  ClockCounterClockwiseIcon,
  FileTextIcon,
  FlowArrowIcon,
  FoldersIcon,
  GearSixIcon,
  UsersFourIcon,
  GitPullRequestIcon,
  HouseIcon,
  KanbanIcon,
  LightningIcon,
  MagnifyingGlassIcon,
  MegaphoneIcon,
  PlugsConnectedIcon,
  PulseIcon,
  RocketLaunchIcon,
  ShieldCheckIcon,
  ShieldWarningIcon,
  SquaresFourIcon,
  StackIcon,
  TreeStructureIcon,
  UsersThreeIcon,
  WarningOctagonIcon,
} from "@phosphor-icons/react";
import { phosphor, type AppIcon } from "./icons";

/**
 * Each area of the app has one icon and one colour, used by its sidebar entry and by its page title,
 * so people learn "red shield = risks" once and recognise it everywhere.
 */
export type SectionTone =
  | "brand"
  | "indigo"
  | "violet"
  | "sky"
  | "teal"
  | "emerald"
  | "amber"
  | "orange"
  | "red"
  | "rose"
  | "slate";

export interface Section {
  icon: AppIcon;
  tone: SectionTone;
}

export const SECTIONS = {
  home: { icon: phosphor(HouseIcon), tone: "brand" },
  projects: { icon: phosphor(FoldersIcon), tone: "indigo" },
  dashboards: { icon: phosphor(SquaresFourIcon), tone: "violet" },
  approvals: { icon: phosphor(ClipboardTextIcon), tone: "emerald" },
  documents: { icon: phosphor(FileTextIcon), tone: "sky" },
  resources: { icon: phosphor(UsersThreeIcon), tone: "teal" },
  leave: { icon: phosphor(CalendarSlashIcon), tone: "sky" },
  announcements: { icon: phosphor(MegaphoneIcon), tone: "amber" },
  notifications: { icon: phosphor(BellIcon), tone: "rose" },
  search: { icon: phosphor(MagnifyingGlassIcon), tone: "brand" },
  users: { icon: phosphor(UsersThreeIcon), tone: "teal" },
  permissions: { icon: phosphor(ShieldCheckIcon), tone: "emerald" },
  workflows: { icon: phosphor(FlowArrowIcon), tone: "violet" },
  integrations: { icon: phosphor(PlugsConnectedIcon), tone: "orange" },
  audit: { icon: phosphor(ClockCounterClockwiseIcon), tone: "slate" },
  summary: { icon: phosphor(ChartLineUpIcon), tone: "brand" },
  backlog: { icon: phosphor(StackIcon), tone: "sky" },
  board: { icon: phosphor(KanbanIcon), tone: "indigo" },
  timeline: { icon: phosphor(ChartBarHorizontalIcon), tone: "rose" },
  items: { icon: phosphor(TreeStructureIcon), tone: "violet" },
  sprints: { icon: phosphor(LightningIcon), tone: "emerald" },
  releases: { icon: phosphor(RocketLaunchIcon), tone: "orange" },
  risks: { icon: phosphor(ShieldWarningIcon), tone: "red" },
  issues: { icon: phosphor(WarningOctagonIcon), tone: "amber" },
  changeRequests: { icon: phosphor(GitPullRequestIcon), tone: "violet" },
  discussions: { icon: phosphor(ChatsCircleIcon), tone: "teal" },
  activity: { icon: phosphor(PulseIcon), tone: "slate" },
  members: { icon: phosphor(UsersFourIcon), tone: "teal" },
  settings: { icon: phosphor(GearSixIcon), tone: "slate" },
} satisfies Record<string, Section>;

/** Gradient fills for icon tiles in page titles. Static strings so Tailwind keeps them. */
export const SECTION_GRADIENT: Record<SectionTone, string> = {
  brand: "from-[#3b36ff] to-brand-blue",
  indigo: "from-indigo-400 to-indigo-600",
  violet: "from-violet-400 to-violet-600",
  sky: "from-sky-400 to-sky-600",
  teal: "from-teal-400 to-teal-600",
  emerald: "from-emerald-400 to-emerald-600",
  amber: "from-amber-400 to-amber-600",
  orange: "from-orange-400 to-orange-600",
  red: "from-red-400 to-red-600",
  rose: "from-rose-400 to-rose-600",
  slate: "from-slate-400 to-slate-600",
};

const PROJECT_PAGE: Record<string, Section> = {
  summary: SECTIONS.summary,
  backlog: SECTIONS.backlog,
  board: SECTIONS.board,
  timeline: SECTIONS.timeline,
  items: SECTIONS.items,
  sprints: SECTIONS.sprints,
  releases: SECTIONS.releases,
  approvals: SECTIONS.approvals,
  risks: SECTIONS.risks,
  issues: SECTIONS.issues,
  "change-requests": SECTIONS.changeRequests,
  documents: SECTIONS.documents,
  discussions: SECTIONS.discussions,
  activity: SECTIONS.activity,
  members: SECTIONS.members,
  settings: SECTIONS.settings,
};

const GLOBAL_PAGE: Record<string, Section> = {
  "/": SECTIONS.home,
  "/projects": SECTIONS.projects,
  "/dashboards": SECTIONS.dashboards,
  "/approvals": SECTIONS.approvals,
  "/documents": SECTIONS.documents,
  "/resources": SECTIONS.resources,
  "/leave": SECTIONS.leave,
  "/announcements": SECTIONS.announcements,
  "/notifications": SECTIONS.notifications,
  "/search": SECTIONS.search,
  "/admin/users": SECTIONS.users,
  "/admin/permissions": SECTIONS.permissions,
  "/admin/workflows": SECTIONS.workflows,
  "/admin/integrations": SECTIONS.integrations,
  "/admin/audit": SECTIONS.audit,
};

const PROJECT_PATH = /^\/projects\/[0-9a-f-]{36}\/([a-z-]+)/i;

/** The section a page belongs to, from its path; null for pages outside the main areas (item pages). */
export function sectionForPath(pathname: string): Section | null {
  const project = PROJECT_PATH.exec(pathname);
  if (project) return PROJECT_PAGE[project[1]] ?? null;
  return GLOBAL_PAGE[pathname.replace(/\/+$/, "") || "/"] ?? null;
}
