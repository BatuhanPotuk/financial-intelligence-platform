import { Link } from 'react-router-dom';
import { Database } from 'lucide-react';
import { buttonVariants } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { cn } from '@/lib/utils';

export function NotFound() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <Card className="w-full max-w-lg">
        <CardContent className="pt-6 space-y-4 text-center">
          <h1 className="font-display text-2xl font-bold tracking-tight text-text-primary">
            404 — Page Not Found
          </h1>
          <EmptyState
            compact
            headingAs="h2"
            icon={<Database className="h-5 w-5" />}
            title="The requested workspace route does not exist"
            description="Return to the Dashboard Overview or choose a route from the navigation sidebar."
            action={
              <Link to="/" className={cn(buttonVariants({ variant: 'primary', size: 'md' }))}>
                Back to Dashboard
              </Link>
            }
          />
        </CardContent>
      </Card>
    </div>
  );
}

export default NotFound;
