/*
 * Análise de impacto: quem mais depende de uma consulta.
 * Mostrada antes de qualquer alteração que possa afetar outras pessoas.
 */
import type { Automation, QueryDef, Report } from '../data/types';

export interface Dependents {
  reports: Report[];
  automations: Automation[];
}

export function dependentsOf(queryId: string, reports: Report[], automations: Automation[]): Dependents {
  return {
    reports: reports.filter((r) => r.queryId === queryId && r.status !== 'arquivado'),
    automations: automations.filter((a) => a.queryId === queryId),
  };
}

/** Dependentes além do próprio relatório que está sendo editado. */
export function othersAffected(queryId: string, selfId: string | undefined, reports: Report[], automations: Automation[]): Dependents {
  const all = dependentsOf(queryId, reports, automations);
  return { reports: all.reports.filter((r) => r.id !== selfId), automations: all.automations };
}

export function describeChange(before: QueryDef, after: { fieldIds: string[]; filterIds: string[]; groupBy?: string }) {
  const added = after.fieldIds.filter((id) => !before.fieldIds.includes(id));
  const removed = before.fieldIds.filter((id) => !after.fieldIds.includes(id));
  const filtersAdded = after.filterIds.filter((id) => !before.filterIds.includes(id));
  const filtersRemoved = before.filterIds.filter((id) => !after.filterIds.includes(id));
  const groupChanged = (before.groupBy ?? '') !== (after.groupBy ?? '');
  const changed = added.length + removed.length + filtersAdded.length + filtersRemoved.length > 0 || groupChanged;
  return { added, removed, filtersAdded, filtersRemoved, groupChanged, changed };
}
