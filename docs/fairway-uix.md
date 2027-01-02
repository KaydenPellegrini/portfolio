# Fairway · A living yardage book

One person keeps the scorecard and plans the outing for everyone. The Alchemist theme keeps the sunset landscape and star above the Fairway wordmark on Home. Four tiles open New Game, Plan a Game, the scorecard list and Account. Distance belongs to the active hole. The illustrated scene, icons and geometry use inline SVG and CSS with system fonts. On the course, the next decision is the par or score. In the planner, it is the cost per person.

## Flow and state

- **Home** presents New Game, Plan a Game, Scorecards and a link back to Build Lab. The newest unfinished card gets the Resume action. New Game leaves older rounds available.
- **New Game** accepts a listed or typed venue, Mashie 9, Golf 9 or Golf 18, and 1–12 players. Blank names get numbered labels. Mashie suggests par 3 and golf suggests par 4. Choose a par from 3–6 per hole.
- **Play** shows nine numbered indicators per row. The gold-outlined square is current, filled circles are recorded and dashed circles are unplayed. A recorded current hole has an inset bar. The strip is a read-only sequence with a text equivalent. Use Scorecard to jump.
- **Scoring** keeps buttons mounted. Null scores display the suggested par and stay out of totals. A plus or minus saves that player's value immediately, from 1–99. Changing par only changes suggestions. Confirm fills remaining nulls. A hole counts as recorded once all its scores exist, including when manually entered. Advancing updates one polite status with the hole and par.
- **Review** allows corrections before and after finishing. Previous hole and earlier scorecard entries use a temporary edit position. Confirm returns to the original playing hole or the finished card. Reload retains the saved resume position. Jumping forward moves that position. Finish appears once every score is recorded.
- **Save or share scorecard** appears when every score is recorded. Select one player or a pair, then tap the preview to hide the controls for a phone screenshot. Tap again to restore them. Save image downloads the PNG. Share opens the device share sheet when file sharing is supported. The image is generated locally and includes only the selected players.
- **Plan a Game** keeps weekday and weekend/public holiday fees separate by venue and activity. Manual rates override the displayed reference. Clear and leave the field to restore it. Changing venue, activity or day recalls its own saved fee and cart quote. A missing cart quote stays blank. Setup carries the venue, game and group size into a round. Practice hides carts and round setup.

## South African directory and local pricing

Find a venue opens a searchable picker from setup or planning. The default list covers 107 venues with itemised prices and 66 with booking examples. Searching by name or town expands the default to all 461, including 275 archive-only records and 13 without pricing. Filter by province or view directory venues with saved quotes. Manual entry works if the snapshot cannot load.

The 18 December 2026 snapshot lives at `public/golf/SA-Golf.json`. Use View rates to check operator or guide links, visitor category, day, season and booking conditions. A suitable itemised amount can be selected explicitly for the chosen activity. Verify terms yourself. Offers, archive entries, shared packages, unspecified rounds and cart prices are reference only. Range offers require explicit selection. The planner leaves uncertain units for confirmation.

Valid edits save on this browser. One fee and one whole-cart quote per venue, activity and day type apply to the group. Saving another replaces that selection. Reset saved prices removes just that combination. It leaves the source data, other quotes and scorecards intact. New snapshots can replace the JSON without clearing local prices. Keep venue names stable because existing keys use trimmed lowercase names. Cart and reference terms use prefixed keys in the existing prices dictionary.

## Outings and payments

**Plan a Game** opens the current draft. Use Saved outings to revisit receipts or New outing to replace the draft. Select venue, activity, date and day type. Day type is manual so holidays and negotiated prices can be chosen independently of the date. Change the player count (1–12), then expand Names, participation & payers only when needed. Blank names default to Player 1, Player 2 and so on. Everyone starts as a participant paying for themselves. Each player's costs go directly to their selected payer, even if that payer has someone else covering their own costs. A nonparticipant can pay or share extras without an activity fee. Round setup takes only participating players.

