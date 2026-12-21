import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../services/api.js';
import type { AccessToken, Paginated, TpaRecurrence, TpaSchedule, WaterChange } from '../types/api.js';
import { litersFromTpaPercent, tpaPercentOfAquarium } from '../lib/tpaVolume.js';
import { formatYmdBr, recurrenceLabel, todayYmdLocal } from '../lib/tpaSchedule.js';
import { DeleteIconButton, RowActions } from './row-actions.js';
import { Badge } from './ui/badge.js';
import { Button } from './ui/button.js';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card.js';
import { Input } from './ui/input.js';
import { Label } from './ui/label.js';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table.js';

type TpaInputMode = 'liters' | 'percent';

export function TpaAgendaPanel({
  aquariumId,
  aquariumVolumeLiters,
  token,
  canEdit,
}: {
  aquariumId: string;
  aquariumVolumeLiters?: number;
  token: AccessToken | null;
  canEdit: boolean;
}) {
  const qc = useQueryClient();
  const schedulesQ = useQuery({
    queryKey: ['aquarium', aquariumId, 'tpa-schedules'],
    queryFn: () => apiFetch<{ items: TpaSchedule[] }>(`/aquariums/${aquariumId}/tpa-schedules`, { token }),
    enabled: Boolean(token && aquariumId),
  });
  const historyQ = useQuery({
    queryKey: ['aquarium', aquariumId, 'changes'],
    queryFn: () =>
      apiFetch<Paginated<WaterChange>>(`/aquariums/${aquariumId}/water-changes?page=1&perPage=50`, { token }),
    enabled: Boolean(token && aquariumId),
  });

  async function refresh() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['aquarium', aquariumId, 'tpa-schedules'] }),
      qc.invalidateQueries({ queryKey: ['aquarium', aquariumId, 'changes'] }),
      qc.invalidateQueries({ queryKey: ['alerts'] }),
      qc.invalidateQueries({ queryKey: ['tpa-schedules'] }),
    ]);
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Agenda de TPA</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <p className="text-sm text-muted-foreground">
            Cadastre as próximas trocas. O aviso aparece na central de alertas no dia anterior.
          </p>
          {canEdit ? (
            <TpaScheduleForm
              aquariumId={aquariumId}
              aquariumVolumeLiters={aquariumVolumeLiters}
              token={token}
              onSaved={refresh}
            />
          ) : null}
          {schedulesQ.isLoading ? <p className="text-sm text-muted-foreground">Carregando agenda…</p> : null}
          {schedulesQ.isError ? <p className="text-sm text-red-400">Falha ao carregar a agenda.</p> : null}
          {(schedulesQ.data?.items.length ?? 0) === 0 && !schedulesQ.isLoading ? (
            <p className="text-sm text-muted-foreground">Nenhuma TPA agendada neste aquário.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="whitespace-nowrap">Próxima</TableHead>
                  <TableHead className="whitespace-nowrap">Recorrência</TableHead>
                  <TableHead className="whitespace-nowrap">Volume</TableHead>
                  <TableHead className="whitespace-nowrap">Status</TableHead>
                  <TableHead className="whitespace-nowrap text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(schedulesQ.data?.items ?? []).map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="whitespace-nowrap">{formatYmdBr(s.nextDueOn)}</TableCell>
                    <TableCell className="whitespace-nowrap">{recurrenceLabel(s.recurrence, s.intervalDays)}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      {s.volumeLiters} L
                      {s.percentVolume != null ? (
                        <span className="text-muted-foreground"> · {s.percentVolume.toFixed(1)}%</span>
                      ) : null}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <Badge variant={s.active ? 'success' : 'default'}>{s.active ? 'Ativa' : 'Pausada'}</Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right">
                      {canEdit ? (
                        <ScheduleActions schedule={s} token={token} onChanged={refresh} />
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>TPAs concluídas</CardTitle>
        </CardHeader>
        <CardContent>
          {(historyQ.data?.items.length ?? 0) === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma TPA concluída ainda.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="whitespace-nowrap">Data</TableHead>
                  <TableHead className="whitespace-nowrap">Volume (L)</TableHead>
                  <TableHead className="whitespace-nowrap">% do aquário</TableHead>
                  <TableHead className="whitespace-nowrap">Declorador?</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(historyQ.data?.items ?? []).map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="whitespace-nowrap">{new Date(c.changedAt).toLocaleString('pt-BR')}</TableCell>
                    <TableCell className="whitespace-nowrap">{c.volumeLiters}</TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {c.percentVolume != null ? `${c.percentVolume.toFixed(1)}%` : '—'}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{c.usedDechlorinator ? 'Sim' : 'Não'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function TpaScheduleForm({
  aquariumId,
  aquariumVolumeLiters,
  token,
  onSaved,
}: {
  aquariumId: string;
  aquariumVolumeLiters?: number;
  token: AccessToken | null;
  onSaved: () => Promise<void>;
}) {
  const [startsOn, setStartsOn] = useState(todayYmdLocal);
  const [recurrence, setRecurrence] = useState<TpaRecurrence>('WEEKLY');
  const [intervalDays, setIntervalDays] = useState('10');
  const [inputMode, setInputMode] = useState<TpaInputMode>('liters');
  const [amountDraft, setAmountDraft] = useState('');
  const volAquario = aquariumVolumeLiters ?? 0;

  const m = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch<TpaSchedule>(`/aquariums/${aquariumId}/tpa-schedules`, {
        method: 'POST',
        body: JSON.stringify(payload),
        token,
      }),
    onSuccess: async () => {
      setAmountDraft('');
      await onSaved();
    },
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!Number.isFinite(volAquario) || volAquario <= 0) {
      alert('Cadastre o volume do aquário (em litros) para agendar TPAs.');
      return;
    }
    let volumeLiters: number;
    if (inputMode === 'liters') {
      volumeLiters = Number(amountDraft);
    } else {
      const liters = litersFromTpaPercent(Number(amountDraft), volAquario);
      if (liters == null) {
        alert('Informe um percentual válido.');
        return;
      }
      volumeLiters = liters;
    }
    if (!Number.isFinite(volumeLiters) || volumeLiters <= 0) {
      alert('Informe um volume válido.');
      return;
    }
    const fd = new FormData(e.currentTarget);
    m.mutate({
      startsOn,
      volumeLiters,
      usedDechlorinator: fd.get('usedDechlorinator') === 'on',
      recurrence,
      intervalDays: recurrence === 'CUSTOM' ? Number(intervalDays) : null,
    });
  }

  const previewPercent =
    inputMode === 'liters' ? tpaPercentOfAquarium(Number(amountDraft), volAquario) : Number(amountDraft);

  return (
    <form className="space-y-4 rounded-lg border border-border bg-muted/40 p-4" onSubmit={onSubmit}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="tpaStartsOn">Primeira data</Label>
          <Input
            id="tpaStartsOn"
            type="date"
            required
            value={startsOn}
            onChange={(e) => setStartsOn(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="tpaRecurrence">Recorrência</Label>
          <select
            id="tpaRecurrence"
            className="flex h-9 w-full rounded-md border border-input bg-card px-3 text-sm"
            value={recurrence}
            onChange={(e) => setRecurrence(e.target.value as TpaRecurrence)}
          >
            <option value="WEEKLY">Semanal</option>
            <option value="BIWEEKLY">Quinzenal</option>
            <option value="MONTHLY">Mensal</option>
            <option value="CUSTOM">Customizada</option>
            <option value="ONCE">Somente nesta data</option>
          </select>
        </div>
      </div>

      {recurrence === 'CUSTOM' ? (
        <div className="space-y-2">
          <Label htmlFor="tpaInterval">A cada quantos dias</Label>
          <Input
            id="tpaInterval"
            type="number"
            min={1}
            max={365}
            required
            className="w-40"
            value={intervalDays}
            onChange={(e) => setIntervalDays(e.target.value)}
          />
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
            inputMode === 'liters' ? 'border-primary bg-primary/15 text-primary' : 'border-border bg-card text-muted-foreground'
          }`}
          onClick={() => {
            setInputMode('liters');
            setAmountDraft('');
          }}
        >
          Informar em litros
        </button>
        <button
          type="button"
          className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
            inputMode === 'percent' ? 'border-primary bg-primary/15 text-primary' : 'border-border bg-card text-muted-foreground'
          }`}
          onClick={() => {
            setInputMode('percent');
            setAmountDraft('');
          }}
        >
          Informar em % do aquário
        </button>
      </div>

      <div className="flex flex-wrap items-end gap-4">
        <div className="space-y-2">
          <Label htmlFor="tpaAmount">
            {inputMode === 'liters' ? 'Volume da TPA (L)' : '% do volume do aquário'}
          </Label>
          <Input
            id="tpaAmount"
            type="number"
            min={inputMode === 'percent' ? 0.1 : 0.01}
            max={inputMode === 'percent' ? 100 : undefined}
            step={inputMode === 'percent' ? 0.1 : 0.01}
            required
            className="w-40"
            value={amountDraft}
            onChange={(e) => setAmountDraft(e.target.value)}
          />
        </div>
        <label className="flex items-center gap-2 pb-2 text-sm text-muted-foreground">
          <input name="usedDechlorinator" type="checkbox" className="h-4 w-4 rounded border-border" /> declorador
        </label>
        <Button type="submit" size="sm" disabled={m.isPending || volAquario <= 0}>
          Salvar agenda
        </Button>
      </div>
      {previewPercent != null && Number.isFinite(previewPercent) && previewPercent > 0 && volAquario > 0 ? (
        <p className="text-xs text-muted-foreground">
          Aquário de {volAquario} L · cerca de {previewPercent.toFixed(1)}% do volume.
        </p>
      ) : null}
      {m.isError ? <p className="text-sm text-red-400">Não foi possível salvar a agenda.</p> : null}
    </form>
  );
}

function ScheduleActions({
  schedule,
  token,
  onChanged,
}: {
  schedule: TpaSchedule;
  token: AccessToken | null;
  onChanged: () => Promise<void>;
}) {
  const complete = useMutation({
    mutationFn: () =>
      apiFetch(`/tpa-schedules/${schedule.id}/complete`, { method: 'POST', body: JSON.stringify({}), token }),
    onSuccess: onChanged,
  });
  const skip = useMutation({
    mutationFn: () => apiFetch(`/tpa-schedules/${schedule.id}/skip`, { method: 'POST', token }),
    onSuccess: onChanged,
  });
  const pause = useMutation({
    mutationFn: () =>
      apiFetch(`/tpa-schedules/${schedule.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !schedule.active }),
        token,
      }),
    onSuccess: onChanged,
  });

  return (
    <RowActions>
      {schedule.active ? (
        <>
          <Button type="button" size="sm" disabled={complete.isPending} onClick={() => complete.mutate()}>
            Concluir
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={skip.isPending} onClick={() => skip.mutate()}>
            Pular
          </Button>
        </>
      ) : null}
      <Button type="button" size="sm" variant="ghost" disabled={pause.isPending} onClick={() => pause.mutate()}>
        {schedule.active ? 'Pausar' : 'Retomar'}
      </Button>
      <DeleteIconButton
        confirmMessage={`Excluir a agenda de TPA de ${formatYmdBr(schedule.nextDueOn)}?`}
        deleteFn={() => apiFetch<void>(`/tpa-schedules/${schedule.id}`, { method: 'DELETE', token })}
        onSuccess={onChanged}
      />
    </RowActions>
  );
}
