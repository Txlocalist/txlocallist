# TX Localist change log review · Rows 151–152

## 151 · Where the 500 imported businesses went

The former public import directory was retired when TX Localist moved the upload into private outreach previews. Administrators can open **Manage Contacts** at `/admin/contacts` to find the imported businesses, copy contact-specific preview links and check claim or activation status. More than one contact can point to the same business.

An owner opens their private link and confirms the claim. The listing stays private until the account qualifies for activation. Once active, the real listing can appear in public search. Sample photos, offers and other showcase examples belong to the preview and do not become owner uploads. Publishing unclaimed, name-only listings would be a separate product change.

## 152 · Automated email copies

These seven examples use fictional people, listings and links. Each copy was rendered from `src/lib/email/index.js` and matched to its sending action. “Trigger” identifies when the app attempts delivery through Resend. The examples were generated offline.

### Personal welcome

**Recipient** — New personal account holder (alex@example.com)

**Trigger** — Successful registration without owner intent.

**Source** — `src/app/actions/auth.js`

**Subject** — Welcome to TX Localist

> TX LOCALIST
>
> Welcome to TX Localist!
>
> Your account is ready. Start exploring local Texas businesses, save your favorites, and discover what's happening in your city.
>
> [Explore Businesses →](https://txlocalist.example/search)
>
> Own a local business? [Add your listing →](https://txlocalist.example/post-your-business)
>
> © 2026 TX Localist · Texas Business Directory
>
> [txlocalist.com](https://txlocalist.example)

### Business welcome

**Recipient** — New business owner (alex@example.com)

**Trigger** — Successful registration with owner intent, including registration from a claim link. Signing in to an existing account does not repeat the welcome.

**Source** — `src/app/actions/auth.js`

**Subject** — Welcome to TX Localist — let's build your listing

> TX LOCALIST
>
> You're in. Let's build your listing.
>
> Welcome to TX Localist! Your owner account is ready. The next step is creating your first listing so local customers can find you.
>
> [Create Your Listing →](https://txlocalist.example/dashboard/get-started)
>
> Save your business details, choose a membership if you need one, and submit your listing for review.
>
> © 2026 TX Localist · Texas Business Directory
>
> [txlocalist.com](https://txlocalist.example)

### Password reset

**Recipient** — Holder of an eligible existing account (alex@example.com)

**Trigger** — A password-reset request passes the account and reset checks. The example token is inert.

**Source** — `src/app/actions/auth.js`

**Subject** — Reset your TX Localist password

> TX LOCALIST
>
> Reset your password
>
> Use the button below within one hour to choose a new password. If you did not request this, you can ignore this email.
>
> [Reset Password](https://txlocalist.example/reset-password?token=example-only)
>
> © 2026 TX Localist · Texas Business Directory
>
> [txlocalist.com](https://txlocalist.example)

### Listing publication

**Recipient** — Business owner (alex@example.com)

**Trigger** — An administrator sets the business to Active through post moderation. Other activation paths, including membership activation of a claimed prospect, do not call this sender.

**Source** — `src/app/actions/admin.js`

**Subject** — Your listing is live: Juniper Print Studio

> TX LOCALIST
>
> Your listing is live! 🎉
>
> Juniper Print Studio is now visible to local customers searching TX Localist. Here's your live listing:
>
> [View Your Listing →](https://txlocalist.example/business/juniper-print-studio)
>
> Boost your visibility:
>
> Add your phone, email, and website with a paid plan
>
> Upload more photos to attract more clicks
>
> Post a job opening to reach local candidates
>
> [Upgrade Your Plan](https://txlocalist.example/about#pricing)
>
> © 2026 TX Localist · Texas Business Directory
>
> [txlocalist.com](https://txlocalist.example)

### Business like

**Recipient** — Business owner (alex@example.com)

**Trigger** — Another signed-in user creates a new like on the business. Removing a like or repeating an already-recorded like does not send a message.

**Source** — `src/app/api/likes/route.js`

**Subject** — Someone liked Juniper Print Studio

> TX LOCALIST
>
> Your post got some love
>
> Hi Alex, someone liked your business listing, Juniper Print Studio.
>
> [View Your Post](https://txlocalist.example/business/juniper-print-studio)
>
> © 2026 TX Localist · Texas Business Directory
>
> [txlocalist.com](https://txlocalist.example)

### Event like

**Recipient** — Event creator (alex@example.com)

**Trigger** — Another signed-in user creates a new like on the event. Self-likes, removals and repeated requests for an existing like do not send a message.

**Source** — `src/app/api/event-likes/route.js`

**Subject** — Someone liked Saturday Print Fair

> TX LOCALIST
>
> Your post got some love
>
> Hi Alex, someone liked your event, Saturday Print Fair.
>
> [View Your Post](https://txlocalist.example/events/example-fair)
>
> © 2026 TX Localist · Texas Business Directory
>
> [txlocalist.com](https://txlocalist.example)

### Job application

**Recipient** — Business owner (alex@example.com)

**Trigger** — An applicant successfully submits a résumé for a role. The application is saved before the email is attempted.

**Source** — `src/app/actions/businesses.js`

**Subject** — New application for Juniper Print Studio

> TX LOCALIST
>
> Someone wants to join your team!
>
> Sam Rivera submitted a resume for Studio Assistant at Juniper Print Studio.
>
> Sign in to your TX Localist dashboard to review their application, view their resume, and find their contact details.
>
> [View Application](https://txlocalist.example/dashboard/applications?application=example-application#application-example-application)
>
> You can find all submissions in the Applications tab of your dashboard.
>
> © 2026 TX Localist · Texas Business Directory
>
> [txlocalist.com](https://txlocalist.example)

**Plain-text alternative supplied by the application**

> Sam Rivera submitted a resume for Studio Assistant at Juniper Print Studio.
>
> Sign in to review their application, resume, and contact details:
> https://txlocalist.example/dashboard/applications?application=example-application#application-example-application
>
> You can find all submissions in the Applications tab of your TX Localist dashboard.

### Stripe-managed billing messages

Stripe can send payment receipts, invoice emails, failed-payment reminders and trial or renewal reminders according to the account’s billing settings. Stripe owns their recipients, delivery rules, branding and rendered text. The app’s checkout and subscription webhooks update billing records and listing access. The live Stripe email settings and provider-rendered copies were not verified in this review.

### Templates and messages without an active app trigger

The listing-suspended template has no sending call site. Business revision requests and listing submission acknowledgments have no automatic email sender. Owners can follow their listing status in the dashboard. Private outreach links are managed in Contacts. Creating or viewing one does not send an outreach email.
