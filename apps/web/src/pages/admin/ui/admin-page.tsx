import { Card, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';

const stats = ['Orders', 'Refund requests', 'Failed emails'];

export function AdminPage() {
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Admin dashboard</h1>
        <p className="text-sm text-muted-foreground">
          Placeholder. The real dashboard arrives with the admin spec.
        </p>
      </header>
      <section aria-label="Summary" className="grid gap-4 sm:grid-cols-3">
        {stats.map((label) => (
          <Card key={label} size="sm">
            <CardHeader>
              <CardDescription>{label}</CardDescription>
              <CardTitle className="text-2xl">0</CardTitle>
            </CardHeader>
          </Card>
        ))}
      </section>
    </div>
  );
}
