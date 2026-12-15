"use client";

import {
  ArrowLeft,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Tooltip } from "@/components/ui/overlays";
import { useCan, useSession } from "@/features/auth/session-context";
import { useLeaveToReview } from "@/features/leave/api";
import { useNotifications } from "@/features/notifications/api";
import { PAGE_LABEL, useSavedViews, viewHref, viewPageOf, viewQuery } from "@/features/views/saved-views";
import { usePrefetchProject, useProject, useProjects } from "@/features/projects/api";
import { roleCan, type Capability } from "@/lib/auth/capabilities";
import type { AppIcon } from "@/lib/ui/icons";
import { SECTIONS, type SectionTone } from "@/lib/ui/sections";
import { cn } from "@/lib/utils";

type Tone = SectionTone;

/**
 * Icon tiles: each section has its own colour so the white sidebar scans quickly. Resting: soft tint
 * with a coloured icon. Hover: tint deepens and the tile lifts slightly. Current page: solid colour,
 * white icon. Static class strings so Tailwind keeps them.
 */
const TILE: Record<Tone, { rest: string; active: string }> = {
  brand: { rest: "bg-brand-50 text-brand-blue group-hover:bg-brand-100", active: "bg-brand-blue text-white" },
  indigo: { rest: "bg-indigo-50 text-indigo-600 group-hover:bg-indigo-100", active: "bg-indigo-600 text-white" },
  violet: { rest: "bg-violet-50 text-violet-600 group-hover:bg-violet-100", active: "bg-violet-600 text-white" },
  sky: { rest: "bg-sky-50 text-sky-600 group-hover:bg-sky-100", active: "bg-sky-600 text-white" },
  teal: { rest: "bg-teal-50 text-teal-600 group-hover:bg-teal-100", active: "bg-teal-600 text-white" },
  emerald: { rest: "bg-emerald-50 text-emerald-600 group-hover:bg-emerald-100", active: "bg-emerald-600 text-white" },
  amber: { rest: "bg-amber-50 text-amber-600 group-hover:bg-amber-100", active: "bg-amber-500 text-white" },
  orange: { rest: "bg-orange-50 text-orange-600 group-hover:bg-orange-100", active: "bg-orange-500 text-white" },
  red: { rest: "bg-red-50 text-red-600 group-hover:bg-red-100", active: "bg-red-600 text-white" },
  rose: { rest: "bg-rose-50 text-rose-600 group-hover:bg-rose-100", active: "bg-rose-600 text-white" },
  slate: { rest: "bg-slate-100 text-slate-600 group-hover:bg-slate-200", active: "bg-slate-700 text-white" },
};

function IconTile({ icon: Icon, tone, active }: { icon: AppIcon; tone: Tone; active: boolean }) {
  return (
    <span
      className={cn(
        "grid size-6 shrink-0 place-items-center rounded-[6px] transition-[background-color,transform,box-shadow] duration-150 group-hover:-translate-y-px",
        active ? cn(TILE[tone].active, "shadow-[0_2px_6px_-1px_rgb(9_19_37/0.25)]") : TILE[tone].rest,
      )}
      aria-hidden
    >
      <Icon className="size-4" />
    </span>
  );
}

interface NavItem {
  href: string;
  label: string;
  icon: AppIcon;
  tone?: Tone;
  exact?: boolean;
  cap?: Capability;
  badge?: number;
}

const PROJECT_PATH = /^\/projects\/([0-9a-f-]{36})(?:\/|$)/i;

export function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const pathname = usePathname();
  const projectId = PROJECT_PATH.exec(pathname)?.[1] ?? null;

  return (
    <nav
      aria-label="Primary"
      className="flex h-full flex-col border-r border-line bg-surface text-slate-700"
    >
      <div className={cn("flex h-12 shrink-0 items-center", collapsed ? "justify-center" : "justify-between px-4")}>
        {!collapsed && (
          <Link href="/" className="flex items-center" aria-label="Aapmor home">
            <Image src="/brand/aapmor-logo-transparent.svg" alt="Aapmor" width={112} height={28} className="h-6 w-auto" />
          </Link>
        )}
        <button
          type="button"
          onClick={onToggle}
          className="rounded p-1 text-slate-500 hover:bg-canvas hover:text-ink"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronsRight className="size-4" /> : <ChevronsLeft className="size-4" />}
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {projectId ? (
          <ProjectNav projectId={projectId} collapsed={collapsed} pathname={pathname} />
        ) : (
          <GlobalNav collapsed={collapsed} pathname={pathname} />
        )}
      </div>
    </nav>
  );
}

