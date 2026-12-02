/** Mongoose validator for money fields: integers only. */
export const MINOR_UNITS = {
  validator: (value: unknown): boolean =>
    value === undefined || value === null || Number.isSafeInteger(value),
  message: '{PATH} must be an integer amount of minor units',
};
