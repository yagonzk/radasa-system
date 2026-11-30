/**
 * Tipos e catálogo de pedágios nacionais do Radasa.
 * O snapshot é gerado por `pnpm run pedagios:atualizar` (fonte ANTT / OSM).
 * Não substitua por uma lista vazia: impediria a detecção automática de pedágios.
 */
import { GENERATED_TOLL_PLAZAS, GENERATED_TOLL_META } from "./pedagios-nacional.generated.js";

export type LocalTollPlaza = {
  id: string;
  name: string;
  road: string;
  km?: string;
  city: string;
  stateCode: string;
  concession: string;
  latitude: number;
  longitude: number;
  matchRadiusKm: number;
  pricing:
    | { kind: "UNKNOWN" }
    | { kind: "PER_AXLE"; perAxle: number; maxPrice?: number }
    | { kind: "BY_AXLES"; values: Record<number, number>; nineOrMore?: number };
  sourceUrl: string;
  tariffUpdatedAt: string;
  sourceKind?: string;
  routeHint?: { cityA: string; cityB: string; kmFromCityA?: number; maxRouteKm?: number };
};

export const LOCAL_TOLL_PLAZAS: LocalTollPlaza[] = GENERATED_TOLL_PLAZAS;
export const NATIONAL_TOLL_BASE_META = GENERATED_TOLL_META;
