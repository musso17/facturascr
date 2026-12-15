/**
 * Caja en bancos: parte del último saldo de cada extracto importado y suma o resta
 * solo lo registrado después de esa fecha. Así se parece a lo que muestra el banco,
 * en vez de reconstruir la caja desde cero con facturas y egresos.
 */
import type { BankTransaction } from './bank-types';
import { DEFAULT_ACCOUNT, accountOfTransaction, sameAccount } from './bank-accounts';

export interface AccountBalance {
  account: string;
  /** Fecha del último movimiento con saldo */
  asOf: string;
  balance: number;
}

export interface BankCash {
  accounts: AccountBalance[];
  /** Suma de los saldos de los extractos */
  statementTotal: number;
  /** Cobros registrados después del extracto de su cuenta */
  collectedAfter: number;
  /** Pagos registrados después del extracto, con medio de pago indicado */
  paidAfter: number;
  /** Pagos marcados después del extracto sin medio de pago: no se restan */
  unconfirmedPaid: number;
  unconfirmedCount: number;
  /** Saldo estimado hoy */
  total: number;
}

type CashInvoice = { id: string; paid: number; paymentDate?: string | null; paymentAccount?: string | null };
type CashExpense = {
  id: string;
  paidAmount: number;
  paymentDate?: string | null;
  paymentMethod?: string | null;
};

/** Último saldo de cada cuenta. Entre movimientos del mismo día, el último de la cadena de saldos. */
export function latestBalances(transactions: BankTransaction[]): AccountBalance[] {
  const byAccount = new Map<string, BankTransaction[]>();
  for (const tx of transactions) {
    if (tx.balance == null) continue;
    const account = accountOfTransaction(tx.accountName);
    const list = byAccount.get(account) ?? [];
    list.push(tx);
    byAccount.set(account, list);
  }
  const result: AccountBalance[] = [];
  for (const [account, list] of byAccount) {
    const lastDate = list.reduce((max, tx) => (tx.transactionDate > max ? tx.transactionDate : max), '');
    const sameDay = list.filter((tx) => tx.transactionDate === lastDate);
    const round = (n: number) => Math.round(n * 100) / 100;
    const openings = new Set(sameDay.map((tx) => round((tx.balance as number) - tx.amount)));
    // El último del día es el que ningún otro movimiento del día toma como saldo de partida
    const last = sameDay.find((tx) => !openings.has(round(tx.balance as number))) ?? sameDay[0];
    result.push({ account, asOf: lastDate, balance: last.balance as number });
  }
  return result.sort((a, b) => a.account.localeCompare(b.account));
}

export function buildBankCash(
  transactions: BankTransaction[],
  invoices: CashInvoice[],
  expenses: CashExpense[],
  reconciledInvoiceIds: Set<string>,
  reconciledExpenseIds: Set<string>,
): BankCash {
  const accounts = latestBalances(transactions);
  const statementTotal = accounts.reduce((s, a) => s + a.balance, 0);
  if (accounts.length === 0) {
    return {
      accounts,
      statementTotal: 0,
      collectedAfter: 0,
      paidAfter: 0,
      unconfirmedPaid: 0,
      unconfirmedCount: 0,
      total: 0,
    };
  }

  const latestCutoff = accounts.reduce((max, a) => (a.asOf > max ? a.asOf : max), '');
  const cutoffFor = (account: string | null | undefined) =>
    accounts.find((a) => sameAccount(a.account, account))?.asOf ?? latestCutoff;
  // Los egresos no guardan la cuenta: se pagan desde la cuenta principal
  const expenseCutoff = cutoffFor(DEFAULT_ACCOUNT);

  // Lo ya conciliado con un movimiento importado ya está dentro de algún saldo
  const collectedAfter = invoices
    .filter(
      (inv) =>
        inv.paid > 0 &&
        inv.paymentDate &&
        inv.paymentDate > cutoffFor(inv.paymentAccount) &&
        !reconciledInvoiceIds.has(inv.id),
    )
    .reduce((s, inv) => s + inv.paid, 0);

  const paidLater = expenses.filter(
    (e) =>
      e.paidAmount > 0 &&
      e.paymentDate &&
      e.paymentDate > expenseCutoff &&
      !reconciledExpenseIds.has(e.id),
  );
  // Sin medio de pago suele ser algo marcado como pagado tarde (pudo salir hace meses)
  const confirmed = paidLater.filter((e) => e.paymentMethod);
  const unconfirmed = paidLater.filter((e) => !e.paymentMethod);
  const paidAfter = confirmed.reduce((s, e) => s + e.paidAmount, 0);
  const unconfirmedPaid = unconfirmed.reduce((s, e) => s + e.paidAmount, 0);

  return {
    accounts,
    statementTotal,
    collectedAfter,
    paidAfter,
    unconfirmedPaid,
    unconfirmedCount: unconfirmed.length,
    total: statementTotal + collectedAfter - paidAfter,
  };
}

/**
 * IGV que falta pagar: meses después del último periodo pagado (IGV Justo permite
 * postergarlo hasta 3 meses), hasta el mes actual. Cada mes cuenta su IGV neto.
 */
export function pendingIgv(
  invoices: { issueDate: string; total: number; amount: number }[],
  expenses: { issueDate: string; igvAmount: number }[],
  lastPaidPeriod: string,
  today = new Date(),
) {
  const currentKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const months = new Map<string, number>();
  for (const inv of invoices) {
    const key = inv.issueDate.slice(0, 7);
    if (key > lastPaidPeriod && key <= currentKey) months.set(key, (months.get(key) ?? 0) + inv.total - inv.amount);
  }
  for (const e of expenses) {
    const key = e.issueDate.slice(0, 7);
    if (key > lastPaidPeriod && key <= currentKey) months.set(key, (months.get(key) ?? 0) - e.igvAmount);
  }
  const periods = [...months.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, igv]) => ({ period, igv: Math.max(0, igv) }));
  return { periods, total: periods.reduce((s, p) => s + p.igv, 0) };
}
