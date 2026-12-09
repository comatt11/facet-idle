/** Thrown by WP0 stubs. WP2 replaces every throw with the real implementation. */
export class NotImplementedError extends Error {
  constructor(what: string) {
    super(`${what} is not implemented yet (WP2 economy engine)`);
    this.name = 'NotImplementedError';
  }
}

/** Thrown by actions when the state does not allow them (not enough Dust, locked tier...). */
export class ActionError extends Error {
  constructor(
    public readonly code:
      'insufficient-funds' | 'locked' | 'max-level' | 'empty-queue' | 'not-available' | 'invalid',
    message: string,
  ) {
    super(message);
    this.name = 'ActionError';
  }
}
