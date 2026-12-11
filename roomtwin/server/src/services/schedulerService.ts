import { ServerConfig } from '../config/env.js';
import { generateStructuredBriefing, getNewsPreferences } from './newsService.js';

let timerId: NodeJS.Timeout | null = null;
let isRunning = false;

export function startBackendScheduler(config: ServerConfig): void {
  if (timerId) return;

  const tick = async () => {
    if (isRunning) return;
    isRunning = true;
    try {
      const prefs = getNewsPreferences();
      if (prefs.schedulerPaused) return;

      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(
        2,
        '0'
      )}`;
      const today = now.toISOString().slice(0, 10);

      // Run daily AI news briefing once per day after configured briefing_time
      const ranToday = prefs.lastDailyRun?.slice(0, 10) === today;
      if (!ranToday && hhmm >= prefs.briefingTime) {
        console.log(`[RoomTwin Scheduler] Running scheduled daily AI briefing (${hhmm})...`);
        await generateStructuredBriefing('daily', config);
      }

      // Run weekly report once every 7 days
      const lastWeeklyMs = prefs.lastWeeklyRun ? Date.parse(prefs.lastWeeklyRun) : 0;
      const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
      if (!lastWeeklyMs || Date.now() - lastWeeklyMs >= sevenDaysMs) {
        // Only auto-trigger weekly after initial daily run exists so startup stays fast
        if (prefs.lastDailyRun) {
          console.log('[RoomTwin Scheduler] Running scheduled weekly AI report...');
          await generateStructuredBriefing('weekly', config);
        }
      }
    } catch (err) {
      console.error('[RoomTwin Scheduler] Tick error:', err);
    } finally {
      isRunning = false;
    }
  };

  // Check every 60 seconds
  timerId = setInterval(() => {
    void tick();
  }, 60_000);
}

export function stopBackendScheduler(): void {
  if (timerId) {
    clearInterval(timerId);
    timerId = null;
  }
}
