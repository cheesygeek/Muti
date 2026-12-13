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
import { formatXOF, formatDate, parseDate, daysUntil, STATUS_LABELS } from "../src/format";
import { registerForPush } from "../src/notifications";

// Meme seuil que les rappels SMS/push envoyes par le serveur.
const REMINDER_DAYS = 2;

const PILL: Record<string, { bg: string; fg: string }> = {
  requested: { bg: "#FBF3D9", fg: "#7A5B00" },
  active: { bg: "#E3F4E8", fg: colors.success },
  late: { bg: "#FDE7E5", fg: colors.danger },
  repaid: { bg: "#ECEFEE", fg: colors.textMuted },
  cancelled: { bg: "#ECEFEE", fg: colors.textMuted },
};

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

// Avancement du pret dans ses 30 jours (0 a 1).
function progressOf(loan: Loan): number {
  if (!loan.funded_at || !loan.due_at) return 0;
  const start = parseDate(loan.funded_at).getTime();
  const end = new Date(loan.due_at).getTime();
  return Math.min(1, Math.max(0, (Date.now() - start) / (end - start)));
}

function dueText(loan: Loan): string {
  if (!loan.due_at) return "";
  const d = daysUntil(loan.due_at);
  if (loan.status === "late" || d < 0) return `Echeance depassee · ${formatDate(loan.due_at)}`;
  if (d === 0) return "Echeance aujourd'hui";
  return `Echeance dans ${d} jour${d > 1 ? "s" : ""} · ${formatDate(loan.due_at)}`;
}

