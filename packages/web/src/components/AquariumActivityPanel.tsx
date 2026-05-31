import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../services/api.js';
import type { AccessToken, AquariumActivityLog, Paginated } from '../types/api.js';
import { activityActionLabel } from '../lib/aquariumAccess.js';
import { Badge } from './ui/badge.js';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card.js';

type AquariumActivityPanelProps = {
  aquariumId: string;
  token: AccessToken | null;
};

function actionVariant(action: AquariumActivityLog['action']): 'default' | 'success' | 'warning' | 'danger' {
  if (action === 'CREATE') return 'success';
  if (action === 'UPDATE') return 'warning';
  return 'danger';
}

export function AquariumActivityPanel({ aquariumId, token }: AquariumActivityPanelProps) {
  const activityQ = useQuery({
    queryKey: ['aquarium', aquariumId, 'activity'],
    queryFn: () =>
      apiFetch<Paginated<AquariumActivityLog>>(`/aquariums/${aquariumId}/activity?page=1&perPage=50`, { token }),
    enabled: Boolean(token && aquariumId),
  });

  const items = activityQ.data?.items ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Histórico de atividades</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="mb-4 text-sm text-muted-foreground">
          Registro do que cada pessoa fez neste aquário — testes, animais, compartilhamentos e outras alterações.
        </p>

        {activityQ.isLoading ? <p className="text-sm text-muted-foreground">Carregando histórico…</p> : null}
        {activityQ.isError ? <p className="text-sm text-red-600">Falha ao carregar histórico.</p> : null}

        {items.length === 0 && !activityQ.isLoading ? (
          <p className="text-sm text-muted-foreground">Nenhuma atividade registrada ainda.</p>
        ) : (
          <ul className="space-y-3">
            {items.map((item) => (
              <li key={item.id} className="rounded-lg border border-border bg-muted/20 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm text-foreground">{item.description}</p>
                    <p className="text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">{item.user.name}</span>
                      {' · '}
                      {new Date(item.createdAt).toLocaleString('pt-BR')}
                    </p>
                  </div>
                  <Badge variant={actionVariant(item.action)}>{activityActionLabel(item.action)}</Badge>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
