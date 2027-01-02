# Dustline Rally

## Play

```sh
git clone git@github.com:gataky/dustline-rally.git
cd dustline-rally
```

Open `index.html` in a browser. There is nothing to install or build. (Only the automatic tests need a package.)

On a phone, a thumb anywhere near a button is enough: one lower side of the screen steers, the other has the pedals, and you can slide from the brake to the handbrake without lifting. **Settings** has bigger buttons, steering with the right thumb, and a **thumb slider** that turns a little or a lot instead of two arrows.

## Seasons

Finish all seven rallies and the game can generate the next season: 21 new stages, with faster rivals up to season 5 and longer, twistier stages for a while after that. Cars and credits carry over. Every season stays in the game: open **Rallies > All seasons** to drive old ones again with their times and ghosts, or to delete one. Season 1 cannot be deleted, and the others keep their numbers.

Each rival is best on one surface, and some crash out of a rally now and then. **The rivals** on the Rallies screen describes them. In every rally one of them has a **grudge match** with you: beat that driver over the three stages for 500 credits. A season you had already driven in before this was added keeps its old rival times, so finished results do not change.

**Rivals** on the Rallies screen sets how fast the other drivers are: Easy, Normal or Hard, for each season. Medal times stay the same.

Season 1 is the stages in `src/21_scripts.js`. Later seasons are saved in the browser with the rest of the player's progress.

## Rally mode

On a country's screen, **Rally mode** runs its three stages in a row with one try at each. Hits damage the engine, steering or tyres, and the damage stays until you repair it between stages. The more damage, the less power, steering or grip; over 60%, the engine also cuts out now and then. A damaged car can always finish. Leaving a stage or closing the game in one adds 30 seconds. Stage times set here count as normal times too.

- **Forecast**: rain, snow, fog or a sandstorm can arrive, or rain can stop, in the middle of a stage, and daylight can fade. A forecast of 80% really means four times out of five. The road takes a while to get wet, and longer to dry.
- **Tyres**: hard, gravel, wet or snow. You have two sets for the three stages, and they wear. The wrong kind costs roughly 3 to 20% in time. Damage to the tyres stays with the set.
- **Road order**: the first stage's order is drawn, then the leader goes first. Early cars sweep loose stones and powder; late ones find ruts in mud. On tarmac it makes no difference.

The rivals drive in the same weather, choose tyres from the same forecast, and can drop out.

## Driving school

**School** on the title screen has six short lessons: brakes, hairpins, pace notes, crests, ice, and a test. They are always driven in the Pikku, and each pays 250 credits the first time you pass.

## Upgrades and goals

Each car you own can take three levels of engine, suspension and tyres in the **Garage**. Together they are worth about 4% on a stage. **Goals** lists 24 things to do, each paid once, and your totals so far.

## Daily stage, workshop and codes

- **Daily stage**: one new stage a day, picked by the date, so everyone with the same version of the game gets the same one. Medals pay prize money once.
- **My tracks > Make new tracks**: choose a country, length, twists, jumps, hairpins and sky, then drive or keep any of six tracks. These pay no prize money.
- **Share** copies a message with a code such as `TRVZY-1RFNQ-KYZWZ`. Paste the code, or the whole message, under **My tracks** to get the same track. A season from 2 on has a code too, which opens it as your next season.

- **My tracks > Build a track** opens the track editor: add bends, straights and features such as crests and bridges one at a time. Before you drive, the robot tries the road. It sets the medal times, or says where it went wrong. Tracks you keep can be shared, and opened in the editor again. Their codes start with E and are longer, because they hold every piece.

A code starting with T or S holds what was asked for and the seed, not the road. Changing `LOOK`, `LENGTHS`, `makeScript` or `tryScript` in `src/24_gen.js` makes older codes stop working, with a message that says so, and changes the daily stages. Tracks and seasons people already have are not affected.

## Replays, friends' ghosts and progress files

A stage you have driven shows a play button, which replays your best run, and a send button, which shares that run as a small file. A friend opens the file under **My tracks > Open a file** and races your ghost. A track from the workshop comes along with the ghost. A season's ghost needs the same season (send its code first), and a daily stage's ghost only works on the same day.

**Settings > Progress file** saves everything to a file, and opens one on another device. Opening one replaces the progress there, after asking.

## Develop

Edit a file in `src/`, then refresh to see the change.

## Test without playing everything

Press **Dev** on the title or pause screen, or the `` ` `` key. The panel can finish a stage, a rally or a whole season, make the next season, let the robot drive, make the weather change in rally mode, and add credits and cars. Your real progress is put aside before the first change, and **Restore** brings it back.

The panel is always there when running from `src/`. On the built page, add `#dev` to the address.

## Automatic tests

