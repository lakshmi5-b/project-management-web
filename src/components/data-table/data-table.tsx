"use client";

import {
  flexRender,
  functionalUpdate,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type ColumnOrderState,
  type Column,
  type ColumnSizingState,
  type Header,
  type HeaderContext,
  type Row,
  type RowSelectionState,
  type SortDirection,
  type SortingState,
  type VisibilityState,
} from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, Columns3, Download, Rows3, Rows4, X } from "lucide-react";
import { useCallback, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger, Tooltip } from "@/components/ui/overlays";
import { cn } from "@/lib/utils";

/* eslint-disable @typescript-eslint/no-explicit-any */
declare module "@tanstack/react-table" {
  interface ColumnMeta<TData, TValue> {
    /** Name shown in the column chooser and the CSV header when `header` isn't plain text. */
    label?: string;
    /** Plain value for CSV export. Defaults to the accessor value. */
    csv?: (row: TData) => string | number | boolean | null | undefined;
    /** This column takes the remaining width. */
    grow?: boolean;
    align?: "left" | "right";
    /** Hidden until the user turns it on in the column chooser. */
    defaultHidden?: boolean;
    /**
     * A row-actions column (an icon button or menu). Its cells don't truncate, because clipping a
     * button makes the browser draw a second "…" beside it, and they use tight, centred padding.
     */
    actions?: boolean;
    /** Keep TValue in use so the generic isn't flagged as unused. */
    _value?: TValue;
  }
}

export type Density = "comfortable" | "compact";

interface TablePrefs {
  visibility: VisibilityState;
  order: ColumnOrderState;
  sizing: ColumnSizingState;
  density: Density;
}

const ROW_HEIGHT: Record<Density, number> = { comfortable: 40, compact: 32 };
const VIRTUALIZE_AFTER = 60;

const DEFAULT_PREFS: TablePrefs = { visibility: {}, order: [], sizing: {}, density: "comfortable" };
const PREFS_EVENT = "pmt:table-prefs";

/** Column visibility, order, widths and density, remembered per table in this browser. */
function useTablePrefs(tableId: string) {
  const key = `pmt.table.${tableId}`;
  const raw = useSyncExternalStore(
    (notify) => {
      window.addEventListener("storage", notify);
      window.addEventListener(PREFS_EVENT, notify);
      return () => {
        window.removeEventListener("storage", notify);
        window.removeEventListener(PREFS_EVENT, notify);
      };
    },
    () => localStorage.getItem(key),
    () => null,
  );
  const prefs = useMemo<TablePrefs>(() => {
    if (!raw) return DEFAULT_PREFS;
    try {
      return { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<TablePrefs>) };
    } catch {
      return DEFAULT_PREFS;
    }
  }, [raw]);
  const setPrefs = useCallback(
    (update: (p: TablePrefs) => TablePrefs) => {
      const current = (() => {
        try {
          const r = localStorage.getItem(key);
          return r ? { ...DEFAULT_PREFS, ...(JSON.parse(r) as Partial<TablePrefs>) } : DEFAULT_PREFS;
        } catch {
          return DEFAULT_PREFS;
        }
      })();
      try {
        localStorage.setItem(key, JSON.stringify(update(current)));
      } catch {
        // Storage full or blocked: the choice just won't persist.
      }
      window.dispatchEvent(new Event(PREFS_EVENT));
    },
    [key],
  );
  return [prefs, setPrefs] as const;
}

/**
 * One CSV field. Text starting with = + - @ (or a tab / CR) is prefixed with an apostrophe so Excel and
 * Sheets show it instead of running it as a formula (CSV injection: a work item titled
 * `=HYPERLINK(...)` would otherwise become a live link or command in whoever opens the export).
 * Real numbers stay numbers.
 */
function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = typeof value === "object" ? JSON.stringify(value) : String(value as string | number | boolean | bigint);
  const safe = typeof value !== "number" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** Position of a column in the saved order (-1, so first, for columns added since it was saved). */
function orderOf(order: string[], id: string): number {
  return order.indexOf(id);
}

