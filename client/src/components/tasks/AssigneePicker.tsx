import { UserX } from 'lucide-react';
import { FilterPicker, type FilterOption } from './FilterPicker';

export type AssigneeOption = FilterOption;

interface AssigneePickerProps {
  value: string;                 // user id, or 'none'
  options: AssigneeOption[];
  onChange: (id: string) => void;
  disabled?: boolean;
  /** Label for the unassigned entry. */
  emptyLabel?: string;
}

/**
 * Assignee form picker — the "everything" entry is Unassigned. Thin wrapper
 * around the shared FilterPicker so assignee forms and toolbar filters share
 * one implementation.
 */
export function AssigneePicker({ emptyLabel = 'Unassigned', ...props }: AssigneePickerProps) {
  return (
    <FilterPicker
      {...props}
      allValue="none"
      allLabel={emptyLabel}
      allIcon={UserX}
      fill
      searchPlaceholder="Search people…"
      emptyMessage="No one matches “{query}”."
    />
  );
}
