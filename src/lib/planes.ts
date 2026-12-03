import { PLANES_ACTIVOS } from '../config';

export type PlanId = 'gratis' | 'apicultor' | 'pro';

export const LIMITE_COLONIAS_GRATIS = 5;

export const PRECIO_PLAN_APICULTOR_USD = 5;

export interface EstadoPlan {
  plan: PlanId;
  ilimitado: boolean;
}

export const estadoPlan = (esAdmin: boolean, plan: PlanId = 'gratis'): EstadoPlan => {
  if (esAdmin) return { plan: 'pro', ilimitado: true };
  return { plan, ilimitado: plan !== 'gratis' };
};

export const limiteColonias = (estado: EstadoPlan): number =>
  !PLANES_ACTIVOS || estado.ilimitado ? Infinity : LIMITE_COLONIAS_GRATIS;

export const puedeAgregarColonia = (estado: EstadoPlan, totalActual: number): boolean =>
  totalActual < limiteColonias(estado);

export const mensajeLimiteColonias = `Llegaste al límite de ${LIMITE_COLONIAS_GRATIS} colonias del plan gratis.`;
