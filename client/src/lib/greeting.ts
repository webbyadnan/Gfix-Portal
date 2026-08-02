export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';

/**
 * Renders as "Good {timeOfDay}".
 *
 * The late-night bucket matters: the old `h < 12 → morning` rule greeted anyone
 * working at 1am with "Good morning". Midnight through pre-dawn is night, not
 * morning.
 */
export function getTimeOfDay(date: Date = new Date()): TimeOfDay {
  const h = date.getHours();
  if (h < 5)  return 'night';     // 12:00am – 4:59am
  if (h < 12) return 'morning';   //  5:00am – 11:59am
  if (h < 17) return 'afternoon'; // 12:00pm – 4:59pm
  if (h < 21) return 'evening';   //  5:00pm – 8:59pm
  return 'night';                 //  9:00pm – 11:59pm
}
