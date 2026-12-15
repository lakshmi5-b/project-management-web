"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { usePathname, useRouter } from "next/navigation";
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { TypeIcon, UserAvatar } from "@/components/shared/indicators";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { DatePicker } from "@/components/ui/date-picker";
import { Checkbox, Field, Input, Select } from "@/components/ui/form-controls";
import { Dialog, DialogContent } from "@/components/ui/overlays";
import { RichTextEditor } from "@/components/ui/rich-text";
import { useSession } from "@/features/auth/session-context";
import { useProjects } from "@/features/projects/api";
import { useReleases } from "@/features/releases/api";
import { useSprints } from "@/features/sprints/api";
import { useActiveUsers } from "@/features/users/api";
import { Priority, WorkItemType, type WorkItemTypeName } from "@/lib/api/enums";
import { fromInputDate } from "@/lib/format";
import { joinTags, parseTags } from "@/lib/utils";
import { useCreateWorkItem, useWorkItems } from "./api";
import { ALLOWED_PARENT_TYPES, parentRequired, validParents } from "./hierarchy";

/* --------------------------------- Context --------------------------------- */

export interface CreateDefaults {
  projectId?: string;
  itemType?: WorkItemTypeName;
  parentId?: string;
  sprintId?: string | null;
}

const CreateItemContext = createContext<{ openCreate: (d?: CreateDefaults) => void } | null>(null);

export function useCreateItem() {
  const ctx = use(CreateItemContext);
  if (!ctx) throw new Error("useCreateItem must be used inside <CreateItemProvider>");
  return ctx;
}

const PROJECT_PATH = /^\/projects\/([0-9a-f-]{36})/i;

export function CreateItemProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ open: boolean; defaults: CreateDefaults }>({ open: false, defaults: {} });
  const pathname = usePathname();

  const openCreate = useCallback(
    (d: CreateDefaults = {}) => {
      const fromPath = PROJECT_PATH.exec(pathname)?.[1];
      setState({ open: true, defaults: { projectId: fromPath, ...d } });
    },
    [pathname],
  );
  const value = useMemo(() => ({ openCreate }), [openCreate]);

  return (
    <CreateItemContext value={value}>
      {children}
      {state.open && (
        <CreateItemDialog
          defaults={state.defaults}
          onClose={() => setState((s) => ({ ...s, open: false }))}
        />
      )}
    </CreateItemContext>
  );
}

/* ---------------------------------- Form ----------------------------------- */

const schema = z
  .object({
    projectId: z.string().min(1, "Choose a project"),
    itemType: z.enum(WorkItemType.tuple),
    title: z.string().trim().min(1, "Summary is required").max(200, "Keep the summary under 200 characters"),
    // Stored as HTML, so the limit is well above the visible length.
    description: z.string().max(20000, "This description is too long"),
    priority: z.enum(Priority.tuple),
    assigneeId: z.string(),
    reporterId: z.string(),
    parentId: z.string(),
    sprintId: z.string(),
    releaseId: z.string(),
    startDate: z.string(),
    dueDate: z.string(),
    storyPoints: z.string().regex(/^\d{0,3}$/, "Enter a whole number"),
    estimatedHours: z.string().regex(/^(\d{1,4}(\.\d{1,2})?)?$/, "Enter hours, e.g. 4 or 2.5"),
    tags: z.string().max(300),
  })
  .superRefine((v, ctx) => {
    if (v.startDate && v.dueDate && v.dueDate < v.startDate) {
      ctx.addIssue({ code: "custom", path: ["dueDate"], message: "Due date can't be before the start date" });
    }
    if (parentRequired(v.itemType) && !v.parentId) {
      ctx.addIssue({ code: "custom", path: ["parentId"], message: "A sub-task needs a parent task" });
    }
  });

type FormValues = z.infer<typeof schema>;

