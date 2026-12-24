export interface SaveProfile {
  version: number;
  runsPlayed: number;
  victories: number;
  bestFloor: number;
  bestLevel: number;
  totalKills: number;
  discoveredCards: string[];
}

const SAVE_KEY = 'pixel_awakening_save_v2';

function defaultProfile(): SaveProfile {
  return {
    version: 2,
    runsPlayed: 0,
    victories: 0,
    bestFloor: 1,
    bestLevel: 1,
    totalKills: 0,
    discoveredCards: [],
  };
}

export class SaveManager {
  profile: SaveProfile;

  constructor() {
    this.profile = this.load();
  }

  private load(): SaveProfile {
    if (typeof localStorage === 'undefined') return defaultProfile();
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return defaultProfile();
      const parsed = JSON.parse(raw) as Partial<SaveProfile>;
      if (parsed.version !== 2) return defaultProfile();
      return { ...defaultProfile(), ...parsed };
    } catch {
      return defaultProfile();
    }
  }

  save(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.profile));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }

  recordRunEnd(opts: { victory: boolean; floor: number; level: number; kills: number; cardIds: string[] }): void {
    this.profile.runsPlayed++;
    if (opts.victory) this.profile.victories++;
    this.profile.bestFloor = Math.max(this.profile.bestFloor, opts.floor);
    this.profile.bestLevel = Math.max(this.profile.bestLevel, opts.level);
    this.profile.totalKills += opts.kills;
    const set = new Set(this.profile.discoveredCards);
    for (const id of opts.cardIds) set.add(id);
    this.profile.discoveredCards = Array.from(set);
    this.save();
  }
}
