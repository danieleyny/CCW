# Codex plan: YAD training page (`/yad`)

**Status:** built by Claude on `claude/yad-page`. The page is in `components/yad`, `app/yad` and `public/yad`.

Differences from this plan:

- The request route is `/yad/request`, not `/api/training/partner-lead`. The preview cookie only works under `/yad`, so the PIN protects the route too.
- `YAD_LIVE` in `content/training/yad.ts` is the release switch. It is on: the page is public. When it is off: PIN, not indexed, requests saved as tests, email to the team only.
- The approved HTML reference is not stored here (2 MB). The running page is now the reference.

**Planned against:** `main` at `e515fde`.
**Version 6, final design.** Replaces every earlier version and its reference file. New in this version, at YAD's request: **the academy leads and no person is named.** The first screen, the About YAD wording and one picture changed (section 6b). The questions, class table, prices, saved requests, emails and admin list are the same as in version 2.

## 1. Goal

One job: get the visitor to pick a YAD class and send us their details. One screen at a time, no scrolling page, no menu, no links out. Everything about YAD sits behind one button.

## 2. The flow

| Screen | Question and answers | Scene behind it |
|---|---|---|
| Start | **Find my class**, **About YAD Tactical Academy** | City skyline with a low sun |
| Place | Where do you want to carry? New York City, New Jersey, Both | New Jersey on the left bank, Manhattan on the right, the George Washington Bridge between |
| Home | Do you live there? (For Both: New York City, New Jersey, Somewhere else) | Follows the place: brownstones, New Jersey houses, or one of each. A car is parked outside |
| Need | A carry class, A renewal, or "Not sure, call me" | Classroom with a license card on the board. The window shows New York, New Jersey or both |
| Group | Just me, Two, Three or four, Five or more. Carry class only | A group at the range |
| Location | Manhattan, Brooklyn, New Jersey, My home or office | Map with a gold pin for each of the four choices |
| Address | Only for home or office: street, apt, ZIP, city, state | A front door. Their house number appears on the plate as they type |
| Details | Class, price and location summary, then name, email, mobile, permission, **Send my request** | Follows the location: Lower Manhattan, Brooklyn Bridge, the Jersey Shore, or the inside of their place |
| Done | "You're all set" | Same picture, sun risen, with their group standing in it (one, two, three or five people) |

- One tap on a card selects it and moves on. There is no separate Next button.
- **Back** keeps earlier answers and outlines the current choice in gold. Changing the place clears the answers that depend on it.
- The phone's own Back button and swipe go back one screen, not off the page.
- After **Done**, go to the Gun License NYC homepage. (The reference restarts instead.)
- The visitor never sees YAD's resident or non-resident class names. The system works them out.

## 3. Classes, prices and locations

Put these in one file, `content/training/yad.ts`, used by the page, the server and the emails. Source: YAD's course page and registration forms, checked December 22, 2026.

| Place | Lives | Need | Class key | One | Two, each | Three or four, each |
|---|---|---|---|---|---|---|
| NYC | In the city | Class | `nyc_first_resident` | $599 | $499 | $449 |
| NYC | Outside | Class | `nyc_first_nonresident` | $599 | $499 | $449 |
| NYC | Either | Renewal | `nyc_renewal` | $249 | n/a | n/a |
| NJ | In New Jersey | Class | `nj_first_resident` | $349 | $299 | $249 |
| NJ | Outside | Class | `nj_first_nonresident` | $349 | $299 | $249 |
| NJ | Either | Renewal | `nj_renewal` | $249 | n/a | n/a |
| Both | Any | Class | `dual_state` | $699 | $649 | $599 |
| Both | Any | Renewal | `dual_renewal` | $249 for each state | n/a | n/a |
| Any | Any | Not sure | `not_sure` | n/a | n/a | n/a |

- YAD's resident and non-resident classes have the same price and hours, but use different registration forms. That is why we still record where the client lives.
- `dual_renewal` is not one YAD product. It means two separate renewals. Label it that way for staff.
- Five or more: "YAD will quote you". No price shown.
- Locations: `fidi`, `midwood`, `longbranch`, `yours`. YAD's course page lists Midwood, but its registration forms do not. Keep each location easy to switch off.
- Do **not** list YAD's application help. It competes with our concierge service.

## 4. Saving the request

