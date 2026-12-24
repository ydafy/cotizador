import type { Material } from '@cotizador/costs/material-rows';
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';

/**
 * Opens a material's drawer in Insumos. Closing the drawer comes back to
 * Inicio (src/app/materials-page.tsx), and the focus to this link by its id.
 */
export function MaterialLink({
  id,
  material,
  className,
  children = material.name,
}: {
  id: string;
  material: Material;
  className: string;
  children?: ReactNode;
}) {
  return (
    <Link
      id={id}
      className={className}
      to="/insumos"
      search={{ insumo: material.id }}
      state={{ openedFromPage: true, openedFromLink: id }}
    >
      {children}
    </Link>
  );
}
