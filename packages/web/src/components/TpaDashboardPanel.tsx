import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../services/api.js';
import type { AccessToken, TpaAlertKind, TpaUpcomingItem } from '../types/api.js';
import { alertKindLabel, formatYmdBr, recurrenceLabel } from '../lib/tpaSchedule.js';
import { Badge } from './ui/badge.js';
import { Button } from './ui/button.js';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card.js';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table.js';

function kindVariant(kind: TpaAlertKind) {
  if (kind === 'OVERDUE') return 'danger' as const;
  if (kind === 'DUE_TODAY') return 'warning' as const;
  return 'default' as const;
}

function volumeLabel(item: TpaUpcomingItem) {
  if (item.percentVolume == null) return `${item.volumeLiters} L`;
  return `${item.volumeLiters} L · ${item.percentVolume}%`;
}

export function TpaDashboardPanel({
  items,
  isLoading,
  isError,
  token,
}: {
  items: TpaUpcomingItem[];
  isLoading: boolean;
  isError: boolean;
  token: AccessToken | null;
}) {
  const qc = useQueryClient();
  const alerts = items.filter((item) => item.alertKind != null);

  const complete = useMutation({
    mutationFn: (scheduleId: string) =>
      apiFetch(`/tpa-schedules/${scheduleId}/complete`, {
        method: 'POST',
        body: JSON.stringify({}),
        token,
      }),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['tpa-schedules'] }),
        qc.invalidateQueries({ queryKey: ['alerts'] }),
      ]);
    },
  });

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
        <div className="space-y-1">
          <CardTitle>Próximas TPAs</CardTitle>
          <p className="text-sm text-muted-foreground">
            Agenda de todos os aquários. O aviso aparece no dia anterior, no dia e quando a data passa.
          </p>
        </div>
        <Link to="/alerts">
          <Button type="button" size="sm" variant="outline">
            Central de alertas
          </Button>
        </Link>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? <p className="text-sm text-muted-foreground">Carregando agenda de TPA…</p> : null}
        {isError ? <p className="text-sm text-red-400">Falha ao carregar a agenda de TPA.</p> : null}

        {alerts.length > 0 ? (
          <ul className="space-y-2">
            {alerts.map((item) => (
              <li
                key={`alert-${item.id}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={kindVariant(item.alertKind!)}>{alertKindLabel(item.alertKind!)}</Badge>
                    <Link to={`/aquariums/${item.aquariumId}`} className="font-medium hover:underline">
                      {item.aquariumName}
                    </Link>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {formatYmdBr(item.nextDueOn)} · {recurrenceLabel(item.recurrence, item.intervalDays)} ·{' '}
                    {volumeLabel(item)}
                  </p>
                </div>
                {item.canEdit ? (
                  <Button
                    type="button"
                    size="sm"
                    disabled={complete.isPending}
                    onClick={() => complete.mutate(item.id)}
                  >
                    Marcar feita
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}

        {!isLoading && !isError && items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma TPA agendada nos seus aquários.</p>
        ) : null}

        {items.length > 0 ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="whitespace-nowrap">Próxima</TableHead>
                <TableHead className="whitespace-nowrap">Aquário</TableHead>
                <TableHead className="whitespace-nowrap">Recorrência</TableHead>
                <TableHead className="whitespace-nowrap">Volume</TableHead>
                <TableHead className="whitespace-nowrap">Situação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="whitespace-nowrap">{formatYmdBr(item.nextDueOn)}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    <Link to={`/aquariums/${item.aquariumId}`} className="font-medium text-primary hover:underline">
                      {item.aquariumName}
                    </Link>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {recurrenceLabel(item.recurrence, item.intervalDays)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{volumeLabel(item)}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {item.alertKind ? (
                      <Badge variant={kindVariant(item.alertKind)}>{alertKindLabel(item.alertKind)}</Badge>
                    ) : (
                      <Badge>Agendada</Badge>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : null}
      </CardContent>
    </Card>
  );
}
