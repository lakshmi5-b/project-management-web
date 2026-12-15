"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { addDays, format } from "date-fns";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { DatePicker, workingDaysBetween } from "@/components/ui/date-picker";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { Dialog, DialogContent } from "@/components/ui/overlays";
import { useCreateSprint, useSprints } from "@/features/sprints/api";
import { fromInputDate } from "@/lib/format";

const schema = z
  .object({
    name: z.string().trim().min(1, "Sprint name is required").max(100),
    goal: z.string().max(500),
    startDate: z.string().min(1, "Start date is required"),
    duration: z.string(),
    endDate: z.string().min(1, "End date is required"),
    capacityHours: z.string().regex(/^\d{1,5}$/, "Enter total team hours, e.g. 240"),
  })
  .refine((v) => v.endDate > v.startDate, { path: ["endDate"], message: "End date must be after the start date" });

type Values = z.infer<typeof schema>;

/** SPR-01: sprint name, goal and duration; SPR-03 capacity in team hours. */
export function CreateSprintDialog({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const { data: sprints } = useSprints(projectId);
  const create = useCreateSprint(projectId);
  const last = sprints?.[sprints.length - 1];
  const start = last ? addDays(new Date(last.endDate), 1) : new Date();
  const startStr = format(start, "yyyy-MM-dd");

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    control,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: `Sprint ${(sprints?.length ?? 0) + 1}`,
      goal: "",
      startDate: startStr,
      duration: "14",
      endDate: format(addDays(start, 13), "yyyy-MM-dd"),
      capacityHours: "",
    },
  });

  const startDate = useWatch({ control, name: "startDate" });
  const endDate = useWatch({ control, name: "endDate" });
  const workingDays = workingDaysBetween(startDate, endDate);

  const applyDuration = () => {
    const d = Number(getValues("duration"));
    const s = getValues("startDate");
    if (d > 0 && s) setValue("endDate", format(addDays(new Date(s), d - 1), "yyyy-MM-dd"));
  };

  const onSubmit = async (v: Values) => {
    try {
      await create.mutateAsync({
        name: v.name.trim(),
        goal: v.goal.trim() || null,
        startDate: fromInputDate(v.startDate)!,
        endDate: fromInputDate(v.endDate)!,
        capacityHours: Number(v.capacityHours),
      });
      toast.success(`${v.name} created`);
      onClose();
    } catch {
      // Already reported by the mutation cache (toast); stay open so nothing is lost.
    }
  };

  const err = (k: keyof Values) => errors[k]?.message;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title="Create sprint"
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" type="submit" form="sprint-form" loading={isSubmitting}>
              Create sprint
            </Button>
          </>
        }
      >
        <form id="sprint-form" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4 sm:grid-cols-2">
          <Field label="Sprint name" htmlFor="sp-name" required error={err("name")} className="sm:col-span-2">
            <Input id="sp-name" autoFocus {...register("name")} aria-invalid={errors.name ? true : undefined} />
          </Field>
          <Field label="Duration" htmlFor="sp-duration">
            <Select id="sp-duration" {...register("duration", { onChange: applyDuration })}>
              <option value="7">1 week</option>
              <option value="14">2 weeks</option>
              <option value="21">3 weeks</option>
              <option value="28">4 weeks</option>
              <option value="0">Custom</option>
            </Select>
          </Field>
          <Field label="Team capacity (hours)" htmlFor="sp-capacity" required error={err("capacityHours")}>
            <Input id="sp-capacity" inputMode="numeric" {...register("capacityHours")} aria-invalid={errors.capacityHours ? true : undefined} />
          </Field>
          <Field label="Start date" htmlFor="sp-start" required error={err("startDate")}>
            <Controller
              control={control}
              name="startDate"
              render={({ field }) => (
                <DatePicker
                  id="sp-start"
                  value={field.value}
                  clearable={false}
                  onChange={(v) => {
                    field.onChange(v);
                    applyDuration();
                  }}
                />
              )}
            />
          </Field>
          <Field label="End date" htmlFor="sp-end" required error={err("endDate")}>
            <Controller
              control={control}
              name="endDate"
              render={({ field }) => (
                <DatePicker
                  id="sp-end"
                  value={field.value}
                  min={startDate || undefined}
                  clearable={false}
                  invalid={!!errors.endDate}
                  onChange={(v) => {
                    field.onChange(v);
                    setValue("duration", "0");
                  }}
                />
              )}
            />
          </Field>
          {workingDays !== null && (
            <p className="-mt-2 text-[12px] text-slate-500 sm:col-span-2">
              {workingDays} working day{workingDays === 1 ? "" : "s"}, Monday to Friday.
            </p>
          )}
          <Field label="Sprint goal" htmlFor="sp-goal" className="sm:col-span-2">
            <Textarea id="sp-goal" rows={3} {...register("goal")} placeholder="What should this sprint achieve?" />
          </Field>
        </form>
      </DialogContent>
    </Dialog>
  );
}
