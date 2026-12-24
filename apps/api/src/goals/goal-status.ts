import type { GoalStatus } from '@finance-tracker/shared';

/** A paused goal stays paused; the others follow their amounts. */
export function goalStatus(goal: {
  status: GoalStatus;
  currentMinor: number;
  targetMinor: number;
}): GoalStatus {
  if (goal.status === 'paused') return 'paused';
  return goal.currentMinor >= goal.targetMinor ? 'achieved' : 'active';
}
