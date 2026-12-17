import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
  isEmail,
  validateSync,
} from 'class-validator';
import { parseAllowedEmails } from './allowed-emails';

enum Environment {
  Development = 'development',
  Production = 'production',
  Test = 'test',
}

const KNOWN_EXAMPLE_SECRETS = new Set(['change-me-to-a-random-32-char-string']);
const KNOWN_EXAMPLE_ADMIN_PASSWORDS = new Set([
  'change-me-to-a-strong-password',
]);

/**
 * Startup env validation. Fails fast (throws before Nest finishes
 * bootstrapping) instead of letting a misconfigured deploy start with a
 * missing secret, an unset production CORS origin, or a malformed Mongo URI.
 */
class EnvironmentVariables {
  // Numeric fields below MUST have an explicit `: number` annotation. With
  // `isolatedModules` on, tsc can't infer a per-file type for a bare
  // `= 3001` initializer, so `emitDecoratorMetadata` emits `design:type:
  // Object` instead of `Number` — and class-transformer's
  // `enableImplicitConversion` relies on that metadata to coerce the raw
  // (always-a-string) process.env value. Without the annotation, PORT etc.
  // stay strings and fail @IsInt()/@Min() on every real deploy.
  @IsOptional()
  @IsIn(Object.values(Environment))
  NODE_ENV: Environment = Environment.Development;

  @IsString()
  @Matches(/^mongodb(\+srv)?:\/\//, {
    message:
      'MONGODB_URI must be a valid mongodb:// or mongodb+srv:// connection string',
  })
  MONGODB_URI: string;

  @IsString()
  @MinLength(32, {
    message: 'JWT_SECRET must be at least 32 characters long',
  })
  JWT_SECRET: string;

  /** OAuth audience used to verify Google ID tokens from the web app. */
  @IsOptional()
  @IsString()
  GOOGLE_CLIENT_ID?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  PORT: number = 3001;

  /** Comma-separated allowed CORS origins. Required when NODE_ENV=production. */
  @IsOptional()
  @IsString()
  CORS_ORIGIN?: string;

  @IsOptional()
  @IsInt()
  @Min(1000)
  THROTTLE_TTL_MS: number = 60000;

  @IsOptional()
  @IsInt()
  @Min(1)
  THROTTLE_LIMIT: number = 100;

  /**
   * Comma-separated emails that may register or sign in with Google. Sign-up is
   * open when the variable is not set.
   */
  @IsOptional()
  @IsString()
  ALLOWED_EMAILS?: string;

  /**
   * Shared with the web server, which then may say which client a sign-in call
   * is for. Without it, every web sign-in counts against one rate limit.
   */
  @IsOptional()
  @IsString()
  @MinLength(32, {
    message: 'INTERNAL_API_SECRET must be at least 32 characters long',
  })
  INTERNAL_API_SECRET?: string;

  /** Optional bootstrap admin — both email and password must be set together. */
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  ADMIN_EMAIL?: string;

  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  ADMIN_PASSWORD?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(50)
  ADMIN_NAME?: string;
}

export function validate(
  config: Record<string, unknown>,
): EnvironmentVariables {
  const validatedConfig = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });
  const errors = validateSync(validatedConfig, {
    skipMissingProperties: false,
  });

  if (errors.length > 0) {
    throw new Error(
      `Invalid environment configuration:\n${errors
        .map((e) => Object.values(e.constraints ?? {}).join(', '))
        .join('\n')}`,
    );
  }

  if (
    validatedConfig.NODE_ENV === Environment.Production &&
    !validatedConfig.CORS_ORIGIN
  ) {
    throw new Error(
      'CORS_ORIGIN must be explicitly set when NODE_ENV=production (no wildcard fallback in production)',
    );
  }

  if (
    validatedConfig.NODE_ENV === Environment.Production &&
    KNOWN_EXAMPLE_SECRETS.has(validatedConfig.JWT_SECRET)
  ) {
    throw new Error(
      'JWT_SECRET must not use the documented example value in production',
    );
  }

  if (
    validatedConfig.NODE_ENV === Environment.Production &&
    validatedConfig.ADMIN_PASSWORD &&
    KNOWN_EXAMPLE_ADMIN_PASSWORDS.has(validatedConfig.ADMIN_PASSWORD)
  ) {
    throw new Error(
      'ADMIN_PASSWORD must not use the documented example value in production',
    );
  }

  // a typo must stop the boot, not lock everyone out or open sign-up
  const allowedEmails = parseAllowedEmails(validatedConfig.ALLOWED_EMAILS);
  if (
    allowedEmails &&
    (allowedEmails.length === 0 || !allowedEmails.every((e) => isEmail(e)))
  ) {
    throw new Error(
      'ALLOWED_EMAILS must be a comma-separated list of emails; remove the variable to leave sign-up open',
    );
  }

  if (validatedConfig.ADMIN_EMAIL && !validatedConfig.ADMIN_PASSWORD) {
    throw new Error('ADMIN_PASSWORD is required when ADMIN_EMAIL is set');
  }
  if (validatedConfig.ADMIN_PASSWORD && !validatedConfig.ADMIN_EMAIL) {
    throw new Error('ADMIN_EMAIL is required when ADMIN_PASSWORD is set');
  }

  return validatedConfig;
}
