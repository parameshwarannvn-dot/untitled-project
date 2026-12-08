import React, { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DocumentList, type DocumentRow } from "@/components/document-list";
import { api } from "@/lib/api";
import { colors } from "@/lib/theme";

export default function DocumentsScreen({
  scope,
  title,
  subtitle,
  emptyTitle,
  emptyHint,
  onOpen,
}: {
  scope: "originals" | "duplicates" | "review";
  title: string;
  subtitle: string;
  emptyTitle: string;
  emptyHint: string;
  onOpen?: (doc: DocumentRow) => void;
}) {
  const insets = useSafeAreaInsets();
  const [docs, setDocs] = useState<DocumentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const data = await api<{ documents: DocumentRow[] }>(
        `/api/documents?scope=${scope}`,
      );
      setDocs(data.documents ?? []);
    } catch (e: any) {
      setError(e?.message || "Could not load documents");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [scope]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <View style={[styles.flex, { paddingTop: insets.top + 12 }]}>
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>
      <DocumentList
        documents={docs}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={() => {
          setRefreshing(true);
          load();
        }}
        onOpen={onOpen}
        emptyTitle={emptyTitle}
        emptyHint={emptyHint}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: 16, paddingBottom: 12 },
  title: { color: colors.text, fontSize: 22, fontWeight: "800" },
  subtitle: { color: colors.muted, fontSize: 13, marginTop: 4 },
});
