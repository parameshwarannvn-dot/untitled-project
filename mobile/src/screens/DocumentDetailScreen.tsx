import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as FileSystem from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Badge, Button, Card, ErrorBox, Loading, SectionTitle } from "@/components/ui";
import { api, getBaseUrl, getToken } from "@/lib/api";
import { categoryColor, colors, fmtDay, fmtSize } from "@/lib/theme";

interface Doc {
  id: string;
  name: string;
  ext: string;
  mime: string;
  size: number;
  doc_type: string | null;
  category: string;
  status: string;
  match_id: string | null;
  similarity: number | null;
  reason: string | null;
  expiry_date: string | null;
  risk_score: number | null;
  version_no: number;
  source: string;
  created_at: string;
}

interface Version {
  id: string;
  version_no: number;
  sha256: string;
  created_at: string;
}

interface Analysis {
  text: string;
  text_source: string;
  fields: Record<string, string | null> | null;
  breakdown: Record<string, number> | null;
}

export default function DocumentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [doc, setDoc] = useState<Doc | null>(null);
  const [match, setMatch] = useState<{ id: string; name: string; similarity: number | null } | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [previewUri, setPreviewUri] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setError(null);
    try {
      const data = await api<{
        document: Doc;
        match: typeof match;
        versions: Version[];
      }>(`/api/documents/${id}`);
      setDoc(data.document);
      setMatch(data.match);
      setVersions(data.versions || []);
      try {
        const a = await api<Analysis>(`/api/documents/${id}/analysis`);
        setAnalysis(a);
      } catch {
        setAnalysis(null);
      }
    } catch (e: any) {
      setError(e?.message || "Could not load this document");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    let active = true;
    async function loadPreview() {
      if (!doc || !["png", "jpg", "jpeg", "webp", "bmp", "tif", "tiff"].includes(doc.ext)) return;
      try {
        const base = await getBaseUrl();
        const token = await getToken();
        const dest = `${FileSystem.cacheDirectory}preview_${doc.id}.${doc.ext}`;
        const res = await FileSystem.downloadAsync(
          `${base}/api/documents/${doc.id}/file`,
          dest,
          { headers: token ? { Authorization: `Bearer ${token}` } : {} },
        );
        if (active) setPreviewUri(res.uri);
      } catch {
        /* preview is best-effort */
      }
    }
    loadPreview();
    return () => {
      active = false;
    };
  }, [doc]);

  async function act(action: string, label: string) {
    if (!doc) return;
    setBusy(action);
    setError(null);
    try {
      await api(`/api/documents/${doc.id}`, {
        method: "PATCH",
        body: JSON.stringify({ action }),
      });
      await load();
    } catch (e: any) {
      setError(e?.message || `Could not ${label}`);
    } finally {
      setBusy(null);
    }
  }

  async function saveFile() {
    if (!doc) return;
    setBusy("download");
    setError(null);
    try {
      const base = await getBaseUrl();
      const token = await getToken();
      const safeName = doc.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const dest = `${FileSystem.cacheDirectory}${doc.id}_${safeName}`;
      const res = await FileSystem.downloadAsync(
        `${base}/api/documents/${doc.id}/file?download=1`,
        dest,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} },
      );
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(res.uri, {
          mimeType: doc.mime,
          dialogTitle: doc.name,
        });
      } else {
        setError(`Saved to ${res.uri}`);
      }
    } catch (e: any) {
      setError(e?.message || "Could not download the file");
    } finally {
      setBusy(null);
    }
  }

  function remove() {
    if (!doc) return;
    Alert.alert("Delete document", `Remove “${doc.name}” from your vault?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          setBusy("delete");
          try {
            await api(`/api/documents/${doc.id}`, { method: "DELETE" });
            router.back();
          } catch (e: any) {
            setError(e?.message || "Could not delete the document");
            setBusy(null);
          }
        },
      },
    ]);
  }

  if (loading) return <Loading label="Opening document…" />;
  if (error && !doc) {
    return (
      <View style={styles.padded}>
        <ErrorBox message={error} />
        <Pressable onPress={load}>
          <Text style={styles.retry}>Tap to retry</Text>
        </Pressable>
      </View>
    );
  }
  if (!doc) return null;

  const fields = analysis?.fields
    ? Object.entries(analysis.fields).filter(([, v]) => v)
    : [];

  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={styles.container}
    >
      {error ? <ErrorBox message={error} /> : null}

      <Card>
        <View style={styles.headRow}>
          <View style={styles.iconBox}>
            <Ionicons
              name={doc.ext === "pdf" ? "document-text" : "image"}
              size={22}
              color={colors.primary}
            />
          </View>
          <View style={styles.headMain}>
            <Text style={styles.name}>{doc.name}</Text>
            <Text style={styles.meta}>
              {doc.doc_type || "Unclassified"} · {fmtSize(doc.size)} ·{" "}
              {fmtDay(doc.created_at)}
            </Text>
          </View>
        </View>
        <View style={styles.tagRow}>
          <Badge label={doc.category} color={categoryColor(doc.category)} />
          {doc.similarity != null ? (
            <Badge label={`${Math.round(doc.similarity * 100)}% match`} color={colors.sky} />
          ) : null}
          {doc.version_no > 1 ? <Badge label={`v${doc.version_no}`} color={colors.muted} /> : null}
          {doc.risk_score != null && doc.risk_score >= 55 ? (
            <Badge label={`Risk ${Math.round(doc.risk_score)}`} color={colors.danger} />
          ) : null}
          <Badge label={doc.status} color={doc.status === "review" ? colors.warning : colors.success} />
        </View>
        {doc.reason ? <Text style={styles.reason}>{doc.reason}</Text> : null}
        {match ? (
          <Text style={styles.match}>
            Closest match: {match.name}
            {match.similarity != null ? ` (${Math.round(match.similarity * 100)}%)` : ""}
          </Text>
        ) : null}
      </Card>

      {previewUri ? (
        <Card>
          <SectionTitle>Preview</SectionTitle>
          <Image source={{ uri: previewUri }} style={styles.preview} resizeMode="contain" />
        </Card>
      ) : null}

      <View style={styles.actionGrid}>
        <Button
          title="Download / share"
          onPress={saveFile}
          loading={busy === "download"}
          style={styles.action}
        />
        {doc.category !== "original" ? (
          <Button
            title="Promote to original"
            variant="ghost"
            onPress={() => act("promote", "promote the document")}
            loading={busy === "promote"}
            style={styles.action}
          />
        ) : null}
        {doc.category === "Exact Duplicate" || doc.category === "Likely Duplicate" ? (
          <Button
            title="Confirm duplicate"
            variant="ghost"
            onPress={() => act("confirm_duplicate", "confirm the duplicate")}
            loading={busy === "confirm_duplicate"}
            style={styles.action}
          />
        ) : null}
        <Button
          title="Delete"
          variant="danger"
          onPress={remove}
          loading={busy === "delete"}
          style={styles.action}
        />
      </View>

      {fields.length ? (
        <>
          <SectionTitle>Extracted fields</SectionTitle>
          <Card>
            {fields.map(([k, v]) => (
              <View key={k} style={styles.kv}>
                <Text style={styles.k}>{k.replace(/([A-Z])/g, " $1")}</Text>
                <Text style={styles.v}>{String(v)}</Text>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {versions.length ? (
        <>
          <SectionTitle>Version history</SectionTitle>
          <Card>
            {versions.map((v) => (
              <View key={v.id} style={styles.versionRow}>
                <Badge label={`v${v.version_no}`} color={colors.primary} />
                <Text style={styles.versionMeta} numberOfLines={1}>
                  {fmtDay(v.created_at)}
                </Text>
                <Text style={styles.versionHash} numberOfLines={1}>
                  {v.sha256.slice(0, 10)}…
                </Text>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {analysis?.text ? (
        <>
          <SectionTitle>Extracted text</SectionTitle>
          <Card>
            <Text style={styles.text} numberOfLines={40}>
              {analysis.text}
            </Text>
          </Card>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  container: { padding: 16, paddingBottom: 40 },
  padded: { padding: 16 },
  headRow: { flexDirection: "row", alignItems: "center" },
  iconBox: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: `${colors.primary}1a`,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  headMain: { flex: 1 },
  name: { color: colors.text, fontSize: 16, fontWeight: "700" },
  meta: { color: colors.faint, fontSize: 12, marginTop: 3 },
  tagRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  reason: { color: colors.muted, fontSize: 12, marginTop: 10, lineHeight: 18 },
  match: { color: colors.sky, fontSize: 12, marginTop: 8 },
  preview: {
    width: "100%",
    height: 280,
    borderRadius: 12,
    backgroundColor: colors.surfaceAlt,
  },
  actionGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 8 },
  action: { flexGrow: 1, minWidth: "46%" },
  kv: { flexDirection: "row", justifyContent: "space-between", marginBottom: 8, gap: 12 },
  k: { color: colors.muted, fontSize: 12 },
  v: { color: colors.text, fontSize: 12, fontWeight: "600", flexShrink: 1, textAlign: "right" },
  versionRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 },
  versionMeta: { color: colors.muted, fontSize: 12, flex: 1 },
  versionHash: { color: colors.faint, fontSize: 11 },
  text: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  retry: { color: colors.primary, fontSize: 13, marginTop: 10 },
});
