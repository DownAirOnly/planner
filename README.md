# Command

## v43 — Fix conflicting OCR date digits on holiday screenshots

- Reproduced an actual recognition disagreement from the user's Christmas Day screenshot: the left gutter reads `Fri 25` in one OCR segmentation mode, but `Fri 29` in another.
- If a shift's weekday is recognized but its date is invalid, retry the same date gutter with alternate segmentation modes instead of accepting the first bad digit.
- Recover a date despite a plausible two-digit OCR slip only when at least three other shifts confirm one week, the card's weekday is recognized, and an immediately neighboring card in the **same screenshot** confirms the consecutive calendar day.
- Do not override wholly different printed digits, conflicting week headings, or nonconsecutive card positions.
- Keep the review-before-save safeguard. No existing schedules, tasks, or finance records are modified.
- Added regression cases for the real `Fri 25` → `Fri 29` OCR error and unsafe counterexamples.


## v42.9 — Confirm missing dates using the observed workweek

- When a shift card has a visible weekday and readable hours but its day number was misread, Command can recover its exact date from **at least three other confirmed shift dates in a single Sunday–Saturday week**.
- Require supporting dated-card evidence from the same screenshot, chronological card order, a compatible printed day fragment, and no conflicting screenshot week heading. No regular workday pattern or guessed missing shift is used.
- This resolves the Christmas Day case where "Fri 25" was not fully read, even though the other four December 20–26 shifts were correct.
- Keep uncertain or conflicting information for review. Do not infer dates when screenshots contain multiple weeks, contradictory card order, or incompatible day digits.
- Remove the outdated hardcoded "v42.6" from the OCR diagnostics title; diagnostics now report the count of dates recovered using corroborated weeks.
- No automatic changes to existing saved shifts, tasks, or Money records.


## v42.8 — Cropped screenshot cards and holiday date labels

- Scan shift-card colors from the **top pixel** of an imported screenshot, not from 20% of its height. Cropped images often begin within a complete shift card; the old cutoff lost a Sunday shift even though its time was visible.
- Read each card's weekday/day label from its **full left gutter since the previous card**, including the space above the card. This handles a holiday annotation positioned between the printed Friday date and its shift card.
- Keep each recovered date and time tied to its source card; the existing confirmation and conflict safeguards remain unchanged.
- If a different OCR pass supplies a date but it still requires review, avoid displaying the contradictory message that the date is missing.
- Regression tests use synthetic colored-card geometry, holiday-spaced labels, and calendar-date validation. No personal shift screenshots are stored in Git.
- No saved calendar entries, schedules, tasks or finance data are modified by this release.


## v42.7 — Remove duplicate incomplete OCR proposals

- After merging confirmed shift cards from overlapping screenshots, suppress an undated card reading **only when** a dated shift already has the same weekday, start and end times, work assignment, location and independently established calendar week.
- This removes extra “Date needed” entries for shifts already correctly found, without guessing dates or suppressing genuinely different weekdays, weeks, or assignments.
- For screenshots spanning different weeks, preserve uncertain entries when the source week's identity is ambiguous; explicit review remains available.
- Add a diagnostic count of covered incomplete readings suppressed.
- Synthetic regression checks prove that three redundant proposals are removed while separate same-time work remains available.
- No changes to saved schedules, existing finance/task data, or the confirm-before-save behavior.


## v42.6 — Card-first schedule OCR

- For known UKG calendar screenshots, each detected colored shift card is the source of truth. A full-page OCR date/time pairing can **never** create another shift independently; this prevents unrelated dates, such as December 1, appearing with Friday's hours.
- Unreadable card times are retried with an alternate narrow line scan. If still missing, full-screen OCR's positioned TSV words are only used when their line falls **inside that exact card's time region**.
- When a spatial read recovers a time, Command retains the card's weekday, date, position, and any location/assignment already recognized.
- Dedupe preserves separate days with identical shift times and merges overlapping screenshots without adding fabricated shifts.
- Still requires explicit review before save; original screenshots and personal schedule content are not stored in the repository.
- Includes synthetic regression coverage for a missing Monday time recovered inside its card, spatial misassociation rejection, and five distinct dates.


