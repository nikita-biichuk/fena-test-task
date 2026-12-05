import { DASHBOARD_RANGES, type DashboardRange } from '@fena-test-task/shared';
import { Button } from '@/shared/ui/button';
import { RANGE_LABELS } from '../model/ranges';

interface RangePickerProps {
  range: DashboardRange;
  onChange: (range: DashboardRange) => void;
}

/** The buttons that pick the window every figure follows. */
export function RangePicker({ range, onChange }: RangePickerProps) {
  return (
    <div role="group" aria-label="Time window" className="flex gap-1.5">
      {DASHBOARD_RANGES.map((value) => (
        <Button
          key={value}
          type="button"
          size="sm"
          variant={value === range ? 'default' : 'outline'}
          aria-pressed={value === range}
          onClick={() => onChange(value)}
        >
          {RANGE_LABELS[value]}
        </Button>
      ))}
    </div>
  );
}
