"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  History,
  ListFilter,
  PauseCircle,
  PlayCircle,
  Sparkles,
} from "lucide-react";

type OrderStage =
  | "RECEIVED"
  | "DOCS_CHECKED"
  | "SUBMITTED"
  | "ISSUED"
  | "DELIVERED"
  | "ON_HOLD";

type ServiceType = "POLICE_CERT" | "APOSTILLE" | "FINGERPRINT";

interface OrderEvent {
  id: number;
  actor: string;
  action: string;
  fromStage: string;
  toStage: string;
  note: string | null;
  createdAt: string;
}

interface Order {
  id: number;
  reference: string;
  customerName: string;
  email: string;
  service: ServiceType;
  receivedOn: string;
  stage: OrderStage;
  stageSince: string;
  neededBy: string | null;
  heldFrom: string | null;
  holdReason: string | null;
  dueDate: string;
  isLate: boolean;
  isAtRisk: boolean;
  workingDaysRemaining: number;
  history: OrderEvent[];
  priorityReason?: string;
  effectiveDeadline?: string;
}

const SERVICE_LABELS: Record<ServiceType, string> = {
  POLICE_CERT: "Police certificate",
  APOSTILLE: "Apostille",
  FINGERPRINT: "Fingerprinting",
};

const STAGE_LABELS: Record<OrderStage, string> = {
  RECEIVED: "Received",
  DOCS_CHECKED: "Documents checked",
  SUBMITTED: "Submitted",
  ISSUED: "Issued",
  DELIVERED: "Delivered",
  ON_HOLD: "On hold",
};

