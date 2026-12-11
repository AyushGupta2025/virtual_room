import { useEffect, useState } from 'react';
import {
  CalendarCheck,
  CheckCircle,
  CurrencyInr,
  Plus,
  ShieldCheck,
  Trash,
  UploadSimple,
  Warning,
  X,
} from '@phosphor-icons/react';
import { AgentTask, FinanceDashboard } from '../../types/agents';
import {
  clearFinanceDataApi,
  createTaskApi,
  deleteTaskApi,
  fetchDailyPlan,
  fetchFinanceDashboard,
  fetchTasks,
  importBankStatementFile,
  updateTaskApi,
  updateTransactionCategoryApi,
} from '../../services/agentApi';

export function TasksWorkspaceModal({ onClose }: { onClose: () => void }) {
  const [tasks, setTasks] = useState<AgentTask[]>([]);
  const [filter, setFilter] = useState<'all' | 'pending' | 'completed' | 'overdue'>('all');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('study');
  const [priority, setPriority] = useState<AgentTask['priority']>('medium');
  const [deadline, setDeadline] = useState(new Date().toISOString().slice(0, 10));
  const [dailyPlan, setDailyPlan] = useState<{
    date: string;
    totalPending: number;
    overdueCount: number;
    schedule: Array<{ slot: string; title: string; priority: string; isOverdue: boolean }>;
  } | null>(null);

  const load = async () => {
    const [t, p] = await Promise.all([fetchTasks(), fetchDailyPlan()]);
    setTasks(t);
    setDailyPlan(p);
  };

  useEffect(() => {
    void load();
  }, []);

  const today = new Date().toISOString().slice(0, 10);
  const filtered = tasks.filter((t) => {
    if (filter === 'pending') return t.status === 'pending' || t.status === 'in_progress';
    if (filter === 'completed') return t.status === 'completed';
    if (filter === 'overdue') {
      return t.status !== 'completed' && Boolean(t.deadline && t.deadline < today);
    }
    return true;
  });

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await createTaskApi({
      title: title.trim(),
      category,
      priority,
      deadline: deadline || null,
    });
    setTitle('');
    await load();
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#11161d] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <CalendarCheck size={18} className="text-teal-400" />
            <h2 className="text-sm font-semibold text-white">Task & Planning Manager Workspace</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 md:grid-cols-3 text-xs">
          <div className="space-y-3 md:col-span-2">
            <form onSubmit={handleAdd} className="flex flex-wrap gap-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Add new task..."
                className="min-w-48 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-slate-100"
              />
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-slate-200"
              >
                <option value="study">Study</option>
                <option value="work">Work</option>
                <option value="project">Project</option>
                <option value="personal">Personal</option>
              </select>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as AgentTask['priority'])}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-slate-200"
              >
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-slate-200"
              />
              <button
                type="submit"
                className="flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 font-semibold text-white hover:bg-teal-500"
              >
                <Plus size={13} weight="bold" />
                <span>Add</span>
              </button>
            </form>

            <div className="flex gap-1.5">
              {(['all', 'pending', 'completed', 'overdue'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`rounded-md px-2.5 py-1 capitalize ${
                    filter === f
                      ? 'bg-teal-600 text-white font-semibold'
                      : 'bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              {filtered.length === 0 ? (
                <p className="rounded-lg border border-slate-800 bg-slate-900/40 p-4 text-slate-400">
                  No tasks match this filter.
                </p>
              ) : (
                filtered.map((task) => {
                  const isOverdue =
                    task.status !== 'completed' && Boolean(task.deadline && task.deadline < today);
                  return (
                    <div
                      key={task.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={async () => {
                            await updateTaskApi(task.id, {
                              status: task.status === 'completed' ? 'pending' : 'completed',
                            });
                            await load();
                          }}
                          className={
                            task.status === 'completed' ? 'text-emerald-400' : 'text-slate-500 hover:text-teal-400'
                          }
                        >
                          <CheckCircle size={17} weight={task.status === 'completed' ? 'fill' : 'regular'} />
                        </button>
                        <div className="min-w-0">
                          <p
                            className={`truncate font-medium ${
                              task.status === 'completed' ? 'line-through text-slate-500' : 'text-slate-100'
                            }`}
                          >
                            {task.title}
                          </p>
                          <div className="flex items-center gap-2 text-[10px] text-slate-400">
                            <span className="uppercase text-teal-400">{task.priority}</span>
                            <span>{task.category}</span>
                            {task.deadline && (
                              <span className={isOverdue ? 'text-rose-400 font-semibold' : ''}>
                                Due {task.deadline} {isOverdue ? '(OVERDUE)' : ''}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteTaskApi(task.id);
                          await load();
                        }}
                        className="text-slate-500 hover:text-rose-400"
                      >
                        <Trash size={14} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Daily Plan side panel */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <h3 className="font-semibold text-slate-100">Daily Plan ({dailyPlan?.date || today})</h3>
            <p className="mt-1 text-[11px] text-slate-400">
              Pending: {dailyPlan?.totalPending ?? 0} · Overdue: {dailyPlan?.overdueCount ?? 0}
            </p>
            <div className="mt-3 space-y-2">
              {!dailyPlan?.schedule.length ? (
                <p className="text-slate-500">Add pending tasks to generate a schedule.</p>
              ) : (
                dailyPlan.schedule.map((slot, idx) => (
                  <div key={idx} className="rounded-lg border border-slate-800 bg-slate-950/70 p-2">
                    <span className="font-mono text-[10px] text-teal-400">{slot.slot}</span>
                    <p className="mt-0.5 font-medium text-slate-200">{slot.title}</p>
                    <span className="text-[10px] uppercase text-slate-400">{slot.priority}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const FINANCE_CATEGORIES = [
  'Food & Dining',
  'Groceries',
  'Transport & Travel',
  'Utilities & Bills',
  'Rent & Housing',
  'Shopping',
  'Subscriptions & Cloud',
  'Education & Books',
  'Healthcare',
  'Salary & Income',
  'Incoming Transfer',
  'ATM & Cash',
  'Uncategorized',
];

export function FinanceWorkspaceModal({ onClose }: { onClose: () => void }) {
  const [dashboard, setDashboard] = useState<FinanceDashboard | null>(null);
  const [month, setMonth] = useState('all');
  const [accountRef, setAccountRef] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async (m = month) => {
    const data = await fetchFinanceDashboard(m);
    setDashboard(data);
  };

  useEffect(() => {
    void load();
  }, [month]);

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await importBankStatementFile(file, accountRef || undefined);
      setStatusMsg(
        `Imported ${res.importedCount} transaction(s) (${res.duplicateCount} duplicate(s) flagged, ${res.needsReviewCount} marked for review).`
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Statement import failed.');
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#11161d] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <CurrencyInr size={18} className="text-teal-400" />
            <h2 className="text-sm font-semibold text-white">
              Personal Finance Manager (Read-Only · INR)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          {/* Security notice */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-950/20 px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-emerald-200">
              <ShieldCheck size={16} className="shrink-0 text-emerald-400" />
              <span>
                Read-only analysis & encrypted local storage. No transfers, payments, or banking
                credentials are permitted. All arithmetic is deterministic.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={accountRef}
                onChange={(e) => setAccountRef(e.target.value)}
                placeholder="Account label (optional)"
                className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-100"
              />
              <label className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 font-semibold text-white hover:bg-teal-500">
                <UploadSimple size={13} weight="bold" />
                <span>{isUploading ? 'Parsing...' : 'Import CSV / PDF Statement'}</span>
                <input
                  type="file"
                  accept=".csv,.pdf,text/csv,application/pdf"
                  onChange={handleImport}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {statusMsg && (
            <div className="rounded-lg border border-teal-500/40 bg-teal-950/30 px-3 py-2 text-teal-200">
              {statusMsg}
            </div>
          )}
          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-rose-200">
              {error}
            </div>
          )}

          {/* Filter & Clear bar */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-slate-400">Month:</span>
              <select
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-slate-100"
              >
                <option value="all">All Imported Months</option>
                {(dashboard?.monthlyTrends || []).map((m) => (
                  <option key={m.month} value={m.month}>
                    {m.month}
                  </option>
                ))}
              </select>
            </div>
            {dashboard && dashboard.transactionCount > 0 && (
              <button
                type="button"
                onClick={async () => {
                  await clearFinanceDataApi();
                  await load();
                }}
                className="flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-rose-300 hover:bg-rose-500/20"
              >
                <Trash size={13} />
                <span>Delete All Financial Data</span>
              </button>
            )}
          </div>

          {/* KPI Cards */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <span className="text-[10px] text-slate-400">Total Income</span>
              <p className="mt-1 font-mono text-base font-bold text-emerald-400">
                ₹{(dashboard?.totalIncome || 0).toLocaleString('en-IN')}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <span className="text-[10px] text-slate-400">Total Expenditure</span>
              <p className="mt-1 font-mono text-base font-bold text-rose-400">
                ₹{(dashboard?.totalExpenditure || 0).toLocaleString('en-IN')}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <span className="text-[10px] text-slate-400">Net Cash Flow</span>
              <p className="mt-1 font-mono text-base font-bold text-sky-300">
                ₹{(dashboard?.netCashFlow || 0).toLocaleString('en-IN')}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <span className="text-[10px] text-slate-400">Review / Duplicates</span>
              <p className="mt-1 font-mono text-base font-bold text-amber-300">
                {dashboard?.needsReviewCount || 0} / {dashboard?.duplicateCount || 0}
              </p>
            </div>
          </div>

          {/* Category Breakdown + Monthly Trends */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
              <h3 className="mb-2 font-semibold text-slate-200">Largest Expenditure Categories</h3>
              {!dashboard?.largestCategories.length ? (
                <p className="text-slate-500">Import a statement to view category totals.</p>
              ) : (
                <div className="space-y-2">
                  {dashboard.largestCategories.map((c) => (
                    <div key={c.category}>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-200">{c.category}</span>
                        <span className="font-mono text-slate-300">
                          ₹{c.total.toLocaleString('en-IN')} ({c.percentage}%)
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full bg-teal-500"
                          style={{ width: `${Math.min(100, c.percentage)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
              <h3 className="mb-2 font-semibold text-slate-200">Monthly Trends & Recurring</h3>
              {!dashboard?.monthlyTrends.length ? (
                <p className="text-slate-500">No monthly trends yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {dashboard.monthlyTrends.map((m) => (
                    <div
                      key={m.month}
                      className="flex justify-between rounded border border-slate-800 bg-slate-950/60 px-2.5 py-1.5 font-mono text-[11px]"
                    >
                      <span className="text-slate-300">{m.month}</span>
                      <span className="text-emerald-400">+₹{m.income.toLocaleString('en-IN')}</span>
                      <span className="text-rose-400">-₹{m.expenditure.toLocaleString('en-IN')}</span>
                    </div>
                  ))}
                </div>
              )}
              {dashboard && dashboard.recurringTransactions.length > 0 && (
                <div className="mt-3">
                  <p className="mb-1 text-[10px] font-semibold uppercase text-slate-400">
                    Recurring Merchants
                  </p>
                  <div className="space-y-1">
                    {dashboard.recurringTransactions.slice(0, 4).map((r, i) => (
                      <div key={i} className="flex justify-between text-[11px] text-slate-300">
                        <span className="truncate">{r.sampleDescription}</span>
                        <span className="ml-2 shrink-0 font-mono text-teal-300">
                          {r.count}× (₹{(r.totalDebit || r.totalCredit).toLocaleString('en-IN')})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Transactions Table */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <h3 className="mb-2 font-semibold text-slate-200">
              Supporting Transactions ({dashboard?.transactions.length || 0})
            </h3>
            <div className="max-h-64 overflow-y-auto">
              <table className="w-full text-left text-[11px]">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-1.5 pr-2">Date</th>
                    <th className="py-1.5 pr-2">Description</th>
                    <th className="py-1.5 pr-2">Category</th>
                    <th className="py-1.5 pr-2 text-right">Debit (₹)</th>
                    <th className="py-1.5 text-right">Credit (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {(dashboard?.transactions || []).map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-1.5 pr-2 font-mono text-slate-400">{tx.transactionDate}</td>
                      <td className="py-1.5 pr-2 text-slate-200">
                        <div className="flex items-center gap-1.5">
                          <span>{tx.description}</span>
                          {tx.needsReview && (
                            <span
                              title="Uncertain category — please verify"
                              className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1 py-0.5 text-[9px] text-amber-300"
                            >
                              <Warning size={10} /> Review
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-1.5 pr-2">
                        <select
                          value={tx.category}
                          onChange={async (e) => {
                            await updateTransactionCategoryApi(tx.id, e.target.value);
                            await load();
                          }}
                          className="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-[10px] text-slate-200"
                        >
                          {FINANCE_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-1.5 pr-2 text-right font-mono text-rose-300">
                        {tx.debit > 0 ? tx.debit.toLocaleString('en-IN') : '—'}
                      </td>
                      <td className="py-1.5 text-right font-mono text-emerald-300">
                        {tx.credit > 0 ? tx.credit.toLocaleString('en-IN') : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
