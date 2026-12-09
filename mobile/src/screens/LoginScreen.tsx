import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Button, Card, ErrorBox, Field } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { colors } from "@/lib/theme";

export default function LoginScreen() {
  const { signIn } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await signIn(email.trim(), password);
    } catch (e: any) {
      setError(e?.message || "Could not sign in");
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.container,
          { paddingTop: insets.top + 48, paddingBottom: insets.bottom + 32 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.brand}>
          <View style={styles.logo}>
            <Ionicons name="shield-checkmark" size={30} color={colors.primary} />
          </View>
          <Text style={styles.title}>DocuCheck</Text>
          <Text style={styles.subtitle}>
            Smart document management and duplicate detection
          </Text>
        </View>

        <Card>
          {error ? <ErrorBox message={error} /> : null}
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="you@example.com"
            textContentType="emailAddress"
          />
          <Field
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="••••••••"
            textContentType="password"
            onSubmitEditing={submit}
          />
          <Button
            title="Sign in"
            onPress={submit}
            loading={busy}
            disabled={!email || !password}
          />
        </Card>

        <Text style={styles.hint}>
          Use the same account you created on the web dashboard.
        </Text>
        <Text
          style={styles.link}
          accessibilityRole="button"
          onPress={() => router.push("/(auth)/register")}
        >
          New to DocuCheck? Create an account
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  container: { paddingHorizontal: 20 },
  brand: { alignItems: "center", marginBottom: 28 },
  logo: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: `${colors.primary}1f`,
    borderWidth: 1,
    borderColor: `${colors.primary}55`,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  title: { color: colors.text, fontSize: 28, fontWeight: "800" },
  subtitle: {
    color: colors.muted,
    fontSize: 13,
    marginTop: 6,
    textAlign: "center",
  },
  hint: {
    color: colors.faint,
    fontSize: 12,
    textAlign: "center",
    marginTop: 8,
  },
  link: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
    marginTop: 18,
  },
});
