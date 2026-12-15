"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, KeyRound } from "lucide-react";
import { useState } from "react";
import { useForm, type UseFormSetValue } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form-controls";
import { Dialog, DialogContent } from "@/components/ui/overlays";
import { useCreateUser, useResetPassword, useUpdateUser } from "@/features/users/api";
import { ApiError, errorMessage } from "@/lib/api/client";
import { UserRole } from "@/lib/api/enums";
import type { User } from "@/lib/api/types";

/*
 * ADM-01 user administration dialogs. Limits follow the database columns (username 100, email and
 * full name 200). The server only requires a non-empty password, so the minimum length here is our
 * own rule; it keeps admins from handing out trivially guessable passwords.
 */

const MIN_PASSWORD = 8;

const password = z
  .string()
  .min(MIN_PASSWORD, `Use at least ${MIN_PASSWORD} characters`)
  .max(128, "Use 128 characters or fewer")
  .refine((v) => v.trim() === v, "Remove spaces at the start or end");

const profile = {
  fullName: z.string().trim().min(1, "Full name is required").max(200),
  email: z.string().trim().min(1, "Email is required").max(200).email("Enter a valid email address"),
  role: z.enum(UserRole.tuple),
};

const createSchema = z.object({
  ...profile,
  userName: z
    .string()
    .trim()
    .min(3, "Use at least 3 characters")
    .max(100)
    .regex(/^[A-Za-z0-9._-]+$/, "Use letters, numbers, dots, dashes or underscores"),
  password,
});
// A locked role select is disabled, and react-hook-form leaves disabled fields out of the values.
const editSchema = z.object({ ...profile, role: profile.role.optional() });

type CreateValues = z.infer<typeof createSchema>;
type EditValues = z.infer<typeof editSchema>;

/** A random 14-character password with no look-alike characters (0/O, 1/l/I). */
function generatePassword(length = 14): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%*?";
  const bytes = crypto.getRandomValues(new Uint32Array(length));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

