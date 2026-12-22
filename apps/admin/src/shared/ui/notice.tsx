import type { ComponentProps, ReactNode } from 'react';

import { Icon } from './icon';

export interface NoticeProps extends Omit<
  ComponentProps<'div'>,
  'className' | 'title'
> {
  /** `danger` for a failure, `info` for neutral news. */
  tone: 'danger' | 'info';
  title: ReactNode;
  /** The explanation and, if any, the action that fixes it. */
  children?: ReactNode;
  /** The action at the end of a wide notice, beside the text. */
  action?: ReactNode;
}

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
      <Icon name={tone === 'danger' ? 'err' : 'info'} />
      <div className="notice__content">
        <p className="notice__title">{title}</p>
        {children}
      </div>
      {action}
    </div>
  );
}
