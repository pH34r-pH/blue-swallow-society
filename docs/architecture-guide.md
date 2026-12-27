# Blue Swallow Society · Read the journal and trace a sighting

The public site shows selected field notes and bird sightings. A private
draft can stay in the owner's history without ever appearing in the journal.
Try the public layout and the code that chooses what readers see using only
local files and made-up records.

## Preview the public site

Use [Node.js 24](../.nvmrc) and a modern browser. From the repository root,
start the [static server](../local-server.js) on loopback. These exercises
need no package installation or sign-in.

```sh
node -e "require('./local-server.js').createLocalServer().listen(4280, '127.0.0.1')"
```

1. Open <http://127.0.0.1:4280/> and select **Explore the journal**. You
   should see the swallow illustration and “The journal is taking a moment.”
   The static server deliberately answers API requests with HTTP 501.
2. Choose **About**. The explanation of observation and publication dates
   works offline because this view uses no journal data.
3. Stop the server with Ctrl+C. If the port is busy, change it in both the
   command and the address. If you see “Loading the journal…” indefinitely,
   check that JavaScript is enabled and use the server URL.

When the journal API is available, **Archive** filters published notes by
title, summary, place and observation date. **Species** groups published
sightings. Selecting a species shows up to 50 recent observations.
An empty successful response on the home page reads “The notebook is open.”
That message has a different meaning from the local 501.

## See which fields survive

Run `node` from the root, then paste this into the Node prompt. It calls
the same [public projection function](../api/bird-journal/index.js) used by
the journal API. It only constructs objects in memory.

```js
const { projectPublicJournal } = require('./api/bird-journal')
const post = { id: 'test-note', title: 'A test note', publishedOn: '2026-01-02', published: true }
const draft = { ...post, id: 'draft', published: false }
const bird = { id: 'bird-a', speciesId: 'test-bird', commonName: 'Test bird',
  observedOn: '2026-01-01', count: 'X', published: true, privateNotes: 'sample' }
const page = projectPublicJournal({ version: 1, posts: [post, draft], sightings: [bird] })
console.log(page.posts.map(p => p.id), page.sightings[0].count, 'privateNotes' in page.sightings[0])
```

Look for `[ 'test-note' ] null false`. The unpublished draft drops out.
The presence-only sighting has a null count, which the
[journal view](../app/journal-view.mjs) renders as **Present**. Its private
notes field is absent. Set the first post's `published` flag to false in a
fresh run and the list of post IDs will be empty. Use `.exit` to leave Node.

If the module cannot be found, start Node beside `local-server.js`. If you
get `invalid_publication`, check the version and supply both arrays, even
when one is empty.

## How the paths stay separate

```mermaid
flowchart TD
    Public["Published file"] --> Project["Journal API"]
    Project -->|Public fields| Browser["Journal views"]
    Viewer["Viewer login"] --> Companion["Companion"]
    Owner["Owner review"] --> Preview["CSV preview"]
    Preview -->|Selection| Draft["Private drafts"]
    Draft -.->|Plan only| Plan["Proposed fields"]
```

- The [public page](../app/index.html) starts [the journal](../app/main.js).
  The browser requests published records from a same-origin function.
  That function reads a separate publication file. A failed read returns
  an unavailable response and never falls back to draft data. Review
  public prose and place labels for sensitive details before sharing.
- The [companion loader](../app/companion-loader.mjs) manages an independent
  viewer session and private assets. Ordinary journal navigation needs no
  companion data. The [boundary tests](../tests/journal-companion-boundary.test.mjs)
  exercise these paths with fixtures.
- The [owner review UI](../app/owner/birds.mjs) can preview a candidate CSV
  and explicitly select additions or changes. With storage configured,
  [draft import](../api/_lib/bird-draft-import.js) checks the reviewed file
  and snapshot again before saving. The [publication planner](../api/_lib/bird-publication-plan.js)
  can propose a sanitized selection. No automatic path copies those drafts
  into the journal.

The local preview and projection exercise cover the public layout and
selection rules. They leave authentication, storage, real export compatibility
and deployment untested. See the [current source map](current-source-map.md)
for the wider system and the [bird-history specification](../spec/features/bird-history/index.md)
for the import and review rules.
