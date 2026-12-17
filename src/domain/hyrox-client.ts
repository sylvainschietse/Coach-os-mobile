// Le dernier test HYROX d'un client (demi-simulation), lu dans ses tests physiques.
import type { DemiSimulation, StationId } from './hyrox';
import { STATIONS_HYROX } from './hyrox';
import type { TestClient } from './tests-client';
import { champStation } from './tests-physiques/hyrox';
import { num } from './tests-physiques';

export interface DemiClient extends DemiSimulation {
  /** AAAA-MM-JJ. */
  date: string;
}

/** Le test HYROX le plus récent ; à date égale, le dernier saisi. */
export function dernierTestHyrox(tests: TestClient[]): DemiClient | undefined {
  const tries = [...tests].sort((a, b) => b.date.localeCompare(a.date));
  for (const t of tries) {
    const p = [...(t.protocoles ?? [])].reverse().find((x) => x.protocole === 'hyrox-demi');
    const total = p && num(p.valeurs, 'total');
    if (!p || total === undefined) continue;
    const stations: Partial<Record<StationId, number>> = {};
    for (const s of STATIONS_HYROX) {
      const v = num(p.valeurs, champStation(s.id));
      if (v !== undefined) stations[s.id] = v;
    }
    return { date: t.date, totalS: total, stations };
  }
  return undefined;
}