function CreateItemDialog({ defaults, onClose }: { defaults: CreateDefaults; onClose: () => void }) {
  const router = useRouter();
  const session = useSession();
  const { data: projects } = useProjects();
  const { data: users } = useActiveUsers();
  const create = useCreateWorkItem();
  const [createAnother, setCreateAnother] = useState(false);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    reset,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      projectId: defaults.projectId ?? "",
      itemType: defaults.itemType ?? "Task",
      title: "",
      description: "",
      priority: "Medium",
      assigneeId: "",
      reporterId: session.id,
      parentId: defaults.parentId ?? "",
      sprintId: defaults.sprintId ?? "",
      releaseId: "",
      startDate: "",
      dueDate: "",
      storyPoints: "",
      estimatedHours: "",
      tags: "",
    },
  });

  const projectId = useWatch({ control, name: "projectId" });
  const itemType = useWatch({ control, name: "itemType" });
  const startDate = useWatch({ control, name: "startDate" });
  const { data: items } = useWorkItems(projectId);
  const { data: sprints } = useSprints(projectId);
  const { data: releases } = useReleases(projectId);

  // Default to the first project once the list loads, when no project came from the URL.
  useEffect(() => {
    if (!getValues("projectId") && projects?.length) setValue("projectId", projects[0].id);
  }, [projects, getValues, setValue]);

  const parents = useMemo(() => validParents(items ?? [], itemType), [items, itemType]);
  const openSprints = (sprints ?? []).filter((s) => s.status !== "Completed");
  const parentLabel = ALLOWED_PARENT_TYPES[itemType].map((t) => WorkItemType.label(t)).join(" or ");

  const onSubmit = async (v: FormValues) => {
    try {
      const item = await create.mutateAsync({
        projectId: v.projectId,
        title: v.title.trim(),
        description: v.description.trim() || null,
        itemType: v.itemType,
        priority: v.priority,
        parentId: v.parentId || null,
        assigneeId: v.assigneeId || null,
        reporterId: v.reporterId || null,
        sprintId: v.sprintId || null,
        releaseId: v.releaseId || null,
        startDate: fromInputDate(v.startDate),
        dueDate: fromInputDate(v.dueDate),
        storyPoints: v.storyPoints ? Number(v.storyPoints) : null,
        estimatedHours: v.estimatedHours ? Number(v.estimatedHours) : 0,
        tags: joinTags(parseTags(v.tags)),
      });
      toast.success(`${item.taskCode} created`, {
        description: item.title,
        action: { label: "View", onClick: () => router.push(`/items/${item.id}`) },
      });
      if (createAnother) {
        reset({ ...getValues(), title: "", description: "", storyPoints: "", estimatedHours: "", tags: "" });
      } else {
        onClose();
      }
    } catch {
      // Already reported by the mutation cache (toast); stay open so nothing is lost.
    }
  };

  const err = (name: keyof FormValues) => errors[name]?.message;
  const aria = (name: keyof FormValues) => ({
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `${name}-error` : undefined,
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title="Create work item"
        size="lg"
        footer={
          <>
            <label className="mr-auto flex items-center gap-2 text-[13px] text-slate-700">
              <Checkbox checked={createAnother} onChange={(e) => setCreateAnother(e.target.checked)} />
              Create another
            </label>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" type="submit" form="create-item-form" loading={isSubmitting}>
              Create
            </Button>
          </>
        }
      >
        <form id="create-item-form" onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Project" htmlFor="projectId" required error={err("projectId")}>
              <Controller
                control={control}
                name="projectId"
                render={({ field }) => (
                  <Combobox
                    id="projectId"
                    value={field.value}
                    onChange={(v) => {
                      field.onChange(v);
                      setValue("parentId", "");
                    }}
                    options={(projects ?? []).map((p) => ({ value: p.id, label: p.name, description: p.clientName }))}
                    placeholder="Select a project"
                    searchPlaceholder="Search projects"
                    invalid={!!errors.projectId}
                  />
                )}
              />
            </Field>
            <Field label="Work type" htmlFor="itemType" required>
              <div className="flex items-center gap-2">
                <TypeIcon type={itemType} />
                <Select id="itemType" {...register("itemType", { onChange: () => setValue("parentId", "") })} className="flex-1">
                  {WorkItemType.options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              </div>
            </Field>
          </div>

          <Field label="Summary" htmlFor="title" required error={err("title")}>
            <Input id="title" autoFocus {...register("title")} {...aria("title")} />
          </Field>

          <Field label="Description" htmlFor="description" error={err("description")}>
            <Controller
              control={control}
              name="description"
              render={({ field }) => (
                <RichTextEditor
                  label="Description"
                  value={field.value}
                  onChange={field.onChange}
                  placeholder="Add details, acceptance criteria, links…"
                  minHeight={88}
                />
              )}
            />
          </Field>

          {ALLOWED_PARENT_TYPES[itemType].length > 0 && (
            <Field
              label="Parent"
              htmlFor="parentId"
              required={parentRequired(itemType)}
              error={err("parentId")}
              hint={`A ${WorkItemType.label(itemType).toLowerCase()} sits under a ${parentLabel.toLowerCase()}.`}
            >
              <Controller
                control={control}
                name="parentId"
                render={({ field }) => (
                  <Combobox
                    id="parentId"
                    value={field.value ?? ""}
                    onChange={field.onChange}
                    options={parents.map((p) => ({ value: p.id, label: p.title, description: p.taskCode, icon: <TypeIcon type={p.itemType} />, keywords: [p.taskCode] }))}
                    noneLabel={parentRequired(itemType) ? undefined : "None"}
                    placeholder={parentRequired(itemType) ? "Select a parent" : "None"}
                    searchPlaceholder="Search by key or summary"
                    emptyText={`No ${parentLabel.toLowerCase()} items in this project yet`}
                    invalid={!!errors.parentId}
                  />
                )}
              />
            </Field>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Assignee" htmlFor="assigneeId">
              <Controller
                control={control}
                name="assigneeId"
                render={({ field }) => (
                  <Combobox
                    id="assigneeId"
                    value={field.value ?? ""}
                    onChange={field.onChange}
                    options={users.map((u) => ({ value: u.id, label: u.fullName, icon: <UserAvatar name={u.fullName} id={u.id} size="xs" />, keywords: [u.userName, u.email] }))}
                    noneLabel="Unassigned"
                    searchPlaceholder="Search people"
                  />
                )}
              />
            </Field>
            <Field label="Reporter" htmlFor="reporterId">
              <Controller
                control={control}
                name="reporterId"
                render={({ field }) => (
                  <Combobox
                    id="reporterId"
                    value={field.value ?? ""}
                    onChange={field.onChange}
                    options={users.map((u) => ({ value: u.id, label: u.fullName, icon: <UserAvatar name={u.fullName} id={u.id} size="xs" />, keywords: [u.userName, u.email] }))}
                    searchPlaceholder="Search people"
                  />
                )}
              />
            </Field>
            <Field label="Priority" htmlFor="priority">
              <Select id="priority" {...register("priority")}>
                {Priority.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Sprint" htmlFor="sprintId">
              <Controller
                control={control}
                name="sprintId"
                render={({ field }) => (
                  <Combobox
                    id="sprintId"
                    value={field.value ?? ""}
                    onChange={field.onChange}
                    options={openSprints.map((s) => ({ value: s.id, label: s.name }))}
                    noneLabel="Backlog"
                  />
                )}
              />
            </Field>
            <Field label="Start date" htmlFor="startDate">
              <Controller
                control={control}
                name="startDate"
                render={({ field }) => (
                  <DatePicker id="startDate" value={field.value} onChange={field.onChange} />
                )}
              />
            </Field>
            <Field label="Due date" htmlFor="dueDate" error={err("dueDate")}>
              <Controller
                control={control}
                name="dueDate"
                render={({ field }) => (
                  <DatePicker id="dueDate" value={field.value} onChange={field.onChange} min={startDate || undefined} invalid={!!errors.dueDate} />
                )}
              />
            </Field>
            <Field label="Story points" htmlFor="storyPoints" error={err("storyPoints")}>
              <Input id="storyPoints" inputMode="numeric" {...register("storyPoints")} {...aria("storyPoints")} />
            </Field>
            <Field label="Original estimate (hours)" htmlFor="estimatedHours" error={err("estimatedHours")}>
              <Input id="estimatedHours" inputMode="decimal" {...register("estimatedHours")} {...aria("estimatedHours")} />
            </Field>
            <Field label="Release" htmlFor="releaseId">
              <Controller
                control={control}
                name="releaseId"
                render={({ field }) => (
                  <Combobox
                    id="releaseId"
                    value={field.value ?? ""}
                    onChange={field.onChange}
                    options={(releases ?? []).map((r) => ({ value: r.id, label: r.version }))}
                    noneLabel="None"
                  />
                )}
              />
            </Field>
            <Field label="Labels" htmlFor="tags" hint="Separate with commas" error={err("tags")}>
              <Input id="tags" {...register("tags")} placeholder="frontend, api" />
            </Field>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
