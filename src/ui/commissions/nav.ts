/**
 * Cross-screen requests from overlays that live outside the router (the
 * welcome-back modal): App switches route, PacksScreen starts the reveal.
 */
import { signal } from '@preact/signals';

/** Set to true to open the Packs tab and start revealing the queue. */
export const openPacksRequest = signal(false);
