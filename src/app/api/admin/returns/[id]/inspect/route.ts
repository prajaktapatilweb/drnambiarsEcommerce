import mongoose from "mongoose";
import { NextRequest } from "next/server";
import {
  apiError,
  apiJson,
  handleRouteError,
  isValidObjectId,
} from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { connectToDatabase } from "@/lib/db";
import { logger } from "@/lib/logger";
import { requireRole } from "@/lib/rbac";
import { adminReturnInspectSchema } from "@/lib/validators/orders";
import { Batch, InventoryMovement, ReturnRequest } from "@/models";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(
    req,
    "super_admin",
    "store_admin",
    "order_shipping_staff"
  );
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return apiError("INVALID_ID", "Invalid return request ID.", 400, auth.requestId);
  }

  try {
    const rawBody: unknown = await req.json();
    const input = adminReturnInspectSchema.parse(rawBody);

    await connectToDatabase();

    let restockedUnits = 0;
    let orderNumber = "";
    let previousStatus = "";

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const doc = await ReturnRequest.findById(id).session(session);
        if (!doc) {
          throw new Error("RETURN_NOT_FOUND");
        }
        if (doc.status !== "received") {
          throw new Error(`INVALID_STATUS:${doc.status}`);
        }

        orderNumber = doc.orderNumber;
        previousStatus = doc.status;
        const now = new Date();
        const createdMovementIds: mongoose.Types.ObjectId[] = [];

        // Only restock inventory after explicit admin inspection approval (inspected_restocked),
        // and strictly guard against duplicate stock movements via restockCompleted flag.
        if (input.outcome === "inspected_restocked" && !doc.restockCompleted) {
          const restockReason = `return_restock:${doc._id.toString()}`;
          const existingMovement = await InventoryMovement.findOne({
            orderId: doc.orderId,
            type: "restock",
            reason: restockReason,
          })
            .session(session)
            .lean();

          if (!existingMovement) {
            const committedMovements = await InventoryMovement.find({
              orderId: doc.orderId,
              type: "commit",
            })
              .session(session)
              .lean();

            for (const commit of committedMovements) {
              const qtyToRestore = Math.abs(commit.qtyDelta);
              if (qtyToRestore <= 0) continue;

              await Batch.updateOne(
                { _id: commit.batchId },
                { $inc: { stockQty: qtyToRestore } },
                { session }
              );

              const [mv] = await InventoryMovement.create(
                [
                  {
                    productId: commit.productId,
                    variantId: commit.variantId,
                    batchId: commit.batchId,
                    type: "restock",
                    qtyDelta: qtyToRestore,
                    reservedDelta: 0,
                    orderId: doc.orderId,
                    reservationId: commit.reservationId,
                    actor: auth.session.userId,
                    reason: restockReason,
                  },
                ],
                { session }
              );
              createdMovementIds.push(mv!._id);
              restockedUnits += qtyToRestore;
            }
          }

          doc.restockCompleted = true;
          doc.restockMovementIds = createdMovementIds;
        }

        doc.status = input.outcome;
        doc.inspectionNotes = input.inspectionNotes;
        doc.inspectedBy = auth.session.userId;
        doc.inspectedAt = now;
        await doc.save({ session });
      });
    } catch (err: unknown) {
      if (err instanceof Error && err.message === "RETURN_NOT_FOUND") {
        return apiError("NOT_FOUND", "Return request not found.", 404, auth.requestId);
      }
      if (err instanceof Error && err.message.startsWith("INVALID_STATUS:")) {
        return apiError(
          "BUSINESS_RULE_ERROR",
          `Return request must be "received" before inspection (current: "${err.message.split(":")[1]}").`,
          422,
          auth.requestId
        );
      }
      throw err;
    } finally {
      await session.endSession();
    }

    await recordAuditLog({
      actorUserId: auth.session.userId,
      actorRole: auth.session.role,
      action: `return.${input.outcome}`,
      entityType: "return_request",
      entityId: id,
      requestId: auth.requestId,
      summary: `Inspected return for order ${orderNumber}: ${input.outcome} (restocked ${restockedUnits} units)`,
      before: { status: previousStatus },
      after: { status: input.outcome, restockedUnits },
    });

    logger.info(
      {
        event: "return_inspected",
        orderNumber,
        returnRequestId: id,
        outcome: input.outcome,
        restockedUnits,
        actorRole: auth.session.role,
        requestId: auth.requestId,
      },
      "Return quality inspection recorded"
    );

    return apiJson({
      id,
      orderNumber,
      status: input.outcome,
      restockedUnits,
    });
  } catch (error: unknown) {
    return handleRouteError(error, auth.requestId);
  }
}
