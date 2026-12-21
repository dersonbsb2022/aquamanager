declare const __brand: unique symbol;

type Brand<T, B extends string> = T & { readonly [__brand]: B };

/** Token armazenado no localStorage para chamadas à API autenticada */
export type AccessToken = Brand<string, 'AccessToken'>;

export type ApiSuccess<T> = { data: T };
export type ApiErrorBody = {
  error: { message: string; code: string };
};

export type WaterType = 'FRESHWATER' | 'SALTWATER' | 'BRACKISH';

export type AquariumAccessRole = 'OWNER' | 'VIEW' | 'EDIT';

export type AquariumShareRole = 'VIEW' | 'EDIT';

export type ActorUser = {
  id: string;
  name: string;
  email: string;
};

export type AquariumListItem = {
  id: string;
  name: string;
  photoUrl: string | null;
  volumeLiters: number;
  waterType: WaterType;
  isActive: boolean;
  aliveQuantity: number;
  accessRole?: AquariumAccessRole;
  ownerUserId?: string;
  /** Situação geral sem testes */
  waterStatus: 'ok' | 'warning' | 'unknown';
  lastWaterTest: {
    id: string;
    testedAt: string;
    summary: 'ok' | 'warning' | 'unknown';
    outOfRangeCount: number;
    trackedParameterCount: number;
    outOfRangeParameters: string[];
  } | null;
};

export type AquariumShare = {
  id: string;
  aquariumId: string;
  userId: string;
  role: AquariumShareRole;
  invitedByUserId: string;
  createdAt: string;
  updatedAt: string;
  user: ActorUser;
  invitedBy: ActorUser;
};

export type AquariumActivityLog = {
  id: string;
  aquariumId: string;
  userId: string;
  action: 'CREATE' | 'UPDATE' | 'DELETE';
  entityType: string;
  entityId: string | null;
  description: string;
  createdAt: string;
  user: ActorUser;
};

export type Paginated<T> = {
  items: T[];
  meta: { page: number; perPage: number; total: number; totalPages: number };
};

export type TestParameter = {
  id: string;
  name: string;
  unit: string;
  description: string | null;
  createdAt: string;
  ranges?: {
    id: string;
    waterType: WaterType;
    idealMin: number | null;
    idealMax: number | null;
  }[];
};

export type WaterTestResult = {
  id: string;
  value: number;
  isWithinRange: boolean | null;
  testParameter: TestParameter;
};

export type WaterTest = {
  id: string;
  testedAt: string;
  notes: string | null;
  results: WaterTestResult[];
  createdBy?: ActorUser | null;
};

export type Animal = {
  id: string;
  speciesName: string;
  commonName: string;
  quantity: number;
  status: 'ALIVE' | 'DEAD' | 'DONATED' | 'TRANSFERRED';
  addedDate: string;
  removedDate: string | null;
  notes: string | null;
  photoUrl: string | null;
  createdBy?: ActorUser | null;
  updatedBy?: ActorUser | null;
};

export type WaterChange = {
  id: string;
  changedAt: string;
  volumeLiters: number;
  percentVolume: number | null;
  usedDechlorinator: boolean;
  notes: string | null;
  createdBy?: ActorUser | null;
};

export type TpaRecurrence = 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'CUSTOM' | 'ONCE';

export type TpaSchedule = {
  id: string;
  aquariumId: string;
  volumeLiters: number;
  percentVolume: number | null;
  usedDechlorinator: boolean;
  notes: string | null;
  recurrence: TpaRecurrence;
  intervalDays: number | null;
  startsOn: string;
  nextDueOn: string;
  active: boolean;
  createdBy?: ActorUser | null;
};

export type TpaAlertKind = 'DAY_BEFORE' | 'DUE_TODAY' | 'OVERDUE';

export type TpaAlertItem = {
  id: string;
  kind: TpaAlertKind;
  dueOn: string;
  aquariumId: string;
  aquariumName: string;
  scheduleId: string;
  volumeLiters: number;
  percentVolume: number | null;
  recurrence: TpaRecurrence;
  intervalDays: number | null;
  canEdit: boolean;
  title: string;
  message: string;
};

export type TpaAlertsResponse = {
  today: string;
  items: TpaAlertItem[];
  counts: { dayBefore: number; today: number; overdue: number; total: number };
};

export type TpaUpcomingItem = {
  id: string;
  aquariumId: string;
  aquariumName: string;
  volumeLiters: number;
  percentVolume: number | null;
  recurrence: TpaRecurrence;
  intervalDays: number | null;
  nextDueOn: string;
  alertKind: TpaAlertKind | null;
  canEdit: boolean;
};

export type TpaUpcomingResponse = {
  today: string;
  items: TpaUpcomingItem[];
};

export type Equipment = {
  id: string;
  type: string;
  brand: string | null;
  model: string | null;
  installedAt: string | null;
  lastMaintenanceAt: string | null;
  nextMaintenanceAt: string | null;
  notes: string | null;
  createdBy?: ActorUser | null;
  updatedBy?: ActorUser | null;
};

export type Dosing = {
  id: string;
  productName: string;
  amountMl: number;
  dosedAt: string;
  purpose: string | null;
  notes: string | null;
  createdBy?: ActorUser | null;
};

export type AquariumNote = {
  id: string;
  content: string;
  createdAt: string;
  updatedAt?: string;
  createdBy?: ActorUser | null;
  updatedBy?: ActorUser | null;
};
