# Sensibull OI Market Sentiment

A Chrome (Manifest V3) extension that adds a **market-sentiment donut widget** to the Sensibull **OI Change vs Strike** page.

It reads the open-interest bars already drawn on the page and shows whether OI activity is bullish, bearish or neutral. No network calls, no permissions, no data stored.

## What it does

- Runs only on `web.sensibull.com/open-interest/oi-change-vs-strike*`.
- Finds the OI chart SVG on the page and sums the bar heights (put/call, solid/slanted/outlined) as a proxy for actual OI.
- Calculates sentiment from the **PCR OI Change** (put net change / call net change):
  - below 0.9: **Bearish**
  - 0.9 to 1.1: **Neutral**
  - above 1.1: **Bullish**
- On a flat day (no net change) it falls back to the total **PCR** (total put / total call).
- Shows a card below the chart with:
  - a donut chart coloured by sentiment (red bearish, green bullish, grey neutral)
  - the label (`Bullish`, `Mildly Bullish`, `Neutral`, `Mildly Bearish`, `Bearish`) and percentage
  - `PCR` and `PCR OI Change` values
- Re-calculates every 30 seconds and when you navigate within the site.

## Install

1. Download and unzip `sensibull-oi-sentiment.zip`.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the unzipped folder (the one containing `manifest.json`).

## Use

1. Log in and open the **OI Change vs Strike** page on Sensibull.
2. Wait for the chart to load. The **Market Sentiment** card appears below it automatically.
3. Change the symbol or expiry; the card updates on the next refresh (up to 30 seconds).

If you reach the page by clicking through Sensibull's menus, reload the page once so the extension loads.

## Files

| File | Purpose |
| --- | --- |
| `manifest.json` | MV3 manifest, content-script match pattern, icons. No permissions. |
| `content.js` | All logic: SVG discovery, OI extraction, sentiment, widget, refresh. |
| `icon16.png`, `icon48.png`, `icon128.png` | Solid blue placeholder icons. |

## Troubleshooting

- **No card appears:** the script retries for 3 minutes. Make sure the chart is visible, then reload.
- **Wrong numbers:** the call-bar fill names (`CallOiSolidBar`, `call-oi-slanted-lines`) are assumed to mirror the put ones. Check them in DevTools and edit `extractOIData` in `content.js`.
- **Debug logs:** set `DEBUG = true` at the top of `content.js`, then reload the extension.

## Disclaimer

For information only. This is not investment advice.