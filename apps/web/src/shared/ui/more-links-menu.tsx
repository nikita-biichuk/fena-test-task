import { Link } from 'react-router';
import { EllipsisIcon } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu';

interface MoreLinksMenuProps {
  /** Names the trigger for assistive tech, so each row's menu says whose it is. */
  label: string;
  items: readonly { label: string; to: string }[];
}

/** The "More" menu of a table row: links to the views of what the row shows, each a real anchor. */
export function MoreLinksMenu({ label, items }: MoreLinksMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm" aria-label={label}>
          <EllipsisIcon aria-hidden="true" />
          More
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-44">
        {items.map((item) => (
          <DropdownMenuItem key={item.label} asChild>
            <Link to={item.to}>{item.label}</Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
