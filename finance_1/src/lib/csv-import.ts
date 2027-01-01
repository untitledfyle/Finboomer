import Papa from "papaparse";
import { CURRENCY_MAP } from "./constants";
import { matchCategorisationRule } from "./rules";
import { isValidISODate, toLocalISODate, todayISO } from "./utils";
import type {
  Account,
  Asset,
  AssetClass,
  AssetProductType,
  Category,
  CategorisationRule,
  CurrencyCode,
  Transaction,
  TransactionType,
} from "./types";

export interface BrokerPreset {
  id: string;
  name: string;
  region: "India" | "Global";
  defaultCurrency: CurrencyCode;
  hint: string;
}

export const BROKER_IMPORT_PRESETS: BrokerPreset[] = [
  { id: "zerodha", name: "Zerodha", region: "India", defaultCurrency: "INR", hint: "Console holdings CSV" },
  { id: "groww", name: "Groww", region: "India", defaultCurrency: "INR", hint: "Stocks / MF holdings" },
  { id: "indmoney", name: "INDmoney", region: "India", defaultCurrency: "INR", hint: "India / US holdings" },
  { id: "upstox", name: "Upstox", region: "India", defaultCurrency: "INR", hint: "Holdings report CSV" },
  { id: "icici_direct", name: "ICICI Direct", region: "India", defaultCurrency: "INR", hint: "Portfolio CSV" },
  { id: "angel_one", name: "Angel One", region: "India", defaultCurrency: "INR", hint: "Demat holdings" },
  { id: "dhan", name: "Dhan", region: "India", defaultCurrency: "INR", hint: "Holdings statement" },
  { id: "kuvera", name: "Kuvera", region: "India", defaultCurrency: "INR", hint: "MF holdings export" },
  { id: "cdsl", name: "CDSL", region: "India", defaultCurrency: "INR", hint: "CAS / BO holding CSV" },
  { id: "ibkr", name: "Interactive Brokers", region: "Global", defaultCurrency: "USD", hint: "Flex / Activity CSV" },
];

export interface BankPreset {
  id: string;
  name: string;
  region: "India" | "Global";
  defaultCurrency: CurrencyCode;
  hint: string;
}

export const BANK_IMPORT_PRESETS: BankPreset[] = [
  { id: "hdfc", name: "HDFC", region: "India", defaultCurrency: "INR", hint: "Date, Narration, Withdrawal Amt., Deposit Amt." },
  { id: "sbi", name: "SBI", region: "India", defaultCurrency: "INR", hint: "Txn Date, Description, Debit, Credit" },
  { id: "icici", name: "ICICI", region: "India", defaultCurrency: "INR", hint: "Transaction Date, Transaction Remarks, Withdrawal/Deposit" },
  { id: "axis", name: "Axis", region: "India", defaultCurrency: "INR", hint: "Tran Date, Particulars, DR, CR" },
  { id: "idfc", name: "IDFC FIRST", region: "India", defaultCurrency: "INR", hint: "Transaction Date, Particulars, Debit, Credit" },
  { id: "kotak", name: "Kotak", region: "India", defaultCurrency: "INR", hint: "Transaction Date, Description, Debit, Credit" },
  { id: "pnb", name: "PNB", region: "India", defaultCurrency: "INR", hint: "Date, Narration, Withdrawal, Deposit" },
  { id: "bhim", name: "BHIM UPI", region: "India", defaultCurrency: "INR", hint: "Date, Remarks/Description, Amount, Type" },
  { id: "rbc", name: "RBC", region: "Global", defaultCurrency: "CAD", hint: "Transaction Date, Description 1, CAD$" },
  { id: "cibc", name: "CIBC", region: "Global", defaultCurrency: "CAD", hint: "Date, Description, Debit, Credit" },
  { id: "abn", name: "ABN AMRO", region: "Global", defaultCurrency: "EUR", hint: "Date, Description, Amount" },
  { id: "revolut", name: "Revolut", region: "Global", defaultCurrency: "EUR", hint: "Started Date, Description, Amount, Currency" },
];

export const ASSET_TEMPLATE_HEADERS = [
  "name",
  "ticker",
  "asset_class",
  "quantity",
  "avg_cost",
  "ltp",
  "invested_amount",
  "current_value",
  "currency",
  "bought_on",
  "notes",
];

export const TX_TEMPLATE_HEADERS = [
  "date",
  "description",
  "amount",
  "currency",
  "type",
  "category",
  "account",
  "from_account",
  "to_account",
  "notes",
  "tags",
];

