import { DocumentsView } from "@/components/app/documents-view";

export const dynamic = "force-dynamic";

export default function DuplicatesPage() {
  return <DocumentsView mode="duplicates" />;
}
