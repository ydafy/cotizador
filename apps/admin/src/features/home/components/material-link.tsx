import type { Material } from '@cotizador/costs/material-rows';
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';

/**
 * Opens a material's drawer in Insumos. Closing the drawer comes back to
 * Inicio (src/app/materials-page.tsx).
 */
export function MaterialLink({
  material,
  className,
  children = material.name,
}: {
  material: Material;
  className: string;
  children?: ReactNode;
}) {
  return (
    <Link
      className={className}
      to="/insumos"
      search={{ insumo: material.id }}
      state={{ openedFromPage: true }}
    >
      {children}
    </Link>
  );
}
