import { verifySession } from "@/lib/auth/session";
import { listDocuments } from "@/lib/documents/documents";
import { DocumentList, UploadForm } from "./documents-client";
import { getBaseUrl } from "@/lib/base-url";

export default async function DocumentsAdminPage() {
  await verifySession();
  const docs = await listDocuments();

  const appUrl = getBaseUrl();

  return (
    <main className="min-h-screen p-8">
      <div className="mx-auto max-w-3xl space-y-8">
        <div>
          <h1 className="text-2xl font-semibold">Documenten</h1>
          <p className="mt-1 text-sm text-stone-500">
            Upload een PDF en deel de link met gasten via e-mail. De link blijft
            hetzelfde, ook als je het bestand later vervangt.
          </p>
        </div>

        <section className="space-y-4">
          <h2 className="text-lg font-medium">Document toevoegen</h2>
          <UploadForm />
        </section>

        <section className="space-y-4">
          <h2 className="text-lg font-medium">Documenten</h2>
          <DocumentList docs={docs} appUrl={appUrl} />
        </section>
      </div>
    </main>
  );
}
