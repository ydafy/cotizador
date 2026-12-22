import type { ComponentProps, ReactNode } from 'react';

import { Icon, type IconName } from './icon';

export interface NoticeProps extends Omit<
  ComponentProps<'div'>,
  'className' | 'title'
> {
  /** `danger` for a failure, `success` for something done, `info` for neutral news. */
  tone: 'danger' | 'success' | 'info';
  title: ReactNode;
  /** The explanation and, if any, the action that fixes it. */
  children?: ReactNode;
  /** The action at the end of a wide notice, beside the text. */
  action?: ReactNode;
}

const ICONS = {
  danger: 'err',
  success: 'check',
  info: 'info',
} as const satisfies Record<NoticeProps['tone'], IconName>;

/**
 * A chamfered notice block. Base UI has no part for it. Pass `role="status"`
 * or `role="alert"` when it appears after the page loads.
 */
export function Notice({
  tone,
  title,
  children,
  action,
  ...props
}: NoticeProps) {
  return (
    <div {...props} className={`sillar notice notice--${tone}`}>
      <Icon name={ICONS[tone]} />
      <div className="notice__content">
        <p className="notice__title">{title}</p>
        {children}
      </div>
      {action}
    </div>
  );
}
