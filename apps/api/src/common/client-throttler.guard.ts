import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { resolveClientIp, type ClientIpSources } from './client-ip';

/** Rate limits per end user rather than per proxy or web server. */
@Injectable()
export class ClientThrottlerGuard extends ThrottlerGuard {
  // the base guard still normalises the address (one bucket per IPv6 /64)
  protected getTracker(request: ClientIpSources): Promise<string> {
    return super.getTracker({ ip: resolveClientIp(request) });
  }
}
