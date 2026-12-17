import type { AccountRow, ItemRow } from "./db.ts";
import type { Txn } from "./types.ts";
import type { Budget } from "./budgets.ts";

/**
 * Demo mode: a made-up person's year of money, generated on the fly, so Runway can be tried and screenshotted
 * without Plaid keys, a database or a bank. Turned on with RUNWAY_DEMO=1 (`npm run demo`). Every name, number
 * and merchant here is invented; nothing is read from or sent to Plaid.
 */
export function demoMode(): boolean {
  return process.env.RUNWAY_DEMO === "1";
}

/** Set by hosting platforms. A hosted copy is on the public internet, so it may only ever run in demo mode. */
const HOSTING_ENV = ["VERCEL", "NETLIFY", "RENDER", "FLY_APP_NAME", "RAILWAY_ENVIRONMENT", "K_SERVICE"];

/**
 * True when Runway is running on a hosting platform without demo mode. Real accounts must never be served from a
 * public host, so the page and every API route refuse to work in that case.
 */
export function hostedWithoutDemo(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.RUNWAY_DEMO !== "1" && HOSTING_ENV.some((k) => !!env[k]);
}

export const HOSTED_WITHOUT_DEMO =
  "This copy of Runway is running on a public host, so it only runs in demo mode with sample data. Set RUNWAY_DEMO=1 in the host's environment variables.";

export type DemoData = { items: ItemRow[]; accounts: AccountRow[]; transactions: Txn[]; budgets: Budget[] };

/** The demo person's monthly budgets. */
const DEMO_BUDGETS: Budget[] = [
  { category: "FOOD_AND_DRINK", monthly: 450 },
  { category: "TRANSPORTATION", monthly: 220 },
  { category: "GENERAL_MERCHANDISE", monthly: 250 },
  { category: "ENTERTAINMENT", monthly: 25 },
];

/** Small seeded PRNG (mulberry32) so the same day always shows the same demo data. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const daysIn = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
const cents = (n: number) => Math.round(n * 100) / 100;

const ITEM = "demo-item";
const CHECKING = "demo-checking";
const SAVINGS = "demo-savings";
const CARD = "demo-card";
const BROKERAGE = "demo-brokerage";

type Spend = { name: string; primary: string; detailed: string; min: number; max: number; perMonth: [number, number] };

/** Everyday card spending, with how many times a month it happens. */
const EVERYDAY: Spend[] = [
  { name: "Greenleaf Market", primary: "FOOD_AND_DRINK", detailed: "FOOD_AND_DRINK_GROCERIES", min: 38, max: 142, perMonth: [5, 7] },
  { name: "Corner Coffee Co.", primary: "FOOD_AND_DRINK", detailed: "FOOD_AND_DRINK_COFFEE", min: 4.25, max: 7.5, perMonth: [6, 11] },
  { name: "Taqueria Sol", primary: "FOOD_AND_DRINK", detailed: "FOOD_AND_DRINK_RESTAURANT", min: 16, max: 34, perMonth: [2, 4] },
  { name: "Harbor Kitchen", primary: "FOOD_AND_DRINK", detailed: "FOOD_AND_DRINK_RESTAURANT", min: 42, max: 96, perMonth: [1, 3] },
  { name: "Lift Rides", primary: "TRANSPORTATION", detailed: "TRANSPORTATION_TAXIS_AND_RIDE_SHARES", min: 11, max: 32, perMonth: [2, 4] },
  { name: "Northside Fuel", primary: "TRANSPORTATION", detailed: "TRANSPORTATION_GAS", min: 34, max: 58, perMonth: [2, 3] },
  { name: "Parcel Marketplace", primary: "GENERAL_MERCHANDISE", detailed: "GENERAL_MERCHANDISE_ONLINE_MARKETPLACES", min: 14, max: 120, perMonth: [2, 4] },
  { name: "Thread & Co.", primary: "GENERAL_MERCHANDISE", detailed: "GENERAL_MERCHANDISE_CLOTHING_AND_ACCESSORIES", min: 30, max: 140, perMonth: [0, 2] },
  { name: "Wellway Pharmacy", primary: "MEDICAL", detailed: "MEDICAL_PHARMACIES_AND_SUPPLEMENTS", min: 9, max: 38, perMonth: [0, 2] },
];

