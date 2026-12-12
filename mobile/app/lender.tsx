import { useCallback, useState } from "react";
import { View, Text, Pressable, StyleSheet, ActivityIndicator, ScrollView, RefreshControl } from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { apiGet, apiPost } from "../src/api/client";
import { logout as signOut } from "../src/api/auth";
import { EmailBanner } from "../src/components/EmailBanner";
import type { User, LenderRequest, LenderFunding, LoanStatus, LoanWindowStatus, PaymentStart } from "../src/api/types";
import { PaymentBanner } from "../src/components/PaymentBanner";
import { usePendingPayments } from "../src/usePendingPayments";
import { openCheckout } from "../src/payments";
import { colors, spacing } from "../src/theme";
import { formatXOF, formatDate, parseDate, daysUntil, STATUS_LABELS } from "../src/format";
import { registerForPush } from "../src/notifications";

const DAY_MS = 24 * 60 * 60 * 1000;

const PILL: Record<string, { bg: string; fg: string }> = {
  active: { bg: "#E3F4E8", fg: colors.success },
  late: { bg: "#FDE7E5", fg: colors.danger },
  repaid: { bg: "#ECEFEE", fg: colors.textMuted },
};

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

// Avancement d'un pret dans ses 30 jours (0 a 1).
function progressOf(f: LenderFunding): number {
  if (!f.due_at) return 0;
  const start = parseDate(f.funded_at).getTime();
  const end = new Date(f.due_at).getTime();
  return Math.min(1, Math.max(0, (Date.now() - start) / (end - start)));
}

function dueText(f: LenderFunding): string {
  if (f.status === "repaid") return f.repaid_at ? `Rembourse le ${formatDate(f.repaid_at)}` : "Rembourse";
  if (!f.due_at) return "";
  const d = daysUntil(f.due_at);
  if (f.status === "late" || d < 0) return "Echeance depassee";
  if (d === 0) return "Echeance aujourd'hui";
  return `Echeance dans ${d} jour${d > 1 ? "s" : ""} · ${formatDate(f.due_at)}`;
}

