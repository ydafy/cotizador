import { DecorativeSvg, LinePath, lineWidths } from './line-path';

const VIEW_W = 28;
const VIEW_H = 20;

/**
 * The artboard's "Todo listo" mark (`.mark`): a chamfered block with a check
 * and three short rays, static, for the dark summary block. It goes on the
 * status line only, never next to the total. Decorative.
 */
export function ReadyMark({ height = VIEW_H }: { height?: number }) {
  const width = (height * VIEW_W) / VIEW_H;
  const w = lineWidths(width, VIEW_W);
  return (
    <DecorativeSvg
      width={width}
      height={height}
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
    >
      <LinePath
        d="M6 2H14L18 6V14L14 18H6L2 14V6Z"
        color="onInverse"
        width={w.line}
      />
      <LinePath d="M6 10.5L9 13.5L14.5 7" color="onInverse" width={w.line} />
      <LinePath
        d="M21 5L25 1M22 10H27M21 15L25 19"
        color="onInverseMuted"
        width={w.line}
      />
    </DecorativeSvg>
  );
}
