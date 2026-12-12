// Normalise un numero saisi par l'utilisateur au format E.164 ("+2250700000001"),
// le meme que celui deja stocke pour les comptes crees avant l'app (Twilio
// envoyait deja du E.164). Sans cela, "+225 07 00 00 00 01" et "+2250700000001"
// donneraient deux comptes differents.
//
// - espaces, points, tirets, parentheses retires ;
// - "00..." devient "+..." ;
// - un numero ivoirien local a 10 chiffres ("07...") recoit le prefixe +225
//   (le pilote est en Cote d'Ivoire ; depuis 2021 le 0 initial fait partie du numero).
export function normalizePhone(input: string): string {
  let phone = input.trim().replace(/[\s.\-()]/g, "");
  if (phone.startsWith("00")) phone = `+${phone.slice(2)}`;
  if (!phone.startsWith("+") && /^0\d{9}$/.test(phone)) phone = `+225${phone}`;
  return phone;
}

export function isValidE164(phone: string): boolean {
  return /^\+[1-9]\d{7,14}$/.test(phone);
}
