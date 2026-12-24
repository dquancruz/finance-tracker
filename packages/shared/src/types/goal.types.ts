export const GOAL_STATUSES = ['active', 'achieved', 'paused'] as const;

export type GoalStatus = (typeof GOAL_STATUSES)[number];

/** What a client may set: `achieved` follows from the amounts. */
export const SETTABLE_GOAL_STATUSES = ['active', 'paused'] as const;

export type SettableGoalStatus = (typeof SETTABLE_GOAL_STATUSES)[number];

/** Every `*Minor` field is in the minor units of `currency`. */
export interface IGoal {
  _id: string;
  userId: string;
  name: string;
  currency: string;
  targetMinor: number;
  targetDate?: Date;
  /** Updated by hand. */
  currentMinor: number;
  monthlyContributionMinor: number;
  icon?: string;
  color?: string;
  status: GoalStatus;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

export interface IGoalPoint {
  /** 0 is today. */
  month: number;
  date: Date;
  balanceMinor: number;
}

export interface IGoalProjection {
  goalId: string;
  currency: string;
  /** `null` when the goal is not reached within 1200 months. */
  months: number | null;
  reachDate: Date | null;
  series: IGoalPoint[];
}
