import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { resolveClientIp, type ClientIpSources } from './client-ip';

/** Rate limits per end user rather than per proxy or web server. */
@Injectable()
export class ClientThrottlerGuard extends ThrottlerGuard {
  protected getTracker(request: ClientIpSources): Promise<string> {
    return Promise.resolve(resolveClientIp(request));
  }
}
