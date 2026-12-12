import { useEffect, useState } from "react";
import { Text, Pressable, StyleSheet, ActivityIndicator, ScrollView, Image, Platform } from "react-native";
import { useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { File } from "expo-file-system";
import { apiGet, apiUpload } from "../src/api/client";
import { homeRouteFor, logout, errorMessage } from "../src/api/auth";
import type { User } from "../src/api/types";
import { colors, spacing } from "../src/theme";


type PickedDoc = ImagePicker.ImagePickerAsset;

async function pickDocument(): Promise<PickedDoc | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return null;
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
  if (result.canceled || result.assets.length === 0) return null;
  return result.assets[0];
}

// Sur le web, le picker fournit directement un objet File du navigateur ;
// sur iOS/Android on passe par expo-file-system (voir apiUpload).
function appendDoc(formData: FormData, field: string, doc: PickedDoc, fallbackName: string) {
  if (Platform.OS === "web" && doc.file) {
    (formData as any).append(field, doc.file, doc.fileName ?? fallbackName);
  } else {
    formData.append(field, new File(doc.uri));
  }
}

function DocPicker({
  label,
  doc,
  onPick,
}: {
  label: string;
  doc: PickedDoc | null;
  onPick: () => void;
}) {
  return (
    <Pressable style={styles.docPicker} onPress={onPick}>
      {doc ? (
        <Image source={{ uri: doc.uri }} style={styles.docThumb} />
      ) : (
        <Text style={styles.docPickerText}>📎 {label}</Text>
      )}
      {doc ? <Text style={styles.docPickerCaption}>{label} — changer</Text> : null}
    </Pressable>
  );
}

export default function Kyc() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [idDoc, setIdDoc] = useState<PickedDoc | null>(null);
  const [contractDoc, setContractDoc] = useState<PickedDoc | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const role = user?.role ?? "borrower";

  useEffect(() => {
    apiGet<{ user: User }>("/api/mobile/me")
      .then(({ user: u }) => {
        // Documents deja envoyes : rien a faire ici.
        if (u.kyc_status === "verified") router.replace(homeRouteFor(u));
        else setUser(u);
      })
      .catch(() => router.replace("/login"));
  }, []);

  async function signOut() {
    await logout();
    router.replace("/login");
  }

  async function submit() {
    if (!idDoc) {
      setError("Merci d'ajouter une photo de votre piece d'identite.");
      return;
    }
    if (role === "borrower" && !contractDoc) {
      setError("Merci d'ajouter une photo de votre contrat de travail.");
      return;
    }

    setError(null);
    setLoading(true);
    try {
      const formData = new FormData();
      appendDoc(formData, "idDocument", idDoc, "piece-identite.jpg");
      if (role === "borrower" && contractDoc) {
        appendDoc(formData, "contractDocument", contractDoc, "contrat.jpg");
      }

      const { user: updated } = await apiUpload<{ user: User }>("/api/mobile/kyc", formData);
      router.replace(homeRouteFor(updated));
    } catch (err) {
      setError(errorMessage(err, "Echec de l'envoi des documents."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Verifiez votre identite</Text>
      <Text style={styles.subtitle}>
        {role === "borrower"
          ? "Derniere etape : ajoutez votre piece d'identite et votre contrat de travail (photo ou capture). Ils servent a verifier votre identite (KYC)."
          : "Derniere etape : ajoutez votre piece d'identite (photo ou capture). Elle sert a verifier votre identite (KYC)."}
      </Text>

      <Text style={styles.label}>Piece d'identite</Text>
      <DocPicker label="Piece d'identite" doc={idDoc} onPick={async () => setIdDoc(await pickDocument())} />

      {role === "borrower" ? (
        <>
          <Text style={styles.label}>Contrat de travail</Text>
          <DocPicker
            label="Contrat de travail"
            doc={contractDoc}
            onPick={async () => setContractDoc(await pickDocument())}
          />
        </>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Pressable style={styles.button} onPress={submit} disabled={loading}>
        {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Envoyer mes documents</Text>}
      </Pressable>
      <Pressable style={styles.signOut} onPress={signOut}>
        <Text style={styles.signOutText}>Se deconnecter</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, backgroundColor: colors.background, flexGrow: 1 },
  title: { fontSize: 22, fontWeight: "700", color: colors.primary, marginBottom: spacing.sm },
  subtitle: { fontSize: 14, color: colors.textMuted, marginBottom: spacing.lg },
  label: { fontSize: 13, fontWeight: "600", color: colors.text, marginBottom: spacing.xs, marginTop: spacing.sm },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: spacing.md,
    fontSize: 16,
    backgroundColor: colors.card,
    marginBottom: spacing.sm,
  },
  signOut: { marginTop: spacing.lg, alignItems: "center" },
  signOutText: { color: colors.textMuted, fontSize: 13 },
  docPicker: {
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: "dashed",
    borderRadius: 10,
    padding: spacing.md,
    alignItems: "center",
    backgroundColor: colors.card,
    marginBottom: spacing.sm,
  },
  docPickerText: { color: colors.textMuted, fontSize: 14 },
  docThumb: { width: 120, height: 90, borderRadius: 8, marginBottom: spacing.xs },
  docPickerCaption: { fontSize: 12, color: colors.primary },
  error: { color: colors.danger, marginTop: spacing.sm, marginBottom: spacing.sm },
  button: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    padding: spacing.md,
    alignItems: "center",
    marginTop: spacing.md,
  },
  buttonText: { color: "#fff", fontWeight: "600", fontSize: 16 },
});
