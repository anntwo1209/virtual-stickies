# Virtual Stickies

A sticky-note ideas board for desktop and phone, inspired by IdeaBoardz.

## Design specification (from interview, 28 December 2026)
- Use: client workshops, team brainstorms and retros, training, personal idea collecting
- Sharing: live boards by link; no sign-in or nickname
- Layouts: custom (1 to 10 sections), Retro, SWOT, Start/Stop/Continue
- Features: voting, drag, group, recolour, PDF and Excel export
- Look: Purpose at Work brand
- Not included (question unanswered): lock board, owner moderation, vote limits, hide until reveal

## How it behaves
- Anyone with the link can add, move, group, recolour and vote.
- Only the browser that wrote a note can edit its words or delete it.
- One vote per note per browser (a private window counts as another browser).

## Deploy on Vercel
Import this repository in Vercel. Framework preset: Other. There is no build command; the site is served as it is.

Until `config.js` has Supabase details, the app runs in demo mode and boards stay in one browser.

## Switch on shared boards
1. Run `supabase/schema.sql` once on a Supabase project.
2. Put the project URL and publishable key in `config.js` and push. Never use the secret or service_role key.

## Install as an app
- Android and desktop Chrome or Edge: use "Install app" in the header.
- iPhone and iPad: Share, then "Add to Home Screen".

When you change any app file, raise the version in `sw.js`.
