import { listActiveLoansDueSoon, markReminderSent } from "../db/queries/loans.js";
import { getUserById } from "../db/queries/users.js";
import { isSmsConfigured, sendSms } from "../notifications/sms.js";
import { sendPushToUser } from "../notifications/push.js";
import { getAmountDue } from "./repaymentService.js";
import { formatXOF } from "../lib/format.js";
import { REMINDER_DAYS_BEFORE_DUE } from "../config/loanRules.js";
import { APP_URL } from "../config/twilio.js";
import { isValidE164 } from "../lib/phone.js";

// Rappel avant echeance, sur deux canaux : notification push (si l'app est
// installee et les notifications autorisees) et SMS (si un expediteur Twilio
// est configure). Le troisieme canal, l'alerte dans l'app, est calcule cote
// client a partir de l'echeance du pret et ne passe pas par ici.
//
// Un pret n'est marque "rappele" que si au moins un canal a effectivement
// livre le message. Si aucun canal n'est disponible, rien n'est marque et le
// controle suivant (toutes les heures) retentera.
export async function runLoanReminderCheck(): Promise<{
  remindersSent: number[];
  failed: number[];
  skipped: number[];
}> {
  const dueSoon = listActiveLoansDueSoon(REMINDER_DAYS_BEFORE_DUE);
  const remindersSent: number[] = [];
  const failed: number[] = [];
  const skipped: number[] = [];

  for (const loan of dueSoon) {
    const borrower = getUserById(loan.borrower_id);
    if (!borrower) continue;

    const amountDue = formatXOF(getAmountDue(loan));
    const dueDate = loan.due_at ? loan.due_at.slice(0, 10) : "bientot";

    let delivered = false;
    let attempted = false;

    // Push
    try {
      const pushed = await sendPushToUser(
        borrower.id,
        "Echeance de votre pret Muti",
        `Votre pret #${loan.id} arrive a echeance le ${dueDate}. A rembourser : ${amountDue}.`,
        { loanId: loan.id, type: "due_reminder" }
      );
      if (pushed) delivered = true;
    } catch (err) {
      console.error(`Echec du push de rappel pour le pret #${loan.id} :`, err);
    }

    // SMS (ASCII uniquement : evite l'encodage UCS-2, plus cher et plus court)
    // Les anciens comptes archives ont un numero prefixe "legacy:" : pas de SMS.
    if (isSmsConfigured() && isValidE164(borrower.phone_number)) {
      attempted = true;
      const body =
        `Muti : votre pret #${loan.id} arrive a echeance le ${dueDate}. ` +
        `Montant a rembourser : ${amountDue}. Remboursez sur ${APP_URL}/app`;
      try {
        await sendSms(borrower.phone_number, body);
        delivered = true;
      } catch (err) {
        console.error(`Echec du SMS de rappel pour le pret #${loan.id} :`, err);
      }
    }

    if (delivered) {
      markReminderSent(loan.id);
      remindersSent.push(loan.id);
    } else if (attempted) {
      failed.push(loan.id);
    } else {
      skipped.push(loan.id);
    }
  }

  return { remindersSent, failed, skipped };
}
