import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../services/api.js';
import type { AccessToken, AquariumShare, AquariumShareRole } from '../types/api.js';
import { shareRoleLabel } from '../lib/aquariumAccess.js';
import { DeleteIconButton } from './row-actions.js';
import { Badge } from './ui/badge.js';
import { Button } from './ui/button.js';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card.js';
import { Input } from './ui/input.js';
import { Label } from './ui/label.js';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table.js';

type AquariumSharePanelProps = {
  aquariumId: string;
  token: AccessToken | null;
};

export function AquariumSharePanel({ aquariumId, token }: AquariumSharePanelProps) {
  const qc = useQueryClient();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<AquariumShareRole>('VIEW');

  const sharesQ = useQuery({
    queryKey: ['aquarium', aquariumId, 'shares'],
    queryFn: () => apiFetch<{ items: AquariumShare[] }>(`/aquariums/${aquariumId}/shares`, { token }),
    enabled: Boolean(token && aquariumId),
  });

  const createM = useMutation({
    mutationFn: () =>
      apiFetch<AquariumShare>(`/aquariums/${aquariumId}/shares`, {
        method: 'POST',
        token,
        body: JSON.stringify({ email: email.trim(), role }),
      }),
    onSuccess: async () => {
      setEmail('');
      await qc.invalidateQueries({ queryKey: ['aquarium', aquariumId, 'shares'] });
      await qc.invalidateQueries({ queryKey: ['aquarium', aquariumId, 'activity'] });
    },
  });

  const updateRoleM = useMutation({
    mutationFn: ({ shareId, newRole }: { shareId: string; newRole: AquariumShareRole }) =>
      apiFetch<AquariumShare>(`/aquariums/${aquariumId}/shares/${shareId}`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({ role: newRole }),
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['aquarium', aquariumId, 'shares'] });
      await qc.invalidateQueries({ queryKey: ['aquarium', aquariumId, 'activity'] });
    },
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    createM.mutate();
  }

  const shares = sharesQ.data?.items ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Compartilhar aquário</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <p className="text-sm text-muted-foreground">
          Convide outro usuário do sistema pelo e-mail de cadastro. Escolha se a pessoa só visualiza ou também pode
          registrar testes, animais e demais dados.
        </p>

        <form className="grid gap-4 rounded-lg border border-border bg-muted/40 p-4 sm:grid-cols-[1fr_auto_auto]" onSubmit={onSubmit}>
          <div className="space-y-2 sm:col-span-1">
            <Label htmlFor="shareEmail">E-mail do usuário</Label>
            <Input
              id="shareEmail"
              type="email"
              placeholder="usuario@exemplo.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={createM.isPending}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="shareRole">Permissão</Label>
            <select
              id="shareRole"
              className="h-9 w-full min-w-[10rem] rounded-md border border-input bg-background px-2 text-sm text-foreground disabled:opacity-50"
              value={role}
              onChange={(e) => setRole(e.target.value as AquariumShareRole)}
              disabled={createM.isPending}
            >
              <option value="VIEW">Somente visualizar</option>
              <option value="EDIT">Pode editar</option>
            </select>
          </div>
          <div className="flex items-end">
            <Button type="submit" disabled={createM.isPending}>
              {createM.isPending ? 'Convidando…' : 'Convidar'}
            </Button>
          </div>
          {createM.isError ? <p className="text-sm text-red-600 sm:col-span-3">{(createM.error as Error).message}</p> : null}
        </form>

        {sharesQ.isLoading ? <p className="text-sm text-muted-foreground">Carregando convites…</p> : null}

        {shares.length === 0 && !sharesQ.isLoading ? (
          <p className="text-sm text-muted-foreground">Nenhum usuário convidado ainda.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Usuário</TableHead>
                <TableHead>Permissão</TableHead>
                <TableHead>Convidado em</TableHead>
                <TableHead className="w-[1%] whitespace-nowrap text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shares.map((s) => (
                <TableRow key={s.id}>
                  <TableCell>
                    <div className="font-medium">{s.user.name}</div>
                    <div className="text-xs text-muted-foreground">{s.user.email}</div>
                  </TableCell>
                  <TableCell>
                    <select
                      className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground disabled:opacity-50"
                      value={s.role}
                      disabled={updateRoleM.isPending}
                      onChange={(e) =>
                        updateRoleM.mutate({ shareId: s.id, newRole: e.target.value as AquariumShareRole })
                      }
                    >
                      <option value="VIEW">Somente visualizar</option>
                      <option value="EDIT">Pode editar</option>
                    </select>
                    <Badge variant="default" className="ml-2 hidden sm:inline-flex">
                      {shareRoleLabel(s.role)}
                    </Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {new Date(s.createdAt).toLocaleString('pt-BR')}
                  </TableCell>
                  <TableCell className="text-right">
                    <DeleteIconButton
                      title="Remover acesso"
                      confirmMessage={`Remover o acesso de ${s.user.name} a este aquário?`}
                      deleteFn={() => apiFetch<void>(`/aquariums/${aquariumId}/shares/${s.id}`, { method: 'DELETE', token })}
                      onSuccess={async () => {
                        await qc.invalidateQueries({ queryKey: ['aquarium', aquariumId, 'shares'] });
                        await qc.invalidateQueries({ queryKey: ['aquarium', aquariumId, 'activity'] });
                      }}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
