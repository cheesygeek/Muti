import { useCallback, useState } from "react";
import { View, Text, StyleSheet, ScrollView, RefreshControl } from "react-native";
import { useRouter, useFocusEffect, Stack } from "expo-router";
import { apiGet, apiPost } from "../src/api/client";
import { logout as signOut } from "../src/api/auth";
import { EmailBanner } from "../src/components/EmailBanner";
import type { User, Loan, LoanWindowStatus, PaymentStart } from "../src/api/types";
import { PaymentBanner } from "../src/components/PaymentBanner";
import { usePendingPayments } from "../src/usePendingPayments";
import { openCheckout } from "../src/payments";
import { colors, spacing, type } from "../src/theme";
import { formatXOF, spokenXOF, formatDate, parseDate, daysUntil, STATUS_LABELS } from "../src/format";
import { registerForPush } from "../src/notifications";
import { ActionButton, AccountMenu, SkeletonHandoff, initialsOf } from "../src/components/motion";
import { EmptyState, ErrorState, LinkText, fitOneLine } from "../src/components/ui";
import { DashboardLoading, isAuthError, loadErrorMessage } from "../src/components/screenStates";
import { SuccessMoment } from "../src/components/SuccessMoment";
import { rememberPayment, takeConfirmed } from "../src/successMoment";

// Meme seuil que les rappels SMS/push envoyes par le serveur.
const REMINDER_DAYS = 2;

const PILL: Record<string, { bg: string; fg: string }> = {
  requested: { bg: "#FBF3D9", fg: "#7A5B00" },
  active: { bg: "#E3F4E8", fg: colors.success },
  late: { bg: "#FDE7E5", fg: colors.danger },
  repaid: { bg: "#ECEFEE", fg: colors.textMuted },
  cancelled: { bg: "#ECEFEE", fg: colors.textMuted },
};

