import React, { useCallback, useEffect, useState } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  Pressable,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Badge, Card, ErrorBox, Loading, SectionTitle, Stat } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { categoryColor, colors, fmtDay, fmtSize, relative } from "@/lib/theme";

interface Stats {
  total: number;
  originals: number;
  duplicates: number;
  similar: number;
  review: number;
  suspicious: number;
  storage: number;
  comparisons: number;
  daily: { day: string; originals: number; duplicates: number; total: number }[];
  byType: { type: string; count: number }[];
  recent: {
    id: string;
    name: string;
    category: string;
    doc_type: string | null;
    similarity: number | null;
    created_at: string;
    size: number;
    risk_score: number | null;
  }[];
}

export default function DashboardScreen() {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const data = await api<Stats>("/api/stats");
      setStats(data);
    } catch (e: any) {
      setError(e?.message || "Could not load the dashboard");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <Loading label="Loading your vault…" />;
  if (error && !stats) {
    return (
      <View style={styles.padded}>
        <ErrorBox message={error} />
        <Pressable onPress={load}>
          <Text style={styles.retry}>Tap to retry</Text>
        </Pressable>
      </View>
    );
  }
  if (!stats) return null;

  const maxDay = Math.max(
    1,
    ...stats.daily.map((d) => d.total),
  );

  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[
        styles.container,
        { paddingTop: insets.top + 12, paddingBottom: 32 },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            load();
          }}
          tintColor={colors.primary}
        />
      }
    >
      <Text style={styles.hello}>
        Hello, {user?.name?.split(" ")[0] || "there"}
      </Text>
      <Text style={styles.sub}>Your shared document vault at a glance</Text>

      <Card style={styles.statsCard}>
        <View style={styles.statRow}>
          <Stat label="Documents" value={stats.total} />
          <Stat label="Originals" value={stats.originals} tone={colors.success} />
          <Stat label="Duplicates" value={stats.duplicates} tone={colors.danger} />
        </View>
        <View style={styles.divider} />
        <View style={styles.statRow}>
          <Stat label="Similar" value={stats.similar} tone={colors.warning} />
          <Stat label="Review" value={stats.review} tone={colors.sky} />
          <Stat label="Flagged" value={stats.suspicious} tone={colors.danger} />
        </View>
        <View style={styles.divider} />
        <View style={styles.statRow}>
          <Stat label="Comparisons" value={stats.comparisons} />
          <Stat label="Storage" value={fmtSize(stats.storage)} />
        </View>
      </Card>

      <SectionTitle>Last 14 days</SectionTitle>
      <Card>
        {stats.daily.length === 0 ? (
          <Text style={styles.mutedText}>No uploads recorded yet.</Text>
        ) : (
          stats.daily.map((d) => (
            <View key={d.day} style={styles.barRow}>
              <Text style={styles.barLabel}>{fmtDay(d.day)}</Text>
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    {
                      width: `${Math.max(4, (d.total / maxDay) * 100)}%`,
                      backgroundColor: colors.primary,
                    },
                  ]}
                />
              </View>
              <Text style={styles.barValue}>{d.total}</Text>
            </View>
          ))
        )}
      </Card>

      <SectionTitle>Document types</SectionTitle>
      <Card>
        {stats.byType.length === 0 ? (
          <Text style={styles.mutedText}>Nothing classified yet.</Text>
        ) : (
          stats.byType.map((t) => (
            <View key={t.type} style={styles.barRow}>
              <Text style={styles.barLabel} numberOfLines={1}>
                {t.type}
              </Text>
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    {
                      width: `${Math.max(
                        4,
                        (t.count /
                          Math.max(1, ...stats.byType.map((x) => x.count))) *
                          100,
                      )}%`,
                      backgroundColor: colors.primarySoft,
                    },
                  ]}
                />
              </View>
              <Text style={styles.barValue}>{t.count}</Text>
            </View>
          ))
        )}
      </Card>

      <SectionTitle>Recent activity</SectionTitle>
      {stats.recent.length === 0 ? (
        <Card>
          <Text style={styles.mutedText}>
            Upload a document from the Scan tab to get started.
          </Text>
        </Card>
      ) : (
        stats.recent.map((r) => (
          <Card key={r.id}>
            <View style={styles.recentRow}>
              <Ionicons
                name={
                  r.category === "original"
                    ? "checkmark-circle"
                    : "alert-circle"
                }
                size={18}
                color={categoryColor(r.category)}
              />
              <View style={styles.recentMain}>
                <Text style={styles.recentName} numberOfLines={1}>
                  {r.name}
                </Text>
                <Text style={styles.mutedText}>
                  {r.doc_type || "Unclassified"} · {relative(r.created_at)}
                </Text>
              </View>
              <Badge
                label={
                  r.similarity != null
                    ? `${Math.round(r.similarity * 100)}%`
                    : r.category
                }
                color={categoryColor(r.category)}
              />
            </View>
          </Card>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  container: { paddingHorizontal: 16 },
  padded: { padding: 16 },
  hello: { color: colors.text, fontSize: 24, fontWeight: "800" },
  sub: { color: colors.muted, fontSize: 13, marginTop: 4 },
  statsCard: { marginTop: 18 },
  statRow: { flexDirection: "row", gap: 12, flexWrap: "wrap" },
  divider: {
    height: 1,
    backgroundColor: colors.borderSoft,
    marginVertical: 14,
  },
  barRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 },
  barLabel: { width: 84, color: colors.muted, fontSize: 11 },
  barTrack: {
    flex: 1,
    height: 8,
    backgroundColor: colors.surfaceAlt,
    borderRadius: 999,
    overflow: "hidden",
  },
  barFill: { height: "100%", borderRadius: 999 },
  barValue: { width: 28, color: colors.text, fontSize: 11, textAlign: "right" },
  mutedText: { color: colors.muted, fontSize: 12, marginTop: 4 },
  recentRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  recentMain: { flex: 1 },
  recentName: { color: colors.text, fontSize: 14, fontWeight: "600" },
  retry: { color: colors.primary, fontSize: 13, marginTop: 10 },
});
