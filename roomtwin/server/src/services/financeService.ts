import crypto from 'node:crypto';
import { PDFParse } from 'pdf-parse';
import { getDb } from '../db/database.js';
import { decryptSensitiveText, encryptSensitiveText } from '../security/crypto.js';
import { ImportedTransaction } from '../types/agents.js';

interface ParsedTxInput {
  transactionDate: string;
  description: string;
  debit: number;
  credit: number;
  balance: number | null;
}

const CATEGORY_RULES: Array<{ category: string; keywords: RegExp }> = [
  {
    category: 'Salary & Income',
    keywords: /\b(salary|payroll|stipend|freelance|dividend|interest\s+cr|refund|cashback|reimbursement)\b/i,
  },
  {
    category: 'Food & Dining',
    keywords: /\b(swiggy|zomato|ubereats|dominos|pizza|cafe|coffee|starbucks|restaurant|bakery|biryani|chai|mess|canteen|blinkit|zepto|instamart)\b/i,
  },
  {
    category: 'Groceries',
    keywords: /\b(bigbasket|dmart|reliance\s+smart|more\s+supermarket|grocery|supermarket|vegetables|fruits|dairy)\b/i,
  },
  {
    category: 'Transport & Travel',
    keywords: /\b(uber|ola|rapido|metro|irctc|railway|indigo|air\s*india|petrol|diesel|fuel|hpcl|bpcl|iocl|fastag|parking|bus)\b/i,
  },
  {
    category: 'Utilities & Bills',
    keywords: /\b(electricity|bescom|tata\s+power|jio|airtel|vodafone|vi\b|broadband|wifi|water\s+bill|gas\s+bill|recharge|mobile\s+bill)\b/i,
  },
  {
    category: 'Rent & Housing',
    keywords: /\b(rent|landlord|maintenance|society|nobroker|pg\s+rent|hostel)\b/i,
  },
  {
    category: 'Shopping',
    keywords: /\b(amazon|flipkart|myntra|ajio|nykaa|decathlon|ikea|croma|apple|retail|mart)\b/i,
  },
  {
    category: 'Subscriptions & Cloud',
    keywords: /\b(netflix|spotify|youtube|openai|anthropic|google\s+one|aws|vercel|github|notion|adobe|prime)\b/i,
  },
  {
    category: 'Education & Books',
    keywords: /\b(udemy|coursera|tuition|college|exam|books|bookstore|stationery|library)\b/i,
  },
  {
    category: 'Healthcare',
    keywords: /\b(pharmacy|apollo|pharmeasy|1mg|medplus|hospital|clinic|doctor|diagnostic|lab)\b/i,
  },
  {
    category: 'ATM & Cash',
    keywords: /\b(atm|cash\s+wdl|self\s+withdrawal)\b/i,
  },
];

export function classifyTransactionDescription(
  description: string,
  debit: number,
  credit: number
): { category: string; needsReview: boolean } {
  for (const rule of CATEGORY_RULES) {
    if (rule.keywords.test(description)) {
      return { category: rule.category, needsReview: false };
    }
  }

  if (credit > 0 && debit === 0) {
    if (/\b(neft|imps|upi|cr|deposit)\b/i.test(description)) {
      return { category: 'Incoming Transfer', needsReview: true };
    }
    return { category: 'Other Income', needsReview: true };
  }

  return { category: 'Uncategorized', needsReview: true };
}

function normalizeDateString(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (m) {
    return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (m) {
    const year = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${year}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }

  // DD Mon YYYY (e.g. 14 Nov 2026)
  const parsed = Date.parse(s);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }

  return null;
}

