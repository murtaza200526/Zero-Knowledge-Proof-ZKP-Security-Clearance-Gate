import pino from 'pino';

// Anything that could identify a member or authenticate a request is redacted,
// even if a future change accidentally passes it to the logger.
export function createLogger(level = 'info') {
  return pino({
    level,
    base: undefined,
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        'headers.authorization',
        '*.signature',
        '*.token',
        '*.secret',
        '*.identitySecret',
        '*.proof',
        '*.publicSignals',
        '*.privateKey',
        'body',
        'req.body',
      ],
      censor: '[redacted]',
    },
  });
}
