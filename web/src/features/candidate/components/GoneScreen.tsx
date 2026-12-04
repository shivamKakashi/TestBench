import { CenterScreen } from '@/components/layout/CenterScreen';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

export function GoneScreen({ message, onBack }: { message: string; onBack: () => void }) {
  return (
    <CenterScreen>
      <Card className="space-y-4 p-6">
        <h1 className="text-xl font-semibold">Session unavailable</h1>
        <p className="text-slate-500 dark:text-slate-400">{message}</p>
        <Button variant="primary" onClick={onBack}>Back to join page</Button>
      </Card>
    </CenterScreen>
  );
}
