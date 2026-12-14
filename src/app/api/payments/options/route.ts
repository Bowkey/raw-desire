import { NextResponse } from "next/server";

export async function GET() {
  const flexId = process.env.CCBILL_FLEX_ID;
  const clientSubacc = process.env.CCBILL_CLIENT_SUBACC;
  const clientAccnum = process.env.CCBILL_CLIENT_ACCNUM;
  const encryptionKey = process.env.CCBILL_ENCRYPTION_KEY;
  const webhookSecret = process.env.CCBILL_WEBHOOK_SECRET;
  const cardPaymentAvailable = Boolean(
    flexId &&
      clientSubacc &&
      clientAccnum &&
      encryptionKey &&
      webhookSecret &&
      /^[\w-]{1,100}$/.test(flexId) &&
      /^\d{1,10}$/.test(clientSubacc),
  );

  return NextResponse.json({ cardPaymentAvailable });
}