function PasswordInput({
  id,
  invalid,
  shown,
  onToggle,
  ...props
}: React.ComponentProps<"input"> & {
  invalid: boolean;
  shown: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="relative">
      <Input
        id={id}
        type={shown ? "text" : "password"}
        autoComplete="new-password"
        spellCheck={false}
        className="pr-9 font-mono"
        aria-invalid={invalid || undefined}
        {...props}
      />
      <button
        type="button"
        onClick={onToggle}
        className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-slate-500 hover:text-slate-800"
        aria-label={shown ? "Hide password" : "Show password"}
      >
        {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

function GenerateButton<T extends { password: string }>({ setValue, onGenerated }: { setValue: UseFormSetValue<T>; onGenerated: () => void }) {
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      onClick={() => {
        // The generic constraint guarantees a `password` field; RHF's path typing can't see that.
        (setValue as unknown as UseFormSetValue<{ password: string }>)("password", generatePassword(), { shouldValidate: true, shouldDirty: true });
        onGenerated();
      }}
    >
      <KeyRound aria-hidden /> Generate
    </Button>
  );
}

/* ----------------------------- Add / edit user ----------------------------- */

export function UserDialog({
  user,
  users,
  meId,
  onClose,
}: {
  /** Omit to add a new user. */
  user?: User;
  /** Everyone already loaded, to catch duplicate usernames and emails before the server does. */
  users: User[];
  meId: string;
  onClose: () => void;
}) {
  return user ? <EditUserDialog user={user} users={users} meId={meId} onClose={onClose} /> : <CreateUserDialog users={users} onClose={onClose} />;
}

const isKnownRole = (role: string): role is (typeof UserRole.names)[number] => (UserRole.names as readonly string[]).includes(role);

function RoleSelect({
  id,
  lockedReason,
  currentRole,
  ...props
}: React.ComponentProps<"select"> & { lockedReason?: string | null; currentRole?: string }) {
  return (
    <Select id={id} disabled={!!lockedReason} {...props}>
      {/* A role this app doesn't know yet still shows as itself, never as the first option. */}
      {currentRole && !isKnownRole(currentRole) && <option value={currentRole}>{currentRole}</option>}
      {UserRole.options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </Select>
  );
}

function CreateUserDialog({ users, onClose }: { users: User[]; onClose: () => void }) {
  const create = useCreateUser();
  const [shown, setShown] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CreateValues>({
    resolver: zodResolver(createSchema),
    defaultValues: {
      fullName: "",
      userName: "",
      email: "",
      role: "TeamMember",
      password: "",
    },
  });

  const onSubmit = async (v: CreateValues) => {
    const userName = v.userName.trim();
    const email = v.email.trim();
    // The server checks usernames itself; a duplicate email would only fail on the database index
    // with a generic error, so both are caught here first.
    if (users.some((u) => u.userName.toLowerCase() === userName.toLowerCase())) {
      setError("userName", { message: "This username is taken" });
      return;
    }
    if (users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
      setError("email", { message: "Another user already has this email" });
      return;
    }
    try {
      await create.mutateAsync({
        userName,
        email,
        fullName: v.fullName.trim(),
        role: v.role,
        password: v.password,
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) setError("userName", { message: "This username is taken" });
      else setError("root", { message: errorMessage(err) });
      return;
    }
    toast.success(`${v.fullName.trim()} added. Share the username and password with them.`);
    onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title="Add user"
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" type="submit" form="user-form" loading={isSubmitting}>
              Add user
            </Button>
          </>
        }
      >
        <form id="user-form" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4 sm:grid-cols-2">
          {errors.root && (
            <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-800 sm:col-span-2">
              {errors.root.message}
            </p>
          )}
          <Field label="Full name" htmlFor="u-name" required error={errors.fullName?.message} className="sm:col-span-2">
            <Input id="u-name" autoFocus autoComplete="off" {...register("fullName")} aria-invalid={errors.fullName ? true : undefined} />
          </Field>
          <Field label="Username" htmlFor="u-username" required error={errors.userName?.message} hint="Used to sign in. Can't be changed later.">
            <Input
              id="u-username"
              autoComplete="off"
              spellCheck={false}
              {...register("userName")}
              aria-invalid={errors.userName ? true : undefined}
            />
          </Field>
          <Field label="Role" htmlFor="u-role" required>
            <RoleSelect id="u-role" {...register("role")} />
          </Field>
          <Field label="Email" htmlFor="u-email" required error={errors.email?.message} className="sm:col-span-2">
            <Input id="u-email" type="email" autoComplete="off" {...register("email")} aria-invalid={errors.email ? true : undefined} />
          </Field>
          <Field
            label="Temporary password"
            htmlFor="u-password"
            required
            error={errors.password?.message}
            hint={`At least ${MIN_PASSWORD} characters. Send it to them privately; there's no email invite yet.`}
            className="sm:col-span-2"
          >
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <PasswordInput
                  id="u-password"
                  invalid={!!errors.password}
                  shown={shown}
                  onToggle={() => setShown((s) => !s)}
                  {...register("password")}
                />
              </div>
              <GenerateButton setValue={setValue} onGenerated={() => setShown(true)} />
            </div>
          </Field>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditUserDialog({ user, users, meId, onClose }: { user: User; users: User[]; meId: string; onClose: () => void }) {
  const update = useUpdateUser();
  const isMe = user.id === meId;
  const activeAdmins = users.filter((u) => u.role === "Administrator" && u.isActive).length;
  // Same guards as the server; the role can still be saved unchanged.
  // The API needs a role on every save and would fall back to Team Member, so a role this app
  // doesn't know blocks editing rather than silently changing it.
  const unknownRole = !isKnownRole(user.role);
  const roleLocked = unknownRole
    ? "This app doesn't support this role yet, so this user can't be edited here."
    : user.role !== "Administrator"
      ? null
      : isMe
        ? "You can't remove your own Administrator role."
        : user.isActive && activeAdmins <= 1
          ? "This is the last active administrator. Make someone else an administrator first."
          : null;

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<EditValues>({
    resolver: zodResolver(editSchema),
    defaultValues: {
      fullName: user.fullName,
      email: user.email,
      // Unknown roles stay out of the form values (the select is locked and disabled for them).
      role: isKnownRole(user.role) ? user.role : undefined,
    },
  });

  const onSubmit = async (v: EditValues) => {
    if (unknownRole) return;
    const email = v.email.trim();
    if (users.some((u) => u.id !== user.id && u.email.toLowerCase() === email.toLowerCase())) {
      setError("email", { message: "Another user already has this email" });
      return;
    }
    try {
      await update.mutateAsync({
        id: user.id,
        values: {
          fullName: v.fullName.trim(),
          email,
          role: roleLocked || !v.role ? (user.role as NonNullable<EditValues["role"]>) : v.role,
        },
      });
    } catch (err) {
      setError("root", { message: errorMessage(err) });
      return;
    }
    toast.success(isMe ? "Your details were saved. The new name shows after you sign in again." : `${v.fullName.trim()} updated`);
    onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title={`Edit ${user.fullName}`}
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" type="submit" form="user-form" loading={isSubmitting} disabled={!isDirty || unknownRole}>
              Save
            </Button>
          </>
        }
      >
        <form id="user-form" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4 sm:grid-cols-2">
          {errors.root && (
            <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-800 sm:col-span-2">
              {errors.root.message}
            </p>
          )}
          <Field label="Full name" htmlFor="u-name" required error={errors.fullName?.message} className="sm:col-span-2">
            <Input id="u-name" autoFocus autoComplete="off" {...register("fullName")} aria-invalid={errors.fullName ? true : undefined} />
          </Field>
          <Field label="Username" htmlFor="u-username" hint="Usernames can't be changed.">
            <Input id="u-username" value={user.userName} readOnly disabled />
          </Field>
          <Field label="Role" htmlFor="u-role" required hint={roleLocked ?? (user.isActive ? "Takes effect the next time they sign in." : undefined)}>
            <RoleSelect id="u-role" lockedReason={roleLocked} currentRole={user.role} {...register("role")} />
          </Field>
          <Field label="Email" htmlFor="u-email" required error={errors.email?.message} className="sm:col-span-2">
            <Input id="u-email" type="email" autoComplete="off" {...register("email")} aria-invalid={errors.email ? true : undefined} />
          </Field>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------ Reset password ----------------------------- */

const resetSchema = z.object({ password });
type ResetValues = z.infer<typeof resetSchema>;

export function ResetPasswordDialog({ user, isMe, onClose }: { user: User; isMe: boolean; onClose: () => void }) {
  const reset = useResetPassword();
  const [shown, setShown] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { password: "" },
  });

  const onSubmit = async (v: ResetValues) => {
    try {
      await reset.mutateAsync({ id: user.id, password: v.password });
    } catch (err) {
      setError("root", { message: errorMessage(err) });
      return;
    }
    toast.success(isMe ? "Your password was changed" : `Password reset for ${user.fullName}. Send it to them privately.`);
    onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title={isMe ? "Change your password" : `Reset password for ${user.fullName}`}
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" type="submit" form="reset-form" loading={isSubmitting}>
              {isMe ? "Change password" : "Reset password"}
            </Button>
          </>
        }
      >
        <form id="reset-form" onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
          {errors.root && (
            <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-800">
              {errors.root.message}
            </p>
          )}
          <p className="text-[13px] text-slate-600">
            {isMe
              ? "Use this new password the next time you sign in."
              : `${user.fullName} (${user.userName}) will need this password the next time they sign in. Anyone already signed in stays signed in until their session ends.`}
          </p>
          <Field label="New password" htmlFor="rp-password" required error={errors.password?.message} hint={`At least ${MIN_PASSWORD} characters.`}>
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <PasswordInput
                  id="rp-password"
                  autoFocus
                  invalid={!!errors.password}
                  shown={shown}
                  onToggle={() => setShown((s) => !s)}
                  {...register("password")}
                />
              </div>
              <GenerateButton setValue={setValue} onGenerated={() => setShown(true)} />
            </div>
          </Field>
        </form>
      </DialogContent>
    </Dialog>
  );
}
