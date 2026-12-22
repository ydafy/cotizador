import {
  FiberIcon,
  PumpingIcon,
  WaterproofingIcon,
} from '@/shared/ui/illustrations/service-icons';

import type { Service } from '../logic/quote-form';

const ICONS = {
  pumping: PumpingIcon,
  fiber: FiberIcon,
  waterproofing: WaterproofingIcon,
} as const satisfies Record<Service, unknown>;

/** The 24 px line icon of a service row (T8). Decorative. */
export function ServiceIcon({ service }: { service: Service }) {
  const Icon = ICONS[service];
  return <Icon />;
}
