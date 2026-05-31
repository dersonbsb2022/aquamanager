import type { ActorUser } from '../types/api.js';

type ActorLabelProps = {
  user?: ActorUser | null;
  prefix?: string;
  className?: string;
};

export function ActorLabel({ user, prefix = 'Registrado por', className = '' }: ActorLabelProps) {
  if (!user) return null;
  return (
    <p className={`text-xs text-muted-foreground ${className}`.trim()}>
      {prefix} <span className="font-medium text-foreground">{user.name}</span>
    </p>
  );
}
