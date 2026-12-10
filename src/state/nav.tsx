/*
 * Navegação simples entre as três telas do protótipo, sem roteador.
 */
import { createContext, useContext, useState, type ReactNode } from 'react';
import type { DraftSpec, ModuleId } from '../data/types';
import type { DataQuery } from '../features/agent/parse';
import type { AutomationDraft } from '../lib/automation';

export type ReportTab = 'visao' | 'previa' | 'dependencias' | 'acesso' | 'historico';

export interface DraftSession {
  /** Muda a cada rascunho novo, para reiniciar a tela de revisão. */
  key: number;
  mode: 'new' | 'edit';
  sourceReportId?: string;
  spec: DraftSpec;
  origin: 'agente' | 'manual';
  /** Itens sugeridos pelo agente que a pessoa ainda não tocou. */
  aiFieldIds: string[];
  aiFilterIds: string[];
  prompt?: string;
}

export type PermissionsTab = 'meus' | 'pedidos' | 'pessoas' | 'agentes' | 'historico';

export interface AutomationEditSession {
  key: number;
  draft: AutomationDraft;
  aiKeys: Array<keyof AutomationDraft>;
  prompt?: string;
  assumptions: string[];
}

export type View =
  | { name: 'catalog'; module?: ModuleId }
  | { name: 'report'; id: string; tab?: ReportTab }
  | { name: 'draft'; draft: DraftSession }
  | { name: 'data'; key: number; query: DataQuery }
  | { name: 'agents' }
  | { name: 'agent'; id: string }
  | { name: 'automations' }
  | { name: 'automation'; id: string }
  | { name: 'automation-edit'; session: AutomationEditSession }
  | { name: 'integrations' }
  | { name: 'permissions'; tab?: PermissionsTab };

interface Nav {
  view: View;
  go: (view: View) => void;
}

const NavContext = createContext<Nav | null>(null);

export function NavProvider({ children }: { children: ReactNode }) {
  const [view, setView] = useState<View>({ name: 'catalog' });
  return <NavContext.Provider value={{ view, go: setView }}>{children}</NavContext.Provider>;
}

export function useNav(): Nav {
  const nav = useContext(NavContext);
  if (!nav) throw new Error('useNav precisa estar dentro de NavProvider');
  return nav;
}

let draftKey = 1;
export const nextDraftKey = () => draftKey++;

let dataKey = 1;
export const nextDataKey = () => dataKey++;

let automationKey = 1;
export const nextAutomationKey = () => automationKey++;
