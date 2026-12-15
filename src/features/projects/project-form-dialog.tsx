"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { UserAvatar } from "@/components/shared/indicators";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { DatePicker } from "@/components/ui/date-picker";
import { Checkbox, Field, Input, Select } from "@/components/ui/form-controls";
import { Dialog, DialogContent } from "@/components/ui/overlays";
import { useActiveUsers } from "@/features/users/api";
import { Priority, ProjectStatus, ProjectType } from "@/lib/api/enums";
import type { Project } from "@/lib/api/types";
import { fromInputDate, toInputDate } from "@/lib/format";
import { PROJECT_KEY_PATTERN, suggestProjectKey } from "@/lib/project-key";
import { useCreateProject, useUpdateProject } from "./api";

const money = z.string().regex(/^\d{0,12}(\.\d{1,2})?$/, "Enter an amount, e.g. 250000");

const schema = z
  .object({
    key: z
      .string()
      .trim()
      .transform((k) => k.toUpperCase())
      .refine((k) => k === "" || PROJECT_KEY_PATTERN.test(k), "2–10 capital letters or digits, starting with a letter"),
    name: z.string().trim().min(1, "Project name is required").max(150),
    clientName: z.string().trim().min(1, "Client name is required").max(150),
    projectManagerId: z.string().min(1, "Choose a project manager"),
    startDate: z.string().min(1, "Start date is required"),
    endDate: z.string().min(1, "End date is required"),
    projectType: z.enum(ProjectType.tuple),
    priority: z.enum(Priority.tuple),
    status: z.enum(ProjectStatus.tuple),
    budget: money,
    budgetConsumed: money,
    isOnHold: z.boolean(),
  })
  .refine((v) => !v.startDate || !v.endDate || v.endDate >= v.startDate, {
    path: ["endDate"],
    message: "End date can't be before the start date",
  });

type Values = z.infer<typeof schema>;