export default function OperationsDashboard() {
  const [today, setToday] = useState("2027-01-11");
  const [orders, setOrders] = useState<Order[]>([]);
  const [top10, setTop10] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"all" | "top10">("all");
  const [stageFilter, setStageFilter] = useState("ALL");
  const [alertFilter, setAlertFilter] = useState("ALL");

  const [actorName, setActorName] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [holdTargetId, setHoldTargetId] = useState<number | null>(null);
  const [holdReason, setHoldReason] = useState("");
  const [historyOrder, setHistoryOrder] = useState<Order | null>(null);

  useEffect(() => {
    const saved = window.localStorage.getItem("papertrail_actor");
    if (saved) setActorName(saved);
  }, []);

  const handleActorChange = (val: string) => {
    setActorName(val);
    window.localStorage.setItem("papertrail_actor", val);
  };

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (stageFilter !== "ALL") params.set("stage", stageFilter);
      if (alertFilter !== "ALL") params.set("alert", alertFilter);

      const res = await fetch(`/api/orders?${params.toString()}`);
      const data = await res.json();
      setToday(data.today);
      setOrders(data.orders ?? []);
      setTop10(data.top10 ?? []);
    } catch {
      setErrorMsg("Failed to load orders.");
    } finally {
      setLoading(false);
    }
  }, [stageFilter, alertFilter]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const runTransition = async (
    orderId: number,
    action: "ADVANCE" | "HOLD" | "UNHOLD",
    reason?: string
  ) => {
    setErrorMsg(null);
    if (!actorName.trim()) {
      setErrorMsg("Please enter your name in the 'Operator Name' box before making changes.");
      return;
    }

    const res = await fetch(`/api/orders/${orderId}/transition`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ actor: actorName, action, reason }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error ?? "Action failed.");
      return;
    }

    setHoldTargetId(null);
    setHoldReason("");
    await fetchOrders();
  };

  const displayedOrders = viewMode === "top10" ? top10 : orders;

  const lateCount = orders.filter((o) => o.isLate).length;
  const atRiskCount = orders.filter((o) => o.isAtRisk).length;
  const onHoldCount = orders.filter((o) => o.stage === "ON_HOLD").length;
  const openCount = orders.filter((o) => o.stage !== "DELIVERED").length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              PaperTrail Operations
            </h1>
            <p className="text-sm text-slate-500">
              Simulated Today: <span className="font-mono font-medium text-slate-700">{today}</span>
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <label htmlFor="actor" className="text-sm font-medium text-slate-700">
                Operator Name:
              </label>
              <input
                id="actor"
                type="text"
                value={actorName}
                onChange={(e) => handleActorChange(e.target.value)}
                placeholder="e.g. Maya"
                className="rounded-md border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <Link
              href="/status"
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Customer Status Page
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-6 space-y-6">
        {/* KPI Cards */}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium uppercase text-slate-500">Open Orders</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{openCount}</p>
          </div>
          <div className="rounded-lg border border-red-200 bg-red-50 p-4">
            <p className="text-xs font-medium uppercase text-red-700">Late</p>
            <p className="mt-1 text-2xl font-bold text-red-700">{lateCount}</p>
          </div>
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
            <p className="text-xs font-medium uppercase text-amber-700">At Risk (≤2d)</p>
            <p className="mt-1 text-2xl font-bold text-amber-700">{atRiskCount}</p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium uppercase text-slate-500">On Hold</p>
            <p className="mt-1 text-2xl font-bold text-slate-700">{onHoldCount}</p>
          </div>
        </div>

        {errorMsg && (
          <div className="flex items-center justify-between rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
            <span>{errorMsg}</span>
            <button onClick={() => setErrorMsg(null)} className="font-semibold underline">
              Dismiss
            </button>
          </div>
        )}

        {/* Controls */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setViewMode("all")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium ${
                viewMode === "all"
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              <ListFilter className="h-4 w-4" />
              All Orders
            </button>
            <button
              onClick={() => setViewMode("top10")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium ${
                viewMode === "top10"
                  ? "bg-blue-600 text-white"
                  : "bg-blue-50 text-blue-700 hover:bg-blue-100"
              }`}
            >
              <Sparkles className="h-4 w-4" />
              9 AM Top 10 Queue
            </button>
          </div>

          {viewMode === "all" && (
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value)}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              >
                <option value="ALL">All Stages</option>
                <option value="RECEIVED">Received</option>
                <option value="DOCS_CHECKED">Documents checked</option>
                <option value="SUBMITTED">Submitted</option>
                <option value="ISSUED">Issued</option>
                <option value="DELIVERED">Delivered</option>
                <option value="ON_HOLD">On hold</option>
              </select>

              <select
                value={alertFilter}
                onChange={(e) => setAlertFilter(e.target.value)}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              >
                <option value="ALL">All Alerts</option>
                <option value="late">Late only</option>
                <option value="at_risk">At risk only</option>
              </select>
            </div>
          )}
        </div>

        {/* Orders Table */}
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Ref</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Service</th>
                <th className="px-4 py-3">Stage</th>
                <th className="px-4 py-3">Due Date</th>
                <th className="px-4 py-3">Status</th>
                {viewMode === "top10" && <th className="px-4 py-3">Why Picked</th>}
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    Loading orders...
                  </td>
                </tr>
              ) : displayedOrders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    No orders match the current filters.
                  </td>
                </tr>
              ) : (
                displayedOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-medium text-slate-900">
                      {order.reference}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{order.customerName}</div>
                      <div className="text-xs text-slate-500">{order.email}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {SERVICE_LABELS[order.service]}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-800">
                        {STAGE_LABELS[order.stage]}
                      </span>
                      {order.stage === "ON_HOLD" && (
                        <div className="mt-1 text-xs text-slate-500">
                          From: {order.heldFrom ? STAGE_LABELS[order.heldFrom as OrderStage] : "Unknown"}
                          {order.holdReason ? ` • ${order.holdReason}` : " • (No reason recorded)"}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">
                      <div>SLA: {order.dueDate}</div>
                      {order.neededBy && (
                        <div className="text-blue-700">Needs: {order.neededBy}</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {order.stage === "DELIVERED" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Delivered
                        </span>
                      ) : order.isLate ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-800">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Late ({Math.abs(order.workingDaysRemaining)}d)
                        </span>
                      ) : order.isAtRisk ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                          <Clock className="h-3.5 w-3.5" />
                          At Risk ({order.workingDaysRemaining}d)
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                          On Track ({order.workingDaysRemaining}d)
                        </span>
                      )}
                    </td>
                    {viewMode === "top10" && (
                      <td className="px-4 py-3 text-xs font-medium text-blue-700">
                        {order.priorityReason}
                      </td>
                    )}
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {order.stage !== "DELIVERED" && order.stage !== "ON_HOLD" && (
                          <>
                            <button
                              onClick={() => runTransition(order.id, "ADVANCE")}
                              className="inline-flex items-center gap-1 rounded bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-700"
                            >
                              Advance <ArrowRight className="h-3 w-3" />
                            </button>
                            <button
                              onClick={() => {
                                setHoldTargetId(order.id);
                                setHoldReason("");
                              }}
                              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <PauseCircle className="h-3 w-3" />
                              Hold
                            </button>
                          </>
                        )}
                        {order.stage === "ON_HOLD" && (
                          <button
                            onClick={() => runTransition(order.id, "UNHOLD")}
                            className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-500"
                          >
                            <PlayCircle className="h-3 w-3" />
                            Unhold
                          </button>
                        )}
                        <button
                          onClick={() => setHistoryOrder(order)}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-100"
                          title="View order history"
                        >
                          <History className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {holdTargetId === order.id && (
                        <div className="mt-2 flex items-center justify-end gap-2">
                          <input
                            type="text"
                            value={holdReason}
                            onChange={(e) => setHoldReason(e.target.value)}
                            placeholder="Reason for hold..."
                            className="w-48 rounded border border-slate-300 px-2 py-1 text-xs"
                          />
                          <button
                            onClick={() => runTransition(order.id, "HOLD", holdReason)}
                            className="rounded bg-amber-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-amber-500"
                          >
                            Confirm
                          </button>
                          <button
                            onClick={() => setHoldTargetId(null)}
                            className="text-xs text-slate-500 hover:underline"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </main>

      {/* History Modal */}
      {historyOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-lg bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-lg font-semibold text-slate-900">
                History: {historyOrder.reference}
              </h2>
              <button
                onClick={() => setHistoryOrder(null)}
                className="text-sm text-slate-500 hover:text-slate-800"
              >
                Close
              </button>
            </div>
            <div className="mt-4 max-h-80 space-y-3 overflow-y-auto">
              {historyOrder.history.length === 0 ? (
                <p className="text-sm text-slate-500">No changes recorded in app yet.</p>
              ) : (
                historyOrder.history.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-md border border-slate-200 bg-slate-50 p-3 text-sm"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-900">
                        {ev.fromStage} → {ev.toStage}
                      </span>
                      <span className="text-xs text-slate-500">
                        {new Date(ev.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-slate-600">
                      By <span className="font-medium">{ev.actor}</span> ({ev.action})
                      {ev.note ? ` — ${ev.note}` : ""}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
