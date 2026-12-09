import React, { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DocumentList, type DocumentRow } from "@/components/document-list";
import { api } from "@/lib/api";
import { colors } from "@/lib/theme";

export type DocumentScope = "originals" | "duplicates" | "review";

export interface ScopeOption {
  key: DocumentScope;
  label: string;
}

export default function DocumentsScreen({
  scope: initialScope,
  title,
  subtitle,
  emptyTitle,
  emptyHint,
  onOpen,
  scopes,
}: {
  scope: DocumentScope;
  title: string;
  subtitle: string;
  emptyTitle: string;
  emptyHint: string;
  onOpen?: (doc: DocumentRow) => void;
  scopes?: ScopeOption[];
}) {
  const insets = useSafeAreaInsets();
  const [scope, setScope] = useState<DocumentScope>(initialScope);
  const [docs, setDocs] = useState<DocumentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setScope(initialScope);
  }, [initialScope]);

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
    setLoading(true);
    setDocs([]);
    load();
  }, [load]);

  return (
    <View style={[styles.flex, { paddingTop: insets.top + 12 }]}>
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>
      {scopes && scopes.length > 1 ? (
        <View style={styles.tabs}>
          {scopes.map((s) => {
            const active = s.key === scope;
            return (
              <Pressable
                key={s.key}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setScope(s.key)}
                style={[styles.tab, active && styles.tabActive]}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {s.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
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
  tabs: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  tab: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  tabActive: {
    borderColor: `${colors.primary}88`,
    backgroundColor: `${colors.primary}1a`,
  },
  tabText: { color: colors.muted, fontSize: 12, fontWeight: "600" },
  tabTextActive: { color: colors.primary },
});