/** PRJ-01 / PRJ-02. Create when `project` is omitted, edit otherwise. */
export function ProjectFormDialog({ project, onClose }: { project?: Project; onClose: () => void }) {
  const router = useRouter();
  const { data: users } = useActiveUsers();
  const create = useCreateProject();
  const update = useUpdateProject(project?.id ?? "");
  const editing = !!project;

  const managers = users.filter((u) => u.role === "ProjectManager" || u.role === "Administrator");
  const others = users.filter((u) => !managers.includes(u));

  const {
    register,
    handleSubmit,
    control,
    setValue,
    getValues,
    formState: { errors, isSubmitting, dirtyFields },
  } = useForm<z.input<typeof schema>, unknown, Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      key: project?.key ?? "",
      name: project?.name ?? "",
      clientName: project?.clientName ?? "",
      projectManagerId: project?.projectManagerId ?? "",
      startDate: toInputDate(project?.startDate),
      endDate: toInputDate(project?.endDate),
      projectType: project?.projectType ?? "FixedBid",
      priority: project?.priority ?? "Medium",
      status: project?.status ?? "Planning",
      budget: project ? String(project.budget) : "",
      budgetConsumed: project ? String(project.budgetConsumed) : "0",
      isOnHold: project?.isOnHold ?? false,
    },
  });

  const onSubmit = async (v: Values) => {
    const payload = {
      ...v,
      name: v.name.trim(),
      clientName: v.clientName.trim(),
      startDate: fromInputDate(v.startDate)!,
      endDate: fromInputDate(v.endDate)!,
      budget: Number(v.budget || 0),
      budgetConsumed: Number(v.budgetConsumed || 0),
    };
    if (editing) {
      try {
        await update.mutateAsync(payload);
        toast.success("Project updated");
        onClose();
      } catch {
        // Already reported by the mutation cache (toast); stay open so nothing is lost.
      }
    } else {
      try {
        const created = await create.mutateAsync(payload);
        toast.success(`${created.name} created`);
        onClose();
        router.push(`/projects/${created.id}/summary`);
      } catch {
        // Already reported by the mutation cache (toast); stay open so nothing is lost.
      }
    }
  };

  const err = (k: keyof Values) => errors[k]?.message;
  const aria = (k: keyof Values) => ({
    "aria-invalid": errors[k] ? true : undefined,
    "aria-describedby": errors[k] ? `${k}-error` : undefined,
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title={editing ? "Edit project details" : "Create project"}
        size="lg"
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" type="submit" form="project-form" loading={isSubmitting}>
              {editing ? "Save changes" : "Create project"}
            </Button>
          </>
        }
      >
        <form id="project-form" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4 sm:grid-cols-2">
          <Field label="Project name" htmlFor="name" required error={err("name")} className={editing ? "sm:col-span-2" : undefined}>
            <Input
              id="name"
              autoFocus
              {...register("name", {
                // Suggest a key from the name until the person types their own.
                onChange: () => {
                  if (!editing && !dirtyFields.key) setValue("key", suggestProjectKey(getValues("name")));
                },
              })}
              {...aria("name")}
            />
          </Field>
          {!editing && (
            <Field
              label="Key"
              htmlFor="key"
              error={err("key")}
              hint="Starts every work item key, e.g. PMS-12. Can't be changed later."
            >
              <Input
                id="key"
                maxLength={10}
                className="uppercase tabular-nums"
                {...register("key", { setValueAs: (v: string) => v.toUpperCase() })}
                {...aria("key")}
              />
            </Field>
          )}
          <Field label="Client name" htmlFor="clientName" required error={err("clientName")}>
            <Input id="clientName" {...register("clientName")} {...aria("clientName")} />
          </Field>
          <Field label="Project manager" htmlFor="projectManagerId" required error={err("projectManagerId")}>
            <Controller
              control={control}
              name="projectManagerId"
              render={({ field }) => (
                <Combobox
                  id="projectManagerId"
                  value={field.value}
                  onChange={field.onChange}
                  options={[
                    ...managers.map((u) => ({ value: u.id, label: u.fullName, group: "Project managers", icon: <UserAvatar name={u.fullName} id={u.id} size="xs" />, keywords: [u.userName, u.email] })),
                    ...others.map((u) => ({ value: u.id, label: u.fullName, group: "Others", icon: <UserAvatar name={u.fullName} id={u.id} size="xs" />, keywords: [u.userName, u.email] })),
                  ]}
                  placeholder="Select a person"
                  searchPlaceholder="Search people"
                  invalid={!!errors.projectManagerId}
                />
              )}
            />
          </Field>
          <Field label="Start date" htmlFor="startDate" required error={err("startDate")}>
            <Controller
              control={control}
              name="startDate"
              render={({ field }) => <DatePicker id="startDate" value={field.value} onChange={field.onChange} clearable={false} invalid={!!errors.startDate} />}
            />
          </Field>
          <Field label="End date" htmlFor="endDate" required error={err("endDate")}>
            <Controller
              control={control}
              name="endDate"
              render={({ field }) => <DatePicker id="endDate" value={field.value} onChange={field.onChange} clearable={false} invalid={!!errors.endDate} />}
            />
          </Field>
          <Field label="Project type" htmlFor="projectType" required>
            <Select id="projectType" {...register("projectType")}>
              {ProjectType.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Priority" htmlFor="priority" required>
            <Select id="priority" {...register("priority")}>
              {Priority.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </Field>
          {editing && (
            <Field label="Status" htmlFor="status" required>
              <Select id="status" {...register("status")}>
                {ProjectStatus.options
                  .filter((o) => o.value !== "Archived")
                  .map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
              </Select>
            </Field>
          )}
          <Field label="Budget" htmlFor="budget" error={err("budget")}>
            <Input id="budget" inputMode="decimal" {...register("budget")} {...aria("budget")} />
          </Field>
          {editing && (
            <>
              <Field label="Budget consumed" htmlFor="budgetConsumed" error={err("budgetConsumed")}>
                <Input id="budgetConsumed" inputMode="decimal" {...register("budgetConsumed")} {...aria("budgetConsumed")} />
              </Field>
              <label className="flex items-center gap-2 self-end pb-1.5 text-[13px] text-slate-700">
                <Checkbox {...register("isOnHold")} /> Project is on hold
              </label>
            </>
          )}
          {!editing && (
            <p className="text-xs text-slate-500 sm:col-span-2">
              New projects start in Planning. You can change the status from project settings.
            </p>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}
