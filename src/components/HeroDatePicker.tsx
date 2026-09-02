import { CalendarDate, parseDate } from '@internationalized/date';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { DatePicker, Calendar } from '@heroui/react';
import { Group } from 'react-aria-components/DatePicker';

interface HeroDatePickerProps {
  value: string | null | undefined;
  onChange: (value: string | null) => void;
  className?: string;
  placeholder?: string;
}

export default function HeroDatePicker({ value, onChange, className, placeholder }: HeroDatePickerProps) {
  const parsed = value ? parseDate(value) : null;

  return (
    <DatePicker.Root
      className={className}
      value={parsed as CalendarDate | null}
      onChange={(d) => onChange(d ? d.toString() : null)}
      aria-label={placeholder ?? 'เลือกวันที่'}
    >
      <Group className="pos-input flex w-full items-center">
        <DatePicker.Trigger className="flex w-full items-center justify-between gap-2 px-3">
          <span className={parsed ? 'text-[var(--pos-text)]' : 'text-[var(--pos-muted)]'}>
            {parsed ? parsed.toString() : (placeholder ?? 'เลือกวันที่')}
          </span>
          <CalendarDays size={16} className="text-[var(--pos-muted)]" />
        </DatePicker.Trigger>
      </Group>
      <DatePicker.Popover>
        <Calendar.Root>
          <Calendar.Header>
            <Calendar.NavButton slot="previous">
              <ChevronLeft size={16} />
            </Calendar.NavButton>
            <Calendar.Heading />
            <Calendar.NavButton slot="next">
              <ChevronRight size={16} />
            </Calendar.NavButton>
          </Calendar.Header>
          <Calendar.Grid>
            <Calendar.GridHeader>
              {(day) => <Calendar.HeaderCell>{day}</Calendar.HeaderCell>}
            </Calendar.GridHeader>
            <Calendar.GridBody>
              {(date) => (
                <Calendar.Cell date={date}>
                  {({ formattedDate }) => <Calendar.CellIndicator>{formattedDate}</Calendar.CellIndicator>}
                </Calendar.Cell>
              )}
            </Calendar.GridBody>
          </Calendar.Grid>
        </Calendar.Root>
      </DatePicker.Popover>
    </DatePicker.Root>
  );
}
