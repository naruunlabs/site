

const Q = new URLSearchParams(location.search);

export const TRIAL_GAMES = ['break', 'jumprace', 'wall', 'escape'];
export const GAME_IDS = Q.get('games') === 'all' ? null : (Q.get('games') ? Q.get('games').split(',') : TRIAL_GAMES);

const ZONE_KEY = 'naruunplay.zone';
export const ZONE_DEFAULT = {
  footLine: 440,
  minTorso: 50,
  relTorso: 0.6,
  xMargin: 40,
  bright: 1.3
};
export const ZONE = { ...ZONE_DEFAULT };
try { Object.assign(ZONE, JSON.parse(localStorage.getItem(ZONE_KEY)) || {}); } catch (e) {}
export function saveZone() { try { localStorage.setItem(ZONE_KEY, JSON.stringify(ZONE)); } catch (e) {} }
export function resetZone() { Object.assign(ZONE, ZONE_DEFAULT); saveZone(); }