### Pricing and assignments

- Golf and Mashie use the same weekday, weekend/holiday and everyday price keys as before. One player fee applies to each participant. Putting and chipping use per-player practice fees. Zero is valid. Blank or invalid required prices suppress the total. Enter a decimal point or comma with up to two fractional digits.
- Add riders in player order or assign specific walkers under Assign seats & walkers. A pair shares one cart. The last rider pays full hire when alone. Selecting another occupied seat swaps riders. Adding a walker at an occupied position inserts them in the seating order. Removing a rider closes gaps. Initials or player numbers identify seats. Walkers appear separately. Zero riders require no quote.
- Range sessions use full-day or timed unlimited access per selected player. Bucket lines specify ball count, quantity, price per bucket and members. Add more lines for different units or sharing arrangements. Each participant needs at least one purchase. Multiple purchases for the same player are additive. Changing venue, activity or day type clears range purchases in the draft. Personal rates are explicitly saved for one day type or all days. Original prices and source links remain available. A legacy range fee is a reference until its unit is confirmed. No carts or round setup for practice.
- Reviewed 21 itemised Range rows in the 461-venue snapshot. The runtime classifier identifies 14 bucket offers, two explicit unlimited day passes, no confirmed timed unlimited offers and five unconfirmed units. Approximate or absent bucket counts need user input. An hourly fee alone, an age-specific day pass without explicit unlimited access, or unlimited balls with no duration does not establish a complete unit. Twenty archive range entries (14 bucket and six unspecified range fees) remain reference-only. No prices or eligibility conditions were inferred from technology brands.
- Extras split a single total between selected attendees. Integer-cent divisions assign any remainders in player-list order, separately per cart, bucket or extra. With R50 fees, three riders, one walker and R100.01 per cart, payer amounts are R100.01, R100.00, R150.01 and R50.00, totalling R400.02.

### Receipts and storage

Expand a payer to see each underlying player's charges. Copy payment request or Copy group breakdown prepares text only. If clipboard access fails, copy manually from the prompt. Save outing & track payments freezes the quote, assignments and date independently of scorecards. Update paid sets the cumulative amount collected from that payer and Mark as paid fills the balance. Paid, partially paid and unpaid use icons and words. An edit cannot reduce a payer's charges below money already collected. Correct the payment first or duplicate the outing. Duplicate preserves the date and prices and resets payments. Deleting an outing removes its payments after confirmation.

Guest data stays under `fairway.v1`. Opening the planner adds missing fields in memory before the next save. Existing rider counts become ordered `seats` indices. The draft in `plan` holds names, inactive indices, payer indices in `cover`, seats, charges, date and fee inputs. Purchases in `ranges` and `extras` hold member indices. Personal `rangeRates` are keyed by normalised venue and day type. Saved `outings` contain independent snapshots with UUIDs and cumulative paid cents by payer index. Updates use the existing private profile snapshot and revision checks. Imports and conflict decisions apply to the whole profile including outings. No bank data, payment transfers, messages or contact permissions. Blocked browser storage leaves the current session usable with a warning.

## Visual and motion tokens

| Element | Treatment |
| --- | --- |
| Base | Obsidian #0B0D10, charcoal #14171B, ivory #F6EAD5, emerald #0F4D3A, gold #E3B773 |
| Type | Georgia or serif headings, system sans controls and tabular figures |
| Touch | 48 px buttons, 54 px primary action, visible keyboard focus and safe-area padding |
| New Game from Home | 320 ms ease-out toward the flag, distant hills shift 6 px, foreground shifts 16 px left and 8 px down. Setup is interactive immediately through the fading overlay. |
| Cart changes | 160 ms seat fade or 4 px cart entrance. Cart removal is immediate. No bill animation. |
| Confirm and advance | 160 ms completed marker fill and 5 px current marker shift. No score row movement or scroll reset. |
| Reduced motion | Skip the glide, seat and marker animations and press scale. Resume and Home have no introductory sequence. |

