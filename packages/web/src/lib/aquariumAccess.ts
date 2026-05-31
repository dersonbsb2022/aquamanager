import type { AquariumAccessRole, AquariumShareRole } from '../types/api.js';

export function canEditAquarium(role: AquariumAccessRole | undefined): boolean {
  return role === 'OWNER' || role === 'EDIT';
}

export function isAquariumOwner(role: AquariumAccessRole | undefined): boolean {
  return role === 'OWNER' || role === undefined;
}

export function accessRoleLabel(role: AquariumAccessRole): string {
  if (role === 'OWNER') return 'Dono';
  if (role === 'EDIT') return 'Pode editar';
  return 'Somente leitura';
}

export function shareRoleLabel(role: AquariumShareRole): string {
  return role === 'EDIT' ? 'Pode editar' : 'Somente visualizar';
}

export function activityActionLabel(action: 'CREATE' | 'UPDATE' | 'DELETE'): string {
  if (action === 'CREATE') return 'Criou';
  if (action === 'UPDATE') return 'Atualizou';
  return 'Excluiu';
}
