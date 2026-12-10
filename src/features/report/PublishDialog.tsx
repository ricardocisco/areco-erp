import { useEffect, useState } from 'react';
import { Callout, Button, Checkbox, Dialog, Label } from '../../design-system';
import type { GroupId, User } from '../../data/types';
import { GroupPicker } from './GroupPicker';

/**
 * Publicar é a decisão que leva o relatório a outras pessoas.
 * Exige escolher grupos e confirmar que a prévia foi conferida.
 */
export function PublishDialog({
  open,
  onClose,
  user,
  title,
  fromAgent,
  lockedNote,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  user: User;
  title: string;
  fromAgent: boolean;
  lockedNote?: string;
  onConfirm: (groups: GroupId[]) => Promise<void>;
}) {
  const [groups, setGroups] = useState<GroupId[]>(user.groups.slice(0, 1));
  const [reviewed, setReviewed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setGroups(user.groups.slice(0, 1));
      setReviewed(false);
      setError(null);
    }
  }, [open, user]);

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      await onConfirm(groups);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={saving ? () => {} : onClose}
      title={`Publicar "${title}"`}
      description="Quem estiver nos grupos marcados poderá ver e exportar este relatório. Ninguém além de você poderá alterá-lo."
      footer={
        <>
          <Button onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={submit} loading={saving} disabled={groups.length === 0 || !reviewed}>
            {error ? 'Tentar de novo' : 'Publicar'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <Label>Quem pode ver</Label>
          <GroupPicker user={user} value={groups} onChange={setGroups} />
          {groups.length === 0 && <p className="mt-2 text-sm text-danger">Escolha ao menos um grupo.</p>}
        </div>
        {lockedNote && <Callout tone="info">{lockedNote}</Callout>}
        <div className="rounded-md border border-border bg-surface-muted/50 p-3">
          <Checkbox
            checked={reviewed}
            onChange={setReviewed}
            label="Conferi os campos, os filtros e a prévia"
            description={
              fromAgent
                ? 'O rascunho foi montado pelo agente. A responsabilidade pelo que é publicado é de quem publica.'
                : 'Confirme antes de levar o relatório a outras pessoas.'
            }
          />
        </div>
        {error && <Callout tone="danger" title="Não foi publicado">{error}</Callout>}
      </div>
    </Dialog>
  );
}
