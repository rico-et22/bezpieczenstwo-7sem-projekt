import { NextResponse } from 'next/server';
import { resetSimulationState } from '@/lib/db';
import { resetIpRateLimits } from '@/lib/rate-limit';
import { getSecurityMode } from '@/lib/mode';

export async function POST(req: Request) {
  let fullReset = true;
  try {
    const body = (await req.json()) as { fullReset?: boolean };
    if (typeof body.fullReset === 'boolean') {
      fullReset = body.fullReset;
    }
  } catch {
    // pusty body -> domyślnie fullReset = true
  }

  resetSimulationState(fullReset);
  resetIpRateLimits();

  return NextResponse.json({
    ok: true,
    mode: getSecurityMode(),
    message: 'Zresetowano blokady kont, liczniki rate-limit, notatki XSS oraz logi serwera atakującego.',
  });
}
