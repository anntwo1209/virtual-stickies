# Virtual Stickies

A sticky-note ideas board for desktop and phone, inspired by IdeaBoardz.

## Design specification (from interview, 28 December 2026)
- Use: client workshops, team brainstorms and retros, training, personal idea collecting
- Sharing: live boards by link; no sign-in or nickname
- Layouts: custom (1 to 10 sections), Retro, SWOT, Start/Stop/Continue, 4Ls, Mad/Sad/Glad, Sailboat, What?/So What?/Now What?, After Action Review, SOAR, Impact–Effort Matrix, Circles of Control, Influence and Concern
- Features: voting, drag, group, recolour, PDF and Excel export
- Look: Purpose at Work brand
- Not included (question unanswered): lock board, owner moderation, vote limits, hide until reveal

## How it behaves
- Anyone with the link can add, move, group, recolour and vote.
- Only the browser that wrote a note can edit its words or delete it.
- People are asked, on the start page and in the note editor, to leave out personal or confidential details.
- Boards are kept until deleted from the database; there is no automatic clean-up yet.
- One vote per note per browser (a private window counts as another browser).

## Deploy on Vercel
Import this repository in Vercel. Framework preset: Other. There is no build command; the site is served as it is.
Live at https://stickies.purposeatwork.io. The first address, https://virtual-stickies.vercel.app, still works so that older board links open.

Shared boards are switched on: `config.js` points to the Supabase project "virtual-stickies" (Singapore).
To use a different project, run `supabase/schema.sql` on it once and update `config.js`. Never use a secret or service_role key.

## Install as an app
- Android and desktop Chrome or Edge: use "Install app" in the header.
- iPhone and iPad: Share, then "Add to Home Screen".

When you change any app file, raise the version in `sw.js`.
