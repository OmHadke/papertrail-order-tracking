import { getToday } from "./config";

export type ServiceType = "POLICE_CERT" | "APOSTILLE" | "FINGERPRINT";

export type ActiveStage =
  | "RECEIVED"
  | "DOCS_CHECKED"
  | "SUBMITTED"
  | "ISSUED"
  | "DELIVERED";

export type OrderStage = ActiveStage | "ON_HOLD";

export const ACTIVE_STAGES: readonly ActiveStage[] = [
  "RECEIVED",
  "DOCS_CHECKED",
  "SUBMITTED",
  "ISSUED",
  "DELIVERED",
] as const;

export const SERVICE_TARGETS: Record<ServiceType, number> = {
  POLICE_CERT: 10,
  APOSTILLE: 7,
  FINGERPRINT: 3,
};

export const SERVICE_LABELS: Record<ServiceType, string> = {
  POLICE_CERT: "Police certificate",
  APOSTILLE: "Apostille",
  FINGERPRINT: "Fingerprinting",
};

export const STAGE_LABELS: Record<OrderStage, string> = {
  RECEIVED: "Received",
  DOCS_CHECKED: "Documents checked",
  SUBMITTED: "Submitted",
  ISSUED: "Issued",
  DELIVERED: "Delivered",
  ON_HOLD: "On hold",
};

export const CUSTOMER_STAGE_DESCRIPTIONS: Record<ActiveStage, string> = {
  RECEIVED: "We have received your order and it is queued for document review.",
  DOCS_CHECKED: "Your documents have been checked and are being prepared for submission.",
  SUBMITTED: "Your application has been submitted to the issuing authority.",
  ISSUED: "Your document has been issued and is being prepared for delivery.",
  DELIVERED: "Your document has been delivered.",
};

function parseUtcDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function formatUtcDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function isWorkingDay(date: Date): boolean {
  const day = date.getUTCDay();
  return day !== 0 && day !== 6;
}

/**
 * Adds N working days (Mon-Fri, ignoring public holidays) to a YYYY-MM-DD date.
 * Day 1 is the first working day after `startDateStr`.
 */
export function addWorkingDays(startDateStr: string, workingDays: number): string {
  const date = parseUtcDate(startDateStr);
  let remaining = workingDays;
  while (remaining > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (isWorkingDay(date)) {
      remaining--;
    }
  }
  return formatUtcDate(date);
}

/**
 * Returns signed working days from `fromDateStr` to `toDateStr`.
 * Positive if `toDateStr > fromDateStr`, 0 if equal, negative if `toDateStr < fromDateStr`.
 */
export function workingDaysBetween(fromDateStr: string, toDateStr: string): number {
  if (fromDateStr === toDateStr) return 0;
  const from = parseUtcDate(fromDateStr);
  const to = parseUtcDate(toDateStr);
  const step = to > from ? 1 : -1;
  let count = 0;
  const cursor = new Date(from.getTime());

  while (cursor.getTime() !== to.getTime()) {
    cursor.setUTCDate(cursor.getUTCDate() + step);
    if (isWorkingDay(cursor)) {
      count += step;
    }
  }
  return count;
}

export function calculateDueDate(receivedOn: string, service: ServiceType): string {
  return addWorkingDays(receivedOn, SERVICE_TARGETS[service]);
}

export interface OrderStatusFlags {
  isLate: boolean;
  isAtRisk: boolean;
  workingDaysRemaining: number;
}

/**
 * Late: dueDate < today AND stage !== DELIVERED.
 * At risk: not Late, stage !== DELIVERED, and dueDate is today or within the next 2 working days.
 */
export function getOrderStatusFlags(
  order: { stage: OrderStage; dueDate: string },
  today: string = getToday()
): OrderStatusFlags {
  const workingDaysRemaining = workingDaysBetween(today, order.dueDate);

  if (order.stage === "DELIVERED") {
    return { isLate: false, isAtRisk: false, workingDaysRemaining };
  }

  const isLate = order.dueDate < today;
  const isAtRisk = !isLate && workingDaysRemaining >= 0 && workingDaysRemaining <= 2;

  return { isLate, isAtRisk, workingDaysRemaining };
}

export type TransitionAction =
  | { type: "ADVANCE" }
  | { type: "HOLD"; reason: string }
  | { type: "UNHOLD" };

export type TransitionResult =
  | {
      ok: true;
      nextStage: OrderStage;
      nextHeldFrom: ActiveStage | null;
      nextHoldReason: string | null;
    }
  | { ok: false; error: string };

