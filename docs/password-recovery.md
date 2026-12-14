# Password recovery setup

Owner checklist for the Supabase dashboard. No hosted values have been verified or changed. Coordinate the template change with deployment of the new routes. Keep the existing signup confirmation template and callback intact.

1. Under Authentication → URL Configuration, confirm Site URL is the canonical deployed origin and matches NEXT_PUBLIC_SITE_URL for that environment. Add the exact production URL ending in `/reset-password` to Redirect URLs. For a separate development project using port 3000, add `http://localhost:3000/reset-password`. Keep only trusted destinations. See [redirect configuration](https://supabase.com/docs/guides/auth/redirect-urls).
2. Under Authentication → Email Templates → Reset Password, use this link in the HTML body. The action supplies the full reset page URL as RedirectTo. The fragment keeps the token out of HTTP request URLs. The reset form requires JavaScript and verifies the token only on submit. The standard confirmation URL alone will not supply this fragment. See [template variables](https://supabase.com/docs/guides/auth/auth-email-templates).

```html
<p>Use this link to choose a new password. If you did not request a reset, ignore this email.</p>
<p><a href="{{ .RedirectTo }}#token_hash={{ .TokenHash }}">Reset password</a></p>
```

3. Configure [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) for delivery to students. Use a verified sender and provider credentials. Disable link tracking so the fragment survives. Check both provider quotas and Authentication → Rate Limits. The built-in sender is restricted to team addresses and two emails per project per hour. Dashboard setup of custom SMTP defaults to 30 per hour. Check the actual configured value. Recovery requests default to a 60-second wait per user. See [Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits).
4. Check the email link expiry setting and the password policy (minimum eight characters). In a test environment with a synthetic account, verify delivery, opening in another browser, mismatched passwords, successful login with the new password, original dashboard contents, expired links, replay and resend. Reloading after the fragment is cleared requires reopening the original unused email link. Never share a real reset URL in logs or screenshots.

The recovery action uses a separate short-lived client and signs out the temporary session. A different existing browser session stays separate. Runtime delivery and hosted recovery are unverified.

## Request and verification behavior

Every valid email address gets the same conditional confirmation. The server schedules delivery after sending the response, so the page does not expose the provider response or wait for mail delivery. A 60-second browser cooldown uses an HTTP-only cookie containing only a timestamp. Reloads keep the remaining delay. Supabase enforces its own limits across browsers.

The browser reads the fragment and removes it from the address bar. On submission, a Next.js Server Action checks the passwords and calls Supabase verifyOtp with the recovery token. It updates the password in an isolated session, then signs out that temporary session. No recovery session is persisted in the browser.
