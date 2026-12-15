"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/overlays";

/**
 * A trailing column with one Delete button per row, for tables without a row menu. Add it only for
 * roles the API lets delete; the caller confirms before deleting.
 */
export function deleteColumn<T>(name: (row: T) => string, onDelete: (row: T) => void): ColumnDef<T, unknown> {
  return {
    id: "delete",
    header: () => <span className="sr-only">Delete</span>,
    size: 48,
    enableSorting: false,
    enableHiding: false,
    enableResizing: false,
    cell: ({ row }) => (
      <Tooltip content="Delete">
        <Button
          size="icon-sm"
          variant="ghost"
          className="text-slate-400 hover:text-red-600"
          aria-label={`Delete ${name(row.original)}`}
          onClick={() => onDelete(row.original)}
        >
          <Trash2 />
        </Button>
      </Tooltip>
    ),
    meta: { label: "Delete", csv: () => "", actions: true },
  };
}