export default function Lender() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [requests, setRequests] = useState<LenderRequest[]>([]);
  const [fundings, setFundings] = useState<LenderFunding[]>([]);
  const [windowStatus, setWindowStatus] = useState<LoanWindowStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirmId, setConfirmId] = useState<number | null>(null);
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
      const [{ requests: r }, { fundings: f }, w] = await Promise.all([
        apiGet<{ requests: LenderRequest[] }>("/api/mobile/lender/requests"),
        apiGet<{ fundings: LenderFunding[] }>("/api/mobile/lender/fundings"),
        apiGet<LoanWindowStatus>("/api/mobile/loan-window"),
      ]);
      setUser(u);
      setRequests(r);
      setFundings(f);
      setWindowStatus(w);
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

  // Paiements Wave en cours : on recharge les prets des qu'un paiement est regle.
  const pending = usePendingPayments(load);

  async function fund(request: LenderRequest) {
    setFundingId(request.id);
    setMessage(null);
    try {
      // Le pret n'est finance qu'une fois le paiement Wave confirme.
      const { payment } = await apiPost<PaymentStart>(`/api/mobile/lender/requests/${request.id}/fund`);
      if (payment.checkout_url) {
        pending.track();
        openCheckout(payment.checkout_url);
      }
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Echec du financement.", ok: false });
      await load();
    } finally {
      setFundingId(null);
      setConfirmId(null);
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

  // Synthese du portefeuille.
  const running = fundings.filter((f) => f.status === "active" || f.status === "late");
  const committed = running.reduce((sum, f) => sum + f.amount, 0);
  const expectedGain = running.reduce((sum, f) => sum + (f.expected_return - f.amount), 0);
  const earned = fundings.filter((f) => f.status === "repaid").reduce((sum, f) => sum + (f.expected_return - f.amount), 0);

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
    >
      <Text style={styles.greeting}>Bonjour {user?.first_name ?? user?.name ?? ""}</Text>
      <Text style={styles.greetingSub}>Financez des prets de 30 jours et recevez capital + interets.</Text>

      <EmailBanner verified={Boolean(user?.email_verified_at)} />

      {/* Synthese */}
      <View style={styles.hero}>
        <Text style={styles.heroLabel}>Capital engage</Text>
        <Text style={styles.heroValue}>{formatXOF(committed)}</Text>
        <Text style={styles.heroSub}>
          {running.length === 0
            ? "Aucun pret en cours pour le moment."
            : `${running.length} pret${running.length > 1 ? "s" : ""} en cours · gain attendu ${formatXOF(expectedGain)}`}
        </Text>
        <View style={styles.statsRow}>
          <Stat value={formatXOF(earned)} label="Gains recus" />
          <View style={styles.statDivider} />
          <Stat value={String(fundings.length)} label={fundings.length > 1 ? "Prets finances" : "Pret finance"} />
          <View style={styles.statDivider} />
          <Stat value={String(requests.length)} label={requests.length > 1 ? "Demandes ouvertes" : "Demande ouverte"} />
        </View>
      </View>

      <PaymentBanner payments={pending.payments} mode={pending.mode} onCancel={pending.cancel} />

      {message ? (
        <View style={[styles.banner, message.ok ? styles.bannerOk : styles.bannerError]}>
          <Text style={[styles.bannerText, { color: message.ok ? colors.success : colors.danger }]}>{message.text}</Text>
        </View>
      ) : null}

      {/* Demandes */}
      <Text style={styles.sectionTitle}>Demandes a financer</Text>
      {requests.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>Aucune demande pour le moment</Text>
          <Text style={styles.emptyText}>
            {windowStatus && !windowStatus.open
              ? `Les emprunteurs peuvent faire une demande du ${windowStatus.openDay} de chaque mois jusqu'au ${windowStatus.closeDay} du mois suivant. Revenez a cette periode, ou tirez pour actualiser.`
              : "De nouvelles demandes apparaissent des qu'un emprunteur en fait une. Tirez pour actualiser."}
          </Text>
        </View>
      ) : (
        requests.map((r) => {
          const confirming = confirmId === r.id;
          const dueDate = new Date(Date.now() + r.tenor_days * DAY_MS).toISOString();
          return (
            <View key={r.id} style={[styles.card, styles.requestCard]}>
              <View style={styles.cardTop}>
                <Text style={styles.amount}>{formatXOF(r.amount)}</Text>
                <View style={styles.gainBadge}>
                  <Text style={styles.gainBadgeText}>+{formatXOF(r.lender_return)}</Text>
                </View>
              </View>
              <Text style={styles.meta}>
                {r.tenor_days} jours · echeance vers le {formatDate(dueDate)}
              </Text>
              <Text style={styles.meta}>
                Rendement {((r.lender_return / r.amount) * 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} % (50 % de l'interet)
              </Text>

              {confirming ? (
                <View style={styles.confirmBox}>
                  <Text style={styles.confirmText}>
                    Vous allez payer {formatXOF(r.amount)} avec Wave pour financer ce pret. Vous recevrez{" "}
                    {formatXOF(r.amount + r.lender_return)} sur votre compte Wave a l'echeance.
                    {pending.mode === "mock" ? " (Mode test : simulation, aucun argent reel.)" : ""}
                  </Text>
                  <View style={styles.confirmRow}>
                    <Pressable style={[styles.btn, styles.btnGhost]} onPress={() => setConfirmId(null)} disabled={fundingId !== null}>
                      <Text style={styles.btnGhostText}>Annuler</Text>
                    </Pressable>
                    <Pressable style={[styles.btn, styles.btnPrimary]} onPress={() => fund(r)} disabled={fundingId !== null}>
                      {fundingId === r.id ? (
                        <ActivityIndicator color="#fff" />
                      ) : (
                        <Text style={styles.btnPrimaryText}>Payer avec Wave</Text>
                      )}
                    </Pressable>
                  </View>
                </View>
              ) : (
                <Pressable style={[styles.btn, styles.btnAccent]} onPress={() => setConfirmId(r.id)}>
                  <Text style={styles.btnAccentText}>Financer ce pret</Text>
                </Pressable>
              )}
            </View>
          );
        })
      )}

      {/* Prets finances */}
      <Text style={styles.sectionTitle}>Mes prets finances</Text>
      {fundings.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>Pas encore de pret finance</Text>
          <Text style={styles.emptyText}>
            Vos prets apparaitront ici avec leur echeance et le gain attendu. Le capital est rembourse en une fois, a 30 jours.
          </Text>
        </View>
      ) : (
        fundings.map((f) => {
          const pill = PILL[f.status as LoanStatus] ?? PILL.active;
          const gain = f.expected_return - f.amount;
          return (
            <View key={f.id} style={styles.card}>
              <View style={styles.cardTop}>
                <Text style={styles.amount}>{formatXOF(f.amount)}</Text>
                <View style={[styles.pill, { backgroundColor: pill.bg }]}>
                  <Text style={[styles.pillText, { color: pill.fg }]}>{STATUS_LABELS[f.status] ?? f.status}</Text>
                </View>
              </View>
              {f.status === "active" || f.status === "late" ? (
                <View style={styles.track}>
                  <View
                    style={[
                      styles.trackFill,
                      { width: `${Math.round(progressOf(f) * 100)}%`, backgroundColor: f.status === "late" ? colors.danger : colors.primary },
                    ]}
                  />
                </View>
              ) : null}
              <Text style={styles.meta}>{dueText(f)}</Text>
              <Text style={styles.meta}>
                {f.status === "repaid" ? "Recu" : "Retour attendu"} : <Text style={styles.metaStrong}>{formatXOF(f.expected_return)}</Text> (dont{" "}
                {formatXOF(gain)} de gain)
              </Text>
            </View>
          );
        })
      )}

      {/* Comment ca marche */}
      <View style={styles.howto}>
        <Text style={styles.howtoTitle}>Comment ca marche</Text>
        <Text style={styles.howtoLine}>• Vous financez une demande en entier : un pret, un emprunteur. Vous payez avec Wave ; l'emprunteur recoit les fonds sur son compte Wave.</Text>
        <Text style={styles.howtoLine}>• A 30 jours, vous recevez le capital et la moitie des interets, sur votre compte Wave.</Text>
        <Text style={styles.howtoLine}>• L'identite des emprunteurs reste confidentielle : seul Muti la connait.</Text>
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
  heroValue: { color: "#fff", fontSize: 32, fontWeight: "800", marginTop: spacing.xs },
  heroSub: { color: colors.accent, fontSize: 13, marginTop: spacing.xs, fontWeight: "600" },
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

  banner: { borderRadius: 10, padding: spacing.md, marginBottom: spacing.sm },
  bannerOk: { backgroundColor: "#E3F4E8" },
  bannerError: { backgroundColor: "#FDE7E5" },
  bannerText: { fontSize: 13, fontWeight: "600" },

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
  requestCard: { borderLeftWidth: 4, borderLeftColor: colors.accent },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.xs },
  amount: { fontWeight: "800", fontSize: 20, color: colors.text },
  meta: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  metaStrong: { color: colors.text, fontWeight: "700" },
  gainBadge: { backgroundColor: "#FBF3D9", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  gainBadgeText: { color: "#7A5B00", fontWeight: "700", fontSize: 13 },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { fontSize: 12, fontWeight: "700" },

  track: { height: 6, backgroundColor: "#ECEFEE", borderRadius: 3, overflow: "hidden", marginVertical: spacing.sm },
  trackFill: { height: 6, borderRadius: 3 },

  btn: { borderRadius: 10, paddingVertical: 12, alignItems: "center", justifyContent: "center", marginTop: spacing.md },
  btnAccent: { backgroundColor: colors.accent },
  btnAccentText: { color: colors.primary, fontWeight: "800", fontSize: 15 },
  btnPrimary: { backgroundColor: colors.primary, flex: 1 },
  btnPrimaryText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  btnGhost: { borderWidth: 1, borderColor: colors.border, flex: 1, backgroundColor: colors.card },
  btnGhostText: { color: colors.text, fontWeight: "600", fontSize: 15 },
  confirmBox: { marginTop: spacing.sm, backgroundColor: "#F4F6F5", borderRadius: 10, padding: spacing.md },
  confirmText: { fontSize: 13, color: colors.text, lineHeight: 19 },
  confirmRow: { flexDirection: "row", gap: spacing.sm },

  howto: { backgroundColor: "#E9F1EE", borderRadius: 12, padding: spacing.md, marginTop: spacing.lg },
  howtoTitle: { fontWeight: "800", color: colors.primary, marginBottom: spacing.xs },
  howtoLine: { fontSize: 13, color: colors.text, lineHeight: 20 },

  footerLink: { marginTop: spacing.lg, alignItems: "center" },
  footerLinkText: { color: colors.textMuted, fontSize: 13 },
});
