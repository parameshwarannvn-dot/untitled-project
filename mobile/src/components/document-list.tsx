import React from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Badge, Card, EmptyState, ErrorBox, Loading } from "@/components/ui";
import { api } from "@/lib/api";
import { categoryColor, colors, fmtDay, fmtSize } from "@/lib/theme";

export interface DocumentRow {
  id: string;
  name: string;
  ext: string;
  mime: string;
  size: number;
  doc_type: string | null;
  category: string;
  status: string;
  similarity: number | null;
  reason: string | null;
  expiry_date: string | null;
  risk_score: number | null;
  version_no: number;
  created_at: string;
}

export function DocumentList({
  documents,
  onOpen,
  onRefresh,
  refreshing,
  loading,
  error,
  emptyTitle,
  emptyHint,
}: {
  documents: DocumentRow[];
  onOpen?: (doc: DocumentRow) => void;
  onRefresh?: () => void;
  refreshing?: boolean;
  loading?: boolean;
  error?: string | null;
  emptyTitle: string;
  emptyHint?: string;
}) {
  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} />;
  if (!documents.length) {
    return <EmptyState title={emptyTitle} hint={emptyHint} />;
  }
  return (
    <FlatList
      data={documents}
      keyExtractor={(d) => d.id}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={!!refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
          />
        ) : undefined
      }
      contentContainerStyle={styles.list}
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open ${item.name}`}
          onPress={() => onOpen?.(item)}
        >
          <Card>
            <View style={styles.row}>
              <View style={styles.iconBox}>
                <Ionicons
                  name={item.ext === "pdf" ? "document-text" : "image"}
                  size={18}
                  color={colors.primary}
                />
              </View>
              <View style={styles.main}>
                <Text style={styles.name} numberOfLines={2}>
                  {item.name}
                </Text>
                <Text style={styles.meta} numberOfLines={1}>
                  {item.doc_type || "Unclassified"} · {fmtSize(item.size)} ·{" "}
                  {fmtDay(item.created_at)}
                </Text>
              </View>
            </View>
            <View style={styles.tagRow}>
              <Badge
                label={item.category}
                color={categoryColor(item.category)}
              />
              {item.similarity != null ? (
                <Badge
                  label={`${Math.round(item.similarity * 100)}% match`}
                  color={colors.sky}
                />
              ) : null}
              {item.version_no > 1 ? (
                <Badge label={`v${item.version_no}`} color={colors.muted} />
              ) : null}
              {item.risk_score != null && item.risk_score >= 55 ? (
                <Badge label="Risk flagged" color={colors.danger} />
              ) : null}
            </View>
            {item.reason ? (
              <Text style={styles.reason} numberOfLines={3}>
                {item.reason}
              </Text>
            ) : null}
          </Card>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, paddingBottom: 32 },
  row: { flexDirection: "row", alignItems: "center" },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: `${colors.primary}1a`,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  main: { flex: 1 },
  name: { color: colors.text, fontSize: 15, fontWeight: "600" },
  meta: { color: colors.faint, fontSize: 12, marginTop: 3 },
  tagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
  },
  reason: { color: colors.muted, fontSize: 12, marginTop: 10, lineHeight: 17 },
});
