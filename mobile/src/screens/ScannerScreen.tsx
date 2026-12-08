import React, { useRef, useState } from "react";
import {
  Image,
  PermissionsAndroid,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { CameraView, useCameraPermissions, type CameraView as CameraViewType } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import * as ImageManipulator from "expo-image-manipulator";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Badge, Button, Card, ErrorBox, SectionTitle } from "@/components/ui";
import { api, fileFromUri, getBaseUrl } from "@/lib/api";
import { categoryColor, colors } from "@/lib/theme";

interface Detection {
  category: string;
  similarity: number;
  matchName: string | null;
  reason: string;
  comparedCount: number;
  breakdown: Record<string, number> | null;
}

interface ScanResult {
  text: string;
  text_source: string;
  fields: Record<string, string | null>;
  detection: Detection;
  warnings: string[];
}

export default function ScannerScreen() {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraViewType>(null);
  const [mode, setMode] = useState<"idle" | "camera" | "preview">("idle");
  const [image, setImage] = useState<string | null>(null);
  const [fileName, setFileName] = useState("scan.jpg");
  const [mime, setMime] = useState("image/jpeg");
  const [brightness, setBrightness] = useState(1);
  const [contrast, setContrast] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [saved, setSaved] = useState(false);
  const [uploading, setUploading] = useState(false);

  async function ensureCameraPermission() {
    if (permission?.granted) return true;
    if (Platform.OS === "android") {
      const res = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.CAMERA,
      );
      if (res !== PermissionsAndroid.RESULTS.GRANTED) return false;
    } else {
      const res = await requestPermission();
      if (!res.granted) return false;
    }
    return true;
  }

  async function openCamera() {
    const ok = await ensureCameraPermission();
    if (!ok) {
      setError("Camera permission is required to scan documents.");
      return;
    }
    setError(null);
    setMode("camera");
  }

  async function pickFromLibrary() {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 1,
    });
    if (res.canceled || !res.assets?.length) return;
    const asset = res.assets[0];
    setImage(asset.uri);
    setFileName(asset.fileName || "scan.jpg");
    setMime(asset.mimeType || "image/jpeg");
    setResult(null);
    setSaved(false);
    setMode("preview");
  }

  async function pickFile() {
    const res = await DocumentPicker.getDocumentAsync({
      copyToCacheDirectory: true,
      multiple: false,
      type: ["image/*", "application/pdf"],
    });
    if (res.canceled || !res.assets?.length) return;
    const asset = res.assets[0];
    setImage(asset.uri);
    setFileName(asset.name || "document.pdf");
    setMime(
      asset.mimeType ||
        (asset.name?.toLowerCase().endsWith(".pdf")
          ? "application/pdf"
          : "image/jpeg"),
    );
    setResult(null);
    setSaved(false);
    setMode("preview");
  }

  async function applyEnhance() {
    if (!image) return;
    try {
      const manip = await ImageManipulator.manipulateAsync(image, [], {
        brightness,
        contrast,
      });
      setImage(manip.uri);
    } catch {
      setError("Could not apply the image adjustments.");
    }
  }

  async function analyze() {
    if (!image) return;
    setBusy(true);
    setError(null);
    try {
      const form = fileFromUri(image, fileName, mime);
      const data = await api<ScanResult>("/api/scan/analyze", {
        method: "POST",
        body: form,
      });
      setResult(data);
    } catch (e: any) {
      setError(e?.message || "Could not analyse the document");
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!image) return;
    setUploading(true);
    setError(null);
    try {
      const form = fileFromUri(image, fileName, mime);
      form.append("source", "mobile");
      await api("/api/documents/upload", { method: "POST", body: form });
      setSaved(true);
      setResult(null);
      setMode("idle");
      setImage(null);
    } catch (e: any) {
      setError(e?.message || "Could not save the document");
    } finally {
      setUploading(false);
    }
  }

  if (mode === "camera") {
    return (
      <View style={styles.flex}>
        <CameraView
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          facing="back"
        >
          <View style={styles.guide} />
        </CameraView>
        <View style={styles.camBar}>
          <Button title="Cancel" variant="ghost" onPress={() => setMode("idle")} />
          <Button
            title="Capture"
            onPress={async () => {
              try {
                const shot = await cameraRef.current?.takePictureAsync({
                  quality: 1,
                });
                if (shot?.uri) {
                  setImage(shot.uri);
                  setFileName("scan.jpg");
                  setMime("image/jpeg");
                  setResult(null);
                  setSaved(false);
                  setMode("preview");
                }
              } catch {
                setError("Could not capture the photo.");
                setMode("idle");
              }
            }}
          />
        </View>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[
        styles.container,
        { paddingTop: insets.top + 12, paddingBottom: 40 },
      ]}
    >
      <Text style={styles.title}>Smart Scanner</Text>
      <Text style={styles.subtitle}>
        Capture or pick a document. OCR, field extraction and duplicate
        comparison all run on the server.
      </Text>

      {error ? <ErrorBox message={error} /> : null}

      <Card>
        <Button title="Open camera" onPress={openCamera} />
        <View style={{ height: 10 }} />
        <Button title="Choose from gallery" variant="ghost" onPress={pickFromLibrary} />
        <View style={{ height: 10 }} />
        <Button title="Choose PDF or file" variant="ghost" onPress={pickFile} />
      </Card>

      {image ? (
        <Card>
          <Text style={styles.subLabel}>Preview</Text>
          <Image source={{ uri: image }} style={styles.preview} resizeMode="contain" />
          <Text style={styles.fileName}>{fileName}</Text>

          <SectionTitle>Image adjustments</SectionTitle>
          <View style={styles.sliderRow}>
            <Text style={styles.sliderLabel}>Brightness</Text>
            <Text style={styles.sliderValue}>{brightness.toFixed(2)}</Text>
          </View>
          <View style={styles.chipRow}>
            {[0.8, 1, 1.2, 1.4].map((b) => (
              <Text
                key={b}
                accessibilityRole="button"
                onPress={() => setBrightness(b)}
                style={[
                  styles.chip,
                  brightness === b && styles.chipActive,
                ]}
              >
                {b.toFixed(1)}
              </Text>
            ))}
          </View>
          <View style={styles.sliderRow}>
            <Text style={styles.sliderLabel}>Contrast</Text>
            <Text style={styles.sliderValue}>{contrast.toFixed(2)}</Text>
          </View>
          <View style={styles.chipRow}>
            {[0.8, 1, 1.2, 1.4].map((c) => (
              <Text
                key={c}
                accessibilityRole="button"
                onPress={() => setContrast(c)}
                style={[
                  styles.chip,
                  contrast === c && styles.chipActive,
                ]}
              >
                {c.toFixed(1)}
              </Text>
            ))}
          </View>
          <View style={{ height: 12 }} />
          <Button title="Apply adjustments" variant="ghost" onPress={applyEnhance} />

          <View style={{ height: 12 }} />
          <Button
            title={busy ? "Analysing…" : "Analyse for duplicates"}
            onPress={analyze}
            loading={busy}
          />
        </Card>
      ) : null}

      {result ? (
        <Card>
          <View style={styles.tagRow}>
            <Badge
              label={result.detection.category}
              color={categoryColor(result.detection.category)}
            />
            <Badge
              label={`${Math.round(result.detection.similarity * 100)}% match`}
              color={colors.sky}
            />
            <Badge
              label={`${result.detection.comparedCount} compared`}
              color={colors.muted}
            />
          </View>
          <Text style={styles.reason}>{result.detection.reason}</Text>
          {result.detection.matchName ? (
            <Text style={styles.matched}>
              Closest match: {result.detection.matchName}
            </Text>
          ) : null}

          <SectionTitle>Extracted fields</SectionTitle>
          {Object.entries(result.fields || {})
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <View key={k} style={styles.kv}>
                <Text style={styles.k}>{k.replace(/([A-Z])/g, " $1")}</Text>
                <Text style={styles.v}>{String(v)}</Text>
              </View>
            ))}

          <SectionTitle>Extracted text</SectionTitle>
          <Text style={styles.textSample} numberOfLines={12}>
            {result.text?.slice(0, 900) || "No text could be extracted."}
          </Text>

          <View style={{ height: 14 }} />
          <Button
            title={saved ? "Saved to vault" : uploading ? "Saving…" : "Save to vault"}
            onPress={save}
            loading={uploading}
            disabled={saved}
          />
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
  subLabel: {
    color: colors.muted,
    fontSize: 12,
    marginBottom: 8,
    fontWeight: "600",
  },
  preview: {
    width: "100%",
    height: 260,
    borderRadius: 12,
    backgroundColor: colors.surfaceAlt,
  },
  fileName: { color: colors.faint, fontSize: 12, marginTop: 8 },
  sliderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  sliderLabel: { color: colors.muted, fontSize: 12 },
  sliderValue: { color: colors.text, fontSize: 12, fontWeight: "600" },
  chipRow: { flexDirection: "row", gap: 8, marginBottom: 14, flexWrap: "wrap" },
  chip: {
    color: colors.muted,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 12,
  },
  chipActive: {
    color: colors.primary,
    borderColor: `${colors.primary}88`,
    backgroundColor: `${colors.primary}1a`,
  },
  tagRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  reason: { color: colors.text, fontSize: 13, marginTop: 10, lineHeight: 19 },
  matched: { color: colors.sky, fontSize: 12, marginTop: 6 },
  kv: { flexDirection: "row", justifyContent: "space-between", marginBottom: 8 },
  k: { color: colors.muted, fontSize: 12 },
  v: { color: colors.text, fontSize: 12, fontWeight: "600", flexShrink: 1, textAlign: "right" },
  textSample: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  guide: {
    flex: 1,
    margin: 24,
    borderWidth: 2,
    borderColor: `${colors.primary}99`,
    borderRadius: 16,
  },
  camBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 40,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    gap: 12,
  },
});
