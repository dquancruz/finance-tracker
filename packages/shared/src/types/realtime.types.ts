/** What the API announces to its owner after a write, over Socket.io. */
export type RealtimeChange = 'created' | 'updated' | 'deleted';

export type RealtimeEvent =
  | `${'transaction' | 'debt' | 'recurring-rule' | 'account' | 'goal'}:${RealtimeChange}`
  | 'debt:paid';

/** Only ids: whoever receives it asks the API for the data. */
export interface IRealtimePayload {
  change: RealtimeChange | 'paid';
  ids: string[];
}
