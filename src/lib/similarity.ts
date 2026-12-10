/*
 * Semelhança entre relatórios: usada para avisar duplicatas e para o agente
 * sugerir um relatório que já existe antes de criar outro.
 */
import { fieldById, filterById } from '../data/catalog';
import type { DraftSpec, QueryDef, Report } from '../data/types';

const STOPWORDS = new Set(['de', 'da', 'do', 'das', 'dos', 'por', 'e', 'a', 'o', 'em', 'para', 'copia']);

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

function tokens(title: string): Set<string> {
  return new Set(
    normalize(title)
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length > 1 && !STOPWORDS.has(t)),
  );
}

/** Relatórios com a mesma consulta ou título muito parecido. */
export function findSimilarReports(report: Report, all: Report[]): Report[] {
  const mine = tokens(report.title);
  return all.filter((other) => {
    if (other.id === report.id || other.status === 'arquivado') return false;
    const theirs = tokens(other.title);
    const common = [...mine].filter((t) => theirs.has(t)).length;
    const overlap = common / Math.max(1, Math.min(mine.size, theirs.size));
    return (other.queryId === report.queryId && overlap >= 0.5) || overlap >= 0.8;
  });
}

export interface Match {
  report: Report;
  score: number;
  missing: string[];
}

/** Quanto uma consulta existente cobre o que a pessoa pediu (0 a 1) e o que falta. */
export function scoreQueryAgainstDraft(query: QueryDef, draft: DraftSpec): { score: number; missing: string[] } {
  if (query.entity !== draft.entity) return { score: 0, missing: [] };
  const fieldHits = draft.fieldIds.filter((id) => query.fieldIds.includes(id));
  const filterHits = draft.filterIds.filter((id) => query.filterIds.includes(id));
  const fieldScore = draft.fieldIds.length ? fieldHits.length / draft.fieldIds.length : 1;
  const filterScore = draft.filterIds.length ? filterHits.length / draft.filterIds.length : 1;
  const groupScore = !draft.groupBy || draft.groupBy === query.groupBy ? 1 : 0;
  const score = 0.5 * fieldScore + 0.3 * filterScore + 0.2 * groupScore;

  const missing = [
    ...draft.fieldIds.filter((id) => !query.fieldIds.includes(id)).map((id) => `campo "${fieldById(id)?.label}"`),
    ...draft.filterIds.filter((id) => !query.filterIds.includes(id)).map((id) => `filtro "${filterById(id)?.label}"`),
    ...(groupScore ? [] : [`agrupar por ${fieldById(draft.groupBy!)?.label.toLowerCase()}`]),
  ];
  return { score, missing };
}
