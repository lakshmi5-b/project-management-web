import {
  BellIcon,
  CalendarCheckIcon,
  CalendarDotsIcon,
  CalendarSlashIcon,
  CalendarXIcon,
  ChartBarHorizontalIcon,
  ChartBarIcon,
  ChartPieSliceIcon,
  ChatsCircleIcon,
  CheckCircleIcon,
  ClipboardTextIcon,
  ClockCounterClockwiseIcon,
  FileTextIcon,
  FlagIcon,
  FlowArrowIcon,
  FoldersIcon,
  GaugeIcon,
  GitDiffIcon,
  GridNineIcon,
  HeartbeatIcon,
  InfoIcon,
  KanbanIcon,
  LayoutIcon,
  LightningIcon,
  ListChecksIcon,
  LockKeyIcon,
  MagnifyingGlassIcon,
  MegaphoneIcon,
  PlugsConnectedIcon,
  PulseIcon,
  RocketLaunchIcon,
  ShapesIcon,
  ShieldWarningIcon,
  StackIcon,
  ToggleRightIcon,
  TrayIcon,
  TrendDownIcon,
  UsersThreeIcon,
  WalletIcon,
  WarningCircleIcon,
  WarningIcon,
  type Icon as PhosphorIcon,
  type IconWeight,
} from "@phosphor-icons/react";
import type { ComponentType } from "react";

/**
 * Icons in this app:
 * - Feature icons (sidebar, page titles, stat tiles, panel headers, item types): Phosphor, two-tone
 *   ("duotone"), which reads well inside the coloured tiles.
 * - Small control glyphs (chevrons, close, search, plus in inputs): lucide-react line icons.
 *
 * Components that take an icon accept either kind through `AppIcon`.
 */
export type AppIcon = ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;

/** Binds a Phosphor icon to one weight, so it can be passed around like any other icon component. */
export function phosphor(Icon: PhosphorIcon, weight: IconWeight = "duotone"): AppIcon {
  function Weighted(props: { className?: string }) {
    return <Icon weight={weight} aria-hidden {...props} />;
  }
  Weighted.displayName = `Phosphor(${Icon.displayName ?? "Icon"})`;
  return Weighted;
}

/** Two-tone feature icons for tiles, panel headers and empty states. Add new ones here. */
export const Icons = {
  activity: phosphor(PulseIcon),
  alert: phosphor(WarningCircleIcon),
  bell: phosphor(BellIcon),
  board: phosphor(KanbanIcon),
  calendarDue: phosphor(CalendarDotsIcon),
  calendarOff: phosphor(CalendarSlashIcon),
  calendarOk: phosphor(CalendarCheckIcon),
  calendarLate: phosphor(CalendarXIcon),
  chart: phosphor(ChartBarIcon),
  chartPie: phosphor(ChartPieSliceIcon),
  chat: phosphor(ChatsCircleIcon),
  checkCircle: phosphor(CheckCircleIcon),
  clipboard: phosphor(ClipboardTextIcon),
  diff: phosphor(GitDiffIcon),
  document: phosphor(FileTextIcon),
  flag: phosphor(FlagIcon),
  folders: phosphor(FoldersIcon),
  gauge: phosphor(GaugeIcon),
  heatmap: phosphor(GridNineIcon),
  health: phosphor(HeartbeatIcon),
  history: phosphor(ClockCounterClockwiseIcon),
  inbox: phosphor(TrayIcon),
  info: phosphor(InfoIcon),
  lightning: phosphor(LightningIcon),
  listChecks: phosphor(ListChecksIcon),
  lock: phosphor(LockKeyIcon),
  megaphone: phosphor(MegaphoneIcon),
  plug: phosphor(PlugsConnectedIcon),
  rocket: phosphor(RocketLaunchIcon),
  search: phosphor(MagnifyingGlassIcon),
  shapes: phosphor(ShapesIcon),
  shieldWarning: phosphor(ShieldWarningIcon),
  stack: phosphor(StackIcon),
  template: phosphor(LayoutIcon),
  timeline: phosphor(ChartBarHorizontalIcon),
  toggle: phosphor(ToggleRightIcon),
  trendDown: phosphor(TrendDownIcon),
  users: phosphor(UsersThreeIcon),
  wallet: phosphor(WalletIcon),
  warning: phosphor(WarningIcon),
  workflow: phosphor(FlowArrowIcon),
} satisfies Record<string, AppIcon>;