## Previous scorecard and directory checks

Local production Next.js build, headless Chromium 158 on Linux. Checks use disposable browser data.

- Ran repository lint and production build. Opened the homepage and followed Fairway to Build Lab and back to Fairway. Checked the nonce against the production CSP, same-origin stylesheet and running JS.
- Inspected Home and the 18-hole strip at 320, 375, 390 and 900 CSS pixels. Checked page width, the four-player planner, suggested values, keyboard-only setup, score changes, confirmation and reduced motion.
- Completed nine holes, started eighteen, changed par, corrected earlier scores, reloaded during a correction, resumed and reopened a finished card. Loaded a legacy-format fixture and simulated blocked storage.
- Checked weekend overrides, practice and setup handoff in the earlier planner. See the outing checks for current splits.

Physical iPhone Safari, nonzero notch insets, iOS keyboard behaviour and VoiceOver speech remain device checks. On device, open the venue and decimal keyboards, dismiss them and confirm the last action clears the home indicator. Check VoiceOver announces one hole change per advance.

Directory checks covered the initial 173, all 461, Gauteng’s 82, a booking-only venue, an archive-only venue and an unknown price. Earlier directory tests covered edits, weekday and weekend separation, zero values, switching venues, reloading, saved quote filtering, reset and setup handoff.

## Venue search and nearby courses

New Game and Plan a Game share an editable combobox. Start typing a venue or town to see up to twelve matches. Tap a row or use arrow keys and Enter. Escape closes suggestions and preserves free text. Find a venue retains the full province and price filters.

Near me requests one browser location fix on demand, allowing a cached fix up to one minute old. Only the /golf page enables same-origin geolocation. The app calculates approximate straight-line kilometres locally and keeps neither the fix nor computed distances in saved data. Denial, timeout or a failed map download leaves name search available.

The location index in [locations.json](../public/golf/locations.json) contains 223 matched venues. Each venue ID maps to latitude, longitude and the corresponding OpenStreetMap object ID. Points are approximate course centres or mapped nodes, not clubhouse entrances. The nearest twelve mapped entries appear first. Type to return to the full 461-venue directory. Unmatched venues have no estimated distance. The location index is derived from © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and is available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

## Everyday player fees

Select the venue and activity, turn on Same player fee every day, then type the amount. The switch starts with the displayed fee. Subsequent edits save to a separate everyday key in the existing prices dictionary, scoped to venue and activity. The saved everyday amount takes priority on weekdays, weekends and holidays. Turn the switch off to discard that override and return to the two previous day-specific amounts. The day control still determines cart hire. The R80 mashie example is a personal test quote and does not change the public directory.

Chromium checks used a simulated Edenvale location, permission denial, free-text entry, keyboard selection, reload, R0 and R80 overrides and restoration of different weekday and weekend prices. No physical GPS or iPhone Safari check.

## Optional profiles and hole distance

Guest mode stays independent and uses the original `fairway.v1` data. Account is on Home; the group still needs only one scorekeeper. Visitors choose Account, then Send code, then Verify code to sign up or return. A new email starts registration automatically. Access requires verification. No invitation is needed. A configured Supabase project is required before the Account button can sign anyone in. The server uses short-lived access and refresh cookies, scoped to the same-origin account endpoint, and owner-only database policies. The browser keeps a separate local pending snapshot per authenticated account to protect score entry from intermittent connectivity. The guest copy is never silently uploaded; an empty account can explicitly import a copy. Profile fees remain personal, not public directory edits. Saving is asynchronous; a revision conflict stops overwrites and asks which complete snapshot to retain. It is not a concurrent editing system. Sign-out requires pending changes to be synced or resolved. Browser storage is not an encrypted vault; use a trusted device.

### Operator setup