## v42.5 — Screenshot-anchored schedule import

- Read the month and, when visible, the exact Sunday–Saturday week from the source screenshot before interpreting shift cards. The month picker is now only a fallback if the screenshot header is unreadable.
- Resolve each card's printed weekday against the observed week; a truncated `Tue 8` or `Fri 11` digit can no longer create `Tue, Nov 3` or `Fri, Jan 1` when the screenshot visibly says December 6–12.
- When the week heading is outside a scrolled screenshot, allow at least two distinct confirmed dates in that image to anchor a card's weekday, but only between those observed cards—not below a later calendar section.
- Recognize weekday and day printed on the same OCR line as well as separate lines.
- Use screenshot month from full-image OCR if the focused header crop fails, and avoid interpreting a later section's week heading as applying to earlier visible cards.
- Remove repeated undated time-only suggestions across demonstrably overlapping screenshots, while retaining genuine same-time shifts on different dates.
- Keep user review before saving; do not alter any existing saved shifts or personal data. Added synthetic regression cases for wrong month selection and week-based corrections.


## v42.4 — Schedule import resilience

- Card detection is no longer treated as successful OCR by itself. If any visible card lacks a verified date or readable time, Command performs a full-screenshot fallback.
- When multiline card OCR misses the printed hours, a focused, enhanced single-line read tries to recover the time without manual entry.
- A weekday match in the neighboring month is provisional until corroborated by confirmed shifts from the same calendar week. This prevents an OCR-truncated Friday 11 from being accepted as Friday, January 1.
- Incomplete cards that contain no start/end time are counted in diagnostics rather than generating blank shift proposals.
- Fallback and card passes count distinct dated shifts once, avoiding redundant time-only rows when the same shift is recognized twice.
- Existing conflict review, schedule backups, and duplicate protection remain in place. No saved shifts are changed automatically.
- Added synthetic regression coverage for misleading adjacent-month dates and genuine cross-month weeks.


## v42.3 — UKG work-schedule screenshot import

- Recognizes both pale-blue shift cards and the darker gray selected-day card, so a selected shift is no longer omitted just because the card has a different background.
- Uses a printed weekday/day label to resolve dates in the adjacent month when the visible schedule week crosses a month or year boundary; ambiguous pairs are not guessed.
- Reads a narrower date gutter near each card to avoid incorrectly attaching a previous card's weekday.
- Skips obviously clipped, time-free card fragments while retaining genuine full-card OCR failures for explicit review.
- Suppresses repeat undated attempts across overlapping screenshots only when they share confirmed shifts within one seven-day period; preserves multiple legitimate shifts with the same hours.
- Recognizes Rescue as a work assignment area.
- Includes synthetic OCR regression checks; no employee schedule screenshots or personal schedules are stored in the public repository.
- No calendar-event migration or changes to saved shift records. All detected entries remain reviewable before import.


## v42.2 — Sanity and recovery safeguards

- A locally unreadable or checksum-mismatched Money ledger now shows the verified import preview and confirmation. Recovery can proceed without clearing browser data.
- Before replacing an unreadable ledger via JSON or cloud restore, Command retains its exact original storage bytes in a separate local recovery slot. A previous verified recovery snapshot is not overwritten by a damaged record.
- Successfully importing or restoring a verified Money copy clears the recovery warning. Replacements remain explicitly confirmed.
- Repaired the legacy migration test fixture to use synthetic projects and tasks, instead of assuming empty app defaults contain records.
- No Finance schema or task/schedule migration, and no modifications to existing user records.


## v42 — Tasks and Home integration

- **Up next** shows explicitly pinned, still-open tasks in the chosen order. Waiting and blocked tasks remain visible if intentionally pinned; completed items stay out of Home and regain their prior position if reopened.
- **Suggested next** separately offers up to three actionable, confirmed tasks from organized areas or active, unblocked projects. Fresh Inbox captures, unreviewed legacy tasks, and work in blocked/waiting projects are never automatically promoted.
- Suggestions have Pin and Dismiss controls. Dismissed tasks are excluded from future suggestions until restored using the Inbox bell. Pinning clears dismissal; deleting tasks also removes stale priority references.
- **Tasks** has Open, Ready, Waiting, Done, and All filters with horizontal mobile scrolling. Task rows allow one-tap Pin / Unpin without opening the editor.
- Home shows open and due/overdue counts, and avoids repeating selected follow-ups in both priorities and the follow-up section. Organized follow-ups waiting for replies may remain due; dismissed and Inbox-only follow-ups do not reappear as reminders.
- No new schema, migration, invented tasks, or changes to Schedule, Money, or saved calendar entries.


