const CARDS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

/**
 * The shape of the grid until the first answer, still and hidden from a
 * screen reader: the page announces that it is loading.
 */
export function MaterialsSkeleton() {
  return (
    <ul className="materials-grid" aria-hidden="true">
      {CARDS.map((card) => (
        <li key={card} className="sillar material-card material-card--loading">
          <span className="skeleton-line skeleton-line--long" />
          <span className="skeleton-line skeleton-line--short" />
          <span className="skeleton-line skeleton-line--medium" />
          <span className="skeleton-line skeleton-line--trend" />
          <span className="skeleton-line skeleton-line--long" />
        </li>
      ))}
    </ul>
  );
}
