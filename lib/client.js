/**
 * Browser half: a session-cost estimate plus the signed-in DeepSeek account
 * balance in the composer statistics dock.
 *
 * DSH already folds provider-reported token usage into the `tokenUsage` Session
 * projection (wire view = { uncachedInputTokens, outputTokens, cacheReadTokens,
 * cacheWriteTokens }). This bundle prices that durable total with DeepSeek's
 * published per-million-token rates and renders one more `conversation.composer.dock`
 * entry, so the cost and the account balance sit right below the composer next
 * to the existing token and speed pills.
 *
 * The balance comes from the Host's `account` Remote (`getBalance`), which
 * reads the DeepSeek account grant the Host already stores. No token or
 * credential reaches this bundle; when the user is signed out, uses an API key
 * instead of the account, or the read fails, only the cost is shown.
 *
 * Rates are USD per 1M tokens. Peak hours are 01:00-04:00 and 06:00-10:00 UTC,
 * Monday-Friday; every other hour (and weekends) is off-peak at half price.
 * Chinese public holidays are not modelled — the label stays an estimate.
 *
 * To change prices, edit PRICES below. To change the currency symbol, edit
 * CURRENCY. The bundle has no build step and no imports beyond React.
 */
window.__ModuleLoader__.load({
  id: "dsh-client-ui-session-cost",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    const React = require("react");

    /** Official DeepSeek list prices, USD per 1M tokens. */
    const PRICES = {
      "deepseek-flash": {
        name: "DeepSeek-V4.1-Flash",
        peak: { cacheRead: 0.006, cacheMiss: 0.3, output: 1.2 },
        offPeak: { cacheRead: 0.003, cacheMiss: 0.15, output: 0.6 },
      },
      "deepseek-v4-pro": {
        name: "DeepSeek-V4-Pro",
        peak: { cacheRead: 0.044, cacheMiss: 1.32, output: 3.96 },
        offPeak: { cacheRead: 0.022, cacheMiss: 0.66, output: 1.98 },
      },
    };
    const DEFAULT_MODEL = "deepseek-flash";
    const CURRENCY = "$";

    const PILL_STYLE = {
      display: "inline-flex",
      alignItems: "center",
      gap: 6,
      padding: "1px 8px",
      borderRadius: "var(--dsw-radius-sm)",
      color: "var(--dsw-alias-label-tertiary)",
      fontSize: "calc(var(--dsh-content-font-size-secondary, 13px) - 1px)",
      lineHeight: "calc(20px + var(--dsh-content-font-delta-secondary, 0px))",
      fontVariantNumeric: "tabular-nums",
      whiteSpace: "nowrap",
      cursor: "default",
    };

    /**
     * Whether a UTC instant is inside DeepSeek's peak window.
     * @param {Date} date
     * @returns {boolean}
     */
    function isPeakUtc(date) {
      const day = date.getUTCDay();
      if (day === 0 || day === 6) return false;
      const minutes = date.getUTCHours() * 60 + date.getUTCMinutes();
      return (minutes >= 60 && minutes < 240) || (minutes >= 360 && minutes < 600);
    }

    /**
     * Resolve the rate table for a model at one instant.
     * @param {string} model
     * @param {Date} now
     * @returns {{ model: string, name: string, known: boolean, peak: boolean, rates: {cacheRead:number, cacheMiss:number, output:number} }}
     */
    function resolveRates(model, now) {
      const key = typeof model === "string" && PRICES[model] !== undefined ? model : DEFAULT_MODEL;
      const entry = PRICES[key];
      const peak = isPeakUtc(now);
      return {
        model: key,
        name: entry.name,
        known: key === model,
        peak,
        rates: peak ? entry.peak : entry.offPeak,
      };
    }

    /**
     * Price one `tokenUsage` wire view.
     * @param {{uncachedInputTokens?:number, outputTokens?:number, cacheReadTokens?:number, cacheWriteTokens?:number}} usage
     * @param {{cacheRead:number, cacheMiss:number, output:number}} rates
     * @returns {{cacheMiss:number, cacheRead:number, output:number, total:number, billedInput:number}}
     */
    function computeCost(usage, rates) {
      const missTokens = (usage.uncachedInputTokens ?? 0) + (usage.cacheWriteTokens ?? 0);
      const readTokens = usage.cacheReadTokens ?? 0;
      const outputTokens = usage.outputTokens ?? 0;
      const cacheMiss = (missTokens * rates.cacheMiss) / 1e6;
      const cacheRead = (readTokens * rates.cacheRead) / 1e6;
      const output = (outputTokens * rates.output) / 1e6;
      return {
        cacheMiss,
        cacheRead,
        output,
        total: cacheMiss + cacheRead + output,
        billedInput: missTokens + readTokens,
      };
    }

    /**
     * Currency text with enough precision to stay useful at sub-cent totals.
     * @param {number} value
     * @returns {string}
     */
    function formatCost(value) {
      if (!Number.isFinite(value) || value <= 0) return `${CURRENCY}0`;
      if (value < 0.01) return `${CURRENCY}${value.toFixed(4)}`;
      if (value < 0.1) return `${CURRENCY}${value.toFixed(3)}`;
      return `${CURRENCY}${value.toFixed(2)}`;
    }

    /**
     * Per-million-token rate text: $0.003/M, $0.30/M, $1.20/M.
     * @param {number} rate
     * @returns {string}
     */
    function formatRate(rate) {
      const text = rate >= 0.1 ? rate.toFixed(2) : rate.toFixed(3);
      return `${CURRENCY}${text}/M`;
    }

    /** Group digits for the tooltip without depending on the active locale. */
    function formatTokens(value) {
      return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    }

    /** Group integer digits with commas. */
    function addCommas(text) {
      return String(text).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    }

    /**
     * Format one wallet balance the way DeepSeek Platform shows it: two decimal
     * places, positive amounts truncated to cents (a positive sub-cent amount
     * shows "<0.01"), negative amounts rounded with a minimum magnitude of 0.01.
     * @param {string} amount decimal string as Platform returns it
     * @param {string} currency "CNY" or "USD"
     * @returns {string}
     */
    function formatBalance(amount, currency) {
      const symbol = currency === "CNY" ? "¥" : "$";
      const text = String(amount ?? "").trim();
      if (/^-?0*(?:\.0*)?(?:[eE][+-]?\d+)?$/.test(text) && text !== "") return `${symbol}0.00`;
      const match = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(text);
      if (match === null) return `${symbol}${text}`;
      const negative = match[1] === "-";
      const intText = match[2] ?? "";
      const fracText = match[3] ?? "";
      if (match[4] !== undefined) {
        // Exponent forms such as "0E-16" or "1e+3": fall back to a number.
        const value = Number(text);
        if (!Number.isFinite(value)) return `${symbol}${text}`;
        if (value === 0) return `${symbol}0.00`;
        if (value < 0) {
          const abs = Math.abs(value);
          return `-${symbol}${abs < 0.01 ? "0.01" : addCommas(abs.toFixed(2))}`;
        }
        if (value < 0.01) return `<${symbol}0.01`;
        return `${symbol}${addCommas((Math.floor(value * 100) / 100).toFixed(2))}`;
      }
      const intPart = (intText === "" ? "0" : intText).replace(/^0+(?=\d)/, "");
      if (/^0*$/.test(intPart) && /^0*$/.test(fracText)) return `${symbol}0.00`;
      if (negative) {
        const value = Number(text);
        if (!Number.isFinite(value)) return `-${symbol}${text}`;
        const abs = Math.abs(value);
        return `-${symbol}${abs < 0.01 ? "0.01" : addCommas(abs.toFixed(2))}`;
      }
      const firstTwo = fracText.padEnd(2, "0").slice(0, 2);
      if (intPart === "0" && !/^0*[1-9]/.test(firstTwo)) return `<${symbol}0.01`;
      const cents = fracText.padEnd(2, "0").slice(0, 2);
      return `${symbol}${addCommas(intPart)}.${cents}`;
    }

    /**
     * Text for a list of wallets: "¥12.34" or "¥12.34 · $5.00".
     * @param {Array<{currency: string, balance: string}>} wallets
     * @returns {string}
     */
    function walletText(wallets) {
      if (!Array.isArray(wallets)) return "";
      return wallets
        .filter(
          (wallet) =>
            wallet &&
            typeof wallet.balance === "string" &&
            (wallet.currency === "CNY" || wallet.currency === "USD"),
        )
        .map((wallet) => formatBalance(wallet.balance, wallet.currency))
        .join(" · ");
    }

    /**
     * Build the balance reader that asks the Host's account controller for the
     * signed-in DeepSeek account's wallets. The Host owns the grant and talks to
     * Platform; this bundle never sees a token. Returns null when the account
     * service is absent, the user is signed out, or the read fails.
     * @param {object} ctx client root context
     * @returns {() => Promise<{wallets: Array<{currency: string, balance: string}>, bonusWallets: Array<{currency: string, balance: string}>} | null>}
     */
    function createBalanceReader(ctx) {
      return async function readBalance() {
        try {
          const account = ctx.remote?.account;
          if (!account || typeof account.getBalance !== "function") return null;
          const boot =
            typeof globalThis !== "undefined" && globalThis.__DSH_BOOT__
              ? globalThis.__DSH_BOOT__
              : undefined;
          const version =
            boot && boot.release && typeof boot.release.version === "string"
              ? boot.release.version
              : "0.0.0";
          const locale = ctx.locale?.getSnapshot?.().active ?? "en";
          const metadata = {
            version,
            locale,
            timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60,
          };
          const result = await account.getBalance(metadata);
          if (!result || result.ok !== true) return null;
          const value = result.value;
          if (!value || value.status !== "ready") return null;
          return {
            wallets: Array.isArray(value.value) ? value.value : [],
            bonusWallets: Array.isArray(value.bonusWallets) ? value.bonusWallets : [],
          };
        } catch {
          return null;
        }
      };
    }

    /**
     * The dock entry. `useProjection` is the Session-scoped projection hook the
     * slot framework injects; `useProjection("tokenUsage")` is the wire view.
     * `readBalance` is supplied by `apply` from the Host's account Remote.
     */
    function SessionCostPill({ useProjection, readBalance }) {
      const usage = useProjection("tokenUsage");
      const selection = useProjection("modelSelection");
      // Peak/off-peak can change while a Session sits idle; refresh once a minute.
      const [, tick] = React.useReducer((value) => (value + 1) % 1000000, 0);
      const [balance, setBalance] = React.useState(null);

      React.useEffect(() => {
        let alive = true;
        let lastRead = 0;
        const load = () => {
          if (typeof readBalance !== "function") return;
          lastRead = Date.now();
          readBalance().then(
            (value) => {
              if (alive) setBalance(value);
            },
            () => {},
          );
        };
        load();
        const timer = setInterval(() => {
          tick();
          load();
        }, 60_000);
        const refresh = () => {
          if (Date.now() - lastRead > 30_000) load();
        };
        const onVisibility = () => {
          if (typeof document !== "undefined" && document.visibilityState === "visible") refresh();
        };
        if (typeof window !== "undefined") window.addEventListener("focus", refresh);
        if (typeof document !== "undefined") {
          document.addEventListener("visibilitychange", onVisibility);
        }
        return () => {
          alive = false;
          clearInterval(timer);
          if (typeof window !== "undefined") window.removeEventListener("focus", refresh);
          if (typeof document !== "undefined") {
            document.removeEventListener("visibilitychange", onVisibility);
          }
        };
      }, [readBalance, tick]);

      const hasUsage = usage !== undefined;
      const totalTokens = hasUsage
        ? (usage.uncachedInputTokens ?? 0) +
          (usage.outputTokens ?? 0) +
          (usage.cacheReadTokens ?? 0) +
          (usage.cacheWriteTokens ?? 0)
        : 0;
      const hasCost = hasUsage && totalTokens > 0;

      const wallets = balance && Array.isArray(balance.wallets) ? balance.wallets : [];
      const mainBalance = walletText(wallets);
      const bonusWallets =
        balance && Array.isArray(balance.bonusWallets)
          ? balance.bonusWallets.filter((wallet) => Number(wallet.balance) > 0)
          : [];
      const bonusBalance = walletText(bonusWallets);

      if (!hasCost && mainBalance === "") return null;

      const current = (selection && (selection.next || selection.lastUsed)) || undefined;
      const model = current && current.model;
      const now = new Date();
      const pricing = resolveRates(model, now);
      const cost = hasCost ? computeCost(usage, pricing.rates) : undefined;

      const lines = [];
      if (hasCost) {
        lines.push(
          "Estimated session cost (model tokens only)",
          `Model: ${pricing.name} (${pricing.model})${pricing.known ? "" : " — assumed rates"}`,
          `Input · cache hit: ${formatTokens(usage.cacheReadTokens ?? 0)} × ${formatRate(pricing.rates.cacheRead)} = ${formatCost(cost.cacheRead)}`,
          `Input · cache miss: ${formatTokens((usage.uncachedInputTokens ?? 0) + (usage.cacheWriteTokens ?? 0))} × ${formatRate(pricing.rates.cacheMiss)} = ${formatCost(cost.cacheMiss)}`,
          `Output: ${formatTokens(usage.outputTokens ?? 0)} × ${formatRate(pricing.rates.output)} = ${formatCost(cost.output)}`,
          `Total: ${formatCost(cost.total)}`,
          pricing.peak ? "Peak rates (01:00–04:00, 06:00–10:00 UTC, Mon–Fri)" : "Off-peak rates",
          "List prices; Chinese public holidays are not modelled.",
        );
      }
      if (mainBalance !== "") lines.push(`Account balance: ${mainBalance}`);
      if (bonusBalance !== "") lines.push(`Bonus balance: ${bonusBalance}`);

      const textParts = [];
      if (hasCost) textParts.push(`Cost ≈ ${formatCost(cost.total)}`);
      if (mainBalance !== "") textParts.push(`Balance ${mainBalance}`);

      const ariaParts = [];
      if (hasCost) {
        ariaParts.push(
          `Estimated session cost ${formatCost(cost.total)} at ${pricing.peak ? "peak" : "off-peak"} rates`,
        );
      }
      if (mainBalance !== "") ariaParts.push(`account balance ${mainBalance}`);

      const props = {
        "data-composer-stat": "cost",
        style: PILL_STYLE,
        title: lines.join("\n"),
        "aria-label": ariaParts.join("; "),
      };
      if (hasCost) {
        props["data-session-cost"] = cost.total.toFixed(8);
        props["data-cost-model"] = pricing.model;
        props["data-cost-period"] = pricing.peak ? "peak" : "off-peak";
      }
      if (mainBalance !== "") props["data-account-balance"] = mainBalance;

      return React.createElement(
        "span",
        props,
        React.createElement(
          "span",
          { style: { overflow: "hidden", textOverflow: "ellipsis" } },
          textParts.join(" · "),
        ),
      );
    }

    const inject = ["slots", "remote", "remote.account", "locale"];

    /**
     * Client plugin body: add the cost-plus-balance pill after the existing
     * usage entry.
     * @param {object} ctx client root context.
     */
    function apply(ctx) {
      const readBalance = createBalanceReader(ctx);
      const CostPill = (props) => React.createElement(SessionCostPill, { ...props, readBalance });
      ctx.slots.inject("conversation.composer.dock", () =>
        ctx.slots.register(
          {
            name: "conversation.composer.dock",
            id: "cost",
            order: 2,
          },
          CostPill,
        ),
      );
    }

    exports.SessionCostPill = SessionCostPill;
    exports.apply = apply;
    exports.inject = inject;
    exports.computeCost = computeCost;
    exports.isPeakUtc = isPeakUtc;
    exports.resolveRates = resolveRates;
    exports.formatCost = formatCost;
    exports.formatBalance = formatBalance;
    exports.walletText = walletText;
    exports.createBalanceReader = createBalanceReader;
    return module.exports;
  },
});
