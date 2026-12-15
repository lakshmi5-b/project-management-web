# Requirement traceability matrix

Backend availability is taken from the actual service code, not the API README.
Frontend status is **Not started** for everything. The frontend is still the starter template.

Legend: **Implemented** = API supports it fully · **Partial** = usable but incomplete ·
**Missing** = no API · **Backend change** = needs backend work to meet the BRD · **Clarify** = BRD open question blocks it.
Priority: P1 = Foundation, P2 = Planning & delivery, P3 = Governance/resources, P4 = Collaboration, P5 = Advanced (BRD §16 grouping).

| Req ID | Module | Requirement | Backend availability | Frontend | Dependencies | Priority |
|---|---|---|---|---|---|---|
| ADM-01 | Admin | Onboard / delete users | **Partial** — delete (admin). Onboarding only via anonymous register (S1). No edit/role change/deactivate. **Backend change** | Not started | Auth | P1 |
| ADM-02 | Admin | Create / archive projects | **Implemented** — archive is role-gated; create is open to any role | Not started | — | P1 |
| ADM-03 | Admin | Configure workflows | **Partial** — list + create only, not enforced. **Backend change** | Not started | TSK-07 | P2 |
| ADM-04 | Admin | Manage permissions | **Partial** — role×resource matrix editable, never enforced. **Backend change** | Not started | Q3 | P1 |
| ADM-05 | Admin | Org-wide dashboards | **Partial** — fixed executive dashboard. **Clarify** "create dashboards" | Not started | RPT-01 | P5 |
| PRJ-01 | Projects | Capture name, client, PM, dates, type, priority, status | **Implemented** (status set on edit; create defaults it) | Not started | Users | P1 |
| PRJ-02 | Projects | Project types | **Implemented** — 5 values (C1) | Not started | — | P1 |
| PRJ-03 | Projects | Project dashboard indicators | **Implemented** — `/projects/{id}/dashboard` + upcoming milestones list | Not started | Milestones | P1 |
| PRJ-04 | Projects | Monitor delivery | **Implemented** | Not started | PRJ-03 | P1 |
| WBS-01 | Work items | Epic → Feature → Story/Bug → Task → Sub-task | **Partial** — `parentId` exists, no level validation | Not started | — | P1 |
| WBS-02 | Work items | Parent-child association | **Implemented** (tree built client-side from project list) | Not started | WBS-01 | P1 |
| TSK-01 | Work items | Full field set incl. Reporter | **Partial** — Reporter missing from DTO/update. **Backend change** (small) | Not started | — | P1 |
| TSK-02 | Work items | Item types | **Implemented** | Not started | — | P1 |
| TSK-03 | Work items | Assign tasks | **Partial** — works; no role check, no assignment notification | Not started | NTF-01 | P1 |
| TSK-04 | Work items | Log effort | **Partial** — single `actualHours` number (C5). **Clarify** Q6 | Not started | — | P1 |
| TSK-05 | Work items | Comments + attachments | **Implemented** | Not started | DOC | P1 |
| TSK-06 | Work items | Default status workflow | **Partial** — statuses + seeded transitions exist, **not enforced**. **Backend change** | Not started | ADM-03 | P1 |
| TSK-07 | Work items | Custom workflows, approval gates, status history | **Partial** — no enforcement, history never written/readable. **Backend change** | Not started | APR | P2 |
| TSK-08 | Work items | Team Lead closes high-level stories | **Missing** in effect (seeded rule not enforced). **Clarify** Q4 + **Backend change** | Not started | TSK-06 | P2 |
| SPR-01 | Sprints | Create sprint (name, goal, duration) | **Implemented** — no edit/start/complete. **Backend change** for lifecycle | Not started | — | P2 |
| SPR-02 | Sprints | Sprint backlog | **Implemented** | Not started | SPR-01 | P2 |
| SPR-03 | Sprints | Capacity planning | **Partial** — sprint-level hours only. **Clarify** Q7 | Not started | — | P2 |
| SPR-04 | Sprints | Burndown, burnup, CFD, sprint report, velocity, "2D" | **Partial** — snapshot data only (gap §3.12). **Backend change**; "2D" **Clarify** | Not started | Status history | P2 |
| SPR-05 | Sprints | Planning poker | **Partial** — no GET session. **Backend change** (small) | Not started | — | P2 |
| SPR-06 | Backlog | Prioritise, drag reorder, estimate, assign to sprint | **Implemented** | Not started | — | P2 |
| RES-01 | Resources | Registry fields | **Partial** — read only; profile fields can't be edited. **Backend change** | Not started | — | P3 |
| RES-02 | Resources | Allocation % | **Implemented** | Not started | — | P3 |
| RES-03 | Resources | Projects per resource | **Missing** — total % only. **Backend change** | Not started | RES-02 | P3 |
| RES-04 | Resources | Bench tracking | **Implemented** (`isOnBench`) | Not started | — | P3 |
| RES-05 | Resources | Leave calendar (basic) | **Implemented**: request, approval queue with reasons, all-leave list, HR role | Done | `/leave` | P3 |
| RES-06 | Resources | Multi-project allocation view | **Missing** — same as RES-03 | Not started | RES-03 | P3 |
| REL-01 | Releases | Create release (version, date) | **Implemented** | Not started | — | P2 |
| REL-02 | Releases | Track release/deployment status, prod date | **Partial** — fields exist, no update endpoint. **Backend change** | Not started | — | P2 |
| RSK-01 | Risks | Capture risk | **Implemented** (status change only, no field edit) | Not started | — | P3 |
| RSK-02 | Risks | Example data | n/a (sample) | — | — | — |
| RSK-03 | Risks | Red / Upcoming / Closed dashboard | **Partial** — statuses Open/Upcoming/Closed (C4). **Clarify** Q11 | Not started | RSK-01 | P3 |
| ISS-01 | Issues | Capture issue | **Implemented** (status + resolution editable; owner/due not) | Not started | — | P3 |
| ISS-02 | Issues | Open → Assigned → Investigating → Resolved → Closed | **Implemented** (any-to-any, not enforced) | Not started | — | P3 |
| CR-01 | Change requests | Role-based CR template | **Partial** — template exists, role rules not enforced. **Clarify** Q13 | Not started | — | P3 |
| CR-02 | Change requests | CR fields | **Implemented** | Not started | — | P3 |
| CR-03 | Change requests | Save template for reuse | **Implemented** | Not started | — | P3 |
| DOC-01 | Documents | Upload | **Implemented** (multipart, local or Azure Blob) | Not started | — | P4 |
| DOC-02 | Documents | Versions | **Implemented** | Not started | — | P4 |
| DOC-03 | Documents | Check-in / check-out | **Implemented** | Not started | — | P4 |
| DOC-04 | Documents | Search | **Implemented** (file name + category) | Not started | — | P4 |
| DOC-05 | Documents | Categories | **Implemented** | Not started | — | P4 |
| COL-01 | Collaboration | Task comments | **Implemented** | Not started | — | P1 |
| COL-02 | Collaboration | @mentions | **Implemented** (mention IDs → notification) | Not started | Users | P1 |
| COL-03 | Collaboration | Announcements | **Implemented** | Not started | — | P4 |
| COL-04 | Collaboration | Discussions | Done: threads read from `GET /collaboration/discussions/{id}/messages` | Done | `/projects/:id/discussions` | P4 |
| COL-05 | Collaboration | Activity feed | **Implemented** (coverage limited by AUD gaps) | Not started | AUD-01 | P4 |
| NTF-01 | Notifications | Assignment, due date, status, risk, delay events | **Partial** — none of the five listed events are generated. **Backend change** | Not started | — | P4 |
| NTF-02 | Notifications | In-app, email, Teams | **Implemented** (email/Teams off by config) | Not started | — | P4 |
| RPT-01 | Reports | Executive dashboard | **Implemented** | Not started | — | P5 |
| RPT-02 | Reports | Share reports by email | **Partial** — raw SMTP send only, open to all users (S3) | Not started | SMTP config | P5 |
| RPT-03 | Reports | PM dashboard | **Implemented** (per project) | Not started | — | P5 |
| RPT-04 | Reports | Team dashboard | **Implemented** | Not started | — | P1 |
| RPT-05 | Reports | Role-appropriate visibility | **Missing** server-side (S2/S5). **Backend change** | Not started | ADM-04 | P1 |
| APR-01 | Approvals | Approval areas (Req, Design, UAT, Release) | **Implemented** | Not started | — | P2 |
| APR-02 | Approvals | Approval gates in workflows | **Missing** in effect (flag stored, not enforced). **Backend change** | Not started | TSK-07 | P2 |
| SRC-01 | Search | Global search across 6 record types | **Implemented** (not permission-aware) | Not started | — | P4 |
| AUD-01 | Audit | Activity history | **Partial** — endpoint exists; work item/project changes not logged. **Backend change** | Not started | — | P3 |
| INT-01..07 | Integrations | Teams, Outlook, Azure DevOps, GitHub, Jenkins, Power BI, SharePoint | Placeholder config rows (as BRD intends: "future-ready") | Not started | Q20 | P5 |
| AI-01 | AI | Placeholder | Placeholder. **Out of scope** until defined | — | Q21 | — |
| DEP-01 | Dependencies | Link work items | **Implemented** | Not started | — | P2 |
| DEP-02 | Dependencies | FS / SS / FF / SF | **Implemented** | Not started | — | P2 |
| DEP-03 | Dependencies | Visible to planners | **Implemented** (per item). Blocked-state rules **Clarify** Q22 | Not started | — | P2 |

## Summary

| Backend status | Count |
|---|---|
| Implemented | 38 |
| Partial | 21 |
| Missing (in effect) | 5 |
| Placeholder / out of scope | 3 groups (INT, AI, RSK-02) |

About **60% of the BRD is fully supported by today's API, and most of the rest is usable with limits.** The partial and missing items cluster around
**workflow enforcement, authorization, notifications and chart history**. That's backend work.
