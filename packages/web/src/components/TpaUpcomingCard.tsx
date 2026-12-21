import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../services/api.js';
import type { AccessToken, TpaSchedule } from '../types/api.js';
import { formatYmdBr, recurrenceLabel } from '../lib/tpaSchedule.js';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card.js';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table.js';

export function TpaUpcomingCard({
  aquariumId,
  token,
}: {
  aquariumId: string;
  token: AccessToken | null;
}) {
  const schedulesQ = useQuery({
    queryKey: ['aquarium', aquariumId, 'tpa-schedules'],
    queryFn: () => apiFetch<{ items: TpaSchedule[] }>(`/aquariums/${aquariumId}/tpa-schedules`, { token }),
    enabled: Boolean(token && aquariumId),
  });

  const upcoming = useMemo(
    () =>
      (schedulesQ.data?.items ?? [])
        .filter((item) => item.active)
        .slice()
        .sort((a, b) => a.nextDueOn.localeCompare(b.nextDueOn)),
    [schedulesQ.data?.items],
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>TPAs por vir</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">Próximas trocas de água deste aquário.</p>
        {schedulesQ.isLoading ? <p className="text-sm text-muted-foreground">Carregando TPAs…</p> : null}
        {schedulesQ.isError ? <p className="text-sm text-red-400">Falha ao carregar as TPAs.</p> : null}
        {!schedulesQ.isLoading && !schedulesQ.isError && upcoming.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma TPA por vir neste aquário.</p>
        ) : null}
        {upcoming.length > 0 ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="whitespace-nowrap">Data</TableHead>
                <TableHead className="whitespace-nowrap">Recorrência</TableHead>
                <TableHead className="whitespace-nowrap">Volume</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {upcoming.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="whitespace-nowrap">{formatYmdBr(item.nextDueOn)}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {recurrenceLabel(item.recurrence, item.intervalDays)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {item.volumeLiters} L
                    {item.percentVolume != null ? (
                      <span className="text-muted-foreground"> · {item.percentVolume.toFixed(1)}%</span>
                    ) : null}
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