## v41 — Money essentials

- **Available to spend** is shown only when the manually entered cash snapshot is dated today. Older snapshots show their original cash value with a prominent update prompt, not a misleading current spending figure.
- Available-to-spend subtracts still-unpaid scheduled bills until the next scheduled payday, or across a clearly labeled 14-day window if no payday is scheduled. It is an estimate, not a bank balance. Recorded purchases do not automatically adjust manual cash.
- Monthly category limits appear on the Money Overview with remaining/over-limit amounts and direct access to manage those caps. Existing receipt-item allocations and categories are reused without changing any transaction.
- Unpaid bills and the next payday are surfaced alongside recent spending and category totals.
- Bills display **planned remainder**, not a presumed spendable bank balance.
- Devices without existing Money data can start a verified empty ledger. Starting fresh never overwrites an existing local ledger and never creates sample transactions.
- Existing Everyday imports, bank reconciliation, recovery, and Google account syncing are retained. No finance schema migration or scheduled charge mutation.


## v40.1 — Schedule selection and editing reliability

- The selected day is indicated in the existing Work Week shift list without rearranging the approved layout.
- Saving or importing a shift displays the correct date and calendar immediately, including when the date or calendar changes.
- Opening a work shift from Home preserves the chosen Pay Week / Work Week grouping.
- Work shift editors say Add shift / Edit shift rather than generic event wording.
- The OCR importer and saved shifts are unchanged; v40 screenshot detection remains in place.


## v8 — Life areas and chosen priorities

- Navigation: Home, Schedule, Areas, Inbox.
- Home: pinned Up next items with Move up/Unpin, optional suggestions ranked by due date then priority, active project next steps, and separate upcoming Work/School/Personal commitments.
- Suggestions can be accepted or dismissed. Restore dismissed suggestions from Inbox. Only confirmed, actionable items are suggested; blocked/waiting/later projects are excluded.
- Areas: Home, School, Work & career, Health & fitness, Personal, Apps & projects. Direct tasks do not require a project. Items can be tasks, decisions, or follow-ups; ideas remain optional.
- Capture adds a task to Inbox with one text field. Edit to assign an area, project, kind, status, or optional date.
- Project blockers show only a Blocker indicator outside the project. Details appear inside the project and editor, and are included in private device exports.
- Existing data is migrated additively to schema 5. Projects infer areas from prior categories; all older projects/tasks are flagged for review and excluded from automatic Home suggestions until confirmed. No old tasks are assumed completed. Calendar events and work/pay-week behavior are retained.
- The original pre-v8 local record is retained in `command.pre-v8` as recovery data. Export backups remain the supported way to move data between devices; imports replace data after confirmation.
- No new personal balance, transcript, or health details are embedded in public source. Enter personal items on your own device.


## v7 — Work and pay week hours

Work scheduling now supports two seven-day groupings:

- **Work Week:** Friday through Thursday
- **Pay Week:** Sunday through Saturday

Both use the same saved shifts. Each period shows scheduled hours, planned break deductions, and adjusted hours. The weekly agenda displays daily totals and shift details, including days off. Shifts that run past midnight are assigned to their starting day, without a "next day" label.

Breaks default to:
- **Up to 6 hours:** 0 minutes
- **Over 6 hours through 8 hours:** 15 minutes
- **Over 8 hours:** 30 minutes

Individual shifts can switch to a **manual** break deduction in minutes (including zero), or back to **automatic**. Overrides are saved with events and included in JSON exports/imports. Only the Work calendar uses these hour summaries; School and Personal remain separate.

**Adjusted hours are estimates based on scheduled time and planned breaks, not verified payroll or actual clock punches.**


