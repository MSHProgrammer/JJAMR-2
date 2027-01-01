export const GAME_ICON_IMAGES: Record<string, string> = {
  broken_tv: '/assets/game_icons/broken_tv.png',
  ism_hayawan: '/assets/game_icons/ism_hayawan.png',
  smart_detective: '/assets/game_icons/smart_detective.png',
  jamrain: '/assets/game_icons/jamrain.png',
  barrah_salfa: '/assets/game_icons/barrah_salfa.png',
  mafia_no_hakam: '/assets/game_icons/mafia_no_hakam.png',
  huroof_jamr: '/assets/game_icons/huroof_jamr.png',
  guess_price: '/assets/game_icons/guess_price.png',
};

export function getGameIconImage(
  game: { id: string; imageUrl?: string } | null | undefined,
): string | undefined {
  if (!game) return undefined;
  return GAME_ICON_IMAGES[game.id] || game.imageUrl || undefined;
}
