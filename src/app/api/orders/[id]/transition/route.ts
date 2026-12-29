import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getToday } from "@/lib/config";
import {
  validateTransition,
  type ActiveStage,
  type OrderStage,
  type TransitionAction,
} from "@/lib/domain";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const orderId = Number(id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return NextResponse.json({ error: "Invalid order ID." }, { status: 400 });
  }

  let body: { actor?: unknown; action?: unknown; reason?: unknown };
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Request body must be a JSON object." }, { status: 400 });
    }
    body = parsed;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const actor = typeof body.actor === "string" ? body.actor.trim() : "";
  if (!actor) {
    return NextResponse.json(
      { error: "Your name (actor) is required to record this change." },
      { status: 400 }
    );
  }

  let transitionAction: TransitionAction;
  if (body.action === "ADVANCE") {
    transitionAction = { type: "ADVANCE" };
  } else if (body.action === "HOLD") {
    transitionAction = {
      type: "HOLD",
      reason: typeof body.reason === "string" ? body.reason : "",
    };
  } else if (body.action === "UNHOLD") {
    transitionAction = { type: "UNHOLD" };
  } else {
    return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  }

  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  const result = validateTransition(
    order.stage as OrderStage,
    order.heldFrom as ActiveStage | null,
    transitionAction
  );

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  const today = getToday();
  const note =
    transitionAction.type === "HOLD"
      ? `Reason: ${result.nextHoldReason}`
      : transitionAction.type === "UNHOLD"
      ? `Returned from hold to ${result.nextStage}`
      : null;

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.order.updateMany({
      where: { id: orderId, stage: order.stage },
      data: {
        stage: result.nextStage,
        heldFrom: result.nextHeldFrom,
        holdReason: result.nextHoldReason,
        stageSince: today,
      },
    });

    if (res.count === 0) {
      return null;
    }

    await tx.orderEvent.create({
      data: {
        orderId,
        actor,
        action: transitionAction.type,
        fromStage: order.stage,
        toStage: result.nextStage,
        note,
      },
    });

    return tx.order.findUnique({ where: { id: orderId } });
  });

  if (!updated) {
    return NextResponse.json(
      { error: "Order stage changed concurrently. Please refresh and try again." },
      { status: 409 }
    );
  }

  return NextResponse.json({ order: updated });
}