function Stat({ value, label, spoken }: { value: string; label: string; spoken?: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label} : ${spoken ?? value}`}>
      <Text style={styles.statValue} {...fitOneLine}>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

// Montant en heros : le nombre en display, la devise a cote en label.
// Lu "50 000 francs CFA" par les lecteurs d'ecran ; reduit plutot que coupe
// quand la police systeme est tres grande.
function HeroAmount({ value }: { value: number }) {
  return (
    <View style={styles.heroAmountRow} accessible accessibilityLabel={`${value.toLocaleString("fr-FR")} francs CFA`}>
      <Text style={styles.heroValue} {...fitOneLine}>
        {value.toLocaleString("fr-FR")}
      </Text>
      <Text style={styles.heroCurrency}>XOF</Text>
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
  const [loadError, setLoadError] = useState<string | null>(null);
  const [repaidAmount, setRepaidAmount] = useState<number | null>(null);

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
      setLoadError(null);
      // Remboursement lance depuis l'app et maintenant confirme : on le fete.
      const done = await takeConfirmed("repayment", (p) => l.some((x) => x.id === p.loanId && x.status === "repaid"));
      if (done) setRepaidAmount(done.amount);
    } catch (err) {
      // Session refusee : connexion. Reseau ou serveur en panne : ecran d'erreur.
      if (isAuthError(err)) router.replace("/login");
      else setLoadError(loadErrorMessage(err));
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
        await rememberPayment("repayment", loan.id, loan.amount_due ?? loan.amount);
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

  function retry() {
    setLoadError(null);
    load();
  }

  // Premier chargement en echec : rien a afficher d'autre que l'erreur.
  if (loadError && !user) {
    return (
      <View style={styles.errorScreen}>
        <ErrorState message={loadError} onRetry={retry} />
      </View>
    );
  }

  return (
    <SkeletonHandoff ready={user !== null} skeleton={<DashboardLoading />}>
    <SuccessMoment
      visible={repaidAmount !== null}
      title="Remboursement confirmé"
      amount={repaidAmount ?? 0}
      caption="Votre prêt est soldé. Merci de votre confiance !"
      onContinue={() => setRepaidAmount(null)}
    />
    <Stack.Screen
      options={{
        headerShadowVisible: false,
        headerRight: () => (
          <AccountMenu
            initials={initialsOf(user?.first_name, user?.last_name, user?.name)}
            items={[
              { label: "Changer le mot de passe", onPress: () => router.push("/change-password") },
              { label: "Se deconnecter", onPress: logout, danger: true },
            ]}
          />
        ),
      }}
    />
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
    >
      {/* Bloc du haut, bord a bord : pret en cours, ou invitation a emprunter */}
      <View style={styles.hero}>
        <Text style={styles.greeting}>Bonjour {user?.first_name ?? user?.name ?? ""}</Text>
        <Text style={styles.greetingSub}>Empruntez de 10 000 a 100 000 XOF et remboursez a 30 jours.</Text>
        {current ? (
          <>
            <Text style={styles.heroLabel}>{current.status === "late" ? "Pret en retard" : "A rembourser"}</Text>
            <HeroAmount value={current.amount_due ?? current.amount} />
            <Text style={[styles.heroSub, current.status === "late" && styles.heroSubLate]}>{dueText(current)}</Text>
            <View style={styles.heroTrack}>
              <View
                style={[
                  styles.heroTrackFill,
                  {
                    width: `${Math.round(progressOf(current) * 100)}%`,
                    backgroundColor: current.status === "late" ? "#FFB4AB" : colors.accent,
                  },
                ]}
              />
            </View>
            <ActionButton
              hold
              size="lg"
              label="Rembourser avec Wave"
              onPress={() => repay(current)}
              loading={repayingId === current.id}
            />
          </>
        ) : waiting ? (
          <>
            <Text style={styles.heroLabel}>Demande en cours</Text>
            <HeroAmount value={waiting.amount} />
            <Text style={styles.heroSub}>En attente d'un preteur. Vous serez prevenu des qu'elle est financee.</Text>
          </>
        ) : (
          <>
            <Text style={styles.heroLabel}>Pret disponible jusqu'a</Text>
            <HeroAmount value={100000} />
            <Text style={styles.heroSub}>Des 10 000 XOF · cout de 1,9 % pour 30 jours</Text>
            <ActionButton size="lg" label="Demander un pret" disabled={!canRequest} onPress={() => router.push("/loan-request")} />
          </>
        )}
        <View style={styles.statsRow}>
          <Stat value={formatXOF(totalBorrowed)} spoken={spokenXOF(totalBorrowed)} label="Total emprunte" />
          <View style={styles.statDivider} />
          <Stat value={String(repaidLoans.length)} label={repaidLoans.length > 1 ? "Prets rembourses" : "Pret rembourse"} />
          <View style={styles.statDivider} />
          <Stat value={String(loans.length)} label={loans.length > 1 ? "Demandes" : "Demande"} />
        </View>
      </View>

      <EmailBanner verified={Boolean(user?.email_verified_at)} />
      <PaymentBanner payments={pending.payments} mode={pending.mode} onCancel={pending.cancel} />

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {/* Actualisation en echec : on garde ce qui est affiche. */}
      {loadError ? (
        <View style={styles.errorBox} accessibilityRole="alert">
          <Text style={styles.errorText}>Mise à jour impossible. {loadError}</Text>
          <LinkText onPress={retry}>Réessayer</LinkText>
        </View>
      ) : null}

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
      {loans.length === 0 ? (
        <EmptyState
          title="Pas encore de prêt"
          text="Faites une demande : un prêteur la finance, les fonds arrivent sur votre compte Wave, et vous remboursez à 30 jours."
          actionLabel={canRequest ? "Faire une demande" : undefined}
          onAction={canRequest ? () => router.push("/loan-request") : undefined}
        />
      ) : history.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>Aucun autre pret</Text>
          <Text style={styles.emptyText}>Vos prets precedents apparaitront ici une fois rembourses.</Text>
        </View>
      ) : (
        history.map((loan) => {
          const pill = PILL[loan.status] ?? PILL.requested;
          return (
            <View key={loan.id} style={styles.card}>
              <View style={styles.cardTop}>
                <Text style={styles.amount} accessibilityLabel={spokenXOF(loan.amount)}>{formatXOF(loan.amount)}</Text>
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
    </ScrollView>
    </SkeletonHandoff>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, backgroundColor: colors.background, flexGrow: 1, paddingBottom: spacing.xl },
  errorScreen: { flex: 1, justifyContent: "center", padding: spacing.lg, backgroundColor: colors.background },

  // Bloc du haut : fond plein, bord a bord, sans carte.
  hero: {
    backgroundColor: colors.primary,
    marginHorizontal: -spacing.lg,
    marginTop: -spacing.lg,
    marginBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
  },
  greeting: { ...type.body, color: "#fff" },
  greetingSub: { ...type.body, color: "rgba(255,255,255,0.65)", marginTop: 2 },
  heroLabel: { ...type.label, color: "rgba(255,255,255,0.7)", marginTop: spacing.lg },
  heroAmountRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", marginTop: spacing.xs },
  heroValue: { ...type.display, color: "#fff" },
  heroCurrency: { ...type.label, color: colors.accent, marginLeft: spacing.sm },
  heroSub: { ...type.label, color: colors.accent, marginTop: spacing.xs },
  // Rouge clair lisible sur le vert (5,6:1).
  heroSubLate: { color: "#FFB4AB" },
  heroTrack: { height: 6, backgroundColor: "rgba(255,255,255,0.2)", borderRadius: 3, overflow: "hidden", marginTop: spacing.md },
  heroTrackFill: { height: 6, borderRadius: 3 },
  statsRow: {
    flexDirection: "row",
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.18)",
  },
  stat: { flex: 1 },
  statValue: { ...type.body, color: "#fff" },
  // Espacement resserre : "Pret rembourse" tient sur une ligne a 320 px.
  statLabel: { ...type.label, letterSpacing: 0.3, color: "rgba(255,255,255,0.7)", marginTop: 2 },
  statDivider: { width: 1, backgroundColor: "rgba(255,255,255,0.18)", marginHorizontal: spacing.sm },

  errorBox: { backgroundColor: "#FDE7E5", borderRadius: 10, padding: spacing.md, marginBottom: spacing.sm },
  errorText: { ...type.body, color: colors.danger },
  alert: { backgroundColor: "#FDE7E5", borderRadius: 10, padding: spacing.md, marginBottom: spacing.sm },
  alertText: { ...type.body, color: colors.danger },
  notice: { backgroundColor: "#FFF4D6", borderRadius: 10, padding: spacing.md, marginBottom: spacing.sm },
  noticeTitle: { ...type.label, color: "#7A5B00", marginBottom: spacing.xs },
  noticeText: { ...type.body, color: "#7A5B00", lineHeight: 22 },

  sectionTitle: { ...type.label, color: colors.textMuted, marginTop: spacing.lg, marginBottom: spacing.sm },
  empty: {
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: "dashed",
  },
  emptyTitle: { ...type.body, color: colors.text, marginBottom: spacing.xs },
  emptyText: { ...type.body, color: colors.textMuted, lineHeight: 22 },

  card: {
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.xs },
  amount: { ...type.body, fontWeight: "600", color: colors.text },
  meta: { ...type.body, color: colors.textMuted, marginTop: 2 },
  metaStrong: { color: colors.text },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { ...type.label },

  howto: { backgroundColor: "#E9F1EE", borderRadius: 12, padding: spacing.md, marginTop: spacing.lg },
  howtoTitle: { ...type.label, color: colors.primary, marginBottom: spacing.sm },
  howtoLine: { ...type.body, color: colors.text, lineHeight: 24 },
});
