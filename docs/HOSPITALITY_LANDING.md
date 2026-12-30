# Hospitality landing page review

The `/hospitality` route is a standalone draft for hotels, guesthouses and tour operators. It uses the product's existing light studio palette and HTL monogram. The illustrative exchange is labelled as a sample.

## Enquiry handoff

The form validates required fields locally and prepares a message to the public studio email address. The visitor reviews and sends it in their email app. The page does not store enquiries or confirm delivery. With JavaScript disabled, the form remains disabled and a direct email link is available.

## Review before release

1. Review the exact copy and visual direction with the owner.
2. Verify the current live product workflow on supported devices and networks, along with privacy and voice-session controls.
3. Confirm the demo contact path and inbox receipt with a synthetic enquiry when authorized.
4. Confirm Starter Pack allowance, validity and overage before publishing a price card.
5. Decide whether a server-side enquiry service is needed. Any such service needs data handling, retention and abuse controls.
6. Remove the draft's noindex directive only after the public release is approved.

## Verification

The route is configured for the Express production server and Vercel rewrite. Browser tests cover required fields, the email draft contents and the no-JavaScript fallback. The page uses local assets and makes no analytics requests.
