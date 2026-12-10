/*
 * Estado da aplicação (sem back-end): relatórios, consultas e histórico.
 *
 * Três garantias de segurança moram aqui:
 * 1. Toda mudança passa por `commit`, que guarda o estado anterior (desfazer).
 * 2. O histórico só cresce: desfazer não apaga registros, acrescenta um "desfez".
 * 3. Salvar é assíncrono e pode falhar (modo demonstração); a falha não altera nada.
 */
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { ENTITY } from '../data/catalog';
import { SEED_AUDIT, SEED_QUERIES, SEED_REPORTS } from '../data/seed';
import type { AuditAction, AuditEntry, DraftSpec, GroupId, QueryDef, Report, User } from '../data/types';
import type { DataKind } from '../features/agent/parse';
import type { ExportFormat } from '../lib/exportFiles';
import { canExportPersonalData } from '../lib/permissions';
import { usePlatformState, type PlatformState } from './platform';

interface Data {
  reports: Report[];
  queries: QueryDef[];
  audit: AuditEntry[];
}

export interface DemoSettings {
  agentFails: boolean;
  saveFails: boolean;
}

export type UndoToken = number;

export type ExportKind = DataKind | 'relatorio';

export interface ExportEntry {
  id: string;
  at: string;
  actorId: string;
  kind: ExportKind;
  reportId?: string;
  format: ExportFormat;
  dataset: string;
  filename: string;
  rows: number;
  columns: string[];
  personal: boolean;
  reason?: string;
}

export type ExportInput = Omit<ExportEntry, 'id' | 'at' | 'actorId'>;

export interface SaveInput {
  spec: DraftSpec;
  publish: boolean;
  visibleTo: GroupId[];
  origin: 'manual' | 'agente';
  copiedFrom?: Report;
}

interface Store extends Data, Omit<PlatformState, 'resetPlatform'> {
  user: User;
  setUserId: (id: string) => void;
  demo: DemoSettings;
  setDemo: (patch: Partial<DemoSettings>) => void;
  resetData: () => void;
  queryById: (id: string) => QueryDef | undefined;
  reportById: (id: string) => Report | undefined;
  createReport: (input: SaveInput) => Promise<{ report: Report; undo: UndoToken }>;
  updateReport: (reportId: string, spec: DraftSpec, origin: 'manual' | 'agente') => Promise<UndoToken>;
  setAccess: (reportId: string, groups: GroupId[], publish?: boolean) => Promise<UndoToken>;
  toggleOfficial: (reportId: string) => UndoToken;
  archive: (reportId: string) => UndoToken;
  restoreVersion: (entry: AuditEntry) => UndoToken;
  undo: (token: UndoToken) => void;
  exports: ExportEntry[];
  logExport: (input: ExportInput) => Promise<ExportEntry>;
}

export type StoreReader = Pick<Store, 'user' | 'people' | 'demo' | 'reports' | 'queries' | 'automations' | 'agents' | 'integrations' | 'queryById' | 'reportById'>;

const StoreContext = createContext<Store | null>(null);

