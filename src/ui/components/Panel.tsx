import type { ComponentChildren } from 'preact';

/** A raised card with a title row. Every screen is a stack of these. */
export function Panel({
  title,
  aside,
  children,
  testId,
}: {
  title?: string;
  aside?: ComponentChildren;
  children: ComponentChildren;
  testId?: string;
}) {
  return (
    <section class="panel" data-testid={testId}>
      {title && (
        <div class="panel__head">
          <h2 class="panel__title">{title}</h2>
          {aside && <div class="panel__aside">{aside}</div>}
        </div>
      )}
      {children}
    </section>
  );
}
