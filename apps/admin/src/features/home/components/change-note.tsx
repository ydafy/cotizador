import type { PriceChange } from '@cotizador/costs/price-change';

import { useMaterialLabels } from '@/shared/materials/use-material-labels';
import { Icon } from '@/shared/ui/icon';

/** "+$2.00 sobre el anterior", in pesos and never a percentage (S4). */
export function ChangeNote({ change }: { change: PriceChange }) {
  const labels = useMaterialLabels();
  const difference = change.kind === 'changed' ? change.differenceCents : 0;
  return (
    <p className="home-change">
      {difference === 0 ? null : <Icon name={difference > 0 ? 'up' : 'down'} />}
      {labels.change(change)}
    </p>
  );
}
