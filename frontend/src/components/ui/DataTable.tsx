import React, { useId, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { cn } from '../../utils/format';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right';
  sortValue?: (row: T) => string | number;
  render: (row: T) => React.ReactNode;
  className?: string;
  headerClassName?: string;
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export function DataTable<T>({
  caption,
  columns,
  rows,
  getRowKey,
  onRowClick,
  rowClassName,
  emptyMessage = 'No records available.',
  controlledSort,
  onSortChange,
}: {
  caption: string;
  columns: DataTableColumn<T>[];
  rows: T[];
  getRowKey: (row: T, index: number) => string;
  onRowClick?: (row: T) => void;
  rowClassName?: (row: T) => string;
  emptyMessage?: string;
  controlledSort?: { key: string; direction: 'ascending' | 'descending' } | null;
  onSortChange?: (key: string, direction: 'ascending' | 'descending') => void;
}) {
  const captionId = useId();
  const [internalSortState, setInternalSortState] = useState<{
    key: string;
    direction: 'ascending' | 'descending';
  } | null>(null);

  const sortState = controlledSort !== undefined ? controlledSort : internalSortState;

  const sortedRows = useMemo(() => {
    if (onSortChange) return rows;
    if (!sortState) return rows;
    const col = columns.find((c) => c.key === sortState.key);
    if (!col?.sortValue) return rows;
    const factor = sortState.direction === 'ascending' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const va = col.sortValue!(a);
      const vb = col.sortValue!(b);
      if (typeof va === 'number' && typeof vb === 'number') {
        return factor * (va - vb);
      }
      return factor * collator.compare(String(va), String(vb));
    });
  }, [rows, columns, sortState, onSortChange]);

  const toggleSort = (key: string) => {
    const nextDir: 'ascending' | 'descending' =
      sortState?.key === key && sortState.direction === 'ascending'
        ? 'descending'
        : 'ascending';
    if (onSortChange) {
      onSortChange(key, nextDir);
      return;
    }
    setInternalSortState({ key, direction: nextDir });
  };

  return (
    <div
      tabIndex={0}
      role="region"
      aria-labelledby={captionId}
      className="overflow-x-auto rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00BAF2]"
    >
      <table className="w-full min-w-[600px] border-collapse text-left text-xs sm:text-sm">
        <caption id={captionId} className="visually-hidden">
          {caption}
        </caption>
        <thead>
          <tr className="border-b border-[#E5EDF3] text-[11px] font-semibold uppercase tracking-wider text-[#718096]">
            {columns.map((col) => {
              const isSorted = sortState?.key === col.key;
              const ariaSort = isSorted ? sortState.direction : undefined;
              return (
                <th
                  key={col.key}
                  scope="col"
                  aria-sort={ariaSort}
                  className={cn(
                    col.sortValue ? 'p-0' : 'px-3.5 py-2.5',
                    col.align === 'right' ? 'text-right' : 'text-left',
                    col.headerClassName
                  )}
                >
                  {col.sortValue ? (
                    <button
                      type="button"
                      onClick={() => toggleSort(col.key)}
                      aria-description="Sortable"
                      className={cn(
                        'inline-flex w-full items-center gap-1.5 px-3.5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-[#718096] transition-colors hover:text-[#002970] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#00BAF2]',
                        col.align === 'right' ? 'justify-end' : 'justify-start'
                      )}
                    >
                      <span>{col.header}</span>
                      {isSorted ? (
                        sortState.direction === 'ascending' ? (
                          <ArrowUp className="h-3 w-3 text-[#002970]" aria-hidden="true" />
                        ) : (
                          <ArrowDown className="h-3 w-3 text-[#002970]" aria-hidden="true" />
                        )
                      ) : (
                        <ArrowUpDown className="h-3 w-3 text-[#CBD5E1]" aria-hidden="true" />
                      )}
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E5EDF3]">
          {sortedRows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-8 text-center text-xs text-[#718096]">
                {emptyMessage}
              </td>
            </tr>
          ) : (
            sortedRows.map((row, idx) => (
              <tr
                key={getRowKey(row, idx)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={cn(
                  'transition-colors',
                  onRowClick ? 'cursor-pointer hover:bg-[#F2FAFD]' : 'hover:bg-[#F2FAFD]',
                  rowClassName?.(row)
                )}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={cn(
                      'px-3.5 py-3',
                      col.align === 'right' ? 'text-right' : 'text-left',
                      col.className
                    )}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
