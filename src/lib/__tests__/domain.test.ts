import { describe, it, expect } from "vitest";
import {
  addWorkingDays,
  calculateDueDate,
  getOrderStatusFlags,
  pickTopOrders,
  validateTransition,
  workingDaysBetween,
  type PrioritizableOrder,
} from "../domain";

describe("Working days & due dates", () => {
  it("counts working days skipping weekends", () => {
    // 2027-01-08 is Friday. +1 working day = Monday 2027-01-11
    expect(addWorkingDays("2027-01-08", 1)).toBe("2027-01-11");
    // Fingerprinting (3 working days) from Friday Jan 8 -> Wed Jan 13
    expect(calculateDueDate("2027-01-08", "FINGERPRINT")).toBe("2027-01-13");
  });

  it("handles weekend receivedOn (e.g. PT-1006 on Saturday 2027-01-02)", () => {
    // Day 1 is Monday 2027-01-04; 10 working days = Friday 2027-01-15
    expect(calculateDueDate("2027-01-02", "POLICE_CERT")).toBe("2027-01-15");
  });

  it("computes signed workingDaysBetween", () => {
    expect(workingDaysBetween("2027-01-11", "2027-01-11")).toBe(0);
    expect(workingDaysBetween("2027-01-11", "2027-01-13")).toBe(2);
    expect(workingDaysBetween("2027-01-11", "2027-01-08")).toBe(-1);
  });
});

describe("Late and At Risk flags (today = 2027-01-11)", () => {
  const today = "2027-01-11";

  it("marks overdue non-delivered orders as late", () => {
    const flags = getOrderStatusFlags({ stage: "SUBMITTED", dueDate: "2027-01-08" }, today);
    expect(flags.isLate).toBe(true);
    expect(flags.isAtRisk).toBe(false);
  });

  it("marks orders due today or within 2 working days as at risk", () => {
    expect(getOrderStatusFlags({ stage: "RECEIVED", dueDate: "2027-01-11" }, today).isAtRisk).toBe(true);
    expect(getOrderStatusFlags({ stage: "RECEIVED", dueDate: "2027-01-13" }, today).isAtRisk).toBe(true);
    expect(getOrderStatusFlags({ stage: "RECEIVED", dueDate: "2027-01-14" }, today).isAtRisk).toBe(false);
  });

  it("never marks DELIVERED orders as late or at risk", () => {
    const flags = getOrderStatusFlags({ stage: "DELIVERED", dueDate: "2027-01-01" }, today);
    expect(flags.isLate).toBe(false);
    expect(flags.isAtRisk).toBe(false);
  });
});

describe("Stage transitions", () => {
  it("advances one stage at a time", () => {
    const res = validateTransition("RECEIVED", null, { type: "ADVANCE" });
    expect(res).toEqual({
      ok: true,
      nextStage: "DOCS_CHECKED",
      nextHeldFrom: null,
      nextHoldReason: null,
    });
  });

  it("rejects advancing DELIVERED or ON_HOLD orders", () => {
    expect(validateTransition("DELIVERED", null, { type: "ADVANCE" }).ok).toBe(false);
    expect(validateTransition("ON_HOLD", "RECEIVED", { type: "ADVANCE" }).ok).toBe(false);
  });

  it("requires a non-empty reason to put an order on hold", () => {
    expect(validateTransition("SUBMITTED", null, { type: "HOLD", reason: "   " }).ok).toBe(false);
    expect(validateTransition("DELIVERED", null, { type: "HOLD", reason: "Test" }).ok).toBe(false);

    const okRes = validateTransition("SUBMITTED", null, { type: "HOLD", reason: "Missing signature" });
    expect(okRes).toEqual({
      ok: true,
      nextStage: "ON_HOLD",
      nextHeldFrom: "SUBMITTED",
      nextHoldReason: "Missing signature",
    });
  });

  it("returns to heldFrom when taken off hold", () => {
    const res = validateTransition("ON_HOLD", "DOCS_CHECKED", { type: "UNHOLD" });
    expect(res).toEqual({
      ok: true,
      nextStage: "DOCS_CHECKED",
      nextHeldFrom: null,
      nextHoldReason: null,
    });
    expect(validateTransition("RECEIVED", null, { type: "UNHOLD" }).ok).toBe(false);
  });
});

describe("Part 2: pickTopOrders", () => {
  it("excludes DELIVERED, ranks actionable before ON_HOLD, and respects earlier neededBy", () => {
    const orders: PrioritizableOrder[] = [
      {
        id: 1,
        reference: "PT-1",
        customerName: "A",
        service: "APOSTILLE",
        stage: "DELIVERED",
        stageSince: "2027-01-05",
        dueDate: "2027-01-05",
        neededBy: null,
      },
      {
        id: 2,
        reference: "PT-2",
        customerName: "B",
        service: "POLICE_CERT",
        stage: "ON_HOLD",
        stageSince: "2026-12-29",
        dueDate: "2027-01-06",
        neededBy: null,
      },
      {
        id: 3,
        reference: "PT-3",
        customerName: "C",
        service: "POLICE_CERT",
        stage: "RECEIVED",
        stageSince: "2027-01-08",
        dueDate: "2027-01-22",
        neededBy: "2027-01-12",
      },
      {
        id: 4,
        reference: "PT-4",
        customerName: "D",
        service: "FINGERPRINT",
        stage: "RECEIVED",
        stageSince: "2027-01-08",
        dueDate: "2027-01-13",
        neededBy: null,
      },
    ];

    const picked = pickTopOrders(orders, 10, "2027-01-11");
    expect(picked.map((p) => p.order.reference)).toEqual(["PT-3", "PT-4", "PT-2"]);
    expect(picked[0].effectiveDeadline).toBe("2027-01-12");
  });

  it("marks passed weekend neededBy as overdue rather than due today", () => {
    const orders: PrioritizableOrder[] = [
      {
        id: 1,
        reference: "PT-W",
        customerName: "Weekend",
        service: "POLICE_CERT",
        stage: "RECEIVED",
        stageSince: "2027-01-08",
        dueDate: "2027-01-22",
        neededBy: "2027-01-10", // Sunday before Monday 2027-01-11
      },
    ];
    const picked = pickTopOrders(orders, 10, "2027-01-11");
    expect(picked[0].priorityReason).toContain("overdue");
    expect(picked[0].priorityReason).not.toContain("Due today");
  });
});
