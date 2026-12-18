import { RARITY, WEAPONS } from './data';
import type { WeaponInst } from './game';

/** Serviço pessoal do ferreiro: nunca gasta o ouro do aliado nem consome a relíquia no chão. */
export function rarityTerms(w: WeaponInst | null | undefined, region: number) {
  if (!w || !Object.prototype.hasOwnProperty.call(WEAPONS, w.id) || !Number.isInteger(w.rarity) || !RARITY[w.rarity]) return null;
  const next = w.rarity + 1;
  if (!RARITY[next]) return null;
  const price = [90, 150, 225][w.rarity] + 15 * Math.max(0, Math.min(2, region));
  return { from: w.rarity, next, price } as const;
}

type Wallet = {
  gold: number;
  magSize: (w: WeaponInst) => number;
  reserveMax: (w: WeaponInst) => number;
};

/** Sincrônico com a carteira local; aplicar duas vezes os mesmos termos não cobra duas vezes. */
export function purchaseRarity(w: WeaponInst, wallet: Wallet, terms: NonNullable<ReturnType<typeof rarityTerms>>, region: number): 'ok' | 'stale' | 'funds' {
  const now = rarityTerms(w, region);
  if (!now || now.from !== terms.from || now.next !== terms.next || now.price !== terms.price) return 'stale';
  if (!Number.isFinite(wallet.gold) || wallet.gold < now.price) return 'funds';
  const prospective = { ...w, rarity: now.next };
  const nextMag = Math.min(w.mag, wallet.magSize(prospective));
  const nextReserve = Math.min(w.reserve, wallet.reserveMax(prospective));
  wallet.gold -= now.price;
  w.rarity = now.next;
  w.mag = nextMag;
  w.reserve = nextReserve;
  return 'ok';
}