function parseAmount(raw: string | undefined): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[₹,\s]/g, '').replace(/Cr$/i, '').replace(/Dr$/i, '');
  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.abs(Number(num.toFixed(2))) : 0;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseCsvBankStatement(csvText: string): ParsedTxInput[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    throw new Error('CSV bank statement appears empty or missing transaction rows.');
  }

  // Locate header row within first 10 lines
  let headerIdx = 0;
  for (let i = 0; i < Math.min(lines.length, 10); i++) {
    const low = lines[i].toLowerCase();
    if (
      (low.includes('date') && (low.includes('desc') || low.includes('narr') || low.includes('partic'))) ||
      (low.includes('debit') || low.includes('credit') || low.includes('withdrawal') || low.includes('amount'))
    ) {
      headerIdx = i;
      break;
    }
  }

  const headers = parseCsvLine(lines[headerIdx]).map((h) => h.toLowerCase());
  const dateCol = headers.findIndex((h) => h.includes('date'));
  const descCol = headers.findIndex(
    (h) => h.includes('desc') || h.includes('narr') || h.includes('partic') || h.includes('remark')
  );
  const debitCol = headers.findIndex(
    (h) => h.includes('debit') || h.includes('withdraw') || h === 'dr'
  );
  const creditCol = headers.findIndex(
    (h) => h.includes('credit') || h.includes('deposit') || h === 'cr'
  );
  const amountCol = headers.findIndex((h) => h.includes('amount'));
  const typeCol = headers.findIndex((h) => h === 'type' || h.includes('dr/cr') || h.includes('txn type'));
  const balanceCol = headers.findIndex((h) => h.includes('balance') || h.includes('bal'));

  if (dateCol === -1 || descCol === -1) {
    throw new Error(
      'Could not detect Date and Description/Narration columns in the CSV statement.'
    );
  }

  const parsed: ParsedTxInput[] = [];
  for (let i = headerIdx + 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    if (cols.length <= Math.max(dateCol, descCol)) continue;

    const txDate = normalizeDateString(cols[dateCol] || '');
    const description = (cols[descCol] || '').trim();
    if (!txDate || !description) continue;

    let debit = 0;
    let credit = 0;

    if (debitCol !== -1 || creditCol !== -1) {
      debit = debitCol !== -1 ? parseAmount(cols[debitCol]) : 0;
      credit = creditCol !== -1 ? parseAmount(cols[creditCol]) : 0;
    } else if (amountCol !== -1) {
      const rawAmt = (cols[amountCol] || '').trim();
      const absAmt = parseAmount(rawAmt);
      const typeStr = typeCol !== -1 ? (cols[typeCol] || '').toLowerCase() : '';
      if (typeStr.includes('cr') || typeStr.includes('credit') || rawAmt.startsWith('+')) {
        credit = absAmt;
      } else if (typeStr.includes('dr') || typeStr.includes('debit') || rawAmt.startsWith('-')) {
        debit = absAmt;
      } else {
        debit = absAmt;
      }
    }

    if (debit === 0 && credit === 0) continue;

    const balance =
      balanceCol !== -1 && cols[balanceCol] ? parseAmount(cols[balanceCol]) : null;

    parsed.push({
      transactionDate: txDate,
      description,
      debit,
      credit,
      balance,
    });
  }

  return parsed;
}

export async function parsePdfBankStatement(pdfBuffer: Buffer): Promise<ParsedTxInput[]> {
  const parser = new PDFParse({ data: pdfBuffer });
  try {
    const textRes = await parser.getText();
    const lines = textRes.text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const parsed: ParsedTxInput[] = [];
    // Match lines beginning with DD/MM/YYYY, DD-MM-YYYY, or YYYY-MM-DD
    const lineRegex =
      /^(\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|\d{4}[-/]\d{1,2}[-/]\d{1,2})\s+(.+?)\s+([₹]?[\d,]+\.\d{2})\s*(Dr|Cr)?(?:\s+([₹]?[\d,]+\.\d{2}))?$/i;

    for (const line of lines) {
      const m = line.match(lineRegex);
      if (!m) continue;
      const txDate = normalizeDateString(m[1]);
      if (!txDate) continue;

      const description = m[2].trim();
      const firstAmt = parseAmount(m[3]);
      const drCr = (m[4] || '').toLowerCase();
      const secondAmt = m[5] ? parseAmount(m[5]) : null;

      let debit = 0;
      let credit = 0;
      let balance: number | null = secondAmt;

      if (drCr === 'cr') {
        credit = firstAmt;
      } else if (drCr === 'dr') {
        debit = firstAmt;
      } else if (/\b(salary|refund|deposit|interest|credit)\b/i.test(description)) {
        credit = firstAmt;
      } else {
        debit = firstAmt;
      }

      parsed.push({
        transactionDate: txDate,
        description,
        debit,
        credit,
        balance,
      });
    }

    return parsed;
  } finally {
    await parser.destroy();
  }
}

