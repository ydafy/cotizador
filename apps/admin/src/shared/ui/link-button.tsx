import { Button as BaseButton } from '@base-ui/react/button';
import type { ComponentProps, ReactNode } from 'react';

export interface LinkButtonProps extends Omit<
  ComponentProps<typeof BaseButton>,
  'className' | 'render'
> {
  /** An icon before the text. */
  icon?: ReactNode;
}

/**
 * A text action that looks like a link and acts in place, such as
 * **Reenviar código**. To go to another page, use a router `Link`.
 */
export function LinkButton({
  icon,
  type = 'button',
  children,
  ...props
}: LinkButtonProps) {
  return (
    <BaseButton {...props} type={type} className="link-button">
      {icon}
      {children}
    </BaseButton>
  );
}