function GlobalNav({ collapsed, pathname }: { collapsed: boolean; pathname: string }) {
  const { data: notifications } = useNotifications();
  const unread = notifications?.filter((n) => !n.isRead).length ?? 0;
  const { data: projects } = useProjects();
  // Approvers see how many leave requests are waiting; nobody else can load that list.
  const canReviewLeave = useCan("leave.manage");
  // Anyone can be named as a leave approver, so everyone gets the count of requests waiting on them.
  const { data: leaveQueue } = useLeaveToReview(canReviewLeave);
  const pendingLeave = leaveQueue?.length ?? 0;

  const main: NavItem[] = [
    { href: "/", label: "For you", ...SECTIONS.home, exact: true },
    { href: "/projects", label: "Projects", ...SECTIONS.projects },
    { href: "/dashboards", label: "Dashboards", ...SECTIONS.dashboards, cap: "report.executive" },
    { href: "/approvals", label: "Approvals", ...SECTIONS.approvals },
    { href: "/documents", label: "Documents", ...SECTIONS.documents },
    { href: "/resources", label: "Resources", ...SECTIONS.resources },
    { href: "/leave", label: "Leave", ...SECTIONS.leave, badge: pendingLeave },
    { href: "/announcements", label: "Announcements", ...SECTIONS.announcements },
    { href: "/notifications", label: "Notifications", ...SECTIONS.notifications, badge: unread },
  ];
  const admin: NavItem[] = [
    { href: "/admin/users", label: "Users", ...SECTIONS.users, cap: "admin.users" },
    { href: "/admin/permissions", label: "Roles & permissions", ...SECTIONS.permissions, cap: "admin.permissions" },
    { href: "/admin/workflows", label: "Workflows", ...SECTIONS.workflows, cap: "admin.workflows" },
    { href: "/admin/integrations", label: "Integrations", ...SECTIONS.integrations, cap: "admin.integrations" },
    { href: "/admin/audit", label: "Audit log", ...SECTIONS.audit, cap: "admin.audit" },
  ];
  const recent = (projects ?? []).slice(0, 6);
  const prefetch = usePrefetchProject();

  return (
    <>
      <NavGroup items={main} collapsed={collapsed} pathname={pathname} />
      {!collapsed && recent.length > 0 && (
        <div className="mt-5">
          <GroupLabel>Recent projects</GroupLabel>
          <ul className="flex flex-col gap-px">
            {recent.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/projects/${p.id}/board`}
                  onMouseEnter={() => prefetch(p.id)}
                  onFocus={() => prefetch(p.id)}
                  className="flex h-8 items-center gap-2 rounded px-2 text-[13px] text-slate-700 hover:bg-canvas hover:text-ink"
                >
                  <ProjectGlyph name={p.name} />
                  <span className="truncate">{p.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <AdminGroup items={admin} collapsed={collapsed} pathname={pathname} />
    </>
  );
}

function AdminGroup({ items, collapsed, pathname }: { items: NavItem[]; collapsed: boolean; pathname: string }) {
  const isAdmin = useCan("admin.users");
  if (!isAdmin) return null;
  return (
    <div className="mt-5">
      {!collapsed && <GroupLabel>Administration</GroupLabel>}
      <NavGroup items={items} collapsed={collapsed} pathname={pathname} />
    </div>
  );
}

function ProjectNav({ projectId, collapsed, pathname }: { projectId: string; collapsed: boolean; pathname: string }) {
  const { data: project } = useProject(projectId);
  const base = `/projects/${projectId}`;

  const groups: { label: string; items: NavItem[] }[] = [
    {
      label: "Planning",
      items: [
        { href: `${base}/summary`, label: "Summary", ...SECTIONS.summary },
        { href: `${base}/backlog`, label: "Backlog", ...SECTIONS.backlog },
        { href: `${base}/board`, label: "Board", ...SECTIONS.board },
        { href: `${base}/timeline`, label: "Timeline", ...SECTIONS.timeline },
        { href: `${base}/items`, label: "All work", ...SECTIONS.items },
        { href: `${base}/sprints`, label: "Sprint reports", ...SECTIONS.sprints },
      ],
    },
    {
      label: "Delivery",
      items: [
        { href: `${base}/releases`, label: "Releases & milestones", ...SECTIONS.releases },
        { href: `${base}/approvals`, label: "Approvals", ...SECTIONS.approvals },
      ],
    },
    {
      label: "Governance",
      items: [
        { href: `${base}/risks`, label: "Risks", ...SECTIONS.risks },
        { href: `${base}/issues`, label: "Issues", ...SECTIONS.issues },
        { href: `${base}/change-requests`, label: "Change requests", ...SECTIONS.changeRequests },
      ],
    },
    {
      label: "Workspace",
      items: [
        { href: `${base}/documents`, label: "Documents", ...SECTIONS.documents },
        { href: `${base}/discussions`, label: "Discussions", ...SECTIONS.discussions },
        { href: `${base}/activity`, label: "Activity", ...SECTIONS.activity },
        { href: `${base}/members`, label: "Members", ...SECTIONS.members },
        { href: `${base}/settings`, label: "Project settings", ...SECTIONS.settings },
      ],
    },
  ];

  return (
    <>
      <Link
        href="/projects"
        className={cn(
          "mb-2 flex h-8 items-center gap-2 rounded px-2 text-[13px] text-slate-500 hover:bg-canvas hover:text-ink",
          collapsed && "justify-center px-0",
        )}
        aria-label="All projects"
      >
        <ArrowLeft className="size-4" />
        {!collapsed && "All projects"}
      </Link>
      {!collapsed && (
        <div className="mb-3 flex items-center gap-2.5 px-2">
          {project ? (
            <>
              <ProjectGlyph name={project.name} large />
              <div className="min-w-0">
                <p className="truncate text-[14px] font-semibold text-ink">{project.name}</p>
                <p className="truncate text-xs text-slate-500">
                  {project.key && <span className="mr-1.5 font-semibold tabular-nums text-slate-600">{project.key}</span>}
                  {project.clientName}
                </p>
              </div>
            </>
          ) : (
            <div className="flex w-full items-center gap-2.5" aria-busy="true" aria-label="Loading project">
              <span className="size-8 shrink-0 animate-pulse rounded bg-slate-200" />
              <div className="flex flex-1 flex-col gap-1.5">
                <span className="h-3 w-3/4 animate-pulse rounded bg-slate-200" />
                <span className="h-2.5 w-1/2 animate-pulse rounded bg-slate-200" />
              </div>
            </div>
          )}
        </div>
      )}
      {groups.map((g) => (
        <div key={g.label} className="mt-3 first-of-type:mt-0">
          {!collapsed && <GroupLabel>{g.label}</GroupLabel>}
          <NavGroup items={g.items} collapsed={collapsed} pathname={pathname} />
        </div>
      ))}
      {!collapsed && <SavedViewsNav projectId={projectId} pathname={pathname} />}
    </>
  );
}

const VIEW_ICON = { board: SECTIONS.board.icon, backlog: SECTIONS.backlog.icon, items: SECTIONS.items.icon } as const;

/** This project's saved views, one click from anywhere in the project. Hidden until there are some. */
function SavedViewsNav({ projectId, pathname }: { projectId: string; pathname: string }) {
  const { id: userId } = useSession();
  const params = useSearchParams();
  const views = useSavedViews(userId).filter((v) => v.projectId === projectId);
  if (views.length === 0) return null;
  const here = viewPageOf(pathname);
  const query = viewQuery(params);
  return (
    <div className="mt-3">
      <GroupLabel>Saved views</GroupLabel>
      <ul className="flex flex-col gap-px">
        {views.map((v) => {
          const active = here?.page === v.page && query === v.query;
          const Icon = VIEW_ICON[v.page];
          return (
            <li key={v.id}>
              <Link
                href={viewHref(v)}
                aria-current={active ? "page" : undefined}
                title={`${v.name} (${PAGE_LABEL[v.page]})`}
                className={cn(
                  "group relative flex h-9 items-center gap-2.5 rounded-card px-1.5 text-[13px] transition-colors",
                  active ? "bg-canvas font-semibold text-ink" : "text-slate-700 hover:bg-canvas hover:text-ink",
                )}
              >
                <IconTile icon={Icon} tone="brand" active={active} />
                <span className="truncate">{v.name}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function NavGroup({ items, collapsed, pathname }: { items: NavItem[]; collapsed: boolean; pathname: string }) {
  return (
    <ul className="flex flex-col gap-px">
      {items.map((item) => (
        <NavLink key={item.href} item={item} collapsed={collapsed} pathname={pathname} />
      ))}
    </ul>
  );
}

function NavLink({ item, collapsed, pathname }: { item: NavItem; collapsed: boolean; pathname: string }) {
  const { role } = useSession();
  if (item.cap && !roleCan(role, item.cap)) return null;
  const active = item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
  const Icon = item.icon;
  const link = (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex h-9 items-center gap-2.5 rounded-card px-1.5 text-[13px] transition-colors",
        active ? "bg-canvas font-semibold text-ink" : "text-slate-700 hover:bg-canvas hover:text-ink",
        collapsed && "justify-center px-0",
      )}
    >
      <IconTile icon={Icon} tone={item.tone ?? "slate"} active={active} />
      {!collapsed && <span className="truncate">{item.label}</span>}
      {!collapsed && !!item.badge && (
        <span className="ml-auto rounded-full bg-brand-blue px-1.5 text-[11px] font-semibold leading-4 text-white">
          {item.badge > 99 ? "99+" : item.badge}
        </span>
      )}
      {collapsed && <span className="sr-only">{item.label}</span>}
    </Link>
  );
  return <li>{collapsed ? <Tooltip content={item.label} side="right">{link}</Tooltip> : link}</li>;
}

function GroupLabel({ children }: { children: React.ReactNode }) {
  return <p className="mb-1 px-2 text-[12px] font-medium text-slate-500">{children}</p>;
}

const glyphColors = ["bg-sky-600", "bg-emerald-600", "bg-violet-600", "bg-amber-600", "bg-rose-600", "bg-teal-600"];

export function ProjectGlyph({ name, large }: { name: string; large?: boolean }) {
  const letters = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  const color = glyphColors[(name.charCodeAt(0) || 0) % glyphColors.length];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded font-semibold text-white",
        color,
        large ? "size-8 text-xs" : "size-5 text-[9px]",
      )}
      aria-hidden
    >
      {letters || "·"}
    </span>
  );
}