/** The checkbox column added when rows are selectable. Cells are drawn by the row (for shift-click). */
function selectColumn<T>(): ColumnDef<T, any> {
  return {
    id: "__select",
    size: 36,
    enableSorting: false,
    enableHiding: false,
    enableResizing: false,
    header: SelectAllHeader,
    cell: () => null,
  };
}

function SelectAllHeader<T>({ table }: Readonly<HeaderContext<T, unknown>>) {
  return (
    <input
      type="checkbox"
      aria-label="Select all rows"
      className="size-3.5 accent-brand-blue"
      checked={table.getIsAllRowsSelected()}
      ref={(el) => {
        if (el) el.indeterminate = table.getIsSomeRowsSelected();
      }}
      onChange={table.getToggleAllRowsSelectedHandler()}
    />
  );
}

function columnTitle<T>(column: Column<T, unknown>): string {
  if (column.columnDef.meta?.label) return column.columnDef.meta.label;
  return typeof column.columnDef.header === "string" ? column.columnDef.header : column.id;
}

function cellValue<T>(row: Row<T>, column: Column<T, unknown>): unknown {
  const csv = column.columnDef.meta?.csv;
  return csv ? csv(row.original) : row.getValue(column.id);
}

/** Downloads the given rows and columns as CSV (UTF-8 with BOM, so Excel reads accents). */
function downloadCsv<T>(columns: Column<T, unknown>[], rows: Row<T>[], name: string) {
  const header = columns.map((c) => csvCell(columnTitle(c)));
  const lines = rows.map((r) => columns.map((c) => csvCell(cellValue(r, c))).join(","));
  const blob = new Blob(["\uFEFF" + [header.join(","), ...lines].join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** Shift-click: sets every row between two clicked rows (in the current sort) to `value`. */
function selectRange<T>(rows: Row<T>[], from: number, to: number, value: boolean, current: RowSelectionState) {
  const [a, b] = from < to ? [from, to] : [to, from];
  const next = { ...current };
  for (let i = a; i <= b; i++) next[rows[i].id] = value;
  return next;
}

function densityButtonClass(active: boolean): string {
  return cn("rounded-control p-1", active ? "bg-slate-100 text-ink" : "text-slate-500 hover:text-ink");
}

/** A growing column takes the spare width (its size is a minimum); others keep their size. */
function headerWidth(grow: boolean | undefined, size: number) {
  return grow ? { minWidth: size } : { width: size };
}

/** Row background: selected beats the row open in the side panel, which beats plain hover. */
function rowTone(selected: boolean, active: boolean): string {
  if (selected) return "bg-brand-50/70";
  if (active) return "bg-brand-50/50 [&>td:first-child]:shadow-[inset_2px_0_0_var(--color-brand-blue)]";
  return "hover:bg-brand-50/30";
}

function ariaSort(sorted: false | SortDirection): "ascending" | "descending" | undefined {
  if (sorted === "asc") return "ascending";
  if (sorted === "desc") return "descending";
  return undefined;
}

function SortIcon({ sorted }: Readonly<{ sorted: false | SortDirection }>) {
  if (sorted === "asc") return <ArrowUp className="size-3" aria-hidden />;
  if (sorted === "desc") return <ArrowDown className="size-3" aria-hidden />;
  return null;
}

function HeaderLabel<T>({ header }: Readonly<{ header: Header<T, unknown> }>) {
  if (header.isPlaceholder) return null;
  const content = flexRender(header.column.columnDef.header, header.getContext());
  if (!header.column.getCanSort()) return content;
  return (
    <button
      type="button"
      onClick={header.column.getToggleSortingHandler()}
      className="inline-flex items-center gap-1 hover:text-ink"
    >
      {content}
      <SortIcon sorted={header.column.getIsSorted()} />
    </button>
  );
}

export interface DataTableProps<T> {
  /** Stable id for remembering column and density choices, e.g. "work-items". */
  tableId: string;
  data: T[];
  columns: ColumnDef<T, any>[];
  getRowId: (row: T) => string;
  onRowClick?: (row: T) => void;
  activeRowId?: string | null;
  /** Controlled sorting (for URL-synced sort). Leave out to let the table sort itself. */
  sorting?: SortingState;
  onSortingChange?: (sorting: SortingState) => void;
  /** Adds row checkboxes and a bulk action bar. */
  selectable?: boolean;
  bulkActions?: (rows: T[], clear: () => void) => ReactNode;
  /** File name stem for "Export CSV". Leave out to hide the button. */
  exportName?: string;
  /** Extra controls on the left of the toolbar (shown when nothing is selected). */
  toolbar?: ReactNode;
  footer?: ReactNode;
  empty?: ReactNode;
  /** CSS max-height for the scroll area; the header sticks inside it. */
  maxHeight?: string;
  label: string;
}

export function DataTable<T>({
  tableId,
  data,
  columns,
  getRowId,
  onRowClick,
  activeRowId,
  sorting: controlledSorting,
  onSortingChange,
  selectable,
  bulkActions,
  exportName,
  toolbar,
  footer,
  empty,
  maxHeight = "calc(100vh - 260px)",
  label,
}: Readonly<DataTableProps<T>>) {
  const [prefs, setPrefs] = useTablePrefs(tableId);
  const [ownSorting, setOwnSorting] = useState<SortingState>([]);
  const sorting = controlledSorting ?? ownSorting;
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const lastClicked = useRef<number | null>(null);

  const allColumns = useMemo<ColumnDef<T, any>[]>(
    () => (selectable ? [selectColumn<T>(), ...columns] : columns),
    [columns, selectable],
  );

  const defaultVisibility = useMemo<VisibilityState>(
    () => Object.fromEntries(columns.filter((c) => c.meta?.defaultHidden && c.id).map((c) => [c.id as string, false])),
    [columns],
  );

  // TanStack Table returns new functions every render, so the React Compiler skips this component.
  // That is the intended behaviour; the memoised inputs above keep it cheap.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns: allColumns,
    getRowId,
    state: {
      sorting,
      rowSelection,
      columnVisibility: { ...defaultVisibility, ...prefs.visibility },
      columnOrder: prefs.order.length ? ["__select", ...prefs.order.filter((id) => id !== "__select")] : [],
      columnSizing: prefs.sizing,
    },
    onSortingChange: (updater) => {
      const next = functionalUpdate(updater, sorting);
      if (onSortingChange) onSortingChange(next);
      else setOwnSorting(next);
    },
    onRowSelectionChange: setRowSelection,
    onColumnVisibilityChange: (u) =>
      setPrefs((p) => ({ ...p, visibility: functionalUpdate(u, { ...defaultVisibility, ...p.visibility }) })),
    onColumnSizingChange: (u) => setPrefs((p) => ({ ...p, sizing: functionalUpdate(u, p.sizing) })),
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    enableRowSelection: !!selectable,
    columnResizeMode: "onChange",
    defaultColumn: { minSize: 48, size: 140 },
  });

  const rows = table.getRowModel().rows;
  const selectedRows = table.getSelectedRowModel().rows.map((r) => r.original);
  const clearSelection = useCallback(() => setRowSelection({}), []);

  const scrollRef = useRef<HTMLDivElement>(null);
  const rowHeight = ROW_HEIGHT[prefs.density];
  const virtual = rows.length > VIRTUALIZE_AFTER;
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowHeight,
    overscan: 12,
    enabled: virtual,
  });
  const vItems = virtual ? virtualizer.getVirtualItems() : [];
  const padTop = virtual && vItems.length ? vItems[0].start : 0;
  const lastItem = vItems.at(-1);
  const padBottom = virtual && lastItem ? virtualizer.getTotalSize() - lastItem.end : 0;
  const renderRows = virtual ? vItems.map((v) => rows[v.index]) : rows;

  const leafColumns = table.getVisibleLeafColumns();
  const dataColumns = table.getAllLeafColumns().filter((c) => c.id !== "__select");

  const exportCsv = () =>
    downloadCsv(
      leafColumns.filter((c) => c.id !== "__select"),
      selectedRows.length ? table.getSelectedRowModel().rows : rows,
      exportName ?? "export",
    );

  const moveColumn = (id: string, delta: -1 | 1) => {
    const current = prefs.order.length ? prefs.order : dataColumns.map((c) => c.id);
    const i = current.indexOf(id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= current.length) return;
    const next = [...current];
    [next[i], next[j]] = [next[j], next[i]];
    setPrefs((p) => ({ ...p, order: next }));
  };
  const orderedDataColumns = prefs.order.length
    ? dataColumns.toSorted((a, b) => orderOf(prefs.order, a.id) - orderOf(prefs.order, b.id))
    : dataColumns;

  const cellPad = prefs.density === "compact" ? "px-3 py-1" : "px-3 py-2";

  return (
    <div className="flex flex-col overflow-hidden rounded-card border border-line bg-surface">
      {/* Toolbar: bulk actions replace the left side while rows are selected. */}
      <div className="flex min-h-11 flex-wrap items-center gap-2 border-b border-line px-3 py-1.5">
        {selectable && selectedRows.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Bulk actions">
            <span className="text-[13px] font-semibold text-ink">{selectedRows.length} selected</span>
            {bulkActions?.(selectedRows, clearSelection)}
            <Button size="sm" variant="ghost" onClick={clearSelection}>
              <X aria-hidden /> Clear
            </Button>
          </div>
        ) : (
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{toolbar}</div>
        )}
        <div className="ml-auto flex items-center gap-1">
          <fieldset className="flex rounded-control border border-slate-300 p-0.5" aria-label="Row density">
            <Tooltip content="Comfortable rows">
              <button
                type="button"
                aria-pressed={prefs.density === "comfortable"}
                onClick={() => setPrefs((p) => ({ ...p, density: "comfortable" }))}
                className={densityButtonClass(prefs.density === "comfortable")}
              >
                <Rows3 className="size-4" aria-hidden />
                <span className="sr-only">Comfortable rows</span>
              </button>
            </Tooltip>
            <Tooltip content="Compact rows">
              <button
                type="button"
                aria-pressed={prefs.density === "compact"}
                onClick={() => setPrefs((p) => ({ ...p, density: "compact" }))}
                className={densityButtonClass(prefs.density === "compact")}
              >
                <Rows4 className="size-4" aria-hidden />
                <span className="sr-only">Compact rows</span>
              </button>
            </Tooltip>
          </fieldset>
          <Popover>
            <PopoverTrigger asChild>
              <Button size="sm" variant="ghost">
                <Columns3 aria-hidden /> Columns
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-64 p-1.5">
              <p className="px-2 pb-1.5 pt-1 text-[12px] text-slate-500">Show, hide and reorder columns</p>
              <ul>
                {orderedDataColumns.map((c, i) => (
                  <li key={c.id} className="flex items-center gap-1 rounded-control px-2 py-1 hover:bg-canvas">
                    <label className="flex min-w-0 flex-1 items-center gap-2 text-[13px]">
                      <input
                        type="checkbox"
                        className="size-3.5 accent-brand-blue"
                        checked={c.getIsVisible()}
                        disabled={!c.getCanHide()}
                        onChange={c.getToggleVisibilityHandler()}
                      />
                      <span className="truncate">{columnTitle(c)}</span>
                    </label>
                    <button
                      type="button"
                      className="rounded p-0.5 text-slate-500 hover:bg-slate-200 disabled:opacity-30"
                      disabled={i === 0}
                      onClick={() => moveColumn(c.id, -1)}
                      aria-label={`Move ${columnTitle(c)} left`}
                    >
                      <ChevronUp className="size-3.5" aria-hidden />
                    </button>
                    <button
                      type="button"
                      className="rounded p-0.5 text-slate-500 hover:bg-slate-200 disabled:opacity-30"
                      disabled={i === orderedDataColumns.length - 1}
                      onClick={() => moveColumn(c.id, 1)}
                      aria-label={`Move ${columnTitle(c)} right`}
                    >
                      <ChevronDown className="size-3.5" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="mt-1 w-full rounded-control px-2 py-1.5 text-left text-[13px] text-brand-blue hover:bg-canvas"
                onClick={() => setPrefs((p) => ({ ...p, visibility: {}, order: [], sizing: {} }))}
              >
                Reset columns
              </button>
            </PopoverContent>
          </Popover>
          {exportName && (
            <Button size="sm" variant="ghost" onClick={exportCsv} disabled={rows.length === 0}>
              <Download aria-hidden /> {selectedRows.length ? `Export ${selectedRows.length}` : "Export CSV"}
            </Button>
          )}
        </div>
      </div>

      {rows.length === 0 && empty ? (
        empty
      ) : (
        <div ref={scrollRef} className="overflow-auto" style={{ maxHeight }}>
          <table
            className="w-full table-fixed border-separate border-spacing-0 text-[13px]"
            style={{ minWidth: table.getTotalSize() }}
            aria-label={label}
            aria-rowcount={rows.length + 1}
          >
            <thead className="sticky top-0 z-10 bg-canvas/95 text-left text-[12px] text-slate-500 backdrop-blur-sm">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((h) => {
                    const sorted = h.column.getIsSorted();
                    const grow = h.column.columnDef.meta?.grow;
                    return (
                      <th
                        key={h.id}
                        scope="col"
                        aria-sort={ariaSort(sorted)}
                        className={cn(
                          "relative border-b border-line px-3 py-2 font-medium",
                          h.column.columnDef.meta?.align === "right" && "text-right",
                        )}
                        style={headerWidth(grow, h.getSize())}
                      >
                        <HeaderLabel header={h} />
                        {h.column.getCanResize() && (
                          <button
                            type="button"
                            tabIndex={-1}
                            aria-label={`Resize ${h.column.columnDef.meta?.label ?? h.column.id}`}
                            onMouseDown={h.getResizeHandler()}
                            onTouchStart={h.getResizeHandler()}
                            onDoubleClick={() => h.column.resetSize()}
                            className={cn(
                              "absolute right-0 top-1/4 h-1/2 w-1 cursor-col-resize select-none rounded-full border-0 p-0",
                              h.column.getIsResizing() ? "bg-brand-blue" : "bg-transparent hover:bg-slate-300",
                            )}
                          />
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody>
              {padTop > 0 && (
                <tr>
                  <td aria-hidden="true" style={{ height: padTop }} colSpan={leafColumns.length} />
                </tr>
              )}
              {renderRows.map((row) => {
                const selected = row.getIsSelected();
                return (
                  <tr
                    key={row.id}
                    aria-selected={selectable ? selected : undefined}
                    style={{ height: rowHeight }}
                    className={cn(
                      "group transition-colors",
                      onRowClick && "cursor-pointer",
                      rowTone(selected, activeRowId === row.id),
                    )}
                    onClick={(e) => {
                      if (!onRowClick) return;
                      if ((e.target as HTMLElement).closest("button, a, input, label, [role=menuitem]")) return;
                      onRowClick(row.original);
                    }}
                  >
                    {row.getVisibleCells().map((cell) =>
                      cell.column.id === "__select" ? (
                        <td key={cell.id} className={cn("border-b border-slate-100", cellPad)}>
                          <input
                            type="checkbox"
                            className="size-3.5 accent-brand-blue"
                            aria-label="Select row"
                            checked={selected}
                            onChange={() => {}}
                            onClick={(e) => {
                              const sortedIndex = rows.findIndex((r) => r.id === row.id);
                              if (e.shiftKey && lastClicked.current !== null) {
                                setRowSelection(selectRange(rows, lastClicked.current, sortedIndex, !selected, rowSelection));
                              } else {
                                row.toggleSelected();
                              }
                              lastClicked.current = sortedIndex;
                            }}
                          />
                        </td>
                      ) : cell.column.columnDef.meta?.actions ? (
                        <td key={cell.id} className={cn("border-b border-slate-100", cellPad, "px-1 text-center")}>
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ) : (
                        <td
                          key={cell.id}
                          className={cn(
                            "truncate border-b border-slate-100",
                            cellPad,
                            cell.column.columnDef.meta?.align === "right" && "text-right",
                          )}
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ),
                    )}
                  </tr>
                );
              })}
              {padBottom > 0 && (
                <tr>
                  <td aria-hidden="true" style={{ height: padBottom }} colSpan={leafColumns.length} />
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      {footer && <div className="border-t border-line px-3 py-2 text-[12px] text-slate-500">{footer}</div>}
    </div>
  );
}
