# Setting up a game

Each game is one Google Sheet. The site (these pages) reads and writes that sheet through a
small script attached to it. Setting up a game means copying the template sheet and deploying its
script: about five minutes, once.

The template already has the rules, the tabs and the script in it:
**[Cybersea game template](https://docs.google.com/spreadsheets/d/1AmAkrjylcTcy5kSTqKIoY6fteysFN6FNFn1LP5lA2vk/edit?usp=sharing)**.
Access to it is restricted because it holds the rulebook text, so ask its owner to share it with
you. The rulebook text is never put in this repository.

## 1. Copy the template

1. Open the template and choose **File → Make a copy**. The script comes with the copy.
2. Name the copy. The spreadsheet's name is the game's name on the site.

## 2. Set the GM passphrase

1. In your copy, open **Extensions → Apps Script**.
2. Open **Project Settings** (the gear on the left).
3. Under **Script properties**, set `GM_KEY` to a passphrase for the GM. If `GM_KEY` is already
   there (copied from the template), change its value.

Players don't need a passphrase: the invite link is enough. If you'd rather they needed one too,
also add `CREW_KEY` with the players' passphrase.

## 3. Deploy it

1. Still in Apps Script, click **Deploy → New deployment**.
2. Next to "Select type", click the gear and choose **Web app**.
3. Set **Execute as: Me** and **Who has access: Anyone**. "Anyone" is needed for the site to
   reach it. The web app URL is long and unguessable; only people you give the invite link to
   can find the game.
4. Click **Deploy**, then **Authorize access** and pick your Google account.
   - Google will warn that it "hasn't verified this app". It's your own script, so click
     **Advanced → Go to (project name)** and **Allow**.
   - It asks for access to "the spreadsheet it's attached to" (only this one), to show menus
     and dialogs in it, and to "connect to an external service", which it uses to read the
     pictures in the Map tab (see [The Map tab](#the-map-tab)) and to fetch new versions of
     itself from GitHub.
   - It also asks to manage Apps Script projects and their deployments. That's only for
     **Cybersea → Update the script**, which updates this script and nothing else (see
     [Updating from the menu](#updating-from-the-menu)); without that setup it does nothing.
5. Copy the **Web app URL**. It ends in `/exec`.

## 4. Check it and open the game

1. Open `diag.html` on the site.
2. Paste the URL and the **GM** passphrase, and click **Run checks**.
3. Every line should be green. If one isn't, it says what to fix.
4. Click **Open this game**. You're signed in as the GM.

## 5. Invite the crew

- In the GM's **⋯** menu, click **Copy crew invite** and send it to the players. It has no
  passphrase in it. Anyone with it can open the crew pages, so share it only with your crew.
- **Copy GM link** carries the GM passphrase. Keep it to yourself; it's how you open the game on
  another device.
- Opening an invite link once remembers the game in that browser.

### Signing in as a character

Players click their character to sign in, either on the Crew page or from the button at the top
right (it shows **Sign in**, the character's name, or **GM**). Clicking the character again signs
out. Everyone sees who's signed in, and it stays that way until someone signs out.

Signing in is what lets you edit: your own character's sheet, plus the shared Ship and World
pages. Until then (and on other characters' sheets) pages are read-only. The GM can edit
everything. It's the honor system: the site keeps to these rules, but the sheet itself doesn't
check, and anyone can still read any sheet.

On the sheet, signing in sets a `signin | Signed in | yes` row on the character's tab. Clearing
that cell signs them out.

### In Notion

On a character's sheet, open its **⋯** menu and click **Copy Notion embed link**. Then paste the
link into a Notion `/embed` block. Notion embeds keep their own browser storage, so the link
carries the game (and the passphrase, if you copied it as the GM).

## Editing the sheet directly

You can edit any tab in Google Sheets as well; the site picks up changes within about 15
seconds, or at once with [live updates](#live-updates). The README tab explains the columns and symbols. Keep **Kind + Name** unique on each
tab: that pair is how the site finds a row.

The tabs the site edits also get a hidden **Version** column, which the script keeps up to date,
for edits made in Google Sheets too. If a page sends an edit made to an out-of-date copy of a
row (a player who was offline, say), the sheet keeps the newer row and the player is told their
edit wasn't saved. Leave that column alone. The one change the script can't notice is a whole
row being deleted, so a page that missed it could add the row back: to remove a row, clear its
cells instead.

### Live updates

Without them, every open page checks the sheet for changes every 15 seconds. With them, a page
reads the sheet once when it opens, then again only when something changes: the script pings a
Firebase Realtime Database after every change, and every open page of the game hears it at once.
A page skips the ping for a change it made itself. The ping holds only the time; the game itself
stays in the sheet. It's free (Firebase's Spark plan, no billing), and one database can serve
several games.

1. In the [Firebase console](https://console.firebase.google.com), open your project (the one
   from [Updating from the menu](#updating-from-the-menu) does), then **Build → Realtime
   Database → Create database**, any location, **Start in locked mode**.
2. On the database's **Rules** tab, paste this and click **Publish**. Anyone can read a game's
   pings if they know where it is, which only the game's own pages are told; nobody can list
   them or write, except the script.
   ```json
   {
     "rules": {
       ".read": false,
       ".write": false,
       "games": { "$topic": { ".read": true } }
     }
   }
   ```
3. Copy the database's URL from the top of its **Data** tab (like
   `https://your-project-default-rtdb.firebaseio.com`).
4. In the game's Apps Script **Project Settings → Script properties**, add `FIREBASE_URL` (the
   URL). There's no secret to copy: the script writes as the Google account it runs as (yours,
   the one that deployed it), which can write because the project is yours. Leave it off the
   template: copies couldn't write to your database anyway, so their pages would only go back to
   polling after their first change.
5. The script needs your permission to write to the database: pick **onOpen** in the editor's
   function list, click **Run** and allow it ("View and administer all your Firebase data" and
   "See your primary Google Account email address", which Firebase uses to check who's writing).
6. For edits made in Google Sheets: in Apps Script, open **Triggers** (the alarm clock) **→ Add
   Trigger**, choose the function **pushChange**, event source **From spreadsheet**, event type
   **On change**, and **Save** (allow it if asked). Without it, the site's own changes are still
   live, and changes made in Sheets show when a page next opens or comes back into view.

Make sure the script has `Push.gs` (**Cybersea → Update the script** brings it in). Pages pick up
live updates at their next read. To turn them off, delete `FIREBASE_URL`; the script notices
within two minutes. If the database turns a ping away (the permission isn't allowed yet, say),
pages go back to checking every 15 seconds for ten minutes, then try again; the script's
**Executions** log says why.

### Scratchpad and feedback

Each character sheet (and the Ship) has a **Scratchpad** at the top of its Notes tab, for anything
the sheet has no place for yet. It needs no edit mode: it saves as you type, in the browser first
and then to the sheet, as a `jot | Notes | …` row on that tab.

The round button at the bottom right of every page sends feedback about the site. It lands on the
**Feedback** tab (Date | Feedback), which the script makes the first time someone sends some.
Only the day and the text are kept, not who sent it. The site never shows that tab; read it in
Google Sheets.

### Table rolls

Rolls made on a sheet are shared with the whole table. The die button above the feedback button
opens the latest 50; a roll someone else makes while a page is open pops up beside it for a few
seconds, and the button counts the rolls not looked at yet. Each player can turn off **Share my
rolls with the table** in that panel (it's remembered per browser). A roll made by the GM, or by
someone signed in as another character, is marked with who rolled it.

On a sheet, the panel also takes a roll made with real dice: pick the stat, type each die, and
**Share**. It's shared whatever the switch says, and shows as "Vinegar · real dice". A player can
delete the rolls they made (click × twice); the GM can delete any.

Rolls land on the **Rolls** tab (When | Who | Roll | Dice | Mod | Total | By), which the script
makes on the first roll. When is in UTC. The site adds rows and deletes them one at a time; the script keeps the latest 500
and clears older ones, and an import leaves the tab alone. Delete rows (or the whole tab) in
Google Sheets to clear the feed. A game whose script is older than this says so in the panel
instead of sharing: update the script.

### The Session page

**Session** in the top bar is a desktop the whole table shares during play, made for screensharing:
it shows only what the GM has shared and has no link to the GM page. The link is lit while a
session is running.

- **Sessions.** The GM starts one on the GM page's **Session** tab (with a title), ends it, or
  ends the chapter. Each player then gets a prompt on the Session page to run Session Begins,
  Session Ends or Chapter's End on their sheet: it asks for any choices, one tap runs it, and
  **Undo** puts the sheet back. The GM's tab ticks off who has run it.
- **Folders.** Each session is a folder; the GM can make others ("Vega Station/NPCs"). The
  **Share** buttons on the GM page (secrets, notes, clocks), the World page (entries, NPCs), the Map (region maps), Rules, each crew card, and the ⋯ menu on a character's sheet or
  the ship (next to the Notion embed link) file something into a folder.
  A place needs no Share: marking it Shown or Static on the Map is what shares it. A secret or note goes on
  the World page under Revealed; a World entry shared during a session is marked new until it ends; a
  clock follows the GM's; an NPC's ticked parts (tags, harm, notes, faction) go on the crew's **World** page,
  where the crew keep their own notes on them. The GM types **Scene cards** on the Session page.
- **Windows.** The GM opens a share for everyone, moves, resizes and closes it; every Session
  page shows the same windows. Players can add notes to a folder and edit or delete their own; a
  note goes on the desktop only if the GM opens it. Deleting a World or NPC share
  asks whether to take it out of the folder only or everywhere.
- **Files and Map icons.** The desktop's **Files** and **Map** icons open those apps in windows
  of each viewer's own, which they can move, resize and close; nobody else's desktop follows.
- **The Map app.** The GM's **Map** icon puts the map on everyone's desktop: the same interactive
  map as the Map page, showing only what the crew see (even on the GM's screen). The places on it are the ones the GM
  has marked Shown or Static.
- **Rolls.** The session's rolls sit beside the desktop; when it ends, its folder keeps them.

It all lives in the **Session** and **NPCs** tabs, which the GM's first share makes (script
version 13). The crew can write only their notes and prompt ticks there.

## Theming the rules (Cybersea over Rapscallion)

The Rules tab keeps the book's rows as they are. Three more columns, after **Vis**, hold the
game's own wording, and the site uses them first:

- **Override name**: a new name. Moves keep the book's name, because character sheets remember
  moves by it; give a move new text instead.
- **Override text**: new text (a kit's items, …).
- **Override meta**: added to **Meta**, key by key. `hide` hides the row everywhere.

The Rules page shows the book's wording under each overridden row, as "Rapscallion original".
The columns are found by their headers, so add the three headers to an existing game's Rules tab
and update the script (below). A script older than version 4 ignores them.

## The Map tab

The **Map** page, open to everyone, shows the **Map** tab. Its columns (found by their headers):

| Region | Location | Level | Image | Text | GM notes | Shown | On | Where | Depth |
|---|---|---|---|---|---|---|---|---|---|
| Vega Server | | | *(picture)* | The server's sea. | | | | | |
| Vega Server | Hacker's Haven | | Hackers Haven | A city of scrap. | Who really runs it. | on | | 74.6 71.2 34.2 | 1 |
| | Hacker's Haven | Level 1 | *(picture)* | The docks. | | | | 43.5 22 77 6 | |
| | Hacker's Haven | Level 2 | *(picture)* | The market. | | | | 43.5 16.7 77 4.6 | |
| | Phreakerz | | | A hackers' den. | | on | Hacker's Haven / Level 1 | 59.2 45.1 13.3 7.1 | |
| Vega Server | DeepPort | | *(picture)* | A pool of links. | | static | | 42 67.7 26.5 | |
| Vega Server | The Gull | | | Our ship. | | on | | 50 60 6 | |

- A row with a **Region** and no **Location** is that region's own map. It always shows.
- A row with a **Location** and no **Level** is a place, listed under its region.
- A row with a **Location** and a **Level** is a floor or level of that place, in order. The page
  shows a tab for each level. A place with no level rows is a single picture (DeepPort above).
- **Image**: click the cell and use **Insert → Image → Insert image in cell**, type
  `=IMAGE("https://…")` for a picture that's already online, or type the name of a picture in
  the **Images** tab (below), like `Hackers Haven` above. To change a picture, replace the
  one in the cell. Pictures floating over the grid (**Insert image over cells**) belong to no
  row and aren't read.
  Keep this column's format **Automatic**, not plain text, or Sheets shows a formula as typed.
- **GM notes** are only sent to the GM.
- **Shown**: the GM chooses which places the crew see, with the **On the map** / **Hidden**
  button on each place (only the GM sees it), which writes `on` here; or type it. Every place
  starts hidden. The script never sends the crew a hidden place, its levels or its pictures.
  `static` (the **Static** button) shows the crew a flickering, greyed-out glimpse of the
  place's picture where it sits on the map, with no name or text.

**The map you can explore.** When a region's map has a picture, the places with a **Where** sit
on it, and clicking one opens its card. Places with no Where are cards under the map, as before.
Scroll the page as usual; pinch, ctrl-scroll or the **+** button zooms, and dragging pans.

- **Where** says where a row sits on its picture, in percent of that picture, measured from the
  top left:
  - `74.6 71.2 34.2`: the row's own picture, centered 74.6% across and 71.2% down, 34.2% as wide
    as the map (its height follows). Clicks only count on its painted pixels, so pictures with
    transparent backgrounds can overlap.
  - `all`: the row's picture is the same size as the map, transparent around the place
    (exported from your drawing program at the full canvas size). No numbers needed.
  - `59.2 45.1 13.3 7.1`: an area, with a center, width and height. Use it for things painted
    into the picture itself, like a shop on a floor plan.
  - `36,60 47,60 48,70 37,70`: an area of any shape, by its corners.
  On the site, the GM's **Arrange** button lets you drag places about, resize a picture by its
  corner, and drag on an empty spot to mark out a new place there. The site writes Where for you.
- **On** puts a place on another picture: blank is its region's map, `Hacker's Haven` is that
  place's own picture, and `Hacker's Haven / Level 1` is that level's. A place with levels or
  places on it gets **Go inside** on its card. The camera flies in, and the levels are buttons, a
  **Stack** of tilted floors, and, when a level row has a Where, its band on the picture (the
  side view of a ship, say) that goes to that level when clicked.
- **Depth** (0 to 5) makes a place float: it bobs gently and drifts against the pointer and the
  camera, more the higher it is.
- **The ship**: a place called `Ship`, or by the Ship tab's name, is a round marker with the
  ship's picture (unless the row has its own). Move it and it glides there on every screen.

The GM can also add, change and remove regions' maps, places and levels on the Map page: the pencil
on each one, **+ Place**, **+ Region map**, and **+ Level** on a place. A picture is picked from the
Images tab or uploaded there from the computer (big ones are scaled down). Renaming a place
renames its levels too, and deleting it deletes them. A place added this way starts hidden.

The **World** tab can have an **Image** column too, after Notes: a picture for each entry, added
the same way. Players edit World entries on the site, but pictures are added in the spreadsheet.

### The Images tab

An **Images** tab keeps every picture once, so you never upload one twice:

| Name | Image |
|---|---|
| Hackers Haven | *(picture)* |
| Vega Server | *(picture)* |

Put each picture in its **Image** cell (**Insert → Image → Insert image in cell**, or
`=IMAGE("https://…")`), then type its **Name** into any Map or World Image cell to show it there.
Names ignore capitals and spaces at the ends; the first row with a name wins. Pictures the GM
uploads on the Map page land here too.

The site never reads the Images tab itself. The crew get a picture from it only while a place
they can see, a region's map, or a World entry names it. **Import an xlsx…** never replaces
or removes the Images tab (an .xlsx can't carry its pictures); a file's Images tab is only brought
in when this sheet doesn't have one yet.

### Character pictures

Each character (and the ship) can have a picture beside their name. A player adds it on their
sheet in edit mode (the **+ Picture** box by the name); it's scaled down, added to the Images tab
under the character's name, and named in the **Image** cell of the tab's `info | Name` row. The
site adds that **Image** column (after Notes) the first time. To set one in the spreadsheet, give
the tab an **Image** column and put a picture, an `=IMAGE("https://…")` formula or an Images
tab name in the `info | Name` row. A crew member's picture (on the ship's crew tab) is the
**Image** cell of their `crew` row on the Ship tab, set the same way.

The Map tab and pictures need script version 5; the Images tab and editing the map on the site,
version 8; character pictures, version 10; crew members' pictures, version 11; On, Where, Depth and
static places, version 12. Run **setUpChecks** after adding the three headers, so Shown takes `static`.
Deploying it asks you to authorize again, for "connect to an external service": that's how the
script reads a picture out of its cell.

`tools/xlsx/build.py --theme theme.json` lays a theme's rows over the book when building the
template, or, without `--rules`, makes a workbook of just the theme's rows to paste into an
existing game. A theme's change to a book row this workbook doesn't have (a kit's Override text, say)
goes in an `_Overrides` tab, to copy into that row by hand.

## Bringing in a fresh xlsx

The spreadsheet has a **Cybersea** menu (it appears a few seconds after the sheet opens). Its
**Import an xlsx…** picks an `.xlsx` file from your computer, such as a freshly built
workbook, and lists its tabs, all ticked, and this sheet's tabs the file doesn't have, unticked.

- Each ticked tab from the file updates this sheet's tab of the same name, in the same place,
  or is added at the end. Tabs you leave unticked stay as they are.
- With **Keep this sheet's changes** ticked (the default), a tab this sheet already has is merged
  with the file's rather than replaced. Rows are matched by Kind + Name (Kind + Group + Name on
  Rules and System, Region + Location + Level on Map), and each is compared with what the last
  import brought in. Its **Import** first only lists what will change, row by row (your own edits
  it keeps included), and **Import these changes** does it:
  - A row you added here stays, after the row it followed. A row you removed here stays removed.
    A cell you edited here keeps your edit.
  - What only the file changed comes in: new rows, updated cells, and rows the file no longer has.
  - Where both changed the same cell, or one side removed a row the other changed, the dialog
    lists each one with both versions. Pick **Keep this sheet's** (the default) or **Use the
    file's**, then **Import with these choices**. Nothing changes until then.
  - The first time, there's no earlier import to compare with, so every cell that differs (and
    isn't blank here) is listed.
  - Columns this sheet has and the file doesn't (the hidden Version column, say) stay, and so do
    pictures placed in the cells of rows it keeps.
- Untick it to replace each ticked tab whole, as the file has it. Everything on a replaced tab goes,
  including pictures placed in cells. **File → Version history** brings the old tabs back if you
  need them. Keep pictures in the **Images** tab, which is never touched, and name them from Map
  and World.
- README and tabs starting with `_` are always replaced whole: they have no Kind and Name.
- Ticking one of this sheet's own tabs removes it. If you bring in every tab and remove the rest,
  the tabs end up in the file's order.
- The spreadsheet, its script, the GM passphrase and the deployment stay as they are, so the
  site's URL and everyone's invite links keep working.
- The sheet must end up with a **Rules** tab; otherwise nothing changes.
- It keeps the file's values and formulas, plain-text, bold, fill and wrap formatting, column
  widths, hidden tabs and columns, frozen rows and columns, and drop-down (list) data
  validation. A protected sheet is protected for everyone but the spreadsheet's owner, except
  Excel's "allow edit" ranges. Anything else (merged cells, other kinds of validation) is left
  out, and the dialog lists it.
- If the site saves a change to a tab while it's being merged, the import stops without changing
  anything; run it again.
- The first time you use it, Google asks you to authorize the script.

What each import brought in is kept in a hidden **_Import** tab, which the next import compares
against. Leave it alone; deleting it only means the next import lists every difference.

### Schema versions and migrations

A workbook says which version of the layout (schema) it uses: `tools/xlsx/build.py` writes it as
the file's "Cybersea schema" property, and **_Import** remembers each tab's. When the layout
changes (a tab or row kind renamed, say), `MIGRATIONS` in `Import.gs` gets a step that upgrades
older tabs, and `SCHEMA` in `build.py` goes up by one. An import brings the file's tabs, this
sheet's tabs and what **_Import** remembers up to date before merging, so rows you changed here
still meet their counterparts in the newer file. A file newer than the sheet's script is turned
down: update the script first.

The script reads the file itself, so it needs no access to anything but this spreadsheet. The new
tabs get the checks **setUpChecks** makes (see below) as they come in.

## The game's mechanics

The site knows no stat, track or move names and no numbers of its own. The **System** tab holds
them, as `Kind | Group | Name | Text | Meta` rows of these kinds (Group is a playbook type, as in a
playbook's `type=`: a character type such as `pirate`, `ship`, or `npc`). Everyone can read it;
it's edited only in the spreadsheet.

- `stat`: a stat, in sheet order (Blood, Vinegar, …). An oddity's or ship kit's `traits=` follows that order.
- `track`: a track new sheets start with. Meta: `role=` (what the site does with it: `harm`,
  `luck`, `vice`, `xp`, `treasure`, `hoard`), `size=` (pips: `6`, `Steadfast+3`, `level+6`; a
  playbook's `harm=8` overrides it), `start=` (marks it starts with, e.g. `Spitfire`), `refill=`
  (Session Begins marks it back up to this).
- `section`: a card new sheets start with. Meta: `role=`, `tab=` (sheet, notes, kit or crew),
  `fill=` (vices, oddity, kit, specials, questions, lastwords: copied from the playbook). Its Text
  is the card's starting note; `{Fortune+5}` in it is worked out. The `role=kit` and `role=cargo`
  cards list the sheet's `item` and `cargo` rows (`item | Name | how many | Notes`;
  leave how many blank for things that aren't counted); a new sheet's kit becomes `item` rows. An
  item's Notes can start with a `Tags: loud, 2-harm` line, then a blank line and its notes. Their
  section's `tags=` (e.g. `tags=item,weapon,range,armor`) names the Rules tab's tag groups its items'
  tags are picked from and explained by; without it, every tag group. Tags not in those groups are
  kept as plain text. The bonds section's `size=` is
  the pips per bond and `full=xp:1` what filling one gives. The `role=crew` card is the ship
  page's crew tab (see [The ship's crew](#the-ships-crew)).
- `choice`: an option. Group `chapter-end` (`pick` for the two picks; `gain=xp:1`, `heal=harm:2`,
  `refresh=bonds`), `begin-downtime` (`slots=2`), `npc` (NPC sizes: `size=` harm), `clock` (`size=`).

Rules rows say what they do in their own Meta, instead of the site reading their wording:

- Moves, vices and oddities: `roll=Vinegar` (or `2d6`, `1d6`, `"+bonds spent"` for a number the
  player says), `per="-1 per scar"`, `adj` (a free modifier), `session=start` / `end` /
  `start,end` (a move with `roll=` gets its roll when the first listed time comes round, e.g. at
  the start for `start,end`; ticking it in the dialog opens the roll and logs its total), `gain=luck:1` (or `xp:1`, or `luck:unrest` for what the unrest track has marked),
  `spend=luck:1` (or `luck:x`).
- The log's actions: `action=session-begin`, `session-end`, `chapter-end`, `begin-downtime`,
  `leave-downtime` or `level-up`, with `label="Session Begins"`, on the procedure (and downtime
  move) rows whose text the action shows. Chapter's End takes `picks=2`.
- House rules: `floor=luck:1`. The trait advance: `cap=3` (traits stop at +3).

### The ship's crew

The Ship tab's `crew` rows are its crew members, one row each, and the ship page shows a
little sheet for each on its crew tab:

| Kind | Name | Value | Notes |
|---|---|---|---|
| crew | Bo Brine | ○○ | Type: Deckhand<br>Serves: Testa<br>Tags: 1-harm, good at knots, jumpy<br><br>Found asleep in the hold. |

- **Value**: their harm pips.
- **Notes**: `Type:` (a kind of crew member), `Serves:` (the tab name of the character whose
  they are), `Tags:` (comma-separated), each line left out when blank; anything after a blank
  line is notes.

The crew section's System row says the rest, e.g.
`section | ship | Crew | ({Fortune+5} crew space) | role=crew tab=crew type=npc table=Hands serves="Hand of"`:

- `type=`: the playbook type crew members are: its `track` rows (`role=harm`) and its `tag` rows
  (the Rules tab's `tag | npc | …`), which explain each tag on the sheet. "Good at [something]"
  explains "good at knots"; "Armor-x" explains "armor-2".
- `table=`: the Rules `table` group whose rows are the kinds of crew member, each with `tags=` and
  its track sizes (`harm=2`). Its Text lists sample members, "Name, what they look like; …": a
  new crew member of that kind takes the first name not on the crew yet.
- `serves=`: what to call whose they are ("Hand of Testa").

A character's bond links to who it names: a character (by tab name or full name), the ship ("Ship"
or its name) or a crew member ("Bo" finds Bo Brine when no one else is called Bo). To link
it to someone else, put their name in the bond row's Notes (`-` links it to no one), or pick them
in edit mode. A crew member's sheet shows the bonds the characters have with them.

`tools/xlsx/mechanics.py` adds a game's System tab and Rules Meta to a workbook. The System tab
needs script version 6.

## Guarding the sheet

Run **setUpChecks** once per game: in the Apps Script editor, pick it in the function list next
to **Run** and click **Run**. Run it again after adding tabs by hand; tabs the site makes, and tabs
replaced from an xlsx, get the checks themselves. It:

- protects the Rules, System and README tabs with a warning, so editing them takes a deliberate click;
- limits the Kind column on Rules and System, and Rules' Vis column, to what the site knows;
- on character and Ship tabs, suggests the site's kinds and refuses a stat that isn't a number
  or a track or bond that isn't pip symbols;
- warns before anyone edits the hidden Version column.

The site itself never edits the Rules or System tab, and the script isn't held back by any of this.

## Updating the script later

Once the game is set up for it, **Cybersea → Update the script** in the sheet does all of this
for you (see [Updating from the menu](#updating-from-the-menu)). Otherwise, when a file in
[`apps-script/`](apps-script/) changes in this repository:
1. Paste the new version over the file of the same name in the game's Apps Script editor and
   save (**+ → Script** adds a missing `.gs` file, such as `Import.gs`). To see
   `appsscript.json`, turn on **Project Settings → Show "appsscript.json" manifest file in
   editor**.
2. Open **Deploy → Manage deployments**, click the pencil, set **Version: New version**, and
   click **Deploy**.
3. If `appsscript.json` changed, Google doesn't ask for the new permissions when you deploy, and
   the site can't reach the sheet until you approve them: pick **onOpen** in the editor's
   function list, click **Run** and allow it.

Editing the deployment keeps the same URL. Creating a *new* deployment gives a new URL, and
everyone would need a new invite link.

The site keeps working with an older script, without what came later; `diag.html` says when
there's a newer one.

Whoever owns the template should paste the new files into the template's script too, so new
games start with the current version.

### Updating from the menu

**Cybersea → Update the script** fetches the latest files in `apps-script/` from GitHub, puts
them in the script (keeping any files of your own), saves a new version and points the web app's
deployment at it. The URL and invite links stay the same. If the new version needs new
permissions, it saves the code, asks you to pick **Update the script** again, and deploys once
you've allowed them.

It uses the Apps Script API, which Google won't turn on for the hidden project every script
starts with, so the script needs a Google Cloud project of your own first. It's free and needs no
billing. You do this once per game (and once for the template, if you want to update it from
the menu too). A copy of the sheet starts on a hidden project again, so other GMs' games aren't
affected until they do it too.

1. Go to [console.cloud.google.com](https://console.cloud.google.com), create a project (any
   name), and note its **project number** on its dashboard. A Firebase project is a Google Cloud
   project too, so you can use one of those.
2. In that project, open **APIs & Services → Library**, find **Apps Script API** and click
   **Enable**.
3. Open **Google Auth Platform** (the OAuth consent screen) and click **Get started**: any app
   name, your email, audience **External**. Then, under **Audience**, click **Publish app** so
   it's **In production**. Left in testing, Google makes you approve the script again every 7
   days. You don't need to submit it for verification: you're its only user.
4. Turn on **Google Apps Script API** in your own settings at
   [script.google.com/home/usersettings](https://script.google.com/home/usersettings).
5. In the game's Apps Script editor, open **Project Settings → Google Cloud Platform (GCP)
   Project → Change project**, paste the project number and click **Set project**. A script
   can't go back to its hidden project after this, only move to another of yours.
6. If the script doesn't have `Update.gs` yet, update it by hand one last time (above).
7. Reload the sheet and pick **Cybersea → Update the script**. Allow what it asks for (Google
   warns that it "hasn't verified this app": click **Advanced → Go to (app name)**).

To update from somewhere other than this repository's `main` (a fork, say), set the script
property `UPDATE_FROM` to `owner/repo` or `owner/repo@branch`. `apps-script/files.txt` lists the
files it brings in.

### Deploying from GitHub

The repository's owner can skip the menu for their own games: a GitHub Actions workflow
(`.github/workflows/deploy-script.yml`) deploys `apps-script/` whenever it changes.

- A push to `main` deploys to the **production** game, then to **staging**, so staging follows
  `main` again after a merge.
- A push to any other branch deploys to **staging**, so the staging game runs that branch
  without touching `UPDATE_FROM`. Two branches pushed close together take turns; the last push
  wins.
- **Actions → Deploy the script → Run workflow** deploys any branch to either game (production
  only from `main`), for instance to put staging back on `main`.

It works like the menu: it keeps files of your own, saves a version and updates the existing web
app deployment, so the URL and invite links stay the same. If `appsscript.json` asks for new
permissions, it saves the code but doesn't deploy it, and the run fails saying so. Open the
game's Apps Script editor, pick **onOpen** in the function list, click **Run** and allow what it
asks, then use **Run workflow** with **New permissions are allowed** ticked.

The menu keeps working alongside it, for other GMs' games and as a fallback.

#### Setting it up (once)

This needs the game set up for [Updating from the menu](#updating-from-the-menu) first (a Google
Cloud project of your own with the Apps Script API on, published **In production**). Everything
is done in a browser, signed in to the Google account that owns the games' scripts.

1. **Make an OAuth client.** In [console.cloud.google.com](https://console.cloud.google.com),
   in that project, open **Google Auth Platform → Clients → Create client**. Pick **Web
   application**, add `https://developers.google.com/oauthplayground` under **Authorized
   redirect URIs**, and click **Create**. Copy the **Client ID** and **Client secret**.
2. **Get a refresh token.** Open the
   [OAuth 2.0 Playground](https://developers.google.com/oauthplayground). Click the gear, tick
   **Use your own OAuth credentials** and paste the client ID and secret. In **Step 1**, type
   `https://www.googleapis.com/auth/script.projects https://www.googleapis.com/auth/script.deployments`
   into the box at the bottom, click **Authorize APIs** and allow it (Google warns that it
   "hasn't verified this app": click **Advanced → Go to (app name)**). In **Step 2**, click
   **Exchange authorization code for tokens** and copy the **Refresh token**.
3. **Find the script ids.** In each game's Apps Script editor, open **Project Settings** and
   copy the **Script ID** under **IDs**: one for the real game, one for staging.
4. **Add the secrets on GitHub.** In the repository's **Settings → Secrets and variables →
   Actions**, add three repository secrets: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and
   `GOOGLE_REFRESH_TOKEN`.
5. **Add the two games.** In **Settings → Environments**, click **New environment**:
   - `production`: under **Deployment branches and tags**, pick **Selected branches and tags**
     and add `main`. Add an environment secret `SCRIPT_ID` with the real game's script id.
   - `staging`: add an environment secret `SCRIPT_ID` with the staging game's script id.
6. Check it from **Actions → Deploy the script → Run workflow** (target `staging`). The run
   says which version it deployed, or that the script was already up to date.

Notes:

- The ids and tokens live only in GitHub's secrets, which GitHub hides in the logs. Never put
  them in the repository: it's public.
- A run without a `SCRIPT_ID` for its environment deploys nothing and passes, so a fork, or a
  setup without a staging game, stays green.
- The refresh token can edit every Apps Script project its account owns, and anyone who can push
  a branch here could make a workflow print it. Keep push access to people you trust. To revoke
  it, remove the app at [myaccount.google.com/permissions](https://myaccount.google.com/permissions)
  and make a new one.
- The token stops working if it's revoked, if the Google Cloud app goes back to testing, or if
  it's unused for six months. The run then says `invalid_grant`: repeat step 2 and update
  `GOOGLE_REFRESH_TOKEN`.

## Handing the game to someone else (e.g. the GM)

1. They open the Google Sheet and choose **File → Make a copy**. The script is copied with it.
2. In their copy, they do steps 2 (GM passphrase) and 3 (deploy) again.
3. They send everyone new invite links. The old URL keeps working until the old owner deletes
   the deployment or the sheet.

## A staging game

Once the crew play on the real sheet, try changes on a second game instead: a staging copy of
the real sheet, with its own script and deployment, that you keep. It keeps its URL, so its
invite link keeps working across tries, and nothing done to it reaches the real game.

### Setting it up (once)

1. In the real game's sheet, choose **File → Make a copy** and name it so nobody mistakes it,
   like `Cybersea (staging)`. The copy brings the script and its script properties
   (`GM_KEY`, `FIREBASE_URL`, …), but not its triggers, its deployment or its Google Cloud
   project.
2. In the copy's Apps Script editor, open **Project Settings → Google Cloud Platform (GCP)
   Project → Change project** and set the real game's project number (the one from
   [Updating from the menu](#updating-from-the-menu)). Do this before deploying: a fresh copy
   on its hidden project can fail to deploy with "The OAuth client is not fully created yet".
3. Under **Script properties**, give `GM_KEY` a passphrase of its own, so the real GM link
   never opens staging. Leave `FIREBASE_URL` as it is: the copy pings its own path in the same
   database (the path comes from the spreadsheet's id), so the two games never hear each
   other.
4. Deploy it as in [3. Deploy it](#3-deploy-it), and allow what it asks.
5. Add the **pushChange** trigger as in step 6 of [Live updates](#live-updates); triggers
   aren't copied.
6. Check it in `diag.html` with the new URL and the staging passphrase, then click **Open this
   game** and copy the GM link and the crew invite somewhere private.

### Trying a branch on it

- **Script changes** (`apps-script/`): with [Deploying from GitHub](#deploying-from-github) set
  up, each push to the branch deploys it to staging, and merging it deploys `main` to the real
  game and puts staging back on `main`. Without it, set `UPDATE_FROM` in the staging script's
  properties to `mayasaxena-dev/cybersea@your-branch` and pick **Cybersea → Update the script**
  in the staging sheet after each push. When the branch is merged, set `UPDATE_FROM` back to
  `mayasaxena-dev/cybersea@main` (or delete it), update the staging script once more, then
  update the real game's script from its menu.
- **Site changes**: open the branch's preview (see [Branch previews](#branch-previews)) with the
  staging invite's address swapped for the preview's: keep everything from `#join=` on. Or check
  out the branch, run `npm run dev`, and use `http://localhost:8080/` the same way. Invite links
  work on any copy of the site, because the game is in the part after `#`. Each preview keeps
  its own list of games (browsers keep it per address), so the real game isn't on it unless you
  open its invite there too. Don't: a branch's site writes to whatever game it has open.
- The hosted site keeps running `main`, so the crew never see a branch. It can open the staging
  game too, which shows how `main` behaves with the branch's script.

### Branch previews

Cloudflare Workers can host every branch at its own address, so a branch can be tried from any
browser or phone without checking it out. The site needs no build: `wrangler.jsonc` tells
Cloudflare to serve the repository's files as they are, and `.assetsignore` leaves out
everything that isn't the site (the script, tests, tools and docs). The rest is set up in
Cloudflare's dashboard (once):

1. Sign in to [Cloudflare](https://dash.cloudflare.com/sign-up) (the free plan is enough).
2. Go to **Workers & Pages → Create application → Import a repository**, connect GitHub, and
   give Cloudflare's app access to this repository. Installing the app needs admin access to
   the repository's owner on GitHub.
3. Pick the repository. Keep the project name `cybersea` (it has to match the `name` in
   `wrangler.jsonc`), leave **Build command** empty, keep the deploy command
   `npx wrangler deploy`, and deploy.
4. In the new Worker, open **Settings → Build → Branch control**: check that the production
   branch is `main` and **Enable Preview Builds** is ticked.

After that, each push to a branch uploads a preview, and each pull request gets a comment with
its links. The branch link, `https://<branch>-cybersea.<subdomain>.workers.dev/`, stays the same
across pushes, so a staging invite opened there once keeps working (`<subdomain>` is the
account's workers.dev name, shown under **Workers & Pages**). `main` lands on
`https://cybersea.<subdomain>.workers.dev/`; the crew can keep using the usual site.

Notes:

- Previews show only the site. A branch's script changes reach staging as above, so a preview
  opened on the staging invite runs the branch's site against the branch's script.
- Preview addresses are public, like the repository: they hold no game. The game comes from
  the invite, so share staging invites only with whoever is testing.
- Cloudflare drops `.html` from page addresses (`/sheet.html` opens as `/sheet`). The site
  works either way.
- A file added to the repository root that isn't part of the site should go in
  `.assetsignore` too, or the previews serve it.

### Bringing the real game's data in again

The staging copy drifts from the real game as the crew play. To catch it up:

1. In the real sheet, choose **File → Download → Microsoft Excel (.xlsx)**. The file holds the
   whole game, rules and private notes included: keep it out of this repository (`.gitignore`
   already skips `.xlsx` files) and delete it when done.
2. In the staging sheet, pick **Cybersea → Import an xlsx…**, choose the file, tick every tab
   (tick staging's own tabs the file doesn't have to remove them), untick **Keep this sheet's
   changes**, and import. Each tab is replaced with the real one; the script, the passphrase,
   the deployment and the invite links stay.
3. The Images tab is never replaced by an import, and an .xlsx can't carry pictures placed in
   cells. To bring the real pictures over, right-click the real sheet's **Images** tab →
   **Copy to → Existing spreadsheet**, pick the staging sheet, then in staging delete its old
   **Images** tab and rename **Copy of Images** to **Images**. Pictures placed in Map or World
   cells (instead of named from the Images tab) don't come through. Open the staging Map page
   to check the pictures show.

## Running the site locally (developers)

```
node tools/dev-server.mjs            # site on :8080, a test game on :8081
npm test                             # unit tests
npm run lint                         # eslint, if installed (no packages needed)
npm run test:py                      # workbook tool tests (needs openpyxl)
npm run e2e                          # browser tests (Playwright + Chromium)
```

`git config core.hooksPath .githooks` turns on a pre-push hook that runs eslint (when installed), the unit tests, the
workbook tool tests and, when `RAPSCALLION_TXT` points at the rulebook text, the book text check.
The repository has no CI, so this is what stands in for it; run `npm run e2e` yourself before
pushing a change to the site.

The dev server runs the real `Code.gs` against an in-memory sheet with made-up rules. Nothing in
this repository contains rulebook text: `tools/check-booktext.mjs` checks for it, and runs as a
pre-commit hook where the rulebook text file is available. The template sheet was first built
from `tools/xlsx/build.py`, which needs the private `rules.json`.
