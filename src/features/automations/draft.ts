import type { AutomationDraft } from '../../lib/automation';

export function newAutomationDraft(ownerId: string): AutomationDraft {
  return {
    name: '',
    reportId: '',
    trigger: { kind: 'semanal', weekday: 1, time: '08:00' },
    agentId: '',
    integrationId: 'int_email',
    recipientIds: [ownerId],
    format: 'resumo',
    instructions: '',
    origin: 'manual',
  };
}
