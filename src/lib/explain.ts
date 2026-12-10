/*
 * Explicação de um relatório em linguagem de negócio, sem nomes técnicos.
 * No produto real viria do modelo; aqui é montada a partir da definição,
 * o que também é o "gabarito" contra o qual a resposta do modelo seria checada.
 */
import { ENTITY, GROUP_LABEL, fieldById, filterById } from '../data/catalog';
import type { Automation, QueryDef, Report, User } from '../data/types';
import { canSeeField } from './permissions';

export interface Explanation {
  summary: string;
  shows: string[];
  hidden: string[];
  rules: string[];
  grouping?: string;
  sharedWith: { reports: number; automations: Automation[] };
  audience: string;
}

export function explainReport(
  report: Report,
  query: QueryDef,
  user: User,
  others: { reports: number; automations: Automation[] },
): Explanation {
  const fields = query.fieldIds.map((id) => fieldById(id)!).filter(Boolean);
  const shows = fields.filter((f) => canSeeField(user, f).allowed).map((f) => `${f.label}: ${f.description.toLowerCase()}`);
  const hidden = fields.filter((f) => !canSeeField(user, f).allowed).map((f) => f.label);
  const rules = query.filterIds.map((id) => filterById(id)?.label ?? id);
  const group = query.groupBy ? fieldById(query.groupBy)?.label.toLowerCase() : undefined;

  const entity = ENTITY[query.entity].label.toLowerCase();
  const summary =
    `Lista ${entity}` +
    (rules.length ? ` (${rules.map((r) => r.toLowerCase()).join('; ')})` : '') +
    (group ? `, agrupados por ${group}` : '') +
    '.';

  return {
    summary,
    shows,
    hidden,
    rules,
    grouping: group,
    sharedWith: others,
    audience: report.visibleTo.map((g) => GROUP_LABEL[g]).join(', '),
  };
}
