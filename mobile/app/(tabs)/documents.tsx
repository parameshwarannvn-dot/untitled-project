import React from "react";
import { useRouter } from "expo-router";
import DocumentsScreen from "@/screens/DocumentsScreen";
import type { DocumentRow } from "@/components/document-list";

export default function DocumentsTab() {
  const router = useRouter();

  return (
    <DocumentsScreen
      scope="originals"
      scopes={[
        { key: "originals", label: "Originals" },
        { key: "duplicates", label: "Duplicates" },
        { key: "review", label: "Review" },
      ]}
      title="Documents"
      subtitle="Your originals, duplicates and files awaiting review."
      emptyTitle="No documents yet"
      emptyHint="Scan or upload a document and it will appear here and on the web dashboard."
      onOpen={(doc: DocumentRow) => router.push(`/document/${doc.id}`)}
    />
  );
}
