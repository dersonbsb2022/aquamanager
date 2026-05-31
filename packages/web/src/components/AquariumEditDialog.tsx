import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../services/api.js';
import type { AccessToken, AquariumListItem, WaterType } from '../types/api.js';
import { Button } from './ui/button.js';
import { Input } from './ui/input.js';
import { Label } from './ui/label.js';

type AquariumEditDialogProps = {
  open: boolean;
  aquarium: AquariumListItem | null;
  token: AccessToken | null;
  onClose: () => void;
};

export function AquariumEditDialog({ open, aquarium, token, onClose }: AquariumEditDialogProps) {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [volumeLiters, setVolumeLiters] = useState('');
  const [waterType, setWaterType] = useState<WaterType>('FRESHWATER');

  useEffect(() => {
    if (!open || !aquarium) return;
    setName(aquarium.name);
    setVolumeLiters(String(aquarium.volumeLiters));
    setWaterType(aquarium.waterType);
  }, [open, aquarium]);

  const saveM = useMutation({
    mutationFn: async () => {
      if (!aquarium) throw new Error('Aquário não selecionado');
      const volume = Number(volumeLiters);
      if (!name.trim()) throw new Error('Informe o nome do aquário');
      if (!Number.isFinite(volume) || volume <= 0) throw new Error('Volume inválido');

      return apiFetch<AquariumListItem>(`/aquariums/${aquarium.id}`, {
        method: 'PUT',
        token,
        body: JSON.stringify({
          name: name.trim(),
          volumeLiters: volume,
          waterType,
        }),
      });
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['aquariums'] });
      if (aquarium) {
        await qc.invalidateQueries({ queryKey: ['aquarium', aquarium.id] });
      }
      onClose();
    },
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    saveM.mutate();
  }

  if (!open || !aquarium) return null;

  const pending = saveM.isPending;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="aquarium-edit-title"
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/60"
        aria-label="Fechar"
        onClick={onClose}
        disabled={pending}
      />
      <div className="relative z-10 flex max-h-[95vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xl">
        <form className="flex min-h-0 flex-col" onSubmit={onSubmit}>
          <div className="border-b border-border px-4 py-3">
            <h2 id="aquarium-edit-title" className="text-lg font-semibold text-foreground">
              Editar aquário
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">Altere nome, volume ou tipo de água.</p>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="editAquariumName">Nome</Label>
              <Input
                id="editAquariumName"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={200}
                disabled={pending}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="editAquariumVolume">Volume (litros)</Label>
              <Input
                id="editAquariumVolume"
                type="number"
                step="0.01"
                min="0.01"
                value={volumeLiters}
                onChange={(e) => setVolumeLiters(e.target.value)}
                required
                disabled={pending}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="editAquariumWaterType">Tipo de água</Label>
              <select
                id="editAquariumWaterType"
                className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground disabled:opacity-50"
                value={waterType}
                onChange={(e) => setWaterType(e.target.value as WaterType)}
                disabled={pending}
              >
                <option value="FRESHWATER">Doce</option>
                <option value="SALTWATER">Salgada</option>
                <option value="BRACKISH">Salobra</option>
              </select>
            </div>
            {saveM.isError ? <p className="text-sm text-red-600">{(saveM.error as Error).message}</p> : null}
          </div>

          <div className="flex flex-wrap justify-end gap-2 border-t border-border px-4 py-3">
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
              Cancelar
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? 'Salvando…' : 'Salvar'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
