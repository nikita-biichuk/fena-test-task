import { PlusIcon } from 'lucide-react';
import type { AdminTemplate } from '@fena-test-task/shared';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';

interface VariablesCardProps {
  variables: AdminTemplate['variables'];
  /** Sample values from the last preview, shown beside each variable. */
  sample: Record<string, string>;
  onInsert: (name: string) => void;
}

/** The variables a template may use, each with a button that inserts it into the body. */
export function VariablesCard({ variables, sample, onInsert }: VariablesCardProps) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle role="heading" aria-level={2}>
          Variables
        </CardTitle>
        <CardDescription>
          Only these may be used. Required ones must appear in the subject or the body. Every value
          is escaped when the email is written.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col divide-y">
          {variables.map((variable) => (
            <li
              key={variable.name}
              className="flex flex-wrap items-start justify-between gap-2 py-2"
            >
              <div className="flex min-w-0 flex-col gap-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <code className="rounded bg-muted px-1.5 py-0.5 text-sm">{`{{${variable.name}}}`}</code>
                  <Badge variant={variable.required ? 'default' : 'outline'}>
                    {variable.required ? 'Required' : 'Optional'}
                  </Badge>
                </div>
                <p className="text-sm text-muted-foreground">
                  {variable.description}
                  {sample[variable.name]
                    ? ` · sample: ${sample[variable.name]?.split('\n')[0]}`
                    : ''}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="xs"
                aria-label={`Insert {{${variable.name}}} into the body`}
                onClick={() => onInsert(variable.name)}
              >
                <PlusIcon aria-hidden="true" />
                Insert
              </Button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
