import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../services/api.js';
import type { AccessToken, ActorUser, AquariumShare, AquariumShareRole } from '../types/api.js';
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
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedUser, setSelectedUser] = useState<ActorUser | null>(null);
  const [role, setRole] = useState<AquariumShareRole>('VIEW');

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(t);
  }, [search]);

  const sharesQ = useQuery({
    queryKey: ['aquarium', aquariumId, 'shares'],
    queryFn: () => apiFetch<{ items: AquariumShare[] }>(`/aquariums/${aquariumId}/shares`, { token }),
    enabled: Boolean(token && aquariumId),
  });

  const sharedUserIds = useMemo(
    () => new Set((sharesQ.data?.items ?? []).map((s) => s.userId)),
    [sharesQ.data?.items],
  );

  const usersQ = useQuery({
    queryKey: ['users', 'search', debouncedSearch],
    queryFn: () =>
      apiFetch<{ items: ActorUser[] }>(
        `/users/search?q=${encodeURIComponent(debouncedSearch)}&limit=10`,
        { token },
      ),
    enabled: Boolean(token && debouncedSearch.length >= 2),
  });

  const searchResults = useMemo(() => {
    return (usersQ.data?.items ?? []).filter((u) => !sharedUserIds.has(u.id));
  }, [usersQ.data?.items, sharedUserIds]);

  const createM = useMutation({
    mutationFn: (userId: string) =>
      apiFetch<AquariumShare>(`/aquariums/${aquariumId}/shares`, {
        method: 'POST',
        token,
        body: JSON.stringify({ userId, role }),
      }),
    onSuccess: async () => {
      setSearch('');
      setDebouncedSearch('');
      setSelectedUser(null);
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
    if (!selectedUser) return;
    createM.mutate(selectedUser.id);
  }

  const shares = sharesQ.data?.items ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Compartilhar aquário</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <p className="text-sm text-muted-foreground">
          Busque um usuário já cadastrado no sistema e escolha se ele só visualiza ou também pode registrar testes,
          animais e demais dados.
        </p>

        <form className="space-y-4 rounded-lg border border-border bg-muted/40 p-4" onSubmit={onSubmit}>
          <div className="space-y-2">
            <Label htmlFor="shareUserSearch">Buscar usuário</Label>
            <Input
              id="shareUserSearch"
              type="search"
              placeholder="Nome ou e-mail (mín. 2 caracteres)"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setSelectedUser(null);
              }}
              disabled={createM.isPending}
              autoComplete="off"
            />
          </div>

          {debouncedSearch.length >= 2 && !selectedUser ? (
            <div className="max-h-48 overflow-y-auto rounded-md border border-border bg-card">
              {usersQ.isLoading ? (
                <p className="p-3 text-sm text-muted-foreground">Buscando…</p>
              ) : searchResults.length === 0 ? (
                <p className="p-3 text-sm text-muted-foreground">Nenhum usuário encontrado.</p>
              ) : (
                <ul>
                  {searchResults.map((u) => (
                    <li key={u.id}>
                      <button
                        type="button"
                        className="flex w-full flex-col items-start gap-0.5 border-b border-border px-3 py-2.5 text-left transition-colors last:border-b-0 hover:bg-accent"
                        onClick={() => {
                          setSelectedUser(u);
                          setSearch(u.name);
                        }}
                      >
                        <span className="text-sm font-medium text-foreground">{u.name}</span>
                        <span className="text-xs text-muted-foreground">{u.email}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}

          {selectedUser ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-primary/30 bg-primary/5 px-3 py-2">
              <div>
                <p className="text-sm font-medium text-foreground">{selectedUser.name}</p>
                <p className="text-xs text-muted-foreground">{selectedUser.email}</p>
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={() => setSelectedUser(null)}>
                Trocar
              </Button>
            </div>
          ) : null}

          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-2">
              <Label htmlFor="shareRole">Permissão</Label>
              <select
                id="shareRole"
                className="h-9 min-w-[10rem] rounded-md border border-input bg-background px-2 text-sm text-foreground disabled:opacity-50"
                value={role}
                onChange={(e) => setRole(e.target.value as AquariumShareRole)}
                disabled={createM.isPending}
              >
                <option value="VIEW">Somente visualizar</option>
                <option value="EDIT">Pode editar</option>
              </select>
            </div>
            <Button type="submit" disabled={createM.isPending || !selectedUser}>
              {createM.isPending ? 'Compartilhando…' : 'Compartilhar'}
            </Button>
          </div>

          {createM.isError ? <p className="text-sm text-red-600">{(createM.error as Error).message}</p> : null}
        </form>

        {sharesQ.isLoading ? <p className="text-sm text-muted-foreground">Carregando compartilhamentos…</p> : null}

        {shares.length === 0 && !sharesQ.isLoading ? (
          <p className="text-sm text-muted-foreground">Nenhum usuário com acesso compartilhado ainda.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Usuário</TableHead>
                <TableHead>Permissão</TableHead>
                <TableHead>Desde</TableHead>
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