## v6 — Workweek-aware screenshot imports

- Proposed shifts are sorted by date and time, including after a corrected date.
- Importing overlapping full-image and cropped-image OCR passes no longer presents an unsupported, low-confidence shift outside the usual workweek (such as an invented Wednesday). An explicitly recognized Wednesday remains eligible for review.
- **Schedule → Work → Usual workdays → Edit** lets you change the default Friday–Tuesday workweek. The choice is saved locally and included in JSON backups. It helps interpret unclear screenshots but never creates shifts by itself.
- The original screenshot is still the source for scheduled hours; unknown hours remain blank.


## v5 — Work scheduling

- Proposed work shifts include an assignment: **Lead, Zones, RTC, Detail, Other**, or Not set. Zones can be color-coded (red, orange, yellow, green, blue, purple).
- Importer infers park and area from job text; normal IOA schedule cards display the area without repeating the park name. CityWalk and USF remain distinguishable.
- Date confidence is labeled **High / Medium / Low**, with a brief reason for estimates. These are heuristic labels, not calibrated probabilities. Imported rows remain editable before saving.
- The importer makes a second local OCR pass of the upper screenshot when it may contain a cut-off shift. If a preceding weekday is visible but its times are unreadable, it may propose an **unchecked, low-confidence** partial shift to complete manually; it does not fabricate times.
- Other schedule domains (School, Personal) remain separate and unaffected.

## v4 screenshot import

Screenshot import now opens a compact **proposed schedule** with one line per detected shift and an **Edit** button for each. The unprocessed OCR text is hidden in **Other import options**. Month headings and split day-number columns are supported; when OCR loses a date, the app can estimate a neighboring date and marks it for review. Time ranges crossing midnight show **next day**. Always review suggestions before saving.


Personal dashboard with separate work, school, and personal calendars; projects, tasks, and ideas.

## Command v5

- **Home:** concise overview of next work shift, next class, tasks, and projects. Work and school summaries remain separate.
- **Schedule:** dedicated tab with Work, School, Personal, and optional All filters. Day, week, and month calendars. No automatic mixing between domains.
- **Events:** create and edit timed or all-day events. Support for repeated weekly classes, weekdays, and an optional series end date. Editing a repeated event changes the series.
- **Import schedule:** paste extracted text from Photos/Live Text, or choose one or more screenshots and use local-browser OCR. Review and correct detected dates and times before saving. Detection is intentionally conservative. Some formats need manual adjustment.
- **Projects, Tasks, Ideas:** remain editable; Ideas is accessible in Projects.
- **JSON backup:** exports calendar events as well as projects, tasks, and ideas. Existing v1 backups can still be read but have no calendar events.

## Important privacy and data notes

Command stores tasks, projects, ideas and schedules in browser localStorage, with optional Google sign-in and manually initiated account backup/restore. The Money ledger is stored separately and offers its own export, verified cloud backup and opt-in account sync. The bell displays in-app Inbox items; it is not a push-notification service. Clearing site data may erase records not safely backed up. Export both the Command backup and Money JSON before significant changes. Main-data imports replace the existing tasks/projects/schedules after confirmation. Money imports have additional conflict checks and recovery safeguards.

The browser OCR uses **Tesseract.js v7** loaded from a CDN on demand and reads the image locally on the device. Language/worker assets are downloaded from external CDNs. The selected screenshots themselves are not uploaded to a Command server and are not stored after OCR. You can instead paste copied text to avoid using OCR. OCR may be slow and cannot reliably interpret every screenshot layout; always review imported events.

Only general starter information belongs in this public repository. Personal schedules, health information, and financial records should not be committed to git.

## Deployment

GitHub Pages is configured through `.github/workflows/pages.yml` to deploy when main changes.

App: https://downaironly.github.io/planner/

On iPhone, open in Safari and choose Share → Add to Home Screen. The app's standard pages work offline after an initial load; the screenshot text reader may need internet to fetch its OCR engine.

## Next

Improve schedule parsing for actual screenshots, exceptions to recurring events, Firebase Authentication and Firestore sync, and reviewed ChatGPT handoffs.
