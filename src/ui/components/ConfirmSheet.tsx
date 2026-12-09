import type { ComponentChildren } from 'preact';

/**
 * Bottom sheet with a destructive confirm. Buttons sit in the thumb zone.
 * `confirmDisabled` lets callers gate on typed input (hard reset).
 */
export function ConfirmSheet({
  title,
  children,
  confirmLabel,
  onConfirm,
  onCancel,
  confirmDisabled = false,
  danger = false,
}: {
  title: string;
  children: ComponentChildren;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  confirmDisabled?: boolean;
  danger?: boolean;
}) {
  return (
    <div class="sheet-backdrop" onClick={onCancel} data-testid="confirm-sheet">
      <div
        class="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheet-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="sheet-title" class="sheet__title">
          {title}
        </h2>
        <div class="sheet__body">{children}</div>
        <div class="sheet__actions">
          <button type="button" class="btn btn--ghost" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            class={`btn ${danger ? 'btn--danger' : ''}`}
            disabled={confirmDisabled}
            onClick={onConfirm}
            data-testid="confirm-sheet-confirm"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
