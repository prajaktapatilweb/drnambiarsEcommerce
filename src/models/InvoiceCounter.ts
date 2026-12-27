import mongoose, { Schema, type Model, type ClientSession } from "mongoose";

export interface IInvoiceCounter {
  _id: string;
  seq: number;
  updatedAt: Date;
}

const InvoiceCounterSchema = new Schema<IInvoiceCounter>(
  {
    _id: { type: String, required: true },
    seq: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: Number.isInteger,
    },
  },
  {
    timestamps: { createdAt: false, updatedAt: true },
    versionKey: false,
    collection: "counters",
  }
);

export const InvoiceCounter: Model<IInvoiceCounter> =
  (mongoose.models.InvoiceCounter as Model<IInvoiceCounter> | undefined) ??
  mongoose.model<IInvoiceCounter>("InvoiceCounter", InvoiceCounterSchema);

/**
 * Returns Indian financial year string for a date, e.g. "2026_27".
 */
export function getIndianFinancialYearKey(date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1; // 1..12
  const startYear = month >= 4 ? year : year - 1;
  const endShort = String((startYear + 1) % 100).padStart(2, "0");
  return `${startYear}_${endShort}`;
}

/**
 * Atomically increments and returns the next sequence number for the given counter key.
 */
export async function nextCounterSequence(
  counterKey: string,
  session?: ClientSession
): Promise<number> {
  const doc = await InvoiceCounter.findOneAndUpdate(
    { _id: counterKey },
    { $inc: { seq: 1 } },
    { new: true, upsert: true, session }
  ).lean();

  if (!doc || !Number.isInteger(doc.seq)) {
    throw new Error(`Failed to allocate sequence for counter ${counterKey}`);
  }
  return doc.seq;
}

export async function allocateOrderNumber(session?: ClientSession): Promise<string> {
  const fy = getIndianFinancialYearKey();
  const seq = await nextCounterSequence(`order_${fy}`, session);
  return `DN-${fy.replace("_", "-")}-${String(seq).padStart(6, "0")}`;
}

export async function allocateInvoiceNumber(session?: ClientSession): Promise<string> {
  const fy = getIndianFinancialYearKey();
  const seq = await nextCounterSequence(`invoice_${fy}`, session);
  return `INV-${fy.replace("_", "-")}-${String(seq).padStart(6, "0")}`;
}

export async function allocateCreditNoteNumber(session?: ClientSession): Promise<string> {
  const fy = getIndianFinancialYearKey();
  const seq = await nextCounterSequence(`credit_note_${fy}`, session);
  return `CN-${fy.replace("_", "-")}-${String(seq).padStart(6, "0")}`;
}
