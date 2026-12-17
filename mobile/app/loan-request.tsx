import { useMemo, useState } from "react";
import { View, Text, TextInput, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { apiPost } from "../src/api/client";
import type { Loan } from "../src/api/types";
import { colors, spacing, type } from "../src/theme";
import { formatDate } from "../src/format";
import { ActionButton } from "../src/components/motion";
import { noWebOutline } from "../src/components/ui";
import { SuccessMoment } from "../src/components/SuccessMoment";

// Correspond a src/config/interestModel.ts / loanRules.ts cote serveur.
// Le serveur reste la source de verite - ceci n'est qu'un apercu instantane.
const BORROWER_MONTHLY_RATE = 0.019;
const LOAN_MIN_AMOUNT = 10_000;
const LOAN_MAX_AMOUNT = 100_000;

const DAY_MS = 24 * 60 * 60 * 1000;

function formatXOF(amount: number): string {
  return `${amount.toLocaleString("fr-FR")} XOF`;
}

export default function LoanRequest() {
  const router = useRouter();
  const [amountText, setAmountText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const amount = parseInt(amountText.replace(/[^\d]/g, ""), 10) || 0;
  const interest = useMemo(() => Math.round(amount * BORROWER_MONTHLY_RATE), [amount]);
  const isValidAmount = amount >= LOAN_MIN_AMOUNT && amount <= LOAN_MAX_AMOUNT;

  async function submit() {
    if (!isValidAmount) {
      setError(`Le montant doit être entre ${formatXOF(LOAN_MIN_AMOUNT)} et ${formatXOF(LOAN_MAX_AMOUNT)}.`);
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await apiPost<{ loan: Loan }>("/api/mobile/loans", { amount });
      // Meme destination qu'avant, apres l'ecran de confirmation.
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de la demande.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.container}>
      <SuccessMoment
        visible={sent}
        title="Demande envoyée"
        amount={amount}
        caption="Vous serez prévenu dès qu'un prêteur la finance."
        onContinue={() => router.replace("/home")}
      />
      {/* Le montant demande en heros */}
      <View style={styles.hero}>
        <Text style={styles.label}>Montant souhaité</Text>
        <View style={styles.amountRow}>
          {/* Le texte invisible donne sa largeur au champ, pour que "FCFA" le suive. */}
          <View>
            <Text style={[styles.amountInput, styles.amountSizer]} aria-hidden>
              {amountText || "0"}
            </Text>
            <TextInput
              style={[styles.amountInput, styles.amountField]}
              placeholder="0"
              placeholderTextColor="#8C8C8C" // 3,1:1 sur le fond, seuil AA des grands textes
              keyboardType="number-pad"
              value={amountText}
              onChangeText={setAmountText}
              accessibilityLabel="Montant souhaité en FCFA"
            />
          </View>
          <Text style={styles.currency}>FCFA</Text>
        </View>
        <Text style={styles.range}>
          Entre {formatXOF(LOAN_MIN_AMOUNT)} et {formatXOF(LOAN_MAX_AMOUNT)}
        </Text>
      </View>

      {amount > 0 ? (
        <View style={styles.preview}>
          <View style={styles.previewRow}>
            <Text style={styles.previewLabel}>Taux</Text>
            <Text style={styles.previewValue}>1,9 % · {formatXOF(interest)}</Text>
          </View>
          <View style={styles.previewRow}>
            <Text style={styles.previewLabel}>Échéance</Text>
            <Text style={styles.previewValue}>{formatDate(new Date(Date.now() + 30 * DAY_MS).toISOString())}</Text>
          </View>
          <View style={[styles.previewRow, styles.previewTotalRow]}>
            <Text style={styles.previewLabel}>Total à rembourser</Text>
            <Text style={[styles.previewValue, styles.previewTotalValue]} accessibilityLabel={`${(amount + interest).toLocaleString("fr-FR")} francs CFA`}>
              {formatXOF(amount + interest)}
            </Text>
          </View>
        </View>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <ActionButton size="lg" label="Confirmer la demande" loadingLabel="Envoi de la demande…" onPress={submit} loading={loading} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: spacing.lg, backgroundColor: colors.background },
  hero: { alignItems: "center", paddingVertical: spacing.xl },
  label: { ...type.label, color: colors.textMuted },
  amountRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "center", marginTop: spacing.sm, maxWidth: "100%" },
  amountInput: { ...type.display, color: colors.primary, textAlign: "center", padding: 0, minWidth: 40 },
  amountSizer: { opacity: 0, paddingHorizontal: 4 },
  amountField: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, width: "100%", ...noWebOutline },
  currency: { ...type.label, color: colors.textMuted, marginLeft: spacing.sm },
  range: { ...type.label, color: colors.textMuted, marginTop: spacing.sm },
  preview: {
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.md,
  },
  previewRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: spacing.xs },
  previewLabel: { ...type.label, color: colors.textMuted },
  previewValue: { ...type.body, color: colors.text },
  previewTotalRow: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.sm, marginTop: spacing.xs },
  previewTotalValue: { fontWeight: "700", color: colors.primary },
  error: { ...type.body, color: colors.danger, marginBottom: spacing.md },
});