export interface ParsedTable {
  headers: string[];
  rows: Record<string, string>[];
}

export interface PreviewResult<T> {
  items: T[];
  skipped: number;
  warnings: string[];
  autoMatchedCount?: number;
}

export function parseSpreadsheetFile(file: File): Promise<ParsedTable> {
  return new Promise((resolve, reject) => {
    const isTsv = file.name.toLowerCase().endsWith(".tsv");
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: "greedy",
      delimiter: isTsv ? "\t" : "",
      transformHeader: (h) => h.replace(/^\uFEFF/, "").trim(),
      complete: (results) => {
        const headers = (results.meta.fields ?? []).filter(Boolean);
        const rows = (results.data ?? []).filter((r) =>
          Object.values(r).some((v) => String(v ?? "").trim() !== "")
        );
        resolve({ headers, rows });
      },
      error: (err) => reject(err),
    });
  });
}

function normKey(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function pickCol(headers: string[], aliases: string[]): string | undefined {
  const normHeaders = headers.map((h) => ({ raw: h, key: normKey(h) }));
  for (const alias of aliases) {
    const target = normKey(alias);
    const exact = normHeaders.find((h) => h.key === target);
    if (exact) return exact.raw;
  }
  for (const alias of aliases) {
    const target = normKey(alias);
    // Short names must be a whole word: "cr" is inside "description" and "to" inside "total"
    const partial = normHeaders.find((h) =>
      target.length >= 4
        ? h.key.includes(target)
        : h.raw.toLowerCase().split(/[^a-z0-9]+/).includes(target)
    );
    if (partial) return partial.raw;
  }
  return undefined;
}

function parseNum(raw?: string): number {
  if (!raw) return 0;
  let cleaned = String(raw).trim();
  if (!cleaned || cleaned === "-" || cleaned === "--") return 0;
  // "500.00 Dr" and "(500.00)" both mean money out
  const isNeg = (cleaned.startsWith("(") && cleaned.endsWith(")")) || /\bdr\.?$/i.test(cleaned);
  cleaned = cleaned
    .replace(/\s*\b(dr|cr)\.?$/i, "")
    .replace(/[₹$,€£\s()]/g, "")
    .replace(/^([+-]?)(INR|AED|USD|EUR|GBP|CAD|SGD|Rs\.?)/i, "$1");
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return 0;
  return isNeg ? -Math.abs(num) : num;
}

function parseCurrency(raw: string | undefined, fallback: CurrencyCode): CurrencyCode {
  if (!raw) return fallback;
  const code = raw.trim().toUpperCase() as CurrencyCode;
  return code in CURRENCY_MAP ? code : fallback;
}

const NUMERIC_DATE = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4}|\d{2})(?!\d)/;

/**
 * True when the file writes the month first (01/25/2026). Most dates are ambiguous on their
 * own, so this looks at the whole column: one day above 12 settles the order for all rows.
 */
function usesMonthFirst(values: Array<string | undefined>): boolean {
  let monthFirst = false;
  for (const v of values) {
    const m = NUMERIC_DATE.exec(v?.trim() ?? "");
    if (!m) continue;
    if (Number(m[1]) > 12) return false;
    if (Number(m[2]) > 12) monthFirst = true;
  }
  return monthFirst;
}