export function validateTransition(
  currentStage: OrderStage,
  heldFrom: ActiveStage | null,
  action: TransitionAction
): TransitionResult {
  if (action.type === "ADVANCE") {
    if (currentStage === "ON_HOLD") {
      return { ok: false, error: "Cannot advance an order while it is on hold. Take it off hold first." };
    }
    if (currentStage === "DELIVERED") {
      return { ok: false, error: "Order is already delivered." };
    }
    const idx = ACTIVE_STAGES.indexOf(currentStage);
    const nextStage = ACTIVE_STAGES[idx + 1];
    return {
      ok: true,
      nextStage,
      nextHeldFrom: null,
      nextHoldReason: null,
    };
  }

  if (action.type === "HOLD") {
    if (currentStage === "DELIVERED") {
      return { ok: false, error: "Cannot put a delivered order on hold." };
    }
    if (currentStage === "ON_HOLD") {
      return { ok: false, error: "Order is already on hold." };
    }
    const trimmedReason = action.reason.trim();
    if (!trimmedReason) {
      return { ok: false, error: "A reason is required to put an order on hold." };
    }
    return {
      ok: true,
      nextStage: "ON_HOLD",
      nextHeldFrom: currentStage,
      nextHoldReason: trimmedReason,
    };
  }

  if (action.type === "UNHOLD") {
    if (currentStage !== "ON_HOLD") {
      return { ok: false, error: "Order is not currently on hold." };
    }
    if (!heldFrom) {
      return { ok: false, error: "Cannot take order off hold: missing previous stage (heldFrom)." };
    }
    return {
      ok: true,
      nextStage: heldFrom,
      nextHeldFrom: null,
      nextHoldReason: null,
    };
  }

  return { ok: false, error: "Unknown action." };
}

export interface PrioritizableOrder {
  id: number;
  reference: string;
  customerName: string;
  service: ServiceType;
  stage: OrderStage;
  stageSince: string;
  dueDate: string;
  neededBy: string | null;
}

export interface PrioritizedOrder<T extends PrioritizableOrder = PrioritizableOrder> {
  order: T;
  effectiveDeadline: string;
  daysToEffectiveDeadline: number;
  priorityReason: string;
}

/**
 * Part 2: Picks the top N open orders for the operations lead at 9 am.
 * - Excludes DELIVERED orders.
 * - Ranks actionable orders (not ON_HOLD) ahead of ON_HOLD orders.
 * - Uses effectiveDeadline = min(slaDueDate, neededBy) when neededBy is set.
 * - Breaks ties by oldest stageSince (longest waiting in current stage).
 */
export function pickTopOrders<T extends PrioritizableOrder>(
  orders: T[],
  limit: number = 10,
  today: string = getToday()
): PrioritizedOrder<T>[] {
  const openOrders = orders.filter((o) => o.stage !== "DELIVERED");

  const scored = openOrders.map((order) => {
    const effectiveDeadline =
      order.neededBy && order.neededBy < order.dueDate ? order.neededBy : order.dueDate;
    const daysToEffectiveDeadline = workingDaysBetween(today, effectiveDeadline);
    const isUsingNeededBy = Boolean(order.neededBy && order.neededBy < order.dueDate);

    let priorityReason: string;
    if (order.stage === "ON_HOLD") {
      priorityReason = "On hold (blocked)";
    } else if (effectiveDeadline < today) {
      const overdue = Math.max(1, Math.abs(daysToEffectiveDeadline));
      priorityReason = `${overdue}d overdue${isUsingNeededBy ? " (customer deadline)" : ""}`;
    } else if (daysToEffectiveDeadline === 0) {
      priorityReason = `Due today${isUsingNeededBy ? " (customer deadline)" : ""}`;
    } else if (isUsingNeededBy) {
      priorityReason = `Customer needs in ${daysToEffectiveDeadline}d (before SLA)`;
    } else {
      priorityReason = `Due in ${daysToEffectiveDeadline} working day${daysToEffectiveDeadline === 1 ? "" : "s"}`;
    }

    return {
      order,
      effectiveDeadline,
      daysToEffectiveDeadline,
      priorityReason,
    };
  });

  scored.sort((a, b) => {
    // 1. Actionable orders first, ON_HOLD last
    const aHold = a.order.stage === "ON_HOLD" ? 1 : 0;
    const bHold = b.order.stage === "ON_HOLD" ? 1 : 0;
    if (aHold !== bHold) return aHold - bHold;

    // 2. Fewer working days until effective deadline
    if (a.daysToEffectiveDeadline !== b.daysToEffectiveDeadline) {
      return a.daysToEffectiveDeadline - b.daysToEffectiveDeadline;
    }

    // 3. Longest waiting in current stage (older stageSince first)
    if (a.order.stageSince !== b.order.stageSince) {
      return a.order.stageSince.localeCompare(b.order.stageSince);
    }

    // 4. Deterministic fallback by reference
    return a.order.reference.localeCompare(b.order.reference);
  });

  return scored.slice(0, limit);
}
