import { useState } from 'react';
import { Button, Callout, Dialog, Label, Textarea, useToast } from '../../design-system';
import { CAPABILITY } from '../../data/platform';
import { USERS } from '../../data/seed';
import type { Capability } from '../../data/types';
import { canApproveAccess } from '../../lib/permissions';
import { useStore } from '../../state/store';

export function approverNames(capability: Capability, targetId: string): string {
  const target = USERS.find((u) => u.id === targetId)!;
  const names = USERS.filter((u) => canApproveAccess(u, capability, target).allowed).map((u) => u.name);
  if (names.length === 0) return 'um consultor';
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} ou ${names[names.length - 1]}` : names[0];
}

export function RequestAccessDialog({ capability, onClose }: { capability: Capability; onClose: () => void }) {
  const store = useStore();
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const info = CAPABILITY[capability];
  const approvers = approverNames(capability, store.user.id);

  const submit = async () => {
    setSaving(true);
    setError(undefined);
    try {
      await store.requestAccess(capability, reason);
      toast({ message: `Pedido enviado. ${approvers} vai responder em Permissões.` });
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Pedir acesso"
      description={info.label}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" loading={saving} disabled={reason.trim().length < 10} onClick={submit}>
            Enviar pedido
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-text-muted">{info.description}</p>
        <div>
          <Label htmlFor="access-reason" hint="(obrigatório)">
            Para que você precisa?
          </Label>
          <Textarea id="access-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex.: apresentar o resultado do mês na reunião de segunda" />
        </div>
        <p className="text-sm text-text-muted">
          Quem pode liberar: <strong className="font-medium text-text">{approvers}</strong>. O acesso vale por um prazo definido e fica registrado no histórico.
        </p>
        {error && <Callout tone="danger">{error}</Callout>}
      </div>
    </Dialog>
  );
}

export function RequestAccessButton({ capability, size = 'sm' }: { capability: Capability; size?: 'sm' | 'md' }) {
  const { requests, user } = useStore();
  const [open, setOpen] = useState(false);
  const pending = requests.some((r) => r.userId === user.id && r.capability === capability && r.status === 'pendente');
  if (pending) return <span className="text-sm text-text-muted">Pedido enviado, esperando resposta.</span>;
  return (
    <>
      <Button size={size} onClick={() => setOpen(true)}>
        Pedir acesso
      </Button>
      {open && <RequestAccessDialog capability={capability} onClose={() => setOpen(false)} />}
    </>
  );
}
