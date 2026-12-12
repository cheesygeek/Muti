import { useCallback, useState } from "react";
import { View, Text, Pressable, StyleSheet, ActivityIndicator, ScrollView, RefreshControl } from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { apiGet, apiPost } from "../src/api/client";
import { logout as signOut } from "../src/api/auth";
import { EmailBanner } from "../src/components/EmailBanner";
import type { User, LenderRequest, LenderFunding } from "../src/api/types";
import { colors, spacing } from "../src/theme";
import { formatXOF, STATUS_LABELS } from "../src/format";
import { registerForPush } from "../src/notifications";

export default function Lender() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [requests, setRequests] = useState<LenderRequest[]>([]);
  const [fundings, setFundings] = useState<LenderFunding[]>([]);
  const [loading, setLoading] = useState(true);
  const [fundingId, setFundingId] = useState<number | null>(null);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { user: u } = await apiGet<{ user: User }>("/api/mobile/me");
      if (u.role !== "lender") {
        router.replace("/home");
        return;
      }
      const [{ requests: r }, { fundings: f }] = await Promise.all([
        apiGet<{ requests: LenderRequest[] }>("/api/mobile/lender/requests"),
        apiGet<{ fundings: LenderFunding[] }>("/api/mobile/lender/fundings"),
      ]);
      setUser(u);
      setRequests(r);
      setFundings(f);
      registerForPush();
    } catch {
      router.replace("/login");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function fund(request: LenderRequest) {
    setFundingId(request.id);
    setMessage(null);
    try {
      await apiPost(`/api/mobile/lender/requests/${request.id}/fund`);
      setMessage({ text: `Pret de ${formatXOF(request.amount)} finance avec succes.`, ok: true });
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Echec du financement.", ok: false });
    } finally {
      setFundingId(null);
      await load();
    }
  }

  async function logout() {
    await signOut();
    router.replace("/login");
  }

  if (loading && !user) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
    >
      <Text style={styles.greeting}>Bonjour {user?.first_name ?? user?.name ?? ""}</Text>
      <EmailBanner verified={Boolean(user?.email_verified_at)} />

      {message ? (
        <View style={[styles.banner, message.ok ? styles.bannerOk : styles.bannerError]}>
          <Text style={[styles.bannerText, { color: message.ok ? colors.success : colors.danger }]}>
            {message.text}
          </Text>
        </View>
      ) : null}

      <Text style={styles.sectionTitle}>Demandes de pret ouvertes</Text>
      {requests.length === 0 ? (
        <Text style={styles.emptyText}>Aucune demande a financer pour le moment. Tirez pour actualiser.</Text>
      ) : (
        requests.map((r) => (
          <View key={r.id} style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.amount}>{formatXOF(r.amount)}</Text>
              <Text style={styles.meta}>{r.tenor_days} jours</Text>
            </View>
            <Text style={styles.meta}>Rendement estime : {formatXOF(r.lender_return)} (50 % de l'interet)</Text>
            <Pressable style={styles.fundButton} onPress={() => fund(r)} disabled={fundingId !== null}>
              {fundingId === r.id ? (
                <ActivityIndicator color={colors.primary} />
              ) : (
                <Text style={styles.fundButtonText}>Financer ce pret</Text>
              )}
            </Pressable>
          </View>
        ))
      )}

      <Text style={styles.sectionTitle}>Mes prets finances</Text>
      {fundings.length === 0 ? (
        <Text style={styles.emptyText}>Vous n'avez encore finance aucun pret.</Text>
      ) : (
        fundings.map((f) => (
          <View key={f.id} style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.amount}>{formatXOF(f.amount)}</Text>
              <Text style={styles.status}>{STATUS_LABELS[f.status] ?? f.status}</Text>
            </View>
            {f.due_at ? <Text style={styles.meta}>Echeance : {f.due_at.slice(0, 10)}</Text> : null}
            <Text style={styles.meta}>
              {f.status === "repaid" ? "Recu" : "Retour attendu"} : {formatXOF(f.expected_return)}
            </Text>
          </View>
        ))
      )}

      <Pressable style={styles.logoutButton} onPress={() => router.push("/change-password")}>
        <Text style={styles.logoutText}>Changer le mot de passe</Text>
      </Pressable>
      <Pressable style={[styles.logoutButton, { marginTop: spacing.md }]} onPress={logout}>
        <Text style={styles.logoutText}>Se deconnecter</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background },
  container: { padding: spacing.lg, backgroundColor: colors.background, flexGrow: 1 },
  greeting: { fontSize: 22, fontWeight: "700", color: colors.primary, marginBottom: spacing.md },
  banner: { borderRadius: 10, padding: spacing.md, marginBottom: spacing.md },
  bannerOk: { backgroundColor: "#E3F4E8" },
  bannerError: { backgroundColor: "#FDE7E5" },
  bannerText: { fontSize: 13, fontWeight: "600" },
  sectionTitle: { fontSize: 16, fontWeight: "700", marginTop: spacing.lg, marginBottom: spacing.sm, color: colors.text },
  emptyText: { color: colors.textMuted },
  card: {
    backgroundColor: colors.card,
    borderRadius: 10,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", marginBottom: spacing.xs },
  amount: { fontWeight: "700", fontSize: 16, color: colors.text },
  status: { fontSize: 13, color: colors.primary, fontWeight: "600" },
  meta: { fontSize: 13, color: colors.textMuted },
  fundButton: {
    backgroundColor: colors.accent,
    borderRadius: 8,
    padding: spacing.sm,
    alignItems: "center",
    marginTop: spacing.sm,
  },
  fundButtonText: { color: colors.primary, fontWeight: "700" },
  logoutButton: { marginTop: spacing.xl, alignItems: "center" },
  logoutText: { color: colors.textMuted, fontSize: 13 },
});
