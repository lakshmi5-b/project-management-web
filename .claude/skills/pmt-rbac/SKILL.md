---
name: pmt-rbac
description: Role-based access in the PMT frontend, aligned to the PMS backend — the five roles (Administrator, ProjectManager, TeamLead, TeamMember, Stakeholder) from the JWT, the backend's role × resource permission matrix (create/view/edit/delete/approve), role-only endpoints, the can() helper and <Can> component, hiding vs disabling UI. Use when adding any action button, route, menu item, form, or data read that depends on who the user is.
---

# Role-based access (RPT-05, ADM-04, §5)

## What the backend gives us
- **One role per user**, in the login response (`role`) and the JWT `role` claim.
- **Permission matrix** `RolePermissionDto { role; resource; canCreate; canView; canEdit; canDelete; canApprove }`
  for resources `Project, WorkItem, Sprint, Risk, Issue, Document, ChangeRequest, Approval`.
  But `/api/permissions` is **Administrator-only**, so other users can't read their own rows.
  Seed data only has rows for Administrator, ProjectManager and TeamMember.
- **Enforced by the backend today**: only `[Authorize]` (any logged-in user) plus these role gates:

  | Endpoint | Roles |
  |---|---|
  | `/api/permissions/*` | Administrator |
  | `DELETE /api/users/{id}` | Administrator |
  | `POST /api/workflows` | Administrator |
  | `PUT /api/integrations`, `PUT /api/integrations/ai` | Administrator |
  | `POST /api/projects/{id}/archive` | Administrator, ProjectManager |

  Everything else is open to every signed-in role at the API. The UI rules below are presentation,
  **not security** — flag to the backend team when a feature needs a real server check.

## Frontend model
`src/lib/auth/permissions.ts`:
```ts
export type Resource = "Project" | "WorkItem" | "Sprint" | "Risk" | "Issue" | "Document" | "ChangeRequest" | "Approval"
  | "Release" | "Milestone" | "Resource" | "User" | "Workflow" | "Integration";
export type Action = "create" | "view" | "edit" | "delete" | "approve";
export function can(role: UserRole, resource: Resource, action: Action): boolean;
```
- `can()` reads a **role → resource → actions** table that mirrors the backend seed, with the BRD
  filling the gaps (TeamLead, Stakeholder, and resources the backend doesn't list):

  | Role | Rule |
  |---|---|
  | Administrator | everything |
  | ProjectManager | everything except delete Approval; plus Release, Milestone, Resource (allocate) |
  | TeamLead | as TeamMember + create/edit Sprint, assign WorkItem, approve WorkItem, close UserStory/Epic/Feature (TSK-08) |
  | TeamMember | view all; create WorkItem, Document, Issue; edit WorkItem, Document |
  | Stakeholder | view only (Project, reports, deliverables); approve Approval when they are the approver |

- When an Administrator edits the matrix in the Admin › Permissions screen, that only changes the
  backend rows; non-admin sessions keep using the table above until the backend exposes
  "my permissions". Keep the table in one file so swapping it for an API call later is one change.
- Role-only screens (Admin menu, archive project) use the endpoint table above exactly.

## Usage
```tsx
// server component or layout
const session = await requireSession();           // from the auth cookie, see pmt-data-layer
if (!can(session.role, "Project", "create")) forbidden();

// client
<Can resource="WorkItem" action="edit">
  <AssigneePicker ... />
</Can>
```
- `useSession()` / `useCan(resource, action)` read from a provider hydrated by the `(app)` layout.
- **Hide** what the role can never do (Admin nav for a TeamMember).
- **Disable with a tooltip** when the role could, but a rule blocks it now ("Only the Team Lead can
  close this story", "Checked out by Priya").
- Stakeholder views are read-only: no inline editors, drag disabled.
- Approvals: show Approve / Reject / Return only to the `approverId` of that approval.

## Navigation by role (from the backend UI guide)
- Administrator: Users, Permissions, Workflows, Integrations (+ everything)
- ProjectManager: Projects, Releases, Milestones, Resources, Approvals
- TeamLead / TeamMember: My Work, Board, Backlog, Documents
- Stakeholder: Dashboards and read-only project views

## Checklist for a new feature
1. Which resource + action gates it? Is there a backend role gate? Match it.
2. Page checks `can()` server-side and calls `forbidden()` / `notFound()` (check Next docs for availability).
3. Buttons wrapped in `<Can>`; disabled states carry a reason.
4. 403 from the API → "You don't have access" message, not a crash.
5. Test with an allowed and a denied role (seed users: admin, pm, member).