```sh
npm install          # once: Playwright, which controls the browsers
npm run test:setup   # once: downloads Chromium and WebKit for it
npm test             # about three minutes
```

The tests in `test/` open the game in a real browser, press its buttons and let the robot drive. `node --test test/garage.test.mjs` runs one file. A failed test leaves pictures of the screen in `test/failed/`.

Two kinds of change are meant to fail until you confirm them:

- **Track generator**: old share codes would lead to other roads. To accept that, run `UPDATE_ROADS=1 npm test`.
- **Handling**: medal times would no longer fit. Run `node tools/gen.js --retime all`, then `UPDATE_ROADS=1 npm test`, and copy the lesson times the school test asks for into `src/71_school.js`, because the robot driver also decides which roads are good enough.

## Build

`node build.mjs` joins everything into one shareable page, `dist/dustline-rally.html`, and makes the website in `dist/site`. It needs Node.js but no packages. `dist/` is generated, so it is not in git.

## Make new tracks

```sh
node tools/gen.js --country fi                       # six Finnish tracks to compare
open dist/tracks.html                                # their maps
node tools/gen.js --country fi --seed 12 --save fi1  # put track 12 in the game as fi1
```

Saving replaces that stage in `src/21_scripts.js` and its reference time in `src/23_pars.js`. `--length`, `--twisty`, `--jumps` and `--hairpins` shape the track; `--help` lists everything. After editing a stage by hand, `node tools/gen.js --retime fi1` updates its reference time.

## Make tracks by hand

`node tools/gen.js --help` shows how to generate tracks, compare their maps and put one in season 1. It uses the same generator as the game.

## Publish it, and install it on a phone

Every push to `main` runs the tests and, if they all pass, publishes the game at <https://gataky.github.io/dustline-rally/>, through `.github/workflows/pages.yml`. If one fails, the live game stays as it is; the run under **Actions** on GitHub shows which, with pictures. This needs **Settings > Pages > Source: GitHub Actions** set once in the repository.

Open that address on a phone and tap **Install the game** on the title screen, or:

- **Android (Chrome)**: menu > **Add to Home screen** or **Install app**
- **iPhone (Safari)**: **Share** > **Add to Home Screen**

After that it opens full screen and works without a connection. When a new version is out, it downloads in the background and **Update ready** shows on the title screen. Settings shows the version: share codes and daily stages match between players on the same one.

To try the site on your own computer, run `node build.mjs`, then `python3 -m http.server -d dist/site 8000`, and open <http://localhost:8000>.

## Where things are

| To change | Edit |
| --- | --- |
| Car stats, shapes and paint | `src/11_cars.js` |
| Trees, buildings, animals | `src/13_models.js` |
| Surface grip, track script commands | `src/20_tracks.js` |
| Stage layouts | `src/21_scripts.js` |
| Countries, colours, weather, stage names | `src/22_countries.js` |
| Reference times for medals and rivals | `src/23_pars.js` |
| How tracks are generated | `src/24_gen.js` |
| Handling and collisions | `src/40_sim.js` |
| Upgrades and damage | `src/42_garage.js` |
| Camera, lighting, drawing | `src/50_render.js` |
| Sound | `src/60_audio.js` |
| Co-driver voice recording | `src/61_voice.js` |
| New seasons: difficulty, stage names, weather | `src/64_seasons.js` |
| Tyres, weather that changes, road order | `src/43_conditions.js` |
| Rivals' strengths, crashes, grudge matches | `src/63_rivals.js` |
| Driving school: lessons, targets, tips | `src/71_school.js` |
| Track editor: pieces, checks, codes | `src/67_editor.js`, screen in `src/74_editor_ui.js` |
| Goals | `src/67_goals.js` |
| Rally mode: prizes, repairs, added time | `src/68_rally.js` |
| Ghost and progress files | `src/69_files.js` |
| Screens for rally mode, goals, replays and files | `src/73_more_ui.js` |
| Replay playback, game loop | `src/90_main.js` |
| Installing, offline play, updates, keeping the screen on | `src/80_app.js`, `src/app/` |
| Workshop, daily stage, share codes | `src/66_tracks.js`, screens in `src/72_tracks_ui.js` |
| Prize money, medals, unlocks, saving | `src/65_career.js` |
| Menus and controls | `src/70_ui.js` |
| Developer panel | `src/75_dev.js` |
| Look of the menus and HUD | `src/style.css` |

## Notes

A new script needs a `<script>` line in `index.html`, in load order.
Progress is saved in the browser, separately from the online version.
The game works fully offline. (Only when it is published on Claude does it also sync progress to the player's account.) Its fonts are embedded in `src/fonts.css`, with their license in `src/fonts-license.txt`; they cover Western European letters only.