function mapTxRow(r: Record<string, unknown>): ImportedTransaction {
  return {
    id: String(r.id),
    accountReference: decryptSensitiveText(String(r.account_reference)),
    transactionDate: String(r.transaction_date),
    description: decryptSensitiveText(String(r.description)),
    debit: Number(r.debit || 0),
    credit: Number(r.credit || 0),
    currency: String(r.currency || 'INR'),
    category: String(r.category || 'Uncategorized'),
    needsReview: Boolean(r.needs_review),
    isDuplicate: Boolean(r.is_duplicate),
    balance: r.balance !== null && r.balance !== undefined ? Number(r.balance) : null,
    sourceDocumentId: String(r.source_document_id),
    createdAt: String(r.created_at),
  };
}

export function getAllTransactions(): ImportedTransaction[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM imported_transactions ORDER BY transaction_date DESC, created_at DESC')
    .all();
  return rows.map(mapTxRow);
}

export async function importBankStatement(input: {
  buffer: Buffer;
  filename: string;
  mimeType: string;
  accountReference?: string;
}): Promise<{
  sourceDocumentId: string;
  importedCount: number;
  duplicateCount: number;
  needsReviewCount: number;
  transactions: ImportedTransaction[];
}> {
  const isPdf =
    input.mimeType.includes('pdf') || input.filename.toLowerCase().endsWith('.pdf');
  const parsed = isPdf
    ? await parsePdfBankStatement(input.buffer)
    : parseCsvBankStatement(input.buffer.toString('utf8'));

  if (parsed.length === 0) {
    throw new Error(
      'No valid transactions could be extracted from the uploaded statement. Ensure it is a CSV or digitally readable PDF.'
    );
  }

  const db = getDb();
  const sourceDocumentId = `stmt_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const accountRef = (input.accountReference || input.filename).trim();

  // Existing transactions for duplicate detection
  const existing = getAllTransactions();
  const existingKeys = new Set(
    existing.map(
      (t) =>
        `${t.transactionDate}|${t.description.toLowerCase()}|${t.debit.toFixed(2)}|${t.credit.toFixed(
          2
        )}`
    )
  );

  const insertStmt = db.prepare(`
    INSERT INTO imported_transactions (
      id, account_reference, transaction_date, description, debit, credit,
      currency, category, needs_review, is_duplicate, balance, source_document_id, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'INR', ?, ?, ?, ?, ?, ?)
  `);

  let duplicateCount = 0;
  let needsReviewCount = 0;
  const insertedIds: string[] = [];

  for (const item of parsed) {
    const key = `${item.transactionDate}|${item.description.toLowerCase()}|${item.debit.toFixed(
      2
    )}|${item.credit.toFixed(2)}`;
    const isDuplicate = existingKeys.has(key);
    existingKeys.add(key);

    if (isDuplicate) duplicateCount++;

    const { category, needsReview } = classifyTransactionDescription(
      item.description,
      item.debit,
      item.credit
    );
    if (needsReview) needsReviewCount++;

    const id = `tx_${crypto.randomUUID().slice(0, 10)}`;
    insertStmt.run(
      id,
      encryptSensitiveText(accountRef),
      item.transactionDate,
      encryptSensitiveText(item.description),
      item.debit,
      item.credit,
      category,
      needsReview ? 1 : 0,
      isDuplicate ? 1 : 0,
      item.balance,
      sourceDocumentId,
      now
    );
    insertedIds.push(id);
  }

  const created = getAllTransactions().filter((t) => insertedIds.includes(t.id));
  return {
    sourceDocumentId,
    importedCount: created.length,
    duplicateCount,
    needsReviewCount,
    transactions: created,
  };
}

export function updateTransactionCategory(
  txId: string,
  category: string
): ImportedTransaction | null {
  const db = getDb();
  const res = db
    .prepare('UPDATE imported_transactions SET category = ?, needs_review = 0 WHERE id = ?')
    .run(category.trim(), txId);
  if (Number(res.changes) === 0) return null;
  const row = db.prepare('SELECT * FROM imported_transactions WHERE id = ?').get(txId);
  return row ? mapTxRow(row) : null;
}

export function deleteTransactionsBySource(sourceDocumentId: string): number {
  const db = getDb();
  const res = db
    .prepare('DELETE FROM imported_transactions WHERE source_document_id = ?')
    .run(sourceDocumentId);
  return Number(res.changes);
}

export function clearAllTransactions(): number {
  const db = getDb();
  const res = db.prepare('DELETE FROM imported_transactions').run();
  return Number(res.changes);
}

/**
 * 100% Deterministic financial arithmetic (no LLM math). Default currency: INR.
 */
export function getFinancialSummary(monthFilter?: string) {
  const all = getAllTransactions();
  const nonDuplicates = all.filter((t) => !t.isDuplicate);

  const filtered = monthFilter
    ? nonDuplicates.filter((t) => t.transactionDate.startsWith(monthFilter))
    : nonDuplicates;

  let totalIncome = 0;
  let totalExpenditure = 0;
  const byCategory: Record<string, { total: number; count: number; transactionIds: string[] }> = {};
  const byMonth: Record<string, { income: number; expenditure: number; net: number }> = {};

  for (const tx of nonDuplicates) {
    const m = tx.transactionDate.slice(0, 7);
    if (!byMonth[m]) byMonth[m] = { income: 0, expenditure: 0, net: 0 };
    byMonth[m].income = Number((byMonth[m].income + tx.credit).toFixed(2));
    byMonth[m].expenditure = Number((byMonth[m].expenditure + tx.debit).toFixed(2));
    byMonth[m].net = Number((byMonth[m].income - byMonth[m].expenditure).toFixed(2));
  }

  for (const tx of filtered) {
    totalIncome = Number((totalIncome + tx.credit).toFixed(2));
    totalExpenditure = Number((totalExpenditure + tx.debit).toFixed(2));

    if (tx.debit > 0) {
      if (!byCategory[tx.category]) {
        byCategory[tx.category] = { total: 0, count: 0, transactionIds: [] };
      }
      byCategory[tx.category].total = Number((byCategory[tx.category].total + tx.debit).toFixed(2));
      byCategory[tx.category].count += 1;
      byCategory[tx.category].transactionIds.push(tx.id);
    }
  }

  const netCashFlow = Number((totalIncome - totalExpenditure).toFixed(2));

  const largestCategories = Object.entries(byCategory)
    .map(([category, info]) => ({
      category,
      total: info.total,
      count: info.count,
      percentage:
        totalExpenditure > 0 ? Number(((info.total / totalExpenditure) * 100).toFixed(1)) : 0,
      transactionIds: info.transactionIds,
    }))
    .sort((a, b) => b.total - a.total);

  // Detect recurring transactions across normalized descriptions
  const merchantGroups: Record<
    string,
    { count: number; totalDebit: number; totalCredit: number; sampleDescription: string }
  > = {};
  for (const tx of nonDuplicates) {
    const norm = tx.description
      .toLowerCase()
      .replace(/\d+/g, '')
      .replace(/[^a-z\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 32);
    if (!norm) continue;
    if (!merchantGroups[norm]) {
      merchantGroups[norm] = {
        count: 0,
        totalDebit: 0,
        totalCredit: 0,
        sampleDescription: tx.description,
      };
    }
    merchantGroups[norm].count += 1;
    merchantGroups[norm].totalDebit = Number((merchantGroups[norm].totalDebit + tx.debit).toFixed(2));
    merchantGroups[norm].totalCredit = Number(
      (merchantGroups[norm].totalCredit + tx.credit).toFixed(2)
    );
  }

  const recurringTransactions = Object.values(merchantGroups)
    .filter((g) => g.count >= 2)
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);

  const monthlyTrends = Object.entries(byMonth)
    .map(([month, stats]) => ({ month, ...stats }))
    .sort((a, b) => a.month.localeCompare(b.month));

  const needsReview = filtered.filter((t) => t.needsReview);
  const duplicates = all.filter((t) => t.isDuplicate);

  return {
    currency: 'INR',
    monthFilter: monthFilter || 'all',
    transactionCount: filtered.length,
    totalIncome,
    totalExpenditure,
    netCashFlow,
    largestCategories,
    monthlyTrends,
    recurringTransactions,
    needsReviewCount: needsReview.length,
    duplicateCount: duplicates.length,
    transactions: filtered,
  };
}
