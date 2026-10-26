import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import Icon from "react-native-vector-icons/Ionicons";
import Screen from "../../../components/ui/Screen";
import FormScreen from "../../../components/ui/FormScreen";
import Button from "../../../components/ui/Button";
import Input from "../../../components/ui/Input";
import Press from "../../../components/ui/Press";
import Skeleton from "../../../components/ui/Skeleton";
import { FooterBar } from "../../onboarding/components/createEventUi";
import { KycHeader } from "../components/kycUi";
import { bankName } from "../banks";
import * as kycApi from "../../../api/endpoints/kyc";
import { colors, spacing, radius, elevation } from "../../../theme";
import { t } from "../../../i18n";
import { showToast, confirm } from "../../../utils/toast";
import { finishFlow } from "../../../utils/nav";

const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const ACCT_RE = /^\d{9,18}$/;

const digits = (s) => s.replace(/\D/g, "").slice(0, 18);
// Grouped in fours the way an account number is printed on a passbook — the card and the
// field show the same shape, so proof-reading 18 digits is a glance rather than a count.
const group = (s) => digits(s).replace(/(.{4})/g, "$1 ").trim();

// The collecting account as it will be recorded, filling in live while the admin types.
// This is the last chance to catch a transposed digit before a real ₹1 leaves the treasury,
// so it reads back the values rather than decorating them.
function PassbookCard({ account, ifsc, beneficiary, ready }) {
  const bank = bankName(ifsc);
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <Text style={styles.eyebrow}>{t("kyc.bankCardEyebrow")}</Text>
        <View style={[styles.chip, ready && styles.chipReady]}>
          <Icon
            name={ready ? "shield-checkmark" : "ellipse-outline"}
            size={11}
            color={ready ? colors.gold : "#9A8F7E"}
          />
          <Text style={[styles.chipText, ready && styles.chipTextReady]}>
            {t(ready ? "kyc.bankCardReady" : "kyc.bankCardWaiting")}
          </Text>
        </View>
      </View>

      <Text style={[styles.holder, !beneficiary && styles.ghost]} numberOfLines={1}>
        {beneficiary ? beneficiary.toUpperCase() : t("kyc.bankCardHolderPh")}
      </Text>
      <Text style={[styles.number, !account && styles.ghost]}>
        {account ? group(account) : "•••• •••• ••••"}
      </Text>

      <View style={styles.rule} />
      <View style={styles.cardFoot}>
        <Text style={[styles.ifsc, !ifsc && styles.ghost]}>
          {ifsc ? ifsc.toUpperCase() : "IFSC"}
        </Text>
        {bank ? <Text style={styles.bank} numberOfLines={1}>{bank}</Text> : null}
      </View>

      <View style={styles.noteStrip}>
        <Icon name="cash-outline" size={13} color={colors.primary} />
        <Text style={styles.noteText}>{t("kyc.bankCardNote")}</Text>
      </View>
    </View>
  );
}

const Tick = () => <Icon name="checkmark-circle" size={17} color={colors.success} />;

// The account already on file, rendered as an issued card rather than a settings row: this
// is the temple's credential, and it is the one thing on the screen worth looking at. Same
// passbook shape as the live preview, in maroon and gold to read as settled rather than
// in-progress — a green success box would say "we just did something", not "this is yours".
function IssuedCard({ masked, holder, verifiedAt }) {
  return (
    <View style={styles.issued}>
      <View style={styles.issuedTop}>
        <Text style={styles.issuedEyebrow}>{t("kyc.bankCardEyebrow")}</Text>
        <View style={styles.seal}>
          <Icon name="shield-checkmark" size={11} color={colors.gold} />
          <Text style={styles.sealText}>{t("kyc.verified")}</Text>
        </View>
      </View>

      <Text style={styles.issuedNumber}>{masked}</Text>
      <View style={styles.issuedRule} />
      <Text style={styles.issuedHolder} numberOfLines={1}>
        {(holder || "").toUpperCase()}
      </Text>
      {verifiedAt ? (
        <Text style={styles.issuedMeta}>{t("kyc.verifiedOn", { date: verifiedAt })}</Text>
      ) : null}
    </View>
  );
}

