import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getToday } from "@/lib/config";
import {
  ACTIVE_STAGES,
  CUSTOMER_STAGE_DESCRIPTIONS,
  SERVICE_LABELS,
  STAGE_LABELS,
  type ActiveStage,
  type OrderStage,
  type ServiceType,
} from "@/lib/domain";

export async function POST(request: NextRequest) {
  let body: { reference?: unknown; email?: unknown };
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }
    body = parsed;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const reference =
    typeof body.reference === "string" ? body.reference.trim().toUpperCase() : "";
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";

  if (!reference || !email) {
    return NextResponse.json(
      { error: "Please enter both your order reference and email address." },
      { status: 400 }
    );
  }

  const order = await prisma.order.findUnique({
    where: { reference },
  });

  if (!order || order.email.trim().toLowerCase() !== email) {
    return NextResponse.json(
      { error: "No order found matching that reference and email." },
      { status: 404 }
    );
  }

  const today = getToday();
  const stage = order.stage as OrderStage;
  const service = order.service as ServiceType;
  const isOnHold = stage === "ON_HOLD";
  const isLate = stage !== "DELIVERED" && order.dueDate < today;
  const effectiveStage = (isOnHold ? order.heldFrom : stage) as ActiveStage | null;
  const currentIdx = effectiveStage ? ACTIVE_STAGES.indexOf(effectiveStage) : -1;

  let statusMessage: string;
  if (isOnHold) {
    statusMessage =
      "Your order is currently paused while we wait for additional information. Our team will reach out if anything is needed from you.";
  } else if (isLate) {
    statusMessage = `${CUSTOMER_STAGE_DESCRIPTIONS[stage as ActiveStage]} Your order is taking longer than expected, and our team is actively working on it.`;
  } else {
    statusMessage = CUSTOMER_STAGE_DESCRIPTIONS[stage as ActiveStage];
  }

  const expectedBy = isOnHold || isLate ? null : order.dueDate;

  const steps = ACTIVE_STAGES.map((s, idx) => ({
    key: s,
    label: STAGE_LABELS[s],
    state:
      currentIdx === -1
        ? "upcoming"
        : idx < currentIdx
        ? "completed"
        : idx === currentIdx
        ? isOnHold
          ? "paused"
          : "current"
        : "upcoming",
  }));

  return NextResponse.json({
    reference: order.reference,
    customerName: order.customerName,
    serviceLabel: SERVICE_LABELS[service],
    stageLabel: STAGE_LABELS[stage],
    statusMessage,
    receivedOn: order.receivedOn,
    expectedBy,
    isOnHold,
    steps,
  });
}
