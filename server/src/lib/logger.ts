import pino from 'pino';

// One central logger. In production it emits structured JSON — Railway (and
// any log aggregator) can parse those directly, so we can build alerts and
// dashboards on top of them without regex-scraping console output. In dev it
// pretty-prints so console.log-style debugging stays pleasant.
//
// Level defaults to "info" but can be overridden via LOG_LEVEL — set it to
// "warn" or "error" in production if the volume gets loud.

const isProd = process.env.NODE_ENV === 'production';

export const logger = pino({
  level: process.env.LOG_LEVEL ?? (isProd ? 'info' : 'debug'),
  base: undefined, // drop the default pid/hostname noise
  timestamp: pino.stdTimeFunctions.isoTime,
  transport: isProd
    ? undefined
    : {
        target: 'pino-pretty',
        options: {
          colorize: true,
          singleLine: false,
          translateTime: 'HH:MM:ss.l',
          ignore: 'pid,hostname',
        },
      },
  redact: {
    // Never log secrets even by accident.
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
      '*.password',
      '*.passwordHash',
      '*.token',
    ],
    censor: '[redacted]',
  },
});