1. Enable new signups and email confirmation in the dedicated Supabase project. Keep anonymous auth off. Configure custom SMTP and use `{{ .Token }}` in both signup confirmation and magic link templates. Set the OTP length to eight digits and expiry to 600 seconds. Monitor send limits and abuse. Never put a service-role key in the app.
2. Apply [profile.sql](fairway/profile.sql) via the SQL editor. It grants authenticated read/insert/update only and checks ownership via `auth.uid()`. Verify with two real users before enabling production.
3. Set server-only Vercel variables `FAIRWAY_SUPABASE_URL` (the standard HTTPS project URL, no trailing slash) and `FAIRWAY_SUPABASE_PUBLISHABLE_KEY` (publishable key). Redeploy. Test new and returning users, code expiry, refresh, sign-out, cross-account denial and two-device conflicts. Without these variables, Account explains that sign-in is unavailable.
4. Explain to visitors what is stored: their email, scorecards (including names they enter), personal price quotes, outing allocations, payments and planner preferences; no GPS coordinates. Provide an operator contact for removal of accounts and their profile rows (foreign key cascades on user deletion).

### Distance · Map

A secondary link on each playable hole opens a dialog without modifying scores, par or the resume point. The server requests labelled `golf=hole` paths within the known OSM venue boundary, using the public venue ID only. Venue nodes, missing boundaries or missing numbered holes cannot supply a layout. No venue centre is used as a false green location. The user must select a candidate layout, particularly at a venue with golf and mashie. Golf 9 also offers the matching back-nine hole number (e.g. hole 10 for the first scorecard hole) if mapped. The diagram is a schematic tee-to-green path, not satellite imagery or surveyed course artwork; the last mapped node is assumed to be the green centre, not a daily pin. A map tap selects a different target, and a keyboard-accessible reset targets the mapped green centre.

Use my GPS requests one high-accuracy fix on demand, at most ten seconds old, with a twelve-second timeout. The device calculates straight-line metres and shows reported accuracy. The diagram shows the GPS position and line to the target only when within one kilometre of the mapped green. Coordinates never enter saved state or the map query. Close the dialog and score normally. No tracking loop, map animation, third-party client scripts or changes to CSP. Data attribution: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. Server results cache for up to a day; service errors or missing layouts never block scoring.

Live course coverage and production authentication are not established until successful requests and an actual configured Supabase project can be tested. The map and account browser smoke script uses explicit fixtures, not real course or account data.

### Release checks for the profile/map branch

- Repository ESLint and production Next.js build passed. HTTP smoke checks returned 200 for the portfolio homepage, Build Lab, Fairway, both new client scripts, CSS and the unconfigured account endpoint. The route nonce matched its CSP and geolocation was scoped to Fairway. The unavailable-layout endpoint returned an empty list for a venue without a boundary, invalid venue input returned 400, and the live Huddle Park map request returned 503 (upstream unreachable). The trace includes the venue index.
- Browser script is included at `scripts/fairway-profile-smoke.py`; it could not execute here because the installed Chromium launcher points to a missing browser binary. The remote browser also refused the local connection. Earlier browser checks above describe the previous release only. No real OTP, actual authenticated browser sessions, physical GPS, physical iPhone Safari or live hole mapping was verified in this release. Keep the branch unmerged until those are tested.

- Node fixture test `node scripts/fairway-profile-unit.mjs` passed: restored a private profile, saved a revision, retained an unsynced conflicting copy, preserved the original guest key. This checks controller behavior, not real authentication or access control.

### Provisioning status

- Dedicated Supabase Fairway free-tier project (Frankfurt) provisioned; public signups enabled with email confirmation and site URL set to `https://www.kayden.co.za/golf`. The profile migration is applied. Transactional SQL checks with two synthetic authenticated identities confirmed owner-only read/insert/update and cross-account denial; changes rolled back. Supabase security advisor returned no findings at the time of the check. This is not a real-user browser login test.
- The portfolio-hcyi production environment has the Supabase URL and publishable key. Branch preview settings can differ. No service-role credential is used.
- Resend verified fairway.kayden.co.za. Supabase uses a sending-only key scoped to this domain. Invitation emails open a static `/golf` link. Confirmation and sign-in use eight-digit codes with a 600-second lifetime. No session credential is required in the URL.

