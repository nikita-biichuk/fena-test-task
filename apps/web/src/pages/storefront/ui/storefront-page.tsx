import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/shared/ui/card';

const placeholders = ['Oak side table', 'Desk lamp', 'Wireless speaker'];

export function StorefrontPage() {
  return (
    <div className="flex flex-col gap-10">
      <section aria-labelledby="storefront-title" className="flex flex-col gap-4">
        <Badge variant="secondary" className="w-fit">
          Storefront
        </Badge>
        <h1 id="storefront-title" className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Furniture and electronics, priced in your currency
        </h1>
        <p className="max-w-prose text-muted-foreground">
          Products, cart and checkout arrive in later specs. This page only proves the storefront
          layout.
        </p>
        <div>
          <Button disabled>Browse products</Button>
        </div>
      </section>
      <section aria-label="Featured products" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {placeholders.map((name) => (
          <Card key={name}>
            <CardHeader>
              <CardTitle>{name}</CardTitle>
              <CardDescription>Placeholder product</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="aspect-4/3 rounded-lg bg-muted" aria-hidden="true" />
            </CardContent>
            <CardFooter>
              <Button variant="outline" size="sm" disabled>
                Add to cart
              </Button>
            </CardFooter>
          </Card>
        ))}
      </section>
    </div>
  );
}
