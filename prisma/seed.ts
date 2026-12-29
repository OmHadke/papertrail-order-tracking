import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { calculateDueDate, type ServiceType } from "../src/lib/domain";

const prisma = new PrismaClient();

interface RawOrder {
  reference: string;
  customerName: string;
  email: string;
  service: ServiceType;
  receivedOn: string;
  stage: string;
  stageSince: string;
  neededBy: string | null;
  heldFrom: string | null;
  holdReason: string | null;
}

async function main() {
  const filePath = path.join(process.cwd(), "orders.json");
  const raw = fs.readFileSync(filePath, "utf-8");
  const orders: RawOrder[] = JSON.parse(raw);

  for (const item of orders) {
    const normalizedEmail = item.email.trim().toLowerCase();
    const dueDate = calculateDueDate(item.receivedOn, item.service);

    await prisma.order.upsert({
      where: { reference: item.reference },
      update: {},
      create: {
        reference: item.reference,
        customerName: item.customerName.trim(),
        email: normalizedEmail,
        service: item.service,
        receivedOn: item.receivedOn,
        stage: item.stage,
        stageSince: item.stageSince,
        neededBy: item.neededBy,
        heldFrom: item.heldFrom,
        holdReason: item.holdReason,
        dueDate,
      },
    });
  }

  console.log(`Seeded ${orders.length} orders from orders.json.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