### Hosted preview checks

Cloud desktop Chrome, Vercel branch preview: opened Home, started a disposable Huddle Park Mashie round, changed par, increased score, confirmed hole 1, reloaded and resumed on hole 2 with total 5. Live map request failed gracefully; scoring continued. After the preview redeploy, the account form became available. A reserved non-deliverable email received the generic invite-only response; an invalid code was rejected. No real email was sent or authenticated session established. Physical iPhone Safari and actual GPS remain untested.

### Email security checks

The nonce-protected first script removes legacy session fragments and token-bearing query strings via history replacement on load, pageshow and hashchange. It never imports credentials. Query strings can reach the server before cleanup. The page specifies no-referrer. Use Account to request a new code. The original confirmation test session was revoked and its refresh token removal verified. Already issued access tokens can remain valid until expiry.

Desktop Chrome on the Vercel preview removed synthetic access/refresh fragments, a token_hash query and a same-page access token fragment. Resend reported delivery of the sign-in code for a confirmed account. Lint, build and mocked profile tests passed. Fresh self-service onboarding, completed code verification, session renewal and real cross-user browser checks remain to verify.

## Home Screen

Install from /golf. In iPhone Safari use Share, Add to Home Screen, Open as Web App, then Add. The standalone window launches /golf with a Fairway flag icon. The portfolio homepage has no Fairway manifest. Guest data belongs to the current browser or installed app and may be separate. Use a verified account to move between them. Network access is required to launch and sync. No service worker caches credentials or responses. The PNGs are square renders of public/golf/flag.svg at 180, 192 and 512 pixels.

## Alchemist theme checks

Desktop Chrome on the Vercel preview showed the guest home, a resumed two-player Mashie scorecard at 320 px and the planner at 320 and 390 px. Scoring and planning fit without horizontal page overflow. The first Home check revealed a minimum-size issue in the landscape at 320 px. After setting the width explicitly, the 320 px repeat check showed equal document and content widths (305 px excluding the scrollbar). Physical iPhone Safari, installed mode and fresh email signup remain unverified.

## Email identity

The standalone flag has a flat SVG Tiny PS variant at `/golf/bimi.svg` for the sending domain fairway.kayden.co.za. Hosting this file does not enable a mailbox avatar. BIMI requires an enforcing DMARC policy on the organizational and sending domains. Some mailbox providers require a mark certificate. Check the deployed file and DNS before publishing a BIMI record.

## Planner upgrade checks

- Run `node scripts/fairway-outing-unit.mjs` for migration, 1–12 players with every rider count, seat swaps, walks, unknown and zero quotes, mixed-size buckets, timed and day access, nonparticipants, extras, payer consolidation, rounding, payment states, saved prices, duplicate resets and dataset coverage.
- Run `node scripts/fairway-profile-unit.mjs` for mocked private save and restore with payments, conflicts and guest isolation. Run `npm run lint` and `npm run build` for repository checks.
- PR 7 on Vercel, connected desktop Chrome. Checked guest planner, receipt and range document widths at 320, 375 and 390 CSS pixels. The R1,200 example gave R300, R300, R450 and R150. A seat swap transferred the solo share. R125 partial plus R300 full left R775 after reload and a draft fee edit. R100 shared and R55 individual yielded 150 balls and shares R50, R50, R55. Reassigning a payer gave R100 and R55. R10.01 shared and 75 minutes at R125 each brought the total to R540.01. Changed par and score, confirmed the first hole and reloaded to Resume on hole 2.
- Limitations include no installed-device or physical iPhone test, live signed-in round trip, two-device test, live provider rate verification or delivery to WhatsApp. Clipboard text and the edit, duplicate and delete confirmation dialogs were not exercised in this browser pass. The payment tracker records cumulative totals only. Browser and installed-app guest stores may differ. The existing profile size and browser storage limits still apply.