/** Fixed monthly bills: name, day of month, amount, account. */
const BILLS = [
  { name: "Maple Court Apartments", day: 1, amount: 1950, primary: "RENT_AND_UTILITIES", detailed: "RENT_AND_UTILITIES_RENT", account: CHECKING },
  { name: "City Power & Gas", day: 12, amount: 0, primary: "RENT_AND_UTILITIES", detailed: "RENT_AND_UTILITIES_GAS_AND_ELECTRICITY", account: CHECKING },
  { name: "Fiberlink Internet", day: 14, amount: 70, primary: "RENT_AND_UTILITIES", detailed: "RENT_AND_UTILITIES_INTERNET_AND_CABLE", account: CARD },
  { name: "Bluewave Mobile", day: 18, amount: 45, primary: "RENT_AND_UTILITIES", detailed: "RENT_AND_UTILITIES_TELEPHONE", account: CARD },
  { name: "StreamBox", day: 7, amount: 15.49, primary: "ENTERTAINMENT", detailed: "ENTERTAINMENT_TV_AND_MOVIES", account: CARD },
  { name: "Tunely Premium", day: 9, amount: 11.99, primary: "ENTERTAINMENT", detailed: "ENTERTAINMENT_MUSIC_AND_AUDIO", account: CARD },
  { name: "Ironworks Gym", day: 3, amount: 45, primary: "PERSONAL_CARE", detailed: "PERSONAL_CARE_GYMS_AND_FITNESS_CENTERS", account: CARD },
];

/**
 * Thirteen months of transactions ending today (a full year plus this month so far), plus four accounts: checking (paychecks, rent, card payments),
 * savings, a credit card for everyday spending and a brokerage. Amounts use Plaid's sign (positive = money out).
 */
