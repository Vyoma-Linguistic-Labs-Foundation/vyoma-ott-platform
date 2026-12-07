import prisma from '@/lib/prisma';
import { formatInvoiceNumber, getIndianFinancialYear } from '@/lib/invoice';

type QueryClient = {
  $queryRaw: typeof prisma.$queryRaw;
};

/**
 * Atomically allocates the next unbroken sequential invoice number for an Indian Financial Year
 * (e.g., OTT/26-27/00001). Safe under concurrent requests and immune to void/delete gaps.
 */
export async function allocateNextInvoiceNumber(
  client: QueryClient = prisma,
  invoiceDate: Date = new Date()
): Promise<string> {
  const fy = getIndianFinancialYear(invoiceDate);
  const rows = await client.$queryRaw<Array<{ lastNumber: number }>>`
    INSERT INTO "InvoiceSequence" ("financialYear", "lastNumber", "updatedAt")
    VALUES (${fy}, 1, NOW())
    ON CONFLICT ("financialYear")
    DO UPDATE SET "lastNumber" = "InvoiceSequence"."lastNumber" + 1, "updatedAt" = NOW()
    RETURNING "lastNumber"
  `;
  const seq = Number(rows[0]?.lastNumber || 1);
  return formatInvoiceNumber(fy, seq);
}