const initialData = (): Data => ({
  reports: structuredClone(SEED_REPORTS),
  queries: structuredClone(SEED_QUERIES),
  audit: structuredClone(SEED_AUDIT),
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
let seq = 0;
const uid = (prefix: string) => `${prefix}${Date.now().toString(36)}${(seq++).toString(36)}`;

export class SaveError extends Error {}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>(initialData);
  const [userId, setUserId] = useState('u_marina');
  const [demo, setDemoState] = useState<DemoSettings>({ agentFails: false, saveFails: false });
  const [exports, setExports] = useState<ExportEntry[]>([]);

  // Referências sempre atualizadas para uso dentro de funções assíncronas.
  const dataRef = useRef(data);
  dataRef.current = data;
  const demoRef = useRef(demo);
  demoRef.current = demo;
  const snapshots = useRef(new Map<UndoToken, { data: Data; label: string; reportId: string; actorId: string }>());
  const nextToken = useRef(1);

  const platform = usePlatformState({
    userId,
    saveFails: () => demoRef.current.saveFails,
    agentFails: () => demoRef.current.agentFails,
    reports: () => dataRef.current.reports,
    queries: () => dataRef.current.queries,
  });
  const { resetPlatform, ...platformState } = platform;
  const user = platform.user;
  const userRef = useRef(user);
  userRef.current = user;

  const entry = useCallback(
    (reportId: string, action: AuditAction, detail: string, origin: 'manual' | 'agente', before?: AuditEntry['before']): AuditEntry => ({
      id: uid('a'),
      reportId,
      at: new Date().toISOString(),
      actorId: userRef.current.id,
      action,
      detail,
      origin,
      before,
    }),
    [],
  );

  /** Aplica uma mudança guardando o estado anterior. Devolve o token para desfazer. */
  const commit = useCallback((label: string, reportId: string, change: (d: Data) => Data): UndoToken => {
    const token = nextToken.current++;
    snapshots.current.set(token, { data: dataRef.current, label, reportId, actorId: userRef.current.id });
    const next = change(dataRef.current);
    dataRef.current = next;
    setData(next);
    return token;
  }, []);

  const undo = useCallback(
    (token: UndoToken) => {
      const snap = snapshots.current.get(token);
      // Só quem fez a ação pode desfazê-la.
      if (!snap || snap.actorId !== userRef.current.id) return;
      snapshots.current.delete(token);
      const current = dataRef.current;
      // Restaura relatórios e consultas; o histórico é preservado e ganha um registro.
      const next: Data = {
        reports: snap.data.reports,
        queries: snap.data.queries,
        audit: [...current.audit, entry(snap.reportId, 'desfez', `Desfez: ${snap.label}.`, 'manual')],
      };
      dataRef.current = next;
      setData(next);
    },
    [entry],
  );

  const guardSave = useCallback(async () => {
    await wait(700);
    if (demoRef.current.saveFails) {
      throw new SaveError('Não foi possível salvar agora. Nada foi alterado e seu rascunho continua aqui.');
    }
  }, []);

  const createReport: Store['createReport'] = useCallback(
    async ({ spec, publish, visibleTo, origin, copiedFrom }) => {
      await guardSave();
      const d = dataRef.current;
      const code = Math.max(60000, ...d.reports.map((r) => r.code)) + 1;
      const query: QueryDef = {
        id: uid('q'),
        code: Math.max(...d.queries.map((q) => q.code)) + 1,
        name: spec.title,
        entity: spec.entity,
        fieldIds: spec.fieldIds,
        filterIds: spec.filterIds,
        groupBy: spec.groupBy,
      };
      const report: Report = {
        id: uid('r'),
        code,
        title: spec.title,
        module: ENTITY[spec.entity].module,
        queryId: query.id,
        ownerId: userRef.current.id,
        status: publish ? 'publicado' : 'rascunho',
        official: false,
        visibleTo: publish ? visibleTo : [],
        updatedAt: new Date().toISOString(),
      };
      const created = entry(
        report.id,
        'criou',
        copiedFrom ? `Cópia de "${copiedFrom.title}", com ajustes.` : origin === 'agente' ? 'Criado a partir de um rascunho do agente, revisado pela pessoa.' : 'Relatório criado.',
        origin,
      );
      const audits = [created];
      if (publish) audits.push(entry(report.id, 'publicou', `Publicado para ${visibleTo.length} grupo(s).`, origin));
      const undoToken = commit(publish ? `publicação de "${report.title}"` : `criação de "${report.title}"`, report.id, (cur) => ({
        reports: [report, ...cur.reports],
        queries: [...cur.queries, query],
        audit: [...cur.audit, ...audits],
      }));
      return { report, undo: undoToken };
    },
    [commit, entry, guardSave],
  );

  const updateReport: Store['updateReport'] = useCallback(
    async (reportId, spec, origin) => {
      await guardSave();
      const d = dataRef.current;
      const report = d.reports.find((r) => r.id === reportId)!;
      const query = d.queries.find((q) => q.id === report.queryId)!;
      const shared = d.reports.filter((r) => r.queryId === query.id && r.id !== reportId).length > 0;
      const before = { report, query };
      const nextQuery: QueryDef = { ...query, fieldIds: spec.fieldIds, filterIds: spec.filterIds, groupBy: spec.groupBy };
      const nextReport: Report = { ...report, title: spec.title, updatedAt: new Date().toISOString() };
      const log = entry(
        reportId,
        shared ? 'alterou_consulta' : 'editou',
        shared ? `Alterou a consulta compartilhada "${query.name}".` : 'Ajustou campos e filtros.',
        origin,
        before,
      );
      return commit(`alteração de "${report.title}"`, reportId, (cur) => ({
        reports: cur.reports.map((r) => (r.id === reportId ? nextReport : r)),
        queries: cur.queries.map((q) => (q.id === query.id ? nextQuery : q)),
        audit: [...cur.audit, log],
      }));
    },
    [commit, entry, guardSave],
  );

  const setAccess: Store['setAccess'] = useCallback(
    async (reportId, groups, publish) => {
      await guardSave();
      const d = dataRef.current;
      const report = d.reports.find((r) => r.id === reportId)!;
      const query = d.queries.find((q) => q.id === report.queryId)!;
      const next: Report = {
        ...report,
        visibleTo: groups,
        status: publish ? 'publicado' : report.status,
        updatedAt: new Date().toISOString(),
      };
      const log = entry(
        reportId,
        publish ? 'publicou' : 'alterou_acesso',
        publish ? `Publicado para ${groups.length} grupo(s).` : 'Alterou quem pode ver.',
        'manual',
        { report, query },
      );
      return commit(publish ? `publicação de "${report.title}"` : `acesso de "${report.title}"`, reportId, (cur) => ({
        ...cur,
        reports: cur.reports.map((r) => (r.id === reportId ? next : r)),
        audit: [...cur.audit, log],
      }));
    },
    [commit, entry, guardSave],
  );

  const toggleOfficial: Store['toggleOfficial'] = useCallback(
    (reportId) => {
      const report = dataRef.current.reports.find((r) => r.id === reportId)!;
      const official = !report.official;
      const log = entry(reportId, official ? 'marcou_oficial' : 'desmarcou_oficial', official ? 'Marcado como oficial.' : 'Deixou de ser oficial.', 'manual');
      return commit(official ? 'marcação como oficial' : 'remoção do selo oficial', reportId, (cur) => ({
        ...cur,
        reports: cur.reports.map((r) => (r.id === reportId ? { ...r, official } : r)),
        audit: [...cur.audit, log],
      }));
    },
    [commit, entry],
  );

  /** Arquiva, ou tira do arquivo se já estiver arquivado. Nunca apaga. */
  const archive: Store['archive'] = useCallback(
    (reportId) => {
      const report = dataRef.current.reports.find((r) => r.id === reportId)!;
      const archiving = report.status !== 'arquivado';
      const log = archiving
        ? entry(reportId, 'arquivou', 'Arquivado. Continua no histórico e pode voltar a qualquer momento.', 'manual')
        : entry(reportId, 'restaurou', 'Tirado do arquivo.', 'manual');
      const nextStatus: Report['status'] = archiving ? 'arquivado' : report.visibleTo.length ? 'publicado' : 'rascunho';
      return commit(archiving ? `arquivamento de "${report.title}"` : `restauração de "${report.title}"`, reportId, (cur) => ({
        ...cur,
        reports: cur.reports.map((r) => (r.id === reportId ? { ...r, status: nextStatus } : r)),
        audit: [...cur.audit, log],
      }));
    },
    [commit, entry],
  );

  const restoreVersion: Store['restoreVersion'] = useCallback(
    (audit) => {
      if (!audit.before) return 0;
      const { report, query } = audit.before;
      const log = entry(report.id, 'restaurou', 'Restaurou a versão anterior a uma alteração.', 'manual');
      return commit(`restauração de "${report.title}"`, report.id, (cur) => ({
        reports: cur.reports.map((r) => (r.id === report.id ? { ...report, updatedAt: new Date().toISOString() } : r)),
        queries: cur.queries.map((q) => (q.id === query.id ? query : q)),
        audit: [...cur.audit, log],
      }));
    },
    [commit, entry],
  );

  const logExport: Store['logExport'] = useCallback(async (input) => {
    await wait(600);
    if (demoRef.current.saveFails) throw new SaveError('Não foi possível gerar o arquivo agora. Nada foi exportado.');
    const actor = userRef.current;
    const personalExport = canExportPersonalData(actor);
    if (input.personal && !personalExport.allowed) throw new SaveError(personalExport.reason);
    const logged: ExportEntry = { ...input, id: uid('x'), at: new Date().toISOString(), actorId: actor.id };
    setExports((list) => [...list, logged]);
    return logged;
  }, []);

  const value = useMemo<Store>(
    () => ({
      ...data,
      ...platformState,
      user,
      setUserId,
      demo,
      setDemo: (patch) => setDemoState((d) => ({ ...d, ...patch })),
      resetData: () => {
        snapshots.current.clear();
        setData(initialData());
        setExports([]);
        resetPlatform();
      },
      queryById: (id) => data.queries.find((q) => q.id === id),
      reportById: (id) => data.reports.find((r) => r.id === id),
      createReport,
      updateReport,
      setAccess,
      toggleOfficial,
      archive,
      restoreVersion,
      undo,
      exports,
      logExport,
    }),
    [data, platformState, resetPlatform, user, demo, createReport, updateReport, setAccess, toggleOfficial, archive, restoreVersion, undo, exports, logExport],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore precisa estar dentro de StoreProvider');
  return store;
}