export function demoData(now: Date = new Date()): DemoData {
  const today = iso(now.getFullYear(), now.getMonth(), now.getDate());
  const rand = rng(20261217);
  const between = (min: number, max: number) => min + rand() * (max - min);
  const int = (min: number, max: number) => Math.floor(between(min, max + 1));

  const txns: Txn[] = [];
  let id = 0;
  const add = (account_id: string, date: string, name: string, amount: number, primary: string, detailed: string) => {
    if (date > today) return;
    txns.push({
      transaction_id: `demo-${++id}`,
      account_id,
      date,
      name,
      merchant_name: name,
      amount: cents(amount),
      category_primary: primary,
      category_detailed: detailed,
      pending: false,
    });
  };

  // Paychecks every other Friday, with a raise partway through the year.
  const start = new Date(now.getFullYear(), now.getMonth() - 12, 1);
  const payday = new Date(start);
  while (payday.getDay() !== 5) payday.setDate(payday.getDate() + 1);
  for (let i = 0; payday <= now; i++, payday.setDate(payday.getDate() + 14)) {
    const amount = i < 14 ? 3184.62 : 3412.3;
    add(CHECKING, iso(payday.getFullYear(), payday.getMonth(), payday.getDate()), "Brightline Labs Payroll", -amount, "INCOME", "INCOME_WAGES");
  }

  let cardBalance = 0;
  for (let k = 12; k >= 0; k--) {
    const first = new Date(now.getFullYear(), now.getMonth() - k, 1);
    const y = first.getFullYear();
    const m = first.getMonth();
    const dim = daysIn(y, m);
    const winter = m === 11 || m <= 1;
    const summer = m >= 5 && m <= 7;

    // Pay last month's card statement from checking: two sides of one transfer.
    if (cardBalance > 0) {
      add(CHECKING, iso(y, m, 5), "Rewards Visa Payment", cardBalance, "LOAN_PAYMENTS", "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT");
      add(CARD, iso(y, m, 6), "Payment received, thank you", -cardBalance, "LOAN_PAYMENTS", "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT");
    }
    let cardMonth = 0;

    for (const b of BILLS) {
      const amount = b.amount || between(winter ? 118 : summer ? 104 : 72, winter ? 164 : summer ? 139 : 96);
      add(b.account, iso(y, m, Math.min(b.day, dim)), b.name, amount, b.primary, b.detailed);
      if (b.account === CARD && iso(y, m, b.day) <= today) cardMonth += amount;
    }

    for (const s of EVERYDAY) {
      for (let n = int(...s.perMonth); n > 0; n--) {
        const date = iso(y, m, int(1, dim));
        const amount = cents(between(s.min, s.max));
        add(CARD, date, s.name, amount, s.primary, s.detailed);
        if (date <= today) cardMonth += amount;
      }
    }

    // Saving and investing: a transfer to savings (no category, so Runway pairs it) and a brokerage deposit.
    add(CHECKING, iso(y, m, 2), "Transfer to High-Yield Savings", 400, "TRANSFER_OUT", "TRANSFER_OUT_SAVINGS");
    add(SAVINGS, iso(y, m, 3), "Transfer from Everyday Checking", -400, "TRANSFER_IN", "TRANSFER_IN_SAVINGS");
    add(CHECKING, iso(y, m, 16), "Brokerage deposit", 600, "TRANSFER_OUT", "TRANSFER_OUT_INVESTMENT_AND_RETIREMENT_FUNDS");
    add(SAVINGS, iso(y, m, Math.min(28, dim)), "Interest paid", -cents(between(48, 62)), "INCOME", "INCOME_INTEREST_EARNED");

    // One trip, and one return, to make the year look lived in.
    if (k === 4) {
      add(CARD, iso(y, m, 8), "Skyway Airlines", 418.4, "TRAVEL", "TRAVEL_FLIGHTS");
      add(CARD, iso(y, m, 21), "Seaside Inn", 684, "TRAVEL", "TRAVEL_LODGING");
      cardMonth += 418.4 + 684;
    }
    if (k === 2) {
      add(CARD, iso(y, m, 11), "Thread & Co.", 128, "GENERAL_MERCHANDISE", "GENERAL_MERCHANDISE_CLOTHING_AND_ACCESSORIES");
      add(CARD, iso(y, m, 19), "Thread & Co. return", -128, "GENERAL_MERCHANDISE", "GENERAL_MERCHANDISE_CLOTHING_AND_ACCESSORIES");
    }

    cardBalance = cents(cardMonth);
  }

  // The last two days haven't posted yet.
  const cutoff = new Date(now);
  cutoff.setDate(cutoff.getDate() - 2);
  const pendingFrom = iso(cutoff.getFullYear(), cutoff.getMonth(), cutoff.getDate());
  for (const t of txns) if (t.date > pendingFrom) t.pending = true;
  txns.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  const account = (account_id: string, name: string, mask: string, type: string, subtype: string, current: number, available: number | null): AccountRow => ({
    account_id, item_id: ITEM, name, mask, type, subtype, current_balance: current, available_balance: available, iso_currency_code: "USD",
  });

  return {
    items: [{ item_id: ITEM, institution_name: "Demo Bank (sample data)", cursor: null, last_synced_at: now.toISOString(), last_error: null }],
    accounts: [
      account(CHECKING, "Everyday Checking", "0000", "depository", "checking", 6248.17, 6248.17),
      account(SAVINGS, "High-Yield Savings", "0001", "depository", "savings", 18520.44, 18520.44),
      account(CARD, "Rewards Visa", "0002", "credit", "credit card", cardBalance, null),
      account(BROKERAGE, "Brokerage", "0003", "investment", "brokerage", 42816.9, null),
    ],
    transactions: txns,
    budgets: DEMO_BUDGETS.map((b) => ({ ...b })),
  };
}
