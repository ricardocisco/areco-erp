import { Checkbox } from '../../design-system';
import { ALL_GROUPS, GROUP_LABEL } from '../../data/catalog';
import type { GroupId, User } from '../../data/types';
import { shareableGroups } from '../../lib/permissions';

/**
 * Escolha de quem pode ver. Substitui a caixa única "Visível para os usuários".
 * A pessoa só compartilha com grupos dos quais faz parte.
 */
export function GroupPicker({ user, value, onChange }: { user: User; value: GroupId[]; onChange: (groups: GroupId[]) => void }) {
  const allowed = shareableGroups(user);
  return (
    <div className="space-y-2.5">
      {ALL_GROUPS.map((g) => {
        const can = allowed.includes(g);
        return (
          <Checkbox
            key={g}
            checked={value.includes(g)}
            disabled={!can}
            onChange={(checked) => onChange(checked ? [...value, g] : value.filter((x) => x !== g))}
            label={GROUP_LABEL[g]}
            description={can ? undefined : 'Você não faz parte deste grupo. Um consultor pode liberar.'}
          />
        );
      })}
    </div>
  );
}
