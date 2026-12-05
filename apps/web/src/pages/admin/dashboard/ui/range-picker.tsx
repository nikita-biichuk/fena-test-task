import { DASHBOARD_RANGES, type DashboardRange } from '@fena-test-task/shared';
import { Button } from '@/shared/ui/button';
import { RANGE_LABELS } from '../model/ranges';

interface RangePickerProps {
  range: DashboardRange;
  onChange: (range: DashboardRange) => void;
}

export function RangePicker({ range, onChange }: RangePickerProps) {
  return (
    <div role="group" aria-label="Time window" className="flex gap-1.5">
      {DASHBOARD_RANGES.map((value) => (
        <Button
          key={value}
          type="button"
          size="sm"
          className={value === range ? 'border-primary' : undefined}
          variant={value === range ? 'secondary' : 'outline'}
          aria-pressed={value === range}
          onClick={() => onChange(value)}
        >
          {RANGE_LABELS[value]}
        </Button>
      ))}
    </div>
  );
}
