"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { Dialog, DialogContent } from "@/components/ui/overlays";
import { useReleases } from "@/features/releases/api";
import { MilestoneStatus } from "@/lib/api/enums";
import type { Milestone } from "@/lib/api/types";
import { fromInputDate, toInputDate } from "@/lib/format";
import { useSaveMilestone } from "./api";

const schema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(150),
    description: z.string().max(1000),
    dueDate: z.string().min(1, "Due date is required"),
    releaseId: z.string(),
    status: z.enum(MilestoneStatus.tuple),
    completedDate: z.string(),
  })
  .refine((v) => v.status !== "Achieved" || v.completedDate !== "", {
    path: ["completedDate"],
    message: "Enter the date it was achieved",
  });

type Values = z.infer<typeof schema>;

/** PRJ-04: milestones with a due date, optionally tied to a release. */
export function MilestoneDialog({
  projectId,
  milestone,
  onClose,
}: {
  projectId: string;
  milestone?: Milestone;
  onClose: () => void;
}) {
  const save = useSaveMilestone(projectId);
  const { data: releases } = useReleases(projectId);
  const editing = !!milestone;
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: milestone?.name ?? "",
      description: milestone?.description ?? "",
      dueDate: toInputDate(milestone?.dueDate),
      releaseId: milestone?.releaseId ?? "",
      status: (milestone?.status as Values["status"]) ?? "Planned",
      completedDate: toInputDate(milestone?.completedDate),
    },
  });
  const status = useWatch({ control, name: "status" });

  const onSubmit = async (v: Values) => {
    try {
      await save.mutateAsync({
        id: milestone?.id,
        values: {
          name: v.name.trim(),
          description: v.description.trim() || null,
          dueDate: fromInputDate(v.dueDate)!,
          releaseId: v.releaseId || null,
          status: v.status,
          completedDate: v.status === "Achieved" ? fromInputDate(v.completedDate) : null,
        },
      });
      toast.success(editing ? "Milestone updated" : "Milestone added");
      onClose();
    } catch {
      // Already reported by the mutation cache (toast); stay open so nothing is lost.
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title={editing ? "Edit milestone" : "Add milestone"}
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" type="submit" form="milestone-form" loading={isSubmitting}>
              {editing ? "Save" : "Add milestone"}
            </Button>
          </>
        }
      >
        <form id="milestone-form" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="ms-name" required error={errors.name?.message} className="sm:col-span-2">
            <Input id="ms-name" autoFocus {...register("name")} aria-invalid={errors.name ? true : undefined} />
          </Field>
          <Field label="Due date" htmlFor="ms-due" required error={errors.dueDate?.message}>
            <Controller
              control={control}
              name="dueDate"
              render={({ field }) => <DatePicker id="ms-due" value={field.value} onChange={field.onChange} clearable={false} invalid={!!errors.dueDate} />}
            />
          </Field>
          <Field label="Release" htmlFor="ms-release">
            <Select id="ms-release" {...register("releaseId")}>
              <option value="">None</option>
              {releases?.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.version}
                </option>
              ))}
            </Select>
          </Field>
          {editing && (
            <>
              <Field label="Status" htmlFor="ms-status">
                <Select id="ms-status" {...register("status")}>
                  {MilestoneStatus.options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              </Field>
              {status === "Achieved" && (
                <Field label="Achieved on" htmlFor="ms-completed" required error={errors.completedDate?.message}>
                  <Controller
                    control={control}
                    name="completedDate"
                    render={({ field }) => <DatePicker id="ms-completed" value={field.value} onChange={field.onChange} />}
                  />
                </Field>
              )}
            </>
          )}
          <Field label="Description" htmlFor="ms-desc" className="sm:col-span-2">
            <Textarea id="ms-desc" rows={3} {...register("description")} />
          </Field>
        </form>
      </DialogContent>
    </Dialog>
  );
}
