/**
 * Automation Prism perks (Phase 2, expansion plan feature 13). Owned by Y4.
 *
 * Foreman buys a turret when it costs at most maxDustShare of held Dust;
 * Quartermaster buys the best unlocked Dust pack under its share; Auto-Challenge
 * retries a boss when a win is projected (lode.ts challengeBoss / lodeView);
 * Deep Start moves a fresh run down to a share of the depth record in the
 * refine hook (Y4 also owns the lode.ts helper that skips depths and pays
 * skipped lodes and bosses). Each runs only when its perk is owned and its
 * switch in settings.automation is on.
 *
 * Contract (Y0): buy through ctx.buyMine / ctx.buyPacks (they price, seal and
 * dispatch like a player purchase); emit auto.turret / auto.pack per step.
 */
import type { EngineSystem } from './types';

export const automationSystem: EngineSystem = {
  id: 'automation',
};
