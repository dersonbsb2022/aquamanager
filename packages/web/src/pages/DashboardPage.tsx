import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../hooks/useAuth.js';
import { apiFetch } from '../services/api.js';
import type { AquariumListItem, Paginated, TpaUpcomingItem, TpaUpcomingResponse } from '../types/api.js';
import { AquariumEditDialog } from '../components/AquariumEditDialog.js';
import { AquariumPhoto } from '../components/AquariumPhoto.js';
import { TpaDashboardPanel } from '../components/TpaDashboardPanel.js';
import { RowIconButton } from '../components/row-actions.js';
import { canEditAquarium, isAquariumOwner } from '../lib/aquariumAccess.js';
import { formatYmdBr } from '../lib/tpaSchedule.js';
import { Badge } from '../components/ui/badge.js';
import { Button } from '../components/ui/button.js';
import { Card, CardContent, CardHeader } from '../components/ui/card.js';

function waterLabel(w: string) {
  if (w === 'FRESHWATER') return 'Doce';
  if (w === 'SALTWATER') return 'Salgada';
  if (w === 'BRACKISH') return 'Salobra';
  return w;
}

function summaryBadge(
  s: 'ok' | 'warning' | 'unknown',
  outOfRangeCount?: number,
) {
  if (s === 'ok') return { label: 'Parâmetros OK', variant: 'success' as const };
  if (s === 'warning') {
    const n = outOfRangeCount ?? 0;
    return {
      label: n > 0 ? `${n} fora da faixa` : 'Atenção',
      variant: 'warning' as const,
    };
  }
  return { label: 'Sem referência', variant: 'default' as const };
}

export function DashboardPage() {
  const { token } = useAuth();
  const [editingAquarium, setEditingAquarium] = useState<AquariumListItem | null>(null);
  const q = useQuery({
    queryKey: ['aquariums', { page: 1 }],
    queryFn: () =>
      apiFetch<Paginated<AquariumListItem>>(`/aquariums?page=${1}&perPage=${20}`, { token }),
    enabled: Boolean(token),
  });

  const items = useMemo(() => q.data?.items ?? [], [q.data?.items]);
  const tpaQ = useQuery({
    queryKey: ['tpa-schedules'],
    queryFn: () => apiFetch<TpaUpcomingResponse>('/tpa-schedules', { token }),
    enabled: Boolean(token),
    refetchInterval: 60_000,
  });
  const tpaItems = tpaQ.data?.items ?? [];
  const nextTpaByAquarium = useMemo(() => {
    const map = new Map<string, TpaUpcomingItem[]>();
    for (const item of tpaItems) {
      const list = map.get(item.aquariumId) ?? [];
      list.push(item);
      map.set(item.aquariumId, list);
    }
    return map;
  }, [tpaItems]);

  return (
    <div className="min-w-0 max-w-full space-y-6 overflow-x-hidden">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold">Seus aquários</h2>
          <p className="text-sm text-muted-foreground">
            Situação da água com base no último valor de cada parâmetro medido
          </p>
        </div>
        <Link to="/aquariums/new">
          <Button>Novo aquário</Button>
        </Link>
      </div>

      <TpaDashboardPanel
        items={tpaItems}
        isLoading={tpaQ.isLoading}
        isError={tpaQ.isError}
        token={token}
      />

      {q.isLoading ? <p className="text-sm text-muted-foreground">Carregando…</p> : null}
      {q.isError ? <p className="text-sm text-red-600">Falha ao carregar lista</p> : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {items.map((a) => {
          const s = a.waterStatus ?? a.lastWaterTest?.summary ?? 'unknown';
          const b = summaryBadge(s, a.lastWaterTest?.outOfRangeCount);
          const aquariumTpas = nextTpaByAquarium.get(a.id) ?? [];
          const nextTpa = aquariumTpas[0];
          return (
            <Card key={a.id} className="h-full hover:border-primary/40 hover:shadow-md transition-shadow">
              <CardHeader className="space-y-0">
                <div className="flex items-start justify-between gap-2">
                  <Link to={`/aquariums/${a.id}`} className="flex min-w-0 flex-1 items-start gap-3">
                    <AquariumPhoto src={a.photoUrl} name={a.name} variant="card" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <span className="block truncate text-base font-semibold leading-tight">{a.name}</span>
                      {a.accessRole && !isAquariumOwner(a.accessRole) ? (
                        <Badge variant={a.accessRole === 'VIEW' ? 'default' : 'warning'} className="w-fit">
                          {a.accessRole === 'VIEW' ? 'Compartilhado · visualizar' : 'Compartilhado · editar'}
                        </Badge>
                      ) : null}
                    </div>
                  </Link>
                  <div className="flex shrink-0 items-center gap-1">
                    {!a.isActive ? <Badge variant="warning">Inativo</Badge> : null}
                    <RowIconButton
                      title="Editar aquário"
                      disabled={!a.isActive || !canEditAquarium(a.accessRole)}
                      onClick={() => setEditingAquarium(a)}
                    />
                  </div>
                </div>
              </CardHeader>
              <Link to={`/aquariums/${a.id}`} className="block cursor-pointer">
                <CardContent className="space-y-3 text-sm text-muted-foreground">
                  <p>
                    {a.volumeLiters} L · {waterLabel(a.waterType)}
                    {a.accessRole && isAquariumOwner(a.accessRole) ? ' · Dono' : ''}
                  </p>
                  <p>Fauna viva: {a.aliveQuantity} indivíduos (soma quantidades)</p>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Situação da água</span>
                    {a.lastWaterTest ? <Badge variant={b.variant}>{b.label}</Badge> : <Badge>Nenhum teste</Badge>}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Próxima TPA</span>
                    {nextTpa ? (
                      <span className="text-right text-foreground">
                        {formatYmdBr(nextTpa.nextDueOn)} · {nextTpa.volumeLiters} L
                        {aquariumTpas.length > 1 ? ` · ${aquariumTpas.length} agendas` : ''}
                      </span>
                    ) : (
                      <span>Sem agenda</span>
                    )}
                  </div>
                  {a.lastWaterTest ? (
                    <>
                      <p className="text-xs text-muted-foreground">
                        Último registro: {new Date(a.lastWaterTest.testedAt).toLocaleString('pt-BR')}
                      </p>
                      {a.lastWaterTest.outOfRangeParameters.length > 0 ? (
                        <p className="text-xs text-amber-600 dark:text-amber-400">
                          Fora da faixa: {a.lastWaterTest.outOfRangeParameters.join(', ')}
                        </p>
                      ) : null}
                    </>
                  ) : null}
                </CardContent>
              </Link>
            </Card>
          );
        })}
      </div>

      <AquariumEditDialog
        open={editingAquarium != null}
        aquarium={editingAquarium}
        token={token}
        onClose={() => setEditingAquarium(null)}
      />
    </div>
  );
}
