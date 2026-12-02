import { ValidateIf } from 'class-validator';

/** Optional but not nullable (`@IsOptional` would also let `null` through). */
export const IfSent = () => ValidateIf((_, value) => value !== undefined);
