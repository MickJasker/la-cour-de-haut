"use server";
import { revalidatePath } from "next/cache";
import { verifySession } from "@/lib/auth/session";
import { clearDeliveryFailures } from "@/lib/delivery-failures";
import { errorLabel } from "@/lib/error-label";

export type DismissActionState = { success: boolean; error: string | null };

export async function dismissDeliveryAlertAction(
  recipient: string,
): Promise<DismissActionState> {
  await verifySession();
  try {
    await clearDeliveryFailures(recipient);
  } catch (err) {
    // Not rethrown: Next would log the raw error, which quotes the address.
    console.error("Failed to dismiss a delivery alert:", errorLabel(err));
    return {
      success: false,
      error: "Afhandelen mislukt. Probeer het opnieuw.",
    };
  }
  revalidatePath("/admin");
  return { success: true, error: null };
}
