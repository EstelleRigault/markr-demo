# Checking accessibility by hand

The target is WCAG 2.2 AA. `./verify.sh` covers what a computer can check: contrast, names, structure, keyboard focus, announcements and 400% zoom. These checks need a person, and take about 15 minutes on a Mac.

Start the demo first, so there are live results to listen to: `docker compose --profile demo up`

Then upload `tests/fixtures/sample_results.xml` at http://localhost:3000. It creates test 9863, which stays still while you check it.

## 1. Keyboard only (4 minutes)

Use Chrome and don't touch the mouse. Safari skips links until you turn on **Settings > Advanced > Press Tab to highlight each item on a webpage**.

| Do this | Expect |
|---|---|
| Load http://localhost:3000/tests/9863 and press Tab | "Skip to content" appears first |
| Keep pressing Tab | A clear outline moves through everything in reading order, and never vanishes |
| Press Enter on **Explain**, then Tab to an explanation and press Enter | The chart highlights that number |
| Press Enter on **Switch to presentation mode** | Left and right arrows change the view, Space pauses, Escape leaves |
| On Tests, press Tab through 20 rows | No row hides behind the link at the bottom |

## 2. VoiceOver (6 minutes)

Use Safari. Command + F5 turns VoiceOver on and off. Control + Option + right arrow reads the next thing.

| Do this | Expect |
|---|---|
| Load http://localhost:3000/tests/9863 and wait | No results are announced, because none are new |
| Press Control + Option + right arrow from the heading | The gist comes first: "81 students so far, with an average of 50.8%..." |
| Press Control + Option + Command + H | It jumps to "How the scores are spread", then "More statistics" |
| Move through the numbers | "Mean 50.8%" is read as one thing, not two |
| Move through the chart | Each bar reads like "40% to 50%: 28 students" |
| Open http://localhost:3000/tests/2031 and wait | One sentence about new results, at most every 30 seconds |
| Open http://localhost:3000/tally-room and move through the rows | Each test is a link, then one sentence with its average, students and middle half |
| On Tests, type 203 in the search box | It says how many tests match |
| On Upload, send any file that isn't XML | The rejection interrupts straight away, and says why |
| Press Control + Option + U, then the arrow keys | Headings, links and landmarks are listed, with names that make sense |

## 3. Sight and movement (4 minutes)

| Do this | Expect |
|---|---|
| Zoom to 400% (Command and +) in a window about 1280 pixels wide | Everything stacks into one column, with no sideways scrolling |
| Turn on **System Settings > Accessibility > Motion > Reduce motion** | Numbers change instantly, the ticker stops and presenting doesn't play by itself |
| In Chrome DevTools, open the Rendering panel and choose **Emulate vision deficiencies > Achromatopsia** | Everything still makes sense without colour. New results also have a plus sign |
| In the same panel, set **forced-colors: active** | The chart, the spread bars and the chosen view can all still be seen |

## 4. Automatic scan (1 minute)

In Chrome DevTools, run **Lighthouse** with only Accessibility ticked, or use the free axe DevTools extension.

## Known limits

- No one who uses a screen reader every day has tested this yet. That would be the next step before launch.
- While presenting, text is sized to fill the screen, so browser zoom has less effect. Leave presentation mode to zoom in.
- The presentation controls are deliberately faint. They meet AA contrast (4.5 to 1) but not AAA.
- The ticker is skipped by screen readers, because everything in it is already on the page.
