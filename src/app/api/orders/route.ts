import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getToday } from "@/lib/config";
import {
  getOrderStatusFlags,
  pickTopOrders,
  type OrderStage,
  type ServiceType,
} from "@/lib/domain";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const stageFilter = searchParams.get("stage");
  const alertFilter = searchParams.get("alert"); // "late" | "at_risk"
  const today = getToday();

  const rawOrders = await prisma.order.findMany({
    include: {
      history: {
        orderBy: { createdAt: "desc" },
      },
    },
    orderBy: { reference: "asc" },
  });

  const enriched = rawOrders.map((order) => {
    const flags = getOrderStatusFlags(
      { stage: order.stage as OrderStage, dueDate: order.dueDate },
      today
    );
    return {
      ...order,
      service: order.service as ServiceType,
      stage: order.stage as OrderStage,
      ...flags,
    };
  });

  const top10 = pickTopOrders(enriched, 10, today).map((item) => ({
    ...item.order,
    effectiveDeadline: item.effectiveDeadline,
    daysToEffectiveDeadline: item.daysToEffectiveDeadline,
    priorityReason: item.priorityReason,
  }));

  const filtered = enriched.filter((order) => {
    if (stageFilter && stageFilter !== "ALL" && order.stage !== stageFilter) {
      return false;
    }
    if (alertFilter === "late" && !order.isLate) {
      return false;
    }
    if (alertFilter === "at_risk" && !order.isAtRisk) {
      return false;
    }
    return true;
  });

  return NextResponse.json({
    today,
    orders: filtered,
    top10,
  });
}
