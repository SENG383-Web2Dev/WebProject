# WEB-73 · UI and verification

The English interface uses the Sprout wordmark, locally hosted DM Sans and Fraunces fonts, and Lucide icons. The dashboard and specialist workspace share one week selection for the calendar, statistics and AI summary. Tasks and observations remain available across weeks.

## Local load times on 15 December 2026

All 18 measurements passed the NFR-04 limit of **under 2,000 ms per page**.

| Screen | Run 1 (ms) | Run 2 (ms) | Run 3 (ms) |
| --- | ---: | ---: | ---: |
| Login | 320 | 304 | 162 |
| Parent dashboard | 450 | 433 | 193 |
| Parent specialists | 321 | 338 | 161 |
| Parent documents | 321 | 353 | 320 |
| Specialist workspace | 449 | 514 | 514 |
| Child home | 417 | 369 | 385 |

Run `npm --prefix e2e run test:performance -- --repeat-each=3` from the project root to reproduce the [measurement](../e2e/performance/load.spec.js). Results are specific to this Windows machine, Node 24.18.1 and local Chromium. The test builds the production client, runs Vite preview and seeds a separate SQLite database. Each page opens in a fresh browser context during the seed week of 16 November 2026.

Timing starts at browser navigation and includes session restoration, initial API data, fonts, image decoding and two animation frames. The login request used to prepare authenticated pages and on-demand summary generation are outside this interval.

## Verification

| Check | Result |
| --- | --- |
| Server Jest and Supertest | 282 passed, 85.96% branch coverage |
| Client Vitest | 100 passed, 78.81% branch coverage |
| Chromium Playwright | 13 passed, including both summary roles and widths of 320, 390, 768, 1024 and 1440 pixels |
| Client production build, Oxlint and Git whitespace check | Passed |

The server now resolves `server/.env` relative to the server package. Running from the repository root with local demo settings and an in-memory seed returned HTTP 201 and six source links for the linked teacher. A simulated Gemini response verified the two role-specific prompts and revocation during generation. No live Gemini request was made. See the [live configuration instructions](../server/README.md#ai-summary-gemini).

## Artwork

The built-in image generator produced the [login illustration](../client/src/assets/together.jpg) and the [workspace banner](../client/src/assets/hills.jpg). The banner also appears on the mobile login screen.

<details>
<summary>Image generation prompts</summary>

### Login illustration

Portrait 4:5 full bleed illustration for the left half of a premium child development platform login. An uplifting hand painted modern picture book gouache poster with subtle screenprint grain and bold, beautifully designed flat shapes. The TOP 38 PERCENT must be entirely empty, uninterrupted very pale light mint sky (HTML headline space). NO words, no text, no symbols or branding. In the LOWER CENTER a full length young mother with flowing dark windswept hair in a warm coral top, high waist loose deep teal pants and white sneakers holding hands with her small 6 year old son with dark curls in a sunflower yellow jacket, short blue trousers and small backpack. Seen from behind, joyfully walking away on an ivory winding path toward sunlit layered rolling hills. Child on the right flying a small scarlet red diamond kite near the far right at about 43 percent canvas height with whimsical bow tail and a thin taut string. Figures clearly defined and centered, mother about 30 percent canvas height, feet around 85 percent. Golden yellow sun mid-left near the horizon. Fluffy ivory clouds, tiny birds, lush stylized rounded trees, teal, turquoise, sage and pistachio foliage. Darker peacock-teal leaves, golden daisy and little coral flowers frame the bottom corners. Graceful simplified silhouette shapes, sophisticated editorial illustration, charming hand drawn details, soft paper texture, gentle luminous daylight. Airy, hopeful, balanced and inviting. No border. No lettering anywhere.

### Workspace banner using the login illustration as a style reference

Use the painting as a style and color reference. New extra-wide 3:1 panoramic gouache illustration, a horizontal slice of the SAME countryside for a child development app banner. Make a fresh landscape with NO PEOPLE. No words, no typography, no borders. Far left is entirely empty uniform pale mint sky from top to bottom (background #e1f8e6) with a few soft clouds. In the right two thirds low rolling hills in pistachio, deep teal and turquoise emerge from the bottom, small rounded trees with painterly texture, winding golden ivory path and small wild daisies and red poppies. A single cute small red-orange diamond kite with a bow tail and long flowing curling string in the sky near the center-right. A warm yellow sun and two tiny birds over the hills. Painterly texture, lively shape language, luminous daylight. Keep the top edge clear and make the whole landscape look great cropped to a wide shallow strip.

</details>
