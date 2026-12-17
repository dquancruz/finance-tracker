import type {
  ICursorPage,
  IRecurringRule,
  ITransactionTemplate,
  RecurringFrequency,
} from '@finance-tracker/shared';
import { apiClient } from '../api-client';

export interface CreateRecurringRuleInput {
  description: string;
  template: ITransactionTemplate;
  frequency: RecurringFrequency;
  startDate: string;
  endDate?: string;
}

/** `template` replaces the whole template; `endDate` is cleared with `null`. */
export interface UpdateRecurringRuleInput {
  description?: string;
  template?: ITransactionTemplate;
  frequency?: RecurringFrequency;
  endDate?: string | null;
  isActive?: boolean;
}

/** Every rule, following the cursor: a person has few. */
export async function fetchRecurringRules(
  token?: string,
): Promise<IRecurringRule[]> {
  const rules: IRecurringRule[] = [];
  let cursor: string | null = null;
  do {
    const query = new URLSearchParams({ limit: '100' });
    if (cursor) query.set('cursor', cursor);
    const page: ICursorPage<IRecurringRule> = await apiClient(
      `/recurring-rules?${query}`,
      undefined,
      token,
    );
    rules.push(...page.data);
    cursor = page.nextCursor;
  } while (cursor);
  return rules;
}

export function createRecurringRule(
  input: CreateRecurringRuleInput,
  token?: string,
): Promise<IRecurringRule> {
  return apiClient(
    '/recurring-rules',
    { method: 'POST', body: JSON.stringify(input) },
    token,
  );
}

export function updateRecurringRule(
  id: string,
  input: UpdateRecurringRuleInput,
  token?: string,
): Promise<IRecurringRule> {
  return apiClient(
    `/recurring-rules/${id}`,
    { method: 'PATCH', body: JSON.stringify(input) },
    token,
  );
}

export function deleteRecurringRule(
  id: string,
  token?: string,
): Promise<IRecurringRule> {
  return apiClient(`/recurring-rules/${id}`, { method: 'DELETE' }, token);
}
