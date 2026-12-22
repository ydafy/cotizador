import { useTranslation } from 'react-i18next';

import { Button } from './button';

/**
 * The buttons of a form in the side panel. The form is elsewhere in the panel:
 * the main button submits it by `formId`. Both wait while it saves.
 */
export function FormFoot({
  formId,
  busy,
  submitLabel,
  cancelLabel,
  onCancel,
}: {
  formId: string;
  busy: boolean;
  submitLabel: string;
  cancelLabel: string;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <Button onClick={onCancel} disabled={busy} focusableWhenDisabled>
        {cancelLabel}
      </Button>
      <Button
        type="submit"
        form={formId}
        variant="primary"
        disabled={busy}
        focusableWhenDisabled
      >
        {busy ? t('materials.form.saving') : submitLabel}
      </Button>
    </>
  );
}
