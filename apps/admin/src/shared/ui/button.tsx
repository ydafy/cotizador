import { Button as BaseButton } from '@base-ui/react/button';
import type { ComponentProps, ReactNode } from 'react';

export interface ButtonProps extends Omit<
  ComponentProps<typeof BaseButton>,
  'className' | 'render'
> {
  /** `primary` is the one main action of a screen, in the action color. */
  variant?: 'default' | 'primary';
  /** Fills the width of its container. */
  block?: boolean;
  /** An icon before the text. */
  icon?: ReactNode;
}

/** A chamfered Sillar button on Base UI's Button. A plain button unless `type` says otherwise. */
export function Button({
  variant = 'default',
  block = false,
  icon,
  type = 'button',
  children,
  ...props
}: ButtonProps) {
  const className = [
    'sillar button',
    variant === 'primary' ? 'button--primary' : null,
    block ? 'button--block' : null,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <BaseButton {...props} type={type} className={className}>
      {icon}
      {children}
    </BaseButton>
  );
}