/** Returns YYYY-MM-DD, or "" when the text isn't a real date. */
export function parseDateISO(raw?: string, monthFirst = false): string {
  const s = raw?.trim() ?? "";
  if (!s) return "";
  const build = (y: string, m: string, d: string) => {
    const iso = `${y.length === 2 ? `20${y}` : y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
    return isValidISODate(iso) ? iso : "";
  };

  const ymd = /^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})(?!\d)/.exec(s) ?? /^(\d{4})(\d{2})(\d{2})$/.exec(s);
  if (ymd) return build(ymd[1]!, ymd[2]!, ymd[3]!);

  const numeric = NUMERIC_DATE.exec(s);
  if (numeric) {
    const [, a, b, y] = numeric;
    return monthFirst || Number(b) > 12 ? build(y!, a!, b!) : build(y!, b!, a!);
  }

  // Written-out months: "12 Jan 2026", "12-Jan-26", "Jan 12, 2026"
  const shortYear = /^(\d{1,2})[\s\-/]([a-z]{3,9})[\s\-/,]+(\d{2})(?!\d)/i.exec(s);
  const parsed = new Date(
    shortYear ? `${shortYear[1]} ${shortYear[2]} 20${shortYear[3]}` : s.replace(/-/g, " ")
  );
  const iso = Number.isNaN(parsed.getTime()) ? "" : toLocalISODate(parsed);
  return isValidISODate(iso) ? iso : "";
}

function inferProductType(category: AssetClass): AssetProductType {
  switch (category) {
    case "equity": return "direct_stock";
    case "debt": return "bonds";
    case "real_estate": return "property";
    case "commodities": return "gold_etf";
    case "cash": return "savings_account";
    case "crypto": return "crypto_coin";
    case "alternatives": return "other";
    default: return "other";
  }
}

function parseAssetClass(raw: string | undefined, fallback: AssetClass): AssetClass {
  if (!raw) return fallback;
  const v = raw.trim().toLowerCase().replace(/\s+/g, "_");
  const valid: AssetClass[] = [
    "equity",
    "debt",
    "real_estate",
    "commodities",
    "cash",
    "crypto",
    "alternatives",
    "other",
  ];
  if (valid.includes(v as AssetClass)) return v as AssetClass;
  if (v.includes("stock") || v.includes("equity") || v.includes("mf") || v.includes("etf")) return "equity";
  if (v.includes("debt") || v.includes("bond") || v.includes("fd") || v.includes("ppf") || v.includes("epf")) return "debt";
  if (v.includes("gold") || v.includes("silver") || v.includes("commod")) return "commodities";
  if (v.includes("real") || v.includes("prop") || v.includes("reit")) return "real_estate";
  if (v.includes("cash") || v.includes("saving")) return "cash";
  if (v.includes("crypto")) return "crypto";
  return fallback;
}

export type DraftAsset = Omit<Asset, "id" | "createdAt" | "updatedAt">;
export type DraftTransaction = Omit<Transaction, "id" | "createdAt">;

export function mapAssetRows(
  table: ParsedTable,
  options: {
    maxRows: number;
    defaultCategory: AssetClass;
    defaultCurrency: CurrencyCode;
    sourceLabel: string;
  }
): PreviewResult<DraftAsset> {
  const { headers, rows } = table;
  const nameCol = pickCol(headers, ["name", "instrument", "securityname", "scheme", "fund", "stockname", "holding"]);
  const tickerCol = pickCol(headers, ["symbol", "ticker", "tradingsymbol", "isin", "code"]);
  const qtyCol = pickCol(headers, ["qty", "quantity", "units", "shares", "balanceqty", "freeqty"]);
  const avgCol = pickCol(headers, ["avgcost", "avgprice", "averageprice", "buyprice", "costprice", "purchaseprice", "averagecost"]);
  const ltpCol = pickCol(headers, ["ltp", "lastprice", "currentprice", "cmp", "nav", "marketprice", "closeprice", "price"]);
  const investedCol = pickCol(headers, ["investedamount", "invested", "costvalue", "buyvalue", "totalcost", "investedvalue"]);
  const valueCol = pickCol(headers, ["currentvalue", "marketvalue", "curval", "value", "presentvalue", "valuation"]);
  const classCol = pickCol(headers, ["assetclass", "category", "type", "class"]);
  const curCol = pickCol(headers, ["currency", "ccy", "curr"]);
  const dateCol = pickCol(headers, ["boughton", "purchasedate", "date"]);
  const notesCol = pickCol(headers, ["notes", "remarks", "comment"]);

  const warnings: string[] = [];
  if (!nameCol && !tickerCol) {
    warnings.push("Could not auto-detect a symbol or name column. Check your CSV header row.");
  }

  let workingRows = rows;
  if (rows.length > options.maxRows) {
    warnings.push(`File has ${rows.length} rows; trimmed to the ${options.maxRows}-row limit.`);
    workingRows = rows.slice(0, options.maxRows);
  }

  const items: DraftAsset[] = [];
  let skipped = 0;
  const monthFirst = dateCol ? usesMonthFirst(workingRows.map((r) => r[dateCol])) : false;

  for (const row of workingRows) {
    const rawName = (nameCol ? row[nameCol] : "")?.trim() || (tickerCol ? row[tickerCol] : "")?.trim() || "";
    const ticker = (tickerCol ? row[tickerCol] : "")?.trim() || undefined;
    if (!rawName) {
      skipped++;
      continue;
    }

    const qty = qtyCol ? parseNum(row[qtyCol]) : 0;
    const avgCost = avgCol ? parseNum(row[avgCol]) : 0;
    // With only one price column ("Avg. price") it's the cost, not the market price
    const ltp = ltpCol && ltpCol !== avgCol ? parseNum(row[ltpCol]) : 0;
    let invested = investedCol ? parseNum(row[investedCol]) : 0;
    let current = valueCol && valueCol !== investedCol ? parseNum(row[valueCol]) : 0;

    if (invested === 0 && qty > 0 && avgCost > 0) invested = Math.round(qty * avgCost * 100) / 100;
    if (current === 0 && qty > 0 && ltp > 0) current = Math.round(qty * ltp * 100) / 100;
    if (current === 0 && invested > 0) current = invested;
    if (invested === 0 && current > 0) invested = current;

    if (current === 0 && invested === 0) {
      skipped++;
      continue;
    }

    const category = parseAssetClass(classCol ? row[classCol] : undefined, options.defaultCategory);
    const currency = parseCurrency(curCol ? row[curCol] : undefined, options.defaultCurrency);
    const boughtOn = dateCol ? parseDateISO(row[dateCol], monthFirst) || undefined : undefined;
    const notes = (notesCol ? row[notesCol] : "")?.trim() || `Imported from ${options.sourceLabel}`;

    items.push({
      name: rawName,
      ticker,
      category,
      productType: inferProductType(category),
      currency,
      quantity: qty > 0 ? qty : undefined,
      // The cost per unit. The market price goes in lastUnitPrice.
      unitPrice:
        avgCost > 0
          ? avgCost
          : qty > 0 && invested > 0
          ? Math.round((invested / qty) * 10000) / 10000
          : undefined,
      ...(ltp > 0
        ? {
            lastUnitPrice: ltp,
            priceCurrency: currency,
            lastPriceSyncAt: new Date().toISOString(),
          }
        : {}),
      investedAmount: invested,
      currentValue: current,
      boughtOn,
      countInMonthly: true,
      tags: ["imported"],
      notes,
    });
  }

  return { items, skipped, warnings };
}

function parseTxType(raw?: string): TransactionType | null {
  if (!raw) return null;
  const v = raw.trim().toUpperCase().replace(/\.$/, "");
  if (["IN", "INCOME", "CR", "CREDIT", "DEPOSIT"].includes(v)) return "income";
  if (["OUT", "EXPENSE", "DR", "DEBIT", "WITHDRAWAL"].includes(v)) return "expense";
  if (["TRANSFER", "XFER", "TRF"].includes(v)) return "transfer";
  return null;
}

export function mapTransactionRows(
  table: ParsedTable,
  options: {
    mode: "bank" | "standard";
    maxRows: number;
    defaultAccountId: string;
    defaultCurrency: CurrencyCode;
    accounts: Account[];
    categories: Category[];
    rules: CategorisationRule[];
  }
): PreviewResult<DraftTransaction> {
  const { headers, rows } = table;
  const dateCol = pickCol(headers, ["date", "txndate", "trandate", "transactiondate", "valuedate", "starteddate", "postingdate"]);
  const descCol = pickCol(headers, ["description", "narration", "particulars", "transactionremarks", "remarks", "description1", "merchant", "memo", "details"]);
  const debitCol = pickCol(headers, ["debit", "withdrawal", "withdrawalamt", "dr", "debitamount", "outflow"]);
  const creditCol = pickCol(headers, ["credit", "deposit", "depositamt", "cr", "creditamount", "inflow"]);
  const amountCol = pickCol(headers, ["amount", "amt", "txnamount", "value", "cad"]);
  const typeCol = pickCol(headers, ["type", "txntype", "drcr", "direction"]);
  const catCol = pickCol(headers, ["category", "cat"]);
  const curCol = pickCol(headers, ["currency", "ccy", "curr"]);
  const accCol = pickCol(headers, ["account", "accountname"]);
  const fromCol = pickCol(headers, ["fromaccount", "from"]);
  const toCol = pickCol(headers, ["toaccount", "to"]);
  const notesCol = pickCol(headers, ["notes", "note", "reference", "refno"]);
  const tagsCol = pickCol(headers, ["tags", "tag", "labels"]);

  const warnings: string[] = [];
  if (!dateCol) warnings.push("No date column detected; blank dates will default to today.");
  if (!descCol) warnings.push("No narration/description column detected.");
  if (!amountCol && !debitCol && !creditCol) {
    warnings.push("Could not auto-detect amount, debit/withdrawal, or credit/deposit columns.");
  }

  let workingRows = rows;
  if (rows.length > options.maxRows) {
    warnings.push(`File has ${rows.length} rows; trimmed to the ${options.maxRows}-row limit.`);
    workingRows = rows.slice(0, options.maxRows);
  }

  const findAccountId = (raw?: string): string | undefined => {
    const v = raw?.trim().toLowerCase();
    if (!v) return undefined;
    return options.accounts.find(
      (a) => a.id.toLowerCase() === v || a.name.trim().toLowerCase() === v
    )?.id;
  };

  const findCategoryId = (raw: string | undefined, type: TransactionType): string | undefined => {
    if (type === "transfer") return undefined;
    const v = raw?.trim().toLowerCase();
    if (!v) return undefined;
    return options.categories.find(
      (c) =>
        c.type === type &&
        (c.id.toLowerCase() === v || c.name.trim().toLowerCase() === v)
    )?.id;
  };

  const items: DraftTransaction[] = [];
  const monthFirst = dateCol ? usesMonthFirst(workingRows.map((r) => r[dateCol])) : false;
  let undated = 0;
  let skipped = 0;
  let autoMatchedCount = 0;

  for (const row of workingRows) {
    const description = (descCol ? row[descCol] : "")?.trim() || "Imported entry";
    const parsedDate = dateCol ? parseDateISO(row[dateCol], monthFirst) : "";
    const date = parsedDate || todayISO();

    let amount = 0;
    let type: TransactionType | null = typeCol ? parseTxType(row[typeCol]) : null;
    // Banks call any payment to a person a transfer. The sign tells where the money went.
    if (options.mode === "bank" && type === "transfer") type = null;

    const debit = debitCol ? Math.abs(parseNum(row[debitCol])) : 0;
    const credit = creditCol ? Math.abs(parseNum(row[creditCol])) : 0;

    if (debit > 0 || credit > 0) {
      if (credit > 0 && debit === 0) {
        amount = credit;
        type = type ?? "income";
      } else {
        amount = debit;
        type = type ?? "expense";
      }
    } else if (amountCol) {
      const signed = parseNum(row[amountCol]);
      amount = Math.abs(signed);
      if (!type) {
        type = signed > 0 ? "income" : "expense";
      }
    }

    if (amount <= 0) {
      skipped++;
      continue;
    }

    if (dateCol && !parsedDate) undated++;

    const resolvedType: TransactionType = type ?? "expense";
    // A standard file without a currency uses that of the account the row belongs to
    const rowAccountId =
      findAccountId(row[(resolvedType === "transfer" ? fromCol : accCol) ?? ""]) ??
      options.defaultAccountId;
    const rowAccount = options.accounts.find((a) => a.id === rowAccountId);
    const currency = parseCurrency(
      curCol ? row[curCol] : undefined,
      options.mode === "standard" && rowAccount ? rowAccount.currency : options.defaultCurrency
    );
    let categoryId = findCategoryId(catCol ? row[catCol] : undefined, resolvedType);

    if (!categoryId && resolvedType !== "transfer") {
      const matched = matchCategorisationRule(description, resolvedType, options.rules);
      if (matched) {
        categoryId = matched.categoryId;
        autoMatchedCount++;
      }
    }

    const accountId =
      resolvedType === "transfer"
        ? undefined
        : findAccountId(accCol ? row[accCol] : undefined) ?? (options.defaultAccountId || undefined);
    const fromAccountId =
      resolvedType === "transfer"
        ? findAccountId(fromCol ? row[fromCol] : undefined) ?? (options.defaultAccountId || undefined)
        : undefined;
    const toAccountId =
      resolvedType === "transfer"
        ? findAccountId(toCol ? row[toCol] : undefined)
        : undefined;

    const tagsRaw = (tagsCol ? row[tagsCol] : "")?.trim();
    const tags = tagsRaw
      ? tagsRaw.split(";").map((t) => t.trim()).filter(Boolean)
      : ["imported"];
    const notes = (notesCol ? row[notesCol] : "")?.trim() || undefined;

    items.push({
      type: resolvedType,
      amount: Math.round(amount * 100) / 100,
      currency,
      date,
      categoryId,
      accountId,
      fromAccountId,
      toAccountId,
      description,
      tags,
      notes,
    });
  }

  if (undated > 0) {
    warnings.push(
      `${undated} ${undated === 1 ? "row has a date" : "rows have dates"} that could not be read, so today's date is used.`
    );
  }

  return { items, skipped, warnings, autoMatchedCount };
}
