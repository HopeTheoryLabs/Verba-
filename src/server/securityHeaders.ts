import type { NextFunction, Request, Response } from 'express';

export function buildContentSecurityPolicy(options: {
  firebaseAuthDomain: string;
  frameAncestors?: string[];
  enableRecaptchaCsp?: boolean;
}): string {
  const frameAncestors = ["'self'", ...(options.frameAncestors ?? [])].join(' ');
  const recaptchaScripts = options.enableRecaptchaCsp
    ? ' https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/'
    : '';
  const recaptchaFrames = options.enableRecaptchaCsp
    ? ' https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/'
    : '';
  return [
    "default-src 'self'",
    // apis.google.com hosts the Google sign-in helper that Firebase Auth loads.
    `script-src 'self' https://apis.google.com${recaptchaScripts}`,
    // Inline style attributes drive the audio meter and countdown bars.
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data: https://*.googleusercontent.com",
    "media-src 'self' data: blob:",
    "connect-src 'self' ws: wss: https://*.googleapis.com",
    `frame-src https://${options.firebaseAuthDomain} https://accounts.google.com${recaptchaFrames}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    `frame-ancestors ${frameAncestors}`,
  ].join('; ');
}

export function securityHeaders(options: {
  isProduction: boolean;
  firebaseAuthDomain: string;
  frameAncestors?: string[];
  enableRecaptchaCsp?: boolean;
}) {
  const csp = buildContentSecurityPolicy(options);
  return (req: Request, res: Response, next: NextFunction): void => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'microphone=(self), camera=(), geolocation=(), payment=()');
    // Vite's dev server injects inline scripts, so the policy applies to production only.
    if (options.isProduction) {
      res.setHeader('Content-Security-Policy', csp);
      if (req.secure) {
        res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
      }
    }
    next();
  };
}
