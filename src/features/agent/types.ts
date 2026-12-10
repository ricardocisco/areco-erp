import type { Capability, DraftSpec } from '../../data/types';
import type { Explanation } from '../../lib/explain';
import type { Decision } from '../../lib/permissions';
import type { AutomationEditSession } from '../../state/nav';
import type { DataQuery } from './parse';

export interface MatchView {
  reportId: string;
  score: number;
  missing: string[];
  /** Outros relatórios com a mesma consulta (mesmos dados, outro nome). */
  copies: number;
}

export type AgentReply =
  | {
      type: 'matches';
      spec: DraftSpec;
      prompt: string;
      matches: MatchView[];
      lockedFieldIds: string[];
      assumptions: string[];
      canCreate: Decision;
    }
  | { type: 'explain'; reportId: string; explanation: Explanation }
  | { type: 'clarify'; text: string; suggestions: string[] }
  | { type: 'draft-ready'; title: string; lockedCount: number }
  | { type: 'data-ready'; query: DataQuery; text: string }
  | { type: 'denied'; title: string; reason: string; capability?: Capability }
  | { type: 'automation-draft'; session: AutomationEditSession; text: string }
  | { type: 'error'; text: string; retry: () => void }
  | { type: 'info'; text: string };

export interface AgentMessage {
  id: string;
  from: 'person' | 'agent';
  text?: string;
  reply?: AgentReply;
}

export interface PendingWork {
  steps: string[];
  current: number;
}
