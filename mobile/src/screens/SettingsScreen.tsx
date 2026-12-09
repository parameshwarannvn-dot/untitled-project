import React, { useCallback, useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Badge, Button, Card, ErrorBox, Field, SectionTitle } from "@/components/ui";
import { api, defaultBaseUrl, getBaseUrl, setBaseUrl } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { colors } from "@/lib/theme";

export default function SettingsScreen() {
  const { user, signOut } = useAuth();
  const insets = useSafeAreaInsets();
  const [url, setUrl] = useState("");
  const [savedUrl, setSavedUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadUrl = useCallback(async () => {
    const current = await getBaseUrl();
    setUrl(current);
    setSavedUrl(current);
  }, []);

  useEffect(() => {
    loadUrl();
  }, [loadUrl]);

  async function save() {
    setError(null);
    setMessage(null);
    const clean = url.trim();
    if (!/^https?:\/\/.+/i.test(clean)) {
      setError("Enter a full URL such as http://192.168.1.20:4000");
      return;
    }
    setBusy(true);
    try {
      await setBaseUrl(clean);
      setSavedUrl(clean.replace(/\/$/, ""));
      setMessage("Server address saved. Pull to refresh the other tabs.");
    } catch {
      setError("Could not save the server address on this device.");
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setError(null);
    setMessage(null);
    setTesting(true);
    try {
      const data = await api<{ ok: boolean; service: string; database: string }>(
        "/api/health",
      );
      setMessage(
        `Connected to ${data.service}. Database: ${data.database}.`,
      );
    } catch (e: any) {
      setError(e?.message || "Could not reach the server");
    } finally {
      setTesting(false);
    }
  }

  async function resetDefault() {
    const d = defaultBaseUrl();
    setUrl(d);
    await setBaseUrl(d);
    setSavedUrl(d);
    setMessage("Reset to the default address.");
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.container,
          { paddingTop: insets.top + 12, paddingBottom: 40 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.title}>Settings</Text>
        <Text style={styles.subtitle}>
          Connect the app to the DocuCheck server and manage your account.
        </Text>

        {error ? <ErrorBox message={error} /> : null}
        {message ? (
          <View style={styles.successBox}>
            <Text style={styles.successText}>{message}</Text>
          </View>
        ) : null}

        <SectionTitle>Account</SectionTitle>
        <Card>
          <View style={styles.row}>
            <Ionicons name="person-circle-outline" size={40} color={colors.primary} />
            <View style={styles.accountMain}>
              <Text style={styles.name}>{user?.name || "Signed in"}</Text>
              <Text style={styles.email}>{user?.email}</Text>
            </View>
            {user?.role ? <Badge label={user.role} color={colors.sky} /> : null}
          </View>
        </Card>

        <SectionTitle>Server address</SectionTitle>
        <Card>
          <Field
            label="Backend API URL"
            value={url}
            onChangeText={setUrl}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            placeholder="http://192.168.1.20:4000"
          />
          <Text style={styles.hint}>
            On a physical phone use your laptop&apos;s Wi-Fi IP address and port
            4000. Android emulator: http://10.0.2.2:4000. Current: {savedUrl}
          </Text>
          <View style={styles.buttonRow}>
            <Button title="Save" onPress={save} loading={busy} style={styles.flexButton} />
            <Button
              title="Test"
              variant="ghost"
              onPress={test}
              loading={testing}
              style={styles.flexButton}
            />
          </View>
          <View style={{ height: 8 }} />
          <Button title="Reset to default" variant="ghost" onPress={resetDefault} />
        </Card>

        <SectionTitle>About</SectionTitle>
        <Card>
          <Text style={styles.about}>
            DocuCheck mobile 1.0.0. Documents you upload here are stored in the
            same vault as the web dashboard, so they appear on both devices.
            Duplicate detection and OCR run on the server.
          </Text>
        </Card>

        <Button title="Sign out" variant="danger" onPress={signOut} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  container: { paddingHorizontal: 16 },
  title: { color: colors.text, fontSize: 22, fontWeight: "800" },
  subtitle: { color: colors.muted, fontSize: 13, marginTop: 4, marginBottom: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  accountMain: { flex: 1 },
  name: { color: colors.text, fontSize: 16, fontWeight: "700" },
  email: { color: colors.muted, fontSize: 12, marginTop: 2 },
  hint: { color: colors.faint, fontSize: 11, lineHeight: 16, marginTop: -4, marginBottom: 12 },
  buttonRow: { flexDirection: "row", gap: 10 },
  flexButton: { flex: 1 },
  about: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  successBox: {
    backgroundColor: `${colors.success}1a`,
    borderColor: `${colors.success}55`,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  successText: { color: colors.success, fontSize: 13 },
});
