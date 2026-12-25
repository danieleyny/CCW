/** When we take free consultation calls. All times are New York time. */
export const CALL_HOURS = {
  /** 0 is Sunday, 6 is Saturday. */
  days: [1, 2, 3, 4, 5],
  /** The first call, and the time by which the last one is over. */
  opens: 10,
  closes: 18,
  /** A new call can start every this many minutes, and lasts this long. */
  every: 30,
  length: 20,
  /** How many open days ahead people can choose from, starting the next open day. */
  daysAhead: 12,
  /** Extra days off, as "2027-04-22". US public holidays are already closed. */
  closed: [] as string[],
}
