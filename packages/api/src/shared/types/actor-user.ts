export const actorUserSelect = {
  id: true,
  name: true,
  email: true,
} as const;

export type ActorUser = {
  id: string;
  name: string;
  email: string;
};
