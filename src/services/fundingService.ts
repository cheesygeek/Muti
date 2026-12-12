import { db } from "../db/connection.js";
import { activateLoan, getLoanById, type Loan } from "../db/queries/loans.js";
import { createFunding } from "../db/queries/fundings.js";
import { LOAN_TENOR_DAYS } from "../config/loanRules.js";

export class LoanNotFundableError extends Error {}

// Le financement active le pret mais ne comptabilise plus rien au grand
// livre : l'interet n'est reparti (preteur/plateforme/reserve) qu'au
// remboursement, sur l'interet reellement percu (cf. repaymentService).
//
// Transaction : la verification du statut, l'enregistrement du financement et
// l'activation du pret sont atomiques, pour que deux preteurs qui financent la
// meme demande en meme temps ne la financent pas deux fois (fundings.loan_id
// est UNIQUE en base, filet de securite supplementaire).
export function fundLoan(loanId: number, lenderId: number): Loan {
  try {
    return db.transaction(() => {
      const loan = getLoanById(loanId);
      if (!loan || loan.status !== "requested") {
        throw new LoanNotFundableError("Cette demande de pret n'est plus disponible.");
      }
      createFunding({ loanId, lenderId, amount: loan.amount });
      const dueAt = new Date(Date.now() + LOAN_TENOR_DAYS * 24 * 60 * 60 * 1000).toISOString();
      activateLoan(loanId, dueAt);
      return getLoanById(loanId)!;
    })();
  } catch (err) {
    if (err instanceof LoanNotFundableError) throw err;
    if ((err as { code?: string }).code === "SQLITE_CONSTRAINT_UNIQUE") {
      throw new LoanNotFundableError("Cette demande de pret n'est plus disponible.");
    }
    throw err;
  }
}
