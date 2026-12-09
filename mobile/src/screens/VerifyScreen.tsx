import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Badge, Button, Card, ErrorBox, SectionTitle } from "@/components/ui";
import { api, fileFromUri } from "@/lib/api";
import { colors } from "@/lib/theme";

interface Report {
  riskScore: number;
  level: "low" | "medium" | "high";
  findings: { severity: string; title: string; detail: string }[];
  checks: { name: string; status: "pass" | "warn" | "fail"; detail: string }[];
  disclaimer: string;
}

interface VerifyResult {
  name: string;
  report: Report;
  fields: Record<string, string | null>;
  text_sample: string;
  text_source: string;
  warnings: string[];
}

export default function VerifyScreen() {
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<VerifyResult | null>(null);

  async function run(uri: string, name: string, type: string) {
    setBusy(true);
    setError(null);
    try {
      const form = fileFromUri(uri, name, type);
      const data = await api<VerifyResult>("/api/verify", {
        method: "POST",
        body: form,
      });
      setResult(data);
    } catch (e: any) {
      setError(e?.message || "Could not verify the document");
    } finally {
      setBusy(false);
    }
  }

  async function pickImage() {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 1,
    });
    if (res.canceled || !res.assets?.length) return;
    const a = res.assets[0];
    await run(a.uri, a.fileName || "verify.jpg", a.mimeType || "image/jpeg");
  }

  async function pickFile() {
    const res = await DocumentPicker.getDocumentAsync({
      copyToCacheDirectory: true,
      multiple: false,
      type: ["image/*", "application/pdf"],
    });
    if (res.canceled || !res.assets?.length) return;
    const a = res.assets[0];
    await run(
      a.uri,
      a.name || "verify.pdf",
      a.mimeType || "application/pdf",
    );
  }

  const levelColor =
    result?.report.level === "high"
      ? colors.danger
      : result?.report.level === "medium"
        ? colors.warning
        : colors.success;

  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[
        styles.container,
        { paddingTop: insets.top + 12, paddingBottom: 40 },
      ]}
    >
      <Text style={styles.title}>Verification Center</Text>
      <Text style={styles.subtitle}>
        Heuristic checks for signs of editing. A match never proves
        authenticity and the report never proves fraud.
      </Text>

      {error ? <ErrorBox message={error} /> : null}

      <Card>
        <Button
          title={busy ? "Verifying…" : "Verify a photo"}
          onPress={pickImage}
          loading={busy}
        />
        <View style={{ height: 10 }} />
        <Button
          title="Verify a PDF or file"
          variant="ghost"
          onPress={pickFile}
          disabled={busy}
        />
      </Card>

      {result ? (
        <Card>
          <Text style={styles.docName}>{result.name}</Text>
          <View style={styles.scoreRow}>
            <Text style={[styles.score, { color: levelColor }]}>
              {result.report.riskScore}
            </Text>
            <View style={{ flex: 1 }}>
              <Badge
                label={`${result.report.level?.toUpperCase()} RISK`}
                color={levelColor}
              />
              <Text style={styles.scoreHint}>
                Risk score {result.report.riskScore}/100. Higher scores mean more
                indicators worth a human review.
              </Text>
            </View>
          </View>

          <SectionTitle>Indicators</SectionTitle>
          {result.report.findings?.length ? (
            result.report.findings.map((s, i) => (
              <View key={`${s.title}-${i}`} style={styles.signal}>
                <Text style={styles.signalLabel}>
                  {s.title} · {s.severity}
                </Text>
                <Text style={styles.signalDetail}>{s.detail}</Text>
              </View>
            ))
          ) : (
            <Text style={styles.muted}>No manipulation indicators found.</Text>
          )}

          {result.report.checks?.length ? (
            <>
              <SectionTitle>Checks performed</SectionTitle>
              {result.report.checks.map((c, i) => (
                <Text key={`${c.name}-${i}`} style={styles.muted}>
                  • {c.name}: {c.detail}
                </Text>
              ))}
            </>
          ) : null}

          {result.warnings?.length ? (
            <>
              <SectionTitle>Extraction warnings</SectionTitle>
              {result.warnings.map((w, i) => (
                <Text key={i} style={styles.muted}>
                  • {w}
                </Text>
              ))}
            </>
          ) : null}

          <Text style={styles.disclaimer}>
            {result.report.disclaimer ||
              "This report is produced by automated heuristics. It highlights areas that deserve manual review and is not proof that a document is genuine or fraudulent."}
          </Text>
        </Card>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  container: { paddingHorizontal: 16 },
  title: { color: colors.text, fontSize: 22, fontWeight: "800" },
  subtitle: {
    color: colors.muted,
    fontSize: 13,
    marginTop: 4,
    marginBottom: 16,
    lineHeight: 18,
  },
  docName: { color: colors.text, fontSize: 15, fontWeight: "700" },
  scoreRow: { flexDirection: "row", alignItems: "center", gap: 14, marginTop: 12 },
  score: { fontSize: 44, fontWeight: "800" },
  scoreHint: { color: colors.faint, fontSize: 11, marginTop: 6 },
  signal: { marginBottom: 12 },
  signalLabel: { color: colors.text, fontSize: 13, fontWeight: "600" },
  signalDetail: { color: colors.muted, fontSize: 12, marginTop: 3, lineHeight: 17 },
  muted: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  disclaimer: {
    color: colors.faint,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 14,
    fontStyle: "italic",
  },
});
