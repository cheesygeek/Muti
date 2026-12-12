import { useCallback, useState } from "react";
import { View, Text, Pressable, StyleSheet, ActivityIndicator, ScrollView, RefreshControl } from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { apiGet, apiPost } from "../src/api/client";
import { logout as signOut } from "../src/api/auth";
import { EmailBanner } from "../src/components/EmailBanner";
import type { User, Loan, LoanWindowStatus, PaymentStart } from "../src/api/types";
import { PaymentBanner } from "../src/components/PaymentBanner";
import { usePendingPayments } from "../src/usePendingPayments";
import { openCheckout } from "../src/payments";
import { colors, spacing } from "../src/theme";
import { formatXOF, STATUS_LABELS, daysUntil } from "../src/format";
import { registerForPush } from "../src/notifications";

// Meme seuil que les rappels SMS/push envoyes par le serveur.
const REMINDER_DAYS = 2;

export default function Home() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [windowStatus, setWindowStatus] = useState<LoanWindowStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [repayingId, setRepayingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { user: u } = await apiGet<{ user: User }>("/api/mobile/me");
      if (u.role === "lender") {
        router.replace("/lender");
        return;
      }
      const [{ loans: l }, w] = await Promise.all([
        apiGet<{ loans: Loan[] }>("/api/mobile/loans"),
        apiGet<LoanWindowStatus>("/api/mobile/loan-window"),
      ]);
      setUser(u);
      registerForPush();
      setLoans(l);
      setWindowStatus(w);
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

  const pending = usePendingPayments(load);
  const [error, setError] = useState<string | null>(null);

  // Le pret n'est solde qu'une fois le paiement Wave confirme.
  async function repay(loan: Loan) {
    setRepayingId(loan.id);
    setError(null);
    try {
      const { payment } = await apiPost<PaymentStart>(`/api/mobile/loans/${loan.id}/repay`);
      if (payment.checkout_url) {
        pending.track();
        openCheckout(payment.checkout_url);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Paiement impossible.");
    } finally {
      setRepayingId(null);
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

  const repayable = loans.find((l) => l.status === "active" || l.status === "late");
  // Alerte dans l'app : pret en retard ou arrivant a echeance sous peu.
  const alertLoan = loans.find(
    (l) =>
      l.status === "late" ||
      (l.status === "active" && l.due_at !== null && daysUntil(l.due_at) <= REMINDER_DAYS)
  );
  const canRequest = windowStatus?.open && !repayable;

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
    >
      <Text style={styles.greeting}>Bonjour {user?.first_name ?? user?.name ?? ""}</Text>
      <EmailBanner verified={Boolean(user?.email_verified_at)} />

      <PaymentBanner payments={pending.payments} mode={pending.mode} onCancel={pending.cancel} />
      {error ? (
        <View style={styles.alert}>
          <Text style={styles.alertText}>{error}</Text>
        </View>
      ) : null}

      {alertLoan ? (
        <View style={styles.alert}>
          <Text style={styles.alertText}>
            {alertLoan.status === "late"
              ? `Votre pret #${alertLoan.id} est en retard. Montant a rembourser : ${formatXOF(alertLoan.amount_due ?? alertLoan.amount)}.`
              : `Votre pret #${alertLoan.id} arrive a echeance le ${alertLoan.due_at?.slice(0, 10)}. Montant a rembourser : ${formatXOF(alertLoan.amount_due ?? alertLoan.amount)}.`}
          </Text>
        </View>
      ) : null}

      {!windowStatus?.open ? (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            Les demandes de pret sont fermees en ce moment. Elles rouvrent le {windowStatus?.openDay} de chaque
            mois, jusqu'au {windowStatus?.closeDay} du mois suivant.
          </Text>
        </View>
      ) : null}

      <Pressable
        style={[styles.primaryButton, !canRequest && styles.buttonDisabled]}
        disabled={!canRequest}
        onPress={() => router.push("/loan-request")}
      >
        <Text style={styles.primaryButtonText}>Demander un pret</Text>
      </Pressable>
      {repayable ? (
        <Text style={styles.hint}>Un remboursement est en attente — remboursez-le avant d'en redemander un.</Text>
      ) : null}

      <Text style={styles.sectionTitle}>Vos prets</Text>
      {loans.length === 0 ? (
        <Text style={styles.emptyText}>Vous n'avez encore aucun pret.</Text>
      ) : (
        loans.map((loan) => (
          <View key={loan.id} style={styles.loanCard}>
            <View style={styles.loanCardHeader}>
              <Text style={styles.loanAmount}>{formatXOF(loan.amount)}</Text>
              <Text style={styles.loanStatus}>{STATUS_LABELS[loan.status] ?? loan.status}</Text>
            </View>
            {loan.due_at ? (
              <Text style={styles.loanMeta}>Echeance : {loan.due_at.slice(0, 10)}</Text>
            ) : null}
            {loan.amount_due !== undefined && (loan.status === "active" || loan.status === "late") ? (
              <Text style={styles.loanMeta}>A rembourser : {formatXOF(loan.amount_due)}</Text>
            ) : null}
            {(loan.status === "active" || loan.status === "late") ? (
              <Pressable
                style={styles.repayButton}
                onPress={() => repay(loan)}
                disabled={repayingId === loan.id}
              >
                {repayingId === loan.id ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.repayButtonText}>Rembourser avec Wave</Text>
                )}
              </Pressable>
            ) : null}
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
  notice: {
    backgroundColor: "#FFF4D6",
    borderRadius: 10,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  alert: { backgroundColor: "#FDE7E5", borderRadius: 10, padding: spacing.md, marginBottom: spacing.md },
  alertText: { color: colors.danger, fontSize: 13, fontWeight: "600" },
  noticeText: { color: "#7A5B00", fontSize: 13 },
  primaryButton: { backgroundColor: colors.primary, borderRadius: 10, padding: spacing.md, alignItems: "center" },
  buttonDisabled: { opacity: 0.4 },
  primaryButtonText: { color: "#fff", fontWeight: "600", fontSize: 16 },
  hint: { fontSize: 12, color: colors.textMuted, marginTop: spacing.xs },
  sectionTitle: { fontSize: 16, fontWeight: "700", marginTop: spacing.lg, marginBottom: spacing.sm, color: colors.text },
  emptyText: { color: colors.textMuted },
  loanCard: {
    backgroundColor: colors.card,
    borderRadius: 10,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  loanCardHeader: { flexDirection: "row", justifyContent: "space-between", marginBottom: spacing.xs },
  loanAmount: { fontWeight: "700", fontSize: 16, color: colors.text },
  loanStatus: { fontSize: 13, color: colors.primary, fontWeight: "600" },
  loanMeta: { fontSize: 13, color: colors.textMuted },
  repayButton: {
    backgroundColor: colors.accent,
    borderRadius: 8,
    padding: spacing.sm,
    alignItems: "center",
    marginTop: spacing.sm,
  },
  repayButtonText: { color: colors.primary, fontWeight: "700" },
  logoutButton: { marginTop: spacing.xl, alignItems: "center" },
  logoutText: { color: colors.textMuted, fontSize: 13 },
});
