/** A transaction as stored locally. Plaid's sign: positive = money out of the account, negative = money in. */
export type Txn = {
  transaction_id: string;
  account_id: string;
  date: string; // YYYY-MM-DD
  name: string;
  merchant_name: string | null;
  amount: number;
  category_primary: string | null; // Plaid personal_finance_category.primary, e.g. FOOD_AND_DRINK
  category_detailed: string | null; // e.g. TRANSFER_OUT_ACCOUNT_TRANSFER
  pending: boolean;
};

export type MonthFlow = {
  month: string; // YYYY-MM
  inflow: number; // money in, transfers between your own accounts left out
  outflow: number; // spending, net of refunds
  invested: number; // moved out to investment or retirement accounts
  net: number; // inflow - outflow - invested
  byCategory: { category: string; amount: number }[]; // spending by Plaid category, largest first
};
