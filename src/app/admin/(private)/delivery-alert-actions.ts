"use server";
import { revalidatePath } from "next/cache";
import { verifySession } from "@/lib/auth/session";
import { clearDeliveryFailures } from "@/lib/delivery-failures";
import { errorLabel } from "@/lib/error-label";

export async function dismissDeliveryAlertAction(recipient: string) {
  await verifySession();
  try {
    await clearDeliveryFailures(recipient);
  } catch (err) {
    // No `cause`: Next logs what is thrown, and the raw error quotes the address.
    throw new Error(`Failed to dismiss a delivery alert: ${errorLabel(err)}`);
  }
  revalidatePath("/admin");
}