// Holds the card's footprint while it loads, so the screen doesn't jump once it arrives.
function IssuedSkeleton() {
  return (
    <View style={[styles.issued, styles.issuedLoading]}>
      <Skeleton style={styles.skelEyebrow} />
      <Skeleton style={styles.skelNumber} />
      <View style={styles.issuedRule} />
      <Skeleton style={styles.skelHolder} />
    </View>
  );
}

const fmtDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "";

// KYC trigger 1: verify the org's collecting bank account before it can publish a donation
// campaign. Verified via penny-drop server-side — three fields, no proof image in v1. The
// gate that opens this passes the eventId so the backend resolves the org + admin rights.
export default function OrgBankKycScreen({ navigation, route }) {
  const eventId = route.params?.eventId;
  // Set by whatever gate sent the admin here (the donation publish gate today). It is both
  // where a successful verification returns to and the reason a Skip button can exist.
  const returnTo = route.params?.returnTo;
  const [account, setAccount] = useState("");
  const [ifsc, setIfsc] = useState("");
  const [beneficiary, setBeneficiary] = useState(route.params?.orgName || "");
  const [busy, setBusy] = useState(false);
  const [current, setCurrent] = useState(undefined); // undefined = still loading
  // A failed penny-drop is answered on this screen, not by handing the admin off to the KYC
  // status page (2026-08-19). That page belongs to a human review queue, and this record has
  // nothing a human could review — only a masked account number ever reaches the DB. So the
  // failure is stated here, the form stays filled in, and the CTA becomes Try Again.
  const [error, setError] = useState(null);
  // The form stays out of the way until the admin asks for it. An account already on file is
  // the answer to why they came here; three empty inputs are not.
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!eventId) return;
    kycApi
      .getOrgBank(eventId)
      .then((r) => setCurrent(r.data.account || null))
      .catch(() => setCurrent(null));
  }, [eventId]);

  const loading = current === undefined;
  const replacing = !!(current && current.status === kycApi.KYC_STATUS.VERIFIED);
  // Setting up for the first time (arriving from the publish gate) goes straight to the form —
  // there is nothing to review, and an extra tap would only be in the way.
  const showForm = !loading && (editing || !replacing);

  const acct = digits(account);
  const code = ifsc.replace(/\s+/g, "").toUpperCase();
  const name = beneficiary.trim();
  const acctOk = ACCT_RE.test(acct);
  const ifscOk = IFSC_RE.test(code);
  const ready = acctOk && ifscOk && !!name;

  const submit = async () => {
    if (!acctOk) return showToast(t("kyc.bankAccountInvalid"));
    if (!ifscOk) return showToast(t("kyc.ifscInvalid"));
    if (!name) return showToast(t("kyc.beneficiaryRequired"));
    if (busy) return;
    setError(null);
    // Replacing a verified account costs a paid penny-drop and drops the account currently
    // on file, so it never happens without the admin saying so.
    if (
      replacing &&
      !(await confirm({
        title: t("kyc.replaceTitle"),
        message: t("kyc.replaceMsg", { masked: current.doc_number_masked }),
        confirmText: t("kyc.replaceCta"),
        destructive: true,
      }))
    )
      return;
    setBusy(true);
    try {
      const res = await kycApi.submitOrgBank({
        event_id: eventId,
        bank_account: acct,
        ifsc_code: code,
        beneficiary_name: name,
        replace: replacing,
      });
      // The penny-drop is synchronous now — the only success is a verified account. Anything
      // else is stated on this screen so it can be corrected and sent again.
      if (res.data.status !== kycApi.KYC_STATUS.VERIFIED) {
        return setError(t("kyc.bankFailedBody"));
      }
      if (returnTo) {
        return navigation.navigate({ name: returnTo, params: { bankVerified: true }, merge: true });
      }
      finishFlow(navigation, "KycSubmitted", {
        from: "OrgBankKyc",
        params: { status: res.data.status, kycId: res.data.kyc_id },
      });
    } catch (e) {
      // 409 = a penny-drop from a moment ago is still in flight; every other error is the
      // vendor being unreachable or timing out mid-transfer. Both are "try again shortly",
      // and neither is a reason to leave the screen.
      setError(e.status === 409 ? t("kyc.bankInFlightBody") : t("kyc.bankUnavailableBody"));
    } finally {
      setBusy(false);
    }
  };

  // Skip (2026-08-19, client's call): a penny-drop can fail for reasons the admin cannot fix,
  // and a temple must still be able to open a campaign. Only offered when there is somewhere
  // to go back to — from the dashboard's own Collecting Account link there is nothing to skip.
  const skip = async () => {
    if (
      !(await confirm({
        title: t("kyc.skipTitle"),
        message: t("kyc.skipMsg"),
        confirmText: t("kyc.skipCta"),
        cancelText: t("kyc.skipCancel"),
        stacked: true,
      }))
    )
      return;
    navigation.navigate({ name: returnTo, params: { skipBankKyc: true }, merge: true });
  };

  return (
    <Screen padded={false}>
      <KycHeader title={t("kyc.bankTitle")} step={t("kyc.bankStep")} />
      <FormScreen style={styles.page}>
        {loading ? <IssuedSkeleton /> : null}

        {/* On file and not being changed: the card answers the question, and nothing else
            competes with it. */}
        {!loading && replacing && !editing ? (
          <>
            <IssuedCard
              masked={current.doc_number_masked}
              holder={current.name_on_doc}
              verifiedAt={fmtDate(current.verified_at)}
            />
            <Button
              title={t("kyc.changeAccount")}
              variant="outline"
              onPress={() => setEditing(true)}
              style={styles.change}
            />
            <View style={styles.settleNote}>
              <Icon name="information-circle-outline" size={15} color={colors.textMuted} />
              <Text style={styles.settleText}>{t("kyc.settleNote")}</Text>
            </View>
          </>
        ) : null}

        {showForm ? (
          <>
            {replacing ? <Text style={styles.formLead}>{t("kyc.newAccountLead")}</Text> : null}
            {error ? (
              <View style={styles.errorCard}>
                <Icon name="alert-circle" size={18} color={colors.danger} />
                <View style={styles.errorBody}>
                  <Text style={styles.errorTitle}>{t("kyc.bankFailedTitle")}</Text>
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              </View>
            ) : null}
            <PassbookCard account={acct} ifsc={code} beneficiary={name} ready={ready} />

            <Input
              label={t("kyc.bankAccount")}
              icon="card-outline"
              placeholder={t("kyc.bankAccountPh")}
              value={group(account)}
              onChangeText={setAccount}
              keyboardType="number-pad"
              right={acctOk ? <Tick /> : null}
              style={styles.acctField}
            />
            <Input
              label={t("kyc.ifsc")}
              icon="git-branch-outline"
              placeholder={t("kyc.ifscPh")}
              value={ifsc}
              onChangeText={(v) => setIfsc(v.toUpperCase())}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={11}
              right={ifscOk ? <Tick /> : null}
            />
            <Input
              label={t("kyc.beneficiary")}
              icon="person-outline"
              placeholder={t("kyc.beneficiaryPh")}
              value={beneficiary}
              onChangeText={setBeneficiary}
              right={name ? <Tick /> : null}
            />
          </>
        ) : null}
      </FormScreen>

      {showForm ? (
        <FooterBar>
          <View style={styles.secure}>
            <Icon name="lock-closed" size={12} color={colors.primary} />
            <Text style={styles.secureText}>{t("kyc.bankSecure")}</Text>
          </View>
          <Button
            title={t(error ? "kyc.retryCta" : "kyc.verifyCta")}
            onPress={submit}
            loading={busy}
            style={styles.cta}
          />
          {returnTo ? (
            <Press style={styles.cancel} onPress={skip} borderless scale={0.96}>
              <Text style={styles.skipText}>{t("kyc.skipLink")}</Text>
            </Press>
          ) : null}
          {replacing ? (
            <Press style={styles.cancel} onPress={() => setEditing(false)} borderless scale={0.96}>
              <Text style={styles.cancelText}>{t("kyc.keepCurrent")}</Text>
            </Press>
          ) : null}
        </FooterBar>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  // Maroon ground, gold hairline: the temple's own colours, so the account reads as issued
  // rather than as a form that happens to be filled in.
  issued: {
    backgroundColor: colors.primary,
    borderRadius: radius.l,
    borderWidth: 1,
    borderColor: colors.gold,
    padding: spacing.m,
    marginBottom: spacing.m,
    ...elevation.soft,
  },
  issuedLoading: { backgroundColor: colors.skeleton, borderColor: colors.hairline },
  issuedTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  issuedEyebrow: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.2,
    color: colors.goldLight,
  },
  seal: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderColor: colors.gold,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  sealText: { fontSize: 10, fontWeight: "700", color: colors.gold },
  // Tracked figures, grouped as printed on a passbook — legible at a glance, not decorative.
  issuedNumber: {
    fontSize: 24,
    fontWeight: "700",
    color: "#FFFFFF",
    letterSpacing: 2,
    marginTop: spacing.m,
  },
  issuedRule: { height: 1, backgroundColor: "rgba(255,255,255,0.18)", marginVertical: spacing.s },
  issuedHolder: { fontSize: 13, fontWeight: "600", color: colors.goldLight, letterSpacing: 0.5 },
  issuedMeta: { fontSize: 11, color: "rgba(255,255,255,0.62)", marginTop: 4 },
  skelEyebrow: { width: 120, height: 10, borderRadius: 4 },
  skelNumber: { width: "70%", height: 24, borderRadius: 6, marginTop: spacing.m },
  skelHolder: { width: "45%", height: 13, borderRadius: 4 },
  change: { marginBottom: spacing.m },
  settleNote: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  settleText: { flex: 1, fontSize: 12, color: colors.textMuted, lineHeight: 17 },
  formLead: { fontSize: 13, color: colors.textMuted, marginBottom: spacing.m, lineHeight: 18 },
  cancel: { marginTop: spacing.s, alignItems: "center", paddingVertical: 10 },
  cancelText: { fontSize: 13, fontWeight: "600", color: colors.textMuted },
  skipText: { fontSize: 13, fontWeight: "600", color: colors.primary },
  errorCard: {
    flexDirection: "row",
    gap: 10,
    backgroundColor: "#FFF5F5",
    borderWidth: 1,
    borderColor: "#F3D9DC",
    borderRadius: radius.m,
    padding: 12,
    marginBottom: spacing.m,
  },
  errorBody: { flex: 1, gap: 3 },
  errorTitle: { fontSize: 13, fontWeight: "700", color: colors.danger },
  errorText: { fontSize: 12, color: "#575757", lineHeight: 17 },
  currentHint: { fontSize: 12, color: colors.textMuted, marginTop: 4 },
  page: { paddingHorizontal: spacing.m, paddingBottom: spacing.m },

  card: {
    backgroundColor: colors.cream,
    borderRadius: radius.l,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldLight,
    padding: 14,
    marginBottom: spacing.l,
    ...elevation.soft,
  },
  cardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  eyebrow: { fontSize: 10, fontWeight: "700", letterSpacing: 1.2, color: colors.gold },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
    backgroundColor: colors.bg,
  },
  chipReady: { backgroundColor: "#FBF2DE" },
  chipText: { fontSize: 10, fontWeight: "600", color: "#8A8070" },
  chipTextReady: { color: colors.gold },

  holder: { fontSize: 14, fontWeight: "700", letterSpacing: 0.6, color: colors.ink, marginTop: 14 },
  // Tabular figures so the digits sit on a fixed grid and the groups line up as they fill.
  number: {
    fontSize: 21,
    fontWeight: "700",
    letterSpacing: 1.5,
    color: colors.ink,
    marginTop: 4,
    fontVariant: ["tabular-nums"],
  },
  ghost: { color: "#B3A896" },

  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.goldLight, marginTop: 12 },
  cardFoot: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 },
  ifsc: { fontSize: 12, fontWeight: "700", letterSpacing: 1, color: colors.ink },
  bank: { flex: 1, fontSize: 12, color: "#7B6F5E" },

  noteStrip: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 12 },
  noteText: { flex: 1, fontSize: 11, color: "#7B6F5E", lineHeight: 16 },

  acctField: { letterSpacing: 1, fontVariant: ["tabular-nums"] },

  secure: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginBottom: 10 },
  secureText: { fontSize: 11, color: "#7B7B7B" },
  cta: { borderRadius: radius.s },
});