1. New table `training_partner_leads`: partner (`yad`), place, where they live, need, class key, group size, price shown in cents, training location, address (home or office only), name, email, mobile, permission text and time, where they came from (UTM), status, staff notes, dates. Staff-only access; the public can only submit through the server.
2. New route `POST /api/training/partner-lead`. The server looks up the class and price itself and ignores any price sent by the browser. It rejects impossible combinations, such as a renewal for five people, or a home location with no address. Store an address only when the location is `yours`.
3. Reuse the existing rate limiter, and add a hidden trap field for bots. A repeat of the same email and class within 24 hours updates the first request instead of creating another.
4. Email the team right away. Subject: `YAD request: [class], [group size], [location], [name]`. Include all details, the address if given, and one-tap call and email links.
5. Email the client: the class they chose, the price YAD charges, the training location, "you pay YAD directly", and that we will introduce them by email. No receipt.
6. If saving fails, stay on the form, keep what they typed and show "That didn't send. Try again or call us." Show Done only after the save succeeds. A failed email must not lose a saved request.
7. Nothing is sent to YAD automatically. Staff make the introduction.

## 5. Admin

In **Admin > Training**, add a "YAD requests" list: name, class, group size, location, price shown, date, status (New, Introduced, Booked, Closed), notes. Add **Copy introduction**, which copies a ready-to-send email to YAD with the client's details and chosen class. Include new requests in the Training menu count.

## 6. Motion

Fifteen complete pictures for the questions, and two more for About YAD. A visitor answering the questions sees six to eight. **Each step shows only its own picture.** A later picture is never visible while the screen is at rest. Each picture hides the next one inside small details. Answering zooms the whole screen into **the detail that matches the answer**, which opens with a gold rim, and the next picture grows until it fills the screen. Going back is the same flight in reverse, out of the detail they went in through.

| On | They tap | Zooms into |
|---|---|---|
| Start | Find my class | The sun |
| Place | New York City / New Jersey / Both | A Manhattan window / a New Jersey house window / the lighthouse lamp |
| Home | Yes / No, outside | The lit window of that home / the parked car's window |
| Home (Both) | New York City / New Jersey / Somewhere else | The brownstone window / the house window / the car window |
| Need | A carry class or "Not sure" / A renewal | The round window in the door / the license card |
| Group | Any | The bullseye |
| Location | Any of the four | That location's own pin |
| Address | Use this address | The glass in the front door |

When a step is skipped (renewals, "Not sure"), fly straight to the picture that is needed.

**Light.** Evening colors throughout, with a soft shade behind the top bar. All text on the pictures is cream. Do not brighten them.

**Layout.** The picture fills the screen edge to edge. On phones it melts into the dark foreground, and the words sit there. On iPad and desktop the words sit on a navy sheet at the left with a curved gold edge, and the picture fills the rest. There is no round dial frame any more.

| Moment | Time |
|---|---|
| Arrival: picture settles in | 2.2s; the button works straight away |
| Answer to next picture | 0.24s gold fill, then a 1.55 to 2.05s flight; the next question appears at 80% |
| Sent | 2.2s: the sun rises and their group steps in, then gold leaf and birds |

Always moving, gently: clouds drift, water ripples and glints, stars and windows glow, trees sway, lamps swing, targets sway, the lighthouse beam sweeps, the pins float, sun rays turn, birds cross. The view shifts slightly with the pointer or phone tilt. Do not ask for motion permission.

- Port the reference shader, the `PIC` and `WAYS` tables, and `pic()`, `way()`, `plan()`, `frame()`, `draw()`, `plate()` and `crowd()` as they are. The artwork is seventeen images (`#p_start` to `#p_gear`) plus four small circles, about 1.5 MB for all of them. Save them as real files with a long cache time, not embedded text. Do not recompress or resize them: they store shapes, not pictures, and compression makes edges lumpy.
- **Load only what this visitor needs.** Load the first picture, then the possible next ones while they read. Keep at most five on the graphics chip, as the reference does. If the next picture is not ready when they answer, show the next question without the flight.
- The house number is drawn in the browser only. Never send it anywhere until the form is sent.
- The questions and form must work before any picture arrives.
- Load the scene only on this page. Lower its sharpness when frames run slow, pause it when the tab is hidden, free it on leaving.
- No WebGL 2, or it crashes: show a still image of each scene in the same place. Take the stills from the reference. (The reference shows plain color only.)
- Reduced motion: change scenes instantly, with nothing drifting.
- Price is normal page text, never part of the artwork.

