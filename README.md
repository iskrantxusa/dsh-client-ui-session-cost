# dsh-client-ui-session-cost

A [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) client
plugin that adds a **session cost** estimate — a "cost bottom" — and the
signed-in **DeepSeek account balance** to the composer statistics dock, the
small row directly below the message input, next to the existing speed and
token pills.

In plugin catalogs search for **cost-bottom**, **cost-session**, **bottom-cost**,
or **session-cost** (or the same words with spaces): the package keywords, the
market index, and the registry description all carry the aliases.

![The dock with the cost pill](preview.png)

```
Cost ≈ $0.15 · Balance ¥123.45
```

Hover the pill for the token buckets, the rates in force, the model used, and
the account and bonus balances. The cost covers the whole Session (not just the
loaded page of history) because it prices DSH's durable `tokenUsage` projection,
and it updates as the Session streams.

## Install

### From npm

```powershell
dsh plugin add dsh-client-ui-session-cost
```

Or in the Web GUI: **Sidebar → Plugins → Add plugin**, paste
`dsh-client-ui-session-cost`, and install.

### From the Discover tab

Turn on **Experimental plugins → Custom plugin indexes** (called "Custom plugin
markets" on some builds), open **Plugins → Discover → Add index source**, and
enter:

```
https://raw.githubusercontent.com/iskrantxusa/dsh-client-ui-session-cost/main/market/index.json
```

— the **IskrantX DSH plugins** index of both plugins — or the community registry:

```
https://dsh.works/awesome-dsh-plugins/market/index.json
```

The market lists **Session cost pill**; install the version you want after the
usual confirmation. The index is plain format-1 JSON in
[`market/index.json`](market/index.json).

### From GitHub (recommended without the market)

```powershell
dsh plugin add github:iskrantxusa/dsh-client-ui-session-cost
```

Or in the Web GUI: **Sidebar → Plugins → Add plugin**, paste
`github:iskrantxusa/dsh-client-ui-session-cost`, and install.

The package is both a **bundle** and the **plugin** its patch inserts:
installation selects it in `dsh.profile.bundles`, applies its
`cordis.patch.yml`, and adds the `ui-session-cost` loader row. With HMR on
(the default) the pill appears without a restart; otherwise restart DSH.

### From the release tarball

Download
[`dsh-client-ui-session-cost-0.2.0.tgz`](https://github.com/iskrantxusa/dsh-client-ui-session-cost/releases/download/v0.2.0/dsh-client-ui-session-cost-0.2.0.tgz)
and use **Plugins → Add plugin** with the local file, or:

```powershell
dsh plugin add C:\path\to\dsh-client-ui-session-cost-0.2.0.tgz
```

### Manual (only when you cannot use the plugin manager)

Copy this directory to
`%USERPROFILE%\.dsh\profiles\desktop\node_modules\dsh-client-ui-session-cost`
and add to `%USERPROFILE%\.dsh\profiles\desktop\cordis.patch.yml`:

```yaml
- insert:
    - id: ui-session-cost
      name: dsh-client-ui-session-cost
```

Do **not** combine the manual row with a bundle install: both insert the same
row id. Remove the manual block before installing the bundle.

## Account balance

When DSH is signed in to a DeepSeek account, the pill also shows the wallet
balance next to the cost: `Cost ≈ $0.15 · Balance ¥123.45` (or `$…` for a USD
wallet; several wallets are joined with `·`). The balance is read through DSH's
own `account.getBalance` Remote, so the Host performs the Platform request with
the grant it already stores; no token reaches the plugin, and the plugin adds no
new credentials. Positive amounts are truncated to cents and sub-cent amounts
show `<¥0.01`, matching the account settings page.

The pill refreshes the balance on mount, once a minute, and when the window
regains focus (at most once per 30 seconds). Bonus wallets with a positive
balance are listed in the tooltip as **Bonus balance**; the pill itself shows
the regular wallets. When the user is signed out, uses an API-key model
provider instead of the DeepSeek account, or the read fails, the pill falls
back to the cost estimate alone.

## Rates

DeepSeek list prices, USD per 1M tokens
([Models & Pricing](https://api-docs.deepseek.com/quick_start/pricing/)):

| Model | Cache hit (peak / off-peak) | Cache miss (peak / off-peak) | Output (peak / off-peak) |
|---|---|---|---|
| `deepseek-flash` | $0.006 / $0.003 | $0.30 / $0.15 | $1.20 / $0.60 |
| `deepseek-v4-pro` | $0.044 / $0.022 | $1.32 / $0.66 | $3.96 / $1.98 |

Peak is 01:00–04:00 and 06:00–10:00 UTC, Monday–Friday; all other hours,
weekends, and the Chinese holidays DSH does not know about are off-peak at
half price. The total is `cacheMiss + cacheRead + output`, where cache misses
include `cacheWriteTokens`.

The model is read from the `modelSelection` projection (`next`, else
`lastUsed`). An unknown model falls back to `deepseek-flash` rates and the
tooltip says "assumed rates". A Session that changed models mid-way is priced
entirely at its latest model; the projection keeps no per-request model
history. Search/Fetch API requests, tools with their own billing, and account
bonuses are not included.

To change rates, edit `PRICES` in [`lib/client.js`](lib/client.js), bump the
version, and reinstall.

## How it works

`lib/index.js` is an empty host half: it exists only so the Loader has a row
whose package declares `dsh.client`. The browser bundle
[`lib/client.js`](lib/client.js) registers one entry in the
`conversation.composer.dock` list slot (`id: cost`, `order: 2`) and prices the
Session-scoped `tokenUsage` projection, whose wire view is:

```js
{ uncachedInputTokens, outputTokens, cacheReadTokens, cacheWriteTokens }
```

No build step and no dependencies beyond React from the platform module table.
The bundle is a hand-written `window.__ModuleLoader__.load({...})` in the same
CJS-factory shape as the shipped client bundles.

## Requirements and caveats

- A Web or Desktop DSH profile; `engines.dsh` is `>=0.2.2-rc.1 <0.3.0`. HMR is
  the default and applies the patch live; without HMR, restart DSH.
- The estimate is reference information, not a billing record. Prices can
  change; verify against DeepSeek's page.
- The balance is the DeepSeek account wallet shown by `account.getBalance`; it
  is not available for API-key-only providers and may lag a top-up until the
  next refresh.
- The plugin ships no telemetry. It reads the Session projection DSH already
  keeps and calls the Host's `account.getBalance` Remote; the Host makes the
  only network request.

## Uninstall

**Plugins → the bundle → Remove**, or the equivalent `dsh plugin` remove
command. For a manual install, delete the copied package and the
`- id: ui-session-cost` insert block.

## Development

```
lib/client.js       browser half: rates, tooltip, account balance, composer-dock entry
lib/index.js        host half: empty apply
cordis.patch.yml    bundle patch: inserts the ui-session-cost row
test/test-cost.cjs  dependency-free pricing/balance/registration checks
```

```powershell
node test/test-cost.cjs
npm pack            # produces dsh-client-ui-session-cost-0.2.0.tgz
```

The test evaluates the bundle in a VM with a stub React and checks the
official-rate math, peak/off-peak boundaries, display rounding, unknown-model
fallback, balance formatting, the balance reader, and the exact
`conversation.composer.dock` registration.

## License

MIT © 2026 IskrantX. See [LICENSE](LICENSE).
