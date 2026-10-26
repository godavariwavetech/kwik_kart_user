// The first four letters of an IFSC are the bank code. Resolving them lets the collecting-
// account card name the bank back to the admin, so a mistyped code is caught before the
// penny-drop rather than after it. Not exhaustive by design — an unknown code just shows
// nothing, it never blocks submission (the server verifies for real).
const BANKS = {
  SBIN: "State Bank of India",
  HDFC: "HDFC Bank",
  ICIC: "ICICI Bank",
  UTIB: "Axis Bank",
  PUNB: "Punjab National Bank",
  KKBK: "Kotak Mahindra Bank",
  BARB: "Bank of Baroda",
  CNRB: "Canara Bank",
  UBIN: "Union Bank of India",
  IDIB: "Indian Bank",
  IOBA: "Indian Overseas Bank",
  CBIN: "Central Bank of India",
  MAHB: "Bank of Maharashtra",
  BKID: "Bank of India",
  UCBA: "UCO Bank",
  PSIB: "Punjab & Sind Bank",
  YESB: "Yes Bank",
  INDB: "IndusInd Bank",
  FDRL: "Federal Bank",
  RATN: "RBL Bank",
  IDFB: "IDFC First Bank",
  AUBL: "AU Small Finance Bank",
  KARB: "Karnataka Bank",
  KVBL: "Karur Vysya Bank",
  CIUB: "City Union Bank",
  SIBL: "South Indian Bank",
  TMBL: "Tamilnad Mercantile Bank",
  JAKA: "Jammu & Kashmir Bank",
  DCBL: "DCB Bank",
  ESFB: "Equitas Small Finance Bank",
  UJVN: "Ujjivan Small Finance Bank",
  APGB: "Andhra Pragathi Grameena Bank",
};

export const bankName = (ifsc) => BANKS[String(ifsc || "").slice(0, 4).toUpperCase()] || "";
