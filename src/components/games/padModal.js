const MODALS = '[aria-modal="true"], dialog[open], #guide-panel, [data-pad-menu], .world-gate[role="dialog"], .world-unfit, .loading-veil:not(.is-done):has(.loading-veil-skip), .hogwarts-list[role="dialog"], .surface-board[role="dialog"], .surface-heroes[role="dialog"], .mode-menu[role="dialog"], .assault-card[role="dialog"], .assault-spawn[role="dialog"], .chase-result[role="dialog"]';

export function activePadModal() {
  return [...document.querySelectorAll(MODALS)].filter(el => el.getClientRects().length).at(-1);
}
