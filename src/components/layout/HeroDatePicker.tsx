import { CalendarDate, parseDate } from '@internationalized/date';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { DatePicker, Calendar } from '@heroui/react';
import { Group } from 'react-aria-components/DatePicker';
import { useTranslation } from 'react-i18next';

interface HeroDatePickerProps {
  value: string | null | undefined;
  onChange: (value: string | null) => void;
  className?: string;
  placeholder?: string;
}

export default function HeroDatePicker({ value, onChange, className, placeholder }: HeroDatePickerProps) {
  const { t } = useTranslation();
  const parsed = value ? parseDate(value) : null;
  const fallback = t('common.selectDate');

  return (
    <DatePicker.Root
      className={`w-full ${className}`}
      value={parsed as CalendarDate | null}
      onChange={(d) => onChange(d ? d.toString() : null)}
      aria-label={placeholder ?? fallback}
    >
      <Group className="pos-input flex w-full items-center">
        <DatePicker.Trigger className="flex w-full items-center justify-between gap-2 px-3">
          <span className="hidden truncate text-[var(--pos-text)] sm:inline">
            {parsed ? parsed.toString() : (placeholder ?? fallback)}
          </span>
          <CalendarDays size={16} className="shrink-0 text-[var(--pos-muted)]" />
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
                  {({ formattedDate }) => formattedDate}
                </Calendar.Cell>
              )}
            </Calendar.GridBody>
          </Calendar.Grid>
        </Calendar.Root>
      </DatePicker.Popover>
    </DatePicker.Root>
  );
}
