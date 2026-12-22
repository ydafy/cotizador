import { MIX_DESIGN_MAX_LINES } from '@cotizador/costs/mix-design-form';
import type { MixMaterial } from '@cotizador/costs/mix-design-rows';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/shared/ui/icon';

import { pickableByKind } from '../logic/mix-draft';

/** The button that adds a material, which takes the focus when no line is left. */
export const pickMaterialId = (materialId: string) =>
  `pick-material-${materialId}`;

const TITLE_ID = 'pick-material-title';
const REASON_ID = 'pick-material-reason';

/**
 * The materials that the recipe does not have yet, always beside it and by
 * kind (11-b-editor-con-insumos-al-lado.html). Choosing one adds its line, so
 * a material is in one place only and never twice.
 */
export function MaterialPicker({
  materials,
  chosenIds,
  priced,
  disabled,
  onPick,
}: {
  materials: readonly MixMaterial[];
  chosenIds: readonly string[];
  /** The materials with a price today. */
  priced: ReadonlySet<string>;
  disabled: boolean;
  onPick: (material: MixMaterial) => void;
}) {
  const { t } = useTranslation();
  const groups = pickableByKind(materials, chosenIds);
  const full = chosenIds.length >= MIX_DESIGN_MAX_LINES;
  return (
    <section className="page-group mix-pick" aria-labelledby={TITLE_ID}>
      <h2 id={TITLE_ID} className="page-group__title">
        {t('mixDesigns.editor.pick')}
      </h2>
      <div className="sillar mix-pick__card">
        {groups.length === 0 ? (
          <p className="mix-pick__note">{t('mixDesigns.editor.pickAllUsed')}</p>
        ) : (
          <>
            {full ? (
              <p id={REASON_ID} className="mix-pick__note">
                {t('mixDesigns.editor.pickFull', {
                  count: MIX_DESIGN_MAX_LINES,
                })}
              </p>
            ) : null}
            <section
              className="mix-pick__scroll"
              aria-label={t('mixDesigns.editor.pickList')}
              aria-describedby={full ? REASON_ID : undefined}
            >
              {groups.map((group) => (
                <div
                  key={group.kind}
                  // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a fieldset is for fields
                  role="group"
                  aria-label={t(`materials.filters.${group.kind}`)}
                >
                  <p className="mix-pick__kind" aria-hidden="true">
                    {t(`materials.filters.${group.kind}`)}
                  </p>
                  <ul
                    className="mix-pick__list"
                    // oxlint-disable-next-line jsx-a11y/no-redundant-roles -- Safari drops the role with `list-style: none`
                    role="list"
                  >
                    {group.materials.map((material) => {
                      const id = pickMaterialId(material.id);
                      const warningId = `${id}-warning`;
                      const hasPrice = priced.has(material.id);
                      return (
                        <li key={material.id}>
                          <button
                            type="button"
                            id={id}
                            className="mix-pick__item"
                            aria-label={t('mixDesigns.editor.pickOne', {
                              name: material.name,
                            })}
                            aria-describedby={hasPrice ? undefined : warningId}
                            disabled={disabled || full}
                            onClick={() => {
                              onPick(material);
                            }}
                          >
                            <Icon name="plus" />
                            <span className="mix-pick__name">
                              {material.name}
                            </span>
                            {hasPrice ? null : (
                              <span
                                id={warningId}
                                className="mix-table__warning"
                              >
                                <Icon name="warn" />
                                {t('costs.mixDesigns.noPrice')}
                              </span>
                            )}
                            <span className="mix-pick__unit">
                              {t(
                                `costs.mixDesigns.quantityUnits.${material.quantityUnit}`,
                              )}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </section>
          </>
        )}
      </div>
    </section>
  );
}
