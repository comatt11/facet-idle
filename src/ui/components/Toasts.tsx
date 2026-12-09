import { toasts } from '../dispatch';

export function Toasts() {
  if (toasts.value.length === 0) return null;
  return (
    <div class="toasts" role="status" aria-live="polite">
      {toasts.value.map((t) => (
        <div key={t.id} class={`toast toast--${t.kind}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
}
