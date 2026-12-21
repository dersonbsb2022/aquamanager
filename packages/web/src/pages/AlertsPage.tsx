import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../hooks/useAuth.js';
import { apiFetch } from '../services/api.js';
import type { TpaAlertItem, TpaAlertsResponse } from '../types/api.js';
import { alertKindLabel, formatYmdBr, recurrenceLabel } from '../lib/tpaSchedule.js';
import { Badge } from '../components/ui/badge.js';
import { Button } from '../components/ui/button.js';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card.js';

function kindVariant(kind: TpaAlertItem['kind']) {
  if (kind === 'OVERDUE') return 'danger' as const;
  if (kind === 'DUE_TODAY') return 'warning' as const;
  return 'default' as const;
}

export function AlertsPage() {
  const { token } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['alerts'],
    queryFn: () => apiFetch<TpaAlertsResponse>('/alerts', { token }),
    enabled: Boolean(token),
    refetchInterval: 60_000,
  });

  const complete = useMutation({
    mutationFn: (scheduleId: string) =>
      apiFetch(`/tpa-schedules/${scheduleId}/complete`, {
        method: 'POST',
        body: JSON.stringify({}),
        token,
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['alerts'] });
      await qc.invalidateQueries({ queryKey: ['tpa-schedules'] });
    },
  });

  const items = q.data?.items ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold">Central de alertas</h2>
        <p className="text-sm text-muted-foreground">
          Avisos de TPA no dia anterior, no dia e quando a data passou.
        </p>
      </div>

      {q.isLoading ? <p className="text-sm text-muted-foreground">Carregando alertas…</p> : null}
      {q.isError ? <p className="text-sm text-red-400">Falha ao carregar alertas.</p> : null}

      {!q.isLoading && items.length === 0 ? (
        <Card>
          <CardContent className="py-8">
            <p className="text-sm text-muted-foreground">Nenhum alerta de TPA no momento.</p>
          </CardContent>
        </Card>
      ) : null}

      <div className="space-y-3">
        {items.map((item) => (
          <Card key={item.id}>
            <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
              <div className="space-y-1">
                <CardTitle className="text-base">{item.title}</CardTitle>
                <p className="text-sm text-muted-foreground">{item.message}</p>
              </div>
              <Badge variant={kindVariant(item.kind)}>{alertKindLabel(item.kind)}</Badge>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                {formatYmdBr(item.dueOn)} · {recurrenceLabel(item.recurrence, item.intervalDays)} · {item.volumeLiters} L
              </p>
              <div className="flex gap-2">
                <Link to={`/aquariums/${item.aquariumId}`}>
                  <Button type="button" size="sm" variant="outline">
                    Abrir aquário
                  </Button>
                </Link>
                {item.canEdit ? (
                  <Button
                    type="button"
                    size="sm"
                    disabled={complete.isPending}
                    onClick={() => complete.mutate(item.scheduleId)}
                  >
                    Marcar feita
                  </Button>
                ) : null}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