export default function Home() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [windowStatus, setWindowStatus] = useState<LoanWindowStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [repayingId, setRepayingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  const current = loans.find((l) => l.status === "active" || l.status === "late");
  const waiting = loans.find((l) => l.status === "requested");
  const canRequest = Boolean(windowStatus?.open) && !current && !waiting;
  const repaidLoans = loans.filter((l) => l.status === "repaid");
  const totalBorrowed = loans
    .filter((l) => l.status !== "requested" && l.status !== "cancelled")
    .reduce((s, l) => s + l.amount, 0);
  // Alerte dans l'app : pret en retard ou arrivant a echeance sous peu.
  const alertLoan =
    current && (current.status === "late" || (current.due_at !== null && daysUntil(current.due_at) <= REMINDER_DAYS))
      ? current
      : undefined;
  const history = loans.filter((l) => l !== current);

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
    >
      <Text style={styles.greeting}>Bonjour {user?.first_name ?? user?.name ?? ""}</Text>
      <Text style={styles.greetingSub}>Empruntez de 10 000 a 100 000 XOF et remboursez a 30 jours.</Text>

      <EmailBanner verified={Boolean(user?.email_verified_at)} />
      <PaymentBanner payments={pending.payments} mode={pending.mode} onCancel={pending.cancel} />

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {/* Carte principale : pret en cours, ou invitation a emprunter */}
      <View style={styles.hero}>
        {current ? (
          <>
            <Text style={styles.heroLabel}>{current.status === "late" ? "Pret en retard" : "A rembourser"}</Text>
            <Text style={styles.heroValue}>{formatXOF(current.amount_due ?? current.amount)}</Text>
            <Text style={[styles.heroSub, current.status === "late" && styles.heroSubLate]}>{dueText(current)}</Text>
            <View style={styles.heroTrack}>
              <View
                style={[
                  styles.heroTrackFill,
                  {
                    width: `${Math.round(progressOf(current) * 100)}%`,
                    backgroundColor: current.status === "late" ? "#FF8A80" : colors.accent,
                  },
                ]}
              />
            </View>
            <Pressable
              style={[styles.heroButton, repayingId === current.id && styles.buttonBusy]}
              onPress={() => repay(current)}
              disabled={repayingId === current.id}
            >
              {repayingId === current.id ? (
                <ActivityIndicator color={colors.primary} />
              ) : (
                <Text style={styles.heroButtonText}>Rembourser avec Wave</Text>
              )}
            </Pressable>
          </>
        ) : waiting ? (
          <>
            <Text style={styles.heroLabel}>Demande en cours</Text>
            <Text style={styles.heroValue}>{formatXOF(waiting.amount)}</Text>
            <Text style={styles.heroSub}>En attente d'un preteur. Vous serez prevenu des qu'elle est financee.</Text>
          </>
        ) : (
          <>
            <Text style={styles.heroLabel}>Pret disponible</Text>
            <Text style={styles.heroValue}>10 000 a 100 000 XOF</Text>
            <Text style={styles.heroSub}>Cout de 1,9 % pour 30 jours, affiche avant de valider.</Text>
            <Pressable
              style={[styles.heroButton, !canRequest && styles.buttonDisabled]}
              disabled={!canRequest}
              onPress={() => router.push("/loan-request")}
            >
              <Text style={styles.heroButtonText}>Demander un pret</Text>
            </Pressable>
          </>
        )}
        <View style={styles.statsRow}>
          <Stat value={formatXOF(totalBorrowed)} label="Total emprunte" />
          <View style={styles.statDivider} />
          <Stat value={String(repaidLoans.length)} label={repaidLoans.length > 1 ? "Prets rembourses" : "Pret rembourse"} />
          <View style={styles.statDivider} />
          <Stat value={String(loans.length)} label={loans.length > 1 ? "Demandes" : "Demande"} />
        </View>
      </View>

      {alertLoan ? (
        <View style={styles.alert}>
          <Text style={styles.alertText}>
            {alertLoan.status === "late"
              ? `Votre pret #${alertLoan.id} est en retard. Remboursez des que possible pour eviter des frais.`
              : `Votre pret #${alertLoan.id} arrive bientot a echeance. Pensez a le rembourser.`}
          </Text>
        </View>
      ) : null}

      {!windowStatus?.open ? (
        <View style={styles.notice}>
          <Text style={styles.noticeTitle}>Demandes fermees pour le moment</Text>
          <Text style={styles.noticeText}>
            Les demandes de pret ouvrent le {windowStatus?.openDay} de chaque mois, jusqu'au {windowStatus?.closeDay} du mois
            suivant.
          </Text>
        </View>
      ) : (current || waiting) && !alertLoan ? (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            {current
              ? "Remboursez votre pret en cours avant d'en redemander un."
              : "Une seule demande a la fois : attendez qu'elle soit financee."}
          </Text>
        </View>
      ) : null}

      {/* Historique */}
      <Text style={styles.sectionTitle}>{current ? "Autres prets" : "Vos prets"}</Text>
      {history.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>{current ? "Aucun autre pret" : "Pas encore de pret"}</Text>
          <Text style={styles.emptyText}>
            {current
              ? "Vos prets precedents apparaitront ici une fois rembourses."
              : "Faites une demande : un preteur la finance, les fonds arrivent sur votre compte Wave, et vous remboursez a 30 jours."}
          </Text>
        </View>
      ) : (
        history.map((loan) => {
          const pill = PILL[loan.status] ?? PILL.requested;
          return (
            <View key={loan.id} style={styles.card}>
              <View style={styles.cardTop}>
                <Text style={styles.amount}>{formatXOF(loan.amount)}</Text>
                <View style={[styles.pill, { backgroundColor: pill.bg }]}>
                  <Text style={[styles.pillText, { color: pill.fg }]}>{STATUS_LABELS[loan.status] ?? loan.status}</Text>
                </View>
              </View>
              {loan.status === "repaid" && loan.repaid_at ? (
                <Text style={styles.meta}>Rembourse le {formatDate(loan.repaid_at)}</Text>
              ) : loan.status === "requested" ? (
                <Text style={styles.meta}>Demande du {formatDate(loan.requested_at)}</Text>
              ) : null}
              {loan.interest_amount !== null && loan.status !== "cancelled" ? (
                <Text style={styles.meta}>
                  Cout du pret : <Text style={styles.metaStrong}>{formatXOF(loan.interest_amount)}</Text> (1,9 %)
                </Text>
              ) : null}
            </View>
          );
        })
      )}

      {/* Comment ca marche */}
      <View style={styles.howto}>
        <Text style={styles.howtoTitle}>Comment ca marche</Text>
        <Text style={styles.howtoLine}>• Vous demandez un pret ; un preteur le finance en entier.</Text>
        <Text style={styles.howtoLine}>• Les fonds arrivent sur votre compte Wave.</Text>
        <Text style={styles.howtoLine}>• A 30 jours, vous remboursez le montant et 1,9 % de cout, avec Wave.</Text>
      </View>

      <Pressable style={styles.footerLink} onPress={() => router.push("/change-password")}>
        <Text style={styles.footerLinkText}>Changer le mot de passe</Text>
      </Pressable>
      <Pressable style={styles.footerLink} onPress={logout}>
        <Text style={styles.footerLinkText}>Se deconnecter</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background },
  container: { padding: spacing.lg, backgroundColor: colors.background, flexGrow: 1, paddingBottom: spacing.xl },
  greeting: { fontSize: 24, fontWeight: "800", color: colors.primary },
  greetingSub: { fontSize: 14, color: colors.textMuted, marginTop: spacing.xs, marginBottom: spacing.md },

  hero: { backgroundColor: colors.primary, borderRadius: 16, padding: spacing.lg, marginBottom: spacing.md },
  heroLabel: { color: "rgba(255,255,255,0.7)", fontSize: 12, fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.6 },
  heroValue: { color: "#fff", fontSize: 30, fontWeight: "800", marginTop: spacing.xs },
  heroSub: { color: colors.accent, fontSize: 13, marginTop: spacing.xs, fontWeight: "600" },
  heroSubLate: { color: "#FF8A80" },
  heroTrack: { height: 6, backgroundColor: "rgba(255,255,255,0.2)", borderRadius: 3, overflow: "hidden", marginTop: spacing.md },
  heroTrackFill: { height: 6, borderRadius: 3 },
  heroButton: {
    backgroundColor: colors.accent,
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.md,
  },
  heroButtonText: { color: colors.primary, fontWeight: "800", fontSize: 15 },
  buttonDisabled: { opacity: 0.4 },
  buttonBusy: { opacity: 0.7 },
  statsRow: {
    flexDirection: "row",
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.18)",
  },
  stat: { flex: 1 },
  statValue: { color: "#fff", fontSize: 15, fontWeight: "700" },
  statLabel: { color: "rgba(255,255,255,0.65)", fontSize: 11, marginTop: 2 },
  statDivider: { width: 1, backgroundColor: "rgba(255,255,255,0.18)", marginHorizontal: spacing.sm },

  errorBox: { backgroundColor: "#FDE7E5", borderRadius: 10, padding: spacing.md, marginBottom: spacing.sm },
  errorText: { color: colors.danger, fontSize: 13, fontWeight: "600" },
  alert: { backgroundColor: "#FDE7E5", borderRadius: 10, padding: spacing.md, marginBottom: spacing.sm },
  alertText: { color: colors.danger, fontSize: 13, fontWeight: "600" },
  notice: { backgroundColor: "#FFF4D6", borderRadius: 10, padding: spacing.md, marginBottom: spacing.sm },
  noticeTitle: { color: "#7A5B00", fontSize: 13, fontWeight: "800", marginBottom: 2 },
  noticeText: { color: "#7A5B00", fontSize: 13, lineHeight: 18 },

  sectionTitle: { fontSize: 17, fontWeight: "800", color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm },
  empty: {
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: "dashed",
  },
  emptyTitle: { fontSize: 15, fontWeight: "700", color: colors.text, marginBottom: spacing.xs },
  emptyText: { fontSize: 13, color: colors.textMuted, lineHeight: 19 },

  card: {
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.xs },
  amount: { fontWeight: "800", fontSize: 20, color: colors.text },
  meta: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  metaStrong: { color: colors.text, fontWeight: "700" },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { fontSize: 12, fontWeight: "700" },

  howto: { backgroundColor: "#E9F1EE", borderRadius: 12, padding: spacing.md, marginTop: spacing.lg },
  howtoTitle: { fontWeight: "800", color: colors.primary, marginBottom: spacing.xs },
  howtoLine: { fontSize: 13, color: colors.text, lineHeight: 20 },

  footerLink: { marginTop: spacing.lg, alignItems: "center" },
  footerLinkText: { color: colors.textMuted, fontSize: 13 },
});