## 6b. About YAD

**About YAD** (top right on every question) and **About YAD Tactical Academy** (first screen) open it. The screen zooms into the spot that was tapped. There are three short screens with tabs at the top. Visitors tap a tab or swipe.

| Tab | Shows | Picture |
|---|---|---|
| The academy | "YAD Tactical Academy" as the title, one line on what it does, a large gold "30+" years of experience from the lead instructor, four gold seals: certified instructors, safety first, licensed and insured, compliant. Then one line with the lead instructor's credentials | A team of three under a YAD Tactical Academy banner |
| Included | Six icon cards: range fees, firearm use, ammunition, targets, ear protection, eye protection. Then what to bring | Gear on the bench |
| Where | Four round pictures: Manhattan, Brooklyn, New Jersey, your place. Then the refund rule and the disclaimer | The map |

- Text here uses Hanken Grotesk only, in weights 500 to 800. Do not use Bodoni Moda on these three screens. The question screens keep it.
- **Back to my class** zooms back out to the exact screen they left, with every answer and everything typed still there. Escape and the phone's Back button do the same. From the first screen the button says "Back".
- Moving between tabs takes 1.25s, opening 1.5s, closing 1.4s. Seals spin in, icons draw themselves, the "30" catches the light.
- Tabs and the bottom button stay in the same place on all three screens on normal-size phones and larger.
- The seals are our own drawings. Do not use NRA, NYPD or State Police logos.
- **Never name the founder or any instructor** anywhere the public can see: page text, page title, search and share text, image descriptions, emails to clients, or code comments sent to the browser. Say "YAD Tactical Academy" or "the lead instructor".
- The NRA, Range Safety Officer, NYPD and NJ State Police credentials belong to the lead instructor. Never present them as the academy's.
- The people in the picture are an illustration, not real instructors.
- Leave room for YAD's real logo beside its name on the first screen. Add it only when the owner supplies the file.
- Load its two pictures only when About YAD is opened.

## 7. Must hold

- At rest, no part of another step's picture is visible.
- Every answer leads to its own picture, including after going back and changing it.
- Works from 360px wide, on short phones, landscape and iPad, with nothing cut off. The keyboard must not cover the field being typed in.
- Real buttons and labels, focus moves to each new heading, errors are announced, closing About YAD returns to the same screen with focus on its heading.
- The permission box starts unticked and is required.
- Keep the disclaimer on About YAD's Where screen, and "You pay YAD directly for the class" on the form. Show the site's standard brand disclaimer there too. Run the copy guard.
- Use the site's own fonts. Remove the embedded copies and the `__y` test hook.
- Events: `yad_viewed`, `yad_place`, `yad_home`, `yad_need`, `yad_group`, `yad_location`, `yad_form_viewed`, `yad_submitted`, `yad_about_opened`. Never include name, email, phone or address.

## 8. Privacy and launch

- **Keep the PIN and "do not index" for now.** Behind the PIN, mark requests as tests and send emails to the team only.
- Before removing the PIN, the owner confirms that YAD approves its name, prices, the lead instructor's credentials, the training locations, and receiving client details. Update the privacy page to say we share contact details, and a training address when given, with a training provider when the client agrees.
- Going public is a separate step with the owner's approval: remove the PIN, allow indexing, add the page to the sitemap, and link to it from `/instructors`.
- Remove the old preview code and styles once the new page is approved.

## 9. Tests

- Every row in the section 3 table produces the right class key and price, and five or more shows no price.
- Home or office requires a full address; the other locations never ask for one or save one.
- Changing an earlier answer never leaves an old group, price or address behind.
- A changed price or an impossible combination sent to the server is rejected or corrected.
- The request is saved with the chosen class, the team email includes it, and repeats do not duplicate.
- Failed save keeps the form. Back button works on every screen.
- Works with WebGL off and reduced motion on, and by keyboard only.
- The PIN still protects the page and the lead route while in testing.

## 10. Build order

1. Class list, table, server route, emails, admin list.
2. The full flow with still images, working end to end.
3. The moving scene.
4. Test on a real iPhone, a mid-range Android and an iPad. Share a preview link and wait for the owner's approval before going live.
