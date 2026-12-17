import { useEffect, useState } from "react";
import { View, Text, Pressable, StyleSheet, ScrollView, Image, Platform } from "react-native";
import { useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { File } from "expo-file-system";
import { apiGet, apiUpload } from "../src/api/client";
import { homeRouteFor, logout, errorMessage } from "../src/api/auth";
import type { User } from "../src/api/types";
import { colors, spacing, type } from "../src/theme";
import { Button } from "../src/components/ui";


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

// Etape numerotee : pastille or avec le numero, puis l'intitule.
function StepLabel({ n, children }: { n: number; children: string }) {
  return (
    <View style={styles.step}>
      <View style={styles.stepBadge}>
        <Text style={styles.stepNumber}>{n}</Text>
      </View>
      <Text style={styles.stepText}>{children}</Text>
    </View>
  );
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
    <Pressable style={styles.docPicker} onPress={onPick} accessibilityRole="button" accessibilityLabel={doc ? `${label}, changer la photo` : `Ajouter : ${label}`}>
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
      setError("Merci d'ajouter une photo de votre pièce d'identité.");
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
      setError(errorMessage(err, "Échec de l'envoi des documents."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Vérifiez votre identité</Text>
      <Text style={styles.subtitle}>
        {role === "borrower"
          ? "Dernière étape : ajoutez votre pièce d'identité et votre contrat de travail (photo ou capture). Ils servent à vérifier votre identité (KYC)."
          : "Dernière étape : ajoutez votre pièce d'identité (photo ou capture). Elle sert à vérifier votre identité (KYC)."}
      </Text>

      <StepLabel n={1}>Pièce d'identité</StepLabel>
      <DocPicker label="Pièce d'identité" doc={idDoc} onPick={async () => setIdDoc(await pickDocument())} />

      {role === "borrower" ? (
        <>
          <StepLabel n={2}>Contrat de travail</StepLabel>
          <DocPicker
            label="Contrat de travail"
            doc={contractDoc}
            onPick={async () => setContractDoc(await pickDocument())}
          />
        </>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Button onPress={submit} loading={loading}>
        Envoyer mes documents
      </Button>
      <Pressable style={styles.signOut} onPress={signOut} accessibilityRole="button">
        <Text style={styles.signOutText}>Se déconnecter</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, backgroundColor: colors.background, flexGrow: 1 },
  // Exception unique a l'echelle : display ramene a 40 pour le titre d'etape.
  title: { ...type.display, fontSize: 40, letterSpacing: -1, color: colors.primary, marginBottom: spacing.sm },
  subtitle: { ...type.body, color: colors.textMuted, marginBottom: spacing.lg },
  step: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.md, marginBottom: spacing.sm },
  stepBadge: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
  stepNumber: { ...type.label, color: colors.primary, letterSpacing: 0 },
  stepText: { ...type.label, color: colors.textMuted },
  signOut: { marginTop: spacing.lg, alignSelf: "center", minHeight: 44, minWidth: 44, paddingHorizontal: spacing.md, alignItems: "center", justifyContent: "center" },
  signOutText: { ...type.body, color: colors.textMuted },
  docPicker: {
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: "dashed",
    borderRadius: 12,
    padding: spacing.md,
    alignItems: "center",
    backgroundColor: colors.card,
    marginBottom: spacing.sm,
  },
  docPickerText: { ...type.body, color: colors.textMuted },
  docThumb: { width: 120, height: 90, borderRadius: 8, marginBottom: spacing.xs },
  docPickerCaption: { ...type.label, color: colors.primary },
  error: { ...type.body, color: colors.danger, marginTop: spacing.sm, marginBottom: spacing.sm },
});
